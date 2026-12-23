-- ============================================================================
-- Permisos para gestionar usuarios reales del Sistema Integral (public.usuarios)
-- desde el módulo de Prótesis usando los roles `admin_protesis` y `user_protesis`.
--
-- IMPORTANTE:
--   Ejecutar este script conectado a la base de datos `centro_comunitario`
--   como `admin_comunitario` (dueño de `public.usuarios` y `public.sedes_usuarios`)
--   o como `postgres` (superusuario).
--   Los roles de módulo (`admin_protesis` / `user_protesis`) no pueden
--   otorgarse permisos a sí mismos sobre tablas de otro dueño.
-- ============================================================================

BEGIN;

DO $$
DECLARE
    role_name TEXT;
BEGIN
    FOREACH role_name IN ARRAY ARRAY['admin_protesis', 'user_protesis']
    LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
            EXECUTE format('GRANT SELECT, INSERT, UPDATE ON TABLE public.usuarios TO %I', role_name);
            EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.sedes_usuarios TO %I', role_name);

            IF to_regclass('public.usuarios_id_usuario_seq') IS NOT NULL THEN
                EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE public.usuarios_id_usuario_seq TO %I', role_name);
            END IF;

            IF to_regclass('public.sedes_usuarios_id_sede_usuario_seq') IS NOT NULL THEN
                EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE public.sedes_usuarios_id_sede_usuario_seq TO %I', role_name);
            END IF;
        END IF;
    END LOOP;
END $$;

-- Políticas RLS de respaldo en `public.usuarios` solo si RLS está activo
-- y no existe ya la política general `policy_todos_demas`.
DO $$
DECLARE
    rls_usuarios BOOLEAN;
    has_todos_demas BOOLEAN;
    target_roles TEXT := '';
BEGIN
    SELECT c.relrowsecurity
    INTO rls_usuarios
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'usuarios';

    SELECT EXISTS (
        SELECT 1
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'usuarios'
          AND policyname = 'policy_todos_demas'
    )
    INTO has_todos_demas;

    IF COALESCE(rls_usuarios, FALSE) AND NOT COALESCE(has_todos_demas, FALSE) THEN
        SELECT string_agg(quote_ident(r.rolname), ', ' ORDER BY r.rolname)
        INTO target_roles
        FROM pg_roles r
        WHERE r.rolname IN ('admin_protesis', 'user_protesis');

        IF target_roles IS NOT NULL AND target_roles <> '' THEN
            DROP POLICY IF EXISTS protesis_select_usuarios ON public.usuarios;
            DROP POLICY IF EXISTS protesis_insert_usuarios ON public.usuarios;
            DROP POLICY IF EXISTS protesis_update_usuarios ON public.usuarios;

            EXECUTE format(
                'CREATE POLICY protesis_select_usuarios ON public.usuarios FOR SELECT TO %s USING (rol ~* %L)',
                target_roles,
                '(^|,)\s*(protesis_(administrador|ayudante)|protesis|administrador|superadmin)\s*(,|$)'
            );

            EXECUTE format(
                'CREATE POLICY protesis_insert_usuarios ON public.usuarios FOR INSERT TO %s WITH CHECK (rol ~* %L AND rol !~* %L)',
                target_roles,
                '(^|,)\s*protesis_(administrador|ayudante)\s*(,|$)',
                '(^|,)\s*(administrador|superadmin)\s*(,|$)'
            );

            EXECUTE format(
                'CREATE POLICY protesis_update_usuarios ON public.usuarios FOR UPDATE TO %s USING (rol ~* %L AND rol !~* %L) WITH CHECK (rol ~* %L)',
                target_roles,
                '(^|,)\s*(protesis_(administrador|ayudante)|protesis)\s*(,|$)',
                '(^|,)\s*(administrador|superadmin)\s*(,|$)',
                '(^|,)\s*protesis_(administrador|ayudante)\s*(,|$)'
            );
        END IF;
    END IF;
END $$;

COMMIT;
