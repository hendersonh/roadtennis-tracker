# Database Governance Rules

- **Documentation-Before-Drift**: No schema changes to `prisma` or Turso Vector Indexes without a PROPOSED ADR in Y-Statement format.
- **No-Scan Policy**: Every query path for match lookups and player rankings must have 100% index coverage.
- **Type-Safety Mandate**: All API responses must be validated against a Zod schema.
- **Environment Isolation**: Test runners must target `test.db`. `test.db` must be wiped and re-migrated before every sweep.
- **Virtual RLS**: All player PII must be protected via Row-Level Security policies.