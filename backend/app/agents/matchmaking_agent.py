
import calendar
import os
from datetime import date, timedelta
from pathlib import Path

import joblib
import pandas as pd

from sqlalchemy.orm import Session

from app.db_models import (
    Room,
    Property,
    RoomAvailability,
    Booking,
    RoomImage,
)
from app.dapitan import matches_area
from app.agents.renter_agent import RenterAgent


class MatchmakingAgent:
    """
    Performs hybrid accommodation matchmaking.

    Stage 1: Hard-constraint filtering.
    Stage 2: Random Forest suitability ranking.
    """

    def __init__(self, db: Session):
        self.db = db
        self.renter_agent = RenterAgent(db)

    @staticmethod
    def add_months(start_date: date, months: int) -> date:
        """Calculate the estimated move-out date."""
        month_index = start_date.month - 1 + months

        year = start_date.year + month_index // 12
        month = month_index % 12 + 1

        day = min(
            start_date.day,
            calendar.monthrange(year, month)[1]
        )

        return date(year, month, day)

    def calculate_inclusion_fit(self, room):
        inclusion_count = sum([
            bool(room.wifi_included),
            bool(room.water_included),
            bool(room.electricity_included)
        ])

        return inclusion_count / 3

    def calculate_fit_scores(self, room, preferences):

        # Rent fit
        min_rent = float(preferences["min_rent"])
        max_rent = preferences["max_rent"]
        monthly_rent = float(room.monthly_rent)

        if max_rent is None or float(max_rent) <= min_rent:
            rent_fit = 1.0
        else:
            rent_fit = (
                float(max_rent) - monthly_rent
            ) / (float(max_rent) - min_rent)

        rent_fit = max(0.0, min(1.0, rent_fit))

        # Deposit fit
        max_deposit = float(preferences["max_deposit"])
        deposit = float(room.deposit_amount)

        if max_deposit <= 0:
            deposit_fit = 1.0 if deposit == 0 else 0.0
        else:
            deposit_fit = 1 - (deposit / max_deposit)

        deposit_fit = max(0.0, min(1.0, deposit_fit))

        # Lease fit
        preferred_lease = preferences["preferred_lease_months"]

        if preferred_lease is None or room.lease_months is None:
            lease_fit = 1.0
        else:
            min_lease = preferences["min_lease_months"]
            max_lease = preferences["max_lease_months"]

            lease_range = (
                (max_lease if max_lease is not None else preferred_lease)
                - (min_lease if min_lease is not None else preferred_lease)
            )

            lease_range = max(lease_range, 1)

            lease_fit = 1 - (
                abs(room.lease_months - preferred_lease)
                / lease_range
            )

        lease_fit = max(0.0, min(1.0, lease_fit))

        # Inclusion fit: use the reusable calculation
        inclusion_fit = self.calculate_inclusion_fit(room)

        return {
            "rent_fit": rent_fit,
            "deposit_fit": deposit_fit,
            "lease_fit": lease_fit,
            "inclusion_fit": inclusion_fit
        }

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


        # Step 2: Retrieve rooms and properties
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
            if (
                not property_item.verification_status
                or property_item.verification_status.lower() != "verified"
            ):
                continue

            # Check 3: Preferred area
            if not matches_area(
                preferences["preferred_area"],
                property_item.area,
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

            # Check 9: Calculate the complete rental period
            requested_move_out_date = self.add_months(
                move_in_date,
                lease_months
            )

            last_occupied_day = (
                requested_move_out_date - timedelta(days=1)
            )

            # Check 10: Room must be available for the entire rental period
            availability_records = (
                self.db.query(RoomAvailability)
                .filter(
                    RoomAvailability.room_id == room.id,
                    RoomAvailability.status == "available",
                    RoomAvailability.available_from <= move_in_date,
                    (
                        (RoomAvailability.available_until.is_(None))
                        |
                        (
                            RoomAvailability.available_until
                            >= last_occupied_day
                        )
                    )
                )
                .all()
            )

            if not availability_records:
                continue

            # Check 11: Exclude overlapping confirmed bookings
            overlapping_booking = (
                self.db.query(Booking)
                .filter(
                    Booking.room_id == room.id,
                    Booking.status == "confirmed",
                    Booking.move_in_date < requested_move_out_date,
                    (
                        Booking.move_out_date.is_(None)
                        |
                        (
                            Booking.move_out_date > move_in_date
                        )
                    )
                )
                .first()
            )

            if overlapping_booking:
                continue

            # Calculate model features
            fit_scores = self.calculate_fit_scores(
                room, preferences
            )

            # Step 3: Add eligible room
            primary_image = (
                self.db.query(RoomImage)
                .filter(RoomImage.room_id == room.id)
                .order_by(RoomImage.is_primary.desc(), RoomImage.display_order.asc())
                .first()
            )
            supabase_url = os.getenv("SUPABASE_URL", "").rstrip("/")
            photo_url = None
            if primary_image and supabase_url:
                photo_url = (
                    f"{supabase_url}/storage/v1/object/public/"
                    f"room-photos/{primary_image.image_url}"
                )
            eligible_rooms.append({
                "_model_features": {
                    **fit_scores,
                    "rent_priority": float(preferences["priorities"]["rent"]),
                    "deposit_priority": float(preferences["priorities"]["deposit"]),
                    "lease_priority": float(preferences["priorities"]["lease"]),
                    "inclusion_priority": float(preferences["priorities"]["inclusions"])
                },
                "room_id": str(room.id),
                "room_name": room.room_name,
                "room_type": room.room_type,
                "property_name": property_item.property_name,
                "area": property_item.area,
                "address": property_item.address,
                "house_rules": property_item.house_rules or [],
                "quiet_hours_start": property_item.quiet_hours_start,
                "additional_house_rules": property_item.additional_house_rules,
                "photo_url": photo_url,
                "requested_move_in_date": move_in_date.isoformat(),
                "estimated_move_out_date": requested_move_out_date.isoformat(),
                "monthly_rent": monthly_rent,
                "deposit_amount": float(room.deposit_amount),
                "lease_months": lease_months,
                "inclusions": {
                    "wifi": room.wifi_included,
                    "water": room.water_included,
                    "electricity": room.electricity_included
                }
                
            })

        # Step 4: Predict suitability using Random Forest
        if eligible_rooms:

            project_root = Path(__file__).resolve().parents[2]

            model_path = (
                project_root / "models" / "random_forest.joblib"
            )

            if not model_path.exists():
                return {
                    "success": False,
                    "message": "Trained matchmaking model not found."
                }

            model = joblib.load(model_path)

            features = [
                "rent_fit",
                "deposit_fit",
                "lease_fit",
                "inclusion_fit",
                "rent_priority",
                "deposit_priority",
                "lease_priority",
                "inclusion_priority"
            ]

            model_inputs = pd.DataFrame(
                [
                    room["_model_features"]
                    for room in eligible_rooms
                ],
                columns=features
            )

            predictions = model.predict(model_inputs)

            for room, score in zip(eligible_rooms, predictions):
                room["suitability_score"] = round(
                    max(0.0, min(100.0, float(score))), 2
                )

                room.pop("_model_features", None)

            # Highest suitability first
            eligible_rooms.sort(
                key=lambda room: room["suitability_score"],
                reverse=True
            )

        # Step 5: Return ranked recommendations
        return {
            "success": True,
            "agent": "Matchmaking Agent",
            "matching_method": "Hybrid: Hard Filtering + Random Forest",
            "renter": renter_result["renter"],
            "total_rooms_checked": len(room_records),
            "eligible_rooms_count": len(eligible_rooms),
            "eligible_rooms": eligible_rooms,
            "message": (
                "Eligible rooms ranked successfully."
                if eligible_rooms
                else "No rooms satisfy all mandatory requirements."
            )
        }
