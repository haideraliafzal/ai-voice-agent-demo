/**
 * smoke.test.js
 * -------------
 * Minimal dependency-free tests for the tools and the webhook routing.
 * Run with: npm test
 *
 * Uses Node's built-in assert and http — no test framework needed.
 */

'use strict';

const assert = require('assert');
const http = require('http');
const app = require('../server');
const { checkAvailability, bookAppointment, lookupOrder } = require('../tools');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

// --- Tool unit tests --------------------------------------------------------
console.log('Tool tests:');

check('checkAvailability returns slots for a known date', () => {
  const res = checkAvailability({ date: '2026-07-01' });
  assert.strictEqual(res.available, true);
  assert.ok(res.slots.includes('09:00'));
});

check('checkAvailability requires a date', () => {
  assert.ok(checkAvailability({}).error);
});

check('bookAppointment books an open slot and removes it', () => {
  const res = bookAppointment({ date: '2026-07-02', time: '11:00', name: 'Jordan' });
  assert.strictEqual(res.booked, true);
  assert.ok(res.confirmationId.startsWith('APT-'));
  // Slot should no longer be available.
  assert.ok(!checkAvailability({ date: '2026-07-02' }).slots.includes('11:00'));
});

check('bookAppointment rejects an unavailable slot', () => {
  const res = bookAppointment({ date: '2026-07-02', time: '23:59', name: 'Jordan' });
  assert.strictEqual(res.booked, false);
});

check('lookupOrder finds a known order', () => {
  const res = lookupOrder({ orderId: 'ord-1001' });
  assert.strictEqual(res.found, true);
  assert.strictEqual(res.status, 'shipped');
});

check('lookupOrder reports unknown orders', () => {
  assert.strictEqual(lookupOrder({ orderId: 'ORD-9999' }).found, false);
});

// --- Webhook integration tests ---------------------------------------------
console.log('Webhook tests:');

function postWebhook(server, payload) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(payload);
    const { port } = server.address();
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        path: '/webhook',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': data.length },
      },
      (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => resolve(JSON.parse(body)));
      }
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

(async () => {
  const server = app.listen(0); // ephemeral port
  try {
    // Simple/Retell-style payload.
    const simple = await postWebhook(server, {
      name: 'lookupOrder',
      args: { orderId: 'ORD-1003' },
    });
    check('webhook handles simple { name, args } payload', () => {
      assert.strictEqual(simple.status, 'delivered');
    });

    // VAPI-style payload with toolCalls.
    const vapi = await postWebhook(server, {
      message: {
        type: 'tool-calls',
        toolCalls: [
          { id: 'call_1', function: { name: 'checkAvailability', arguments: { date: '2026-07-03' } } },
        ],
      },
    });
    check('webhook handles VAPI toolCalls payload', () => {
      assert.ok(Array.isArray(vapi.results));
      assert.strictEqual(vapi.results[0].toolCallId, 'call_1');
      assert.strictEqual(vapi.results[0].result.available, true);
    });

    console.log(`\nAll ${passed} checks passed.`);
  } finally {
    server.close();
  }
})().catch((err) => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
