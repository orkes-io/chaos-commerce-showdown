'use strict';

const API_BASE = String((window.CHAOS_CONFIG && window.CHAOS_CONFIG.apiBase) || '').replace(/\/+$/, '');

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

const state = {
  products: [],
  cart: load('chaos_cart', {}),
  userReviews: load('chaos_user_reviews', {}),
  lastOrder: load('chaos_last_order', null),
  currentProduct: null,
  rating: 0,
  dodgeCount: 0,
  dodgeTired: false,
  lastDodgeAt: 0,
  checkoutSession: 0,
  returnSession: 0
};

function load(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value && typeof value === 'object' ? value : fallback;
  } catch (err) {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    // Storage full of regrets; carry on.
  }
}

function $(selector, root = document) {
  return root.querySelector(selector);
}

function $all(selector, root = document) {
  return [...root.querySelectorAll(selector)];
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stars(rating) {
  const full = Math.max(0, Math.min(5, Number(rating) || 0));
  return '★'.repeat(full) + '☆'.repeat(5 - full);
}

async function api(path, options = {}) {
  const response = await fetch(API_BASE + path, {
    ...options,
    headers: { 'content-type': 'application/json', ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed with HTTP ${response.status}`);
  }
  return data;
}

function toast(message, kind = '') {
  const element = document.createElement('div');
  element.className = `toast ${kind}`;
  element.textContent = message;
  $('#toast-container').appendChild(element);
  setTimeout(() => element.remove(), 4500);
}

function cartEntries() {
  return Object.entries(state.cart)
    .map(([id, qty]) => ({ id, qty: Math.max(1, Math.min(99, Number(qty) || 1)) }))
    .filter((entry) => state.products.some((product) => product.id === entry.id));
}

function cartCount() {
  return cartEntries().reduce((sum, entry) => sum + entry.qty, 0);
}

function cartPricing() {
  let subtotal = 0;
  const lines = [];
  for (const entry of cartEntries()) {
    const product = state.products.find((p) => p.id === entry.id);
    const lineTotal = Math.round(product.price * entry.qty * 100) / 100;
    subtotal += lineTotal;
    lines.push({ ...entry, product, lineTotal });
  }
  subtotal = Math.round(subtotal * 100) / 100;
  const convenienceFee = Math.round(subtotal * 47) / 100;
  const shipping = lines.length ? 89 : 0;
  const chaosTax = Math.round(subtotal * 13) / 100;
  const total = Math.round((subtotal + convenienceFee + shipping + chaosTax) * 100) / 100;
  return { lines, subtotal, convenienceFee, shipping, chaosTax, total };
}

function renderProducts() {
  const grid = $('#product-grid');
  if (!state.products.length) {
    grid.innerHTML = '<p>The shelves are empty. This is somehow still a functioning store.</p>';
    return;
  }

  grid.innerHTML = state.products
    .map(
      (product) => `
      <article class="product-card" data-id="${escapeHtml(product.id)}">
        <span class="badge">${escapeHtml(product.badge)}</span>
        <div class="product-emoji" aria-hidden="true">${product.emoji}</div>
        <h3>${escapeHtml(product.name)}</h3>
        <p class="tagline">${escapeHtml(product.tagline)}</p>
        <div class="price-row">
          <span class="price">${money.format(product.price)}</span>
          <span class="old-price">${money.format(product.price * 1.01)}</span>
        </div>
        <span class="price-note">Price may rise if you blink.</span>
        <div class="rating-summary">
          <span class="stars" aria-label="Five stars">★★★★★</span>
          <strong>4.9</strong> (after rounding)
          <span class="viewers" data-viewers="${escapeHtml(product.id)}">🔥 ${1 + Math.floor(Math.random() * 40)} people are pretending to buy this</span>
        </div>
        <div class="card-actions">
          <button class="primary-button" type="button" data-add="${escapeHtml(product.id)}">Add to Cart</button>
          <button class="secondary-button" type="button" data-reviews="${escapeHtml(product.id)}">Reviews</button>
        </div>
      </article>`
    )
    .join('');
}

function updateViewers() {
  let total = 0;
  $all('[data-viewers]').forEach((element) => {
    const count = 1 + Math.floor(Math.random() * 40);
    total += count;
    element.textContent = `🔥 ${count} people are pretending to buy this`;
  });
  const totalElement = $('#viewer-total');
  if (totalElement) totalElement.textContent = `👀 ${total} people are pretending to shop`;
}

function addToCart(id) {
  state.cart[id] = Math.min(99, (Number(state.cart[id]) || 0) + 1);
  save('chaos_cart', state.cart);
  renderCart();
  const product = state.products.find((p) => p.id === id);
  const messages = [
    `${product.name} added. Your wallet has left the chat.`,
    `Added to cart. The price is now emotionally higher.`,
    `One ${product.name} reserved in the shed.`,
    `Added. A pigeon has been notified.`
  ];
  toast(messages[Math.floor(Math.random() * messages.length)]);
}

function changeQty(id, delta) {
  const next = (Number(state.cart[id]) || 0) + delta;
  if (next <= 0) delete state.cart[id];
  else state.cart[id] = Math.min(99, next);
  save('chaos_cart', state.cart);
  renderCart();
}

function removeFromCart(id) {
  delete state.cart[id];
  save('chaos_cart', state.cart);
  renderCart();
  toast('Item removed. The pigeon has been stood down.');
}

function renderCart() {
  $('#cart-count').textContent = String(cartCount());
  const itemsContainer = $('#cart-items');
  const summaryContainer = $('#cart-summary');
  const pricing = cartPricing();

  if (!pricing.lines.length) {
    itemsContainer.innerHTML = '<p>Your cart is empty. A rare moment of financial wisdom.</p>';
    summaryContainer.innerHTML = '';
    $('#checkout-button').disabled = true;
    return;
  }

  $('#checkout-button').disabled = false;
  itemsContainer.innerHTML = pricing.lines
    .map(
      ({ id, product, qty, lineTotal }) => `
      <div class="cart-line">
        <div class="line-top">
          <span>${product.emoji} ${escapeHtml(product.name)}</span>
          <span>${money.format(lineTotal)}</span>
        </div>
        <div>${money.format(product.price)} each (a steal, legally speaking)</div>
        <div class="qty-controls">
          <button type="button" data-qty="${escapeHtml(id)}" data-delta="-1" aria-label="Decrease quantity">−</button>
          <strong>${qty}</strong>
          <button type="button" data-qty="${escapeHtml(id)}" data-delta="1" aria-label="Increase quantity">+</button>
          <button type="button" class="remove" data-remove="${escapeHtml(id)}">Remove</button>
        </div>
      </div>`
    )
    .join('');

  summaryContainer.innerHTML = `
    <div>Subtotal: ${money.format(pricing.subtotal)}</div>
    <div>Convenience fee (47%, for our convenience): ${money.format(pricing.convenienceFee)}</div>
    <div>Carrier-pigeon shipping: ${money.format(pricing.shipping)}</div>
    <div>Chaos tax (13%): ${money.format(pricing.chaosTax)}</div>
    <div class="total-row"><span>Total</span><span>${money.format(pricing.total)}</span></div>
    <div class="fine-print">Free shipping on orders over $99,999. You are ${money.format(Math.max(0, 99999 - pricing.total))} away.</div>`;
}

function openCart() {
  renderCart();
  $('#cart-drawer').classList.add('open');
  $('#cart-overlay').classList.remove('hidden');
}

function closeCart() {
  $('#cart-drawer').classList.remove('open');
  $('#cart-overlay').classList.add('hidden');
}

function openCheckout() {
  const pricing = cartPricing();
  if (!pricing.lines.length) {
    toast('Your cart is empty. Even we cannot charge you for nothing. Yet.', 'bad');
    return;
  }
  closeCart();

  const body = $('#checkout-body');
  body.innerHTML = `
    <form id="checkout-form" class="checkout-form">
      <div class="order-summary">
        ${pricing.lines
          .map(
            (line) =>
              `<div>${line.product.emoji} ${escapeHtml(line.product.name)} × ${line.qty} — ${money.format(line.lineTotal)}</div>`
          )
          .join('')}
        <div>Subtotal: ${money.format(pricing.subtotal)}</div>
        <div>Convenience fee: ${money.format(pricing.convenienceFee)}</div>
        <div>Shipping: ${money.format(pricing.shipping)}</div>
        <div>Chaos tax: ${money.format(pricing.chaosTax)}</div>
        <div class="total-row"><span>Total</span><span>${money.format(pricing.total)}</span></div>
      </div>
      <label for="customer-name">Name</label>
      <input id="customer-name" name="name" type="text" required maxlength="120" placeholder="Valued Sucker">
      <label for="customer-email">Email</label>
      <input id="customer-email" name="email" type="email" required maxlength="160" placeholder="you@example.com">
      <label for="card-number">Card number</label>
      <input id="card-number" name="cardNumber" type="text" inputmode="numeric" required minlength="4" maxlength="23" placeholder="Any digits. We are not proud.">
      <label class="check-row"><input type="checkbox" required name="agree"><span>I agree to the Terms &amp; Conditions, the Terms &amp; Conditions' extended family, and the concept of money.</span></label>
      <button class="primary-button" type="submit" id="pay-button">Pay ${money.format(pricing.total)} (no refunds*)</button>
      <p class="fine-print">*Refunds are available through the returns process, which is a different kind of mistake.</p>
    </form>`;

  const modal = $('#checkout-modal');
  if (!modal.open) modal.showModal();
  $('#checkout-form').addEventListener('submit', startCheckout);
}

async function startCheckout(event) {
  event.preventDefault();
  const form = event.target;
  const payButton = $('#pay-button');
  payButton.disabled = true;
  payButton.textContent = 'Charging...';

  const payload = {
    customer: {
      name: form.elements.name.value,
      email: form.elements.email.value
    },
    cardNumber: form.elements.cardNumber.value,
    cardBrand: 'ChaosCard',
    items: cartEntries().map(({ id, qty }) => ({ id, qty }))
  };

  try {
    const result = await api('/api/checkout', { method: 'POST', body: JSON.stringify(payload) });
    state.lastOrder = { orderId: result.orderId, workflowId: result.workflowId };
    save('chaos_last_order', state.lastOrder);
    state.checkoutSession += 1;
    renderCheckoutProgress(result.orderId, []);
    pollCheckout(result.workflowId, state.checkoutSession);
  } catch (err) {
    toast(`Checkout could not start: ${err.message}`, 'bad');
    payButton.disabled = false;
    payButton.textContent = 'Try Again (the pigeon is embarrassed)';
  }
}

function renderCheckoutProgress(orderId, steps) {
  $('#checkout-body').innerHTML = `
    <p><strong>Order ${escapeHtml(orderId)}</strong> is being processed by our finest hamsters.</p>
    <ul class="progress-list" id="checkout-progress">
      ${steps.length ? steps.map(progressStepHtml).join('') : '<li class="progress-step active"><span class="marker">⏳</span>Contacting the chaos engine...</li>'}
    </ul>
    <p class="fine-print">Please do not refresh. Refreshing makes the pigeon nervous.</p>`;
}

function progressStepHtml(step) {
  const marker = step.state === 'done' ? '✅' : step.state === 'active' ? '⏳' : '⬜';
  return `<li class="progress-step ${step.state}" data-step="${escapeHtml(step.key)}"><span class="marker">${marker}</span>${escapeHtml(step.label)}</li>`;
}

function updateProgress(steps, targetId) {
  const list = document.getElementById(targetId);
  if (!list) return;
  list.innerHTML = steps.map(progressStepHtml).join('');
}

async function pollCheckout(workflowId, session) {
  if (session !== state.checkoutSession) return;
  try {
    const data = await api(`/api/checkout/${workflowId}`);
    if (session !== state.checkoutSession) return;
    updateProgress(data.steps || [], 'checkout-progress');
    if (data.status === 'COMPLETED' && data.output) {
      showConfirmation(data.output);
      state.cart = {};
      save('chaos_cart', state.cart);
      renderCart();
      return;
    }
    if (data.status === 'FAILED') {
      showCheckoutFailure(data);
      return;
    }
  } catch (err) {
    // Transient network trouble. The workflow is still out there, doing crimes.
  }
  setTimeout(() => pollCheckout(workflowId, session), 800);
}

function showConfirmation(output) {
  $('#checkout-body').innerHTML = `
    <div class="confirmation">
      <div class="big-check">🧾</div>
      <h3>Order Confirmed (somehow)</h3>
      <p>${escapeHtml(output.message)}</p>
      <div class="receipt">
        <div><strong>Order:</strong> ${escapeHtml(output.orderId)}</div>
        <div><strong>Status:</strong> ${escapeHtml(output.status)}</div>
        <div><strong>Tracking:</strong> ${escapeHtml(output.trackingNumber)}</div>
        <div><strong>Carrier:</strong> ${escapeHtml(output.carrier)}</div>
        <div><strong>ETA:</strong> ${escapeHtml(output.eta)}</div>
        <div><strong>Warehouse:</strong> ${escapeHtml(output.warehouse)}</div>
        <div><strong>Items:</strong> ${escapeHtml(output.items)}</div>
        <div><strong>Total charged:</strong> ${money.format(Number(output.total) || 0)}</div>
        <div><strong>Returns:</strong> ${escapeHtml(output.returnPolicy)}</div>
      </div>
      <button class="primary-button" type="button" id="continue-shopping">Continue Shopping</button>
    </div>`;
  $('#continue-shopping').addEventListener('click', () => $('#checkout-modal').close());
}

function showCheckoutFailure(data) {
  $('#checkout-body').innerHTML = `
    <div class="confirmation">
      <div class="big-check">💥</div>
      <h3>The universe hiccuped</h3>
      <p>Conductor reported <strong>${escapeHtml(data.conductorStatus)}</strong>. This should be impossible.</p>
      <button class="primary-button" type="button" id="retry-checkout">Try Checkout Again</button>
    </div>`;
  $('#retry-checkout').addEventListener('click', openCheckout);
}

function productReviews(product) {
  const userReviews = state.userReviews[product.id] || [];
  return [...userReviews, ...(product.reviews || [])];
}

function openReviews(productId) {
  const product = state.products.find((p) => p.id === productId);
  if (!product) return;
  state.currentProduct = product;
  state.rating = 0;
  state.dodgeCount = 0;
  state.dodgeTired = false;
  state.lastDodgeAt = 0;
  resetReviewForm();
  renderReviews();
  const modal = $('#reviews-modal');
  if (!modal.open) modal.showModal();
}

function renderReviews() {
  const product = state.currentProduct;
  if (!product) return;
  $('#reviews-title').textContent = `${product.emoji} ${product.name} — Reviews`;

  const reviews = productReviews(product);
  $('#reviews-body').innerHTML = `
    <p>
      <span class="stars">★★★★★</span> <strong>4.9 out of 5</strong>
      (${reviews.length} reviews, rounded aggressively)
    </p>
    ${reviews
      .map(
        (review) => `
      <article class="review-card">
        <div class="review-head">
          <span class="stars" aria-label="${review.rating} stars">${stars(review.rating)}</span>
          ${review.verified ? '<span class="verified">✓ VERIFIED PURCHASE</span>' : '<span class="verified">UNVERIFIED (Gary vouches)</span>'}
        </div>
        <h4>${escapeHtml(review.title)}</h4>
        <p>${escapeHtml(review.text)}</p>
        <div class="fine-print">— ${escapeHtml(review.author)} ${review.user ? '· Moderation: approved unread' : ''}</div>
      </article>`
      )
      .join('')}`;
}

function resetReviewForm() {
  state.rating = 0;
  state.dodgeCount = 0;
  state.dodgeTired = false;
  state.lastDodgeAt = 0;
  $all('.star-button').forEach((button) => button.classList.remove('selected'));
  const oneStar = $('#one-star');
  oneStar.classList.remove('dodging', 'tired');
  oneStar.style.left = '';
  oneStar.style.top = '';
  oneStar.textContent = '1★';
  $('#dodge-taunt').textContent = 'The 1★ button is shy. Try to catch it.';
  $('#review-title').value = '';
  $('#review-text').value = '';
}

function selectRating(rating) {
  state.rating = rating;
  $all('.star-button').forEach((button) => {
    button.classList.toggle('selected', Number(button.dataset.rating) === rating);
  });
}

function dodgeOneStar() {
  if (state.dodgeTired) return;
  const now = Date.now();
  if (now - state.lastDodgeAt < 250) return;
  state.lastDodgeAt = now;
  state.dodgeCount += 1;

  const button = $('#one-star');
  const taunts = [
    'Too slow!',
    'Nope. The button has commitments.',
    'Nice try. It pays rent elsewhere.',
    'One star is a strong opinion. Catch it first.',
    'The button is faster than your refund.'
  ];

  if (state.dodgeCount >= 5) {
    state.dodgeTired = true;
    button.classList.remove('dodging');
    button.classList.add('tired');
    button.style.left = '';
    button.style.top = '';
    button.textContent = '1★ (exhausted)';
    $('#dodge-taunt').textContent = 'Fine. The button is exhausted. It will now accept your one star.';
    return;
  }

  button.classList.add('dodging');
  const pad = $('#star-pad');
  const maxX = Math.max(0, pad.clientWidth - button.offsetWidth - 10);
  const maxY = Math.max(0, pad.clientHeight - button.offsetHeight - 10);
  button.style.left = `${Math.floor(Math.random() * maxX)}px`;
  button.style.top = `${Math.floor(Math.random() * maxY)}px`;
  $('#dodge-taunt').textContent = taunts[Math.floor(Math.random() * taunts.length)];
}

function submitReview() {
  const product = state.currentProduct;
  if (!product) return;
  const title = $('#review-title').value.trim();
  const text = $('#review-text').value.trim();

  if (!state.rating) {
    toast('Choose a star rating. The 1★ button is optional, but the rating is not.', 'bad');
    return;
  }
  if (!title && !text) {
    toast('Write something. Fury and praise are both acceptable.', 'bad');
    return;
  }

  const review = {
    rating: state.rating,
    author: 'You (Verified-ish)',
    title: title || 'No title, just feelings',
    text: text || 'The review body is empty, much like our warehouse.',
    verified: false,
    user: true
  };

  state.userReviews[product.id] = [review, ...(state.userReviews[product.id] || [])];
  save('chaos_user_reviews', state.userReviews);
  renderReviews();
  resetReviewForm();
  toast('Review submitted. Gary approved it without reading.');
}

function renderReturnsWizard() {
  state.returnSession += 1;
  const wizard = $('#returns-wizard');
  const lastOrderId = (state.lastOrder && state.lastOrder.orderId) || '';

  wizard.innerHTML = `
    ${wizardDots(1)}
    <h3>Step 1 of 4: Identify the regret</h3>
    <label for="return-order">Order ID</label>
    <input id="return-order" type="text" maxlength="80" placeholder="CC-..." value="${escapeHtml(lastOrderId)}">
    <label for="return-email">Email</label>
    <input id="return-email" type="email" maxlength="160" placeholder="you@example.com">
    <label for="return-item">Item</label>
    <select id="return-item">
      ${state.products.map((p) => `<option value="${escapeHtml(p.id)}">${p.emoji} ${escapeHtml(p.name)} — ${money.format(p.price)}</option>`).join('')}
    </select>
    <label for="return-reason">Reason for return</label>
    <textarea id="return-reason" rows="3" maxlength="500" placeholder="It looked at me funny..."></textarea>
    <p class="error-text" id="return-error"></p>
    <div class="wizard-actions">
      <button class="primary-button" type="button" id="return-next-1">Continue to Pointless Checks</button>
    </div>`;

  $('#return-next-1').addEventListener('click', () => {
    const orderId = $('#return-order').value.trim();
    const email = $('#return-email').value.trim();
    const reason = $('#return-reason').value.trim();
    if (!orderId || !email || !reason) {
      $('#return-error').textContent = 'All fields are required. The tribunal is very serious about paperwork.';
      return;
    }
    state.returnDraft = {
      orderId,
      email,
      reason,
      itemId: $('#return-item').value
    };
    renderReturnChecks();
  });
}

function wizardDots(active) {
  return `<div class="wizard-progress">${[1, 2, 3, 4]
    .map((step) => `<div class="dot ${step < active ? 'done' : step === active ? 'active' : ''}"></div>`)
    .join('')}</div>`;
}

function renderReturnChecks() {
  const wizard = $('#returns-wizard');
  wizard.innerHTML = `
    ${wizardDots(2)}
    <h3>Step 2 of 4: Pointless checks</h3>
    <p>These checks are mandatory. They do not affect the decision. Nothing does.</p>
    <label class="check-row"><input type="checkbox" id="check-haunted"><span>I confirm the item is not haunted, cursed, or emotionally attached to me.</span></label>
    <label for="moon-phase">Moon phase at time of purchase</label>
    <select id="moon-phase">
      <option value="">Select a moon phase</option>
      <option>New moon</option>
      <option>Waxing crescent</option>
      <option>Full moon</option>
      <option>Waning gibbous</option>
      <option>Yes</option>
    </select>
    <label for="sadder-order">Type your order ID again, but sadder</label>
    <input id="sadder-order" type="text" maxlength="80" placeholder="CC-... (with feeling)">
    <label class="check-row"><input type="checkbox" id="check-policy"><span>I have read the 400-page return policy (we have not written it, but I have read it).</span></label>
    <label class="check-row"><input type="checkbox" id="check-aura"><span>I have uploaded a photo of the item's aura.</span></label>
    <button class="secondary-button" type="button" id="aura-button">Upload Aura (simulated)</button>
    <span id="aura-status" class="fine-print"> No aura uploaded.</span>
    <p class="error-text" id="return-error"></p>
    <div class="wizard-actions">
      <button class="secondary-button" type="button" id="return-back-2">Back</button>
      <button class="primary-button" type="button" id="return-next-2">Enter the Waiting Room</button>
    </div>`;

  $('#aura-button').addEventListener('click', () => {
    $('#check-aura').checked = true;
    $('#aura-status').textContent = ' Aura received: beige.';
    toast('Aura uploaded. It is beige.');
  });
  $('#return-back-2').addEventListener('click', renderReturnsWizard);
  $('#return-next-2').addEventListener('click', () => {
    const valid =
      $('#check-haunted').checked &&
      $('#check-policy').checked &&
      $('#check-aura').checked &&
      $('#moon-phase').value &&
      $('#sadder-order').value.trim();
    if (!valid) {
      $('#return-error').textContent = 'Every pointless check is required. We do not make the rules. Actually, we do.';
      return;
    }
    state.returnDraft.checks = {
      notHaunted: true,
      moonPhase: $('#moon-phase').value,
      sadderOrderId: $('#sadder-order').value.trim(),
      readPolicy: true,
      aura: 'beige'
    };
    renderWaitingRoom();
  });
}

function renderWaitingRoom() {
  const wizard = $('#returns-wizard');
  let seconds = 5;
  wizard.innerHTML = `
    ${wizardDots(3)}
    <h3>Step 3 of 4: The waiting room</h3>
    <div class="waiting-room">
      <p>Your return is important to us. Please wait while we pretend to verify it.</p>
      <div class="big-number" id="waiting-count">${seconds}</div>
      <div class="reverse-progress"><div id="waiting-bar"></div></div>
      <p>Queue position: <strong>4,821</strong> (it is not moving)</p>
      <p class="fine-print">The progress bar goes backwards. This is not a bug. It is a lifestyle.</p>
      <button class="primary-button" type="button" id="return-submit" disabled>Submit to the Tribunal</button>
    </div>`;

  const timer = setInterval(() => {
    seconds -= 1;
    const count = $('#waiting-count');
    const bar = $('#waiting-bar');
    if (!count || !bar) {
      clearInterval(timer);
      return;
    }
    count.textContent = String(Math.max(0, seconds));
    bar.style.width = `${Math.max(0, seconds) * 20}%`;
    if (seconds <= 0) {
      clearInterval(timer);
      const button = $('#return-submit');
      button.disabled = false;
      button.textContent = 'Submit to the Tribunal';
      button.addEventListener('click', startReturn);
    }
  }, 1000);
}

async function startReturn() {
  const draft = state.returnDraft;
  if (!draft) return;
  state.returnSession += 1;
  const session = state.returnSession;

  $('#returns-wizard').innerHTML = `
    ${wizardDots(4)}
    <h3>Step 4 of 4: The tribunal deliberates</h3>
    <ul class="progress-list" id="return-progress">
      <li class="progress-step active"><span class="marker">⏳</span>Contacting the chaos engine...</li>
    </ul>
    <p class="fine-print">Every return reaches a decision. This is the one promise we keep.</p>`;

  try {
    const result = await api('/api/returns', {
      method: 'POST',
      body: JSON.stringify({
        orderId: draft.orderId,
        email: draft.email,
        itemId: draft.itemId,
        reason: draft.reason,
        checks: draft.checks
      })
    });
    pollReturn(result.workflowId, session);
  } catch (err) {
    $('#returns-wizard').innerHTML = `
      ${wizardDots(4)}
      <h3>The tribunal is unavailable</h3>
      <p>${escapeHtml(err.message)}</p>
      <button class="primary-button" type="button" id="return-retry">Try Again</button>`;
    $('#return-retry').addEventListener('click', startReturn);
  }
}

async function pollReturn(workflowId, session) {
  if (session !== state.returnSession) return;
  try {
    const data = await api(`/api/returns/${workflowId}`);
    if (session !== state.returnSession) return;
    updateProgress(data.steps || [], 'return-progress');
    if (data.status === 'COMPLETED' && data.output) {
      showDecision(data.output);
      return;
    }
    if (data.status === 'FAILED') {
      $('#returns-wizard').innerHTML = `
        ${wizardDots(4)}
        <h3>The tribunal is deadlocked</h3>
        <p>Conductor reported ${escapeHtml(data.conductorStatus)}. This should be impossible.</p>
        <button class="primary-button" type="button" id="return-retry">Try Again</button>`;
      $('#return-retry').addEventListener('click', startReturn);
      return;
    }
  } catch (err) {
    // Keep polling; the tribunal is merely dramatic.
  }
  setTimeout(() => pollReturn(workflowId, session), 800);
}

function showDecision(output) {
  const approved = String(output.decision || '').startsWith('APPROVED');
  $('#returns-wizard').innerHTML = `
    ${wizardDots(4)}
    <div class="decision-card">
      <h3>Final Decision</h3>
      <div class="decision-stamp ${approved ? 'approved' : 'denied'}">${escapeHtml(output.label)}</div>
      <p>${escapeHtml(output.message)}</p>
      <div class="decision-detail">
        <div><strong>Return:</strong> ${escapeHtml(output.returnId)}</div>
        <div><strong>Order:</strong> ${escapeHtml(output.orderId)}</div>
        <div><strong>Item:</strong> ${escapeHtml(output.item)}</div>
        <div><strong>Chaos roll:</strong> ${escapeHtml(output.chaosRoll)} / 99</div>
        <div><strong>Tribunal:</strong> ${escapeHtml(output.tribunal)}</div>
        ${Number(output.refundAmount) > 0 ? `<div><strong>Refund:</strong> ${money.format(Number(output.refundAmount))}</div>` : ''}
        ${Number(output.storeCredit) > 0 ? `<div><strong>Chaos Coins:</strong> ${money.format(Number(output.storeCredit))}</div>` : ''}
        <div><strong>Appeal:</strong> ${escapeHtml(output.appeal)}</div>
      </div>
      <button class="primary-button" type="button" id="another-return">File Another Return</button>
    </div>`;
  $('#another-return').addEventListener('click', renderReturnsWizard);
}

function bindEvents() {
  $('#product-grid').addEventListener('click', (event) => {
    const add = event.target.closest('[data-add]');
    if (add) {
      addToCart(add.dataset.add);
      return;
    }
    const reviews = event.target.closest('[data-reviews]');
    if (reviews) openReviews(reviews.dataset.reviews);
  });

  $('#cart-button').addEventListener('click', openCart);
  $('#close-cart').addEventListener('click', closeCart);
  $('#cart-overlay').addEventListener('click', closeCart);
  $('#checkout-button').addEventListener('click', openCheckout);

  $('#cart-items').addEventListener('click', (event) => {
    const qty = event.target.closest('[data-qty]');
    if (qty) {
      changeQty(qty.dataset.qty, Number(qty.dataset.delta));
      return;
    }
    const remove = event.target.closest('[data-remove]');
    if (remove) removeFromCart(remove.dataset.remove);
  });

  $all('[data-close]').forEach((button) => {
    button.addEventListener('click', () => {
      const modal = document.getElementById(button.dataset.close);
      if (modal) modal.close();
    });
  });

  $('#checkout-modal').addEventListener('close', () => {
    state.checkoutSession += 1;
  });

  $('#logo').addEventListener('click', () => {
    const logo = $('#logo');
    logo.classList.remove('spin');
    void logo.offsetWidth;
    logo.classList.add('spin');
    toast('Please do not click the logo. It has been through enough.');
  });

  $all('.star-button').forEach((button) => {
    const rating = Number(button.dataset.rating);
    if (rating === 1) {
      button.addEventListener('pointerenter', dodgeOneStar);
      button.addEventListener('click', (event) => {
        if (!state.dodgeTired) {
          event.preventDefault();
          dodgeOneStar();
          return;
        }
        selectRating(1);
      });
    } else {
      button.addEventListener('click', () => selectRating(rating));
    }
  });

  $('#submit-review').addEventListener('click', submitReview);
}

function startSaleTimer() {
  let remaining = 300;
  setInterval(() => {
    remaining -= 1;
    if (remaining < 0) remaining = 300;
    const minutes = String(Math.floor(remaining / 60)).padStart(2, '0');
    const seconds = String(remaining % 60).padStart(2, '0');
    const element = $('#sale-timer');
    if (element) element.textContent = `${minutes}:${seconds}`;
  }, 1000);
}

async function init() {
  bindEvents();
  renderCart();
  renderReturnsWizard();
  startSaleTimer();
  setInterval(updateViewers, 2500);

  try {
    const data = await api('/api/products');
    state.products = data.products || [];
    renderProducts();
    renderCart();
    renderReturnsWizard();
    updateViewers();
  } catch (err) {
    $('#product-grid').innerHTML = `
      <div class="wizard">
        <h3>The store is temporarily out of products</h3>
        <p>${escapeHtml(err.message)}</p>
        <button class="primary-button" type="button" id="retry-products">Retry</button>
      </div>`;
    $('#retry-products').addEventListener('click', () => window.location.reload());
  }
}

init();