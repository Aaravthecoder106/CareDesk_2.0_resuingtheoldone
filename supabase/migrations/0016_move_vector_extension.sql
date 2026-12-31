-- =============================================================================
-- 0016 — Move pgvector extension out of public schema
-- Zero dependent columns/functions found in public schema (dep_count = 0).
-- =============================================================================

CREATE SCHEMA IF NOT EXISTS extensions;
ALTER EXTENSION vector SET SCHEMA extensions;
