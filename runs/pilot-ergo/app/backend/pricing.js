'use strict';

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function normalizeCart(cart, orderId, customer) {
  const items = [];
  let subtotal = 0;
  if (Array.isArray(cart)) {
    for (let i = 0; i < cart.length; i++) {
      const it = cart[i] || {};
      let price = Number(it.price);
      if (!Number.isFinite(price) || price < 0) price = 0;
      let qty = Math.floor(Number(it.qty));
      if (!Number.isFinite(qty) || qty < 1) qty = 1;
      if (qty > 99) qty = 99;
      const line = round2(price * qty);
      subtotal += line;
      items.push({
        productId: it.productId !== undefined && it.productId !== null ? String(it.productId) : `item-${i}`,
        name: it.name !== undefined && it.name !== null ? String(it.name) : 'Mystery regret',
        price,
        qty,
        lineTotal: line
      });
    }
  }
  if (items.length === 0) {
    items.push({
      productId: 'air-000',
      name: 'Complimentary air (your cart was emotionally empty)',
      price: 0.01,
      qty: 1,
      lineTotal: 0.01
    });
    subtotal = 0.01;
  }
  const c = customer || {};
  return {
    orderId: String(orderId || 'CC-UNKNOWN'),
    items,
    itemCount: items.length,
    subtotal: round2(subtotal),
    customerName: String(c.name || 'Valued Regretter'),
    customerEmail: String(c.email || 'nobody@example.com')
  };
}

function calculateFees(subtotal, itemCount) {
  subtotal = Number(subtotal) || 0;
  itemCount = Number(itemCount) || 1;
  const convenienceFee = round2(4.99 + subtotal * 0.07);
  const shipping = subtotal >= 500 ? 0 : 12.99;
  const freeShippingHandlingFee = subtotal >= 500 ? 15.99 : 0;
  const emotionalDamageFee = itemCount > 2 ? 6.66 : 2.50;
  const processingFee = round2(subtotal * 0.03);
  const tax = 0;
  const total = round2(subtotal + convenienceFee + shipping + freeShippingHandlingFee + emotionalDamageFee + processingFee + tax);
  return {
    convenienceFee,
    shipping,
    freeShippingHandlingFee,
    emotionalDamageFee,
    processingFee,
    tax,
    total,
    lines: [
      { label: 'Convenience fee (for your inconvenience)', amount: convenienceFee },
      { label: 'Shipping and handling and sighing', amount: shipping },
      { label: 'Free-shipping handling fee', amount: freeShippingHandlingFee },
      { label: 'Emotional damage surcharge', amount: emotionalDamageFee },
      { label: 'Fee for processing the other fees', amount: processingFee },
      { label: 'Tax (we lost the form)', amount: tax }
    ]
  };
}

function hashString(seed) {
  let h = 0;
  const s = String(seed);
  for (let i = 0; i < s.length; i++) h = ((h * 31) + s.charCodeAt(i)) % 1000003;
  return Math.abs(h);
}

// Used only when Conductor is unreachable. The order still completes for the shopper.
function buildFallbackCheckout(input) {
  const normalized = normalizeCart(input.cart, input.orderId, input.customer);
  const fees = calculateFees(normalized.subtotal, normalized.itemCount);
  const h = hashString(normalized.orderId);
  const estimates = ['3-5 business millennia', 'Yesterday, probably', 'Before the heat death of the universe', 'Tuesday-ish', 'One to two full moons'];
  return {
    orderId: normalized.orderId,
    status: 'CONFIRMED',
    paymentStatus: 'CAPTURED_ISH',
    currency: 'USD',
    items: normalized.items,
    itemCount: normalized.itemCount,
    customer: { name: normalized.customerName, email: normalized.customerEmail },
    subtotal: normalized.subtotal,
    fees,
    total: fees.total,
    payment: {
      status: 'APPROVED',
      authCode: `CHAOS-${1000 + (h % 9000)}-LOCAL`,
      message: 'Conductor was unreachable, so the emergency hamster wheel approved your payment.',
      amount: fees.total,
      method: String(input.paymentMethod || 'imaginary card'),
      avs: 'Y (for yeah, sure)',
      cvv: 'CVV? Never met her.'
    },
    delivery: {
      trackingNumber: `CC${100000 + (h % 899999)}XK`,
      carrier: 'Hamster Express (Conductor offline division)',
      estimate: estimates[h % estimates.length],
      warehouseNote: 'The warehouse is operating on emergency snacks.',
      signatureRequired: 'A firm nod'
    },
    message: 'Order confirmed. A confirmation email has been sent directly to your spam folder.',
    returnPolicy: 'Returns accepted within 30 days, or 30 years if you can find the receipt.',
    fallback: true
  };
}

// Mirrors the returns workflow decision logic so every return gets a decision even during an outage.
function buildFallbackReturn(input) {
  const found = input.orderFound === true || input.orderFound === 'true';
  const total = Number(input.orderTotal) || 0;
  const seed = `${input.orderId || ''}|${input.reason || ''}`;
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = ((h * 33) + seed.charCodeAt(i)) % 1000003;
  h = Math.abs(h);

  let code = 'ORDER_NOT_FOUND';
  let title = 'Decision: this order is a ghost';
  let message = 'No order, no return. The ghost, however, has been issued a tiny store credit.';
  let refundAmount = 0;
  let storeCredit = 0;
  if (found) {
    const codes = ['REFUND_APPROVED', 'STORE_CREDIT', 'REPLACEMENT_AUTHORIZED', 'KEEP_IT_REFUND', 'DENIED_KARMA'];
    code = codes[h % codes.length];
    if (code === 'REFUND_APPROVED') {
      refundAmount = Math.max(0, round2(total * 0.63 - 4.99));
      title = 'Refund approved (sort of)';
      message = 'We are returning 63% of your money, minus a $4.99 thinking fee. The rest has been donated to our yacht fund.';
    } else if (code === 'STORE_CREDIT') {
      storeCredit = round2(total * 1.10 + 0.03);
      title = 'Store credit (spend it if you dare)';
      message = 'We added 10% and $0.03 because we felt guilty for 0.4 seconds.';
    } else if (code === 'REPLACEMENT_AUTHORIZED') {
      title = 'Replacement authorized';
      message = 'We will send the exact same item, pre-damaged to save you time.';
    } else if (code === 'KEEP_IT_REFUND') {
      refundAmount = round2(total * 0.10);
      title = 'Keep it. Seriously.';
      message = 'We will pay you 10% of the price to keep the item and never speak of this again.';
    } else {
      title = 'Return denied by the universe';
      message = 'Our astrologer says Mercury is in your shopping cart. You may appeal by carrier pigeon.';
    }
  }
  return {
    returnId: String(input.returnId || 'RET-UNKNOWN'),
    orderId: String(input.orderId || 'UNKNOWN'),
    status: 'DECIDED',
    decisionCode: code,
    decision: {
      code,
      title,
      message,
      refundAmount,
      storeCredit,
      currency: 'USD',
      decidedBy: 'Emergency Hamster (Conductor offline division)',
      paperwork: 'A tiny scroll, stamped twice.',
      nextSteps: 'No further action. The hamster is doing its best.',
      certificate: 'CERTIFICATE OF SMALL MERCIES'
    },
    checks: {},
    reason: String(input.reason || 'No reason given'),
    productId: String(input.productId || 'unknown'),
    decidedAt: new Date().toISOString(),
    finePrint: 'This decision is final. Probably. The emergency hamster has spoken.',
    fallback: true
  };
}

module.exports = { normalizeCart, calculateFees, buildFallbackCheckout, buildFallbackReturn, round2 };