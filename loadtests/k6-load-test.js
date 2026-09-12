import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend } from 'k6/metrics';

// Custom Metrics
export const errorRate = new Rate('errors');
export const feedDuration = new Trend('feed_duration');
export const searchDuration = new Trend('search_duration');

// Test Configuration & Scenarios
export const options = {
  scenarios: {
    // 1. Smoke Test (verification before heavy load)
    smoke: {
      executor: 'constant-vus',
      vus: 5,
      duration: '30s',
      startTime: '0s',
      gracefulStop: '5s',
    },
    // 2. Load Test (normal traffic simulation)
    load: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 50 },   // Ramp up to 50 VUs
        { duration: '5m', target: 100 },  // Ramp up to 100 VUs
        { duration: '5m', target: 100 },  // Stay at 100 VUs
        { duration: '2m', target: 0 },    // Ramp down to 0
      ],
      startTime: '35s',
      gracefulStop: '10s',
    },
    // 3. Spike Test (traffic surge simulation)
    spike: {
      executor: 'ramping-vus',
      startVUs: 10,
      stages: [
        { duration: '30s', target: 10 },  // Baseline
        { duration: '10s', target: 300 }, // Instantaneous spike
        { duration: '2m', target: 300 },  // Hold spike
        { duration: '30s', target: 10 },  // Recovery
        { duration: '30s', target: 0 },
      ],
      startTime: '15m',
      gracefulStop: '10s',
    },
  },
  thresholds: {
    // SLA Assertions
    'http_req_duration': ['p(95)<200', 'p(99)<500'], // 95% < 200ms, 99% < 500ms
    'http_req_failed': ['rate<0.01'],                 // Error rate < 1%
    'errors': ['rate<0.01'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:5000';

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Accept': 'application/json',
};

export default function () {
  const rand = Math.random();

  // 1. 50% News & Article Reading
  if (rand < 0.50) {
    group('News & Articles', function () {
      const res = http.get(`${BASE_URL}/api/v1/news`, { headers: JSON_HEADERS });
      const ok = check(res, {
        'news feed status 200': (r) => r.status === 200,
      });
      errorRate.add(!ok);

      // Read a specific article if available
      const detailRes = http.get(`${BASE_URL}/api/v1/news/top`, { headers: JSON_HEADERS });
      check(detailRes, {
        'top news status 200': (r) => r.status === 200,
      });
    });
  }
  // 2. 20% Podcasts & Audio Streaming
  else if (rand < 0.70) {
    group('Podcasts & Audio', function () {
      const podcastRes = http.get(`${BASE_URL}/api/v1/podcasts`, { headers: JSON_HEADERS });
      const ok = check(podcastRes, {
        'podcasts status 200': (r) => r.status === 200,
      });
      errorRate.add(!ok);

      const radioRes = http.get(`${BASE_URL}/api/v1/radio/stations`, { headers: JSON_HEADERS });
      check(radioRes, {
        'radio stations status 200': (r) => r.status === 200,
      });
    });
  }
  // 3. 15% Search Queries
  else if (rand < 0.85) {
    group('Unified Search', function () {
      const queries = ['technology', 'business', 'music', 'news', 'podcast'];
      const q = queries[Math.floor(Math.random() * queries.length)];
      
      const start = Date.now();
      const res = http.get(`${BASE_URL}/api/v1/search?q=${q}&pageSize=20`, { headers: JSON_HEADERS });
      searchDuration.add(Date.now() - start);

      const ok = check(res, {
        'search status 200': (r) => r.status === 200,
      });
      errorRate.add(!ok);
    });
  }
  // 4. 10% Home Feed Personalization
  else if (rand < 0.95) {
    group('Home Feed', function () {
      const start = Date.now();
      const res = http.get(`${BASE_URL}/api/v1/home`, { headers: JSON_HEADERS });
      feedDuration.add(Date.now() - start);

      const ok = check(res, {
        'home feed status 200': (r) => r.status === 200,
      });
      errorRate.add(!ok);
    });
  }
  // 5. 5% Authenticated Actions / Health Probes
  else {
    group('Health & Auth Probes', function () {
      const liveRes = http.get(`${BASE_URL}/health/live`);
      const readyRes = http.get(`${BASE_URL}/health/ready`);

      const ok = check(liveRes, { 'live probe 200': (r) => r.status === 200 }) &&
                 check(readyRes, { 'ready probe 200': (r) => r.status === 200 });
      errorRate.add(!ok);
    });
  }

  // Realistic user pacing between interactions (1s to 3s)
  sleep(1 + Math.random() * 2);
}
