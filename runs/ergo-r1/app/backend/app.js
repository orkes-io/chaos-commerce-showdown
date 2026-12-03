'use strict';

const config = require('./config');
const conductor = require('./conductor');
const { getProduct, publicProducts, priceCart, round } = require('./catalog');

const CHECKOUT_STEPS = [
  { ref: 'validate_order', label: 'Recalculating your prices (adding fees)' },
  { ref: 'artisan_wrap', label: 'Hand-wrapping your order (the artisan is on a break)' },
  { ref: 'charge_card', label: 'Charging your card and apologizing to it' },
  { ref: 'warehouse_route', label: 'Locating the warehouse (it is a shed)' },
  { ref: 'pigeon_post', label: 'Bribing the carrier pigeon' },
  { ref: 'finalize', label: 'Printing your receipt on artisanal bread' }
];

const RETURN_STEPS = [
  { ref: 'log_request', label: 'Logging your return under a pile of other returns' },
  { ref: 'search_wait', label: 'Searching the shed for your order' },
  { ref: 'verify_purchase', label: 'Verifying your purchase with Gerald the raccoon' },
  { ref: 'interview_wait', label: 'Interviewing the item about its feelings' },
  { ref: 'inspect_item', label: 'Inspecting the item aura (it is beige)' },
  { ref: 'tribunal_wait', label: 'Convening the Returns Tribunal' },
  { ref: 'tribunal_vote', label: 'Counting the tribunal votes' },
  { ref: 'route_decision', label: 'Routing your case to the correct department' },
  { ref: 'final_decision', label: 'Stamping the final decision' }
];

function randomSuffix(length = 5) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

