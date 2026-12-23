# Release 1.1 Feature Specifications

**Version:** 1.0.0  
**Target Release:** 2 weeks post-launch  
**Estimated Effort:** 40-60 hours  
**Priority:** Based on business impact

---

## Feature Priority Matrix

| Feature | Business Impact | Implementation | Total | Priority |
|---------|-----------------|-----------------|-------|----------|
| **Stock Opname** | High | Medium (8h) | 8h | 🔴 P1 |
| **Stock Transfer** | High | Medium (10h) | 10h | 🔴 P1 |
| **CSV/PDF Export** | High | Low (6h) | 6h | 🟡 P2 |
| **Purchase Orders** | Medium | High (15h) | 15h | 🟡 P2 |
| **Loyalty Program** | Medium | High (12h) | 12h | 🟡 P2 |
| **Email Notifications** | Low | High (10h) | 10h | 🟢 P3 |
| **SMS Notifications** | Low | High (12h) | 12h | 🟢 P3 |

---

## 🔴 P1: Stock Opname (Physical Inventory Count)

### Description
Cashiers & inventory staff count physical stock, system reconciles against recorded inventory.

### User Flow
1. Navigate: Dashboard → Inventory → Opname
2. Click: "Start New Opname"
3. Select: Branch & date range
4. Assign: Count team members
5. For each product:
   - Scan barcode or search
   - Enter physical count
   - System shows expected count
   - Save discrepancy
6. When complete: "Finalize Opname"
7. System generates:
   - Variance report (expected vs actual)
   - Adjustment transactions
   - Audit log entries

### Database Changes
```sql
CREATE TABLE "StockOpname" (
  id UUID PRIMARY KEY,
  tenantId UUID NOT NULL,
  branchId UUID NOT NULL,
  opnameNumber STRING UNIQUE,
  status ENUM('STARTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'),
  startedAt TIMESTAMP,
  completedAt TIMESTAMP,
  startedBy UUID (Employee),
  completedBy UUID (Employee),
  notes TEXT,
  createdAt TIMESTAMP DEFAULT NOW()
);

CREATE TABLE "OpnameItem" (
  id UUID PRIMARY KEY,
  opnameId UUID NOT NULL REFERENCES StockOpname(id),
  productId UUID NOT NULL,
  variantId UUID,
  expectedQty DECIMAL,
  actualQty DECIMAL,
  variance DECIMAL,
  variancePercent DECIMAL,
  notes TEXT
);
```

### Server Actions
```typescript
export async function startOpname(input: {
  branchId: string;
  countedBy: string[];  // Employee IDs
  notes?: string;
})

export async function addOpnameItem(input: {
  opnameId: string;
  productId: string;
  variantId?: string;
  actualQty: number;
  notes?: string;
})

export async function finalizeOpname(input: {
  opnameId: string;
  autoAdjust: boolean;  // Auto-create inventory adjustments
})

export async function getOpnameVariances(opnameId: string)
```

### UI Components
- `OpnameList.tsx` - List of recent opnames
- `OpnameForm.tsx` - Start new opname dialog
- `OpnameCounter.tsx` - Product counter interface
- `OpnameReport.tsx` - Variance report & adjustments

### Effort: 8 hours

---

## 🔴 P1: Stock Transfer (Between Branches)

### Description
Move inventory from one branch to another. System tracks in-transit stock.

### User Flow
1. Navigate: Dashboard → Inventory → Transfers
2. Click: "Create Transfer"
3. Fill:
   - From Branch: (auto-filled for cashier)
   - To Branch: (select)
   - Items: Search & add with quantities
4. Click: "Submit for Approval"
5. Manager approves (if needed)
6. Receiving branch confirms receipt
7. System updates inventory on both sides

### Database Changes
```sql
CREATE TABLE "StockTransfer" (
  id UUID PRIMARY KEY,
  tenantId UUID NOT NULL,
  fromBranchId UUID NOT NULL,
  toBranchId UUID NOT NULL,
  transferNumber STRING UNIQUE,
  status ENUM('PENDING', 'APPROVED', 'IN_TRANSIT', 'RECEIVED', 'CANCELLED'),
  createdBy UUID (Employee),
  approvedBy UUID (Employee),
  receivedBy UUID (Employee),
  createdAt TIMESTAMP,
  approvedAt TIMESTAMP,
  receivedAt TIMESTAMP
);

CREATE TABLE "TransferItem" (
  id UUID PRIMARY KEY,
  transferId UUID NOT NULL,
  productId UUID NOT NULL,
  variantId UUID,
  quantity DECIMAL,
  notes TEXT
);
```

