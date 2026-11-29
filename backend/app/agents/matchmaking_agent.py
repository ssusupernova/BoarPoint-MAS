
from datetime import date

from sqlalchemy.orm import Session

from app.db_models import Room, Property, RoomAvailability
from app.agents.renter_agent import RenterAgent


class MatchmakingAgent:
    """
    Performs hybrid accommodation matchmaking.

    Stage 1: Hard-constraint filtering.
    Stage 2: Machine-learning suitability ranking
             (to be integrated after filtering is tested).
    """

    def __init__(self, db: Session):
        self.db = db
        self.renter_agent = RenterAgent(db)

    def find_matching_rooms(self, renter_id: str):

        # Step 1: Retrieve renter preferences
        renter_result = self.renter_agent.get_renter_preferences(
            renter_id
        )

        if not renter_result["success"]:
            return renter_result

        preferences = renter_result["preferences"]

        # Convert move-in dates
        move_in_date = date.fromisoformat(
            preferences["move_in_date"]
        )

        move_in_until = (
            date.fromisoformat(preferences["move_in_until"])
            if preferences["move_in_until"]
            else move_in_date
        )

        # Step 2: Retrieve rooms and their properties
        room_records = (
            self.db.query(Room, Property)
            .join(
                Property,
                Room.property_id == Property.id
            )
            .all()
        )

        eligible_rooms = []

        for room, property_item in room_records:

            # Check 1: Room must be active
            if not room.is_active:
                continue

            # Check 2: Property must be verified
            if property_item.verification_status.lower() != "verified":
                continue

            # Check 3: Preferred area
            if (
                property_item.area.lower()
                != preferences["preferred_area"].lower()
            ):
                continue

            # Check 4: Preferred room type
            preferred_type = preferences["preferred_room_type"]

            if (
                preferred_type
                and room.room_type.lower() != preferred_type.lower()
            ):
                continue

            # Check 5: Monthly rent limits
            monthly_rent = float(room.monthly_rent)

            if monthly_rent < float(preferences["min_rent"]):
                continue

            max_rent = preferences["max_rent"]

            if max_rent is not None and monthly_rent > float(max_rent):
                continue

            # Check 6: Maximum deposit
            if float(room.deposit_amount) > float(
                preferences["max_deposit"]
            ):
                continue

            # Check 7: Lease duration limits
            lease_months = room.lease_months

            min_lease = preferences["min_lease_months"]
            max_lease = preferences["max_lease_months"]

            if min_lease is not None:
                if lease_months is None or lease_months < min_lease:
                    continue

            if max_lease is not None:
                if lease_months is None or lease_months > max_lease:
                    continue

            # Check 8: Required inclusions
            inclusions = preferences["inclusions"]

            if inclusions["wifi"] and not room.wifi_included:
                continue

            if inclusions["water"] and not room.water_included:
                continue

            if inclusions["electricity"] and not room.electricity_included:
                continue

            # Check 9: Room availability must overlap
            # the renter's requested move-in window.
            availability_records = (
                self.db.query(RoomAvailability)
                .filter(
                    RoomAvailability.room_id == room.id,
                    RoomAvailability.status == "available"
                )
                .all()
            )

            has_matching_availability = any(
                record.available_from <= move_in_until
                and (
                    record.available_until is None
                    or record.available_until >= move_in_date
                )
                for record in availability_records
            )

            if not has_matching_availability:
                continue

            # Step 3: Add room to eligible results
            eligible_rooms.append({
                "room_id": str(room.id),
                "room_name": room.room_name,
                "room_type": room.room_type,
                "property_name": property_item.property_name,
                "area": property_item.area,
                "address": property_item.address,
                "monthly_rent": monthly_rent,
                "deposit_amount": float(room.deposit_amount),
                "lease_months": lease_months,
                "inclusions": {
                    "wifi": room.wifi_included,
                    "water": room.water_included,
                    "electricity": room.electricity_included
                }
            })

        # Step 4: Return eligible rooms
        return {
            "success": True,
            "agent": "Matchmaking Agent",
            "matching_method": "Hard-Constraint Filtering",
            "renter": renter_result["renter"],
            "total_rooms_checked": len(room_records),
            "eligible_rooms_count": len(eligible_rooms),
            "eligible_rooms": eligible_rooms,
            "message": (
                "Eligible rooms retrieved successfully."
                if eligible_rooms
                else "No rooms satisfy all mandatory requirements."
            )
        }
