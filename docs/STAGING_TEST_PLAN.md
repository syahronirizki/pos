# Staging Verification Test Plan

**Date:** 2026-12-23  
**Environment:** Staging  
**Target:** pos-staging.example.com  
**Duration:** ~2 hours

---

## Test Execution Checklist

### Phase 1: Infrastructure (15 min)

- [ ] **Health Check**
  ```bash
  curl https://pos-staging.example.com/health
  # Expected: HTTP 200, { "status": "ok" }
  ```

- [ ] **Database Connection**
  ```bash
  psql postgresql://pos_staging:staging_pass@db.staging.internal/pos_staging \
    -c "SELECT version();"
  # Expected: PostgreSQL version output
  ```

- [ ] **Response Time Baseline**
  - Home page: < 1s
  - Dashboard: < 2s
  - Product list: < 2s
  - Save results in BASELINE.md

---

### Phase 2: Authentication & Authorization (20 min)

#### 2.1 Login Flows
- [ ] **Email/Password Login**
  - Credentials: `cashier@pospro.com` / `password123`
  - Expected: Redirect to POS terminal
  - Verify: Session cookie set, JWT valid

- [ ] **PIN Quick Login**
  - Navigate: `/login/pin`
  - PIN: `123456`
  - Expected: Redirect to POS terminal

- [ ] **Invalid Credentials Rejected**
  - Try: `wrong@pospro.com` / `wrong`
  - Expected: Error message "INVALID_CREDENTIALS"

- [ ] **Account Lockout (after 5 failed attempts)**
  - Attempt 5 failed logins
  - Expected: Temporarily locked message

#### 2.2 Session Management
- [ ] **Session Persistence**
  - Login → Refresh page → Still logged in
  - Expected: Session maintained

- [ ] **Session Expiry**
  - Wait 24 hours (or trigger via settings)
  - Expected: Redirect to login

- [ ] **Multi-tab Session**
  - Open POS in 2 tabs
  - Login in tab 1
  - Tab 2 should not auto-login (security check)

#### 2.3 Authorization
- [ ] **Cashier cannot access Employees page**
  - Login as: `cashier@pospro.com`
  - Try: `/dashboard/employees`
  - Expected: Access denied / unauthorized

- [ ] **Admin can access all pages**
  - Login as: `admin@pospro.com`
  - Verify all pages accessible

---

### Phase 3: POS Terminal - Core Flow (45 min)

#### 3.1 Product Discovery
- [ ] **Search Products**
  - Navigate: `/pos`
  - Search: "Coffee"
  - Expected: "Coffee Beans 500g" appears

- [ ] **Filter by Category**
  - Click: "Beverages" tab
  - Expected: Show only beverages

- [ ] **Barcode Scan** (simulated)
  - Click: Barcode scanner button
  - Paste: `1234567890128` (Coffee Beans barcode)
  - Expected: Item added to cart

#### 3.2 Cart Management
- [ ] **Add Item**
  - Click: "Beef Burger"
  - Expected: Cart shows "1 item", price Rp 45,000

- [ ] **Add Same Item Again**
  - Click: "Beef Burger"
  - Expected: Quantity increases to 2, total Rp 90,000

- [ ] **Quantity Controls**
  - Click: + button on item
  - Expected: Quantity increases
  - Click: - button (minimum 1)
  - Expected: Quantity decreases, never goes below 1

- [ ] **Remove Item**
  - Click: Trash icon
  - Expected: Item removed from cart

- [ ] **Add Multiple Different Items**
  - Add: Beef Burger (1) + Coffee Beans (2) + Green Tea (1)
  - Expected: Cart shows 3 items, correct subtotal

#### 3.3 Discounts
- [ ] **Item-Level Discount**
  - Click: Discount button
  - Select: 10% off (assume available)
  - Expected: Discount applied to selected item

- [ ] **Transaction-Level Discount**
  - Apply: "LOYAL10" (10% off total)
  - Expected: Discount shown below subtotal

- [ ] **Discount Calculation**
  - Subtotal: Rp 227,000
  - Discount: 10%
  - Expected: Discount Rp 22,700

#### 3.4 Tax Calculation
- [ ] **PPN 11% Applied**
  - Subtotal: Rp 227,000
  - Tax calculation: 227,000 × 0.11 = Rp 24,970
  - Expected: Tax shows Rp 24,970
  - Total: Rp 251,970

- [ ] **Tax on Discounted Amount**
  - Apply 10% discount
  - Expected: Tax calculated on discounted subtotal, not original

#### 3.5 Payment Flow
- [ ] **Payment Modal Opens**
  - Click: "Bayar" (Pay)
  - Expected: Modal shows total Rp 251,970

- [ ] **Payment Method Selection**
  - Try each: Cash, QRIS, Debit Card, Credit Card, E-Wallet
  - Expected: Each method selectable

