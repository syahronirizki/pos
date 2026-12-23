# CLAUDE.md - POS Pro Development Guide

**Last Updated:** 2026-12-23  
**Status:** Ready for staging deployment

---

## Quick Start

```bash
# Install
bun install

# Local development
bun run dev
# → http://localhost:3000

# Build & test
bun run build

# Database migrations
npx prisma migrate dev

# Seed test data
npx prisma db seed
```

---

## Project Structure

```
src/
├── app/                      # Next.js app routes
│   ├── dashboard/            # Management pages
│   │   ├── employees/        # Staff CRUD
│   │   ├── transactions/     # Transaction list & refunds
│   │   ├── products/         # Product CRUD
│   │   ├── inventory/        # Stock management
│   │   ├── settings/         # Shop settings
│   │   └── reports/          # Analytics & exports
│   ├── pos/                  # POS terminal (cashier UI)
│   └── login/                # Authentication
├── actions/                  # Server actions (business logic)
│   ├── transactions.ts       # Sales, refunds, holds
│   ├── products.ts           # Product & variant management
│   ├── employees.ts          # Staff & roles
│   ├── inventory.ts          # Stock movements
│   ├── dashboard.ts          # KPI queries
│   └── settings.ts           # Configuration
├── components/
│   ├── pos/                  # POS terminal components
│   │   ├── Cart.tsx          # Shopping cart
│   │   ├── ProductGrid.tsx   # Product browser
│   │   ├── PaymentModal.tsx  # Payment flow
│   │   └── ReceiptPrinter.tsx
│   ├── layout/               # Page layouts
│   ├── ui/                   # shadcn components
│   └── ...
├── lib/
│   ├── auth.ts               # NextAuth config
│   ├── permissions.ts        # Role-based access
│   ├── tokens.ts             # Design tokens
│   ├── utils.ts              # Helpers
│   ├── prisma.ts             # DB client
│   └── serialize.ts          # Decimal handling
├── hooks/                    # React hooks
│   └── usePosCart.ts         # Zustand cart state
├── types/                    # TypeScript definitions
└── styles/                   # Global CSS

prisma/
├── schema.prisma             # Database schema
└── seed.ts                   # Test data seeding

docs/
├── PRD.md                    # Product requirements
├── DESIGN.md                 # Thermal receipt design system
├── RUNBOOK.md                # Deployment procedures
└── CLAUDE.md                 # This file
```

---

## Key Features (Release 1)

### POS Terminal (Cashier)
- Product search/browse by category
- Cart with quantity adjustment
- Item-level discounts
- Multi-payment methods (Cash, QRIS, Card, E-Wallet)
- Receipt printing
- Transaction holding (park sale for later)
- Barcode scanning

### Transactions
- Complete sales with tax (11% PPN)
- Partial & full refunds
- Inventory restoration on refund
- Transaction search & history
- Receipt reprinting

### Inventory
- Product CRUD with variants
- Stock tracking per branch
- Low-stock alerts
- Stock movements log
- Purchase order tracking

### Staff Management
- Employee CRUD
- Role-based access control (RBAC)
- PIN-based quick login
- Shift management (open/close/reconcile)
- Audit logging

### Dashboard
- KPI cards (revenue, transactions, ATV, items sold)
- Charts and trends
- Transaction list
- Low-stock alerts
- Employee performance metrics

### Settings
- Shop/branch configuration
- Payment method settings
- Tax rate configuration
- System logs

---

## Critical Business Rules

### Security
- **Multi-tenant:** All queries filtered by `tenantId`
- **Branch access:** Users can only access assigned branches
- **Permissions:** All actions checked via `PERMISSIONS` constants
- **Audit logging:** All financial/CRUD actions logged
- **Session security:** NextAuth handles tokens; sessions expire after inactivity

### Financial
- **Pricing:** Server validates all prices (prevents client-side manipulation)
- **Tax:** PPN 11% calculated server-side
- **Discounts:** Applied at item or transaction level
- **Refunds:** Cannot refund more than original transaction
- **Change calculation:** Automatic for cash payments

### Inventory
- **Stock tracking:** Optional per product
- **Negative stock:** Allowed only if explicitly enabled
- **Reservations:** Stock reserved during sale, committed on payment
- **Movements:** All adjustments tracked with reason & user

---

## Development Workflow

### Adding a Feature

1. **Update database schema** (`prisma/schema.prisma`)
   ```bash
   npx prisma migrate dev --name add_feature_name
   ```

2. **Create server action** (`src/actions/feature.ts`)
   ```typescript
   export async function doSomething(input: Input) {
     const session = await auth();
     assertPermission(session?.user, PERMISSIONS.FEATURE.ACTION);
     // Implement business logic
     // Create audit log
     // Return result
   }
   ```

3. **Build UI component** (`src/components/feature/`)
   - Use shadcn components
   - Follow thermal receipt design tokens
   - Implement error handling

4. **Test end-to-end**
   ```bash
   bun run build
   # Manual testing in browser
   ```

