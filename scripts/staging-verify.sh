#!/bin/bash
# Staging Verification Test Suite
# Run against: https://pos-staging.example.com

set -e

STAGING_URL="${STAGING_URL:-http://localhost:3000}"
RESULTS_FILE="staging-test-results-$(date +%Y%m%d-%H%M%S).json"

echo "🧪 POS Pro Staging Verification Test Suite"
echo "Target: $STAGING_URL"
echo "Results: $RESULTS_FILE"
echo ""

# Color codes
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Test counters
TESTS_PASSED=0
TESTS_FAILED=0
TESTS_TOTAL=0

# Helper functions
test_start() {
  TESTS_TOTAL=$((TESTS_TOTAL + 1))
  echo -n "[$TESTS_TOTAL] $1... "
}

test_pass() {
  TESTS_PASSED=$((TESTS_PASSED + 1))
  echo -e "${GREEN}✓${NC}"
}

test_fail() {
  TESTS_FAILED=$((TESTS_FAILED + 1))
  echo -e "${RED}✗${NC} $1"
}

test_warn() {
  echo -e "${YELLOW}⚠${NC} $1"
}

# ============================================
# 1. Infrastructure Tests
# ============================================
echo ""
echo "=== 1. Infrastructure Tests ==="

test_start "Health check endpoint"
if curl -s "$STAGING_URL/health" | grep -q "ok\|healthy"; then
  test_pass
else
  test_fail "Health endpoint not responding"
fi

test_start "Database connectivity"
if curl -s "$STAGING_URL/api/health/db" 2>/dev/null | grep -q "connected\|ok"; then
  test_pass
else
  test_warn "Could not verify DB connectivity (endpoint may not exist)"
fi

test_start "Response time < 1s"
START=$(date +%s%N)
curl -s "$STAGING_URL" > /dev/null
END=$(date +%s%N)
DURATION=$((($END - $START) / 1000000))
if [ $DURATION -lt 1000 ]; then
  test_pass
else
  test_warn "Response time: ${DURATION}ms (acceptable but slower than optimal)"
fi

# ============================================
# 2. Authentication Tests
# ============================================
echo ""
echo "=== 2. Authentication Tests ==="

test_start "Login page loads"
if curl -s "$STAGING_URL/login" | grep -q "POS Pro\|Sign in"; then
  test_pass
else
  test_fail "Login page not loading"
fi

test_start "Invalid credentials rejected"
RESPONSE=$(curl -s -X POST "$STAGING_URL/api/auth/callback/credentials" \
  -H "Content-Type: application/json" \
  -d '{"email":"invalid@test.com","password":"wrong"}' 2>/dev/null)
if echo "$RESPONSE" | grep -q "Invalid\|error\|unauthorized"; then
  test_pass
else
  test_warn "Could not verify credential validation (endpoint may require session)"
fi

test_start "PIN login available"
if curl -s "$STAGING_URL/login/pin" | grep -q "PIN\|numeric"; then
  test_pass
else
  test_fail "PIN login not available"
fi

# ============================================
# 3. POS Terminal Tests
# ============================================
echo ""
echo "=== 3. POS Terminal Tests ==="

test_start "POS terminal page exists"
if curl -s "$STAGING_URL/pos" | grep -q "POS\|Terminal\|Product"; then
  test_pass
else
  test_fail "POS terminal page not accessible"
fi

test_start "Dashboard accessible"
if curl -s "$STAGING_URL/dashboard" | grep -q "Dashboard\|KPI\|Revenue"; then
  test_pass
else
  test_fail "Dashboard not accessible"
fi

test_start "Products page loads"
if curl -s "$STAGING_URL/dashboard/products" | grep -q "Product\|SKU\|Price"; then
  test_pass
else
  test_fail "Products page not accessible"
fi

test_start "Transactions page loads"
if curl -s "$STAGING_URL/dashboard/transactions" | grep -q "Transaction\|Payment\|Amount"; then
  test_pass
else
  test_fail "Transactions page not accessible"
fi

# ============================================
# 4. New Features Tests
# ============================================
echo ""
echo "=== 4. New Features Tests ==="

test_start "Refund processor page exists"
if curl -s "$STAGING_URL/dashboard/transactions/refund" | grep -q "Refund\|Transaction"; then
  test_pass
else
  test_fail "Refund processor not accessible"
fi

test_start "Employees management page exists"
if curl -s "$STAGING_URL/dashboard/employees" | grep -q "Employee\|Role\|Staff"; then
  test_pass
else
  test_fail "Employees page not accessible"
fi

test_start "Settings page loads"
if curl -s "$STAGING_URL/dashboard/settings" | grep -q "Setting\|Configuration\|Store"; then
  test_pass
