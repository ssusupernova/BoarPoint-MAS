
-- =========================================================
-- BOARDPOINT DATABASE SCHEMA
-- Multi-Agent Accommodation Booking System
-- PostgreSQL / Supabase
-- =========================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =========================================================
-- 1. USERS
-- Stores renter and provider account profiles.
-- =========================================================

CREATE TABLE IF NOT EXISTS public.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID UNIQUE,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    role VARCHAR(20) NOT NULL
        CHECK (role IN ('renter', 'provider', 'admin')),
    phone_number VARCHAR(30),
    account_status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (account_status IN ('active', 'pending', 'suspended')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =========================================================
-- 2. PROPERTIES
-- Stores boarding house/property information.
-- =========================================================

CREATE TABLE IF NOT EXISTS public.properties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id UUID NOT NULL REFERENCES public.users(id),
    property_name VARCHAR(150) NOT NULL,
    address TEXT NOT NULL,
    area VARCHAR(150) NOT NULL,
    specific_location TEXT NOT NULL DEFAULT '',
    house_rules JSONB NOT NULL DEFAULT '[]'::jsonb,
    quiet_hours_start VARCHAR(5),
    additional_house_rules TEXT,
    description TEXT,
    verification_status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (verification_status IN ('pending', 'verified', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =========================================================
-- 3. ROOMS
-- Stores individual accommodation listings.
-- =========================================================

CREATE TABLE IF NOT EXISTS public.rooms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL REFERENCES public.properties(id),
    room_name VARCHAR(150) NOT NULL,
    room_type VARCHAR(50) NOT NULL,
    monthly_rent NUMERIC(10,2) NOT NULL CHECK (monthly_rent >= 0),
    deposit_amount NUMERIC(10,2) NOT NULL DEFAULT 0
        CHECK (deposit_amount >= 0),
    lease_months INTEGER NOT NULL CHECK (lease_months > 0),
    description TEXT,

    wifi_included BOOLEAN NOT NULL DEFAULT FALSE,
    water_included BOOLEAN NOT NULL DEFAULT FALSE,
    electricity_included BOOLEAN NOT NULL DEFAULT FALSE,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =========================================================
-- 4. ROOM AVAILABILITY
-- Stores room availability periods.
-- =========================================================

CREATE TABLE IF NOT EXISTS public.room_availability (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID NOT NULL REFERENCES public.rooms(id),
    available_from DATE NOT NULL,
    available_until DATE,
    status VARCHAR(20) NOT NULL DEFAULT 'available'
        CHECK (status IN ('available', 'unavailable', 'maintenance')),

    CHECK (
        available_until IS NULL
        OR available_until >= available_from
    ),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =========================================================
-- 5. RENTER PREFERENCES
-- Stores renter accommodation requirements and priorities.
-- =========================================================

CREATE TABLE IF NOT EXISTS public.renter_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    renter_id UUID NOT NULL REFERENCES public.users(id),
    preferred_area VARCHAR(150) NOT NULL,
    preferred_room_type VARCHAR(50),

    min_rent NUMERIC(10,2) NOT NULL DEFAULT 0,
    max_rent NUMERIC(10,2) NOT NULL,
    max_deposit NUMERIC(10,2) NOT NULL DEFAULT 999999,

    preferred_lease_months INTEGER,
    min_lease_months INTEGER,
    max_lease_months INTEGER,

    move_in_date DATE NOT NULL,
    move_in_until DATE,

    wifi_required BOOLEAN NOT NULL DEFAULT FALSE,
    water_required BOOLEAN NOT NULL DEFAULT FALSE,
    electricity_required BOOLEAN NOT NULL DEFAULT FALSE,

    rent_priority NUMERIC(5,2) NOT NULL DEFAULT 0.25,
    deposit_priority NUMERIC(5,2) NOT NULL DEFAULT 0.25,
    lease_priority NUMERIC(5,2) NOT NULL DEFAULT 0.25,
    inclusion_priority NUMERIC(5,2) NOT NULL DEFAULT 0.25,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CHECK (max_rent >= min_rent),
    CHECK (rent_priority >= 0),
    CHECK (deposit_priority >= 0),
    CHECK (lease_priority >= 0),
    CHECK (inclusion_priority >= 0),
    CHECK (move_in_until IS NULL OR move_in_until >= move_in_date),
    CHECK (
        min_lease_months IS NULL
        OR max_lease_months IS NULL
        OR max_lease_months >= min_lease_months
    )
);

-- =========================================================
-- 6. NEGOTIATIONS
-- Stores negotiation sessions between renter and provider.
-- =========================================================

CREATE TABLE IF NOT EXISTS public.negotiations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID NOT NULL REFERENCES public.rooms(id),
    renter_id UUID NOT NULL REFERENCES public.users(id),
    provider_id UUID NOT NULL REFERENCES public.users(id),

    status VARCHAR(30) NOT NULL DEFAULT 'pending'
        CHECK (status IN (
            'pending',
            'in_progress',
            'agreed',
            'no_agreement',
            'cancelled'
        )),

    proposed_rent NUMERIC(10,2),
    proposed_deposit NUMERIC(10,2),
    proposed_lease_months INTEGER,

    agreed_rent NUMERIC(10,2),
    agreed_deposit NUMERIC(10,2),
    agreed_lease_months INTEGER,

    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);

-- =========================================================
-- 7. NEGOTIATION OFFERS
-- Stores individual offers and counteroffers.
-- =========================================================

CREATE TABLE IF NOT EXISTS public.negotiation_offers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    negotiation_id UUID NOT NULL
        REFERENCES public.negotiations(id) ON DELETE CASCADE,

    offered_by VARCHAR(20) NOT NULL
        CHECK (offered_by IN ('renter_agent', 'provider_agent')),

    offered_rent NUMERIC(10,2) NOT NULL,
    offered_deposit NUMERIC(10,2) NOT NULL,
    offered_lease_months INTEGER NOT NULL,

    round_number INTEGER NOT NULL CHECK (round_number > 0),

    decision VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (decision IN ('pending', 'accepted', 'rejected', 'countered')),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (negotiation_id, round_number)
);

-- =========================================================
-- 8. BOOKINGS
-- Stores booking requests and confirmed reservations.
-- =========================================================

CREATE TABLE IF NOT EXISTS public.bookings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID NOT NULL REFERENCES public.rooms(id),
    renter_id UUID NOT NULL REFERENCES public.users(id),
    provider_id UUID NOT NULL REFERENCES public.users(id),
    negotiation_id UUID REFERENCES public.negotiations(id),

    move_in_date DATE NOT NULL,
    move_out_date DATE,

    agreed_rent NUMERIC(10,2) NOT NULL,
    agreed_deposit NUMERIC(10,2) NOT NULL,
    agreed_lease_months INTEGER NOT NULL,

    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN (
            'pending',
            'confirmed',
            'rejected',
            'cancelled',
            'completed'
        )),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CHECK (move_out_date IS NULL OR move_out_date > move_in_date)
);

