-- Ejecutar como propietario de las tablas. Crear antes empleo_mcp como LOGIN
-- sin pertenencia a otros roles y guardar su contraseña como secreto en Neon.
BEGIN;
GRANT USAGE ON SCHEMA public TO empleo_mcp;
GRANT SELECT ON offer_summary, opportunities, applications, publications,
  companies, sources, follow_up_actions, opportunity_events, opportunity_merges,
  rejection_reasons, history_state TO empleo_mcp;
GRANT INSERT, UPDATE ON opportunities, applications, publications,
  follow_up_actions, opportunity_merges TO empleo_mcp;
GRANT INSERT ON companies, opportunity_events, sources, rejection_reasons TO empleo_mcp;
GRANT DELETE ON publications, applications TO empleo_mcp;
GRANT UPDATE (namespace) ON sources TO empleo_mcp;
GRANT UPDATE (name) ON rejection_reasons TO empleo_mcp;
GRANT UPDATE (revision) ON history_state TO empleo_mcp;
GRANT SELECT (id, opportunity_id, version), UPDATE (opportunity_id, version)
  ON search_candidates TO empleo_mcp;
ALTER ROLE empleo_mcp SET statement_timeout = '10s';
ALTER ROLE empleo_mcp SET lock_timeout = '3s';
COMMIT;
