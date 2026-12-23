# POS Application Glossary

## Core Domain Terms

### Branch
A physical or logical business location where transactions occur. Each branch has its own inventory, employees, and sales reporting. Branches can transfer stock between each other.

### Cashier
An employee with the Cashier role who processes transactions at a POS terminal. Cashiers operate within shifts and are responsible for cash drawer reconciliation.

### Cashier Shift
A defined period during which a cashier operates a POS terminal. Includes opening float, transactions processed, and closing reconciliation.

### Category
A hierarchical classification for products. Supports parent-child relationships for subcategories.

### Customer
A person or entity that purchases products. May have loyalty points, membership level, and purchase history.

### Discount
A reduction applied to a transaction or item. Types: percentage, fixed amount, buy-X-get-Y, tiered volume discounts.

### Employee
A person employed by the business. Has a role, assigned branch(es), and permissions derived from their role.

### Inventory Movement
A record of any change to stock levels. Every movement has a source (purchase, sale, adjustment, transfer, return), timestamp, user, reference document, and reason.

### Loyalty Points
Points earned by customers on purchases. Configurable earning and redemption rates.

### Membership Level
A tier in the customer loyalty program (e.g., Bronze, Silver, Gold, Platinum) with associated benefits.

### Payment
A record of money received for a transaction. Supports multiple payment methods per transaction (split payments).

### Payment Method
The type of payment accepted: Cash, QRIS, Debit Card, Credit Card, Bank Transfer, E-Wallet.

### Permission
A granular authorization to perform a specific action (e.g., `transaction:refund`, `inventory:adjust`).

### Product
A sellable item with SKU, barcode, name, description, cost price, selling price, category, variants, and images.

### Product Variant
A specific variation of a product (e.g., size, color) with its own SKU, barcode, price, and stock level.

### Purchase Order
A request to a supplier for stock replenishment. Tracks ordered, received, and pending quantities.

### Receipt
A generated document (printed or digital) confirming a completed transaction.

### Refund
A reversal of a completed transaction, returning money to the customer. Can be full or partial. Preserves original transaction history.

### Role
A named collection of permissions (e.g., Super Admin, Owner, Manager, Cashier, Inventory Staff).

### SKU (Stock Keeping Unit)
A unique identifier for each distinct product/variant combination.

### Stock Level
The current quantity of a product/variant available at a specific branch.

### Stock Transfer
Movement of inventory between branches. Includes request, dispatch, and receipt phases.

### Supplier
An entity that provides products. Associated with purchase orders.

### Tax
A government-mandated charge on transactions. Configurable rates per product category or branch.

### Transaction
A completed sale containing items, payments, discounts, taxes, customer info, and cashier info.

### Transaction Item
A line item within a transaction referencing a product/variant, quantity, price, and discounts.

### User
A system account for authentication. Linked to an Employee record.

### Void
A cancellation of a transaction before completion. Different from refund — voided transactions never completed.

## Technical Terms

### Idempotency Key
A unique key sent with payment requests to prevent duplicate processing.

### Optimistic UI
Updating the interface immediately before server confirmation, with rollback on failure.

### Realtime Sync
WebSocket-based synchronization of data across connected clients.

### Row-Level Security (RLS)
Database-level policies restricting data access by user/branch context.

### Soft Delete
Marking records as deleted without removing them from the database.

### Tenant
In multi-branch context, the top-level business entity owning all branches.

## Indonesian Business Terms

### PPN (Pajak Pertambahan Nilai)
Value Added Tax (VAT) — standard 11% in Indonesia.

### QRIS (Quick Response Code Indonesian Standard)
National QR code payment standard for interoperable digital payments.

### Service Charge
Optional percentage charge added to transactions (common in restaurants).