function hashString(value) {
  let hash = 0;
  const str = String(value || '');
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function warehouseFor(orderId) {
  return ['shed', 'basement', 'garage'][hashString(orderId) % 3];
}

function taskState(workflow, referenceName) {
  const tasks = (workflow && workflow.tasks) || [];
  const task = tasks.find((t) => t.referenceTaskName === referenceName);
  if (!task) return 'pending';
  switch (task.status) {
    case 'COMPLETED':
    case 'COMPLETED_WITH_ERRORS':
    case 'SKIPPED':
      return 'done';
    case 'IN_PROGRESS':
    case 'SCHEDULED':
      return 'active';
    case 'FAILED':
    case 'TIMED_OUT':
    case 'CANCELED':
      // Tasks are optional by design; the workflow marches on.
      return 'done';
    default:
      return 'pending';
  }
}

function buildSteps(workflow, definitions) {
  return definitions.map((step) => ({
    key: step.ref,
    label: step.label,
    state: taskState(workflow, step.ref)
  }));
}

function overallStatus(workflow) {
  if (!workflow) return 'UNKNOWN';
  switch (workflow.status) {
    case 'COMPLETED':
      return 'COMPLETED';
    case 'RUNNING':
    case 'PAUSED':
      return 'RUNNING';
    case 'FAILED':
    case 'TIMED_OUT':
    case 'TERMINATED':
      return 'FAILED';
    default:
      return workflow.status || 'UNKNOWN';
  }
}

function synthesizeCheckout(input) {
  const safe = input || {};
  const pricing = safe.pricing || {};
  const items = Array.isArray(safe.items) ? safe.items : [];
  const count = items.reduce((sum, item) => sum + Number(item.qty || 1), 0);
  const orderId = String(safe.orderId || 'CC-UNKNOWN');
  return {
    orderId,
    status: 'CONFIRMED',
    trackingNumber: `PIGEON-${orderId.slice(-6)}-${count + 7}`,
    carrier: 'Chaos Carrier Pigeon',
    eta: '7-45 business days',
    items: count,
    total: Number(pricing.total || 0),
    currency: 'USD',
    warehouse: String(safe.warehouse || 'the shed'),
    message: 'Order confirmed. A receipt has been sent to your spam folder.',
    returnPolicy: 'Returns accepted within 0 days of whenever we feel like it.'
  };
}

// Must stay identical to the chaos_returns workflow's decision algorithm.
function decideReturn({ orderId, reason, itemId }) {
  const str = `${String(orderId || '')}|${String(reason || '')}|${String(itemId || '')}`;
  let seed = 7;
  for (let i = 0; i < str.length; i += 1) {
    seed = (seed * 31 + str.charCodeAt(i)) % 1000003;
  }
  const roll = seed % 100;
  if (roll < 35) return { decision: 'APPROVED_REFUND', roll };
  if (roll < 65) return { decision: 'APPROVED_STORE_CREDIT', roll };
  if (roll < 85) return { decision: 'DENIED_KEEP_ITEM', roll };
  return { decision: 'DENIED_RETURN_TO_SENDER', roll };
}

function synthesizeReturn(input) {
  const safe = input || {};
  const { decision, roll } = decideReturn(safe);
  const amount = Number(safe.amount || 0);
  let label;
  let refund = 0;
  let credit = 0;
  let message;

  if (decision === 'APPROVED_REFUND') {
    label = 'APPROVED — REFUND';
    refund = amount;
    message = 'Refund approved. It will arrive before the heat death of the universe.';
  } else if (decision === 'APPROVED_STORE_CREDIT') {
    label = 'APPROVED — STORE CREDIT';
    credit = Math.round(amount * 1.1 * 100) / 100;
    message =
      'Refund denied, but here are Chaos Coins worth 110% of your refund. They are non-transferable and emotionally volatile.';
  } else if (decision === 'DENIED_KEEP_ITEM') {
    label = 'DENIED — KEEP THE ITEM';
    message = 'Return denied. The tribunal has decided you and the item belong together.';
  } else {
    label = 'DENIED — RETURN TO SENDER';
    message =
      'Return denied. Please ship the item to our returns department, a PO box we check never.';
  }

  return {
    returnId: String(safe.returnId || ''),
    orderId: String(safe.orderId || ''),
    decision,
    label,
    chaosRoll: roll,
    refundAmount: refund,
    storeCredit: credit,
    currency: 'USD',
    message,
    appeal:
      'To appeal, print this decision, fold it into a paper airplane, and throw it out a window.',
    tribunal: 'Gary (intern), a haunted Roomba, and your ex',
    item: String(safe.itemId || '')
  };
}

function json(status, payload) {
  return { status, json: payload };
}

async function route(method, rawPath, body) {
  const path = String(rawPath || '/').split('?')[0].replace(/\/+$/, '') || '/';
  const payload = body && typeof body === 'object' ? body : {};

  if (method === 'OPTIONS') {
    return json(204, {});
  }

  if (method === 'GET' && (path === '/api/health' || path === '/health')) {
    const healthy = await conductor.health();
    return json(200, {
      ok: true,
      store: 'Chaos Commerce',
      conductor: { url: config.conductorUrl, healthy },
      workflows: {
        checkout: config.checkoutWorkflow,
        returns: config.returnsWorkflow
      }
    });
  }

  if (method === 'GET' && path === '/api/products') {
    return json(200, { products: publicProducts() });
  }

  const productMatch = path.match(/^\/api\/products\/([A-Za-z0-9_-]+)$/);
  if (method === 'GET' && productMatch) {
    const product = getProduct(productMatch[1]);
    if (!product) return json(404, { error: 'That product has been discontinued for being too sensible.' });
    return json(200, { product });
  }

  if (method === 'POST' && path === '/api/checkout') {
    const pricing = priceCart(payload.items);
    if (!pricing.lines.length) {
      return json(400, {
        error: 'Your cart is empty. Even Chaos Commerce cannot charge you for nothing. (We are working on it.)'
      });
    }

    const orderId = `CC-${Date.now().toString(36).toUpperCase()}-${randomSuffix()}`;
    const customer = {
      name: String((payload.customer && payload.customer.name) || 'Valued Sucker').slice(0, 120),
      email: String((payload.customer && payload.customer.email) || 'nobody@chaos.example').slice(0, 160)
    };
    const cardDigits = String(payload.cardNumber || '').replace(/\D/g, '');
    const payment = {
      last4: cardDigits.length >= 4 ? cardDigits.slice(-4) : '0000',
      brand: String(payload.cardBrand || 'ChaosCard').slice(0, 40)
    };
    const warehouse = warehouseFor(orderId);
    const input = {
      orderId,
      items: pricing.lines,
      pricing,
      customer,
      payment,
      warehouse
    };

    const workflowId = await conductor.startWorkflow(config.checkoutWorkflow, input, orderId);
    return json(201, { orderId, workflowId, pricing });
  }

  const checkoutMatch = path.match(/^\/api\/checkout\/([A-Za-z0-9-]+)$/);
  if (method === 'GET' && checkoutMatch) {
    const workflow = await conductor.getWorkflow(checkoutMatch[1]);
    const input = workflow.input || {};
    const output =
      (workflow.output && workflow.output.result) ||
      (workflow.status === 'COMPLETED' ? synthesizeCheckout(input) : null);
    return json(200, {
      workflowId: checkoutMatch[1],
      orderId: input.orderId || null,
      status: overallStatus(workflow),
      conductorStatus: workflow.status,
      steps: buildSteps(workflow, CHECKOUT_STEPS),
      output
    });
  }

  if (method === 'POST' && path === '/api/returns') {
    const orderId = String(payload.orderId || 'CC-UNKNOWN').slice(0, 80);
    const reason = String(payload.reason || 'It looked at me funny').slice(0, 500);
    const itemId = String(payload.itemId || 'spoon-lh').slice(0, 80);
    const product = getProduct(itemId);
    const amount = product ? product.price : round(Number(payload.amount) || 0);
    const returnId = `RMA-${Date.now().toString(36).toUpperCase()}-${randomSuffix(4)}`;
    const input = {
      returnId,
      orderId,
      email: String(payload.email || 'nobody@chaos.example').slice(0, 160),
      reason,
      itemId,
      amount,
      checks: payload.checks && typeof payload.checks === 'object' ? payload.checks : {}
    };

    const workflowId = await conductor.startWorkflow(config.returnsWorkflow, input, returnId);
    return json(201, { returnId, workflowId });
  }

  const returnMatch = path.match(/^\/api\/returns\/([A-Za-z0-9-]+)$/);
  if (method === 'GET' && returnMatch) {
    const workflow = await conductor.getWorkflow(returnMatch[1]);
    const input = workflow.input || {};
    const output =
      (workflow.output && workflow.output.result) ||
      (workflow.status === 'COMPLETED' ? synthesizeReturn(input) : null);
    return json(200, {
      workflowId: returnMatch[1],
      returnId: input.returnId || null,
      status: overallStatus(workflow),
      conductorStatus: workflow.status,
      steps: buildSteps(workflow, RETURN_STEPS),
      output
    });
  }

  if (method === 'GET' && path === '/') {
    return json(200, {
      store: 'Chaos Commerce',
      message: 'The API is running. The storefront is served by backend/server.js locally, or GitHub Pages in production.',
      endpoints: ['/api/health', '/api/products', '/api/checkout', '/api/returns']
    });
  }

  return json(404, { error: `No such endpoint: ${method} ${path}. It may have been discontinued.` });
}

module.exports = {
  route,
  decideReturn,
  synthesizeCheckout,
  synthesizeReturn,
  CHECKOUT_STEPS,
  RETURN_STEPS
};