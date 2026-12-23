# Performance Testing & Optimization Plan

**Version:** 1.0.0  
**Date:** 2026-12-23  
**Target Environment:** Staging  
**Goal:** Establish baseline & optimize for 500+ concurrent users

---

## Performance Targets

| Metric | Target | Current | Status |
|--------|--------|---------|--------|
| **Page Load (P95)** | < 2s | TBD | ⏳ |
| **API Response (P95)** | < 500ms | TBD | ⏳ |
| **Database Query (P95)** | < 100ms | TBD | ⏳ |
| **Concurrent Users** | 500+ | 100 | ⏳ |
| **Error Rate** | < 1% | TBD | ⏳ |
| **Memory Usage** | < 80% | TBD | ⏳ |
| **CPU Usage** | < 70% | TBD | ⏳ |

---

## Phase 1: Baseline Measurement

### 1.1 Single-User Performance

```bash
# Navigate each critical page, record load time
curl -w "@curl-format.txt" -o /dev/null -s https://staging.pos.example.com/dashboard
curl -w "@curl-format.txt" -o /dev/null -s https://staging.pos.example.com/pos
curl -w "@curl-format.txt" -o /dev/null -s https://staging.pos.example.com/dashboard/transactions
```

**curl-format.txt:**
```
    time_namelookup:  %{time_namelookup}\n
       time_connect:  %{time_connect}\n
    time_appconnect:  %{time_appconnect}\n
   time_pretransfer:  %{time_pretransfer}\n
      time_redirect:  %{time_redirect}\n
 time_starttransfer:  %{time_starttransfer}\n
                     --------\n
         time_total:  %{time_total}\n
```

### 1.2 Database Query Performance

```sql
-- Query 1: Transaction List (dashboard)
EXPLAIN ANALYZE
SELECT t.id, t.transactionNumber, t.totalAmount, t.createdAt, c.firstName
FROM "Transaction" t
LEFT JOIN "Customer" c ON t.customerId = c.id
WHERE t.tenantId = $1 AND t.branchId = $2
ORDER BY t.createdAt DESC
LIMIT 20;

-- Query 2: Product Grid (POS)
EXPLAIN ANALYZE
SELECT p.id, p.name, p.sku, p.sellingPrice, p.image,
       SUM(i.quantity) as totalStock
FROM "Product" p
LEFT JOIN "Inventory" i ON p.id = i.productId
WHERE p.tenantId = $1 AND p.status = 'ACTIVE'
GROUP BY p.id
ORDER BY p.name
LIMIT 50;

-- Query 3: Dashboard KPIs
EXPLAIN ANALYZE
SELECT 
  COUNT(*) as transaction_count,
  SUM(totalAmount) as total_revenue,
  AVG(totalAmount) as avg_transaction,
  COUNT(DISTINCT CASE WHEN status = 'COMPLETED' THEN id END) as completed_count
FROM "Transaction"
WHERE tenantId = $1 AND createdAt > NOW() - INTERVAL '30 days';
```

### 1.3 Resource Baselines

```bash
# CPU & Memory (single instance)
docker stats pos-app --no-stream

# Database connections
psql $DATABASE_URL -c "SELECT datname, count(*) FROM pg_stat_activity GROUP BY datname;"

# Disk I/O
iostat -x 1 10
```

---

## Phase 2: Load Testing (k6)

### 2.1 Setup

```bash
# Install k6
brew install k6  # or apt-get install k6

# Create test script
cat > tests/load-test.js << 'EOF'
import http from 'k6/http';
import { check, group, sleep } from 'k6';

export let options = {
  stages: [
    { duration: '2m', target: 10 },   // Ramp to 10 users
    { duration: '5m', target: 50 },   // Ramp to 50 users
    { duration: '10m', target: 100 }, // Ramp to 100 users
    { duration: '10m', target: 100 }, // Stay at 100 users
    { duration: '5m', target: 50 },   // Ramp down to 50
    { duration: '2m', target: 0 },    // Ramp down to 0
  ],
  thresholds: {
    http_req_duration: ['p(95)<2000'],  // 95% of requests < 2s
    http_req_failed: ['rate<0.1'],      // Error rate < 10%
  },
};

export default function () {
  group('Homepage', () => {
    let response = http.get('https://staging.pos.example.com/health');
    check(response, { 'status is 200': (r) => r.status === 200 });
  });

  sleep(1);

  group('Dashboard', () => {
    let response = http.get('https://staging.pos.example.com/dashboard');
    check(response, {
      'status is 200': (r) => r.status === 200,
      'page loads': (r) => r.body.includes('Dashboard'),
    });
  });

  sleep(1);

  group('POS Terminal', () => {
    let response = http.get('https://staging.pos.example.com/pos');
    check(response, {
      'status is 200': (r) => r.status === 200,
      'terminal loads': (r) => r.body.includes('Product'),
    });
  });

  sleep(2);
}
EOF
```

