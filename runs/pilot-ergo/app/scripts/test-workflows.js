'use strict';

const assert = require('assert');
const { loadConfig } = require('../backend/config');
const { ConductorClient } = require('../backend/conductor');
const { registerWorkflows } = require('./register-workflows');

async function main() {
  const config = loadConfig();
  const conductor = new ConductorClient(config.conductorUrl);
  await conductor.health();
  await registerWorkflows(conductor, { log: () => {} });

  const checkout = await conductor.execute('chaos_checkout', {
    orderId: `TEST-CC-${Date.now()}`,
    cart: [
      { productId: 'usb-cable', name: 'The Last USB Cable You Will Ever Buy', price: 1299.99, qty: 1 },
      { productId: 'napkin', name: 'Pre-Moistened Napkin (Single)', price: 24.99, qty: 2 }
    ],
    customer: { name: 'Test Regretter', email: 'test@example.com' },
    paymentMethod: 'Imaginary Card'
  }, { timeoutMs: 15000 });

  assert.strictEqual(checkout.status, 'COMPLETED', 'checkout workflow must complete');
  const order = checkout.output.order;
  assert(order, 'checkout output must include an order');
  assert.strictEqual(order.status, 'CONFIRMED');
  assert.strictEqual(order.payment.status, 'APPROVED');
  assert(order.total > order.subtotal, 'fees must make the total worse');
  assert(order.fees.lines.length >= 3, 'fee breakdown should be ridiculous');

  const checkoutWf = await conductor.getWorkflow(checkout.workflowId, true);
  assert.strictEqual(checkoutWf.status, 'COMPLETED');
  assert(checkoutWf.tasks.every((task) => task.status === 'COMPLETED'), 'all checkout tasks must complete');

  const emptyCheckout = await conductor.execute('chaos_checkout', {
    orderId: `TEST-EMPTY-${Date.now()}`,
    cart: [],
    customer: {},
    paymentMethod: ''
  }, { timeoutMs: 15000 });
  assert.strictEqual(emptyCheckout.status, 'COMPLETED', 'empty cart must still complete');
  assert.strictEqual(emptyCheckout.output.order.status, 'CONFIRMED');

  const returnId = `TEST-RET-${Date.now()}`;
  const returns = await conductor.execute('chaos_returns', {
    returnId,
    orderId: order.orderId,
    orderFound: true,
    orderTotal: order.total,
    reason: 'The cable charged my phone and I am furious',
    productId: 'usb-cable',
    email: 'test@example.com',
    answers: {
      duck: 'yes',
      regretCode: '123456789012',
      photoName: 'sorry-cable.jpg',
      remorse: 88,
      performanceArt: true,
      apology: 'It apologized in a cable-like fashion'
    }
  }, { timeoutMs: 15000 });

  assert.strictEqual(returns.status, 'COMPLETED', 'returns workflow must complete');
  const result = returns.output.return;
  assert(result, 'returns output must include a decision record');
  assert.strictEqual(result.status, 'DECIDED');
  assert(result.decisionCode, 'decision code is required');
  assert(result.decision && result.decision.title, 'decision title is required');
  assert(result.checks && result.checks.duck, 'pointless checks must be recorded');

  const returnWf = await conductor.getWorkflow(returns.workflowId, true);
  assert.strictEqual(returnWf.status, 'COMPLETED');
  assert(returnWf.tasks.every((task) => task.status === 'COMPLETED'), 'all return tasks must complete');
  const switchTask = returnWf.tasks.find((task) => task.taskType === 'SWITCH');
  assert(switchTask, 'returns workflow must route the decision through SWITCH');

  const ghostReturn = await conductor.execute('chaos_returns', {
    returnId: `TEST-GHOST-${Date.now()}`,
    orderId: 'NOPE-123',
    orderFound: false,
    orderTotal: 0,
    reason: 'Returning a ghost',
    productId: 'unknown',
    email: '',
    answers: {}
  }, { timeoutMs: 15000 });
  assert.strictEqual(ghostReturn.status, 'COMPLETED', 'unknown-order return must still complete');
  assert.strictEqual(ghostReturn.output.return.decisionCode, 'ORDER_NOT_FOUND');

  console.log('✓ checkout workflow completes with absurd fees and approved payment');
  console.log('✓ empty-cart checkout still completes');
  console.log('✓ returns workflow completes with a decision and all pointless checks');
  console.log('✓ unknown-order return still reaches a decision');
  console.log('All workflow tests passed.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});