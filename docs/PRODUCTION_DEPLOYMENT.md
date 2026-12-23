# Production Deployment Configuration

**Status:** Ready for approval and deployment  
**Date:** 2026-12-23  
**Timeline:** Estimated 4-6 hours for complete cutover

---

## Pre-Production Checklist

### Security & Compliance
- [ ] SSL certificate obtained and installed (wildcard for `*.pos.example.com`)
- [ ] CORS configured for allowed origins only
- [ ] Rate limiting enabled on login endpoints
- [ ] WAF (Web Application Firewall) rules configured
- [ ] DDoS protection enabled
- [ ] Secrets rotated (NEXTAUTH_SECRET, DB password)
- [ ] Backup encryption key secured
- [ ] Security audit passed

### Infrastructure
- [ ] Production database provisioned (PostgreSQL 16, HA-enabled)
- [ ] Database backup strategy tested (hourly snapshots, 30-day retention)
- [ ] Database replication to standby verified
- [ ] Load balancer configured (blue-green capable)
- [ ] CDN configured for static assets
- [ ] Monitoring dashboards created (Datadog/New Relic)
- [ ] Alert rules configured (CPU, memory, error rate)
- [ ] Log aggregation setup (CloudWatch/ELK)
- [ ] On-call rotation configured

### Documentation
- [ ] Runbook reviewed by DevOps
- [ ] Incident response procedure documented
- [ ] Escalation contacts list created
- [ ] Disaster recovery procedure tested
- [ ] Database recovery procedure tested

### Stakeholders
- [ ] Business sign-off obtained
- [ ] User communication sent (cutover timing)
- [ ] Support team trained
- [ ] Legacy system owners notified

---

## Production Environment Setup

### DNS Configuration

```bash
# CNAME record pointing to load balancer
pos.example.com    CNAME  lb-prod.example.com

# SSL certificate for wildcard
*.pos.example.com  SSL Certificate
```

### Database Configuration

```bash
# Production RDS/PostgreSQL setup
DATABASE_URL="postgresql://pos_prod:$(aws secretsmanager get-secret-value --secret-id pos-prod-db-password --query SecretString --output text)@pos-prod-db.example.com:5432/pos_prod_db"

# Connection pool settings
PGPOOL_MAX_CONNECTIONS=100
PGPOOL_MIN_CONNECTIONS=10

# Backup configuration
# - Automated daily snapshots at 02:00 UTC
# - 30-day retention
# - Cross-region replication
```

### Secrets Management

```bash
# AWS Secrets Manager entries required:

# 1. NextAuth Secret (auto-rotated every 90 days)
aws secretsmanager create-secret \
  --name pos-prod-nextauth-secret \
  --secret-string "$(openssl rand -base64 32)" \
  --description "NextAuth JWT secret for production"

# 2. Database Password
aws secretsmanager create-secret \
  --name pos-prod-db-password \
  --secret-string "$(openssl rand -base64 32)" \
  --description "PostgreSQL production password"

# 3. Email API Key (future)
aws secretsmanager create-secret \
  --name pos-prod-email-api-key \
  --secret-string "your-resend-api-key" \
  --description "Resend email service API key"

# 4. Payment provider keys (future)
aws secretsmanager create-secret \
  --name pos-prod-midtrans-keys \
  --secret-string '{"server_key":"...","client_key":"..."}' \
  --description "Midtrans payment gateway keys"
```

### Environment Variables

Create `.env.production`:

```bash
# App
NODE_ENV=production
LOG_LEVEL=warn
DEBUG=false

# Database
DATABASE_URL="postgresql://pos_prod:...@pos-prod-db.example.com:5432/pos_prod_db"

# Auth
NEXTAUTH_SECRET="$(aws secretsmanager get-secret-value --secret-id pos-prod-nextauth-secret)"
NEXTAUTH_URL="https://pos.example.com"

# Monitoring
DATADOG_API_KEY="dd-......"
DATADOG_ENV="production"
DATADOG_SERVICE="pos-api"

# Email (future)
# RESEND_API_KEY="......"

# Payment (future)
# MIDTRANS_SERVER_KEY="......"
```