5. **Commit & push**
   ```bash
   git add .
   git commit -m "feat: add feature name"
   git push
   # → CI/CD auto-deploys to staging
   ```

---

## Testing & Verification

### Manual Testing Checklist

For any transaction flow:
- [ ] Happy path works (success)
- [ ] Permission denied (non-authorized user)
- [ ] Input validation (invalid data rejected)
- [ ] Audit log created
- [ ] Related state updated (inventory, customer points, etc.)
- [ ] Error message is clear to user

### Browser Testing

```bash
# Cashier login
Email: cashier@pospro.com
Password: password123
PIN: 123456

# Manager login
Email: admin@pospro.com
Password: password123
PIN: 123456

# Test flow
1. POS → Add items → Check cart
2. Pay → Select payment → Verify receipt
3. Dashboard → Check transaction in list
4. Transactions → Refund → Verify inventory restored
```

### Database Inspection

```bash
# Connect to local DB
psql postgresql://pos:pos@localhost:5432/pos

# Check tables
\dt

# View recent transactions
SELECT * FROM "Transaction" ORDER BY "createdAt" DESC LIMIT 5;

# Check audit logs
SELECT * FROM "AuditLog" ORDER BY "createdAt" DESC LIMIT 10;
```

---

## Common Patterns

### Server Action Template

```typescript
export async function myAction(input: InputType) {
  // 1. Auth & permission
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.FEATURE.ACTION);

  // 2. Extract context
  const tenantId = session!.user.tenantId;
  const userId = session!.user.id;

  try {
    // 3. Validate input
    if (!input.name?.trim()) {
      return { success: false, error: 'Name is required' };
    }

    // 4. Business logic (in transaction if needed)
    const result = await prisma.$transaction(async (tx) => {
      const item = await tx.entity.create({
        data: { ...input, tenantId },
      });

      // 5. Audit log
      await tx.auditLog.create({
        data: {
          tenantId,
          userId,
          action: 'CREATE',
          entityType: 'Entity',
          entityId: item.id,
          newValues: input,
        },
      });

      return item;
    });

    // 6. Cache invalidation
    revalidatePath('/dashboard');

    return { success: true, data: toPlain(result) };
  } catch (error) {
    console.error('Error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}
```

### Form Component Pattern

```typescript
export function FeatureForm() {
  const { toast } = useToast();
  const [form, setForm] = useState({ name: '' });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!form.name.trim()) {
      toast({ title: 'Name required', variant: 'destructive' });
      return;
    }

    setSaving(true);
    try {
      const result = await myAction(form);
      if (result.success) {
        toast({ title: 'Success', variant: 'success' });
        // Refresh data, close dialog, etc.
      } else {
        toast({ title: 'Error', description: result.error, variant: 'destructive' });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      {/* Form fields */}
      <Button type="submit" disabled={saving}>
        {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
        Submit
      </Button>
    </form>
  );
}
```

---

## Deployment

### Local Development → Staging
```bash
git push  # → CI/CD runs tests & auto-deploys
```

### Staging → Production
```bash
# Manual approval required
# See docs/RUNBOOK.md for procedures
```

---

## Troubleshooting

### "Build fails with TS errors"
```bash
# Check all files are properly typed
bun run type-check

# If errors persist:
rm -rf node_modules .next
bun install
bun run build
```

### "POS cart not updating"
- Browser automation issue (use JS clicks, not CDP clicks)
- Check localStorage: `JSON.stringify(localStorage.getItem('pos-cart-storage'))`

### "Refund says 'already fully refunded'"
- Check transaction status: `SELECT status, refundedAmount FROM "Transaction" WHERE id = '...';`
- Status should be 'COMPLETED' or 'PARTIALLY_REFUNDED' (not 'REFUNDED')

### "Permission denied on action"
- Verify user role: check `session?.user.role` in browser console
- Verify permission exists in `PERMISSIONS` constant
- Check `assertPermission` call in server action

---

## Performance Tips

- Product Grid: Images lazy-loaded, pagination at 50 items
- Cart: Zustand + localStorage (no DB on every keystroke)
- Dashboard: Charts cached, KPIs computed on-demand
- Transactions: Paginated 20 per page, search debounced
- Database: Indexes on tenantId, branchId, createdAt

---

## Resources

- [Prisma Docs](https://www.prisma.io/docs/)
- [Next.js 16](https://nextjs.org/docs)
- [NextAuth v5](https://next-auth.js.org/)
- [shadcn/ui](https://ui.shadcn.com/)
- [Zustand](https://github.com/pmndrs/zustand)
- [Thermal Receipt Design](docs/DESIGN.md)

---

## Support

**Issues?** Check:
1. Build output: `bun run build`
2. Database: `SELECT 1 FROM "User" LIMIT 1;`
3. Auth: Check `NEXTAUTH_SECRET` is set
4. Logs: Browser console + server logs

**Questions?** See docs/ folder or PRD.md for specifications.
