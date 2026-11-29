
from sqlalchemy.orm import Session

from app.db_models import User, RenterPreference


class RenterAgent:
    """
    Retrieves and processes renter information
    for the BoardPoint Multi-Agent System.
    """

    def __init__(self, db: Session):
        self.db = db

    def get_renter_preferences(self, renter_id: str):
        # Retrieve renter account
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

        # Retrieve renter accommodation preferences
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

        # Organize preference information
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

                "move_in_date": preference.move_in_date.isoformat(),
                "move_in_until": (
                    preference.move_in_until.isoformat()
                    if preference.move_in_until
                    else None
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
