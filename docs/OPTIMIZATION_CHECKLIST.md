# Performance Optimization Checklist

**Version:** 1.0.0  
**Target:** 500+ concurrent users, P95 < 2s  
**Status:** Pre-Implementation

---

## Database Optimizations

### Indexes

- [ ] Add `idx_transaction_tenant_created`
  ```sql
  CREATE INDEX idx_transaction_tenant_created 
    ON "Transaction"(tenantId, "createdAt" DESC);
  ```
  **Impact:** Transaction list queries (-90% query time)

- [ ] Add `idx_product_tenant_status`
  ```sql
  CREATE INDEX idx_product_tenant_status 
    ON "Product"(tenantId, status)
    WHERE status = 'ACTIVE';
  ```
  **Impact:** POS product grid (-85% query time)

- [ ] Add `idx_inventory_branch_product`
  ```sql
  CREATE INDEX idx_inventory_branch_product 
    ON "Inventory"(branchId, productId);
  ```
  **Impact:** Stock lookups (-75% query time)

- [ ] Add `idx_auditlog_entity`
  ```sql
  CREATE INDEX idx_auditlog_entity 
    ON "AuditLog"(entityType, entityId);
  ```
  **Impact:** Audit log queries (-80% query time)

- [ ] Add `idx_customer_tenant`
  ```sql
  CREATE INDEX idx_customer_tenant 
    ON "Customer"(tenantId, "createdAt" DESC);
  ```
  **Impact:** Customer search (-70% query time)

- [ ] Run `ANALYZE` to update statistics
  ```sql
  ANALYZE;
  ```

### Connection Pool

- [ ] Increase max connections
  ```
  PGPOOL_MAX_CONNECTIONS=200
  PGPOOL_MIN_CONNECTIONS=20
  PGPOOL_RESERVED_CONNECTIONS=10
  ```

- [ ] Enable connection recycling
  ```
  PGPOOL_CHILD_LIFE_TIME=600
  ```

- [ ] Enable statement pooling
  ```
  PGPOOL_STATEMENT_CACHE_SIZE=1000
  ```

### Query Optimization

- [ ] Fix N+1 query in `getTransactions`
  - Before: Loop `findMany` + loop `findUnique` for customer
  - After: Single `findMany` with `include: { customer: true }`
  - Expected savings: 95% fewer queries

- [ ] Fix N+1 query in `getPosProducts`
  - Before: Loop product variants separately
  - After: Single query with `include: { variants: true, inventories: true }`
  - Expected savings: 90% fewer queries

- [ ] Add query pagination to dashboard
  - Limit transaction list to 50
  - Lazy-load additional transactions
  - Expected savings: 60% faster page load

- [ ] Cache KPI calculations
  - Compute once per day
  - Store in Redis with 24-hour TTL
  - Expected savings: 95% faster dashboard

### Statistics

- [ ] Run `REINDEX` on large tables
  ```sql
  REINDEX TABLE "Transaction";
  REINDEX TABLE "Product";
  ```

---

## Application Optimizations

### Caching

- [ ] Implement Redis caching for KPIs
  ```typescript
  // Cache key: kpi:{tenantId}:{date}
  // TTL: 24 hours
  // Invalidate on: transaction create/refund
  ```

- [ ] Cache product grid (branch-level)
  ```typescript
  // Cache key: products:{branchId}:{status}
  // TTL: 1 hour (or invalidate on product update)
  // Expected improvement: 80% faster POS terminal load
  ```

- [ ] Add HTTP caching headers
  ```
  Cache-Control: public, max-age=3600, must-revalidate
  ETag: "version-hash"
  ```

### Response Compression

- [ ] Enable gzip compression in Next.js
  ```typescript
  // next.config.mjs
  export default {
    compress: true,
  };
  ```
  **Impact:** 60% smaller response payload

### Code Splitting

- [ ] Lazy-load dashboard charts
  ```typescript
  import dynamic from 'next/dynamic';
  const Chart = dynamic(() => import('@/components/Chart'), {
    loading: () => <Skeleton />,
  });
  ```

- [ ] Code split by route
  - Already using Next.js automatic splitting
  - Verify chunk sizes < 100KB each

### Image Optimization

- [ ] Use next/image for all product images
  ```typescript
  import Image from 'next/image';
  <Image src={url} alt="..." width={300} height={300} />
  ```
  **Impact:** 70% smaller images, lazy loading

---

## Infrastructure Optimizations

### Database Scaling

- [ ] Upgrade RDS instance
  - Current: t3.medium (2 vCPU, 4GB RAM)
  - Target: t3.large (2 vCPU, 8GB RAM) [preferred]
  - Or: t3.xlarge (4 vCPU, 16GB RAM) [if stress testing fails]
  - **Cost:** +50% (-100% depending on instance type)

- [ ] Enable auto-scaling storage
  ```bash
  aws rds modify-db-instance \
    --db-instance-identifier pos-prod-db \
    --max-allocated-storage 1000
  ```

