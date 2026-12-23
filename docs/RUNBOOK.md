# Deployment Runbook

**Version:** 1.0.0  
**Last Updated:** 2026-12-23  
**Status:** Ready for staging

---

## Overview

This document covers deployment procedures for POS Pro to staging and production environments.

---

## Pre-Deployment Checklist

- [ ] Code reviewed and merged to main
- [ ] All tests passing: `bun run build`
- [ ] Environment variables prepared (see section below)
- [ ] Database backups taken (production only)
- [ ] Notify team of deployment window

---

## Environment Setup

### Staging Environment Variables

```bash
# .env.staging
DATABASE_URL="postgresql://pos_staging:staging_pass@db.staging.internal:5432/pos_staging"
NEXTAUTH_SECRET="$(openssl rand -base64 32)"
NEXTAUTH_URL="https://pos-staging.example.com"
NODE_ENV="production"
LOG_LEVEL="info"
```

### Production Environment Variables

```bash
# .env.production
DATABASE_URL="postgresql://pos_prod:$(aws secretsmanager get-secret-value --secret-id pos-db-password)@db.prod.internal:5432/pos_prod"
NEXTAUTH_SECRET="$(aws secretsmanager get-secret-value --secret-id pos-nextauth-secret)"
NEXTAUTH_URL="https://pos.example.com"
NODE_ENV="production"
LOG_LEVEL="warn"
```

---

## Database Migrations

### Before Deployment

1. **Check pending migrations:**
   ```bash
   npx prisma migrate status
   ```

2. **Create new migration (if schema changed):**
   ```bash
   npx prisma migrate dev --name describe_your_change
   ```

3. **Preview migration in staging:**
   ```bash
   npx prisma migrate deploy --preview-features
   ```

### During Deployment

1. **Apply migrations:**
   ```bash
   npx prisma migrate deploy
   ```

2. **Seed test data (staging only):**
   ```bash
   npx prisma db seed
   ```

---

## Deployment Steps

### Staging Deployment

```bash
# 1. Pull latest code
git checkout main
git pull origin main

# 2. Install dependencies
bun install

# 3. Build
bun run build

# 4. Run tests
bun run test  # if available

# 5. Apply migrations
npx prisma migrate deploy

# 6. Start application
NODE_ENV=production bun run start

# 7. Health check
curl https://pos-staging.example.com/health
```

### Production Deployment (Blue-Green)

```bash
# 1. Deploy to green environment
# (Repeat staging steps on separate instance)

# 2. Run smoke tests against green
# (Login, create transaction, generate receipt)

# 3. Switch load balancer from blue to green
# (Coordinated with DevOps)

# 4. Monitor green for 30 minutes
# (Check error logs, transaction flow, auth)

# 5. Keep blue running as rollback
# (For 24 hours minimum)
```

---

## Rollback Procedures

### Immediate Rollback (< 1 hour)

```bash
# If using blue-green:
# 1. Switch load balancer back to blue
# 2. Notify team
# 3. Investigate issue in green

# If database migration failed:
# 1. Prisma: npx prisma migrate resolve --rolled-back <migration-name>
# 2. Revert to previous version
# 3. Restore from backup if needed
```

### Full Rollback (database changes)

```bash
# 1. Stop application
# 2. Restore database from pre-deployment backup
# 3. Revert code to previous commit
# 4. Restart application
# 5. Run migrations to restore schema
```

---

## Secrets Management

### Rotating Secrets

**NextAuth Secret (causes all sessions to invalidate):**
```bash
# 1. Generate new secret
NEW_SECRET=$(openssl rand -base64 32)

# 2. Update in AWS Secrets Manager
aws secretsmanager update-secret \
  --secret-id pos-nextauth-secret \
  --secret-string "$NEW_SECRET"

# 3. Deploy updated application
# 4. Clear cached sessions if needed
```

**Database Credentials:**
```bash
# 1. Update password in database
# 2. Update in secrets manager
# 3. Restart application pods/servers
```

---

## Monitoring & Alerts

### Key Metrics to Watch

| Metric | Alert Threshold | Action |
|--------|-----------------|--------|
| Error Rate | > 1% | Page on-call |
| Response Time P95 | > 2s | Investigate performance |
| Transaction Success | < 99% | Rollback if critical |
| Database Connection | > 90% pool | Scale up connections |

### Log Locations

```
# Staging
tail -f /var/log/pos-staging/app.log

# Production
aws logs tail /ecs/pos-prod --follow
```

### Health Check Endpoint

```bash
curl -s https://pos.example.com/health | jq .
```

---

## Common Issues & Fixes

### "Database connection refused"
```bash
# Check DB is reachable
psql $DATABASE_URL -c "SELECT 1"

# Check credentials in secrets manager
aws secretsmanager get-secret-value --secret-id pos-db-password
```

### "Migration lock timeout"
```bash
# Reset migration lock in Prisma
npx prisma migrate resolve --rolled-back <migration-name>

# Or force unlock (dangerous):
DELETE FROM _prisma_migrations WHERE migration_name = 'lock';
```

### "NextAuth token verification failed"
```bash
# Regenerate sessions (users will need to re-login)
DELETE FROM sessions WHERE user_id IS NOT NULL;

# Or restart without clearing sessions
# (if only config issue)
```

### "Out of memory on build"
```bash
# Increase Node memory
export NODE_OPTIONS="--max-old-space-size=4096"
bun run build
```

---

## Post-Deployment Verification

1. **Login flow** - Create test account, login with email & password
2. **POS transaction** - Add items, pay, generate receipt
3. **Dashboard** - Verify KPIs and charts load
4. **Refund** - Search transaction, process refund
5. **Employee mgmt** - Create/edit employee
6. **Audit logging** - Check logs were written

---

## Schedule

| Environment | Deployment Window | Approval |
|-------------|-------------------|----------|
| **Staging** | Daily 10:00 UTC | Automatic (CI/CD) |
| **Production** | Tuesday 02:00 UTC | Requires sign-off |

---

## Contacts

- **On-Call Engineer:** `oncall@pos.example.com`
- **Database Admin:** `dba@pos.example.com`
- **DevOps:** `devops@pos.example.com`

---

## Version History

| Date | Version | Change |
|------|---------|--------|
| 2026-12-23 | 1.0.0 | Initial runbook for staging release |
