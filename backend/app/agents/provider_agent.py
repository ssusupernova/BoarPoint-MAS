
from sqlalchemy.orm import Session

from app.db_models import (
    User,
    Property,
    Room,
    RoomAvailability,
    ProviderNegotiationPreference
)


class ProviderAgent:
    """
    Retrieves and processes provider information,
    properties, rooms, availability, and negotiation
    preferences for the BoardPoint Multi-Agent System.
    """

    def __init__(self, db: Session):
        self.db = db

    def get_provider_information(self, provider_id: str):

        # Retrieve provider account
        provider = (
            self.db.query(User)
            .filter(
                User.id == provider_id,
                User.role == "provider"
            )
            .first()
        )

        if not provider:
            return {
                "success": False,
                "message": "Provider account not found."
            }

        # Retrieve properties owned or managed by provider
        properties = (
            self.db.query(Property)
            .filter(Property.provider_id == provider.id)
            .all()
        )

        property_results = []

        for property_item in properties:

            # Retrieve rooms under this property
            rooms = (
                self.db.query(Room)
                .filter(Room.property_id == property_item.id)
                .all()
            )

            room_results = []

            for room in rooms:

                # Retrieve room availability
                availability_records = (
                    self.db.query(RoomAvailability)
                    .filter(RoomAvailability.room_id == room.id)
                    .all()
                )

                availability = [
                    {
                        "available_from": (
                            record.available_from.isoformat()
                            if record.available_from else None
                        ),
                        "available_until": (
                            record.available_until.isoformat()
                            if record.available_until else None
                        ),
                        "status": record.status
                    }
                    for record in availability_records
                ]

                # Retrieve negotiation settings for this room
                negotiation = (
                    self.db.query(ProviderNegotiationPreference)
                    .filter(
                        ProviderNegotiationPreference.room_id == room.id
                    )
                    .first()
                )

                negotiation_preferences = None

                if negotiation:
                    negotiation_preferences = {
                        "min_rent": float(negotiation.min_rent),
                        "min_deposit": float(negotiation.min_deposit),
                        "min_lease_months": negotiation.min_lease_months,
                        "max_lease_months": negotiation.max_lease_months,
                        "move_in_until": (
                            negotiation.move_in_until.isoformat()
                            if negotiation.move_in_until else None
                        ),
                        "rent_negotiable": negotiation.rent_negotiable,
                        "deposit_negotiable": negotiation.deposit_negotiable,
                        "lease_negotiable": negotiation.lease_negotiable,
                        "weights": {
                            "rent": float(negotiation.rent_weight),
                            "deposit": float(negotiation.deposit_weight),
                            "lease": float(negotiation.lease_weight)
                        }
                    }

                # Organize room information
                room_results.append({
                    "id": str(room.id),
                    "room_name": room.room_name,
                    "room_type": room.room_type,
                    "monthly_rent": float(room.monthly_rent),
                    "deposit_amount": float(room.deposit_amount),
                    "lease_months": room.lease_months,
                    "description": room.description,
                    "inclusions": {
                        "wifi": room.wifi_included,
                        "water": room.water_included,
                        "electricity": room.electricity_included
                    },
                    "is_active": room.is_active,
                    "availability": availability,
                    "negotiation_preferences": negotiation_preferences
                })

            # Organize property information
            property_results.append({
                "id": str(property_item.id),
                "property_name": property_item.property_name,
                "address": property_item.address,
                "area": property_item.area,
                "specific_location": property_item.specific_location or "",
                "house_rules": property_item.house_rules or [],
                "quiet_hours_start": property_item.quiet_hours_start,
                "additional_house_rules": (
                    property_item.additional_house_rules or ""
                ),
                "description": property_item.description,
                "verification_status": property_item.verification_status,
                "rooms": room_results
            })

        return {
            "success": True,
            "agent": "Provider Agent",
            "provider": {
                "id": str(provider.id),
                "name": provider.full_name,
                "email": provider.email
            },
            "properties": property_results,
            "total_properties": len(property_results),
            "total_rooms": sum(
                len(item["rooms"]) for item in property_results
            )
        }