---

## Blue-Green Deployment Architecture

```
                    ┌─────────────────────┐
                    │   Load Balancer     │
                    │  (Route 53 Alias)   │
                    └──────────┬──────────┘
                               │
                ┌──────────────┴──────────────┐
                │                             │
        ┌───────▼────────┐          ┌────────▼────────┐
        │  BLUE (Active) │          │ GREEN (Standby) │
        │  - 2 Instances │          │  - 2 Instances  │
        │  - 16GB RAM    │          │  - 16GB RAM     │
        │  - Auto-scale  │          │  - Auto-scale   │
        └────────────────┘          └─────────────────┘
                │                            │
                └────────────┬───────────────┘
                             │
                    ┌────────▼─────────┐
                    │  RDS Primary DB  │ (Multi-AZ)
                    │  - PostgreSQL 16 │
                    │  - 100 GB SSD    │
                    └──────────────────┘
                             │
                    ┌────────▼─────────┐
                    │  RDS Standby DB  │ (Read replica)
                    └──────────────────┘
```

### Deployment Steps

1. **Build & Push Green**
   ```bash
   git tag v1.0.0-prod
   docker build -t pos:v1.0.0-prod .
   docker push gcr.io/pos-prod/app:v1.0.0-prod
   ```

2. **Deploy to Green Environment**
   ```bash
   # Update green deployment
   kubectl set image deployment/pos-green \
     app=gcr.io/pos-prod/app:v1.0.0-prod
   
   # Wait for rollout
   kubectl rollout status deployment/pos-green
   ```

3. **Smoke Tests on Green**
   ```bash
   ./scripts/smoke-tests.sh https://green-pos.example.com
   # Verify: login, POS, refund, employees
   ```

4. **Database Migrations (if needed)**
   ```bash
   # Run on shared DB (both blue & green use same DB)
   npx prisma migrate deploy --preview-features
   ```

5. **Switch Load Balancer (Blue → Green)**
   ```bash
   # Update Route53 to point to green
   aws route53 change-resource-record-sets \
     --hosted-zone-id Z123456789 \
     --change-batch file://failover.json
   ```

6. **Verify Production**
   ```bash
   curl https://pos.example.com/health
   # Expected: HTTP 200
   ```

7. **Monitor for Issues (30 min)**
   - Watch error logs
   - Monitor transaction flow
   - Check response times
   - Verify no data corruption

8. **Rollback if Needed** (within 30 min window)
   ```bash
   # Switch back to blue
   aws route53 change-resource-record-sets ...
   # Notify team
   ```

---

## Monitoring & Alerts

### Key Metrics

```yaml
Alerts:
  - name: High Error Rate
    threshold: > 5% error rate for 5 min
    action: Page on-call engineer

  - name: High Response Time
    threshold: P95 > 2s
    action: Alert DevOps, check DB

  - name: Database Connection Pool
    threshold: > 80% utilization
    action: Scale up connections

  - name: Disk Space
    threshold: > 80% full
    action: Page DevOps team

  - name: Transaction Failure
    threshold: > 10 failed transactions/min
    action: Page on-call + payment team
```

### Dashboard Queries

```sql
-- Real-time transaction success rate
SELECT
  COUNT(CASE WHEN status = 'COMPLETED' THEN 1 END) * 100.0 / COUNT(*) as success_rate
FROM "Transaction"
WHERE "createdAt" > NOW() - INTERVAL '5 minutes'
  AND tenantId = 'tenant-prod';

-- Top error types (last hour)
SELECT error_message, COUNT(*) as count
FROM "AuditLog"
WHERE "createdAt" > NOW() - INTERVAL '1 hour'
  AND action = 'ERROR'
GROUP BY error_message
ORDER BY count DESC
LIMIT 10;

-- Database query performance
SELECT query, mean_time, max_time, calls
FROM pg_stat_statements
ORDER BY mean_time DESC
LIMIT 10;
```