- [ ] **Cash Payment**
  - Select: Cash
  - Amount auto-filled: Rp 251,970
  - Click: Complete Payment
  - Expected: Receipt modal appears

- [ ] **Change Calculation**
  - Enter: Rp 300,000
  - Expected: Change shows Rp 48,030

- [ ] **Payment Validation**
  - Try to pay: Rp 100,000 (less than total)
  - Expected: "Complete Payment" button disabled

#### 3.6 Receipt & Transaction Completion
- [ ] **Receipt Shows Correct Data**
  - Transaction number: TXN-YYYYMMDD-POS-XXXX format
  - Date/time: Current time
  - Branch: "Main Store"
  - Cashier: Employee name
  - Items: All items with qty × price
  - Subtotal: Rp 227,000
  - Tax: Rp 24,970
  - Total: Rp 251,970
  - Payment method: Cash
  - Amount paid: Rp 251,970

- [ ] **Receipt Download**
  - Click: Download button
  - Expected: PDF downloads with all receipt data

- [ ] **Receipt Print**
  - Click: Print button
  - Expected: Print dialog appears (or print simulation)

- [ ] **Cart Clears After Payment**
  - After receipt closes
  - Expected: Cart shows "empty", ready for next transaction

#### 3.7 Transaction Hold & Resume
- [ ] **Hold Transaction**
  - Add items → Click: Hold button
  - Expected: Transaction saved, cart clears

- [ ] **Resume Transaction**
  - Click: "Held transactions" button
  - Expected: List of held transactions appears
  - Click: Resume
  - Expected: Items restore to cart

- [ ] **Multiple Held Transactions**
  - Hold 3 different transactions
  - Expected: All appear in held list
  - Expected: Can resume each one

---

### Phase 4: Refund Processor (30 min)

#### 4.1 Search & View
- [ ] **Search Transaction by Number**
  - Navigate: `/dashboard/transactions/refund`
  - Search: "TXN-20261223"
  - Expected: Transaction appears in list

- [ ] **Search by Customer**
  - Search: "John Doe"
  - Expected: John's transactions appear

- [ ] **View Transaction Details**
  - Click: Transaction row
  - Expected: Dialog shows full transaction (items, total, payment)

#### 4.2 Full Refund
- [ ] **Full Refund**
  - Select: Transaction
  - Choose: "Full Refund"
  - Reason: "Customer requested"
  - Click: Process Refund
  - Expected: Refund completed with refund number (RF-XXXX)

- [ ] **Verify Inventory Restored**
  - After refund, check inventory
  - Expected: Stock quantities restored to pre-transaction levels

- [ ] **Verify Audit Log**
  - Check: Audit logs table
  - Expected: Entry shows "REFUND" action with refund amount and reason

#### 4.3 Partial Refund
- [ ] **Partial Refund - Multiple Items**
  - Select: Transaction with 3 items
  - Choose: "Partial Refund"
  - Select: Items 1 and 2 only
  - Expected: Amount auto-calculated for selected items
  - Reason: "Item damaged"
  - Click: Process Refund
  - Expected: Partial refund processed

- [ ] **Verify Partial Inventory Restore**
  - Expected: Only refunded items restored to inventory
  - Item 3 remains committed

#### 4.4 Refund Validation
- [ ] **Cannot Refund Twice**
  - Full refund transaction → Try to refund again
  - Expected: Error "Already fully refunded"

- [ ] **Cannot Exceed Original Amount**
  - Partial refund → Try to refund more than remaining
  - Expected: Error "Cannot refund more than..."

---

### Phase 5: Employees Management (20 min)

#### 5.1 Employee List
- [ ] **List Employees**
  - Navigate: `/dashboard/employees`
  - Expected: Table shows existing employees (at least 2 from seed)

- [ ] **Search Employee**
  - Search: "Cashier"
  - Expected: Cashier User appears

- [ ] **Filter by Active Status**
  - Expected: Show only active employees

#### 5.2 Create Employee
- [ ] **Create New Employee**
  - Click: "Add Employee"
  - Fill:
    - First Name: "John"
    - Last Name: "NewStaff"
    - Phone: "+62 812 1234 5678"
    - Role: "CASHIER"
    - PIN: "123456"
  - Click: Create
  - Expected: Employee added to list

- [ ] **Verify Employee Can Login**
  - Logout
  - Login with new employee's email
  - Expected: Login successful

#### 5.3 Edit Employee
- [ ] **Edit Existing Employee**
  - Click: Edit button on employee
  - Change: Phone number
  - Click: Update
  - Expected: Changes saved

- [ ] **Change Role**
  - Edit: Employee role from CASHIER → MANAGER
  - Expected: Role updated, permissions changed

#### 5.4 Employee History
- [ ] **View Last Login**
  - Expected: Shows last login timestamp for each employee

