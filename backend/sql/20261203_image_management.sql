-- BoardPoint image management migration
-- Run this in Supabase SQL Editor after reviewing the existing schema.

ALTER TABLE public.users
ADD COLUMN IF NOT EXISTS profile_photo_url TEXT;

CREATE TABLE IF NOT EXISTS public.property_images (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
    image_url TEXT NOT NULL,
    is_primary BOOLEAN NOT NULL DEFAULT false,
    display_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.room_images (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    image_url TEXT NOT NULL,
    is_primary BOOLEAN NOT NULL DEFAULT false,
    display_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_property_images_property
ON public.property_images(property_id, display_order);

CREATE INDEX IF NOT EXISTS idx_room_images_room
ON public.room_images(room_id, display_order);

CREATE UNIQUE INDEX IF NOT EXISTS uq_property_primary_image
ON public.property_images(property_id)
WHERE is_primary;

CREATE UNIQUE INDEX IF NOT EXISTS uq_room_primary_image
ON public.room_images(room_id)
WHERE is_primary;

ALTER TABLE public.property_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_images ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public listing property images" ON public.property_images;
CREATE POLICY "Public listing property images"
ON public.property_images FOR SELECT
USING (true);

DROP POLICY IF EXISTS "Providers manage property images" ON public.property_images;
CREATE POLICY "Providers manage property images"
ON public.property_images FOR ALL
USING (
    EXISTS (
        SELECT 1
        FROM public.properties p
        JOIN public.users u ON u.id = p.provider_id
        WHERE p.id = property_images.property_id
          AND u.auth_user_id = auth.uid()
          AND u.role = 'provider'
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.properties p
        JOIN public.users u ON u.id = p.provider_id
        WHERE p.id = property_images.property_id
          AND u.auth_user_id = auth.uid()
          AND u.role = 'provider'
    )
);

DROP POLICY IF EXISTS "Public listing room images" ON public.room_images;
CREATE POLICY "Public listing room images"
ON public.room_images FOR SELECT
USING (true);

DROP POLICY IF EXISTS "Providers manage room images" ON public.room_images;
CREATE POLICY "Providers manage room images"
ON public.room_images FOR ALL
USING (
    EXISTS (
        SELECT 1
        FROM public.rooms r
        JOIN public.properties p ON p.id = r.property_id
        JOIN public.users u ON u.id = p.provider_id
        WHERE r.id = room_images.room_id
          AND u.auth_user_id = auth.uid()
          AND u.role = 'provider'
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.rooms r
        JOIN public.properties p ON p.id = r.property_id
        JOIN public.users u ON u.id = p.provider_id
        WHERE r.id = room_images.room_id
          AND u.auth_user_id = auth.uid()
          AND u.role = 'provider'
    )
);
