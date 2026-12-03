
from datetime import date
from decimal import Decimal

from sqlalchemy.orm import Session

from app.db_models import User, RenterPreference


class RenterAgent:
    """
    Retrieves and saves renter information
    for the BoardPoint Multi-Agent System.
    """

    def __init__(self, db: Session):
        self.db = db

    @staticmethod
    def _parse_date(value: str, field_name: str) -> date:
        try:
            return date.fromisoformat(value)
        except (TypeError, ValueError):
            raise ValueError(
                f"{field_name} must use YYYY-MM-DD format."
            )

    def save_renter_preferences(
        self,
        renter_id: str,
        requirements: dict
    ):
        renter = (
            self.db.query(User)
            .filter(
                User.id == renter_id,
                User.role == "renter"
            )
            .first()
        )

        if not renter:
            return {
                "success": False,
                "message": "Renter account not found."
            }

        try:
            move_in_date = self._parse_date(
                requirements.get("date"),
                "Move-in date"
            )

            move_in_until = self._parse_date(
                requirements.get("moveWindow"),
                "Latest acceptable move-in date"
            )

            if move_in_until < move_in_date:
                return {
                    "success": False,
                    "message": (
                        "Latest acceptable move-in date cannot "
                        "be earlier than the preferred move-in date."
                    )
                }

            priorities = requirements.get("priorities", {})

            priority_values = {
                "rent": Decimal(str(
                    priorities.get("Monthly rent", 0)
                )) / Decimal("100"),

                "deposit": Decimal(str(
                    priorities.get("Deposit", 0)
                )) / Decimal("100"),

                "lease": Decimal(str(
                    priorities.get("Lease duration", 0)
                )) / Decimal("100"),

                "inclusions": Decimal(str(
                    priorities.get("Inclusions", 0)
                )) / Decimal("100"),
            }

            if sum(priority_values.values()) != Decimal("1"):
                return {
                    "success": False,
                    "message": "Priority weights must total 100%."
                }

            min_rent = Decimal(str(requirements.get("min", 0)))
            max_rent = Decimal(str(requirements.get("max", 0)))
            max_deposit = Decimal(
                str(requirements.get("depositLimit", 0))
            )

            min_lease = int(requirements.get("minLease"))
            max_lease = int(requirements.get("maxLease"))
            preferred_lease = int(requirements.get("months"))

            if min_rent < 0 or max_rent < min_rent:
                return {
                    "success": False,
                    "message": "Please provide a valid rent range."
                }

            if max_deposit < 0:
                return {
                    "success": False,
                    "message": "Maximum deposit cannot be negative."
                }

            if (
                min_lease <= 0
                or max_lease < min_lease
                or not min_lease <= preferred_lease <= max_lease
            ):
                return {
                    "success": False,
                    "message": "Please provide valid lease durations."
                }

            preference = (
                self.db.query(RenterPreference)
                .filter(RenterPreference.renter_id == renter.id)
                .order_by(
                    RenterPreference.updated_at.desc().nullslast(),
                    RenterPreference.created_at.desc()
                )
                .first()
            )

            if preference is None:
                preference = RenterPreference(
                    renter_id=renter.id
                )
                self.db.add(preference)

            amenities = requirements.get("amenities", [])

            preference.preferred_area = requirements.get("area", "").strip()
            preference.preferred_room_type = requirements.get("type")

            preference.min_rent = min_rent
            preference.max_rent = max_rent
            preference.max_deposit = max_deposit

            preference.preferred_lease_months = preferred_lease
            preference.min_lease_months = min_lease
            preference.max_lease_months = max_lease

            preference.move_in_date = move_in_date
            preference.move_in_until = move_in_until

            preference.wifi_required = "Wi-Fi" in amenities
            preference.water_required = "Water" in amenities
            preference.electricity_required = "Electricity" in amenities

            preference.rent_priority = priority_values["rent"]
            preference.deposit_priority = priority_values["deposit"]
            preference.lease_priority = priority_values["lease"]
            preference.inclusion_priority = priority_values["inclusions"]

            self.db.commit()
            self.db.refresh(preference)

            return {
                "success": True,
                "message": "Renter preferences saved successfully."
            }

        except (TypeError, ValueError) as error:
            self.db.rollback()
            return {
                "success": False,
                "message": str(error)
            }

        except Exception:
            self.db.rollback()
            raise

    def get_renter_preferences(self, renter_id: str):
        renter = (
            self.db.query(User)
            .filter(
                User.id == renter_id,
                User.role == "renter"
            )
            .first()
        )

        if not renter:
            return {
                "success": False,
                "message": "Renter account not found."
            }

        preference = (
            self.db.query(RenterPreference)
            .filter(
                RenterPreference.renter_id == renter.id
            )
            .order_by(
                RenterPreference.updated_at.desc().nullslast(),
                RenterPreference.created_at.desc()
            )
            .first()
        )

        if not preference:
            return {
                "success": False,
                "message": "Renter preferences not found."
            }

        return {
            "success": True,
            "renter": {
                "id": str(renter.id),
                "name": renter.full_name,
                "email": renter.email
            },
            "preferences": {
                "preferred_area": preference.preferred_area,
                "preferred_room_type": preference.preferred_room_type,

                "min_rent": float(preference.min_rent),
                "max_rent": (
                    float(preference.max_rent)
                    if preference.max_rent is not None
                    else None
                ),
                "max_deposit": float(preference.max_deposit),

                "preferred_lease_months": (
                    preference.preferred_lease_months
                ),
                "min_lease_months": preference.min_lease_months,
                "max_lease_months": preference.max_lease_months,

                "move_in_date": (
                    preference.move_in_date.isoformat()
                    if preference.move_in_date else None
                ),
                "move_in_until": (
                    preference.move_in_until.isoformat()
                    if preference.move_in_until else None
                ),

                "inclusions": {
                    "wifi": preference.wifi_required,
                    "water": preference.water_required,
                    "electricity": preference.electricity_required
                },

                "priorities": {
                    "rent": float(preference.rent_priority),
                    "deposit": float(preference.deposit_priority),
                    "lease": float(preference.lease_priority),
                    "inclusions": float(preference.inclusion_priority)
                }
            }
        }
