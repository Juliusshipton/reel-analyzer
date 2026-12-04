BEGIN;

CREATE TABLE IF NOT EXISTS public.user_roles (
    user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    role text NOT NULL DEFAULT 'User'
        CHECK (role IN ('Admin', 'User')),
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.user_roles FROM anon, authenticated;
GRANT SELECT ON TABLE public.user_roles TO authenticated;

DROP POLICY IF EXISTS user_roles_select_own ON public.user_roles;
CREATE POLICY user_roles_select_own ON public.user_roles
    FOR SELECT TO authenticated
    USING (user_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.is_admin()
    RETURNS boolean
    LANGUAGE sql
    STABLE
    SECURITY DEFINER
    SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_roles
        WHERE user_id = (select auth.uid())
          AND role = 'Admin'
    );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

CREATE OR REPLACE FUNCTION public.handle_new_user_role()
    RETURNS trigger
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
AS $$
BEGIN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'User')
    ON CONFLICT (user_id) DO NOTHING;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user_role() FROM PUBLIC;

DROP TRIGGER IF EXISTS on_auth_user_role_created ON auth.users;
CREATE TRIGGER on_auth_user_role_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user_role();

INSERT INTO public.user_roles (user_id, role)
SELECT id, 'User'
FROM auth.users
ON CONFLICT (user_id) DO NOTHING;

DROP POLICY IF EXISTS automated_search_configs_own_rows
    ON public.automated_search_configs;
DROP POLICY IF EXISTS automated_search_configs_shared_access
    ON public.automated_search_configs;
DROP POLICY IF EXISTS automated_search_configs_authenticated_read
    ON public.automated_search_configs;
DROP POLICY IF EXISTS automated_search_configs_authenticated_insert
    ON public.automated_search_configs;
DROP POLICY IF EXISTS automated_search_configs_authenticated_update
    ON public.automated_search_configs;
DROP POLICY IF EXISTS automated_search_configs_admin_read
    ON public.automated_search_configs;
DROP POLICY IF EXISTS automated_search_configs_admin_insert
    ON public.automated_search_configs;
DROP POLICY IF EXISTS automated_search_configs_admin_update
    ON public.automated_search_configs;

CREATE POLICY automated_search_configs_admin_read
    ON public.automated_search_configs
    FOR SELECT TO authenticated
    USING (public.is_admin());

CREATE POLICY automated_search_configs_admin_insert
    ON public.automated_search_configs
    FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

CREATE POLICY automated_search_configs_admin_update
    ON public.automated_search_configs
    FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

COMMIT;
