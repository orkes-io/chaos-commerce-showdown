'use strict';

const path = require('path');
const { spawn } = require('child_process');
const config = require('../backend/lib/config');
const conductor = require('../backend/lib/conductor');
const { registerWorkflows, findSimpleTasks } = require('./register-workflows');

const root = path.resolve(__dirname, '..');
const TEST_PORT = Number(process.env.TEST_PORT || 3100);
const BASE = process.env.STORE_URL || `http://127.0.0.1:${TEST_PORT}`;
const REASON = 'It works, which is suspicious';

let child = null;
let failures = 0;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertEqual(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

async function request(method, urlPath, body) {
  const options = { method, headers: { Accept: 'application/json' } };
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const response = await fetch(BASE + urlPath, options);
  const text = await response.text();
  let parsed = text;
  try { parsed = text ? JSON.parse(text) : {}; } catch (_) { /* keep text */ }
  return { status: response.status, body: parsed, text };
}

async function isHealthy(base) {
  try {
    const response = await fetch(base + '/api/health');
    return response.ok;
  } catch (_) {
    return false;
  }
}

async function waitForHealthy(base, attempts = 80) {
  for (let i = 0; i < attempts; i += 1) {
    if (await isHealthy(base)) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Store did not become healthy at ${base}`);
}

async function waitForExecution(workflowId, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  let execution;
  while (Date.now() < deadline) {
    execution = await conductor.request(`/workflow/${encodeURIComponent(workflowId)}`);
    if (['COMPLETED', 'FAILED', 'TERMINATED', 'TIMED_OUT'].includes(execution.status)) return execution;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Execution ${workflowId} did not finish (last status: ${execution && execution.status})`);
}

// Must mirror the deterministic hash in workflows/chaos_returns.json.
function expectedDecision(orderId, reason) {
  const seed = String(orderId) + '|' + String(reason);
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) {
    h = ((h << 5) - h) + seed.charCodeAt(i);
    h |= 0;
  }
  const n = Math.abs(h) % 100;
  if (n < 45) return 'APPROVED';
  if (n < 75) return 'PARTIAL';
  return 'DENIED';
}

async function test(name, fn) {
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    failures += 1;
    console.error(`FAIL ${name}\n     ${error.message}`);
  }
}

