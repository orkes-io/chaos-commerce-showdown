(function () {
  'use strict';

  const config = window.CHAOS_CONFIG || {};
  const apiBase = String(config.apiBase || '').replace(/\/+$/, '');
  const demoOrderId = config.demoOrderId || 'DEMO-ORDER-666';
  const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

  const state = {
    products: [],
    cart: loadCart(),
    reviewFilter: 'all',
    selectedRating: 0,
    dodgeCount: 0,
    return: freshReturnState()
  };

  function freshReturnState() {
    return {
      step: 1,
      orderId: localStorage.getItem('chaos-last-order') || '',
      reason: '',
      duck: 'it depends',
      regretCode: '',
      apology: '',
      photoName: '',
      remorse: 73,
      performanceArt: false,
      submitting: false,
      result: null,
      error: ''
    };
  }

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function escapeHtml(value) {
    return String(value === undefined || value === null ? '' : value).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function loadCart() {
    try {
      const parsed = JSON.parse(localStorage.getItem('chaos-cart-v1') || '[]');
      return Array.isArray(parsed) ? parsed.filter((item) => item && item.productId).slice(0, 50) : [];
    } catch (_) {
      return [];
    }
  }

  function saveCart() {
    localStorage.setItem('chaos-cart-v1', JSON.stringify(state.cart));
  }

  function toast(message) {
    const region = $('#toast-region');
    const node = document.createElement('div');
    node.className = 'toast';
    node.textContent = message;
    region.appendChild(node);
    setTimeout(() => node.remove(), 4200);
  }

  async function api(path, options = {}) {
    const response = await fetch(`${apiBase}${path}`, {
      method: options.method || 'GET',
      headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || `Request failed (${response.status})`);
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  }

  async function postWithRetry(path, body, attempts = 3) {
    let lastError;
    for (let i = 0; i < attempts; i++) {
      try {
        return await api(path, { method: 'POST', body });
      } catch (err) {
        lastError = err;
        if (i < attempts - 1) await new Promise((resolve) => setTimeout(resolve, 500 * (i + 1)));
      }
    }
    throw lastError;
  }

  function stars(rating) {
    const full = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
    return '★'.repeat(full) + '☆'.repeat(5 - full);
  }

  // ------------------------------ Products ------------------------------

  async function loadProducts() {
    const grid = $('#product-grid');
    try {
      const data = await api('/api/products');
      state.products = data.products || [];
      renderProducts();
      renderReviewWall();
    } catch (err) {
      grid.innerHTML = `<div class="empty-cart">The inventory is hiding from us. <button class="inline-action" id="retry-products" type="button">Try again</button></div>`;
      $('#retry-products').addEventListener('click', loadProducts);
    }
  }

  function renderProducts() {
    const grid = $('#product-grid');
    if (!state.products.length) {
      grid.innerHTML = '<p class="loading">No products. Gary has finally sold everything.</p>';
      return;
    }
    grid.innerHTML = state.products.map((product) => `
      <article class="product-card" data-product="${escapeHtml(product.id)}">
        <span class="product-badge">${escapeHtml(product.badge)}</span>
        <div class="product-emoji" aria-hidden="true">${escapeHtml(product.emoji)}</div>
        <h3>${escapeHtml(product.name)}</h3>
        <p class="product-tagline">${escapeHtml(product.tagline)}</p>
        <div class="product-rating"><span class="stars">${stars(product.displayRating)}</span> ${Number(product.displayRating).toFixed(1)} <span>(${Number(product.reviewCount).toLocaleString()} feelings)</span></div>
        <div class="product-price">
          <strong>${money.format(product.price)}</strong>
          <s>${money.format(product.compareAt)}</s>
        </div>
        <p class="product-shipping">🚚 ${escapeHtml(product.shippingNote)}</p>
        <div class="product-actions">
          <button class="button button-primary" type="button" data-add="${escapeHtml(product.id)}">Add to regret</button>
          <button class="read-reviews" type="button" data-reviews="${escapeHtml(product.id)}">Reviews</button>
        </div>
      </article>
    `).join('');
  }

  $('#product-grid').addEventListener('click', (event) => {
    const add = event.target.closest('[data-add]');
    if (add) addToCart(add.getAttribute('data-add'));
    const reviews = event.target.closest('[data-reviews]');
    if (reviews) openReviewDialog(reviews.getAttribute('data-reviews'));
  });

  // ------------------------------ Cart ------------------------------

  function addToCart(productId) {
    const product = state.products.find((p) => p.id === productId);
    if (!product) return;
    const existing = state.cart.find((item) => item.productId === productId);
    if (existing) {
      existing.qty = Math.min(99, existing.qty + 1);
    } else {
      state.cart.push({ productId: product.id, name: product.name, price: product.price, qty: 1, emoji: product.emoji });
    }
    saveCart();
    renderCart();
    toast(`${product.name} added. Your future self is already disappointed.`);
  }

  function cartSubtotal() {
    return state.cart.reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.qty) || 0), 0);
  }

  function renderCart() {
    const count = state.cart.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
    $('#cart-count').textContent = String(count);
    $('#cart-subtotal').textContent = money.format(cartSubtotal());
    const container = $('#cart-items');
    if (!state.cart.length) {
      container.innerHTML = '<p class="empty-cart">Your cart is empty. A rare moment of financial clarity.</p>';
      return;
    }
    container.innerHTML = state.cart.map((item) => `
      <div class="cart-item" data-cart-item="${escapeHtml(item.productId)}">
        <span class="item-emoji" aria-hidden="true">${escapeHtml(item.emoji || '📦')}</span>
        <div>
          <h4>${escapeHtml(item.name)}</h4>
          <span class="item-price">${money.format(item.price)}</span>
          <div class="qty-controls">
            <button type="button" data-qty="-1" aria-label="Decrease quantity">−</button>
            <strong>${item.qty}</strong>
            <button type="button" data-qty="1" aria-label="Increase quantity">+</button>
            <button class="remove-item" type="button" data-remove>Remove</button>
          </div>
        </div>
        <strong>${money.format(item.price * item.qty)}</strong>
      </div>
    `).join('');
  }

  $('#cart-items').addEventListener('click', (event) => {
    const row = event.target.closest('[data-cart-item]');
    if (!row) return;
    const item = state.cart.find((entry) => entry.productId === row.getAttribute('data-cart-item'));
    if (!item) return;
    const qtyButton = event.target.closest('[data-qty]');
    if (qtyButton) {
      item.qty += Number(qtyButton.getAttribute('data-qty'));
      if (item.qty < 1) state.cart = state.cart.filter((entry) => entry !== item);
      if (item.qty > 99) item.qty = 99;
    }
    if (event.target.closest('[data-remove]')) {
      state.cart = state.cart.filter((entry) => entry !== item);
    }
    saveCart();
    renderCart();
  });

  function openCart() {
    $('#cart-overlay').hidden = false;
    $('#cart-drawer').classList.add('open');
    $('#cart-drawer').setAttribute('aria-hidden', 'false');
  }

  function closeCart() {
    $('#cart-overlay').hidden = true;
    $('#cart-drawer').classList.remove('open');
    $('#cart-drawer').setAttribute('aria-hidden', 'true');
  }

  $('#cart-button').addEventListener('click', openCart);
  $('#cart-close').addEventListener('click', closeCart);
  $('#cart-overlay').addEventListener('click', closeCart);

  // ------------------------------ Checkout ------------------------------

  $('#checkout-button').addEventListener('click', () => {
    if (!state.cart.length) {
      toast('Your cart is empty. Even Chaos Commerce cannot charge you for nothing. Yet.');
      return;
    }
    closeCart();
    renderCheckoutForm();
    $('#checkout-dialog').showModal();
  });

  function orderSummaryHtml() {
    const lines = state.cart.map((item) => `
      <div class="line"><span>${escapeHtml(item.name)} × ${item.qty}</span><span>${money.format(item.price * item.qty)}</span></div>
    `).join('');
    return `<div class="order-summary">${lines}
      <div class="line"><span>Subtotal</span<span>${money.format(cartSubtotal())}</span></div>
      <div class="line"><span>Fees</span><span>Calculated at checkout (brace yourself)</span></div>
    </div>`;
  }

  function renderCheckoutForm() {
    state.selectedRating = 0;
    $('#checkout-content').innerHTML = `
      ${orderSummaryHtml()}
      <form id="checkout-form">
        <div class="field-row">
          <label class="field">Name
            <input name="name" required autocomplete="name" placeholder="Regretter McRegretface">
          </label>
          <label class="field">Email
            <input name="email" type="email" required autocomplete="email" placeholder="you@example.com">
          </label>
        </div>
        <label class="field">Shipping address
          <input name="address" required autocomplete="street-address" placeholder="123 Bad Decision Lane">
        </label>
        <div class="field-row">
          <label class="field">City
            <input name="city" required autocomplete="address-level2" placeholder="Regretsville">
          </label>
          <label class="field">Postal code
            <input name="zip" required autocomplete="postal-code" placeholder="00000">
          </label>
        </div>
        <div class="field-row">
          <label class="field">Payment method
            <select name="paymentMethod">
              <option>Imaginary Card</option>
              <option>Store Credit (declined)</option>
              <option>Exposure</option>
              <option>Left-handed smoke signals</option>
            </select>
          </label>
          <label class="field">Card number
            <input name="card" inputmode="numeric" value="4242 4242 4242 4242" aria-describedby="card-note">
          </label>
        </div>
        <p id="card-note" class="tiny">Any numbers work. We are not a real store, but the checkout is a real Conductor workflow.</p>
        <div class="wizard-actions">
          <button class="button button-ghost" type="button" data-close="checkout-dialog">Keep regretting</button>
          <button class="button button-primary" type="submit" id="place-order">Place order · ${money.format(cartSubtotal())} + fees</button>
        </div>
      </form>
    `;
    $('#checkout-form').addEventListener('submit', submitCheckout);
  }

  async function submitCheckout(event) {
    event.preventDefault();
    const form = event.target;
    const submit = $('#place-order');
    submit.disabled = true;
    const formData = new FormData(form);
    const customer = {
      name: String(formData.get('name') || ''),
      email: String(formData.get('email') || ''),
      address: String(formData.get('address') || ''),
      city: String(formData.get('city') || ''),
      zip: String(formData.get('zip') || '')
    };
    const messages = [
      'Bribing the payment processor…',
      'Converting your money into store credit…',
      'Asking Conductor nicely…',
      'Teaching the warehouse to read…',
      'Polishing your regret…'
    ];
    let index = 0;
    $('#checkout-content').innerHTML = `<div class="checkout-progress"><span class="spinner">🌀</span><h3>Completing checkout</h3><p id="checkout-progress-text">${messages[0]}</p><p class="tiny">This always completes. Our products cannot say the same.</p></div>`;
    const timer = setInterval(() => {
      index = (index + 1) % messages.length;
      const node = $('#checkout-progress-text');
      if (node) node.textContent = messages[index];
    }, 900);

    try {
      const data = await postWithRetry('/api/checkout', {
        cart: state.cart,
        customer,
        paymentMethod: String(formData.get('paymentMethod') || 'Imaginary Card')
      });
      clearInterval(timer);
      state.cart = [];
      saveCart();
      renderCart();
      localStorage.setItem('chaos-last-order', data.order.orderId);
      renderOrderConfirmation(data);
    } catch (err) {
      clearInterval(timer);
      $('#checkout-content').innerHTML = `
        <div class="checkout-progress">
          <span class="spinner">🧱</span>
          <h3>Checkout hit a brick wall</h3>
          <p>${escapeHtml(err.message)}</p>
          <p>The wall is load-bearing. Please try again.</p>
          <button class="button button-primary" id="retry-checkout" type="button">Retry checkout</button>
        </div>`;
      $('#retry-checkout').addEventListener('click', renderCheckoutForm);
    }
  }

  function renderOrderConfirmation(data) {
    const order = data.order;
    const feeLines = (order.fees && Array.isArray(order.fees.lines) ? order.fees.lines : [])
      .filter((line) => Number(line.amount) !== 0)
      .map((line) => `<div class="line"><span>${escapeHtml(line.label)}</span><span>${money.format(line.amount)}</span></div>`)
      .join('');
    $('#checkout-content').innerHTML = `
      <div class="order-confirmation">
        <span class="big-check">✅</span>
        <h3>Order confirmed. Allegedly.</h3>
        <p>Order <strong>${escapeHtml(order.orderId)}</strong> · ${money.format(order.total)}</p>
        <p>${escapeHtml(order.message || '')}</p>
        <div class="order-summary">
          <div class="line"><span>Subtotal</span><span>${money.format(order.subtotal)}</span></div>
          ${feeLines}
          <div class="line total"><span>Total</span><span>${money.format(order.total)}</span></div>
        </div>
        <div class="confirmation-grid">
          <div><strong>Payment</strong>${escapeHtml(order.payment ? order.payment.status : 'APPROVED')}<br>${escapeHtml(order.payment ? order.payment.authCode : '')}<br><small>${escapeHtml(order.payment ? order.payment.message : '')}</small></div>
          <div><strong>Delivery</strong>${escapeHtml(order.delivery ? order.delivery.estimate : 'Eventually')}<br>${escapeHtml(order.delivery ? order.delivery.carrier : '')}<br><small>${escapeHtml(order.delivery ? order.delivery.trackingNumber : '')}</small></div>
        </div>
        <p class="workflow-link">Conductor workflow: ${escapeHtml(data.workflowStatus)} ${data.workflowUrl ? `· <a href="${escapeHtml(data.workflowUrl)}" target="_blank" rel="noreferrer">view execution</a>` : ''}</p>
        <div class="wizard-actions">
          <button class="button button-ghost" type="button" data-close="checkout-dialog">Continue shopping</button>
          <button class="button button-primary" type="button" id="return-this-order">Return this immediately</button>
        </div>
      </div>`;
    $('#return-this-order').addEventListener('click', () => {
      state.return = freshReturnState();
      state.return.orderId = order.orderId;
      $('#checkout-dialog').close();
      renderReturns();
      document.getElementById('returns').scrollIntoView({ behavior: 'smooth' });
    });
  }

  document.addEventListener('click', (event) => {
    const closer = event.target.closest('[data-close]');
    if (closer) {
      const dialog = document.getElementById(closer.getAttribute('data-close'));
      if (dialog && dialog.open) dialog.close();
    }
  });

  // ------------------------------ Returns gauntlet ------------------------------

  const returnsApp = $('#returns-app');

  function progressHtml(step) {
    return `<div class="wizard-progress" aria-label="Step ${step} of 4">${[1, 2, 3, 4].map((n) =>
      `<span class="${n < step ? 'done' : n === step ? 'current' : ''}"></span>`
    ).join('')}</div>`;
  }

  function renderReturns() {
    const r = state.return;
    if (r.step === 1) {
      returnsApp.innerHTML = `${progressHtml(1)}<div class="wizard-step">
        <h3>Step 1: Identify the mistake</h3>
        <p>Enter the order you regret. If you do not have one, use our demo order. It is our most reliable product.</p>
        <label class="field">Order ID
          <input id="return-order-id" value="${escapeHtml(r.orderId)}" placeholder="CC-... or ${demoOrderId}">
        </label>
        <button class="inline-action" id="use-demo-order" type="button">Use demo order ${demoOrderId}</button>
        <label class="field">Why are you returning it?
          <textarea id="return-reason" placeholder="It looked at me funny…">${escapeHtml(r.reason)}</textarea>
        </label>
        <div class="wizard-actions"><span></span><button class="button button-primary" id="return-next-1" type="button">Continue to pointless checks →</button></div>
      </div>`;
      $('#use-demo-order').addEventListener('click', () => {
        r.orderId = demoOrderId;
        $('#return-order-id').value = demoOrderId;
        toast('Demo order loaded. It contains one waterproof sponge and zero regrets.');
      });
      $('#return-next-1').addEventListener('click', () => {
        r.orderId = $('#return-order-id').value.trim();
        r.reason = $('#return-reason').value.trim();
        if (!r.orderId) {
          toast('The Bureau requires an order ID. Any order ID. We are not proud.');
          return;
        }
        r.step = 2;
        renderReturns();
      });
    } else if (r.step === 2) {
      returnsApp.innerHTML = `${progressHtml(2)}<div class="wizard-step">
        <h3>Step 2: Duck-weight and regret verification</h3>
        <p>These checks are mandatory. We do not know why either.</p>
        <strong>Is the item heavier than a duck?</strong>
        <div class="radio-row" id="duck-options">
          ${['yes', 'no', 'it depends'].map((value) => `<label><input type="radio" name="duck" value="${value}" ${r.duck === value ? 'checked' : ''}> ${value}</label>`).join('')}
        </div>
        <label class="field">12-digit Regret Authorization Code
          <input id="regret-code" inputmode="numeric" maxlength="12" value="${escapeHtml(r.regretCode)}" placeholder="000000000000">
        </label>
        <button class="inline-action" id="generate-regret" type="button">Generate a code (we will not check it)</button>
        <label class="field">Describe the item's apology
          <textarea id="apology" placeholder="It said sorry, but its heart wasn't in it…">${escapeHtml(r.apology)}</textarea>
        </label>
        <div class="wizard-actions"><button class="button button-ghost" id="return-back-2" type="button">← Back</button><button class="button button-primary" id="return-next-2" type="button">Continue to evidence →</button></div>
      </div>`;
      $('#generate-regret').addEventListener('click', () => {
        r.regretCode = generateRegretCode();
        $('#regret-code').value = r.regretCode;
        toast('A fresh regret code, hot off the spreadsheet.');
      });
      $('#return-back-2').addEventListener('click', () => { r.step = 1; renderReturns(); });
      $('#return-next-2').addEventListener('click', () => {
        const selected = document.querySelector('input[name="duck"]:checked');
        r.duck = selected ? selected.value : 'it depends';
        r.regretCode = $('#regret-code').value.replace(/[^0-9]/g, '');
        r.apology = $('#apology').value.trim();
        if (r.regretCode.length !== 12) {
          r.regretCode = generateRegretCode();
          toast('Invalid code. We invented a better one for you.');
        }
        r.step = 3;
        renderReturns();
      });
    } else if (r.step === 3) {
      returnsApp.innerHTML = `${progressHtml(3)}<div class="wizard-step">
        <h3>Step 3: Evidence and remorse</h3>
        <p>Upload a photo of the item looking sorry. We do not upload it anywhere; we just judge the filename.</p>
        <label class="field">Photo evidence
          <input id="return-photo" type="file" accept="image/*">
        </label>
        <div class="stock-photo">
          <span class="stock-emoji" aria-hidden="true">🍞</span>
          <div><strong>No camera? No problem.</strong><br><button class="inline-action" id="stock-photo" type="button">Use our stock photo of a sorry toaster</button><br><small id="photo-name">${escapeHtml(r.photoName || 'No evidence selected')}</small></div>
        </div>
        <label class="field">How sorry are you? <span class="remorse-output" id="remorse-output">${r.remorse}%</span>
          <input id="remorse" type="range" min="0" max="100" value="${r.remorse}">
        </label>
        <label class="radio-row"><input id="performance-art" type="checkbox" ${r.performanceArt ? 'checked' : ''}> I certify this return is not performance art</label>
        <div class="wizard-actions"><button class="button button-ghost" id="return-back-3" type="button">← Back</button><button class="button button-primary" id="return-next-3" type="button">Review the paperwork →</button></div>
      </div>`;
      $('#return-photo').addEventListener('change', (event) => {
        const file = event.target.files && event.target.files[0];
        if (file) {
          r.photoName = file.name;
          $('#photo-name').textContent = `${file.name} (judged locally, not uploaded)`;
        }
      });
      $('#stock-photo').addEventListener('click', () => {
        r.photoName = 'stock_photo_of_a_sorry_toaster.jpg';
        $('#photo-name').textContent = 'stock_photo_of_a_sorry_toaster.jpg (an excellent choice)';
        toast('The toaster has been notified of its role in your return.');
      });
      $('#remorse').addEventListener('input', (event) => {
        r.remorse = Number(event.target.value);
        $('#remorse-output').textContent = `${r.remorse}%`;
      });
      $('#return-back-3').addEventListener('click', () => { r.step = 2; renderReturns(); });
      $('#return-next-3').addEventListener('click', () => {
        r.remorse = Number($('#remorse').value);
        r.performanceArt = $('#performance-art').checked;
        r.step = 4;
        renderReturns();
      });
    } else if (r.step === 4) {
      if (r.submitting) {
        returnsApp.innerHTML = `<div class="checkout-progress"><span class="spinner">🗂️</span><h3>The Bureau is deliberating</h3><p id="return-progress-text">Stamping form R-63 in triplicate…</p><p class="tiny">Every return reaches a decision. Even this one. Especially this one.</p></div>`;
        return;
      }
      returnsApp.innerHTML = `${progressHtml(4)}<div class="wizard-step">
        <h3>Step 4: Final paperwork review</h3>
        <p>Please confirm the following statements are emotionally accurate.</p>
        <div class="check-list">
          <div class="check-item"><strong>Order</strong>${escapeHtml(r.orderId)} · ${escapeHtml(r.reason || 'No reason given')}</div>
          <div class="check-item"><strong>Duck-weight answer</strong>${escapeHtml(r.duck)}</div>
          <div class="check-item"><strong>Regret code</strong><code>${escapeHtml(r.regretCode)}</code></div>
          <div class="check-item"><strong>Evidence</strong>${escapeHtml(r.photoName || 'stock_photo_of_a_sorry_toaster.jpg')}</div>
          <div class="check-item"><strong>Remorse</strong>${r.remorse}% (minimum 12%) · Performance art: ${r.performanceArt ? 'no' : 'possibly'}</div>
        </div>
        ${r.error ? `<p class="dodge-note">${escapeHtml(r.error)}</p>` : ''}
        <div class="wizard-actions"><button class="button button-ghost" id="return-back-4" type="button">← Back</button><button class="button button-primary" id="submit-return" type="button">Submit to the Bureau →</button></div>
      </div>`;
      $('#return-back-4').addEventListener('click', () => { r.step = 3; renderReturns(); });
      $('#submit-return').addEventListener('click', submitReturn);
    } else if (r.step === 5 && r.result) {
      renderReturnDecision();
    }
  }

  function generateRegretCode() {
    let code = '';
    for (let i = 0; i < 12; i++) code += Math.floor(Math.random() * 10);
    return code;
  }

  async function submitReturn() {
    const r = state.return;
    r.submitting = true;
    r.error = '';
    renderReturns();
    const messages = [
      'Stamping form R-63 in triplicate…',
      'Weighing a duck for calibration…',
      'Locating the order behind the invoices…',
      'Asking Conductor to make a decision…',
      'Printing certificate on artisanal paper…'
    ];
    let index = 0;
    const timer = setInterval(() => {
      index = (index + 1) % messages.length;
      const node = $('#return-progress-text');
      if (node) node.textContent = messages[index];
    }, 800);

    try {
      const data = await postWithRetry('/api/returns', {
        orderId: r.orderId,
        reason: r.reason,
        answers: {
          duck: r.duck,
          regretCode: r.regretCode,
          photoName: r.photoName,
          remorse: r.remorse,
          performanceArt: r.performanceArt,
          apology: r.apology
        }
      });
      clearInterval(timer);
      r.submitting = false;
      r.result = data;
      r.step = 5;
      renderReturns();
    } catch (err) {
      clearInterval(timer);
      r.submitting = false;
      r.error = `The Bureau dropped your paperwork: ${err.message}. Your return still deserves a decision; try again.`;
      renderReturns();
    }
  }

  function renderReturnDecision() {
    const data = state.return.result;
    const record = data.return;
    const decision = record.decision || {};
    const checks = record.checks || {};
    const checkHtml = Object.keys(checks).map((key) => {
      const check = checks[key] || {};
      return `<div class="check-item"><strong>${escapeHtml(check.check || key)} · ${escapeHtml(check.status || 'DONE')}</strong><small>${escapeHtml(check.note || '')}</small></div>`;
    }).join('');
    returnsApp.innerHTML = `<div class="wizard-step">
      <div class="decision-card">
        <span class="certificate">${escapeHtml(decision.certificate || 'CERTIFICATE OF FINALITY')}</span>
        <h3>${escapeHtml(decision.title || 'Decision reached')}</h3>
        <span class="decision-code">${escapeHtml(record.decisionCode)}</span>
        <p>${escapeHtml(decision.message || '')}</p>
        <div class="decision-amounts">
          <div>Refund<strong>${money.format(decision.refundAmount || 0)}</strong></div>
          <div>Store credit<strong>${money.format(decision.storeCredit || 0)}</strong></div>
        </div>
        <p><strong>Next steps:</strong> ${escapeHtml(decision.nextSteps || 'Await further instructions by owl.')}</p>
        <p><small>${escapeHtml(decision.paperwork || '')} · Decided by ${escapeHtml(decision.decidedBy || 'the Bureau')}</small></p>
        <p class="workflow-link">Conductor workflow: ${escapeHtml(data.workflowStatus)} ${data.workflowUrl ? `· <a href="${escapeHtml(data.workflowUrl)}" target="_blank" rel="noreferrer">view execution</a>` : ''}</p>
      </div>
      <h4>Pointless checks completed</h4>
      <div class="check-list">${checkHtml || '<div class="check-item">No checks survived, but a decision did.</div>'}</div>
      <p class="tiny">${escapeHtml(record.finePrint || 'This decision is final. Probably.')}</p>
      <div class="wizard-actions"><span></span><button class="button button-primary" id="another-return" type="button">Return something else</button></div>
    </div>`;
    $('#another-return').addEventListener('click', () => {
      state.return = freshReturnState();
      renderReturns();
    });
  }

  // ------------------------------ Reviews ------------------------------

  function allReviews() {
    const list = [];
    for (const product of state.products) {
      for (const review of product.reviews || []) {
        list.push({ ...review, productId: product.id, productName: product.name });
      }
    }
    return list;
  }

  function renderReviewWall() {
    const filter = state.reviewFilter;
    let reviews = allReviews();
    if (filter !== 'all') reviews = reviews.filter((review) => String(review.rating) === filter);
    reviews = reviews.slice(0, 9);
    const wall = $('#review-wall');
    if (!reviews.length) {
      wall.innerHTML = '<p>No reviews in this category. A miracle.</p>';
      return;
    }
    wall.innerHTML = reviews.map((review) => `
      <article class="review-card">
        <span class="review-stars">${stars(review.rating)}</span>
        <h4>${escapeHtml(review.title)}</h4>
        <p>${escapeHtml(review.body)}</p>
        <footer>${escapeHtml(review.author)} · ${escapeHtml(review.date)}</footer>
        <span class="review-product-tag">${escapeHtml(review.productName)}</span>
      </article>
    `).join('');
  }

  document.querySelectorAll('.filter-button').forEach((button) => {
    button.addEventListener('click', () => {
      document.querySelectorAll('.filter-button').forEach((b) => b.classList.remove('active'));
      button.classList.add('active');
      state.reviewFilter = button.getAttribute('data-filter');
      renderReviewWall();
    });
  });

  function openReviewDialog(productId) {
    const product = state.products.find((p) => p.id === productId);
    if (!product) return;
    state.selectedRating = 0;
    state.dodgeCount = 0;
    $('#review-dialog-title').textContent = `${product.emoji} ${product.name}`;
    renderReviewDialogContent(product);
    $('#review-dialog').showModal();
  }

  function renderReviewDialogContent(product) {
    const reviews = (product.reviews || []).map((review) => `
      <article class="review-card">
        <span class="review-stars">${stars(review.rating)}</span>
        <h4>${escapeHtml(review.title)}</h4>
        <p>${escapeHtml(review.body)}</p>
        <footer>${escapeHtml(review.author)} · ${escapeHtml(review.date)} ${review.verifiedPurchase ? '· verified-ish' : ''}</footer>
      </article>
    `).join('');
    $('#review-dialog-content').innerHTML = `
      <div class="review-list">${reviews || '<p>No reviews yet. Be the first to complain.</p>'}</div>
      <form class="review-form" id="review-form">
        <h3>Write a review</h3>
        <p>Choose a rating. Choose wisely. One of these buttons has commitment issues.</p>
        <div class="star-arena" id="star-arena">
          <button class="star-button" type="button" data-rating="1" id="one-star-button" aria-label="One star">1 ★</button>
          ${[2, 3, 4, 5].map((n) => `<button class="star-button" type="button" data-rating="${n}" aria-label="${n} stars">${n} ★</button>`).join('')}
        </div>
        <p class="dodge-note" id="dodge-note">1★ is available in theory.</p>
        <div class="field-row">
          <label class="field">Your name
            <input name="author" placeholder="Anonymous Regretter">
          </label>
          <label class="field">Review title
            <input name="title" required placeholder="I am furious / I am in love">
          </label>
        </div>
        <label class="field">Your feelings
          <textarea name="body" required placeholder="The product knows what it did…"></textarea>
        </label>
        <button class="button button-primary" type="submit">Publish review</button>
      </form>
    `;

    const arena = $('#star-arena');
    const oneStar = $('#one-star-button');
    ['pointerenter', 'pointerdown', 'click'].forEach((eventName) => {
      oneStar.addEventListener(eventName, dodgeOneStar);
    });
    arena.addEventListener('click', (event) => {
      const button = event.target.closest('[data-rating]');
      if (!button || button.id === 'one-star-button') return;
      state.selectedRating = Number(button.getAttribute('data-rating'));
      arena.querySelectorAll('[data-rating]').forEach((b) => b.classList.toggle('selected', b === button));
    });

    $('#review-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!state.selectedRating) {
        toast('Select a rating. Not the one-star button. It has suffered enough.');
        return;
      }
      const formData = new FormData(event.target);
      try {
        const data = await postWithRetry('/api/reviews', {
          productId: product.id,
          rating: state.selectedRating,
          author: String(formData.get('author') || 'Anonymous Regretter'),
          title: String(formData.get('title') || ''),
          body: String(formData.get('body') || '')
        });
        product.reviews = [data.review, ...(product.reviews || [])];
        product.reviewCount = Number(product.reviewCount || 0) + 1;
        renderProducts();
        renderReviewWall();
        renderReviewDialogContent(product);
        toast(data.message);
      } catch (err) {
        toast(`Review rejected by the brick: ${err.message}`);
      }
    });
  }

  function dodgeOneStar(event) {
    event.preventDefault();
    event.stopPropagation();
    const button = $('#one-star-button');
    const arena = $('#star-arena');
    const note = $('#dodge-note');
    if (!button || !arena) return;
    arena.classList.add('has-dodger');
    button.style.position = 'absolute';
    const pad = 4;
    const maxLeft = Math.max(pad, arena.clientWidth - button.offsetWidth - pad);
    const maxTop = Math.max(pad, arena.clientHeight - button.offsetHeight - pad);
    button.style.left = `${pad + Math.random() * Math.max(1, maxLeft - pad)}px`;
    button.style.top = `${pad + Math.random() * Math.max(1, maxTop - pad)}px`;
    state.dodgeCount += 1;
    const messages = [
      'The one-star button is shy.',
      'It moved. Obviously.',
      'The button has filed a restraining order.',
      'Still no one-star reviews. What a coincidence.',
      'The button is now faster than your cursor.',
      'Gary is laughing at you.',
      'Fine. It will keep doing this forever.'
    ];
    if (note) note.textContent = messages[Math.min(state.dodgeCount - 1, messages.length - 1)];
  }

  // ------------------------------ Nonsense extras ------------------------------

  $('#newsletter-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const note = $('#newsletter-note');
    note.textContent = 'Subscribed. Gary sneezed immediately. Check your spam folder for nothing.';
    toast('Welcome to the newsletter. Unsubscribe link is written in invisible ink.');
    event.target.reset();
  });

  function dismissCookies(message) {
    $('#cookie-banner').style.display = 'none';
    toast(message);
  }
  $('#cookie-accept').addEventListener('click', () => dismissCookies('Cookies accepted. The cookies are now your problem.'));
  $('#cookie-decline').addEventListener('click', () => dismissCookies('Your decline has been interpreted as enthusiastic consent.'));

  const brickReplies = ['...', 'BRICK.', 'The brick is typing. Just kidding.', 'Have you tried our returns process?', 'I am a brick.', 'Your question has been forwarded to a different brick.'];
  let brickIndex = 0;
  $('#brick-toggle').addEventListener('click', () => {
    const panel = $('#brick-panel');
    const toggle = $('#brick-toggle');
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
  });
  $('#brick-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const input = $('#brick-input');
    const text = input.value.trim();
    if (!text) return;
    const messages = $('#brick-messages');
    messages.insertAdjacentHTML('beforeend', `<p class="brick-message user">${escapeHtml(text)}</p>`);
    input.value = '';
    setTimeout(() => {
      messages.insertAdjacentHTML('beforeend', `<p class="brick-message">${escapeHtml(brickReplies[brickIndex % brickReplies.length])}</p>`);
      brickIndex += 1;
      messages.scrollTop = messages.scrollHeight;
    }, 450);
  });

  async function loadStats() {
    try {
      const data = await api('/api/stats');
      $('#stat-regretting').textContent = Number(data.regrettingNow).toLocaleString();
    } catch (_) {
      // The stats are fake anyway.
    }
  }

  function applyConfig() {
    if (config.conductorUi) $('#conductor-link').href = config.conductorUi;
    if (config.storeName) document.title = `${config.storeName} — Regret, Delivered.`;
  }

  applyConfig();
  renderCart();
  renderReturns();
  loadProducts();
  loadStats();
  setInterval(loadStats, 15000);
})();