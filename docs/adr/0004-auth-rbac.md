# ADR 0004: Authentication & Role-Based Access Control

## Status
Accepted

## Context
The POS application requires secure authentication with granular permissions for different roles (Super Admin, Owner, Manager, Cashier, Inventory Staff) across multiple branches.

## Decision

### Authentication: NextAuth.js v5 (Auth.js)

**Provider Strategy:**
1. **Credentials Provider** - Email/password (primary)
2. **PIN Provider** - 4-6 digit PIN for quick POS login (cashiers)
3. **Future:** OAuth (Google, Microsoft) for admin users

**Session Strategy:**
- JWT tokens (stateless, edge-compatible)
- Short-lived access tokens (15 min)
- Refresh tokens stored in HttpOnly cookies (7 days)
- Session includes: `userId`, `tenantId`, `employeeId`, `role`, `permissions[]`, `branchId`

**Security Features:**
- bcrypt password hashing (cost factor 12)
- Rate limiting: 5 attempts/15min per IP
- Account lockout: 10 failed attempts → 30 min lockout
- Secure session cookies: `HttpOnly`, `Secure`, `SameSite=Lax`
- CSRF protection via NextAuth.js built-in

### Authorization: Permission-Based RBAC

#### Permission Model
```
Role → [Permission] (many-to-many)
Employee → Role (many-to-one)
User → Employee (one-to-one, optional)
```

#### Permission Granularity
| Resource | Actions |
|----------|---------|
| `user` | create, read, update, delete |
| `role` | manage |
| `permission` | manage |
| `branch` | create, read, update, delete |
| `product` | create, read, update, delete, archive, bulk_import, bulk_export |
| `inventory` | read, adjust, transfer, opname, purchase_order, receive, valuation |
| `transaction` | create, read, hold, resume, cancel, refund, void, reprint |
| `payment` | process, refund, reconcile |
| `customer` | create, read, update, delete, loyalty |
| `employee` | create, read, update, delete, shift_manage |
| `report` | sales, inventory, financial, employee, export |
| `settings` | general, tax, payment, receipt |

Total: ~40 permissions across 13 resources

#### Default Roles

| Role | Permissions |
|------|-------------|
| SUPER_ADMIN | All permissions across all tenants |
| OWNER | All permissions within tenant |
| MANAGER | All except: user/role/permission management, branch delete |
| CASHIER | transaction:create/read/hold/resume/cancel, payment:process, customer:read/create, product:read, own shift |
| INVENTORY_STAFF | product:read/create/update, inventory:read/adjust/transfer/opname/receive, purchase_order:*, supplier:* |

### Enforcement Layers

#### 1. Middleware (Route Protection)
```typescript
// middleware.ts
export async function middleware(request: NextRequest) {
  const session = await auth();
  if (!session && isProtectedRoute(request.nextUrl.pathname)) {
    return redirect('/login');
  }
  if (session && !hasTenantAccess(session, request)) {
    return redirect('/unauthorized');
  }
  return NextResponse.next();
}
```

#### 2. Server Components (Data Access)
```typescript
// Server Component
const session = await auth();
if (!hasPermission(session, 'product:create')) {
  notFound(); // or return null
}
const products = await prisma.product.findMany({ where: { tenantId: session.tenantId } });
```

#### 3. Server Actions (Mutation Protection)
```typescript
// actions/products.ts
export async function createProduct(data: ProductInput) {
  const session = await auth();
  if (!hasPermission(session, 'product:create')) {
    return { success: false, error: 'FORBIDDEN' };
  }
  // ... create product
}
```

#### 4. API Routes (External Access)
```typescript
// api/products/route.ts
export async function POST(request: NextRequest) {
  const session = await auth();
  if (!hasPermission(session, 'product:create')) {
    return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
  }
  // ...
}
```

#### 5. Frontend (UI Hiding)
```tsx
// components/layout/Sidebar.tsx
{hasPermission('product:create') && (
  <SidebarItem href="/products/new">Add Product</SidebarItem>
)}
```

### Branch-Level Access Control

- Employees assigned to one or more branches
- Cashiers only see data for their assigned branch
- Managers see all branches in their tenant
- Super Admin sees all tenants

```typescript
// Branch context in session
interface SessionUser {
  branchId?: string;        // Primary branch
  branchIds?: string[];     // All assigned branches
  canSwitchBranch: boolean; // Manager+
}
```

### Audit Logging

Every sensitive action creates an `AuditLog` entry:
- Login/logout (success + failed)
- Password/PIN change
- Permission/role changes
- Data exports
- Bulk operations
- Refunds, voids, cancellations
- Inventory adjustments
- Settings changes

Fields: `tenantId`, `userId`, `employeeId`, `action`, `entityType`, `entityId`, `oldValues`, `newValues`, `ipAddress`, `userAgent`, `metadata`

### PIN Authentication (POS Quick Login)

- Separate from main password
- 4-6 digits, hashed with bcrypt
- Only valid for: `/pos` route, cashier role
- Rate limited: 3 attempts → 5 min lockout
- Expires: 90 days (configurable)
- Biometric fallback (WebAuthn - future)

## Alternatives Considered

### Clerk / Auth0 / Supabase Auth
**Pros:** Managed, less code, built-in UI
**Cons:** Vendor lock-in, cost at scale, less control over session data, PIN flow not native

### Custom JWT + Middleware
**Pros:** Full control
**Cons:** Reinventing wheel, easy to get wrong, no provider ecosystem

### Session Cookies Only (No JWT)
**Pros:** Simpler, revocable
**Cons:** Doesn't work on Edge, CSRF complexity, no stateless scaling

## Consequences

### Positive
- Self-hosted, no vendor dependency
- Granular permissions map to business needs
- Audit trail for compliance
- PIN flow optimized for POS speed
- Edge-compatible for performance

### Negative
- More code to maintain than managed auth
- Permission matrix complexity
- Session sync across tabs (mitigated by broadcast channel)

## Mitigation
- Permission matrix in code (single source of truth)
- Automated tests for RBAC enforcement
- Admin UI for permission management
- Session broadcast for multi-tab sync

## References
- [NextAuth.js v5 Documentation](https://authjs.dev)
- [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
- [RBAC Best Practices](https://www.nist.gov/rbac)