import calendar
from datetime import date, timedelta

from fastapi import HTTPException
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db_models import (
    Booking,
    Negotiation,
    Property,
    Room,
    RoomAvailability,
    RenterPreference,
)


class BookingAgent:

    def __init__(self, db: Session):
        self.db = db

    @staticmethod
    def add_months(start_date: date, months: int) -> date:
        """Calculate a move-out date while preserving the day when possible."""
        month_index = start_date.month - 1 + months

        year = start_date.year + month_index // 12
        month = month_index % 12 + 1

        day = min(
            start_date.day,
            calendar.monthrange(year, month)[1]
        )

        return date(year, month, day)

    def create_booking(self, negotiation_id: str):

        try:
            # 1. Lock the negotiation to prevent duplicate processing.
            negotiation = (
                self.db.query(Negotiation)
                .filter(Negotiation.id == negotiation_id)
                .with_for_update()
                .first()
            )

            if not negotiation:
                raise HTTPException(
                    status_code=404,
                    detail="Negotiation not found."
                )

            # 2. Check whether a booking already exists.
            existing_booking = (
                self.db.query(Booking)
                .filter(
                    Booking.negotiation_id == negotiation.id
                )
                .first()
            )

            if existing_booking:
                if existing_booking.status == "confirmed":
                    return self.booking_response(
                        existing_booking,
                        already_exists=True
                    )

                raise HTTPException(
                    status_code=409,
                    detail="A booking already exists for this negotiation."
                )

            # 3. Only agreed negotiations can become bookings.
            if negotiation.status != "agreed":
                raise HTTPException(
                    status_code=409,
                    detail="Negotiation must be agreed before booking."
                )

            if (
                negotiation.agreed_rent is None
                or negotiation.agreed_deposit is None
                or negotiation.agreed_lease_months is None
            ):
                raise HTTPException(
                    status_code=400,
                    detail="Agreed negotiation terms are incomplete."
                )

            # 4. Lock and validate the room.
            room = (
                self.db.query(Room)
                .filter(Room.id == negotiation.room_id)
                .with_for_update()
                .first()
            )

            if not room:
                raise HTTPException(
                    status_code=404,
                    detail="Room not found."
                )

            if not room.is_active:
                raise HTTPException(
                    status_code=409,
                    detail="This room is not active."
                )

            # 5. Verify the property's provider.
            property_record = (
                self.db.query(Property)
                .filter(Property.id == room.property_id)
                .first()
            )

            if not property_record:
                raise HTTPException(
                    status_code=404,
                    detail="Property not found."
                )

            if property_record.provider_id != negotiation.provider_id:
                raise HTTPException(
                    status_code=400,
                    detail="Negotiation provider does not own this room."
                )

            if property_record.verification_status != "verified":
                raise HTTPException(
                    status_code=409,
                    detail="Property has not been verified."
                )

            # 6. Get the renter's latest preferences.
            preference = (
                self.db.query(RenterPreference)
                .filter(
                    RenterPreference.renter_id == negotiation.renter_id
                )
                .order_by(RenterPreference.created_at.desc())
                .first()
            )

            if not preference:
                raise HTTPException(
                    status_code=404,
                    detail="Renter preferences not found."
                )

            move_in_date = preference.move_in_date

            if (
                preference.move_in_until
                and move_in_date > preference.move_in_until
            ):
                raise HTTPException(
                    status_code=400,
                    detail="Invalid renter move-in date range."
                )

            # 7. Calculate the move-out date.
            move_out_date = self.add_months(
                move_in_date,
                negotiation.agreed_lease_months
            )

            last_occupied_day = (
                move_out_date - timedelta(days=1)
            )

            # 8. Check room availability.
            availability = (
                self.db.query(RoomAvailability)
                .filter(
                    RoomAvailability.room_id == room.id,
                    RoomAvailability.status == "available",
                    RoomAvailability.available_from <= move_in_date,
                    or_(
                        RoomAvailability.available_until.is_(None),
                        RoomAvailability.available_until >= last_occupied_day
                    )
                )
                .with_for_update()
                .first()
            )

            if not availability:
                raise HTTPException(
                    status_code=409,
                    detail="Room is not available for the requested rental period."
                )

            # 9. Check for overlapping confirmed bookings.
            overlapping_booking = (
                self.db.query(Booking)
                .filter(
                    Booking.room_id == room.id,
                    Booking.status == "confirmed",
                    Booking.move_in_date < move_out_date,
                    or_(
                        Booking.move_out_date.is_(None),
                        Booking.move_out_date > move_in_date
                    )
                )
                .first()
            )

            if overlapping_booking:
                raise HTTPException(
                    status_code=409,
                    detail="Room already has a confirmed booking during this period."
                )

            # 10. Create the confirmed booking.
            booking = Booking(
                room_id=room.id,
                renter_id=negotiation.renter_id,
                provider_id=negotiation.provider_id,
                negotiation_id=negotiation.id,
                move_in_date=move_in_date,
                move_out_date=move_out_date,
                agreed_rent=negotiation.agreed_rent,
                agreed_deposit=negotiation.agreed_deposit,
                agreed_lease_months=negotiation.agreed_lease_months,
                status="confirmed"
            )

            self.db.add(booking)
            self.db.commit()
            self.db.refresh(booking)

            return self.booking_response(
                booking,
                already_exists=False
            )

        except HTTPException:
            self.db.rollback()
            raise

        except IntegrityError:
            self.db.rollback()

            raise HTTPException(
                status_code=409,
                detail=(
                    "Booking could not be created because of a database "
                    "constraint or overlapping confirmed reservation."
                )
            )

        except Exception:
            self.db.rollback()
            raise

    @staticmethod
    def booking_response(booking, already_exists=False):

        return {
            "success": True,
            "message": (
                "Existing confirmed booking returned."
                if already_exists
                else "Booking successfully confirmed."
            ),
            "already_exists": already_exists,
            "booking": {
                "booking_id": str(booking.id),
                "negotiation_id": str(booking.negotiation_id),
                "room_id": str(booking.room_id),
                "renter_id": str(booking.renter_id),
                "provider_id": str(booking.provider_id),
                "move_in_date": booking.move_in_date.isoformat(),
                "move_out_date": booking.move_out_date.isoformat(),
                "agreed_rent": float(booking.agreed_rent),
                "agreed_deposit": float(booking.agreed_deposit),
                "agreed_lease_months": booking.agreed_lease_months,
                "status": booking.status
            }
        }
