
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from datetime import datetime

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.db_models import (
    Negotiation,
    NegotiationOffer,
    ProviderNegotiationPreference,
    Room,
    Property,
)


class NegotiationAgent:
    """
    Negotiation Agent for BoardPoint MAS.

    Responsibilities:
    1. Start a negotiation between a renter and a provider.
    2. Evaluate renter-proposed rental terms.
    3. Generate provider counteroffers using provider preferences.
    4. Accept or reject offers based on negotiation rules.
    5. Limit negotiations to a maximum number of rounds.
    """

    MAX_ROUNDS = 5

    def __init__(self, db: Session):
        self.db = db

    # ---------------------------------------------------------
    # HELPER: Convert monetary values into two-decimal currency
    # ---------------------------------------------------------

    @staticmethod
    def money(value):
        try:
            return Decimal(str(value)).quantize(
                Decimal("0.01"),
                rounding=ROUND_HALF_UP,
            )
        except (InvalidOperation, TypeError, ValueError):
            raise HTTPException(
                status_code=400,
                detail="Invalid monetary value.",
            )

    # ---------------------------------------------------------
    # HELPER: Validate proposed rental terms
    # ---------------------------------------------------------

    @staticmethod
    def validate_terms(rent, deposit, lease_months):

        if rent <= 0:
            raise HTTPException(
                status_code=400,
                detail="Proposed rent must be greater than zero.",
            )

        if deposit < 0:
            raise HTTPException(
                status_code=400,
                detail="Proposed deposit cannot be negative.",
            )

        if lease_months <= 0:
            raise HTTPException(
                status_code=400,
                detail="Lease duration must be greater than zero.",
            )

        if not isinstance(lease_months, int):
            raise HTTPException(
                status_code=400,
                detail="Lease duration must be a whole number.",
            )

    # ---------------------------------------------------------
    # START NEGOTIATION
    # ---------------------------------------------------------

    def start_negotiation(
        self,
        room_id,
        renter_id,
        proposed_rent,
        proposed_deposit,
        proposed_lease_months,
    ):

        rent = self.money(proposed_rent)
        deposit = self.money(proposed_deposit)

        self.validate_terms(
            rent,
            deposit,
            proposed_lease_months,
        )

        # 1. Check whether the room exists and is active.
        room = (
            self.db.query(Room)
            .filter(Room.id == room_id)
            .first()
        )

        if not room:
            raise HTTPException(
                status_code=404,
                detail="Room not found.",
            )

        if not room.is_active:
            raise HTTPException(
                status_code=400,
                detail="This room is not currently active.",
            )

        # 2. Get the property's provider.
        property_record = (
            self.db.query(Property)
            .filter(Property.id == room.property_id)
            .first()
        )

        if not property_record:
            raise HTTPException(
                status_code=404,
                detail="Associated property not found.",
            )

        # 3. Get provider negotiation preferences.
        provider_preferences = (
            self.db.query(ProviderNegotiationPreference)
            .filter(
                ProviderNegotiationPreference.room_id == room_id
            )
            .first()
        )

        if not provider_preferences:
            raise HTTPException(
                status_code=400,
                detail="Provider negotiation preferences have not been configured for this room.",
            )

        # 4. Prevent duplicate pending negotiations.
        existing_negotiation = (
            self.db.query(Negotiation)
            .filter(
                Negotiation.room_id == room_id,
                Negotiation.renter_id == renter_id,
                Negotiation.status == "pending",
            )
            .first()
        )

        if existing_negotiation:
            raise HTTPException(
                status_code=409,
                detail="A pending negotiation already exists for this renter and room.",
            )

        try:
            # 5. Create the negotiation record.
            negotiation = Negotiation(
                room_id=room_id,
                renter_id=renter_id,
                provider_id=property_record.provider_id,
                status="pending",
                proposed_rent=rent,
                proposed_deposit=deposit,
                proposed_lease_months=proposed_lease_months,
            )

            self.db.add(negotiation)
            self.db.flush()

            # 6. Evaluate the renter's first offer.
            result = self._evaluate_offer(
                negotiation=negotiation,
                provider_preferences=provider_preferences,
                rent=rent,
                deposit=deposit,
                lease_months=proposed_lease_months,
                round_number=1,
            )

            self.db.commit()
            self.db.refresh(negotiation)

            result["negotiation_id"] = str(negotiation.id)

            return result

        except Exception:
            self.db.rollback()
            raise

    # ---------------------------------------------------------
    # RESPOND TO PROVIDER COUNTEROFFER
    # ---------------------------------------------------------

    def respond_to_counteroffer(
        self,
        negotiation_id,
        proposed_rent,
        proposed_deposit,
        proposed_lease_months,
    ):

        rent = self.money(proposed_rent)
        deposit = self.money(proposed_deposit)

        self.validate_terms(
            rent,
            deposit,
            proposed_lease_months,
        )

        try:
            # 1. Retrieve and lock the negotiation.
            negotiation = (
                self.db.query(Negotiation)
                .filter(Negotiation.id == negotiation_id)
                .with_for_update()
                .first()
            )

            if not negotiation:
                raise HTTPException(
                    status_code=404,
                    detail="Negotiation not found.",
                )

            if negotiation.status != "pending":
                raise HTTPException(
                    status_code=400,
                    detail="This negotiation is no longer active.",
                )

            # 2. Get the latest negotiation offer.
            latest_offer = (
                self.db.query(NegotiationOffer)
                .filter(
                    NegotiationOffer.negotiation_id
                    == negotiation.id
                )
                .order_by(
                    NegotiationOffer.round_number.desc()
                )
                .first()
            )

            if not latest_offer:
                raise HTTPException(
                    status_code=400,
                    detail="No previous negotiation offer was found.",
                )

            if latest_offer.decision != "countered":
                raise HTTPException(
                    status_code=400,
                    detail="The latest offer is not awaiting a renter response.",
                )

            # 3. Calculate the next negotiation round.
            next_round = latest_offer.round_number + 1

            if next_round > self.MAX_ROUNDS:
                negotiation.status = "no_agreement"
                negotiation.completed_at = datetime.utcnow()

                self.db.commit()

                return {
                    "status": "no_agreement",
                    "message": "Maximum negotiation rounds reached.",
                    "round_number": latest_offer.round_number,
                }

            # 4. Retrieve provider preferences.
            provider_preferences = (
                self.db.query(ProviderNegotiationPreference)
                .filter(
                    ProviderNegotiationPreference.room_id
                    == negotiation.room_id
                )
                .first()
            )

            if not provider_preferences:
                raise HTTPException(
                    status_code=400,
                    detail="Provider negotiation preferences not found.",
                )

            # 5. Evaluate the renter's new offer.
            result = self._evaluate_offer(
                negotiation=negotiation,
                provider_preferences=provider_preferences,
                rent=rent,
                deposit=deposit,
                lease_months=proposed_lease_months,
                round_number=next_round,
            )

            # Update the latest renter proposal.
            negotiation.proposed_rent = rent
            negotiation.proposed_deposit = deposit
            negotiation.proposed_lease_months = proposed_lease_months

            self.db.commit()
            self.db.refresh(negotiation)

            result["negotiation_id"] = str(negotiation.id)

            return result

        except Exception:
            self.db.rollback()
            raise

    # ---------------------------------------------------------
    # EVALUATE OFFER AND GENERATE COUNTEROFFER
    # ---------------------------------------------------------

    def _evaluate_offer(
        self,
        negotiation,
        provider_preferences,
        rent,
        deposit,
        lease_months,
        round_number,
    ):

        minimum_rent = self.money(
            provider_preferences.min_rent
        )

        minimum_deposit = self.money(
            provider_preferences.min_deposit
        )

        minimum_lease = provider_preferences.min_lease_months
        maximum_lease = provider_preferences.max_lease_months

        issues = []

        # 1. Check rent.
        if rent < minimum_rent:
            issues.append("Rent is below the provider's minimum.")

        # 2. Check deposit.
        if deposit < minimum_deposit:
            issues.append("Deposit is below the provider's minimum.")

        # 3. Check lease duration.
        if minimum_lease is not None:
            if lease_months < minimum_lease:
                issues.append(
                    "Lease duration is below the provider's minimum."
                )

        if maximum_lease is not None:
            if lease_months > maximum_lease:
                issues.append(
                    "Lease duration exceeds the provider's maximum."
                )

        # -----------------------------------------------------
        # ACCEPT OFFER
        # -----------------------------------------------------

        if not issues:

            negotiation.status = "agreed"
            negotiation.agreed_rent = rent
            negotiation.agreed_deposit = deposit
            negotiation.agreed_lease_months = lease_months
            negotiation.completed_at = datetime.utcnow()

            offer = NegotiationOffer(
                negotiation_id=negotiation.id,
                offered_by="renter_agent",
                offered_rent=rent,
                offered_deposit=deposit,
                offered_lease_months=lease_months,
                round_number=round_number,
                decision="accepted",
            )

            self.db.add(offer)

            return {
                "status": "agreed",
                "message": "The provider's negotiation requirements have been satisfied.",
                "round_number": round_number,
                "agreed_terms": {
                    "monthly_rent": float(rent),
                    "deposit": float(deposit),
                    "lease_months": lease_months,
                },
            }

        # -----------------------------------------------------
        # MAXIMUM NEGOTIATION ROUNDS REACHED
        # -----------------------------------------------------

        if round_number >= self.MAX_ROUNDS:

            negotiation.status = "no_agreement"
            negotiation.completed_at = datetime.utcnow()

            offer = NegotiationOffer(
                negotiation_id=negotiation.id,
                offered_by="renter_agent",
                offered_rent=rent,
                offered_deposit=deposit,
                offered_lease_months=lease_months,
                round_number=round_number,
                decision="rejected",
            )

            self.db.add(offer)

            return {
                "status": "no_agreement",
                "message": "The maximum number of negotiation rounds has been reached.",
                "round_number": round_number,
                "issues": issues,
            }

        # -----------------------------------------------------
        # GENERATE PROVIDER COUNTEROFFER
        # -----------------------------------------------------

        counter_rent = rent
        counter_deposit = deposit
        counter_lease = lease_months

        # Rent concession strategy.
        if rent < minimum_rent:

            if provider_preferences.rent_negotiable:
                counter_rent = max(
                    minimum_rent,
                    self.money((rent + minimum_rent) / Decimal("2")),
                )
            else:
                counter_rent = self.money(
                    self.db.query(Room.monthly_rent)
                    .filter(Room.id == negotiation.room_id)
                    .scalar()
                )

        # Deposit concession strategy.
        if deposit < minimum_deposit:

            if provider_preferences.deposit_negotiable:
                counter_deposit = max(
                    minimum_deposit,
                    self.money(
                        (deposit + minimum_deposit) / Decimal("2")
                    ),
                )
            else:
                counter_deposit = minimum_deposit

        # Lease concession strategy.
        if minimum_lease is not None and lease_months < minimum_lease:

            if provider_preferences.lease_negotiable:
                counter_lease = minimum_lease
            else:
                counter_lease = minimum_lease

        elif maximum_lease is not None and lease_months > maximum_lease:

            if provider_preferences.lease_negotiable:
                counter_lease = maximum_lease
            else:
                counter_lease = maximum_lease

        # -----------------------------------------------------
        # SAVE CURRENT RENTER OFFER
        # -----------------------------------------------------

        offer = NegotiationOffer(
            negotiation_id=negotiation.id,
            offered_by="renter_agent",
            offered_rent=rent,
            offered_deposit=deposit,
            offered_lease_months=lease_months,
            round_number=round_number,
            decision="countered",
        )

        self.db.add(offer)

        # -----------------------------------------------------
        # RETURN PROVIDER COUNTEROFFER
        # -----------------------------------------------------

        return {
            "status": "countered",
            "message": "The provider agent has generated a counteroffer.",
            "round_number": round_number,
            "issues": issues,
            "provider_counteroffer": {
                "monthly_rent": float(counter_rent),
                "deposit": float(counter_deposit),
                "lease_months": counter_lease,
            },
        }
