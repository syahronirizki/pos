# POS App

## Foundation
- Next.js 16 App Router, React 19, TypeScript, Bun.
- Thermal Receipt design direction: see `docs/DESIGN.md`.
- Product scope: see `docs/PRD.md`.

## Commands
- `bun run dev` — local server
- `bun run lint` — ESLint
- `bun run type-check` — TypeScript
- `bun run build` — production build
- `bun run db:generate` — Prisma client

## Rules
- Keep server actions ordered: auth → permission → validation → execution → audit.
- Validate env only at runtime boundaries; never commit secrets.
- Keep new product code under `src/features/<feature>`; shared code under `src/shared`.
- Foundation changes stop at `/health`; no product feature work here.
