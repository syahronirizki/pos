# POS App - Product Requirements Document

**Version:** 1.0.0  
**Date:** 2026-12-23  
**Status:** Security patching priority, then core POS

---

## 1. Problem, and who has it

Indonesian small-to-midsize shops with multiple branches need a reliable, fast POS system that handles daily transactions, inventory, and reporting. Current solutions are either too expensive, too complex, or lack Indonesian-specific features (PPN tax, QRIS payments, Bahasa Indonesia language).

**Who has it:**
- Shop owners with 1-5 branches managing cashiers
- Cashiers under time pressure completing 50+ transactions per day
- Managers needing real-time sales visibility
- Inventory staff handling stock adjustments

---

## 2. Users and the top 3 tasks of each

| User | Task 1 | Task 2 | Task 3 |
|------|--------|--------|--------|
| **Cashier** | Complete a sale in <10 seconds for 3 items | Apply item-level discount | Handle refund |
| **Manager** | View daily sales report | Approve employee refunds | Check low-stock alerts |
| **Owner** | Compare branch performance | Export monthly reports | View revenue trends |
| **Inventory Staff** | Add new product | Adjust stock levels | Scan barcode for stock opname |

---

## 3. Scope

### Must have (Release 1)
- Multi-tenant architecture (tenantId on all data)
- Multi-branch support (user assigned to 1+ branches)
- POS terminal with barcode search, cart, payment flow
- Item-level discounts, PPN tax calculation (IDR)
- Cash payment with change calculation
- Transaction history with search/filter
- Basic dashboard (revenue, transactions, top products)
- Product & inventory CRUD
- Role-based access: CASHIER, MANAGER, OWNER, SUPER_ADMIN
- Audit logging (who did what, when)
- Bahasa Indonesia language
- Security patching (all findings from Step 1)

### Later (Release 2+)
- QRIS payment integration
- Customer loyalty program
- Receipt printer hardware integration
- Barcode scanner hardware integration
- Offline-first with background sync
- Refund with full/partial item selection
- Shift management (open/close/reconcile)
- Advanced reports with export (CSV/Excel/PDF)
- Email/SMS notifications

### Not doing (Release 1)
- Credit/debit card processing
- Multi-currency support
- Kitchen display system
- E-commerce integration
- Mobile app (React Native)
- Advanced promotions engine (coupons, bundles)

---

## 4. User flows

### 4.1 Sale flow (cashier)
```
1. Login (email/password or PIN)
2. Navigate to POS terminal
3. Search/add products (by name, SKU, barcode)
4. Apply item discount if needed
5. Select customer (optional, for loyalty points)
6. Press Pay
7. Select payment method (Cash, QRIS, Debit Card)
8. Enter cash amount or confirm electronic payment
9. Print receipt
10. Clear cart
```

**States:**
- Empty: No items in cart → show product grid
- Loading: Searching products → show skeleton
- Error: Product not found → show "Item not available" toast
- Offline: Cart persists locally → show "Syncing..." indicator
- No permission: User lacks TRANSACTION.CREATE → redirect to /unauthorized

### 4.2 Refund flow (manager)
```
1. Search transaction by number or date
2. Select transaction to refund
3. Click Refund button
4. Choose refund type: Full or Partial
5. Select items to refund (if partial)
6. Select refund destination payment
7. Confirm
8. Receipt prints, inventory restores
```

**States:**
- Empty: No transactions match search → show "No transactions found"
- Loading: Processing refund → show spinner overlay
- Error: Insufficient refund amount → show "Cannot refund more than paid"
- No permission: User lacks TRANSACTION.REFUND → redirect to /unauthorized

### 4.3 Dashboard flow (manager/owner)
```
1. Navigate to Dashboard
2. View KPI cards (revenue, transactions, ATV, items sold)
3. Filter by date range (Today, Week, Month, Year)
4. Click chart bar to see detailed transactions
5. Export report
```

**States:**
- Empty: No data for selected period → show "No data available"
- Loading: Fetching data → show skeleton cards
- Error: Database connection failed → show retry button
- Offline: Show cached data with "Data may be stale" banner

---

## 5. Content

### 5.1 Dashboard page (src/app/dashboard/page.tsx)
| Section | Content |
|---------|---------|
| KPI: Total Revenue | Rp 12,450,000 · +12.5% vs last period |
| KPI: Transactions | 342 · +8.2% vs last period |
| KPI: Avg Transaction | Rp 36,400 · -2.1% vs last period |
| KPI: Items Sold | 1,234 · +15.3% vs last period |
| Recent Transactions | Table: Time, TX Number, Customer, Payment, Amount, Status |
| Top Products | List: Product name, qty sold, % of revenue |
| Payment Breakdown | List: Method, amount, count, progress bar |
| Low Stock Alerts | List: Product name, current qty, threshold, below threshold count |

**NEED FROM OWNER:** Actual KPI thresholds, export filename format, report timezone.

