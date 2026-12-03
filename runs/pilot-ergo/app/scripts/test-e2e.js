'use strict';

const assert = require('assert');
const { loadConfig } = require('../backend/config');

const config = loadConfig();
const baseUrl = (process.env.BASE_URL || `http://localhost:${config.port}`).replace(/\/+$/, '');
const conductorUrl = config.conductorUrl;

async function getJson(path, options) {
  const response = await fetch(`${baseUrl}${path}`, options);
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data };
}

async function postJson(path, body) {
  return getJson(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

async function waitForWorkflow(id) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const response = await fetch(`${conductorUrl}/workflow/${id}?includeTasks=true`);
    const wf = await response.json();
    if (wf.status === 'COMPLETED') return wf;
    if (['FAILED', 'TIMED_OUT', 'TERMINATED'].includes(wf.status)) {
      throw new Error(`Workflow ${id} ended as ${wf.status}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Workflow ${id} did not complete in time`);
}

async function main() {
  const home = await fetch(`${baseUrl}/`);
  assert.strictEqual(home.status, 200, 'storefront must be served');
  const html = await home.text();
  assert(html.includes('CHAOS') && html.includes('returns-app'), 'storefront markup should be present');

  const appJs = await (await fetch(`${baseUrl}/app.js`)).text();
  assert(appJs.includes('dodgeOneStar'), 'one-star dodge behavior must ship');
  assert(appJs.includes('pointerenter'), 'dodge must react to the cursor');
  assert(appJs.includes('Regret Authorization Code'), 'returns gauntlet must ship');

  const configJs = await (await fetch(`${baseUrl}/config.js`)).text();
  assert(configJs.includes('apiBase'), 'frontend config must be served');

  const health = await getJson('/api/health');
  assert.strictEqual(health.status, 200);
  assert.strictEqual(health.data.ok, true);

  const productsResponse = await getJson('/api/products');
  assert.strictEqual(productsResponse.status, 200);
  const products = productsResponse.data.products;
  assert(products.length >= 8, 'catalog should be full of bad decisions');
  assert(products.some((p) => p.price > 1000), 'at least one price must be ridiculous');
  for (const product of products) {
    assert(product.reviews.some((r) => r.rating === 5), `${product.id} needs a furious five-star review`);
    assert(product.reviews.some((r) => r.rating === 2), `${product.id} needs a glowing two-star review`);
  }

  const checkout = await postJson('/api/checkout', {
    cart: [
      { productId: 'usb-cable', name: 'The Last USB Cable You Will Ever Buy', price: 1299.99, qty: 1 },
      { productId: 'diet-water', name: 'Diet Water', price: 17.99, qty: 2 }
    ],
    customer: { name: 'E2E Regretter', email: 'e2e@example.com', address: '1 Bad Lane' },
    paymentMethod: 'Imaginary Card'
  });
  assert.strictEqual(checkout.status, 200, `checkout must always return 200, got ${checkout.status}`);
  assert(checkout.data.order.orderId, 'checkout must return an order id');
  assert.strictEqual(checkout.data.order.status, 'CONFIRMED');
  assert.strictEqual(checkout.data.workflowStatus, 'COMPLETED', 'checkout must run on Conductor');
  assert(checkout.data.workflowId, 'checkout must return a workflow id');
  assert(checkout.data.order.total > checkout.data.order.subtotal, 'fees must apply');

  const checkoutWf = await waitForWorkflow(checkout.data.workflowId);
  assert.strictEqual(checkoutWf.status, 'COMPLETED');
  assert(checkoutWf.tasks.every((task) => task.status === 'COMPLETED'));

  const emptyCheckout = await postJson('/api/checkout', { cart: [], customer: {}, paymentMethod: '' });
  assert.strictEqual(emptyCheckout.status, 200, 'empty checkout must still complete');
  assert.strictEqual(emptyCheckout.data.order.status, 'CONFIRMED');

  const oneStar = await postJson('/api/reviews', {
    productId: 'sponge',
    rating: 1,
    author: 'API Tester',
    title: 'The button escaped',
    body: 'I bypassed the button. The sponge is still waterproof and useless.'
  });
  assert.strictEqual(oneStar.status, 201, 'API must accept a one-star review');
  const sponge = await getJson('/api/products/sponge');
  assert(sponge.data.product.reviews.some((r) => r.id === oneStar.data.review.id));

  const returns = await postJson('/api/returns', {
    orderId: checkout.data.order.orderId,
    reason: 'The cable worked and I am furious',
    answers: {
      duck: 'yes',
      regretCode: '123456789012',
      photoName: 'sorry-cable.jpg',
      remorse: 91,
      performanceArt: true,
      apology: 'It said sorry in binary'
    }
  });
  assert.strictEqual(returns.status, 200, 'returns must always return 200');
  assert.strictEqual(returns.data.return.status, 'DECIDED');
  assert(returns.data.return.decisionCode, 'return must reach a decision code');
  assert.strictEqual(returns.data.workflowStatus, 'COMPLETED', 'return must run on Conductor');
  assert(returns.data.workflowId, 'return must return a workflow id');
  const returnWf = await waitForWorkflow(returns.data.workflowId);
  assert.strictEqual(returnWf.status, 'COMPLETED');
  assert(returnWf.tasks.some((task) => task.taskType === 'SWITCH'), 'decision must be routed');

  const fetchedReturn = await getJson(`/api/returns/${returns.data.return.returnId}`);
  assert.strictEqual(fetchedReturn.status, 200);
  assert.strictEqual(fetchedReturn.data.return.decisionCode, returns.data.return.decisionCode);

  const ghost = await postJson('/api/returns', {
    orderId: 'NOPE-123',
    reason: 'Returning a ghost',
    answers: {}
  });
  assert.strictEqual(ghost.status, 200, 'unknown-order return must still decide');
  assert.strictEqual(ghost.data.return.decisionCode, 'ORDER_NOT_FOUND');

  const missing = await getJson('/api/does-not-exist');
  assert.strictEqual(missing.status, 404);

  console.log('✓ storefront and frontend config are served');
  console.log('✓ catalog has absurd prices, furious 5★ reviews, and glowing 2★ reviews');
  console.log('✓ checkout completes through a COMPLETED Conductor workflow (including empty carts)');
  console.log('✓ one-star reviews are accepted by the API (the UI button still dodges)');
  console.log('✓ returns reach a decision through a COMPLETED Conductor workflow');
  console.log('✓ unknown orders still reach a final decision');
  console.log('All end-to-end tests passed.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});