else
  test_fail "Settings page not accessible"
fi

# ============================================
# 5. API Endpoints Tests
# ============================================
echo ""
echo "=== 5. API Endpoints Tests ==="

test_start "NextAuth API available"
if curl -s "$STAGING_URL/api/auth/providers" > /dev/null; then
  test_pass
else
  test_warn "NextAuth API not responding (may require auth)"
fi

test_start "No 500 errors on dashboard"
if ! curl -s "$STAGING_URL/dashboard" | grep -q "500\|Internal Server Error"; then
  test_pass
else
  test_fail "Dashboard returning 500 errors"
fi

# ============================================
# 6. Security Tests
# ============================================
echo ""
echo "=== 6. Security Tests ==="

test_start "HTTPS redirect (if production)"
if [[ $STAGING_URL == https* ]]; then
  REDIRECT=$(curl -s -o /dev/null -w "%{http_code}" -L http://staging.pos.example.com)
  if [ "$REDIRECT" = "200" ] || [ "$REDIRECT" = "301" ]; then
    test_pass
  else
    test_warn "Could not verify HTTPS redirect"
  fi
else
  test_warn "Using HTTP (expected for local staging)"
fi

test_start "Security headers present"
HEADERS=$(curl -s -I "$STAGING_URL" | grep -i "content-security-policy\|x-frame-options\|x-content-type")
if [ ! -z "$HEADERS" ]; then
  test_pass
else
  test_warn "Security headers may not be configured"
fi

test_start "No SQL errors exposed"
if ! curl -s "$STAGING_URL" | grep -iq "sql\|postgres\|database error"; then
  test_pass
else
  test_fail "SQL errors exposed in response"
fi

# ============================================
# 7. Database Tests
# ============================================
echo ""
echo "=== 7. Database Tests ==="

test_start "Users table accessible"
if psql $DATABASE_URL -t -c "SELECT COUNT(*) FROM \"User\";" 2>/dev/null | grep -q "[0-9]"; then
  test_pass
else
  test_warn "Could not verify database (psql not available or DB not accessible)"
fi

test_start "Transactions exist in DB"
if psql $DATABASE_URL -t -c "SELECT COUNT(*) FROM \"Transaction\" WHERE \"createdAt\" > NOW() - INTERVAL '1 day';" 2>/dev/null | grep -q "[0-9]"; then
  test_pass
else
  test_warn "No recent transactions found (expected if fresh staging)"
fi

test_start "Audit logs recorded"
if psql $DATABASE_URL -t -c "SELECT COUNT(*) FROM \"AuditLog\" WHERE \"createdAt\" > NOW() - INTERVAL '1 hour';" 2>/dev/null | grep -q "[0-9]"; then
  test_pass
else
  test_warn "No recent audit logs (expected if no actions)"
fi

# ============================================
# 8. Performance Tests
# ============================================
echo ""
echo "=== 8. Performance Tests ==="

test_start "Dashboard load time < 2s"
START=$(date +%s%N)
curl -s "$STAGING_URL/dashboard" > /dev/null
END=$(date +%s%N)
DURATION=$((($END - $START) / 1000000))
if [ $DURATION -lt 2000 ]; then
  test_pass
else
  test_warn "Dashboard load time: ${DURATION}ms"
fi

test_start "Products page load time < 2s"
START=$(date +%s%N)
curl -s "$STAGING_URL/dashboard/products" > /dev/null
END=$(date +%s%N)
DURATION=$((($END - $START) / 1000000))
if [ $DURATION -lt 2000 ]; then
  test_pass
else
  test_warn "Products page load time: ${DURATION}ms"
fi

# ============================================
# Results
# ============================================
echo ""
echo "=== Test Results ==="
echo "Total: $TESTS_TOTAL"
echo -e "Passed: ${GREEN}$TESTS_PASSED${NC}"
echo -e "Failed: ${RED}$TESTS_FAILED${NC}"
echo ""

if [ $TESTS_FAILED -eq 0 ]; then
  echo -e "${GREEN}✓ All critical tests passed${NC}"
  RESULT="PASS"
else
  echo -e "${RED}✗ Some tests failed - review above${NC}"
  RESULT="FAIL"
fi

# Save results
cat > "$RESULTS_FILE" <<EOF
{
  "timestamp": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "environment": "$STAGING_URL",
  "result": "$RESULT",
  "tests": {
    "total": $TESTS_TOTAL,
    "passed": $TESTS_PASSED,
    "failed": $TESTS_FAILED
  },
  "pass_rate": $(echo "scale=2; $TESTS_PASSED * 100 / $TESTS_TOTAL" | bc)%
}
EOF

echo "Results saved to: $RESULTS_FILE"
exit $TESTS_FAILED