async function main() {
  console.log(`Testing Chaos Commerce at ${BASE}`);
  console.log(`Conductor: ${config.conductorUrl}`);

  await registerWorkflows((message) => console.log(`[register] ${message}`));
  // Registration must be idempotent because `npm start` runs every time.
  await registerWorkflows((message) => console.log(`[register] ${message}`));

  if (!process.env.STORE_URL && !(await isHealthy(BASE))) {
    child = spawn(process.execPath, [path.join(root, 'backend', 'local-server.js')], {
      env: { ...process.env, PORT: String(TEST_PORT), HOST: '127.0.0.1' },
      stdio: ['ignore', 'inherit', 'inherit']
    });
  }
  await waitForHealthy(BASE);

  await test('storefront HTML is served with the dodging one-star button', async () => {
    const response = await fetch(BASE + '/');
    const html = await response.text();
    assertEqual(response.status, 200, 'status');
    assert(html.includes('CHAOS'), 'logo missing');
    assert(html.includes('id="one-star"'), 'one-star button missing');
    assert(html.includes('id="returns-form"'), 'returns form missing');
  });

  await test('frontend app contains cursor-dodging behavior', async () => {
    const response = await fetch(BASE + '/app.js');
    const js = await response.text();
    assert(js.includes('dodgeOneStar'), 'dodge function missing');
    assert(js.includes('pointerenter'), 'pointerenter handler missing');
    assert(js.includes('rounded up to 5 stars'), 'one-star joke missing');
  });

  await test('static catalog data is available for GitHub Pages', async () => {
    const response = await fetch(BASE + '/data/products.json');
    assertEqual(response.status, 200, 'status');
    const products = await response.json();
    assert(products.length >= 8, 'expected at least 8 products');
    assert(products.every((product) => product.price > 0), 'all prices should be positive');
  });

  await test('API health reports Conductor connectivity', async () => {
    const { status, body } = await request('GET', '/api/health');
    assertEqual(status, 200, 'status');
    assertEqual(body.ok, true, 'ok');
    assertEqual(body.conductorHealthy, true, 'conductorHealthy');
    assertEqual(body.workflows.checkout, 'chaos_checkout', 'checkout workflow name');
    assertEqual(body.workflows.returns, 'chaos_returns', 'returns workflow name');
  });

  await test('product catalog is served', async () => {
    const { status, body } = await request('GET', '/api/products');
    assertEqual(status, 200, 'status');
    assert(body.products.length >= 8, 'expected at least 8 products');
    assert(body.products.some((product) => product.price >= 1000), 'prices should be ridiculous');
  });

  await test('reviews include furious five-star and praising two-star entries', async () => {
    const { status, body } = await request('GET', '/api/reviews');
    assertEqual(status, 200, 'status');
    assert(body.reviews.some((review) => review.stars === 5), 'missing five-star reviews');
    assert(body.reviews.some((review) => review.stars === 2), 'missing two-star reviews');
    const fiveStar = body.reviews.find((review) => review.stars === 5);
    assert(/FURIOUS|LIVID|ANGRY|HATE|FUMING/i.test(fiveStar.title + fiveStar.text), 'five-star review should be furious');
    const praise = /love|perfect|masterpiece|magical|changed|beautiful|excellent|respect|cured|best|elegant|superb|lovely/i;
    assert(body.reviews.some((review) => review.stars === 2 && praise.test(review.text)), 'two-star review should praise');
  });

  let checkoutOrderId = null;
  let checkoutWorkflowId = null;

  await test('checkout completes with fees, payment approval, and a Conductor execution', async () => {
    const { status, body } = await request('POST', '/api/checkout', {
      items: [
        { id: 'left-handed-hdmi', qty: 1 },
        { id: 'dehydrated-water', qty: 2 }
      ],
      customer: { name: 'Test Regretter', email: 'test@example.com' },
      paymentMethod: 'card'
    });
    assertEqual(status, 200, 'status');
    assertEqual(body.ok, true, 'ok');
    assertEqual(body.status, 'CONFIRMED', 'order status');
    assert(body.receipt, 'receipt missing');
    assertEqual(body.receipt.status, 'CONFIRMED', 'receipt status');
    assertEqual(body.receipt.paymentStatus, 'APPROVED', 'payment status');
    assert(/^YOLO-/.test(body.receipt.paymentAuth), 'payment auth joke missing');
    assert(body.receipt.fees.length >= 5, 'expected itemized absurd fees');
    assert(body.receipt.total > body.receipt.subtotal, 'total should exceed subtotal');
    assert(body.receipt.shipping.trackingNumber.startsWith('CP-'), 'pigeon tracking missing');
    checkoutOrderId = body.orderId;
    checkoutWorkflowId = body.workflowId;

    const execution = await waitForExecution(checkoutWorkflowId);
    assertEqual(execution.status, 'COMPLETED', 'Conductor checkout status');
    assertEqual(execution.workflowName, 'chaos_checkout', 'workflow name');
  });

  await test('checkout completes even with an empty cart', async () => {
    const { status, body } = await request('POST', '/api/checkout', {
      items: [],
      customer: { name: 'Empty Cart', email: 'empty@example.com' }
    });
    assertEqual(status, 200, 'status');
    assertEqual(body.status, 'CONFIRMED', 'order status');
    assert(body.receipt.total > 0, 'even nothing should cost something');
  });

  await test('checkout completes with unknown products', async () => {
    const { status, body } = await request('POST', '/api/checkout', {
      items: [{ id: 'not-a-real-product', qty: 2 }]
    });
    assertEqual(status, 200, 'status');
    assertEqual(body.status, 'CONFIRMED', 'order status');
    assert(body.receipt.lines[0].name.includes('Mystery Item'), 'unknown product should become mystery item');
  });

  await test('return reaches a decision with five pointless checks', async () => {
    const { status, body } = await request('POST', '/api/returns', {
      orderId: checkoutOrderId,
      email: 'test@example.com',
      reason: REASON,
      answers: { packaging: 'Yes', moonPhase: 'The moon is a phase', serialBackwards: '0000' }
    });
    assertEqual(status, 200, 'status');
    assertEqual(body.ok, true, 'ok');
    assert(body.result, 'result missing');
    assert(['APPROVED', 'PARTIAL', 'DENIED'].includes(body.result.decision), 'unexpected decision');
    assertEqual(body.result.status, 'DECIDED', 'result status');
    assertEqual(body.result.checks.length, 5, 'pointless checks count');
    assertEqual(body.result.decision, expectedDecision(checkoutOrderId, REASON), 'deterministic decision');

    const execution = await waitForExecution(body.workflowId);
    assertEqual(execution.status, 'COMPLETED', 'Conductor returns status');
    assertEqual(execution.workflowName, 'chaos_returns', 'workflow name');
  });

  await test('every decision branch is exercised and deterministic', async () => {
    const targets = {};
    for (let i = 0; i < 500 && Object.keys(targets).length < 3; i += 1) {
      const orderId = `BRANCH-${i}`;
      const decision = expectedDecision(orderId, REASON);
      if (!targets[decision]) targets[decision] = orderId;
    }
    assertEqual(Object.keys(targets).length, 3, 'should find orders for all three decisions');

    for (const [expected, orderId] of Object.entries(targets)) {
      const { status, body } = await request('POST', '/api/returns', {
        orderId,
        email: 'branch@example.com',
        reason: REASON
      });
      assertEqual(status, 200, `status for ${expected}`);
      assertEqual(body.result.decision, expected, `decision for ${orderId}`);
    }
  });

  await test('a return for a nonexistent order still reaches a decision', async () => {
    const { status, body } = await request('POST', '/api/returns', {
      orderId: 'DOES-NOT-EXIST-42',
      reason: 'I found this order number in a fortune cookie'
    });
    assertEqual(status, 200, 'status');
    assert(['APPROVED', 'PARTIAL', 'DENIED'].includes(body.result.decision), 'must reach a final decision');
    assertEqual(body.result.status, 'DECIDED', 'result status');
  });

  await test('workflow definitions contain no SIMPLE tasks (no workers needed)', async () => {
    const fs = require('fs');
    for (const file of fs.readdirSync(config.workflowDir)) {
      if (!file.endsWith('.json')) continue;
      const definition = JSON.parse(fs.readFileSync(path.join(config.workflowDir, file), 'utf8'));
      assertEqual(findSimpleTasks(definition.tasks).length, 0, `${definition.name} SIMPLE task count`);
    }
  });

  console.log('');
  if (failures > 0) {
    console.error(`${failures} test(s) failed.`);
    process.exitCode = 1;
  } else {
    console.log('All tests passed. Checkout always completes, and every return reaches a decision.');
  }
}

main()
  .catch((error) => {
    console.error('Test run failed:', error);
    process.exitCode = 1;
  })
  .finally(() => {
    if (child) child.kill('SIGTERM');
  });