from sqlalchemy import (
    Column,
    String,
    Text,
    Boolean,
    Integer,
    Numeric,
    Date,
    DateTime,
    ForeignKey,
    UniqueConstraint,
    text,
    func,
)
from sqlalchemy.dialects.postgresql import UUID, JSONB

from app.database import Base


# ==========================================
# 1. USERS
# ==========================================

class User(Base):
    __tablename__ = "users"

    id = Column(UUID(as_uuid=True), primary_key=True,
                server_default=text("gen_random_uuid()"))
    auth_user_id = Column(UUID(as_uuid=True), unique=True, nullable=True)
    full_name = Column(String, nullable=False)
    email = Column(String, nullable=False)
    role = Column(String, nullable=False)
    phone_number = Column(String, nullable=True)
    profile_photo_url = Column(Text, nullable=True)
    account_status = Column(String, nullable=False,
                            server_default=text("'active'"))
    created_at = Column(DateTime(timezone=True), nullable=False,
                        server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False,
                        server_default=func.now(), onupdate=func.now())


# ==========================================
# 2. PROPERTIES
# ==========================================

class Property(Base):
    __tablename__ = "properties"

    id = Column(UUID(as_uuid=True), primary_key=True,
                server_default=text("gen_random_uuid()"))
    provider_id = Column(UUID(as_uuid=True),
                         ForeignKey("users.id"), nullable=False)
    property_name = Column(String, nullable=False)
    address = Column(Text, nullable=False)
    area = Column(String, nullable=False)
    specific_location = Column(Text, nullable=False, server_default=text("''"))
    house_rules = Column(
        JSONB,
        nullable=False,
        server_default=text("'[]'::jsonb")
    )
    quiet_hours_start = Column(String(5), nullable=True)
    additional_house_rules = Column(Text, nullable=True)
    description = Column(Text, nullable=True)
    verification_status = Column(String, nullable=False,
                                 server_default=text("'pending'"))
    created_at = Column(DateTime(timezone=True), nullable=False,
                        server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False,
                        server_default=func.now(), onupdate=func.now())


# ==========================================
# 3. ROOMS
# ==========================================

class Room(Base):
    __tablename__ = "rooms"

    id = Column(UUID(as_uuid=True), primary_key=True,
                server_default=text("gen_random_uuid()"))
    property_id = Column(UUID(as_uuid=True),
                         ForeignKey("properties.id"), nullable=False)
    room_name = Column(String, nullable=False)
    room_type = Column(String, nullable=False)
    monthly_rent = Column(Numeric, nullable=False)
    deposit_amount = Column(Numeric, nullable=False,
                            server_default=text("0"))
    lease_months = Column(Integer, nullable=False)
    description = Column(Text, nullable=True)
    wifi_included = Column(Boolean, nullable=False,
                           server_default=text("false"))
    water_included = Column(Boolean, nullable=False,
                             server_default=text("false"))
    electricity_included = Column(Boolean, nullable=False,
                                   server_default=text("false"))
    is_active = Column(Boolean, nullable=False,
                       server_default=text("true"))
    created_at = Column(DateTime(timezone=True), nullable=False,
                        server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False,
                        server_default=func.now(), onupdate=func.now())


class PropertyImage(Base):
    __tablename__ = "property_images"

    id = Column(UUID(as_uuid=True), primary_key=True,
                server_default=text("gen_random_uuid()"))
    property_id = Column(UUID(as_uuid=True),
                         ForeignKey("properties.id", ondelete="CASCADE"),
                         nullable=False)
    image_url = Column(Text, nullable=False)
    is_primary = Column(Boolean, nullable=False,
                        server_default=text("false"))
    display_order = Column(Integer, nullable=False,
                           server_default=text("0"))
    created_at = Column(DateTime(timezone=True), nullable=False,
                        server_default=func.now())