### Server Actions
```typescript
export async function createTransfer(input: {
  fromBranchId: string;
  toBranchId: string;
  items: { productId: string; variantId?: string; quantity: number }[];
  notes?: string;
})

export async function approveTransfer(transferId: string)

export async function receiveTransfer(transferId: string)

export async function cancelTransfer(transferId: string)
```

### Effort: 10 hours

---

## 🟡 P2: CSV/PDF Report Export

### Description
Export dashboard reports, transaction history, inventory, employees to CSV/PDF.

### Export Options
1. **Dashboard Report** (PDF)
   - KPI summary (revenue, transactions, ATV, items sold)
   - Charts & trends
   - Top 10 products
   - Low stock items

2. **Transaction Report** (CSV)
   - All transactions in date range
   - Columns: Date, Tx#, Customer, Items, Amount, Payment, Cashier
   - Filtering: Date range, payment method, branch

3. **Inventory Report** (CSV)
   - All products with current stock
   - Columns: Product, SKU, Category, Stock, Reorder Point, Value

4. **Employee Report** (CSV)
   - All employees with info
   - Columns: Name, Email, Role, Branch, Status, Last Login

### Implementation
```typescript
// Use libraries:
// - jsPDF for PDF generation
// - papaparse for CSV generation

export async function exportTransactions(input: {
  format: 'CSV' | 'PDF';
  startDate: Date;
  endDate: Date;
  branchId?: string;
  filters?: { paymentMethod?: string };
})

export async function exportInventory(input: {
  format: 'CSV' | 'PDF';
  branchId?: string;
})

export async function exportDashboardReport(input: {
  format: 'PDF';
  period: 'TODAY' | 'WEEK' | 'MONTH';
})
```

### UI
- Export button on each report page
- Modal with format & filter options
- Download triggers

### Effort: 6 hours

---

## 🟡 P2: Purchase Orders

### Description
Order stock from suppliers. Track delivery & update inventory.

### User Flow
1. Navigate: Dashboard → Inventory → Purchase Orders
2. Click: "New PO"
3. Fill:
   - Supplier: (select from list)
   - Expected delivery: (date)
   - Items: Search products & enter quantities
4. Click: "Submit PO"
5. When delivered:
   - Scan PO barcode
   - Confirm items received
   - Update inventory
6. System records cost for COGS

### Database Changes
```sql
CREATE TABLE "PurchaseOrder" (
  id UUID PRIMARY KEY,
  tenantId UUID NOT NULL,
  branchId UUID NOT NULL,
  supplierId UUID NOT NULL,
  poNumber STRING UNIQUE,
  status ENUM('DRAFT', 'SUBMITTED', 'CONFIRMED', 'RECEIVED', 'CANCELLED'),
  expectedDeliveryAt DATE,
  receivedAt TIMESTAMP,
  totalCost DECIMAL,
  createdAt TIMESTAMP,
  createdBy UUID (Employee)
);

CREATE TABLE "POItem" (
  id UUID PRIMARY KEY,
  poId UUID NOT NULL,
  productId UUID NOT NULL,
  quantity DECIMAL,
  unitCost DECIMAL,
  totalCost DECIMAL
);

CREATE TABLE "Supplier" (
  id UUID PRIMARY KEY,
  tenantId UUID NOT NULL,
  name STRING,
  phone STRING,
  email STRING,
  address STRING,
  defaultPaymentTerms INT  -- days
);
```

### Effort: 15 hours

---

## 🟡 P2: Loyalty Program

### Description
Customers earn points on purchases, redeem for discounts.

### Rules
- Earn: Rp 1,000 spent = 10 points
- Redeem: 100 points = Rp 10,000 discount
- Points expire: 1 year of inactivity

### User Flow (Customer)
1. Provide phone number at checkout
2. POS displays: "Account has 500 points"
3. Can apply points as discount
4. Receipt shows: Points earned + new balance

### User Flow (Manager - Dashboard)
1. Navigate: Dashboard → Customers
2. See customer: Points balance, points history
3. Can: Add/remove points manually (with reason)