-- =========================================================
-- 9. PREVENT OVERLAPPING CONFIRMED BOOKINGS
-- A room cannot have overlapping confirmed booking periods.
-- =========================================================

CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE public.bookings
ADD CONSTRAINT no_overlapping_confirmed_bookings
EXCLUDE USING gist (
    room_id WITH =,
    daterange(move_in_date, move_out_date, '[)') WITH &&
)
WHERE (status = 'confirmed');

-- =========================================================
-- 10. INDEXES
-- Improves common lookup operations.
-- =========================================================

CREATE INDEX IF NOT EXISTS idx_properties_provider
ON public.properties(provider_id);

CREATE INDEX IF NOT EXISTS idx_rooms_property
ON public.rooms(property_id);

CREATE INDEX IF NOT EXISTS idx_rooms_active
ON public.rooms(is_active);

CREATE INDEX IF NOT EXISTS idx_availability_room
ON public.room_availability(room_id);

CREATE INDEX IF NOT EXISTS idx_preferences_renter
ON public.renter_preferences(renter_id);

CREATE INDEX IF NOT EXISTS idx_negotiations_renter
ON public.negotiations(renter_id);

CREATE INDEX IF NOT EXISTS idx_negotiations_provider
ON public.negotiations(provider_id);

CREATE INDEX IF NOT EXISTS idx_offers_negotiation
ON public.negotiation_offers(negotiation_id);

CREATE INDEX IF NOT EXISTS idx_bookings_room
ON public.bookings(room_id);

CREATE INDEX IF NOT EXISTS idx_bookings_renter
ON public.bookings(renter_id);

CREATE INDEX IF NOT EXISTS idx_bookings_status
ON public.bookings(status);

-- =========================================================
-- BOARDPOINT SCHEMA COMPLETE
-- =========================================================