class RoomImage(Base):
    __tablename__ = "room_images"

    id = Column(UUID(as_uuid=True), primary_key=True,
                server_default=text("gen_random_uuid()"))
    room_id = Column(UUID(as_uuid=True),
                     ForeignKey("rooms.id", ondelete="CASCADE"),
                     nullable=False)
    image_url = Column(Text, nullable=False)
    is_primary = Column(Boolean, nullable=False,
                        server_default=text("false"))
    display_order = Column(Integer, nullable=False,
                           server_default=text("0"))
    created_at = Column(DateTime(timezone=True), nullable=False,
                        server_default=func.now())


# ==========================================
# 4. ROOM AVAILABILITY
# ==========================================

class RoomAvailability(Base):
    __tablename__ = "room_availability"

    id = Column(UUID(as_uuid=True), primary_key=True,
                server_default=text("gen_random_uuid()"))
    room_id = Column(UUID(as_uuid=True),
                     ForeignKey("rooms.id"), nullable=False)
    available_from = Column(Date, nullable=False)
    available_until = Column(Date, nullable=True)
    status = Column(String, nullable=False,
                    server_default=text("'available'"))
    created_at = Column(DateTime(timezone=True), nullable=False,
                        server_default=func.now())


# ==========================================
# 5. RENTER PREFERENCES
# ==========================================

class RenterPreference(Base):
    __tablename__ = "renter_preferences"

    id = Column(UUID(as_uuid=True), primary_key=True,
                server_default=text("gen_random_uuid()"))
    renter_id = Column(UUID(as_uuid=True),
                       ForeignKey("users.id"), nullable=False)
    preferred_area = Column(String, nullable=False)
    preferred_room_type = Column(String, nullable=True)

    min_rent = Column(Numeric, nullable=False, server_default=text("0"))
    max_rent = Column(Numeric, nullable=True)
    max_deposit = Column(Numeric, nullable=False,
                         server_default=text("999999"))

    preferred_lease_months = Column(Integer, nullable=True)
    min_lease_months = Column(Integer, nullable=True)
    max_lease_months = Column(Integer, nullable=True)

    move_in_date = Column(Date, nullable=False)
    move_in_until = Column(Date, nullable=True)

    wifi_required = Column(Boolean, nullable=False,
                           server_default=text("false"))
    water_required = Column(Boolean, nullable=False,
                             server_default=text("false"))
    electricity_required = Column(Boolean, nullable=False,
                                   server_default=text("false"))

    rent_priority = Column(Numeric, nullable=False,
                           server_default=text("0.25"))
    deposit_priority = Column(Numeric, nullable=False,
                              server_default=text("0.25"))
    lease_priority = Column(Numeric, nullable=False,
                            server_default=text("0.25"))
    inclusion_priority = Column(Numeric, nullable=False,
                                server_default=text("0.25"))

    created_at = Column(DateTime(timezone=True), nullable=False,
                        server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False,
                        server_default=func.now(), onupdate=func.now())


# ==========================================
# 6. NEGOTIATIONS
# ==========================================

class Negotiation(Base):
    __tablename__ = "negotiations"

    id = Column(UUID(as_uuid=True), primary_key=True,
                server_default=text("gen_random_uuid()"))
    room_id = Column(UUID(as_uuid=True),
                     ForeignKey("rooms.id"), nullable=False)
    renter_id = Column(UUID(as_uuid=True),
                       ForeignKey("users.id"), nullable=False)
    provider_id = Column(UUID(as_uuid=True),
                         ForeignKey("users.id"), nullable=False)

    status = Column(String, nullable=False,
                    server_default=text("'pending'"))

    proposed_rent = Column(Numeric, nullable=True)
    proposed_deposit = Column(Numeric, nullable=True)
    proposed_lease_months = Column(Integer, nullable=True)

    agreed_rent = Column(Numeric, nullable=True)
    agreed_deposit = Column(Numeric, nullable=True)
    agreed_lease_months = Column(Integer, nullable=True)

    started_at = Column(DateTime(timezone=True), nullable=False,
                        server_default=func.now())
    completed_at = Column(DateTime(timezone=True), nullable=True)


