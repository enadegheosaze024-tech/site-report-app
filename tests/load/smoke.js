// Temporary Grafana k6 smoke test for Supabase REST/read endpoints.
// Do NOT stage or commit this file — it is ignored via .gitignore (tests/load/).
//
// Reads SUPABASE_URL and SUPABASE_ANON_KEY from environment variables,
// falling back to .env values at runtime. Keys are never hardcoded.
//
// Run (from project root):
//   k6 run tests/load/smoke.js
//
// With explicit env overrides:
//   k6 run tests/load/smoke.js --env SUPABASE_URL=https://... --env SUPABASE_ANON_KEY=...
//
// Opt-in write check (strictly behind env flag, tagged [LOADTEST]):
//   k6 run tests/load/smoke.js --env ENABLE_LOADTEST_WRITES=true

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

// --- Tables safe for read-only traffic (public/read endpoints) ---
const READ_TABLES = [
  'daily_reports',
  'material_deliveries',
  'equipment_entries',
  'stockpile_entries',
  'work_entries',
  'ledger_entries',
];

// --- Custom metrics ---
const errorRate = new Rate('errors');
const responseTime = new Trend('response_duration');

// --- Load environment (never hardcode keys) ---
function loadEnv() {
  // 1) Environment variables (highest priority)
  const url = __ENV.SUPABASE_URL || __ENV.VITE_SUPABASE_URL;
  const key = __ENV.SUPABASE_ANON_KEY || __ENV.VITE_SUPABASE_ANON_KEY;
  if (url && key) {
    return { supabaseUrl: url, anonKey: key };
  }

  // 2) Fallback to .env file at project root
  try {
    const envContent = open('.env', 'r');
    const env = {};
    for (const line of envContent.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIndex = trimmed.indexOf('=');
      if (eqIndex === -1) continue;
      const k = trimmed.slice(0, eqIndex).trim();
      const v = trimmed.slice(eqIndex + 1).trim();
      env[k] = v;
    }
    return {
      supabaseUrl: env.SUPABASE_URL || env.VITE_SUPABASE_URL,
      anonKey: env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY,
    };
  } catch (_) {
    // .env not present or unreadable
  }

  return { supabaseUrl: '', anonKey: '' };
}

const { supabaseUrl, anonKey } = loadEnv();

// --- k6 test options ---
export const options = {
  stages: [
    { duration: '30s', target: 10 },   // ramp 1 -> 10 VUs over 30s
    { duration: '30s', target: 10 },   // hold 10 VUs for 30s
    { duration: '30s', target: 0 },    // ramp down to 0
  ],
  thresholds: {
    errors: ['rate<0.01'],                  // HTTP error rate < 1%
    response_duration: ['p(95)<1500'],      // p95 duration < 1500ms
    http_req_failed: ['rate<0.01'],         // k6 built-in failed request rate
    http_req_duration: ['p(95)<1500'],      // k6 built-in p95 duration
  },
};

// --- Helpers ---
function getHeaders() {
  return {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    'Content-Type': 'application/json',
  };
}

function readTable(tableName) {
  const url = `${supabaseUrl}/rest/v1/${tableName}?select=*&limit=1`;
  const res = http.get(url, { headers: getHeaders() });
  const ok = check(res, {
    [`${tableName} status is 200`]: (r) => r.status === 200,
  });
  errorRate.add(!ok);
  responseTime.add(res.timings.duration);
  return res;
}

function writeLedgerEntry() {
  // Opt-in write — strictly behind ENABLE_LOADTEST_WRITES=true, tagged [LOADTEST].
  const url = `${supabaseUrl}/rest/v1/ledger_entries`;
  const payload = JSON.stringify({
    user_id: '00000000-0000-0000-0000-000000000000',
    entry_date: new Date().toISOString().split('T')[0],
    type: 'expense',
    category: 'loadtest',
    amount: 0,
    note: '[LOADTEST] k6 smoke test write',
  });
  const res = http.post(url, payload, {
    headers: getHeaders(),
    tags: { endpoint: 'ledger_entries_write', loadtest: 'true' },
  });
  const ok = check(res, {
    'ledger_entries write status is 201': (r) => r.status === 201,
  }, { tag: '[LOADTEST]' });
  errorRate.add(!ok);
  responseTime.add(res.timings.duration);
  return res;
}

// --- Main test function ---
export default function () {
  if (!supabaseUrl || !anonKey) {
    errorRate.add(1);
    return;
  }

  // Read-only traffic against Supabase public/read endpoints
  for (const table of READ_TABLES) {
    readTable(table);
  }

  // Optional write check — strictly opt-in, tagged [LOADTEST]
  if (__ENV.ENABLE_LOADTEST_WRITES === 'true') {
    writeLedgerEntry();
  }

  sleep(1);
}