### Database Changes
```sql
CREATE TABLE "LoyaltyAccount" (
  id UUID PRIMARY KEY,
  customerId UUID NOT NULL UNIQUE,
  totalPoints DECIMAL,
  redeemedPoints DECIMAL,
  availablePoints COMPUTED (totalPoints - redeemedPoints),
  lastActivityAt TIMESTAMP
);

CREATE TABLE "LoyaltyTransaction" (
  id UUID PRIMARY KEY,
  accountId UUID NOT NULL,
  type ENUM('EARNED', 'REDEEMED', 'ADJUSTMENT', 'EXPIRED'),
  amount DECIMAL,
  reason STRING,
  relatedTransactionId UUID (Transaction),
  createdAt TIMESTAMP
);
```

### Server Actions
```typescript
export async function addLoyaltyPoints(input: {
  customerId: string;
  points: number;
  reason: string;
})

export async function redeemLoyaltyPoints(input: {
  customerId: string;
  points: number;
  transactionId: string;
})

export async function getLoyaltyAccount(customerId: string)
```

### Effort: 12 hours

---

## 🟢 P3: Email Notifications

### Description
Send email notifications for key events (order confirmation, low stock alerts, etc.)

### Events
1. Transaction receipt (HTML email with itemized receipt)
2. Low stock alert (manager notified)
3. Refund confirmation
4. Daily summary (manager digest)

### Implementation
```typescript
// Use library: Resend
import { Resend } from 'resend';

export async function sendTransactionReceipt(transactionId: string) {
  const resend = new Resend(process.env.RESEND_API_KEY);
  
  const transaction = await getTransaction(transactionId);
  const html = await renderReceiptEmail(transaction);
  
  await resend.emails.send({
    from: 'noreply@pos.example.com',
    to: transaction.customer.email,
    subject: `Receipt ${transaction.transactionNumber}`,
    html: html,
  });
}
```

### Effort: 10 hours

---

## 🟢 P3: SMS Notifications

### Description
Send SMS for urgent alerts (low stock, large refunds, etc.)

### Events
1. Low stock alert (critical items only)
2. Large refund (> Rp 500,000)
3. Daily summary (brief stats)

### Implementation
```typescript
// Use library: Twilio
import twilio from 'twilio';

export async function sendLowStockSMS(productId: string) {
  const client = twilio(
    process.env.TWILIO_ACCOUNT_SID,
    process.env.TWILIO_AUTH_TOKEN
  );
  
  const manager = await getManagerPhone();
  await client.messages.create({
    body: `Low stock alert: Product X qty 5`,
    from: process.env.TWILIO_PHONE,
    to: manager.phone,
  });
}
```

### Effort: 12 hours

---

## Implementation Timeline

### Week 1 (40 hours)
- **Mon-Wed:** Stock Opname (8h) + Stock Transfer (10h) = 18h
- **Thu-Fri:** CSV/PDF Export (6h) + Tests (8h) = 14h

### Week 2 (20-40 hours)
- **Mon-Tue:** Purchase Orders (15h) + Tests (5h) = 20h
- **Wed-Fri:** Loyalty Program (12h) + Email (10h) OR SMS (12h)

---

## Implementation Order

**Recommended (ROI-based):**
1. Stock Opname → High business value, used daily
2. Stock Transfer → High business value, branch operations
3. CSV/PDF Export → Required for compliance, easy implementation
4. Loyalty Program → Revenue booster, medium effort
5. Purchase Orders → Back-office feature, lower priority
6. Email/SMS → Nice-to-have, can defer to 1.2

**Alternative (Technical Risk):**
1. CSV/PDF Export → Lowest risk, proves export framework
2. Stock Opname → Medium risk, inventory impact
3. Stock Transfer → Medium risk, inventory impact
4. Loyalty Program → Medium risk, new data model
5. Purchase Orders → High risk, supplier integration
6. Email/SMS → Medium risk, vendor dependency

---

## Success Criteria

- [ ] Stock Opname: Can count & reconcile inventory, variance report accurate
- [ ] Stock Transfer: Items move between branches correctly, inventory accurate
- [ ] Export: All reports export without errors, data complete
- [ ] Loyalty: Points earned/redeemed correctly, balance accurate
- [ ] Purchase Orders: PO tracking works, inventory updates on receipt
- [ ] Email/SMS: Notifications sent on events, no errors

---

## Sign-Off

| Role | Approval |
|------|----------|
| Product Manager | _____ |
| Engineering Lead | _____ |
| QA Lead | _____ |