# ==========================================
# 7. NEGOTIATION OFFERS
# ==========================================

class NegotiationOffer(Base):
    __tablename__ = "negotiation_offers"

    __table_args__ = (
        UniqueConstraint(
            "negotiation_id",
            "round_number",
            name="uq_negotiation_offer_round"
        ),
    )

    id = Column(UUID(as_uuid=True), primary_key=True,
                server_default=text("gen_random_uuid()"))
    negotiation_id = Column(UUID(as_uuid=True),
                            ForeignKey("negotiations.id"), nullable=False)
    offered_by = Column(String, nullable=False)
    offered_rent = Column(Numeric, nullable=False)
    offered_deposit = Column(Numeric, nullable=False)
    offered_lease_months = Column(Integer, nullable=False)
    round_number = Column(Integer, nullable=False)
    decision = Column(String, nullable=False,
                      server_default=text("'pending'"))
    created_at = Column(DateTime(timezone=True), nullable=False,
                        server_default=func.now())


# ==========================================
# 8. BOOKINGS
# ==========================================

class Booking(Base):
    __tablename__ = "bookings"

    id = Column(UUID(as_uuid=True), primary_key=True,
                server_default=text("gen_random_uuid()"))
    room_id = Column(UUID(as_uuid=True),
                     ForeignKey("rooms.id"), nullable=False)
    renter_id = Column(UUID(as_uuid=True),
                       ForeignKey("users.id"), nullable=False)
    provider_id = Column(UUID(as_uuid=True),
                         ForeignKey("users.id"), nullable=False)
    negotiation_id = Column(UUID(as_uuid=True),
                            ForeignKey("negotiations.id"), nullable=True)

    move_in_date = Column(Date, nullable=False)
    move_out_date = Column(Date, nullable=True)

    agreed_rent = Column(Numeric, nullable=False)
    agreed_deposit = Column(Numeric, nullable=False)
    agreed_lease_months = Column(Integer, nullable=False)

    status = Column(String, nullable=False,
                    server_default=text("'pending'"))
    created_at = Column(DateTime(timezone=True), nullable=False,
                        server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False,
                        server_default=func.now(), onupdate=func.now())


# ==========================================
# 9. PROVIDER NEGOTIATION PREFERENCES
# ==========================================

class ProviderNegotiationPreference(Base):
    __tablename__ = "provider_negotiation_preferences"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()")
    )

    room_id = Column(
        UUID(as_uuid=True),
        ForeignKey("rooms.id", ondelete="CASCADE"),
        nullable=False,
        unique=True
    )

    min_rent = Column(
        Numeric,
        nullable=False,
        server_default=text("0")
    )

    min_deposit = Column(
        Numeric,
        nullable=False,
        server_default=text("0")
    )

    min_lease_months = Column(Integer, nullable=True)
    max_lease_months = Column(Integer, nullable=True)
    move_in_until = Column(Date, nullable=True)

    rent_negotiable = Column(
        Boolean,
        nullable=False,
        server_default=text("false")
    )

    deposit_negotiable = Column(
        Boolean,
        nullable=False,
        server_default=text("false")
    )

    lease_negotiable = Column(
        Boolean,
        nullable=False,
        server_default=text("false")
    )

    rent_weight = Column(
        Numeric,
        nullable=False,
        server_default=text("0.3333")
    )

    deposit_weight = Column(
        Numeric,
        nullable=False,
        server_default=text("0.3333")
    )

    lease_weight = Column(
        Numeric,
        nullable=False,
        server_default=text("0.3334")
    )

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now()
    )

    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now()
    )


# ==========================================
# 10. ADMIN ACTIVITY LOGS
# ==========================================

class AdminActivityLog(Base):
    __tablename__ = "admin_activity_logs"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()")
    )

    admin_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id"),
        nullable=False
    )

    action = Column(String(100), nullable=False)

    target_type = Column(String(50), nullable=False)

    target_id = Column(UUID(as_uuid=True), nullable=True)

    details = Column(JSONB, nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now()
    )

