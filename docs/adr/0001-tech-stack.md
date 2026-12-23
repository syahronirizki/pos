# ADR 0001: Technology Stack Selection

## Status
Accepted

## Context
We need to choose a technology stack for a modern, production-ready POS application with the following requirements:
- Fast, responsive transaction workflows
- Touch-friendly, interactive interface
- Real-time inventory management
- Secure authentication with RBAC
- Scalable architecture
- Indonesian market localization (IDR, QRIS, PPN)
- Offline capability for unreliable networks

## Decision
We will use:
- **Frontend:** Next.js 15 (App Router) with React 19, TypeScript
- **Styling:** Tailwind CSS v4 + shadcn/ui (Base UI primitives)
- **Database:** PostgreSQL 16 with Prisma ORM
- **Authentication:** NextAuth.js v5 (Auth.js)
- **State Management:** React Query (server) + Zustand (client POS cart)
- **Forms:** React Hook Form + Zod
- **Animations:** Framer Motion
- **Charts:** Recharts (via shadcn/ui Chart component)
- **Testing:** Vitest (unit) + Playwright (E2E)
- **Package Manager:** pnpm

## Alternatives Considered

### Vite + React SPA + Separate Backend
**Pros:** Simpler mental model, faster HMR, flexible backend
**Cons:** No SSR/SEO, duplicate routing, separate deployment, no Server Components

### React Router v7
**Pros:** Modern, SSR, file-based routing
**Cons:** Smaller ecosystem, less mature than Next.js

### tRPC vs Next.js API Routes
**Decision:** Next.js Server Actions + API Routes
**Reason:** Native to Next.js 15, progressive enhancement, less boilerplate, works with middleware

### Prisma vs Drizzle vs Raw SQL
**Decision:** Prisma ORM
**Reason:** Best TypeScript DX, migrations, multi-tenant support, mature ecosystem

### NextAuth.js vs Clerk vs Custom
**Decision:** NextAuth.js v5
**Reason:** Self-hosted, flexible providers, edge-compatible, no vendor lock-in

### Tailwind + shadcn/ui vs Material UI vs Chakra
**Decision:** Tailwind + shadcn/ui
**Reason:** Copy-paste ownership, no runtime overhead, full customization, design system ready

## Consequences

### Positive
- Unified full-stack framework reduces context switching
- Server Components by default = smaller client bundles
- Type-safe database access end-to-end
- Excellent developer experience with hot reload
- Strong ecosystem and community
- Vercel deployment optimized

### Negative
- Next.js complexity (App Router learning curve)
- Serverless cold starts for API routes
- Prisma connection pooling needed in production
- Bundle size larger than minimal SPA

## Mitigation
- Invest in team onboarding for App Router patterns
- Use Prisma Accelerate or PgBouncer for connection pooling
- Monitor bundle size, use dynamic imports
- Leverage Next.js caching strategies

## References
- [Next.js 15 Documentation](https://nextjs.org/docs)
- [Prisma ORM](https://www.prisma.io/docs)
- [NextAuth.js v5](https://authjs.dev)
- [shadcn/ui](https://ui.shadcn.com)