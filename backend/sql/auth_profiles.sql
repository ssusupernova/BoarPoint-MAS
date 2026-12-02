-- Apply after schema.sql in the Supabase project. Review existing grants and
-- link any pre-existing BoardPoint accounts before enabling public signup.
BEGIN;

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.users FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_my_boardpoint_profile()
RETURNS TABLE (id uuid, role varchar, account_status varchar)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT u.id, u.role, u.account_status
  FROM public.users AS u
  WHERE u.auth_user_id = (SELECT auth.uid());
$$;

REVOKE ALL ON FUNCTION public.get_my_boardpoint_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_boardpoint_profile() TO authenticated;

CREATE OR REPLACE FUNCTION public.create_boardpoint_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  requested_role text := NEW.raw_user_meta_data ->> 'requested_role';
  requested_name text := nullif(btrim(NEW.raw_user_meta_data ->> 'full_name'), '');
BEGIN
  -- Admin identities are provisioned separately by the team. The metadata
  -- is an input only at signup and cannot grant an administrative role.
  IF NEW.email IS NULL OR requested_role IS NULL
    OR requested_role NOT IN ('renter', 'provider') OR requested_name IS NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.users (auth_user_id, full_name, email, role, account_status)
  VALUES (
    NEW.id, left(requested_name, 150), NEW.email, requested_role,
    CASE WHEN requested_role = 'provider' THEN 'pending' ELSE 'active' END
  )
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.create_boardpoint_profile() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS boardpoint_on_auth_user_created ON auth.users;
CREATE TRIGGER boardpoint_on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.create_boardpoint_profile();

COMMIT;
