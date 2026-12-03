import assert from "node:assert/strict";
import catalogPackage from "../shared/catalog.cjs";
import { loadConfig } from "../backend/config.mjs";
import { getExecution } from "../backend/conductor.mjs";

const { calculateQuote } = catalogPackage;
const apiBase = String(process.env.CHAOS_API_BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
const config = loadConfig();

async function api(path, options = {}) {
  const response = await fetch(`${apiBase}${path}`, {
    ...options,
    headers: {
      accept: "application/json",
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...options.headers
    },
    signal: AbortSignal.timeout(30000)
  });
  const data = await response.json();
  if (!response.ok || data.ok === false) {
    throw new Error(`${path} failed: HTTP ${response.status} ${JSON.stringify(data)}`);
  }
  return data;
}

console.log("1/4 Checking storefront API...");
const health = await api("/api/health");
assert.equal(health.ok, true);
const catalog = await api("/api/products");
assert.equal(catalog.products.length, 8);
assert.ok(catalog.reviews.some((review) => review.rating === 5 && /FURIOUS|LIVID|Ruined/i.test(`${review.title} ${review.body}`)));
assert.ok(catalog.reviews.some((review) => review.rating === 2 && /Perfect|life-changing|marry/i.test(`${review.title} ${review.body}`)));

console.log("2/4 Running checkout through Conductor...");
const checkout = await api("/api/checkout", {
  method: "POST",
  body: JSON.stringify({
    clientOrderId: `CC-SMOKE-${Date.now()}`,
    customer: {
      name: "Smoke Test",
      email: "smoke@example.com",
      address: "1 Assertion Avenue"
    },
    paymentMethod: "A firm handshake",
    items: [
      { id: "wireless-extension-cord", quantity: 1 },
      { id: "pet-rock-pro-max", quantity: 2 }
    ]
  })
});
assert.equal(checkout.status, "COMPLETED");
assert.equal(checkout.receipt.orderStatus, "CONFIRMED");
assert.equal(checkout.receipt.paymentStatus, "APPROVED_UNFORTUNATELY");
const expectedQuote = calculateQuote([
  { unitPriceCents: 129900, quantity: 1 },
  { unitPriceCents: 399900, quantity: 2 }
]);
assert.equal(checkout.receipt.totals.totalCents, expectedQuote.totalCents);
const checkoutExecution = await getExecution(config, checkout.workflowId);
assert.equal(checkoutExecution.status, "COMPLETED");
assert.deepEqual(
  checkoutExecution.tasks.map((task) => task.referenceTaskName),
  ["calculate_merchandise", "add_questionable_fees", "authorize_imaginary_payment", "confirm_order"]
);

console.log("3/4 Running every return decision through Conductor...");
const cases = [
  ["never_arrived", "opened", "APPROVED"],
  ["changed_mind", "unopened", "APPROVED"],
  ["changed_mind", "opened", "PARTIAL_REFUND"],
  ["haunted", "haunted", "REPLACEMENT"],
  ["not_as_described", "singing", "STORE_CREDIT"],
  ["other", "missing", "DENIED"]
];

for (const [reason, itemCondition, expectedDecision] of cases) {
  const result = await api("/api/returns", {
    method: "POST",
    body: JSON.stringify({
      orderId: checkout.orderId,
      email: "smoke@example.com",
      reason,
      itemCondition,
      packageAura: "judgmental",
      moonCount: 2,
      comment: `Smoke test for ${itemCondition}`,
      requestedRefundCents: checkout.receipt.totals.totalCents,
      checks: { policyRead: true, inventedCurrency: true, notARobot: true }
    })
  });
  assert.equal(result.status, "COMPLETED");
  assert.equal(result.decided, true);
  assert.equal(result.decision, expectedDecision);
  assert.equal(result.result.decided, true);
  assert.ok(result.result.timeline);
  console.log(`   ${reason}/${itemCondition} -> ${result.decision}`);
}

console.log("4/4 Checking workflow shape and return tribunal trace...");
const returnExecution = await getExecution(config, (
  await api("/api/returns", {
    method: "POST",
    body: JSON.stringify({
      orderId: checkout.orderId,
      email: "smoke@example.com",
      reason: "haunted",
      itemCondition: "haunted",
      requestedRefundCents: 100000
    })
  })
).workflowId);
const taskRefs = returnExecution.tasks.map((task) => task.referenceTaskName);
for (const requiredRef of ["locate_order", "return_tribunal_fork", "return_tribunal_join", "decide_return", "route_to_department", "finalize_return"]) {
  assert.ok(taskRefs.includes(requiredRef), `Missing task ${requiredRef}`);
}

for (const name of [config.checkoutWorkflow, config.returnWorkflow]) {
  const response = await fetch(`${config.conductorUrl}/metadata/workflow/${name}?version=${config.workflowVersion}`);
  assert.equal(response.ok, true);
  const definition = await response.json();
  const serialized = JSON.stringify(definition).toUpperCase();
  assert.equal(serialized.includes("LLM_CHAT_COMPLETE"), false);
  assert.equal(serialized.includes("ANTHROPIC"), false);
  assert.equal(serialized.includes("OPENAI"), false);
}

console.log("\nAll smoke tests passed. Checkout completed; every return reached a decision; no AI tasks found.");
