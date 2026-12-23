# POS Pro - Modern Point of Sale Application

A modern, production-ready Point of Sale (POS) application built with Next.js 15, TypeScript, Tailwind CSS, and PostgreSQL.

## Features

### Core POS Terminal
- **Fast Product Search** - Instant filtering by name, SKU, barcode, category
- **Touch-Friendly Interface** - Optimized for touchscreen terminals
- **Shopping Cart** - Real-time updates, quantity controls, item discounts
- **Multiple Payment Methods** - Cash, QRIS, Debit/Credit Card, Bank Transfer, E-Wallet
- **Split Payments** - Accept multiple payment methods per transaction
- **Hold/Resume Transactions** - Park and resume transactions seamlessly
- **Receipt Printing** - Browser-based printing with thermal printer support
- **Barcode Scanning** - Keyboard wedge + camera scanning support
- **Offline Support** - Local cart persistence with background sync

### Product & Inventory Management
- **Product CRUD** - Create, edit, archive, delete products
- **Variants & Attributes** - Size, color, and custom attributes
- **Categories & Subcategories** - Hierarchical organization
- **Stock Management** - Real-time levels, adjustments, transfers
- **Purchase Orders** - Supplier management, receiving workflow
- **Stock Opname** - Physical count with variance reporting
- **Low Stock Alerts** - Configurable thresholds with notifications

### Transaction Management
- **Complete Transaction History** - Search, filter, export
- **Refunds & Voids** - Full/partial refunds with audit trail
- **Payment Reconciliation** - Track payment status
- **Shift Management** - Open/close/reconcile cashier shifts

### Customer Management (CRM)
- **Customer Database** - Profiles, contact info, purchase history
- **Loyalty Program** - Points, membership tiers, rewards
- **Customer Segmentation** - By spending, frequency, membership

### Analytics & Reporting
- **Real-time Dashboard** - Revenue, transactions, ATV, items sold
- **Sales Reports** - By period, category, employee, payment method
- **Inventory Reports** - Stock levels, valuation, movement
- **Employee Performance** - Sales, transactions, shift metrics
- **Export** - CSV, Excel, PDF

### Security & Access Control
- **Role-Based Access** - Super Admin, Owner, Manager, Cashier, Inventory Staff
- **Granular Permissions** - 40+ permissions across 13 resources
- **PIN Login** - Quick POS access for cashiers
- **Audit Logging** - Comprehensive activity tracking
- **Session Management** - Secure JWT with refresh tokens

## Tech Stack

- **Frontend**: Next.js 15 (App Router), React 19, TypeScript
- **Styling**: Tailwind CSS v4, shadcn/ui (Base UI primitives)
- **Database**: PostgreSQL 16 with Prisma ORM
- **Authentication**: NextAuth.js v5 (Auth.js)
- **State Management**: TanStack Query (server), Zustand (client)
- **Forms**: React Hook Form + Zod
- **Charts**: Recharts
- **Animations**: Framer Motion
- **Testing**: Vitest (unit), Playwright (E2E)

## Getting Started

### Prerequisites

- Node.js 20+
- pnpm 9+
- PostgreSQL 16+ (or Docker)
- Redis 7+ (optional, for sessions)

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd pos
   ```

2. **Install dependencies**
   ```bash
   pnpm install
   ```

3. **Set up environment variables**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. **Start database (using Docker)**
   ```bash
   docker-compose up -d
   ```

5. **Initialize database**
   ```bash
   pnpm db:generate
   pnpm db:push
   pnpm db:seed
   ```

6. **Start development server**
   ```bash
   pnpm dev
   ```

7. **Open application**
   - Main app: http://localhost:3000
   - POS Terminal: http://localhost:3000/pos
   - Dashboard: http://localhost:3000/dashboard

### Default Login

After seeding, use these credentials:
- **Email**: admin@pospro.com
- **Password**: password123

## Project Structure

```
src/
├── app/                    # Next.js App Router pages
│   ├── api/               # API routes
│   ├── dashboard/         # Dashboard pages
│   ├── pos/              # POS terminal
│   └── login/            # Authentication
├── actions/              # Server Actions (mutations)
├── components/
│   ├── ui/               # Base UI components (shadcn/ui)
│   ├── pos/              # POS-specific components
│   ├── dashboard/        # Dashboard components
│   └── layout/           # Layout components
├── hooks/                # Custom React hooks
├── lib/                  # Utilities & configurations
│   ├── auth.ts          # NextAuth configuration
│   ├── prisma.ts        # Prisma client
│   ├── permissions.ts   # RBAC utilities
│   └── utils.ts         # Helper functions
├── types/               # TypeScript definitions
└── styles/              # Global styles
```

## Database Schema

Key models include:
- **Tenant** - Multi-tenant support
- **Branch** - Physical locations
- **User/Employee** - Authentication & staff
- **Role/Permission** - RBAC system
- **Product/Category/Variant** - Catalog
- **Inventory/Movement** - Stock tracking
- **Transaction/Item/Payment** - Sales
- **Customer/Loyalty** - CRM
- **PurchaseOrder/Transfer** - Supply chain
- **CashierShift** - Shift management
- **AuditLog** - Compliance

## Development

### Available Scripts

```bash
pnpm dev              # Start development server
pnpm build            # Build for production
pnpm start            # Start production server
pnpm lint             # Run ESLint
pnpm type-check       # TypeScript type checking
pnpm test             # Run unit tests
pnpm test:e2e         # Run E2E tests
pnpm db:studio        # Open Prisma Studio
pnpm db:migrate       # Create migration
pnpm db:seed          # Seed database
```

### Code Style

- **ESLint** with Next.js config
- **Prettier** for formatting
- **TypeScript** strict mode
- **Husky** pre-commit hooks (configure separately)

## Deployment

### Production Build

```bash
pnpm build
pnpm start
```

### Environment Variables

Required for production:
- `DATABASE_URL` - PostgreSQL connection string
- `NEXTAUTH_SECRET` - Secure random string (32+ chars)
- `NEXTAUTH_URL` - Production URL

### Docker Deployment

```dockerfile
# Use multi-stage build for smaller image
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM node:20-alpine AS runner
WORKDIR /app
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "server.js"]
```

## Localization

Default configuration for Indonesian market:
- **Currency**: IDR (Indonesian Rupiah)
- **Tax**: PPN 11% (configurable)
- **Language**: Indonesian (with English support)
- **Timezone**: Asia/Jakarta
- **QRIS**: Ready for integration

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run tests and linting
5. Submit a pull request

## License

MIT License - see LICENSE file for details.

## Support

For issues and feature requests, please use the GitHub issue tracker.