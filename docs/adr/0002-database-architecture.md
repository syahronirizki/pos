# ADR 0002: Database Architecture & Multi-Tenancy

## Status
Accepted

## Context
The POS application must support multiple tenants (businesses), each with multiple branches, while ensuring data isolation, performance, and audit compliance.

## Decision

### Multi-Tenancy Strategy: Shared Database, Shared Schema (Discriminator Column)

All tables include a `tenantId` column with foreign key to `Tenant` table. Row-level security enforced at application layer (with future RLS migration).

### Key Design Patterns

1. **Immutable Inventory Ledger**
   - Never UPDATE inventory quantity directly
   - Every change creates an `InventoryMovement` record
   - Current quantity derived from `Inventory` table (cached) + validated against movements
   - Enables full audit trail, discrepancy analysis, time-travel queries

2. **Soft Deletes for Audit-Critical Entities**
   - `deletedAt` timestamp on: Product, Customer, Transaction (void), Employee
   - Unique constraints use partial indexes: `WHERE deletedAt IS NULL`
   - Hard delete only via admin purge job (GDPR compliance)

3. **Optimistic Concurrency Control**
   - `version` field (Int) on high-contention entities: Inventory, Transaction
   - Server Actions check version on update
   - Retry with exponential backoff on conflict

4. **Composite Indexes for Query Patterns**
   - Tenant + Branch + Date (transactions, movements)
   - Tenant + Status + Date (orders, transfers)
   - Product + Branch (inventory lookups)

5. **JSON Columns for Flexible Data**
   - `settings` on Tenant, Branch (configurable per context)
   - `attributes` on ProductVariant (size, color, etc.)
   - `metadata` on Payment (provider-specific)
   - `tierRules` on Discount (volume tiers)

### PostgreSQL-Specific Features Used

- **Decimal** for all monetary values (15,2) - no floating point errors
- **Decimal(15,3)** for quantities - supports fractional units (kg, meters)
- **Enum types** for status fields - schema-level validation
- **Partial indexes** for soft deletes
- **Generated columns** (future) for computed fields like `totalAmount`
- **Advisory locks** (future) for distributed locking on inventory

### Migration Strategy

- Prisma Migrate for schema changes
- Seeded data for: Roles, Permissions, System Settings
- Environment-specific: `DATABASE_URL` per environment
- CI/CD runs `prisma migrate deploy` on staging/prod

## Alternatives Considered

### Separate Database per Tenant
**Pros:** Perfect isolation, simple backup/restore per tenant
**Cons:** Schema migration complexity, connection pooling waste, not cost-effective for SMB

### Separate Schema per Tenant
**Pros:** Good isolation, shared connection pool
**Cons:** Migration complexity, cross-tenant queries difficult

### Row-Level Security (RLS) Only
**Pros:** Database-enforced isolation
**Cons:** Complex policy management, debugging difficulty, connection pooling issues with `SET ROW SECURITY`

## Consequences

### Positive
- Simple mental model: all queries filter by `tenantId`
- Efficient connection pooling
- Easy cross-tenant reporting (super admin)
- Straightforward backup/restore

### Negative
- Application must never forget `tenantId` filter
- No database-enforced isolation (mitigated by middleware + tests)
- Large tables need partitioning (future)

## Mitigation
- Middleware automatically adds `tenantId` to all Prisma queries
- Integration tests verify tenant isolation
- `tenantId` required in all Server Action inputs
- Future: PostgreSQL RLS as defense-in-depth

## References
- [Multi-Tenancy Patterns](https://www.prisma.io/docs/guides/database/multi-tenancy)
- [Prisma Decimal Handling](https://www.prisma.io/docs/orm/prisma-schema/data-types/decimal-type)