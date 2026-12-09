
from decimal import Decimal
from datetime import date
import os
import re
from typing import Dict, List, Literal, Optional
from uuid import UUID

from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import engine, get_db

from app.agents.renter_agent import RenterAgent
from app.agents.provider_agent import ProviderAgent
from app.agents.matchmaking_agent import MatchmakingAgent
from app.agents.negotiation_agent import NegotiationAgent
from app.agents.booking_agent import BookingAgent

from app.auth import get_current_user, require_admin
from app.images import router as image_router
from app.db_models import (
    Booking,
    Negotiation,
    NegotiationOffer,
    Property,
    PropertyImage,
    ProviderNegotiationPreference,
    Room,
    RoomImage,
    RoomAvailability,
    User,
)
from app.dapitan import (
    ALL_DAPITAN_BARANGAYS,
    HOUSE_RULES,
    is_dapitan_barangay,
    make_dapitan_address,
)


class StrictRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")


class RenterPreferencesRequest(BaseModel):
    area: str
    type: Optional[str] = None
    min: Decimal
    max: Decimal
    depositLimit: Decimal
    months: int
    minLease: int
    maxLease: int
    date: str
    moveWindow: str
    amenities: List[str]
    priorities: Dict[str, Decimal]

    @field_validator("area")
    @classmethod
    def validate_area(cls, value: str) -> str:
        value = value.strip()
        if value != ALL_DAPITAN_BARANGAYS and not is_dapitan_barangay(value):
            raise ValueError("Select a Dapitan City barangay or all barangays.")
        return value


class PropertyCreateRequest(StrictRequest):
    property_name: str = Field(min_length=1)
    address: str = Field(min_length=1)
    area: str = Field(min_length=1)
    specific_location: str = Field(default="", max_length=250)
    house_rules: List[str] = Field(default_factory=list)
    quiet_hours_start: Optional[str] = None
    additional_house_rules: Optional[str] = Field(default=None, max_length=2000)
    description: Optional[str] = None

    @field_validator("area")
    @classmethod
    def validate_area(cls, value: str) -> str:
        value = value.strip()
        if not is_dapitan_barangay(value):
            raise ValueError("Select a valid Dapitan City barangay.")
        return value

    @field_validator("house_rules")
    @classmethod
    def validate_house_rules(cls, value: List[str]) -> List[str]:
        invalid = set(value) - set(HOUSE_RULES)
        if invalid:
            raise ValueError("One or more house rules are not supported.")
        return list(dict.fromkeys(value))

    @field_validator("quiet_hours_start")
    @classmethod
    def validate_quiet_hours(cls, value: Optional[str]) -> Optional[str]:
        if value is not None and not re.fullmatch(
            r"(?:[01]\d|2[0-3]):[0-5]\d", value
        ):
            raise ValueError("Quiet hours must use HH:MM in 24-hour time.")
        return value


class PropertyUpdateRequest(StrictRequest):
    property_name: Optional[str] = Field(default=None, min_length=1)
    address: Optional[str] = Field(default=None, min_length=1)
    area: Optional[str] = Field(default=None, min_length=1)
    specific_location: Optional[str] = Field(default=None, max_length=250)
    house_rules: Optional[List[str]] = None
    quiet_hours_start: Optional[str] = None
    additional_house_rules: Optional[str] = Field(default=None, max_length=2000)
    description: Optional[str] = None

    @field_validator("area")
    @classmethod
    def validate_area(cls, value: Optional[str]) -> Optional[str]:
        if value is not None:
            value = value.strip()
            if not is_dapitan_barangay(value):
                raise ValueError("Select a valid Dapitan City barangay.")
        return value

    @field_validator("house_rules")
    @classmethod
    def validate_house_rules(
        cls, value: Optional[List[str]]
    ) -> Optional[List[str]]:
        if value is not None:
            invalid = set(value) - set(HOUSE_RULES)
            if invalid:
                raise ValueError("One or more house rules are not supported.")
            return list(dict.fromkeys(value))
        return value

    @field_validator("quiet_hours_start")
    @classmethod
    def validate_quiet_hours(cls, value: Optional[str]) -> Optional[str]:
        if value is not None and not re.fullmatch(
            r"(?:[01]\d|2[0-3]):[0-5]\d", value
        ):
            raise ValueError("Quiet hours must use HH:MM in 24-hour time.")
        return value


class AvailabilityRequest(StrictRequest):
    id: Optional[UUID] = None
    available_from: date
    available_until: Optional[date] = None
    status: Literal["available", "unavailable", "maintenance"] = "available"


class ProviderNegotiationPreferencesRequest(StrictRequest):
    min_rent: Decimal = Field(ge=0)
    min_deposit: Decimal = Field(ge=0)
    min_lease_months: Optional[int] = Field(default=None, gt=0)
    max_lease_months: Optional[int] = Field(default=None, gt=0)
    move_in_until: Optional[date] = None
    rent_negotiable: bool = False
    deposit_negotiable: bool = False
    lease_negotiable: bool = False
    rent_weight: Decimal = Field(default=Decimal("0.3333"), ge=0)
    deposit_weight: Decimal = Field(default=Decimal("0.3333"), ge=0)
    lease_weight: Decimal = Field(default=Decimal("0.3334"), ge=0)


class RoomCreateRequest(StrictRequest):
    room_name: str = Field(min_length=1)
    room_type: str = Field(min_length=1)
    monthly_rent: Decimal = Field(ge=0)
    deposit_amount: Decimal = Field(default=Decimal("0"), ge=0)
    lease_months: int = Field(gt=0)
    description: Optional[str] = None
    wifi_included: bool = False
    water_included: bool = False
    electricity_included: bool = False
    is_active: bool = True
    availability: List[AvailabilityRequest] = Field(default_factory=list)
    negotiation_preferences: Optional[
        ProviderNegotiationPreferencesRequest
    ] = None


class RoomUpdateRequest(StrictRequest):
    room_name: Optional[str] = Field(default=None, min_length=1)
    room_type: Optional[str] = Field(default=None, min_length=1)
    monthly_rent: Optional[Decimal] = Field(default=None, ge=0)
    deposit_amount: Optional[Decimal] = Field(default=None, ge=0)
    lease_months: Optional[int] = Field(default=None, gt=0)
    description: Optional[str] = None
    wifi_included: Optional[bool] = None
    water_included: Optional[bool] = None
    electricity_included: Optional[bool] = None
    is_active: Optional[bool] = None
    availability: Optional[List[AvailabilityRequest]] = None
    negotiation_preferences: Optional[
        ProviderNegotiationPreferencesRequest
    ] = None


# =========================================================
# FASTAPI APPLICATION
# =========================================================

app = FastAPI(
    title="BoardPoint MAS API",
    description=(
        "Multi-Agent System for Autonomous Matchmaking "
        "and Contract Negotiation in Accommodation Booking."
    ),
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:8081",
        "http://127.0.0.1:8081",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(image_router)


# =========================================================
# ROOT ENDPOINT
# =========================================================

@app.get("/")
def root():
    return {
        "message": "BoardPoint MAS API is running!",
        "status": "online"
    }


# =========================================================
# HEALTH CHECK ENDPOINT
# =========================================================

@app.get("/health")
def health_check():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))

        return {
            "status": "healthy",
            "database": "connected"
        }

    except Exception:
        return {
            "status": "unhealthy",
            "database": "disconnected"
        }


# =========================================================
# RENTER AGENT
# =========================================================

