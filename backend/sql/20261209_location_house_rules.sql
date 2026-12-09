-- Add property-level location and house-rule details without rewriting existing rows.
ALTER TABLE public.properties
ADD COLUMN IF NOT EXISTS specific_location TEXT NOT NULL DEFAULT '';

ALTER TABLE public.properties
ADD COLUMN IF NOT EXISTS house_rules JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.properties
ADD COLUMN IF NOT EXISTS quiet_hours_start VARCHAR(5);

ALTER TABLE public.properties
ADD COLUMN IF NOT EXISTS additional_house_rules TEXT;
