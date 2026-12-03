'use strict';

const crypto = require('crypto');
const config = require('./config');
const conductor = require('./conductor');
const store = require('./store');

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type,Accept',
  'Access-Control-Max-Age': '86400'
};

function json(statusCode, payload) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS
    },
    body: JSON.stringify(payload)
  };
}

function randomId(prefix) {
  const time = Date.now().toString(36).toUpperCase();
  const random = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${time}-${random}`;
}

function sanitizeCustomer(raw) {
  const customer = raw && typeof raw === 'object' ? raw : {};
  return {
    name: store.safeText(customer.name, 'Valued Regretter', 120),
    email: store.safeText(customer.email, 'nobody@example.com', 200),
    address: store.safeText(customer.address, '1 Chaos Avenue', 300),
    city: store.safeText(customer.city, 'Regretsville', 120),
    postalCode: store.safeText(customer.postalCode, '00000', 30)
  };
}

function sanitizeAnswers(raw) {
  const answers = raw && typeof raw === 'object' ? raw : {};
  const clean = {};
  for (const key of Object.keys(answers).slice(0, 30)) {
    const value = answers[key];
    if (typeof value === 'boolean') clean[key] = value;
    else if (typeof value === 'number' && Number.isFinite(value)) clean[key] = value;
    else clean[key] = String(value === undefined || value === null ? '' : value).slice(0, 300);
  }
  return clean;
}

async function handleCheckout(payload) {
  const cart = store.priceCart(payload.items);
  const orderId = randomId('CC');
  const customer = sanitizeCustomer(payload.customer);

  const input = {
    orderId,
    items: cart.lines.map((line) => ({
      id: line.id,
      name: line.name,
      price: line.unitPrice,
      qty: line.qty
    })),
    customer,
    paymentMethod: store.safeText(payload.paymentMethod, 'card-that-may-or-may-not-exist', 80)
  };

  const execution = await conductor.executeWorkflow(config.checkoutWorkflow, input);
  if (execution.status !== 'COMPLETED') {
    return json(502, {
      ok: false,
      error: 'Checkout workflow did not complete. This should be impossible. Please panic quietly.',
      workflowId: execution.workflowId,
      status: execution.status,
      reason: execution.reasonForIncompletion || null
    });
  }

  const output = execution.output || {};
  const receipt = output.receipt || {};
  return json(200, {
    ok: true,
    orderId,
    workflowId: execution.workflowId,
    status: 'CONFIRMED',
    receipt: {
      ...receipt,
      orderId,
      customer,
      itemCount: cart.itemCount,
      workflowStatus: execution.status
    }
  });
}

async function handleReturns(payload) {
  const orderId = store.safeText(payload.orderId, 'UNKNOWN-ORDER', 80);
  const reason = store.safeText(payload.reason, 'No reason given. Suspiciously reasonable.', 500);
  const email = store.safeText(payload.email, 'nobody@example.com', 200);
  const rmaId = randomId('RMA');

  const input = {
    rmaId,
    orderId,
    reason,
    email,
    answers: sanitizeAnswers(payload.answers)
  };

  const execution = await conductor.executeWorkflow(config.returnsWorkflow, input);
  if (execution.status !== 'COMPLETED') {
    return json(502, {
      ok: false,
      error: 'The returns department has achieved sentience and failed. Try again.',
      workflowId: execution.workflowId,
      status: execution.status,
      reason: execution.reasonForIncompletion || null
    });
  }

  const output = execution.output || {};
  return json(200, {
    ok: true,
    rmaId,
    orderId,
    workflowId: execution.workflowId,
    result: output.result || null
  });
}

async function route(method, pathname, body, query) {
  const verb = String(method || 'GET').toUpperCase();
  const path = pathname || '/';
  const payload = body && typeof body === 'object' ? body : {};
  const params = query || {};

  if (verb === 'OPTIONS') {
    return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  }

  if (verb === 'GET' && (path === '/api/health' || path === '/health')) {
    let conductorHealthy = true;
    let conductorError = null;
    try {
      await conductor.health();
    } catch (error) {
      conductorHealthy = false;
      conductorError = error.message;
    }
    return json(200, {
      ok: true,
      service: 'chaos-commerce',
      conductorUrl: config.conductorUrl,
      conductorHealthy,
      conductorError,
      workflows: {
        checkout: config.checkoutWorkflow,
        returns: config.returnsWorkflow
      },
      timestamp: new Date().toISOString()
    });
  }

  if (verb === 'GET' && path === '/api/products') {
    return json(200, { products: store.listProducts() });
  }

  if (verb === 'GET' && path === '/api/reviews') {
    return json(200, { reviews: store.reviewsFor(params.productId) });
  }

  const productReviews = path.match(/^\/api\/products\/([^/]+)\/reviews$/);
  if (verb === 'GET' && productReviews) {
    return json(200, {
      productId: decodeURIComponent(productReviews[1]),
      reviews: store.reviewsFor(decodeURIComponent(productReviews[1]))
    });
  }

  if (verb === 'POST' && path === '/api/checkout') {
    return handleCheckout(payload);
  }

  if (verb === 'POST' && path === '/api/returns') {
    return handleReturns(payload);
  }

  if (verb === 'GET' && path === '/api') {
    return json(200, {
      name: 'Chaos Commerce API',
      endpoints: [
        'GET /api/health',
        'GET /api/products',
        'GET /api/reviews?productId=...',
        'POST /api/checkout',
        'POST /api/returns'
      ]
    });
  }

  return json(404, { ok: false, error: 'Not found', path });
}

module.exports = { route, json, CORS_HEADERS };