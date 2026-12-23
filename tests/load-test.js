import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Rate } from 'k6/metrics';

export const errorRate = new Rate('errors');

export const options = {
  stages: [
    { duration: '1m', target: 10 },    // Ramp to 10 users
    { duration: '3m', target: 50 },    // Ramp to 50 users
    { duration: '5m', target: 100 },   // Ramp to 100 users
    { duration: '5m', target: 100 },   // Stay at 100 users
    { duration: '3m', target: 50 },    // Ramp down to 50
    { duration: '2m', target: 0 },     // Ramp down to 0
  ],
  thresholds: {
    'http_req_duration': ['p(95)<2000'],  // 95% of requests < 2s
    'http_req_failed': ['rate<0.1'],      // Error rate < 10%
    'errors': ['rate<0.1'],
  },
};

export default function () {
  const baseURL = __ENV.BASE_URL || 'https://staging.pos.example.com';
  const headers = {
    'User-Agent': 'k6/load-test',
    'Accept': 'text/html,application/xhtml+xml',
  };

  // ============================================
  // Health Check
  // ============================================
  group('Health Check', () => {
    let response = http.get(`${baseURL}/health`, { headers });
    check(response, {
      'health check status 200': (r) => r.status === 200,
      'health check responds': (r) => r.body.length > 0,
    }) || errorRate.add(1);
  });

  sleep(0.5);

  // ============================================
  // Dashboard Load
  // ============================================
  group('Dashboard', () => {
    let response = http.get(`${baseURL}/dashboard`, { headers });
    check(response, {
      'dashboard status 200': (r) => r.status === 200,
      'dashboard contains KPI': (r) => r.body.includes('KPI') || r.body.includes('Revenue'),
      'dashboard load time < 2s': (r) => r.timings.duration < 2000,
    }) || errorRate.add(1);
  });

  sleep(1);

  // ============================================
  // POS Terminal Load
  // ============================================
  group('POS Terminal', () => {
    let response = http.get(`${baseURL}/pos`, { headers });
    check(response, {
      'pos status 200': (r) => r.status === 200,
      'pos contains products': (r) => r.body.includes('Product') || r.body.includes('Cart'),
      'pos load time < 2s': (r) => r.timings.duration < 2000,
    }) || errorRate.add(1);
  });

  sleep(1);

  // ============================================
  // Transactions Page
  // ============================================
  group('Transactions', () => {
    let response = http.get(`${baseURL}/dashboard/transactions`, { headers });
    check(response, {
      'transactions status 200': (r) => r.status === 200,
      'transactions contains table': (r) => r.body.includes('Transaction') || r.body.includes('Payment'),
      'transactions load time < 2s': (r) => r.timings.duration < 2000,
    }) || errorRate.add(1);
  });

  sleep(1);

  // ============================================
  // Refund Processor
  // ============================================
  group('Refund Processor', () => {
    let response = http.get(`${baseURL}/dashboard/transactions/refund`, { headers });
    check(response, {
      'refund status 200': (r) => r.status === 200,
      'refund page loads': (r) => r.body.includes('Refund') || r.body.length > 1000,
    }) || errorRate.add(1);
  });

  sleep(1);

  // ============================================
  // Employees Page
  // ============================================
  group('Employees', () => {
    let response = http.get(`${baseURL}/dashboard/employees`, { headers });
    check(response, {
      'employees status 200': (r) => r.status === 200,
      'employees page loads': (r) => r.body.includes('Employee') || r.body.includes('Staff'),
    }) || errorRate.add(1);
  });

  sleep(1);

  // ============================================
  // Products Page
  // ============================================
  group('Products', () => {
    let response = http.get(`${baseURL}/dashboard/products`, { headers });
    check(response, {
      'products status 200': (r) => r.status === 200,
      'products contains data': (r) => r.body.includes('Product') || r.body.includes('SKU'),
    }) || errorRate.add(1);
  });

  sleep(1);

  // ============================================
  // Settings Page
  // ============================================
  group('Settings', () => {
    let response = http.get(`${baseURL}/dashboard/settings`, { headers });
    check(response, {
      'settings status 200': (r) => r.status === 200,
      'settings page loads': (r) => r.body.length > 1000,
    }) || errorRate.add(1);
  });

  sleep(2);
}
