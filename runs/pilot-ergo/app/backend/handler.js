'use strict';

const { loadConfig } = require('./config');
const { ConductorClient } = require('./conductor');
const { Store } = require('./store');
const { products, getProduct } = require('./catalog');
const { buildFallbackCheckout, buildFallbackReturn } = require('./pricing');

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  'Access-Control-Max-Age': '86400'
};

let context = null;

function getContext() {
  if (!context) {
    const config = loadConfig();
    context = {
      config,
      conductor: new ConductorClient(config.conductorUrl),
      store: new Store(config.dataFile)
    };
  }
  return context;
}

function json(statusCode, payload) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
    body: JSON.stringify(payload)
  };
}

function safeJson(body) {
  if (!body) return {};
  try {
    return JSON.parse(body);
  } catch (_) {
    return {};
  }
}

function newId(prefix) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

function publicProduct(product, extraReviews) {
  return {
    id: product.id,
    name: product.name,
    tagline: product.tagline,
    description: product.description,
    price: product.price,
    compareAt: product.compareAt,
    emoji: product.emoji,
    badge: product.badge,
    displayRating: product.displayRating,
    reviewCount: product.reviewCount + extraReviews.length,
    shippingNote: product.shippingNote,
    reviews: [...extraReviews, ...product.reviews]
  };
}