### 5.2 POS terminal
| Field | Content |
|-------|---------|
| Search placeholder | "Cari nama produk, SKU, atau barcode..." |
| Cart empty state | "Keranjang kosong. Cari produk di atas." |
| Pay button | "Bayar" |
| Cancel button | "Batal" |
| Hold button | "Tahan" |
| Refund button | "Refund" |

**NEED FROM OWNER:** Discount message text, loyalty points display format.

### 5.3 Login page (src/app/login/page.tsx)
| Field | Content |
|-------|---------|
| Email label | "Email" |
| Password label | "Password" |
| Demo credentials | "Kredensial demo: admin@pospro.com / password123" |
| Button | "Masuk" |

**Fix needed:** Remove demo credentials (SECURITY).

---

## 6. Data

### 6.1 Entities

| Entity | Who can read | Who can write | PII |
|--------|--------------|---------------|-----|
| Tenant | All authenticated | OWNER, SUPER_ADMIN | No |
| Branch | All authenticated | OWNER, SUPER_ADMIN | No |
| User | All authenticated | OWNER, SUPER_ADMIN | Yes (email, name, phone) |
| Employee | All authenticated | OWNER, SUPER_ADMIN | Yes (name, bank details) |
| Role | All authenticated | OWNER, SUPER_ADMIN | No |
| Permission | All authenticated | OWNER, SUPER_ADMIN | No |
| Product | All authenticated | MANAGER, INVENTORY_STAFF | No |
| Category | All authenticated | MANAGER, INVENTORY_STAFF | No |
| Variant | All authenticated | MANAGER, INVENTORY_STAFF | No |
| Inventory | All authenticated | MANAGER, INVENTORY_STAFF | No |
| Customer | All authenticated | MANAGER, CASHIER | Yes (name, email, phone, loyalty points) |
| Transaction | All authenticated | CASHIER, MANAGER | No (but contains payment data) |
| TransactionItem | All authenticated | CASHIER, MANAGER | No |
| Payment | All authenticated | CASHIER, MANAGER | No (but contains provider reference) |
| Refund | All authenticated | MANAGER | No |
| AuditLog | OWNER, SUPER_ADMIN | System | No |
| InventoryMovement | All authenticated | MANAGER | No |

### 6.2 Personal data
- User: email, name, phone, password hash
- Employee: name, bank account, NPWP (optional)
- Customer: name, email, phone, loyalty points

**Protection:** Password hashed with bcrypt. PII encrypted at rest (future phase). Audit logs immutable.

### 6.3 Security: Access control matrix

| Action | CASHIER | MANAGER | OWNER | SUPER_ADMIN |
|--------|---------|---------|-------|-------------|
| TRANSACTION.CREATE | Yes | Yes | Yes | Yes |
| TRANSACTION.READ | Yes (own branch) | Yes (assigned branches) | Yes (all) | Yes (all) |
| TRANSACTION.UPDATE | No | No | No | No |
| TRANSACTION.DELETE | No | No | No | No |
| TRANSACTION.REFUND | No | Yes | Yes | Yes |
| PRODUCT.CREATE | No | Yes | Yes | Yes |
| PRODUCT.READ | Yes | Yes | Yes | Yes |
| PRODUCT.UPDATE | No | Yes | Yes | Yes |
| INVENTORY.ADJUST | No | Yes | Yes | Yes |
| INVENTORY.READ | Yes | Yes | Yes | Yes |
| REPORT.SALES | No | Yes | Yes | Yes |
| EMPLOYEE.READ | No | Yes | Yes | Yes |
| EMPLOYEE.CREATE | No | No | Yes | Yes |
| EMPLOYEE.UPDATE | No | No | Yes | Yes |

**Enforcement:** Every Server Action calls `assertPermission(user, PERMISSION)` at start. Middleware checks role on `/pos` routes.

---

## 7. Quality targets

| Target | Number |
|--------|--------|
| Core Web Vitals (LCP) | < 2.5s on mobile 3G |
| Core Web Vitals (CLS) | < 0.1 |
| Core Web Vitals (INP) | < 200ms |
| WCAG 2.2 AA | Full compliance |
| Browser support | Chrome 90+, Firefox 88+, Safari 14+, Edge 90+ |
| Smallest screen width | 360px (mobile portrait) |
| Transaction completion time | < 10 seconds (3 items, cash) |
| Product search latency | < 100ms p95 |
| Dashboard load time | < 1.5s |

---

## 8. Maintenance

| Item | Owner | Frequency |
|------|-------|-----------|
| Security patches | OWNER | Weekly |
| Database backups | SYSTEM | Daily |
| Audit log rotation | SYSTEM | 90 days |
| Rollback | OWNER | On demand (git revert + db migration) |

**Rollback procedure:**
1. `git revert <commit-hash>`
2. Run migrations: `pnpm db:push` or `pnpm db:migrate`
3. Restart server

