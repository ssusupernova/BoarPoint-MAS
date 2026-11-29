
-- ==========================================
-- BOARDPOINT TEST DATA
-- For development and agent testing only
-- ==========================================

-- 1. USERS
INSERT INTO public.users (
    id, full_name, email, role, account_status
)
VALUES
(
    '11111111-1111-4111-8111-111111111111',
    'Test Renter One',
    'renter1@test.boardpoint.local',
    'renter',
    'active'
),
(
    '22222222-2222-4222-8222-222222222222',
    'Test Renter Two',
    'renter2@test.boardpoint.local',
    'renter',
    'active'
),
(
    '33333333-3333-4333-8333-333333333333',
    'Test Provider',
    'provider@test.boardpoint.local',
    'provider',
    'active'
);

-- 2. PROPERTY
INSERT INTO public.properties (
    id, provider_id, property_name,
    address, area, description, verification_status
)
VALUES (
    '44444444-4444-4444-8444-444444444444',
    '33333333-3333-4333-8333-333333333333',
    'BoardPoint Sample Boarding House',
    'Potol, Tambak Street',
    'Potol',
    'Sample property for testing the BoardPoint MAS.',
    'verified'
);

-- 3. ROOMS
INSERT INTO public.rooms (
    id, property_id, room_name, room_type,
    monthly_rent, deposit_amount, lease_months,
    description, wifi_included, water_included,
    electricity_included, is_active
)
VALUES
(
    '55555555-5555-4555-8555-555555555555',
    '44444444-4444-4444-8444-444444444444',
    'Sunny Private Room',
    'Private Room',
    4000, 3000, 6,
    'Private room with Wi-Fi and water.',
    TRUE, TRUE, FALSE, TRUE
),
(
    '66666666-6666-4666-8666-666666666666',
    '44444444-4444-4444-8444-444444444444',
    'Quiet Garden Room',
    'Private Room',
    5500, 4000, 12,
    'Quiet private room with complete inclusions.',
    TRUE, TRUE, TRUE, TRUE
),
(
    '77777777-7777-4777-8777-777777777777',
    '44444444-4444-4444-8444-444444444444',
    'City Shared Room',
    'Shared Room',
    2500, 1500, 3,
    'Affordable shared accommodation.',
    TRUE, FALSE, FALSE, TRUE
);

-- 4. ROOM AVAILABILITY
INSERT INTO public.room_availability (
    room_id, available_from, available_until, status
)
VALUES
(
    '55555555-5555-4555-8555-555555555555',
    '2026-12-01', NULL, 'available'
),
(
    '66666666-6666-4666-8666-666666666666',
    '2026-12-01', NULL, 'available'
),
(
    '77777777-7777-4777-8777-777777777777',
    '2026-12-01', NULL, 'available'
);

-- 5. RENTER PREFERENCES
INSERT INTO public.renter_preferences (
    renter_id, preferred_area, preferred_room_type,
    min_rent, max_rent, max_deposit,
    preferred_lease_months, min_lease_months,
    max_lease_months, move_in_date, move_in_until,
    wifi_required, water_required, electricity_required,
    rent_priority, deposit_priority,
    lease_priority, inclusion_priority
)
VALUES
(
    '11111111-1111-4111-8111-111111111111',
    'Potol', 'Private Room',
    3000, 5000, 3500,
    6, 6, 12,
    '2026-12-01', '2026-12-15',
    TRUE, TRUE, FALSE,
    0.40, 0.25, 0.15, 0.20
),
(
    '22222222-2222-4222-8222-222222222222',
    'Potol', 'Private Room',
    4500, 6500, 5000,
    12, 12, 12,
    '2026-12-01', '2026-12-15',
    TRUE, TRUE, TRUE,
    0.20, 0.15, 0.25, 0.40
);

-- 6. PROVIDER NEGOTIATION PREFERENCES
INSERT INTO public.provider_negotiation_preferences (
    room_id, min_rent, min_deposit,
    min_lease_months, max_lease_months,
    move_in_until,
    rent_negotiable, deposit_negotiable,
    lease_negotiable,
    rent_weight, deposit_weight, lease_weight
)
VALUES
(
    '55555555-5555-4555-8555-555555555555',
    3500, 2000, 6, 12,
    '2027-01-31',
    TRUE, TRUE, TRUE,
    0.50, 0.30, 0.20
),
(
    '66666666-6666-4666-8666-666666666666',
    5200, 3500, 12, 12,
    '2027-01-31',
    TRUE, TRUE, FALSE,
    0.40, 0.30, 0.30
),
(
    '77777777-7777-4777-8777-777777777777',
    2200, 1000, 3, 6,
    '2027-01-31',
    TRUE, TRUE, TRUE,
    0.50, 0.30, 0.20
);