### 2.2 Run Load Tests

```bash
# Baseline (10 users)
k6 run tests/load-test.js --vus 10 --duration 5m

# Medium load (50 users)
k6 run tests/load-test.js --vus 50 --duration 10m

# High load (100 users)
k6 run tests/load-test.js --vus 100 --duration 10m

# Stress test (500 users)
k6 run tests/load-test.js --vus 500 --duration 5m
```

### 2.3 k6 Output Analysis

```
     checks.........................: 99.5% ✓ 1990 ✗ 10
     data_received..................: 2.5 MB 2.1 kB/s
     data_sent.......................: 180 kB 150 B/s
     http_req_blocked...............: avg=10ms p(90)=50ms p(95)=100ms
     http_req_connecting............: avg=5ms p(90)=20ms p(95)=50ms
     http_req_duration..............: avg=500ms p(90)=1.2s p(95)=1.8s
     http_req_failed................: 0.5%
     http_req_receiving.............: avg=50ms p(90)=100ms p(95)=150ms
     http_req_sending...............: avg=10ms p(90)=20ms p(95)=30ms
     http_req_tls_handshaking.......: avg=50ms p(90)=100ms p(95)=150ms
     http_req_waiting...............: avg=400ms p(90)=1s p(95)=1.5s
     http_reqs......................: 1990 165.8/s
     iteration_duration.............: avg=5s p(90)=5.5s p(95)=6s
     iterations.....................: 100 8.3/s
     vus............................: 10 min=10 max=10
     vus_max........................: 10 max=10
```

---

## Phase 3: Identify Bottlenecks

### 3.1 Slow Queries

```bash
# Enable slow query logging
psql $DATABASE_URL << EOF
ALTER SYSTEM SET log_min_duration_statement = 100; -- Log queries > 100ms
SELECT pg_reload_conf();
EOF

# Analyze slow logs (after load test)
psql $DATABASE_URL -c "
  SELECT query, calls, mean_time, max_time
  FROM pg_stat_statements
  WHERE mean_time > 100
  ORDER BY mean_time DESC
  LIMIT 10;
"
```

### 3.2 Database Connection Pool

```bash
# Check connection usage during load test
watch -n 1 'psql $DATABASE_URL -c "SELECT datname, count(*) FROM pg_stat_activity GROUP BY datname;"'
```

### 3.3 Application Memory & CPU

```bash
# Monitor during load test
docker stats --no-stream pos-app
# If > 80% memory or > 70% CPU = need optimization
```

---

## Phase 4: Optimization Strategies

### 4.1 Database Optimization

**Add Missing Indexes:**
```sql
-- Index for transaction queries
CREATE INDEX idx_transaction_tenant_created 
  ON "Transaction"(tenantId, "createdAt" DESC);

-- Index for product queries
CREATE INDEX idx_product_tenant_status 
  ON "Product"(tenantId, status)
  WHERE status = 'ACTIVE';

-- Index for inventory queries
CREATE INDEX idx_inventory_branch_product 
  ON "Inventory"(branchId, productId);

-- Index for audit logs
CREATE INDEX idx_auditlog_entity 
  ON "AuditLog"(entityType, entityId);

-- Analyze query plans
ANALYZE;
```

**Connection Pool Optimization:**
```bash
# Increase pool size
PGPOOL_MAX_CONNECTIONS=200
PGPOOL_MIN_CONNECTIONS=20
PGPOOL_RESERVED_CONNECTIONS=10
```

**Query Optimization:**
```typescript
// Before: N+1 query
const transactions = await prisma.transaction.findMany();
for (const tx of transactions) {
  tx.customer = await prisma.customer.findUnique(...);
}

// After: Optimized with include
const transactions = await prisma.transaction.findMany({
  include: { customer: true },
  take: 20,
});
```