**Emergency patch:**
1. Create branch `hotfix/<issue>`
2. Fix, test, commit
3. `git push origin hotfix/<issue>`
4. Merge to main, deploy
5. Post-mortem in docs/adr/

---

## 9. Slices (build order)

| Slice | Name | Requirements | Risk |
|-------|------|--------------|------|
| 0 | Git baseline | R0.1-R0.3 | Low |
| 1 | Security hardening | R1.1-R1.10 | Medium |
| 2 | Money & stock contract | R2.1-R2.4 | High |
| 3 | Committed migrations | R3.1-R3.5 | Low |
| 4 | Upgrade Next.js 15 | R4.1 | Medium |
| 5 | Cashier screen | R5.1-R5.10 | Medium |
| 6 | Dashboard with real data | R6.1-R6.3 | Low |
| 7 | Inventory page | R7.1-R7.4 | Low |

**R0.1:** Build passes, no syntax errors  
**R0.2:** Cookie files handled (deleted or ignored)  
**R0.3:** CI pipeline set up (lint, type-check, tests)  

**R1.1:** JWT callback validates permissions (not client-supplied)  
**R1.2:** Unit price, discount, tax validated against product DB  
**R1.3:** Account lockout after 5 failed attempts (PIN + password)  
**R1.4:** Next.js upgraded to 14.2.25 (CVE-2025-29927)  
**R1.5:** Demo credentials removed from login page  
**R1.6:** Cookie files deleted, NEXTAUTH_SECRET rotated  
**R1.7:** Image optimiser restricted to known domains + CSP headers  
**R1.8:** Inventory stock movement records actual quantities  
**R1.9:** Discount applied to transaction total (not just recorded)  
**R1.10:** Stock reservation in DB transaction (no race condition)  

**R2.1:** Server calculates all totals (subtotal, tax, discount, total)  
**R2.2:** Sale transaction idempotent (same paymentId = same result)  
**R2.3:** Parallel sales don't oversell (transaction-level stock check)  
**R2.4:** Refund maintains history (Refund, RefundItem tables)  

**R3.1:** Migrations committed to git  
**R3.2:** .env.example created with all required variables  
**R3.3:** README matches actual versions (Next 14, React 18, Tailwind 3)  
**R3.4:** CI runs all scripts (lint, type-check, tests)  
**R3.5:** docs/RUNBOOK.md created (deployment, rollback, secrets rotation)  

**R4.1:** Upgrade to Next.js 15, React 19, pnpm (separate branch, tested)  

**R5.1:** Product search by name/SKU/barcode < 100ms  
**R5.2:** Add to cart < 50ms UI update  
**R5.3:** Payment flow < 2s end-to-end (cash)  
**R5.4:** Touch targets minimum 44x44px  
**R5.5:** Keyboard navigation (arrows, Enter, Escape)  
**R5.6:** Receipt print (browser print API)  
**R5.7:** Cart persists on refresh (localStorage)  
**R5.8:** Double-tap Pay handled (show confirmation toast)  
**R5.9:** Failed payment shows error, preserves cart  
**R5.10:** No network shows "Offline, syncing..." banner  

**R6.1:** Dashboard fetches real data from DB (not mock)  
**R6.2:** Date filter changes KPI data correctly  
**R6.3:** Export button generates CSV (no implementation yet)  

**R7.1:** Product CRUD works (create, read, update, archive)  
**R7.2:** Variant management (attributes, stock per variant)  
**R7.3:** Stock adjustment with reason (audit trail)  
**R7.4:** Low stock alert threshold configurable  

---

## 10. Open questions

1. **QRIS integration provider:** Midtrans or Xendit? (Need API keys)
2. **Receipt printer model:** Thermal printer with specific driver requirements?
3. **Barcode scanner interface:** USB keyboard wedge or serial/USB with specific protocol?
4. **Loyalty points calculation:** 1 point per Rp 1,000 spent? Or configurable?
5. **Notification channels:** Email only, or SMS (Xendit) too?

---

## 11. Riskiest assumptions

1. **Stock reservation outside transaction** - Current code checks stock before $transaction (lines 61-100 in transactions.ts). Two simultaneous sales can both see sufficient stock and oversell. **Fix:** Move stock check inside $transaction with `SELECT ... FOR UPDATE` or use `quantity - reservedQty` directly.

2. **Client controls pricing** - Item.unitPrice, item.discountValue, item.taxRate come from browser (lines 81-85 in transactions.ts). Attacker could set `unitPrice: 0.01` to sell products for free. **Fix:** Server looks up product from DB and validates all pricing fields.

3. **Demo credentials exposed** - Login page (line 153) prints credentials to every visitor. Anyone can login as admin. **Fix:** Remove the line, use environment variable for demo user, or redirect to demo signup flow.

---

*Document ends. Next step: Run prompt 2 (Design direction) after answering Step 2 questions.*
