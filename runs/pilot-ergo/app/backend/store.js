'use strict';

const fs = require('fs');
const path = require('path');

function demoOrder() {
  return {
    orderId: 'DEMO-ORDER-666',
    status: 'CONFIRMED',
    paymentStatus: 'CAPTURED_ISH',
    currency: 'USD',
    items: [
      {
        productId: 'sponge',
        name: 'Waterproof Sponge',
        price: 45.00,
        qty: 1,
        lineTotal: 45.00
      }
    ],
    itemCount: 1,
    customer: { name: 'Demo Regretter', email: 'demo@example.com' },
    subtotal: 45.00,
    fees: {
      convenienceFee: 8.14,
      shipping: 12.99,
      freeShippingHandlingFee: 0,
      emotionalDamageFee: 2.50,
      processingFee: 1.35,
      tax: 0,
      lines: []
    },
    total: 69.98,
    payment: {
      status: 'APPROVED',
      authCode: 'CHAOS-666-DEMO',
      message: 'Demo payment approved by a fictional intern.',
      amount: 69.98,
      method: 'demo card',
      avs: 'Y',
      cvv: 'yes'
    },
    delivery: {
      trackingNumber: 'CC666666XK',
      carrier: 'Pigeon Parcel Service',
      estimate: 'Tuesday-ish',
      warehouseNote: 'This is a demo order. It does not exist, which makes it our most reliable product.',
      signatureRequired: 'A firm nod'
    },
    message: 'Demo order confirmed. Use it to test returns.',
    createdAt: new Date().toISOString(),
    workflowId: null,
    workflowStatus: 'DEMO'
  };
}

class Store {
  constructor(dataFile) {
    this.dataFile = dataFile ? path.resolve(dataFile) : null;
    this.orders = new Map();
    this.returns = new Map();
    this.reviews = new Map();
    this.load();
    if (!this.orders.has('DEMO-ORDER-666')) {
      this.orders.set('DEMO-ORDER-666', demoOrder());
    }
  }

  load() {
    if (!this.dataFile || !fs.existsSync(this.dataFile)) return;
    try {
      const data = JSON.parse(fs.readFileSync(this.dataFile, 'utf8'));
      for (const order of data.orders || []) this.orders.set(order.orderId, order);
      for (const record of data.returns || []) this.returns.set(record.returnId, record);
      for (const [productId, reviews] of Object.entries(data.reviews || {})) {
        this.reviews.set(productId, reviews);
      }
    } catch (err) {
      console.warn(`[store] Could not load ${this.dataFile}: ${err.message}`);
    }
  }

  persist() {
    if (!this.dataFile) return;
    try {
      fs.mkdirSync(path.dirname(this.dataFile), { recursive: true });
      const data = {
        orders: Array.from(this.orders.values()),
        returns: Array.from(this.returns.values()),
        reviews: Object.fromEntries(this.reviews.entries())
      };
      const tmp = `${this.dataFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
      fs.renameSync(tmp, this.dataFile);
    } catch (err) {
      console.warn(`[store] Could not persist ${this.dataFile}: ${err.message}`);
    }
  }

  getOrder(orderId) {
    return this.orders.get(orderId) || null;
  }

  saveOrder(order) {
    this.orders.set(order.orderId, order);
    this.persist();
    return order;
  }

  getReturn(returnId) {
    return this.returns.get(returnId) || null;
  }

  saveReturn(record) {
    this.returns.set(record.returnId, record);
    this.persist();
    return record;
  }

  getReviews(productId) {
    return this.reviews.get(productId) || [];
  }

  addReview(productId, review) {
    const list = this.getReviews(productId).slice();
    list.unshift(review);
    this.reviews.set(productId, list);
    this.persist();
    return review;
  }
}

module.exports = { Store, demoOrder };