async function route(method, path, body) {
  const { config, conductor, store } = getContext();

  if (method === 'OPTIONS') {
    return { statusCode: 204, headers: { ...CORS_HEADERS }, body: '' };
  }

  if (method === 'GET' && (path === '/api/health' || path === '/api/health/')) {
    let conductorHealthy = false;
    try {
      const health = await conductor.health();
      conductorHealthy = Boolean(health && (health.healthy === true || health.healthResults));
    } catch (_) {
      conductorHealthy = false;
    }
    return json(200, {
      ok: true,
      store: config.storeName,
      conductorUrl: config.conductorUrl,
      conductorHealthy,
      time: new Date().toISOString()
    });
  }

  if (method === 'GET' && path === '/api/config') {
    return json(200, {
      storeName: config.storeName,
      conductorUi: config.conductorUi,
      conductorUrl: config.conductorUrl,
      currency: 'USD',
      demoOrderId: 'DEMO-ORDER-666'
    });
  }

  if (method === 'GET' && path === '/api/stats') {
    const regretting = 14000 + Math.floor(Date.now() / 1000) % 777;
    return json(200, {
      regrettingNow: regretting,
      cartsAbandoned: 8000000 + (regretting % 1000),
      internsOnDuty: 1,
      ducksCertified: 3
    });
  }

  if (method === 'GET' && (path === '/api/products' || path === '/api/products/')) {
    return json(200, {
      products: products.map((p) => publicProduct(p, store.getReviews(p.id))),
      currency: 'USD',
      disclaimer: 'All prices are final until we change them, which may be while you are reading this.'
    });
  }

  const productMatch = path.match(/^\/api\/products\/([^/]+)\/?$/);
  if (method === 'GET' && productMatch) {
    const product = getProduct(decodeURIComponent(productMatch[1]));
    if (!product) return json(404, { error: 'That product has been discontinued for being too reasonable.' });
    return json(200, { product: publicProduct(product, store.getReviews(product.id)) });
  }

  if (method === 'POST' && path === '/api/reviews') {
    const productId = String(body.productId || '');
    const product = getProduct(productId);
    if (!product) return json(404, { error: 'Cannot review a product that does not exist. Nice try.' });
    const rating = Math.floor(Number(body.rating));
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      return json(400, { error: 'Rating must be 1-5. The one-star button is not our fault.' });
    }
    const review = {
      id: newId('REV'),
      author: String(body.author || 'Anonymous Regretter').slice(0, 60),
      rating,
      title: String(body.title || (rating === 5 ? 'I am furious' : 'A complicated masterpiece')).slice(0, 100),
      body: String(body.body || 'No further comment. The product knows what it did.').slice(0, 1200),
      date: new Date().toISOString().slice(0, 10),
      verifiedPurchase: false
    };
    store.addReview(productId, review);
    return json(201, {
      review,
      message: rating === 1
        ? 'A one-star review?! The button escaped, but your review is valid. Management is hiding.'
        : 'Review published. Management has been notified and is hiding under a desk.'
    });
  }

  if (method === 'POST' && (path === '/api/checkout' || path === '/api/checkout/')) {
    const orderId = newId('CC');
    const input = {
      orderId,
      cart: Array.isArray(body.cart) ? body.cart : [],
      customer: body.customer && typeof body.customer === 'object' ? body.customer : {},
      paymentMethod: String(body.paymentMethod || 'imaginary card')
    };

    let order;
    let workflowId = null;
    let workflowStatus = 'LOCAL_FALLBACK';
    try {
      const execution = await conductor.execute('chaos_checkout', input, {
        correlationId: orderId,
        timeoutMs: config.checkoutTimeoutMs
      });
      workflowId = execution.workflowId;
      order = execution.output && execution.output.order;
      if (!order || !order.orderId) order = buildFallbackCheckout(input);
      workflowStatus = 'COMPLETED';
    } catch (err) {
      console.warn(`[checkout] Conductor path failed for ${orderId}: ${err.message}`);
      order = buildFallbackCheckout(input);
      workflowStatus = 'LOCAL_FALLBACK';
    }

    order.orderId = order.orderId || orderId;
    order.createdAt = new Date().toISOString();
    order.workflowId = workflowId;
    order.workflowStatus = workflowStatus;
    store.saveOrder(order);

    return json(200, {
      order,
      workflowId,
      workflowStatus,
      workflowUrl: workflowId ? `${config.conductorUi}/execution/${workflowId}` : null,
      message: workflowStatus === 'COMPLETED'
        ? 'Checkout completed by Conductor. Your money is in eccentric hands.'
        : 'Checkout completed by our emergency hamster wheel. Conductor will be embarrassed later.'
    });
  }

  const orderMatch = path.match(/^\/api\/orders\/([^/]+)\/?$/);
  if (method === 'GET' && orderMatch) {
    const order = store.getOrder(decodeURIComponent(orderMatch[1]));
    if (!order) return json(404, { error: 'Order not found. It may have achieved enlightenment.' });
    return json(200, { order });
  }

  if (method === 'POST' && (path === '/api/returns' || path === '/api/returns/')) {
    const returnId = newId('RET');
    const orderId = String(body.orderId || '').trim() || 'UNKNOWN';
    const order = store.getOrder(orderId);
    const orderFound = Boolean(order);
    const answers = body.answers && typeof body.answers === 'object' ? body.answers : {};
    const input = {
      returnId,
      orderId,
      orderFound,
      orderTotal: orderFound ? Number(order.total) || 0 : 0,
      reason: String(body.reason || 'No reason given').slice(0, 500),
      productId: String(body.productId || (orderFound && order.items && order.items[0] && order.items[0].productId) || 'unknown'),
      email: String(body.email || (orderFound && order.customer && order.customer.email) || ''),
      answers: {
        duck: String(answers.duck || 'it depends'),
        regretCode: String(answers.regretCode || ''),
        photoName: String(answers.photoName || ''),
        remorse: Number.isFinite(Number(answers.remorse)) ? Number(answers.remorse) : 73,
        performanceArt: answers.performanceArt === true || answers.performanceArt === 'true' || answers.performanceArt === 'on',
        apology: String(answers.apology || '')
      }
    };

    let result;
    let workflowId = null;
    let workflowStatus = 'LOCAL_FALLBACK';
    try {
      const execution = await conductor.execute('chaos_returns', input, {
        correlationId: returnId,
        timeoutMs: config.returnsTimeoutMs
      });
      workflowId = execution.workflowId;
      result = execution.output && execution.output.return;
      if (!result || !result.decision) result = buildFallbackReturn(input);
      workflowStatus = 'COMPLETED';
    } catch (err) {
      console.warn(`[returns] Conductor path failed for ${returnId}: ${err.message}`);
      result = buildFallbackReturn(input);
      workflowStatus = 'LOCAL_FALLBACK';
    }

    const record = {
      returnId,
      orderId,
      status: 'DECIDED',
      decisionCode: result.decisionCode || (result.decision && result.decision.code) || 'MANUAL_REVIEW_COMPLETE',
      decision: result.decision,
      checks: result.checks || {},
      reason: input.reason,
      productId: input.productId,
      email: input.email,
      answers: input.answers,
      createdAt: new Date().toISOString(),
      decidedAt: result.decidedAt || new Date().toISOString(),
      finePrint: result.finePrint || 'This decision is final. Probably.',
      workflowId,
      workflowStatus,
      workflowUrl: workflowId ? `${config.conductorUi}/execution/${workflowId}` : null
    };
    store.saveReturn(record);

    return json(200, {
      return: record,
      workflowId,
      workflowStatus,
      workflowUrl: record.workflowUrl,
      message: workflowStatus === 'COMPLETED'
        ? 'A decision has been reached by Conductor. There is no appeals process, only interpretive dance.'
        : 'A decision has been reached by the emergency hamster. Conductor will be notified.'
    });
  }

  const returnMatch = path.match(/^\/api\/returns\/([^/]+)\/?$/);
  if (method === 'GET' && returnMatch) {
    const record = store.getReturn(decodeURIComponent(returnMatch[1]));
    if (!record) return json(404, { error: 'Return not found. It may still be in the pointless-check queue.' });
    return json(200, { return: record });
  }

  return json(404, {
    error: 'Not found. Like our business model, this endpoint does not exist.',
    path
  });
}

async function handler(event = {}) {
  const method = (event.requestContext && event.requestContext.http && event.requestContext.http.method)
    || event.httpMethod
    || 'GET';
  let path = event.rawPath || event.path || '/';
  if (event.rawQueryString && !event.rawPath) path += `?${event.rawQueryString}`;
  const pathOnly = path.split('?')[0].replace(/\/+$/, '') || '/';
  const body = safeJson(event.body);

  try {
    return await route(method.toUpperCase(), pathOnly, body);
  } catch (err) {
    console.error('[handler] Unhandled error:', err);
    // Even the error path is a valid JSON response; checkout/returns never use it for normal flow.
    return json(500, {
      error: 'Something exploded in a way our lawyers call "unprecedented".',
      detail: err.message
    });
  }
}

module.exports = { handler, route, getContext, CORS_HEADERS };