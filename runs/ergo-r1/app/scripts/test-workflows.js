'use strict';

const assert = require('assert');
const config = require('../backend/config');
const conductor = require('../backend/conductor');
const { priceCart } = require('../backend/catalog');
const { decideReturn } = require('../backend/app');
const { registerAll } = require('./lib/register');

const TERMINAL = new Set(['COMPLETED', 'FAILED', 'TIMED_OUT', 'TERMINATED']);
const POLL_INTERVAL_MS = 700;
const POLL_TIMEOUT_MS = 90000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForWorkflow(workflowId) {
  const started = Date.now();
  for (;;) {
    const workflow = await conductor.getWorkflow(workflowId);
    if (TERMINAL.has(workflow.status)) return workflow;
    if (Date.now() - started > POLL_TIMEOUT_MS) {
      throw new Error(`Workflow ${workflowId} did not finish within ${POLL_TIMEOUT_MS}ms`);
    }
    await sleep(POLL_INTERVAL_MS);
  }
}

function assertAllTasksSettled(workflow) {
  for (const task of workflow.tasks || []) {
    assert(
      ['COMPLETED', 'COMPLETED_WITH_ERRORS', 'SKIPPED'].includes(task.status),
      `${workflow.workflowId} task ${task.referenceTaskName} ended as ${task.status}: ${task.reasonForIncompletion || ''}`
    );
  }
}

async function testCheckout(warehouse, suffix) {
  const pricing = priceCart([
    { id: 'spoon-lh', qty: 1 },
    { id: 'pet-rock-food', qty: 2 }
  ]);
  const input = {
    orderId: `CC-TEST-${suffix}`,
    items: pricing.lines,
    pricing,
    customer: { name: 'Test Sucker', email: 'test@chaos.example' },
    payment: { last4: '4242', brand: 'ChaosCard' },
    warehouse
  };

  const workflowId = await conductor.startWorkflow(config.checkoutWorkflow, input, input.orderId);
  const workflow = await waitForWorkflow(workflowId);
  assert.strictEqual(workflow.status, 'COMPLETED', `checkout ${suffix} should complete`);
  const result = workflow.output && workflow.output.result;
  assert(result, `checkout ${suffix} should produce output`);
  assert.strictEqual(result.status, 'CONFIRMED');
  assert.strictEqual(result.orderId, input.orderId);
  assert.strictEqual(result.total, pricing.total);
  assert(result.trackingNumber.startsWith('PIGEON-'));
  assertAllTasksSettled(workflow);
  return `checkout/${warehouse}: COMPLETED, total $${result.total}, ${result.trackingNumber}`;
}

function findInputsForAllDecisions() {
  const found = new Map();
  for (let i = 0; i < 500 && found.size < 4; i += 1) {
    const input = {
      returnId: `RMA-TEST-${i}`,
      orderId: `CC-TEST-${i}`,
      reason: 'It looked at me funny',
      itemId: 'spoon-lh',
      amount: 1299
    };
    const { decision } = decideReturn(input);
    if (!found.has(decision)) found.set(decision, input);
  }
  assert.strictEqual(found.size, 4, 'test inputs should cover all four decisions');
  return [...found.entries()];
}

async function testReturn(decision, input) {
  const workflowId = await conductor.startWorkflow(config.returnsWorkflow, input, input.returnId);
  const workflow = await waitForWorkflow(workflowId);
  assert.strictEqual(workflow.status, 'COMPLETED', `return ${decision} should complete`);
  const result = workflow.output && workflow.output.result;
  assert(result, `return ${decision} should produce output`);
  assert.strictEqual(result.decision, decision, `return should reach ${decision}`);
  assert(result.label, 'decision should have a label');
  assert(result.appeal, 'decision should include an appeal instruction');
  assertAllTasksSettled(workflow);
  return `returns/${decision}: ${result.label} (roll ${result.chaosRoll})`;
}

async function main() {
  console.log(`Testing Chaos Commerce workflows against ${config.conductorUrl}`);
  const healthy = await conductor.health();
  if (!healthy) {
    console.error('Conductor is not reachable. Start it and try again.');
    process.exit(1);
  }
  await registerAll({ log: () => {} });

  const checkoutResults = await Promise.all([
    testCheckout('shed', 'SHED'),
    testCheckout('basement', 'BASEMENT'),
    testCheckout('garage', 'GARAGE'),
    testCheckout('unknown-place', 'DEFAULT')
  ]);

  const returnCases = findInputsForAllDecisions();
  const returnResults = await Promise.all(
    returnCases.map(([decision, input]) => testReturn(decision, input))
  );

  console.log('\nCheckout guarantees:');
  for (const line of checkoutResults) console.log(`  PASS ${line}`);
  console.log('\nReturns guarantees:');
  for (const line of returnResults) console.log(`  PASS ${line}`);
  console.log('\nAll workflow tests passed. No AI APIs were called.');
}

main().catch((err) => {
  console.error('\nTEST FAILURE:', err.message);
  process.exit(1);
});