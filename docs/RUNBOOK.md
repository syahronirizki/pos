# Runbook

## Deploy
1. Set `DATABASE_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`.
2. Run `bun install --frozen-lockfile`.
3. Run `bun run db:migrate:deploy`.
4. Run `bun run build`.
5. Start with `bun run start`.

## Health
- `GET /health` returns `{ "status": "ok" }`.

## Rollback
- Stop the deployment.
- Redeploy the previous immutable build.
- Restore the database only from an approved backup; never run destructive rollback commands casually.

## Secrets
Store secrets in the deployment provider. Rotate `NEXTAUTH_SECRET` and provider keys after exposure. Do not commit `.env`, cookie exports, or credentials.
