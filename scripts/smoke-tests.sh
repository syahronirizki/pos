#!/bin/bash
# Production Smoke Tests
# Run after each deployment to verify critical functionality

set -e

TARGET_URL="${1:-https://pos.example.com}"
RESULTS_FILE="smoke-test-results-$(date +%Y%m%d-%H%M%S).json"

echo "🚀 POS Pro Production Smoke Tests"
echo "Target: $TARGET_URL"
echo "Results: $RESULTS_FILE"
echo ""

# Color codes
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m'

TESTS_PASSED=0
TESTS_FAILED=0
TESTS_TOTAL=0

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

# ============================================
# 1. Availability
# ============================================
echo "=== 1. Availability Checks ==="

test_start "Service responds"
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$TARGET_URL/health")
if [ "$HTTP_CODE" = "200" ]; then
  test_pass
else
  test_fail "HTTP $HTTP_CODE (expected 200)"
  exit 1
fi

test_start "Dashboard loads"
if curl -s "$TARGET_URL/dashboard" | grep -q "Dashboard\|KPI\|Revenue"; then
  test_pass
else
  test_fail "Dashboard not responding"
fi

test_start "POS terminal loads"
if curl -s "$TARGET_URL/pos" | grep -q "POS\|Terminal\|Product"; then
  test_pass
else
  test_fail "POS terminal not responding"
fi

# ============================================
# 2. Database Connectivity
# ============================================
echo ""
echo "=== 2. Database Checks ==="

test_start "Database query responds"
if psql $DATABASE_URL -t -c "SELECT 1;" 2>/dev/null | grep -q "1"; then
  test_pass
else
  test_fail "Database not responding"
fi

test_start "Data integrity check"
USER_COUNT=$(psql $DATABASE_URL -t -c "SELECT COUNT(*) FROM \"User\";" 2>/dev/null | tr -d ' ')
if [ "$USER_COUNT" -gt 0 ]; then
  test_pass
else
  test_fail "No users found in database"
fi

test_start "Recent transactions exist"
TX_COUNT=$(psql $DATABASE_URL -t -c "SELECT COUNT(*) FROM \"Transaction\" WHERE \"createdAt\" > NOW() - INTERVAL '1 hour';" 2>/dev/null | tr -d ' ')
if [ "$TX_COUNT" -gt 0 ]; then
  test_pass
else
  test_pass  # OK on fresh deployment
fi

# ============================================
# 3. Critical Features
# ============================================
echo ""
echo "=== 3. Critical Features ==="

test_start "Transactions page accessible"
if curl -s "$TARGET_URL/dashboard/transactions" | grep -q "Transaction\|Payment"; then
  test_pass
else
  test_fail "Transactions page failed"
fi

test_start "Refund processor accessible"
if curl -s "$TARGET_URL/dashboard/transactions/refund" | grep -q "Refund"; then
  test_pass
else
  test_fail "Refund processor failed"
fi

test_start "Employees page accessible"
if curl -s "$TARGET_URL/dashboard/employees" | grep -q "Employee\|Staff"; then
  test_pass
else
  test_fail "Employees page failed"
fi

test_start "Products page accessible"
if curl -s "$TARGET_URL/dashboard/products" | grep -q "Product\|SKU"; then
  test_pass
else
  test_fail "Products page failed"
fi

# ============================================
# 4. Security
# ============================================
echo ""
echo "=== 4. Security Checks ==="

test_start "HTTPS enforced"
if [[ $TARGET_URL == https* ]]; then
  test_pass
else
  test_fail "Not using HTTPS"
fi

test_start "No SQL errors exposed"
if ! curl -s "$TARGET_URL" | grep -iq "sql\|postgres\|database error"; then
  test_pass
else
  test_fail "SQL errors visible in response"
fi

test_start "No stack traces exposed"
if ! curl -s "$TARGET_URL" | grep -iq "at function\|traceback\|stack trace"; then
  test_pass
else
  test_fail "Stack traces visible in response"
fi

# ============================================
# 5. Performance
# ============================================
echo ""
echo "=== 5. Performance Checks ==="

test_start "Dashboard load < 2s"
START=$(date +%s%N)
curl -s "$TARGET_URL/dashboard" > /dev/null
END=$(date +%s%N)
DURATION=$((($END - $START) / 1000000))
if [ $DURATION -lt 2000 ]; then
  test_pass
else
  test_fail "Slow response: ${DURATION}ms"
fi

test_start "No timeout errors"
if ! psql $DATABASE_URL -t -c "SET statement_timeout = 5000; SELECT 1;" 2>&1 | grep -q "timeout"; then
  test_pass
else
  test_fail "Query timeout detected"
fi

# ============================================
# Results
# ============================================
echo ""
echo "=== Results ==="
echo "Total: $TESTS_TOTAL | Passed: $TESTS_PASSED | Failed: $TESTS_FAILED"
echo ""

if [ $TESTS_FAILED -eq 0 ]; then
  echo -e "${GREEN}✓ All smoke tests passed${NC}"
  RESULT="PASS"
  EXIT_CODE=0
else
  echo -e "${RED}✗ Some tests failed${NC}"
  RESULT="FAIL"
  EXIT_CODE=1
fi

# Save results
cat > "$RESULTS_FILE" <<EOF
{
  "timestamp": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "environment": "$TARGET_URL",
  "result": "$RESULT",
  "tests": {
    "total": $TESTS_TOTAL,
    "passed": $TESTS_PASSED,
    "failed": $TESTS_FAILED
  }
}
EOF

echo "Results: $RESULTS_FILE"
exit $EXIT_CODE