- [ ] Enable automated backups
  ```bash
  --backup-retention-period 30
  --multi-az  # For high availability
  ```

### Application Scaling

- [ ] Increase replicas from 2 to 4
  ```bash
  kubectl scale deployment pos-app --replicas=4
  ```
  **Impact:** 2x throughput, 4x concurrent capacity

- [ ] Configure auto-scaling groups
  ```
  Min: 2 instances
  Max: 10 instances
  Target CPU: 60%
  Target Memory: 70%
  ```

- [ ] Add load balancer health checks
  ```
  Interval: 10 seconds
  Timeout: 2 seconds
  Healthy threshold: 2
  Unhealthy threshold: 3
  ```

### CDN & Static Assets

- [ ] Enable CloudFront CDN
  ```
  Origin: pos.example.com
  Cache behavior: 
    - /static/* → 365 days
    - /api/* → No cache
    - /* → 1 hour
  Compression: gzip, brotli
  ```

- [ ] Move static assets to S3
  ```
  public/fonts → S3 bucket
  public/images → S3 bucket
  public/icons → S3 bucket
  ```

---

## Monitoring & Baselines

### Setup Datadog Monitoring

- [ ] Configure application metrics
  ```
  - http_requests (count, latency, errors)
  - database_queries (count, duration)
  - cache_hits (rate)
  - memory_usage (gauge)
  - cpu_usage (gauge)
  ```

- [ ] Configure database metrics
  ```
  - connections (gauge)
  - replication_lag (gauge)
  - slow_queries (count)
  - table_sizes (gauge)
  ```

- [ ] Configure alerting
  ```
  - Error rate > 1% → Alert
  - P95 latency > 2s → Alert
  - CPU > 70% → Alert
  - Memory > 80% → Alert
  - DB connections > 150 → Alert
  ```

### Baseline Recording

- [ ] Single user baseline
  - Page load times: Dashboard, POS, Transactions
  - Database query times: Top 5 queries
  - Memory/CPU: Idle state

- [ ] 10-user load test
  - Record all metrics
  - Expected: Linear scaling

- [ ] 100-user load test
  - Record all metrics
  - Expected: Continue linear scaling

- [ ] Stress test (500 users)
  - Record breaking point
  - Expected: Graceful degradation

---

## Success Criteria Checklist

### Performance Targets

- [ ] Dashboard load time P95 < 2s
- [ ] API response time P95 < 500ms
- [ ] Database query time P95 < 100ms
- [ ] Concurrent users: 500+ stable
- [ ] Error rate < 1%
- [ ] Memory usage < 80%
- [ ] CPU usage < 70%

### Code Quality

- [ ] All N+1 queries fixed
- [ ] All caching implemented
- [ ] All indexes created
- [ ] Code splitting verified
- [ ] Image optimization enabled

### Infrastructure

- [ ] Database upgraded (if needed)
- [ ] Application scaled to 4+ replicas
- [ ] CDN enabled for static assets
- [ ] Auto-scaling configured
- [ ] Monitoring dashboards live

### Documentation

- [ ] Performance baseline recorded
- [ ] Optimization changes documented
- [ ] Runbook updated with scaling procedures
- [ ] Team trained on monitoring

---

## Post-Optimization Validation

```bash
# 1. Run load tests again
k6 run tests/load-test.js --vus 100 --duration 10m --out json=results-optimized.json

# 2. Compare baseline vs optimized
# Expected: 50%+ improvement in P95 latency

# 3. Record final metrics
# Document in PERFORMANCE_BASELINE.md

# 4. Get sign-off
# CTO, DevOps lead, Database admin
```

---

## Optimization Priority

1. **Critical** (Do first)
   - Database indexes (5 min, -80% query time)
   - Fix N+1 queries (30 min, -95% queries)
   - Cache KPIs (20 min, -95% dashboard time)

2. **High** (Do next)
   - Response compression (5 min, -60% payload)
   - Increase app replicas (5 min, 2x throughput)
   - Upgrade RDS instance (10 min, 2x capacity)

3. **Medium** (Nice to have)
   - CDN setup (30 min, -70% asset delivery time)
   - Image optimization (20 min, -70% image size)
   - Code splitting (30 min, -50% JS payload)

4. **Low** (Optional for now)
   - Query result caching
   - Service workers
   - WebSocket optimization

---

## Estimation

| Item | Effort | Impact | Priority |
|------|--------|--------|----------|
| Database indexes | 15 min | -80% queries | Critical |
| Fix N+1 queries | 45 min | -95% queries | Critical |
| Cache KPIs | 30 min | -95% dashboard | Critical |
| Response compression | 10 min | -60% payload | High |
| Scale to 4 replicas | 10 min | 2x throughput | High |
| Upgrade DB | 20 min | 2x capacity | High |
| CDN setup | 60 min | -70% assets | Medium |

**Total Critical Path:** 1.5 hours  
**Total with High Priority:** 2 hours  
**Expected P95 improvement:** 60-70%

