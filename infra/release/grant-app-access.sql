DO $$
DECLARE
    app_table record;
BEGIN
    FOR app_table IN
        SELECT schemaname, tablename
        FROM pg_tables
        WHERE schemaname = 'public'
          AND tableowner = current_user
          AND tablename <> '_sqlx_migrations'
    LOOP
        EXECUTE format(
            'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE %I.%I TO dailp_app',
            app_table.schemaname, app_table.tablename
        );
    END LOOP;
END
$$;