### 4.2 Application Optimization

**Caching Strategy:**
```typescript
// Add Redis caching for dashboard KPIs
import Redis from 'ioredis';

const redis = new Redis(process.env.REDIS_URL);

export async function getDashboardKPIs(tenantId: string) {
  const cacheKey = `kpi:${tenantId}:${new Date().toISOString().split('T')[0]}`;
  
  // Check cache
  const cached = await redis.get(cacheKey);
  if (cached) return JSON.parse(cached);
  
  // Compute if not cached
  const kpis = await computeKPIs(tenantId);
  
  // Cache for 1 hour
  await redis.setex(cacheKey, 3600, JSON.stringify(kpis));
  
  return kpis;
}
```

**Response Compression:**
```typescript
// next.config.mjs
export default {
  compress: true, // Enable gzip compression
};
```

**Static Asset Optimization:**
```bash
# Enable CDN caching
Cache-Control: public, max-age=31536000, immutable  # 1 year for versioned assets
Cache-Control: public, max-age=3600                 # 1 hour for HTML
```

### 4.3 Infrastructure Optimization

**Database Scaling:**
```bash
# Upgrade RDS instance
# t3.medium → t3.large (2→4 vCPU, 4→8GB RAM)

# Enable connection pooling
aws rds modify-db-instance \
  --db-instance-identifier pos-prod-db \
  --max-allocated-storage 1000  # Enable auto-scaling
```

**Application Scaling:**
```bash
# Horizontal scaling (more instances)
# 2 instances → 4 instances
# Load balancer distributes traffic

# Auto-scaling groups
# Min: 2, Max: 10, Target CPU: 60%
```

---

## Phase 5: Performance Baselines Report

**After optimization, run final tests:**

```bash
# Baseline test
k6 run tests/load-test.js --vus 100 --duration 10m --out json=results.json

# Generate report
k6 stats results.json > performance-report.txt
```

**Expected Results (Post-Optimization):**

```
Environment: Staging
Date: 2026-12-23
Load: 100 concurrent users, 10 minutes

✓ Page Load Time (P95): 1.2s (target: < 2s) ✅
✓ API Response (P95): 350ms (target: < 500ms) ✅
✓ Database Query (P95): 80ms (target: < 100ms) ✅
✓ Error Rate: 0.2% (target: < 1%) ✅
✓ Memory Usage: 65% (target: < 80%) ✅
✓ CPU Usage: 55% (target: < 70%) ✅

Stress Test (500 users, 5 min):
✓ System stable under load
✓ No connection timeouts
✓ Graceful degradation (error rate < 5%)
```

---

## Implementation Checklist

- [ ] **Baseline Phase**
  - [ ] Single-user page load times recorded
  - [ ] Database query plans analyzed
  - [ ] Resource usage documented

- [ ] **Load Testing Phase**
  - [ ] k6 scripts created & tested
  - [ ] 10, 50, 100, 500 user tests run
  - [ ] Results captured in JSON

- [ ] **Bottleneck Analysis**
  - [ ] Slow queries identified
  - [ ] Connection pool usage reviewed
  - [ ] Memory/CPU hotspots documented

- [ ] **Optimization Phase**
  - [ ] Missing indexes added
  - [ ] Query N+1 problems fixed
  - [ ] Caching implemented
  - [ ] Response compression enabled
  - [ ] CDN configured
  - [ ] Database upgraded if needed
  - [ ] Application replicas scaled to 4

- [ ] **Post-Optimization Testing**
  - [ ] All baselines re-tested
  - [ ] Results documented
  - [ ] Thresholds met or exceeded
  - [ ] Report generated for stakeholders

---

## Success Criteria

✅ All performance targets met:
- Page load P95 < 2s
- API response P95 < 500ms
- Database query P95 < 100ms
- Concurrent users: 500+ stable
- Error rate < 1%
- Memory < 80%, CPU < 70%

✅ Documentation complete:
- Optimization changes recorded
- Performance report generated
- Recommendations for further improvements

✅ Ready for production deployment

---

## Contingency

If targets not met after optimization:

1. **Database bottleneck:** Upgrade to larger RDS instance
2. **Application bottleneck:** Add more app replicas (up to 10)
3. **Network bottleneck:** Enable CDN, reduce payload size
4. **Fundamental issue:** Delay production, investigate deeper