---

### Phase 6: Dashboard & Analytics (20 min)

#### 6.1 KPI Cards
- [ ] **Revenue Card**
  - Expected: Shows total revenue with % change
  - Format: "Rp 12,450,000 · +12.5% vs last period"

- [ ] **Transactions Card**
  - Expected: Shows transaction count with % change

- [ ] **Average Transaction Value**
  - Calculation: Total Revenue / Transaction Count
  - Expected: Displays correctly

- [ ] **Items Sold**
  - Expected: Shows total items sold with % change

#### 6.2 Charts & Trends
- [ ] **Date Range Filter**
  - Select: "This Week"
  - Expected: Data updates for week
  - Try: "This Month", "This Year"
  - Expected: Data updates accordingly

- [ ] **Sales Chart**
  - Expected: Bar chart shows sales by day/period
  - X-axis: Time periods
  - Y-axis: Revenue
  - Clickable: Can click bar to see transactions

#### 6.3 Recent Transactions
- [ ] **Transaction List**
  - Expected: Shows last 5 transactions
  - Columns: Time, Transaction #, Customer, Payment, Amount, Status

- [ ] **View All Transactions**
  - Click: "View All" button
  - Navigate to full transactions page
  - Expected: Paginated list of all transactions

#### 6.4 Top Products
- [ ] **Top Selling Products**
  - Expected: Shows products by revenue share
  - Format: "1. Coffee Beans 500g - 45 sold - 15% revenue"

---

### Phase 7: Security & Audit (15 min)

#### 7.1 Audit Logging
- [ ] **Verify Audit Logs Exist**
  - Database query:
    ```sql
    SELECT * FROM "AuditLog" ORDER BY "createdAt" DESC LIMIT 10;
    ```
  - Expected: Entries for all actions (CREATE, UPDATE, DELETE, TRANSACTION.CREATE, TRANSACTION.REFUND)

- [ ] **Audit Log Details**
  - Action: CREATE
  - Entity Type: Transaction
  - New Values: Contains transaction number, total amount
  - Expected: User ID, employee ID, timestamp all recorded

#### 7.2 Multi-Tenant Isolation
- [ ] **User Only Sees Own Tenant Data**
  - Database: Verify all queries have `WHERE tenantId = ?`
  - Expected: No data leakage between tenants (if multi-tenant tested)

#### 7.3 Branch Access Control
- [ ] **Cashier Cannot Access Other Branch**
  - Cashier assigned to Branch A
  - Modify URL: `/dashboard/branch/B/transactions`
  - Expected: Access denied or no data shown

#### 7.4 Session Security
- [ ] **No Sensitive Data in URL**
  - Check: URLs don't contain user IDs, amounts, or personal info
  - Expected: All sensitive data server-side only

---

### Phase 8: Performance Baseline (20 min)

Create `BASELINE.md`:

```markdown
# Performance Baseline - Staging
**Date:** 2026-12-23

## Page Load Times (Fully Loaded)

| Page | Target | Actual | Status |
|------|--------|--------|--------|
| Home | < 1s | XXXms | ✓/✗ |
| Dashboard | < 2s | XXXms | ✓/✗ |
| POS Terminal | < 2s | XXXms | ✓/✗ |
| Products | < 2s | XXXms | ✓/✗ |
| Transactions | < 2s | XXXms | ✓/✗ |
| Employees | < 2s | XXXms | ✓/✗ |
| Refund | < 2s | XXXms | ✓/✗ |

## API Response Times

| Endpoint | Target | Actual | Status |
|----------|--------|--------|--------|
| POST /api/transactions | < 1s | XXXms | ✓/✗ |
| POST /api/refunds | < 2s | XXXms | ✓/✗ |
| GET /api/transactions | < 500ms | XXXms | ✓/✗ |

## Concurrency Test

- Simulate: 10 concurrent users
- Expected: No timeout, all requests complete

## Database Performance

- Query: SELECT from Transaction (100K rows)
- Expected: < 500ms with index
```

---

## Post-Testing Checklist

- [ ] All tests passed or issues documented
- [ ] Performance baseline recorded
- [ ] Security audit completed
- [ ] Database integrity verified
- [ ] Audit logs reviewed
- [ ] Sign-off from QA lead
- [ ] Issues logged in tracking system
- [ ] Ready for production deployment: YES/NO

---

## Issues Found

Document any failures with:
1. **Title:** Specific issue
2. **Steps to reproduce:**
3. **Expected vs Actual:**
4. **Severity:** Critical/High/Medium/Low
5. **Workaround:** If available

---

## Sign-Off

| Role | Name | Date | Signature |
|------|------|------|-----------|
| QA Lead | _____ | ____ | _____ |
| DevOps | _____ | ____ | _____ |
| Product | _____ | ____ | _____ |