---

## Cutover Timeline

### Day of Cutover (Tuesday 02:00 UTC)

**T-0: 01:30 UTC - Pre-flight Check**
```
- [ ] All stakeholders ready
- [ ] Green environment tested and healthy
- [ ] Database backed up
- [ ] On-call engineer standing by
- [ ] Support team notified
```

**T-0: 02:00 UTC - Switch Traffic**
```
- [ ] Update Route53 to point to green
- [ ] Verify traffic flowing to green
- [ ] Monitor error logs
```

**T+15min - Verification**
```
- [ ] Run smoke tests
- [ ] Check real transactions completing
- [ ] Verify refunds working
- [ ] Check employee management
- [ ] Confirm audit logs recording
```

**T+30min - Full Verification**
```
- [ ] Check dashboard KPIs updating
- [ ] Verify no data integrity issues
- [ ] Monitor performance metrics
- [ ] Check database replication lag
```

**T+60min - Declare Success**
```
- [ ] All checks passed
- [ ] Keep blue running as rollback
- [ ] Notify business of go-live
- [ ] Update status page
```

**T+24h - Decommission Blue**
```
- [ ] Keep blue running for 24h minimum
- [ ] Collect final metrics
- [ ] Archive logs
- [ ] Update documentation
```

---

## Rollback Procedure (If Needed)

### Quick Rollback (< 10 min)

```bash
# 1. Update Route53 back to blue
aws route53 change-resource-record-sets \
  --hosted-zone-id Z123456789 \
  --change-batch file://rollback.json

# 2. Verify traffic flowing to blue
curl https://pos.example.com/health

# 3. Notify team
# Slack: #incidents
# Email: devops@pos.example.com
```

### Full Rollback (database changes)

```bash
# 1. Stop application
kubectl scale deployment pos-green --replicas=0

# 2. Restore database from pre-deployment backup
# AWS RDS: Restore snapshot from before cutover

# 3. Verify database restored
psql $DATABASE_URL -c "SELECT version();"

# 4. Update Route53 to blue
aws route53 change-resource-record-sets ...

# 5. Restart application
kubectl scale deployment pos-blue --replicas=2

# 6. Run smoke tests
./scripts/smoke-tests.sh https://pos.example.com
```

---

## Post-Cutover Activities

### Day 1 (Cutover Day)
- [ ] 24-hour monitoring
- [ ] On-call rotation (2x engineers)
- [ ] No other changes allowed
- [ ] Log all issues for retrospective

### Day 2-7 (Stabilization Week)
- [ ] Daily health checks
- [ ] User feedback collection
- [ ] Performance trending
- [ ] Bug fixes for critical issues

### Week 2+
- [ ] Release notes published
- [ ] Training materials updated
- [ ] Decommission legacy system (if applicable)
- [ ] Retrospective meeting scheduled

---

## Support Contacts

| Role | Name | Phone | Slack | On-Call |
|------|------|-------|-------|---------|
| DevOps Lead | _____ | _____ | _____ | M-F 9-5 |
| Database Admin | _____ | _____ | _____ | 24/7 |
| Backend Lead | _____ | _____ | _____ | M-F 9-5 |
| Product Manager | _____ | _____ | _____ | M-F 9-5 |

**On-Call Escalation:**
1. First responder (DevOps)
2. Database Admin (if DB issue)
3. Engineering Manager (if unresolved after 30min)
4. VP Engineering (if still unresolved after 1h)

---

## Sign-Off

| Role | Name | Date | Approval |
|------|------|------|----------|
| CTO | _____ | ____ | _____ |
| VP Ops | _____ | ____ | _____ |
| Product | _____ | ____ | _____ |
| Security | _____ | ____ | _____ |

---

## References

- Deployment Runbook: `docs/RUNBOOK.md`
- Staging Test Plan: `docs/STAGING_TEST_PLAN.md`
- Architecture: `docs/ARCHITECTURE.md` (to be created)
- SLA: `docs/SLA.md` (to be created)