@app.post("/api/agents/renter/preferences")
def save_renter_preferences_api(
    preferences: RenterPreferencesRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if current_user.role != "renter":
        raise HTTPException(
            status_code=403,
            detail="Renter access required."
        )

    agent = RenterAgent(db)
    result = agent.save_renter_preferences(
        str(current_user.id),
        preferences.model_dump()
    )

    if not result["success"]:
        raise HTTPException(
            status_code=422,
            detail=result["message"]
        )

    return result


@app.get("/api/agents/renter/{renter_id}/preferences")
def get_renter_preferences(
    renter_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if current_user.role != "renter" or str(current_user.id) != renter_id:
        raise HTTPException(
            status_code=403,
            detail="You can only access your own renter data."
        )

    agent = RenterAgent(db)

    result = agent.get_renter_preferences(renter_id)

    if not result["success"]:
        raise HTTPException(
            status_code=404,
            detail=result["message"]
        )

    return result


# =========================================================
# PROVIDER AGENT
# =========================================================

@app.get("/api/agents/provider/{provider_id}/information")
def get_provider_information(
    provider_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    _require_provider(current_user)
    if provider_id != str(current_user.id):
        raise HTTPException(
            status_code=403,
            detail="You can only access your own provider information."
        )

    agent = ProviderAgent(db)

    result = agent.get_provider_information(str(current_user.id))

    if not result["success"]:
        raise HTTPException(
            status_code=404,
            detail=result["message"]
        )

    return result


def _require_provider(current_user: User) -> None:
    if current_user.role != "provider":
        raise HTTPException(
            status_code=403,
            detail="Provider access required."
        )


def _get_owned_property(
    db: Session,
    property_id: UUID,
    current_user: User
) -> Property:
    property_record = (
        db.query(Property)
        .filter(Property.id == property_id)
        .first()
    )
    if not property_record:
        raise HTTPException(status_code=404, detail="Property not found.")
    if str(property_record.provider_id) != str(current_user.id):
        raise HTTPException(
            status_code=403,
            detail="You can only access your own properties."
        )
    return property_record


def _get_owned_room(
    db: Session,
    room_id: UUID,
    current_user: User
) -> Room:
    room = db.query(Room).filter(Room.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found.")

    property_record = (
        db.query(Property)
        .filter(Property.id == room.property_id)
        .first()
    )
    if not property_record:
        raise HTTPException(status_code=404, detail="Property not found.")
    if str(property_record.provider_id) != str(current_user.id):
        raise HTTPException(
            status_code=403,
            detail="You can only access rooms in your own properties."
        )
    return room


def _property_payload(property_record: Property) -> Dict:
    payload = {
        "id": str(property_record.id),
        "property_name": property_record.property_name,
        "address": property_record.address,
        "area": property_record.area,
        "specific_location": property_record.specific_location or "",
        "house_rules": property_record.house_rules or [],
        "quiet_hours_start": property_record.quiet_hours_start,
        "additional_house_rules": property_record.additional_house_rules or "",
        "description": property_record.description,
        "verification_status": property_record.verification_status,
    }
    return payload


def _room_payload(db: Session, room: Room) -> Dict:
    primary_image = (
        db.query(RoomImage)
        .filter(RoomImage.room_id == room.id)
        .order_by(RoomImage.is_primary.desc(), RoomImage.display_order.asc())
        .first()
    )
    supabase_url = os.getenv("SUPABASE_URL", "").rstrip("/")
    cover_url = None
    if primary_image and supabase_url:
        cover_url = (
            f"{supabase_url}/storage/v1/object/public/"
            f"room-photos/{primary_image.image_url}"
        )
    availability = (
        db.query(RoomAvailability)
        .filter(RoomAvailability.room_id == room.id)
        .order_by(RoomAvailability.created_at.asc())
        .all()
    )
    preferences = (
        db.query(ProviderNegotiationPreference)
        .filter(ProviderNegotiationPreference.room_id == room.id)
        .first()
    )
    preference_payload = None
    if preferences:
        preference_payload = {
            "min_rent": float(preferences.min_rent),
            "min_deposit": float(preferences.min_deposit),
            "min_lease_months": preferences.min_lease_months,
            "max_lease_months": preferences.max_lease_months,
            "move_in_until": (
                preferences.move_in_until.isoformat()
                if preferences.move_in_until else None
            ),
            "rent_negotiable": preferences.rent_negotiable,
            "deposit_negotiable": preferences.deposit_negotiable,
            "lease_negotiable": preferences.lease_negotiable,
            "rent_weight": float(preferences.rent_weight),
            "deposit_weight": float(preferences.deposit_weight),
            "lease_weight": float(preferences.lease_weight),
        }

    return {
        "id": str(room.id),
        "property_id": str(room.property_id),
        "room_name": room.room_name,
        "room_type": room.room_type,
        "monthly_rent": float(room.monthly_rent),
        "deposit_amount": float(room.deposit_amount),
        "lease_months": room.lease_months,
        "description": room.description,
        "wifi_included": room.wifi_included,
        "water_included": room.water_included,
        "electricity_included": room.electricity_included,
        "is_active": room.is_active,
        "cover_uri": cover_url,
        "availability": [
            {
                "id": str(record.id),
                "available_from": record.available_from.isoformat(),
                "available_until": (
                    record.available_until.isoformat()
                    if record.available_until else None
                ),
                "status": record.status,
            }
            for record in availability
        ],
        "negotiation_preferences": preference_payload,
    }


def _save_room_details(
    db: Session,
    room: Room,
    availability: Optional[List[AvailabilityRequest]],
    preferences: Optional[ProviderNegotiationPreferencesRequest]
) -> None:
    if availability is not None:
        for item in availability:
            if item.id is None:
                db.add(RoomAvailability(
                    room_id=room.id,
                    available_from=item.available_from,
                    available_until=item.available_until,
                    status=item.status,
                ))
                continue

            record = (
                db.query(RoomAvailability)
                .filter(RoomAvailability.id == item.id)
                .first()
            )
            if not record:
                raise HTTPException(
                    status_code=404,
                    detail="Room availability record not found."
                )
            if str(record.room_id) != str(room.id):
                raise HTTPException(
                    status_code=403,
                    detail="You can only update availability for your own room."
                )
            record.available_from = item.available_from
            record.available_until = item.available_until
            record.status = item.status

    if preferences is not None:
        stored_preferences = (
            db.query(ProviderNegotiationPreference)
            .filter(ProviderNegotiationPreference.room_id == room.id)
            .first()
        )
        values = preferences.model_dump()
        if stored_preferences:
            for key, value in values.items():
                setattr(stored_preferences, key, value)
        else:
            db.add(ProviderNegotiationPreference(
                room_id=room.id,
                **values
            ))


def _validate_room_configuration(
    monthly_rent: Decimal,
    deposit_amount: Decimal,
    lease_months: int,
    availability: List[AvailabilityRequest],
    preferences: Optional[ProviderNegotiationPreferencesRequest]
) -> None:
    for item in availability:
        if (
            item.available_until
            and item.available_from > item.available_until
        ):
            raise HTTPException(
                status_code=422,
                detail="Availability end date must be on or after its start date."
            )

    if not preferences:
        return
    if preferences.min_rent > monthly_rent:
        raise HTTPException(
            status_code=422,
            detail="Minimum rent cannot exceed the listed monthly rent."
        )
    if preferences.min_deposit > deposit_amount:
        raise HTTPException(
            status_code=422,
            detail="Minimum deposit cannot exceed the listed deposit."
        )
    if (
        preferences.min_lease_months is not None
        and preferences.max_lease_months is not None
        and preferences.min_lease_months > preferences.max_lease_months
    ):
        raise HTTPException(
            status_code=422,
            detail="Minimum lease cannot exceed maximum lease."
        )
    if (
        preferences.min_lease_months is not None
        and lease_months < preferences.min_lease_months
    ):
        raise HTTPException(
            status_code=422,
            detail="Listed lease is below the minimum lease."
        )
    if (
        preferences.max_lease_months is not None
        and lease_months > preferences.max_lease_months
    ):
        raise HTTPException(
            status_code=422,
            detail="Listed lease exceeds the maximum lease."
        )
    if preferences.move_in_until:
        available_periods = [
            item for item in availability if item.status == "available"
        ]
        if available_periods and not any(
            item.available_from <= preferences.move_in_until
            and (
                item.available_until is None
                or preferences.move_in_until <= item.available_until
            )
            for item in available_periods
        ):
            raise HTTPException(
                status_code=422,
                detail="Last move-in date must fall within an available period."
            )


@app.get("/api/agents/provider/properties")
def list_provider_properties(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    _require_provider(current_user)
    properties = (
        db.query(Property)
        .filter(Property.provider_id == current_user.id)
        .order_by(Property.created_at.desc())
        .all()
    )
    property_results = []
    for property_record in properties:
        rooms = (
            db.query(Room)
            .filter(Room.property_id == property_record.id)
            .order_by(Room.created_at.desc())
            .all()
        )
        property_results.append({
            **_property_payload(property_record),
            "rooms": [_room_payload(db, room) for room in rooms],
        })

    return {
        "success": True,
        "total": len(property_results),
        "properties": property_results,
    }


@app.post("/api/agents/provider/properties", status_code=201)
def create_provider_property(
    request: PropertyCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    _require_provider(current_user)
    values = request.model_dump()
    for key in ("property_name", "address", "area"):
        values[key] = values[key].strip()
        if not values[key]:
            raise HTTPException(
                status_code=422,
                detail=f"{key.replace('_', ' ').capitalize()} is required."
            )
    values["specific_location"] = values["specific_location"].strip()
    values["additional_house_rules"] = (
        values["additional_house_rules"] or ""
    ).strip()
    values["address"] = make_dapitan_address(
        values["area"], values["specific_location"]
    )

    property_record = Property(
        provider_id=current_user.id,
        verification_status="pending",
        **values
    )
    db.add(property_record)
    db.commit()
    db.refresh(property_record)
    return {
        "success": True,
        "message": "Property created and submitted for verification.",
        "property": _property_payload(property_record),
    }


@app.patch("/api/agents/provider/properties/{property_id}")
def update_provider_property(
    property_id: UUID,
    request: PropertyUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    _require_provider(current_user)
    property_record = _get_owned_property(db, property_id, current_user)
    values = request.model_dump(exclude_unset=True)
    if not values:
        raise HTTPException(
            status_code=422,
            detail="Provide at least one property field to update."
        )
    for key in ("property_name", "address", "area"):
        if key in values:
            if values[key] is None or not values[key].strip():
                raise HTTPException(
                    status_code=422,
                    detail=f"{key.replace('_', ' ').capitalize()} is required."
                )
            values[key] = values[key].strip()

    if "specific_location" in values:
        values["specific_location"] = (values["specific_location"] or "").strip()
    if "house_rules" in values and values["house_rules"] is None:
        values["house_rules"] = []
    if "additional_house_rules" in values:
        values["additional_house_rules"] = (
            values["additional_house_rules"] or ""
        ).strip()

    effective_area = values.get("area", property_record.area)
    if is_dapitan_barangay(effective_area) and (
        "area" in values
        or "specific_location" in values
        or "address" in values
    ):
        effective_location = values.get(
            "specific_location", property_record.specific_location or ""
        )
        values["address"] = make_dapitan_address(
            effective_area, effective_location or ""
        )

    for key, value in values.items():
        setattr(property_record, key, value)
    db.commit()
    db.refresh(property_record)
    return {
        "success": True,
        "message": "Property updated.",
        "property": _property_payload(property_record),
    }


@app.get("/api/agents/provider/properties/{property_id}/rooms")
def list_provider_property_rooms(
    property_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    _require_provider(current_user)
    _get_owned_property(db, property_id, current_user)
    rooms = (
        db.query(Room)
        .filter(Room.property_id == property_id)
        .order_by(Room.created_at.desc())
        .all()
    )
    return {
        "success": True,
        "total": len(rooms),
        "rooms": [_room_payload(db, room) for room in rooms],
    }


@app.post(
    "/api/agents/provider/properties/{property_id}/rooms",
    status_code=201
)
def create_provider_room(
    property_id: UUID,
    request: RoomCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    _require_provider(current_user)
    _get_owned_property(db, property_id, current_user)
    values = request.model_dump(exclude={
        "availability",
        "negotiation_preferences",
    })
    for key in ("room_name", "room_type"):
        values[key] = values[key].strip()
        if not values[key]:
            raise HTTPException(
                status_code=422,
                detail=f"{key.replace('_', ' ').capitalize()} is required."
            )
    _validate_room_configuration(
        values["monthly_rent"],
        values["deposit_amount"],
        values["lease_months"],
        request.availability,
        request.negotiation_preferences
    )
    room = Room(property_id=property_id, **values)
    db.add(room)
    db.flush()
    _save_room_details(
        db,
        room,
        request.availability,
        request.negotiation_preferences
    )
    db.commit()
    db.refresh(room)
    return {
        "success": True,
        "message": "Room created.",
        "room": _room_payload(db, room),
    }


@app.patch("/api/agents/provider/rooms/{room_id}")
def update_provider_room(
    room_id: UUID,
    request: RoomUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    _require_provider(current_user)
    room = _get_owned_room(db, room_id, current_user)
    values = request.model_dump(exclude_unset=True)
    availability = values.pop("availability", None)
    preferences = values.pop("negotiation_preferences", None)
    if not values and availability is None and preferences is None:
        raise HTTPException(
            status_code=422,
            detail="Provide at least one room field to update."
        )
    for key in ("room_name", "room_type"):
        if key in values:
            if values[key] is None or not values[key].strip():
                raise HTTPException(
                    status_code=422,
                    detail=f"{key.replace('_', ' ').capitalize()} is required."
                )
            values[key] = values[key].strip()
    for key in ("monthly_rent", "deposit_amount", "lease_months",
                "wifi_included", "water_included", "electricity_included",
                "is_active"):
        if key in values and values[key] is None:
            raise HTTPException(
                status_code=422,
                detail=f"{key.replace('_', ' ').capitalize()} cannot be null."
            )
    existing_availability = (
        request.availability
        if request.availability is not None
        else [
            AvailabilityRequest(
                id=record.id,
                available_from=record.available_from,
                available_until=record.available_until,
                status=record.status,
            )
            for record in db.query(RoomAvailability)
            .filter(RoomAvailability.room_id == room.id)
            .all()
        ]
    )
    stored_preferences = (
        request.negotiation_preferences
        if request.negotiation_preferences is not None
        else db.query(ProviderNegotiationPreference)
        .filter(ProviderNegotiationPreference.room_id == room.id)
        .first()
    )
    if stored_preferences is not None and not isinstance(
        stored_preferences,
        ProviderNegotiationPreferencesRequest
    ):
        stored_preferences = ProviderNegotiationPreferencesRequest.model_validate({
            "min_rent": stored_preferences.min_rent,
            "min_deposit": stored_preferences.min_deposit,
            "min_lease_months": stored_preferences.min_lease_months,
            "max_lease_months": stored_preferences.max_lease_months,
            "move_in_until": stored_preferences.move_in_until,
            "rent_negotiable": stored_preferences.rent_negotiable,
            "deposit_negotiable": stored_preferences.deposit_negotiable,
            "lease_negotiable": stored_preferences.lease_negotiable,
            "rent_weight": stored_preferences.rent_weight,
            "deposit_weight": stored_preferences.deposit_weight,
            "lease_weight": stored_preferences.lease_weight,
        })
    _validate_room_configuration(
        values.get("monthly_rent", room.monthly_rent),
        values.get("deposit_amount", room.deposit_amount),
        values.get("lease_months", room.lease_months),
        existing_availability,
        stored_preferences
    )
    for key, value in values.items():
        setattr(room, key, value)

    _save_room_details(
        db,
        room,
        request.availability if "availability" in request.model_fields_set else None,
        request.negotiation_preferences
        if "negotiation_preferences" in request.model_fields_set else None
    )
    db.commit()
    db.refresh(room)
    return {
        "success": True,
        "message": "Room updated.",
        "room": _room_payload(db, room),
    }


# =========================================================
# MATCHMAKING AGENT
# =========================================================

@app.get("/api/agents/matchmaking/{renter_id}")
def find_matching_rooms(
    renter_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if current_user.role != "renter" or str(current_user.id) != renter_id:
        raise HTTPException(
            status_code=403,
            detail="You can only access your own renter data."
        )

    agent = MatchmakingAgent(db)

    result = agent.find_matching_rooms(renter_id)

    if not result["success"]:
        raise HTTPException(
            status_code=404,
            detail=result["message"]
        )

    return result


# =========================================================
# NEGOTIATION AGENT - START NEGOTIATION
# =========================================================

@app.post("/api/agents/negotiation/start")
def start_negotiation(
    room_id: str,
    renter_id: str,
    proposed_rent: float,
    proposed_deposit: float,
    proposed_lease_months: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if current_user.role != "renter" or str(current_user.id) != renter_id:
        raise HTTPException(
            status_code=403,
            detail="You can only start a negotiation for your own renter account."
        )

    agent = NegotiationAgent(db)

    result = agent.start_negotiation(
        room_id=room_id,
        renter_id=renter_id,
        proposed_rent=proposed_rent,
        proposed_deposit=proposed_deposit,
        proposed_lease_months=proposed_lease_months
    )

    return {
        "success": True,
        **result
    }


# =========================================================
# NEGOTIATION AGENT - RESPOND TO COUNTEROFFER
# =========================================================

@app.post("/api/agents/negotiation/{negotiation_id}/respond")
def respond_to_counteroffer(
    negotiation_id: str,
    proposed_rent: float,
    proposed_deposit: float,
    proposed_lease_months: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if current_user.role != "renter":
        raise HTTPException(
            status_code=403,
            detail="Renter access required."
        )

    negotiation = (
        db.query(Negotiation)
        .filter(Negotiation.id == negotiation_id)
        .first()
    )
    if not negotiation:
        raise HTTPException(
            status_code=404,
            detail="Negotiation not found."
        )
    if str(negotiation.renter_id) != str(current_user.id):
        raise HTTPException(
            status_code=403,
            detail="You can only respond to your own negotiations."
        )

    agent = NegotiationAgent(db)

    result = agent.respond_to_counteroffer(
        negotiation_id=negotiation_id,
        proposed_rent=proposed_rent,
        proposed_deposit=proposed_deposit,
        proposed_lease_months=proposed_lease_months
    )

    return {
        "success": True,
        **result
    }


@app.get("/api/agents/negotiations")
def list_renter_negotiations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if current_user.role != "renter":
        raise HTTPException(
            status_code=403,
            detail="Renter access required."
        )

    records = (
        db.query(Negotiation, Room, Property)
        .join(Room, Negotiation.room_id == Room.id)
        .join(Property, Room.property_id == Property.id)
        .filter(Negotiation.renter_id == current_user.id)
        .order_by(Negotiation.started_at.desc())
        .all()
    )

    offers_by_negotiation = {
        str(negotiation.id): []
        for negotiation, _, _ in records
    }
    if records:
        offers = (
            db.query(NegotiationOffer)
            .filter(
                NegotiationOffer.negotiation_id.in_(
                    [negotiation.id for negotiation, _, _ in records]
                )
            )
            .order_by(
                NegotiationOffer.round_number.asc(),
                NegotiationOffer.created_at.asc()
            )
            .all()
        )
        for offer in offers:
            offers_by_negotiation[str(offer.negotiation_id)].append({
                "offer_id": str(offer.id),
                "offered_by": offer.offered_by,
                "offered_rent": float(offer.offered_rent),
                "offered_deposit": float(offer.offered_deposit),
                "offered_lease_months": offer.offered_lease_months,
                "round_number": offer.round_number,
                "decision": offer.decision
            })

    negotiations = []
    for negotiation, room, property_record in records:
        stored_offers = offers_by_negotiation[str(negotiation.id)]
        agreed_terms = None
        if (
            negotiation.agreed_rent is not None
            and negotiation.agreed_deposit is not None
            and negotiation.agreed_lease_months is not None
        ):
            agreed_terms = {
                "monthly_rent": float(negotiation.agreed_rent),
                "deposit": float(negotiation.agreed_deposit),
                "lease_months": negotiation.agreed_lease_months
            }

        negotiations.append({
            "negotiation_id": str(negotiation.id),
            "status": negotiation.status,
            "round_number": max(
                (offer["round_number"] for offer in stored_offers),
                default=0
            ),
            "room": {
                "room_id": str(room.id),
                "room_name": room.room_name,
                "room_type": room.room_type,
                "monthly_rent": float(room.monthly_rent),
                "deposit_amount": float(room.deposit_amount),
                "lease_months": room.lease_months,
                "area": property_record.area,
                "property_name": property_record.property_name,
                "address": property_record.address,
                "inclusions": {
                    "wifi": room.wifi_included,
                    "water": room.water_included,
                    "electricity": room.electricity_included
                }
            },
            "offers": stored_offers,
            "agreed_terms": agreed_terms
        })

    return {
        "success": True,
        "message": "Renter negotiations retrieved successfully.",
        "total": len(negotiations),
        "negotiations": negotiations
    }


@app.get("/api/agents/provider/negotiations")
def list_provider_negotiations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if current_user.role != "provider":
        raise HTTPException(
            status_code=403,
            detail="Provider access required."
        )

    records = (
        db.query(Negotiation, Room, Property, User)
        .join(Room, Negotiation.room_id == Room.id)
        .join(Property, Room.property_id == Property.id)
        .join(User, Negotiation.renter_id == User.id)
        .filter(
            Property.provider_id == current_user.id,
            Negotiation.provider_id == current_user.id
        )
        .order_by(Negotiation.started_at.desc())
        .all()
    )

    offers_by_negotiation = {
        str(negotiation.id): []
        for negotiation, _, _, _ in records
    }
    if records:
        offers = (
            db.query(NegotiationOffer)
            .filter(
                NegotiationOffer.negotiation_id.in_(
                    [negotiation.id for negotiation, _, _, _ in records]
                )
            )
            .order_by(
                NegotiationOffer.round_number.asc(),
                NegotiationOffer.created_at.asc()
            )
            .all()
        )
        for offer in offers:
            offers_by_negotiation[str(offer.negotiation_id)].append({
                "offer_id": str(offer.id),
                "offered_by": offer.offered_by,
                "offered_rent": float(offer.offered_rent),
                "offered_deposit": float(offer.offered_deposit),
                "offered_lease_months": offer.offered_lease_months,
                "round_number": offer.round_number,
                "decision": offer.decision,
            })

    negotiations = []
    for negotiation, room, property_record, renter in records:
        stored_offers = offers_by_negotiation[str(negotiation.id)]
        agreed_terms = None
        if (
            negotiation.agreed_rent is not None
            and negotiation.agreed_deposit is not None
            and negotiation.agreed_lease_months is not None
        ):
            agreed_terms = {
                "monthly_rent": float(negotiation.agreed_rent),
                "deposit": float(negotiation.agreed_deposit),
                "lease_months": negotiation.agreed_lease_months,
            }

        negotiations.append({
            "negotiation_id": str(negotiation.id),
            "status": negotiation.status,
            "round_number": max(
                (offer["round_number"] for offer in stored_offers),
                default=0,
            ),
            "started_at": (
                negotiation.started_at.isoformat()
                if negotiation.started_at else None
            ),
            "completed_at": (
                negotiation.completed_at.isoformat()
                if negotiation.completed_at else None
            ),
            "room": {
                "room_id": str(room.id),
                "room_name": room.room_name,
                "room_type": room.room_type,
                "monthly_rent": float(room.monthly_rent),
                "deposit_amount": float(room.deposit_amount),
                "lease_months": room.lease_months,
                "area": property_record.area,
                "property_name": property_record.property_name,
                "address": property_record.address,
                "inclusions": {
                    "wifi": room.wifi_included,
                    "water": room.water_included,
                    "electricity": room.electricity_included,
                },
            },
            "renter": {
                "renter_id": str(renter.id),
                "full_name": renter.full_name,
                "email": renter.email,
                "phone_number": renter.phone_number,
            },
            "offers": stored_offers,
            "agreed_terms": agreed_terms,
        })

    return {
        "success": True,
        "message": "Provider negotiations retrieved successfully.",
        "total": len(negotiations),
        "negotiations": negotiations,
    }


# =========================================================
# BOOKING AGENT - CONFIRM BOOKING
# =========================================================
@app.post("/api/agents/booking/{negotiation_id}/confirm")
def confirm_booking(
    negotiation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if current_user.role != "renter":
        raise HTTPException(
            status_code=403,
            detail="Renter access required."
        )

    negotiation = (
        db.query(Negotiation)
        .filter(Negotiation.id == negotiation_id)
        .first()
    )
    if not negotiation:
        raise HTTPException(
            status_code=404,
            detail="Negotiation not found."
        )
    if str(negotiation.renter_id) != str(current_user.id):
        raise HTTPException(
            status_code=403,
            detail="You can only confirm bookings for your own negotiations."
        )

    agent = BookingAgent(db)

    return agent.create_booking(negotiation_id)


@app.get("/api/agents/bookings")
def list_renter_bookings(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if current_user.role != "renter":
        raise HTTPException(
            status_code=403,
            detail="Renter access required."
        )

    records = (
        db.query(Booking, Room, Property)
        .join(Room, Booking.room_id == Room.id)
        .join(Property, Room.property_id == Property.id)
        .filter(Booking.renter_id == current_user.id)
        .order_by(Booking.created_at.desc())
        .all()
    )

    bookings = [
        {
            "booking_id": str(booking.id),
            "negotiation_id": (
                str(booking.negotiation_id)
                if booking.negotiation_id else None
            ),
            "move_in_date": booking.move_in_date.isoformat(),
            "move_out_date": (
                booking.move_out_date.isoformat()
                if booking.move_out_date else None
            ),
            "agreed_rent": float(booking.agreed_rent),
            "agreed_deposit": float(booking.agreed_deposit),
            "agreed_lease_months": booking.agreed_lease_months,
            "status": booking.status,
            "created_at": (
                booking.created_at.isoformat()
                if booking.created_at else None
            ),
            "room": {
                "room_id": str(room.id),
                "room_name": room.room_name,
                "room_type": room.room_type,
                "monthly_rent": float(room.monthly_rent),
                "deposit_amount": float(room.deposit_amount),
                "lease_months": room.lease_months,
                "area": property_record.area,
                "property_name": property_record.property_name,
                "address": property_record.address,
                "inclusions": {
                    "wifi": room.wifi_included,
                    "water": room.water_included,
                    "electricity": room.electricity_included
                }
            }
        }
        for booking, room, property_record in records
    ]

    return {
        "success": True,
        "message": "Renter bookings retrieved successfully.",
        "total": len(bookings),
        "bookings": bookings
    }


@app.get("/api/agents/provider/bookings")
def list_provider_bookings(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if current_user.role != "provider":
        raise HTTPException(
            status_code=403,
            detail="Provider access required."
        )

    records = (
        db.query(Booking, Room, Property, User)
        .join(Room, Booking.room_id == Room.id)
        .join(Property, Room.property_id == Property.id)
        .join(User, Booking.renter_id == User.id)
        .filter(Property.provider_id == current_user.id)
        .order_by(Booking.created_at.desc())
        .all()
    )

    bookings = [
        {
            "booking_id": str(booking.id),
            "move_in_date": booking.move_in_date.isoformat(),
            "move_out_date": (
                booking.move_out_date.isoformat()
                if booking.move_out_date else None
            ),
            "agreed_rent": float(booking.agreed_rent),
            "agreed_deposit": float(booking.agreed_deposit),
            "agreed_lease_months": booking.agreed_lease_months,
            "status": booking.status,
            "created_at": (
                booking.created_at.isoformat()
                if booking.created_at else None
            ),
            "room": {
                "room_id": str(room.id),
                "room_name": room.room_name,
                "room_type": room.room_type,
                "property_name": property_record.property_name,
                "area": property_record.area,
                "address": property_record.address,
                "inclusions": {
                    "wifi": room.wifi_included,
                    "water": room.water_included,
                    "electricity": room.electricity_included,
                },
            },
            "renter": {
                "renter_id": str(renter.id),
                "full_name": renter.full_name,
                "email": renter.email,
                "phone_number": renter.phone_number,
            },
        }
        for booking, room, property_record, renter in records
    ]

    return {
        "success": True,
        "message": "Provider bookings retrieved successfully.",
        "total": len(bookings),
        "bookings": bookings,
    }


# =========================================================
# ADMIN AUTHENTICATION TEST
# =========================================================

@app.get("/api/admin/auth-check")
def admin_auth_check(
    current_admin: User = Depends(require_admin)
):
    return {
        "success": True,
        "message": "Admin authentication successful!",
        "admin": {
            "id": str(current_admin.id),
            "name": current_admin.full_name,
            "email": current_admin.email,
            "role": current_admin.role
        }
    }


@app.get("/api/admin/dashboard")
def get_admin_dashboard(
    current_admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    user_stats = db.execute(text("""
        SELECT
            COUNT(*) AS total_users,
            COUNT(*) FILTER (WHERE role = 'renter') AS total_renters,
            COUNT(*) FILTER (WHERE role = 'provider') AS total_landlords,
            COUNT(*) FILTER (WHERE role = 'admin') AS total_admins,
            COUNT(*) FILTER (WHERE account_status = 'pending') AS pending_users,
            COUNT(*) FILTER (WHERE account_status = 'active') AS active_users,
            COUNT(*) FILTER (WHERE account_status = 'suspended') AS suspended_users
        FROM public.users
    """)).mappings().one()

    property_stats = db.execute(text("""
        SELECT
            COUNT(*) AS total_properties,
            COUNT(*) FILTER (
                WHERE verification_status = 'pending'
            ) AS pending_properties,
            COUNT(*) FILTER (
                WHERE verification_status = 'verified'
            ) AS verified_properties,
            COUNT(*) FILTER (
                WHERE verification_status = 'rejected'
            ) AS rejected_properties
        FROM public.properties
    """)).mappings().one()

    return {
        "success": True,
        "message": "Admin dashboard statistics retrieved successfully.",
        "admin": {
            "id": str(current_admin.id),
            "name": current_admin.full_name
        },
        "users": dict(user_stats),
        "properties": dict(property_stats)
    }




# =========================================================
# ADMIN - GET ALL LANDLORDS / PROVIDERS
# =========================================================

@app.get("/api/admin/landlords")
def get_all_landlords(
    status: str = None,
    current_admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    allowed_statuses = [
        "pending",
        "active",
        "rejected",
        "suspended"
    ]

    if status and status not in allowed_statuses:
        raise HTTPException(
            status_code=400,
            detail="Invalid account status."
        )

    query = """
        SELECT
            id,
            full_name,
            email,
            phone_number,
            account_status,
            created_at,
            updated_at
        FROM public.users
        WHERE role = 'provider'
    """

    params = {}

    if status:
        query += " AND account_status = :status"
        params["status"] = status

    query += " ORDER BY created_at DESC"

    landlords = db.execute(
        text(query),
        params
    ).mappings().all()

    return {
        "success": True,
        "message": "Landlord accounts retrieved successfully.",
        "total": len(landlords),
        "landlords": [
            {
                "id": str(landlord["id"]),
                "full_name": landlord["full_name"],
                "email": landlord["email"],
                "phone_number": landlord["phone_number"],
                "account_status": landlord["account_status"],
                "created_at": (
                    landlord["created_at"].isoformat()
                    if landlord["created_at"] else None
                ),
                "updated_at": (
                    landlord["updated_at"].isoformat()
                    if landlord["updated_at"] else None
                )
            }
            for landlord in landlords
        ]
    }



# =========================================================
# ADMIN - GET INDIVIDUAL LANDLORD / PROVIDER DETAILS
# =========================================================

@app.get("/api/admin/landlords/{provider_id}")
def get_landlord_details(
    provider_id: str,
    current_admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    landlord = db.execute(text("""
        SELECT
            id,
            full_name,
            email,
            phone_number,
            role,
            account_status,
            created_at,
            updated_at
        FROM public.users
        WHERE id = :provider_id
          AND role = 'provider'
    """), {
        "provider_id": provider_id
    }).mappings().first()

    if not landlord:
        raise HTTPException(
            status_code=404,
            detail="Landlord account not found."
        )

    return {
        "success": True,
        "message": "Landlord details retrieved successfully.",
        "landlord": {
            "id": str(landlord["id"]),
            "full_name": landlord["full_name"],
            "email": landlord["email"],
            "phone_number": landlord["phone_number"],
            "role": landlord["role"],
            "account_status": landlord["account_status"],
            "created_at": (
                landlord["created_at"].isoformat()
                if landlord["created_at"] else None
            ),
            "updated_at": (
                landlord["updated_at"].isoformat()
                if landlord["updated_at"] else None
            )
        }
    }



# =========================================================
# ADMIN - APPROVE LANDLORD / PROVIDER ACCOUNT
# =========================================================

@app.patch("/api/admin/landlords/{provider_id}/approve")
def approve_landlord(
    provider_id: str,
    current_admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    try:
        # Approve only providers whose current status is pending.
        landlord = db.execute(text("""
            UPDATE public.users
            SET
                account_status = 'active',
                updated_at = now()
            WHERE
                id = :provider_id
                AND role = 'provider'
                AND account_status = 'pending'
            RETURNING id, full_name, email, account_status
        """), {
            "provider_id": provider_id
        }).mappings().first()

        if not landlord:
            raise HTTPException(
                status_code=404,
                detail="Pending landlord account not found."
            )

        # Record the administrator's action.
        db.execute(text("""
            INSERT INTO public.admin_activity_logs (
                admin_id,
                action,
                target_type,
                target_id,
                details
            )
            VALUES (
                :admin_id,
                'approve_provider',
                'user',
                :target_id,
                jsonb_build_object(
                    'provider_name', CAST(:provider_name AS TEXT),
                    'provider_email', CAST(:provider_email AS TEXT)
                )
            )
        """), {
            "admin_id": str(current_admin.id),
            "target_id": str(landlord["id"]),
            "provider_name": landlord["full_name"],
            "provider_email": landlord["email"]
        })

        db.commit()

        return {
            "success": True,
            "message": "Landlord account approved successfully.",
            "landlord": {
                "id": str(landlord["id"]),
                "full_name": landlord["full_name"],
                "email": landlord["email"],
                "account_status": landlord["account_status"]
            }
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception as error:
        db.rollback()
        print("APPROVE LANDLORD ERROR:", repr(error), flush=True)
        raise HTTPException(
            status_code=500,
            detail="An error occurred while approving the landlord account."
        )


# =========================================================
# ADMIN - REJECT LANDLORD / PROVIDER ACCOUNT
# =========================================================

@app.patch("/api/admin/landlords/{provider_id}/reject")
def reject_landlord(
    provider_id: str,
    current_admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    try:
        landlord = db.execute(text("""
            UPDATE public.users
            SET
                account_status = 'rejected',
                updated_at = now()
            WHERE
                id = :provider_id
                AND role = 'provider'
                AND account_status = 'pending'
            RETURNING id, full_name, email, account_status
        """), {
            "provider_id": provider_id
        }).mappings().first()

        if not landlord:
            raise HTTPException(
                status_code=404,
                detail="Pending landlord account not found."
            )

        db.execute(text("""
            INSERT INTO public.admin_activity_logs (
                admin_id,
                action,
                target_type,
                target_id,
                details
            )
            VALUES (
                :admin_id,
                'reject_provider',
                'user',
                :target_id,
                jsonb_build_object(
                    'provider_name', CAST(:provider_name AS TEXT),
                    'provider_email', CAST(:provider_email AS TEXT)
                )
            )
        """), {
            "admin_id": str(current_admin.id),
            "target_id": str(landlord["id"]),
            "provider_name": landlord["full_name"],
            "provider_email": landlord["email"]
        })

        db.commit()

        return {
            "success": True,
            "message": "Landlord account rejected successfully.",
            "landlord": {
                "id": str(landlord["id"]),
                "full_name": landlord["full_name"],
                "email": landlord["email"],
                "account_status": landlord["account_status"]
            }
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception as error:
        db.rollback()
        print("REJECT LANDLORD ERROR:", repr(error), flush=True)
        raise HTTPException(
            status_code=500,
            detail="An error occurred while rejecting the landlord account."
        )



# =========================================================
# ADMIN - SUSPEND LANDLORD / PROVIDER ACCOUNT
# =========================================================

@app.patch("/api/admin/landlords/{provider_id}/suspend")
def suspend_landlord(
    provider_id: str,
    current_admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    try:
        landlord = db.execute(text("""
            UPDATE public.users
            SET
                account_status = 'suspended',
                updated_at = now()
            WHERE
                id = :provider_id
                AND role = 'provider'
                AND account_status = 'active'
            RETURNING id, full_name, email, account_status
        """), {
            "provider_id": provider_id
        }).mappings().first()

        if not landlord:
            raise HTTPException(
                status_code=404,
                detail="Active landlord account not found."
            )

        db.execute(text("""
            INSERT INTO public.admin_activity_logs (
                admin_id,
                action,
                target_type,
                target_id,
                details
            )
            VALUES (
                :admin_id,
                'suspend_provider',
                'user',
                :target_id,
                jsonb_build_object(
                    'provider_name', CAST(:provider_name AS TEXT),
                    'provider_email', CAST(:provider_email AS TEXT)
                )
            )
        """), {
            "admin_id": str(current_admin.id),
            "target_id": str(landlord["id"]),
            "provider_name": landlord["full_name"],
            "provider_email": landlord["email"]
        })

        db.commit()

        return {
            "success": True,
            "message": "Landlord account suspended successfully.",
            "landlord": {
                "id": str(landlord["id"]),
                "full_name": landlord["full_name"],
                "email": landlord["email"],
                "account_status": landlord["account_status"]
            }
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception as error:
        db.rollback()
        print("SUSPEND LANDLORD ERROR:", repr(error), flush=True)
        raise HTTPException(
            status_code=500,
            detail="An error occurred while suspending the landlord account."
        )



# =========================================================
# ADMIN - REACTIVATE LANDLORD / PROVIDER ACCOUNT
# =========================================================

@app.patch("/api/admin/landlords/{provider_id}/reactivate")
def reactivate_landlord(
    provider_id: str,
    current_admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    try:
        landlord = db.execute(text("""
            UPDATE public.users
            SET
                account_status = 'active',
                updated_at = now()
            WHERE
                id = :provider_id
                AND role = 'provider'
                AND account_status = 'suspended'
            RETURNING id, full_name, email, account_status
        """), {
            "provider_id": provider_id
        }).mappings().first()

        if not landlord:
            raise HTTPException(
                status_code=404,
                detail="Suspended landlord account not found."
            )

        db.execute(text("""
            INSERT INTO public.admin_activity_logs (
                admin_id,
                action,
                target_type,
                target_id,
                details
            )
            VALUES (
                :admin_id,
                'reactivate_provider',
                'user',
                :target_id,
                jsonb_build_object(
                    'provider_name', CAST(:provider_name AS TEXT),
                    'provider_email', CAST(:provider_email AS TEXT)
                )
            )
        """), {
            "admin_id": str(current_admin.id),
            "target_id": str(landlord["id"]),
            "provider_name": landlord["full_name"],
            "provider_email": landlord["email"]
        })

        db.commit()

        return {
            "success": True,
            "message": "Landlord account reactivated successfully.",
            "landlord": {
                "id": str(landlord["id"]),
                "full_name": landlord["full_name"],
                "email": landlord["email"],
                "account_status": landlord["account_status"]
            }
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception as error:
        db.rollback()
        print("REACTIVATE LANDLORD ERROR:", repr(error), flush=True)
        raise HTTPException(
            status_code=500,
            detail="An error occurred while reactivating the landlord account."
        )



# =========================================================
# ADMIN - GET ALL PROPERTIES
# =========================================================

@app.get("/api/admin/properties")
def get_all_properties(
    status: str = None,
    current_admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    allowed_statuses = [
        "pending",
        "verified",
        "rejected"
    ]

    if status and status not in allowed_statuses:
        raise HTTPException(
            status_code=400,
            detail="Invalid property verification status."
        )

    query = """
        SELECT
            p.id,
            p.provider_id,
            p.property_name,
            p.address,
            p.area,
            p.description,
            p.verification_status,
            p.created_at,
            p.updated_at,
            u.full_name AS provider_name,
            u.email AS provider_email
        FROM public.properties AS p
        JOIN public.users AS u
            ON p.provider_id = u.id
        WHERE u.role = 'provider'
    """

    params = {}

    if status:
        query += " AND p.verification_status = :status"
        params["status"] = status

    query += " ORDER BY p.created_at DESC"

    properties = db.execute(
        text(query),
        params
    ).mappings().all()

    return {
        "success": True,
        "message": "Properties retrieved successfully.",
        "total": len(properties),
        "properties": [
            {
                "id": str(prop["id"]),
                "provider_id": str(prop["provider_id"]),
                "provider_name": prop["provider_name"],
                "provider_email": prop["provider_email"],
                "property_name": prop["property_name"],
                "address": prop["address"],
                "area": prop["area"],
                "description": prop["description"],
                "verification_status": prop["verification_status"],
                "created_at": (
                    prop["created_at"].isoformat()
                    if prop["created_at"] else None
                ),
                "updated_at": (
                    prop["updated_at"].isoformat()
                    if prop["updated_at"] else None
                )
            }
            for prop in properties
        ]
    }


# =========================================================
# ADMIN - GET INDIVIDUAL PROPERTY DETAILS
# =========================================================

@app.get("/api/admin/properties/{property_id}")
def get_property_details(
    property_id: str,
    current_admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    prop = db.execute(text("""
        SELECT
            p.id,
            p.provider_id,
            p.property_name,
            p.address,
            p.area,
            p.description,
            p.verification_status,
            p.created_at,
            p.updated_at,
            u.full_name AS provider_name,
            u.email AS provider_email,
            u.phone_number AS provider_phone
        FROM public.properties AS p
        JOIN public.users AS u
            ON p.provider_id = u.id
        WHERE
            p.id = :property_id
            AND u.role = 'provider'
    """), {
        "property_id": property_id
    }).mappings().first()

    if not prop:
        raise HTTPException(
            status_code=404,
            detail="Property not found."
        )

    return {
        "success": True,
        "message": "Property details retrieved successfully.",
        "property": {
            "id": str(prop["id"]),
            "provider_id": str(prop["provider_id"]),
            "provider_name": prop["provider_name"],
            "provider_email": prop["provider_email"],
            "provider_phone": prop["provider_phone"],
            "property_name": prop["property_name"],
            "address": prop["address"],
            "area": prop["area"],
            "description": prop["description"],
            "verification_status": prop["verification_status"],
            "created_at": (
                prop["created_at"].isoformat()
                if prop["created_at"] else None
            ),
            "updated_at": (
                prop["updated_at"].isoformat()
                if prop["updated_at"] else None
            )
        }
    }



# =========================================================
# ADMIN - APPROVE PROPERTY
# =========================================================

@app.patch("/api/admin/properties/{property_id}/approve")
def approve_property(
    property_id: str,
    current_admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    try:
        prop = db.execute(text("""
            UPDATE public.properties
            SET
                verification_status = 'verified',
                updated_at = now()
            WHERE
                id = :property_id
                AND verification_status = 'pending'
            RETURNING id, provider_id, property_name, address,
                      verification_status
        """), {
            "property_id": property_id
        }).mappings().first()

        if not prop:
            raise HTTPException(
                status_code=404,
                detail="Pending property not found."
            )

        provider = db.execute(text("""
            SELECT full_name, email
            FROM public.users
            WHERE id = :provider_id
        """), {
            "provider_id": str(prop["provider_id"])
        }).mappings().first()

        db.execute(text("""
            INSERT INTO public.admin_activity_logs (
                admin_id,
                action,
                target_type,
                target_id,
                details
            )
            VALUES (
                :admin_id,
                'approve_property',
                'property',
                :target_id,
                jsonb_build_object(
                    'property_name', CAST(:property_name AS TEXT),
                    'address', CAST(:address AS TEXT),
                    'provider_name', CAST(:provider_name AS TEXT),
                    'provider_email', CAST(:provider_email AS TEXT)
                )
            )
        """), {
            "admin_id": str(current_admin.id),
            "target_id": str(prop["id"]),
            "property_name": prop["property_name"],
            "address": prop["address"],
            "provider_name": provider["full_name"] if provider else "Unknown",
            "provider_email": provider["email"] if provider else "Unknown"
        })

        db.commit()

        return {
            "success": True,
            "message": "Property approved successfully.",
            "property": {
                "id": str(prop["id"]),
                "property_name": prop["property_name"],
                "address": prop["address"],
                "verification_status": prop["verification_status"]
            }
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception as error:
        db.rollback()
        print("APPROVE PROPERTY ERROR:", repr(error), flush=True)
        raise HTTPException(
            status_code=500,
            detail="An error occurred while approving the property."
        )



# =========================================================
# ADMIN - REJECT PROPERTY
# =========================================================

@app.patch("/api/admin/properties/{property_id}/reject")
def reject_property(
    property_id: str,
    current_admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    try:
        prop = db.execute(text("""
            UPDATE public.properties
            SET
                verification_status = 'rejected',
                updated_at = now()
            WHERE
                id = :property_id
                AND verification_status = 'pending'
            RETURNING id, provider_id, property_name, address,
                      verification_status
        """), {
            "property_id": property_id
        }).mappings().first()

        if not prop:
            raise HTTPException(
                status_code=404,
                detail="Pending property not found."
            )

        provider = db.execute(text("""
            SELECT full_name, email
            FROM public.users
            WHERE id = :provider_id
        """), {
            "provider_id": str(prop["provider_id"])
        }).mappings().first()

        db.execute(text("""
            INSERT INTO public.admin_activity_logs (
                admin_id,
                action,
                target_type,
                target_id,
                details
            )
            VALUES (
                :admin_id,
                'reject_property',
                'property',
                :target_id,
                jsonb_build_object(
                    'property_name', CAST(:property_name AS TEXT),
                    'address', CAST(:address AS TEXT),
                    'provider_name', CAST(:provider_name AS TEXT),
                    'provider_email', CAST(:provider_email AS TEXT)
                )
            )
        """), {
            "admin_id": str(current_admin.id),
            "target_id": str(prop["id"]),
            "property_name": prop["property_name"],
            "address": prop["address"],
            "provider_name": provider["full_name"] if provider else "Unknown",
            "provider_email": provider["email"] if provider else "Unknown"
        })

        db.commit()

        return {
            "success": True,
            "message": "Property rejected successfully.",
            "property": {
                "id": str(prop["id"]),
                "property_name": prop["property_name"],
                "address": prop["address"],
                "verification_status": prop["verification_status"]
            }
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception as error:
        db.rollback()
        print("REJECT PROPERTY ERROR:", repr(error), flush=True)
        raise HTTPException(
            status_code=500,
            detail="An error occurred while rejecting the property."
        )



# =========================================================
# ADMIN - VIEW ACTIVITY LOGS
# =========================================================

@app.get("/api/admin/activity-logs")
def get_admin_activity_logs(
    action: str = None,
    target_type: str = None,
    limit: int = 20,
    offset: int = 0,
    current_admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    try:
        # Validate pagination
        if limit < 1 or limit > 100:
            raise HTTPException(
                status_code=400,
                detail="Limit must be between 1 and 100."
            )

        if offset < 0:
            raise HTTPException(
                status_code=400,
                detail="Offset cannot be negative."
            )

        # Build filters safely
        filters = []
        params = {
            "limit": limit,
            "offset": offset
        }

        if action:
            filters.append("l.action = :action")
            params["action"] = action

        if target_type:
            if target_type not in ["user", "property"]:
                raise HTTPException(
                    status_code=400,
                    detail="Target type must be user or property."
                )

            filters.append("l.target_type = :target_type")
            params["target_type"] = target_type

        where_clause = ""
        if filters:
            where_clause = "WHERE " + " AND ".join(filters)

        # Retrieve activity logs
        logs = db.execute(text(f"""
            SELECT
                l.id,
                l.admin_id,
                u.full_name AS admin_name,
                l.action,
                l.target_type,
                l.target_id,
                l.details,
                l.created_at
            FROM public.admin_activity_logs l
            LEFT JOIN public.users u
                ON u.id = l.admin_id
            {where_clause}
            ORDER BY l.created_at DESC
            LIMIT :limit
            OFFSET :offset
        """), params).mappings().all()

        # Count matching records
        total = db.execute(text(f"""
            SELECT COUNT(*)
            FROM public.admin_activity_logs l
            {where_clause}
        """), {
            key: value
            for key, value in params.items()
            if key not in ["limit", "offset"]
        }).scalar()

        return {
            "success": True,
            "message": "Activity logs retrieved successfully.",
            "total": total,
            "limit": limit,
            "offset": offset,
            "activity_logs": [
                {
                    "id": str(log["id"]),
                    "admin_id": str(log["admin_id"]),
                    "admin_name": log["admin_name"],
                    "action": log["action"],
                    "target_type": log["target_type"],
                    "target_id": str(log["target_id"]),
                    "details": log["details"],
                    "created_at": (
                        log["created_at"].isoformat()
                        if log["created_at"] else None
                    )
                }
                for log in logs
            ]
        }

    except HTTPException:
        raise

    except Exception as error:
        print("GET ADMIN ACTIVITY LOGS ERROR:", repr(error), flush=True)
        raise HTTPException(
            status_code=500,
            detail="An error occurred while retrieving activity logs."
        )


# =========================================================
# ADMIN - VIEW ALL USERS
# =========================================================

@app.get("/api/admin/users")
def get_admin_users(
    role: str = None,
    status: str = None,
    limit: int = 20,
    offset: int = 0,
    current_admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    try:
        # Validate pagination
        if limit < 1 or limit > 100:
            raise HTTPException(
                status_code=400,
                detail="Limit must be between 1 and 100."
            )

        if offset < 0:
            raise HTTPException(
                status_code=400,
                detail="Offset cannot be negative."
            )

        # Validate role
        if role and role not in ["renter", "provider"]:
            raise HTTPException(
                status_code=400,
                detail="Role must be renter or provider."
            )

        # Validate account status
        allowed_statuses = [
            "active",
            "pending",
            "rejected",
            "suspended"
        ]

        if status and status not in allowed_statuses:
            raise HTTPException(
                status_code=400,
                detail="Invalid account status."
            )

        # Build filters
        filters = ["role IN ('renter', 'provider')"]

        params = {
            "limit": limit,
            "offset": offset
        }

        if role:
            filters.append("role = :role")
            params["role"] = role

        if status:
            filters.append("account_status = :status")
            params["status"] = status

        where_clause = ""
        if filters:
            where_clause = "WHERE " + " AND ".join(filters)

        # Retrieve users
        users = db.execute(text(f"""
            SELECT
                id,
                full_name,
                email,
                phone_number,
                role,
                account_status,
                created_at,
                updated_at
            FROM public.users
            {where_clause}
            ORDER BY created_at DESC
            LIMIT :limit
            OFFSET :offset
        """), params).mappings().all()

        # Count matching users
        total = db.execute(text(f"""
            SELECT COUNT(*)
            FROM public.users
            {where_clause}
        """), {
            key: value
            for key, value in params.items()
            if key not in ["limit", "offset"]
        }).scalar()

        return {
            "success": True,
            "message": "Users retrieved successfully.",
            "total": total,
            "limit": limit,
            "offset": offset,
            "users": [
                {
                    "id": str(user["id"]),
                    "full_name": user["full_name"],
                    "email": user["email"],
                    "phone_number": user["phone_number"],
                    "role": user["role"],
                    "account_status": user["account_status"],
                    "created_at": (
                        user["created_at"].isoformat()
                        if user["created_at"] else None
                    ),
                    "updated_at": (
                        user["updated_at"].isoformat()
                        if user["updated_at"] else None
                    )
                }
                for user in users
            ]
        }

    except HTTPException:
        raise

    except Exception as error:
        print("GET ADMIN USERS ERROR:", repr(error), flush=True)
        raise HTTPException(
            status_code=500,
            detail="An error occurred while retrieving users."
        )



# =========================================================
# ADMIN - VIEW INDIVIDUAL USER DETAILS
# =========================================================

@app.get("/api/admin/users/{user_id}")
def get_admin_user_details(
    user_id: str,
    current_admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    try:
        user = db.execute(text("""
            SELECT
                id,
                full_name,
                email,
                phone_number,
                role,
                account_status,
                created_at,
                updated_at
            FROM public.users
            WHERE
                id = :user_id
                AND role IN ('renter', 'provider')
        """), {
            "user_id": user_id
        }).mappings().first()

        if not user:
            raise HTTPException(
                status_code=404,
                detail="User not found."
            )

        return {
            "success": True,
            "message": "User details retrieved successfully.",
            "user": {
                "id": str(user["id"]),
                "full_name": user["full_name"],
                "email": user["email"],
                "phone_number": user["phone_number"],
                "role": user["role"],
                "account_status": user["account_status"],
                "created_at": (
                    user["created_at"].isoformat()
                    if user["created_at"] else None
                ),
                "updated_at": (
                    user["updated_at"].isoformat()
                    if user["updated_at"] else None
                )
            }
        }

    except HTTPException:
        raise

    except Exception as error:
        print("GET ADMIN USER DETAILS ERROR:", repr(error), flush=True)
        raise HTTPException(
            status_code=500,
            detail="An error occurred while retrieving user details."
        )


# =========================================================
# ADMIN - SUSPEND RENTER ACCOUNT
# =========================================================

@app.patch("/api/admin/users/{user_id}/suspend")
def suspend_renter(
    user_id: str,
    current_admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    try:
        renter = db.execute(text("""
            UPDATE public.users
            SET
                account_status = 'suspended',
                updated_at = NOW()
            WHERE
                id = :user_id
                AND role = 'renter'
                AND account_status = 'active'
            RETURNING id, full_name, email
        """), {
            "user_id": user_id
        }).mappings().first()

        if not renter:
            db.rollback()
            raise HTTPException(
                status_code=404,
                detail="Active renter not found."
            )

        db.execute(text("""
            INSERT INTO public.admin_activity_logs (
                admin_id,
                action,
                target_type,
                target_id,
                details,
                created_at
            )
            VALUES (
                :admin_id,
                'suspend_renter',
                'user',
                :target_id,
                jsonb_build_object(
                    'renter_name', CAST(:renter_name AS TEXT),
                    'renter_email', CAST(:renter_email AS TEXT)
                ),
                NOW()
            )
        """), {
            "admin_id": current_admin.id,
            "target_id": renter["id"],
            "renter_name": renter["full_name"],
            "renter_email": renter["email"]
        })

        db.commit()

        return {
            "success": True,
            "message": "Renter account suspended successfully.",
            "renter": {
                "id": str(renter["id"]),
                "full_name": renter["full_name"],
                "email": renter["email"],
                "account_status": "suspended"
            }
        }

    except HTTPException:
        raise

    except Exception as error:
        db.rollback()
        print("SUSPEND RENTER ERROR:", repr(error), flush=True)
        raise HTTPException(
            status_code=500,
            detail="An error occurred while suspending the renter."
        )



# =========================================================
# ADMIN - REACTIVATE RENTER ACCOUNT
# =========================================================

@app.patch("/api/admin/users/{user_id}/reactivate")
def reactivate_renter(
    user_id: str,
    current_admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    try:
        renter = db.execute(text("""
            UPDATE public.users
            SET
                account_status = 'active',
                updated_at = NOW()
            WHERE
                id = :user_id
                AND role = 'renter'
                AND account_status = 'suspended'
            RETURNING id, full_name, email
        """), {
            "user_id": user_id
        }).mappings().first()

        if not renter:
            db.rollback()
            raise HTTPException(
                status_code=404,
                detail="Suspended renter not found."
            )

        db.execute(text("""
            INSERT INTO public.admin_activity_logs (
                admin_id,
                action,
                target_type,
                target_id,
                details,
                created_at
            )
            VALUES (
                :admin_id,
                'reactivate_renter',
                'user',
                :target_id,
                jsonb_build_object(
                    'renter_name', CAST(:renter_name AS TEXT),
                    'renter_email', CAST(:renter_email AS TEXT)
                ),
                NOW()
            )
        """), {
            "admin_id": current_admin.id,
            "target_id": renter["id"],
            "renter_name": renter["full_name"],
            "renter_email": renter["email"]
        })

        db.commit()

        return {
            "success": True,
            "message": "Renter account reactivated successfully.",
            "renter": {
                "id": str(renter["id"]),
                "full_name": renter["full_name"],
                "email": renter["email"],
                "account_status": "active"
            }
        }

    except HTTPException:
        raise

    except Exception as error:
        db.rollback()
        print("REACTIVATE RENTER ERROR:", repr(error), flush=True)
        raise HTTPException(
            status_code=500,
            detail="An error occurred while reactivating the renter."
        )

