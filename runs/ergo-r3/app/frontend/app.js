(function () {
  'use strict';

  const API_BASE = String((window.CHAOS_CONFIG && window.CHAOS_CONFIG.apiUrl) || '').replace(/\/+$/, '');
  const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

  const state = {
    products: [],
    reviews: [],
    cart: load('chaos.cart', []),
    lastOrder: load('chaos.lastOrder', null),
    apiOnline: false,
    activeProductId: null,
    selectedRating: 5,
    captcha: new Set(),
    dodgeCount: 0,
    returnStep: 1
  };

  const ADD_TO_CART_QUIPS = [
    'Excellent bad decision.',
    'Your cart is now 12% heavier.',
    'No take-backs. Okay, one take-backs.',
    'A raccoon has approved this choice.',
    'Your bank just felt a disturbance.',
    'This item pairs well with regret.'
  ];

  const DODGE_TAUNTS = [
    'Too slow!',
    'Nope. Try again.',
    'The one-star button has left the chat.',
    'Your cursor is not ready.',
    'This is why we cannot have nice things.',
    'Okay, it is getting tired. Still faster than you.',
    'One star is for people who can catch buttons.'
  ];

  const CHECKOUT_PROGRESS = [
    'Contacting your bank... your bank is laughing...',
    'Adding fees to the fees...',
    'Bribing the fraud houseplant...',
    'Polishing the invoice...',
    'Asking Kevin the pigeon to stand by...',
    'Approving payment out of spite...'
  ];

  const RETURN_PROGRESS = [
    'Measuring box symmetry...',
    'Consulting the moon...',
    'Reading the serial number backwards...',
    'Counting vowels with suspicion...',
    'Biscuit the manager is reviewing...',
    'Stamping form 27-B in invisible ink...'
  ];

  const GARY_REPLIES = [
    'Have you tried our returns process? Neither have we.',
    'I am a real human with a keyboard.',
    'That sounds like a you problem.',
    'Your call is important. Please hold. Forever.',
    'I can offer you a 2% discount on a 400% markup.',
    'Let me transfer you to my manager. *distant dog bark*',
    'Have you tried turning your expectations off and on again?',
    'I have escalated this to the void. The void says hi.',
    'Our records show you are correct, which is awkward for both of us.'
  ];

  function load(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return value === null || value === undefined ? fallback : value;
    } catch (_) {
      return fallback;
    }
  }

  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) { /* ignore */ }
  }

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function $all(selector, root) {
    return Array.from((root || document).querySelectorAll(selector));
  }

  function escapeHTML(value) {
    return String(value === undefined || value === null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  function randomItem(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function toast(message, isError) {
    const container = $('#toast-container');
    const node = document.createElement('div');
    node.className = 'toast' + (isError ? ' error' : '');
    node.textContent = message;
    container.appendChild(node);
    setTimeout(function () { node.remove(); }, 4000);
  }

  async function api(path, options) {
    const opts = options || {};
    const fetchOptions = {
      method: opts.method || 'GET',
      headers: { Accept: 'application/json' }
    };
    if (opts.body !== undefined) {
      fetchOptions.headers['Content-Type'] = 'application/json';
      fetchOptions.body = JSON.stringify(opts.body);
    }
    const response = await fetch(API_BASE + path, fetchOptions);
    const text = await response.text();
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch (_) { data = { error: text }; }
    if (!response.ok) {
      throw new Error(data.error || 'Request failed (' + response.status + ')');
    }
    return data;
  }

  function starString(count) {
    const filled = Math.max(0, Math.min(5, Number(count) || 0));
    return '★'.repeat(filled) + '☆'.repeat(5 - filled);
  }

  function productById(id) {
    return state.products.find(function (product) {
      return product.id === id;
    });
  }

  function cartDetails() {
    return state.cart.map(function (line) {
      const product = productById(line.id);
      return product ? { ...line, product: product } : null;
    }).filter(Boolean);
  }

  function cartSubtotal() {
    return cartDetails().reduce(function (sum, line) {
      return sum + line.product.price * line.qty;
    }, 0);
  }

  async function loadCatalog() {
    try {
      const data = await api('/api/products');
      state.products = data.products || [];
      state.apiOnline = true;
    } catch (_) {
      try {
        const response = await fetch('data/products.json');
        state.products = await response.json();
      } catch (__) {
        state.products = [];
      }
    }

    try {
      const data = await api('/api/reviews');
      state.reviews = data.reviews || [];
    } catch (_) {
      try {
        const response = await fetch('data/reviews.json');
        state.reviews = await response.json();
      } catch (__) {
        state.reviews = [];
      }
    }

    renderProducts();
    renderCart();
  }

  function renderProducts() {
    const grid = $('#product-grid');
    grid.innerHTML = '';

    if (state.products.length === 0) {
      grid.innerHTML = '<p>The shelves are empty. Even for us, this is bad.</p>';
      return;
    }

    for (const product of state.products) {
      const card = document.createElement('article');
      card.className = 'product-card';
      card.innerHTML =
        '<span class="product-badge">' + escapeHTML(product.badge) + '</span>' +
        '<div class="product-emoji" aria-hidden="true">' + escapeHTML(product.emoji) + '</div>' +
        '<h3>' + escapeHTML(product.name) + '</h3>' +
        '<p class="product-tag">' + escapeHTML(product.tag) + '</p>' +
        '<p class="product-description">' + escapeHTML(product.description) + '</p>' +
        '<div class="price-row">' +
          '<span class="price">' + money.format(product.price) + '</span>' +
          '<span class="msrp">value: $0.99</span>' +
          '<span class="markup">MARKUP: YES</span>' +
        '</div>' +
        '<div class="rating">' +
          '<span class="stars" aria-label="' + escapeHTML(product.rating) + ' out of 5 stars">★★★★★</span>' +
          '<span>' + escapeHTML(product.rating) + '</span>' +
          '<button type="button" data-reviews="' + escapeHTML(product.id) + '">(' + Number(product.reviewCount).toLocaleString() + ' reviews)</button>' +
        '</div>' +
        '<p class="stock-note ' + (product.stock <= 3 ? 'low' : '') + '">Only ' + escapeHTML(product.stock) + ' left in the warehouse (the warehouse is a shed)</p>' +
        '<div class="product-actions">' +
          '<button class="btn btn-primary" type="button" data-add="' + escapeHTML(product.id) + '">ADD TO CART</button>' +
        '</div>';
      grid.appendChild(card);
    }
  }

  function addToCart(id) {
    const existing = state.cart.find(function (line) { return line.id === id; });
    if (existing) existing.qty = Math.min(existing.qty + 1, 99);
    else state.cart.push({ id: id, qty: 1 });
    save('chaos.cart', state.cart);
    renderCart();
    toast(randomItem(ADD_TO_CART_QUIPS));
  }

  function changeQuantity(id, delta) {
    const line = state.cart.find(function (item) { return item.id === id; });
    if (!line) return;
    line.qty += delta;
    if (line.qty <= 0) state.cart = state.cart.filter(function (item) { return item.id !== id; });
    if (line.qty > 99) line.qty = 99;
    save('chaos.cart', state.cart);
    renderCart();
  }

  function removeFromCart(id) {
    state.cart = state.cart.filter(function (line) { return line.id !== id; });
    save('chaos.cart', state.cart);
    renderCart();
    toast('Item removed. It will remember this.');
  }

  function renderCart() {
    const lines = cartDetails();
    const count = lines.reduce(function (sum, line) { return sum + line.qty; }, 0);
    $('#cart-count').textContent = String(count);
    $('#cart-subtotal').textContent = money.format(cartSubtotal());
    $('#checkout-button').disabled = lines.length === 0;

    const container = $('#cart-items');
    if (lines.length === 0) {
      container.innerHTML = '<p class="cart-empty">Your cart is empty. Tragic. Fix that.</p>';
      return;
    }

    container.innerHTML = lines.map(function (line) {
      return '<div class="cart-line">' +
        '<span class="cart-line-emoji" aria-hidden="true">' + escapeHTML(line.product.emoji) + '</span>' +
        '<div>' +
          '<h4>' + escapeHTML(line.product.name) + '</h4>' +
          '<div class="qty-controls">' +
            '<button type="button" data-cart-action="dec" data-id="' + escapeHTML(line.id) + '" aria-label="Decrease quantity">−</button>' +
            '<strong>' + line.qty + '</strong>' +
            '<button type="button" data-cart-action="inc" data-id="' + escapeHTML(line.id) + '" aria-label="Increase quantity">+</button>' +
            '<button type="button" class="remove" data-cart-action="remove" data-id="' + escapeHTML(line.id) + '">remove</button>' +
          '</div>' +
        '</div>' +
        '<span class="cart-line-price">' + money.format(line.product.price * line.qty) + '</span>' +
      '</div>';
    }).join('');
  }

  function openCart() {
    renderCart();
    $('#cart-drawer').hidden = false;
    $('#overlay').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeCart() {
    $('#cart-drawer').hidden = true;
    $('#overlay').hidden = true;
    if (!document.querySelector('.modal:not([hidden])')) document.body.style.overflow = '';
  }

  function openModal(selector) {
    $(selector).hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeModal(selector) {
    $(selector).hidden = true;
    if ($('#cart-drawer').hidden && !document.querySelector('.modal:not([hidden])')) {
      document.body.style.overflow = '';
    }
  }

  function startProgress(button, messages, finalLabel) {
    let index = 0;
    button.textContent = messages[0];
    const timer = setInterval(function () {
      index = (index + 1) % messages.length;
      button.textContent = messages[index];
    }, 900);
    return function stop() {
      clearInterval(timer);
      button.textContent = finalLabel;
    };
  }

  function openCheckout() {
    const lines = cartDetails();
    if (lines.length === 0) return;
    closeCart();

    $('#checkout-summary').innerHTML = lines.map(function (line) {
      return '<div class="summary-line"><span>' + escapeHTML(line.product.name) + ' × ' + line.qty + '</span><strong>' + money.format(line.product.price * line.qty) + '</strong></div>';
    }).join('') +
      '<div class="summary-line total"><span>Subtotal (fees at checkout)</span><strong>' + money.format(cartSubtotal()) + '</strong></div>';

    $('#checkout-form-wrap').hidden = false;
    $('#checkout-result').hidden = true;
    const button = $('#place-order');
    button.disabled = false;
    button.textContent = 'PLACE ORDER — ' + money.format(cartSubtotal());
    openModal('#checkout-modal');
  }

  function renderReceipt(receipt) {
    const wrap = $('#checkout-result');
    $('#checkout-form-wrap').hidden = true;
    wrap.hidden = false;

    const lines = (receipt.lines || []).map(function (line) {
      return '<div class="summary-line"><span>' + escapeHTML(line.name) + ' × ' + escapeHTML(line.qty) + '</span><strong>' + money.format(Number(line.lineTotal)) + '</strong></div>';
    }).join('');

    const fees = (receipt.fees || []).map(function (fee) {
      return '<div class="summary-line"><span>' + escapeHTML(fee.name) + '<br><small>' + escapeHTML(fee.note) + '</small></span><strong>' + money.format(Number(fee.amount)) + '</strong></div>';
    }).join('');

    const shipping = receipt.shipping || {};
    const aura = receipt.aura || {};

    wrap.innerHTML =
      '<div class="receipt">' +
        '<span class="receipt-badge">ORDER CONFIRMED</span>' +
        '<h3>Order ' + escapeHTML(receipt.orderId) + '</h3>' +
        '<p>' + escapeHTML(receipt.message) + '</p>' +
        '<div class="receipt-grid">' + lines + '<hr>' + fees +
          '<div class="summary-line total"><span>Total damage</span><strong>' + money.format(Number(receipt.total)) + '</strong></div>' +
        '</div>' +
        '<p>🚚 <strong>' + escapeHTML(shipping.carrier) + '</strong> — ' + escapeHTML(shipping.service) + '<br>' +
        'Tracking: ' + escapeHTML(shipping.trackingNumber) + ' · ETA: ' + escapeHTML(shipping.eta) + '<br>' +
        '<small>' + escapeHTML(shipping.note) + '</small></p>' +
        '<p>Payment: <strong>' + escapeHTML(receipt.paymentStatus) + '</strong> (' + escapeHTML(receipt.paymentAuth) + ')<br>' +
        'Aura check: ' + escapeHTML(aura.aura) + ' — ' + escapeHTML(aura.note) + '</p>' +
        '<p class="fine-print">Estimated delivery: ' + escapeHTML(receipt.estimatedDelivery) + '</p>' +
        '<div class="receipt-actions">' +
          '<button class="btn btn-primary" id="receipt-return" type="button">START A RETURN</button>' +
          '<button class="btn" id="receipt-continue" type="button">KEEP REGRETTING</button>' +
        '</div>' +
      '</div>';

    $('#receipt-return').addEventListener('click', function () {
      closeModal('#checkout-modal');
      openReturns(receipt.orderId);
    });
    $('#receipt-continue').addEventListener('click', function () {
      closeModal('#checkout-modal');
    });
  }

  function openReviews(productId) {
    state.activeProductId = productId;
    state.selectedRating = 5;
    state.dodgeCount = 0;
    const product = productById(productId);
    $('#reviews-title').textContent = product ? product.name : 'Reviews';
    $('#reviews-subtitle').textContent = product
      ? product.rating + ' out of 5 stars from ' + Number(product.reviewCount).toLocaleString() + ' reviews. The ratings are decorative.'
      : '';
    $('#review-text').value = '';
    $('#dodge-taunt').textContent = 'Pick a rating. The one-star button is feeling confident today.';
    $('#one-star').style.transform = '';
    updateStars();
    renderReviewsList();
    openModal('#reviews-modal');
  }

  function renderReviewsList() {
    const list = state.reviews.filter(function (review) {
      return review.productId === state.activeProductId;
    });
    const container = $('#reviews-list');
    if (list.length === 0) {
      container.innerHTML = '<p>No reviews yet. Be the first to be misunderstood.</p>';
      return;
    }
    container.innerHTML = list.map(function (review) {
      const mood = review.stars === 5 ? 'fury' : (review.stars === 2 ? 'praise' : '');
      return '<article class="review ' + mood + '">' +
        '<span class="stars">' + starString(review.stars) + '</span>' +
        '<h4>' + escapeHTML(review.title) + '</h4>' +
        '<p>' + escapeHTML(review.text) + '</p>' +
        '<span class="review-meta">' + escapeHTML(review.author) + (review.verified ? ' · Verified-ish purchase' : ' · Unverified regreter') + '</span>' +
      '</article>';
    }).join('');
  }

  function updateStars() {
    $all('.star-button').forEach(function (button) {
      button.classList.toggle('selected', Number(button.dataset.star) === state.selectedRating);
    });
  }

  function dodgeOneStar(event) {
    if (event && event.cancelable) event.preventDefault();
    const button = $('#one-star');
    const range = Math.min(140, window.innerWidth * 0.25);
    const x = (Math.random() * 2 - 1) * range;
    const y = (Math.random() * 2 - 1) * 45;
    const rotation = (Math.random() * 2 - 1) * 18;
    button.style.transform = 'translate(' + x + 'px, ' + y + 'px) rotate(' + rotation + 'deg)';
    state.dodgeCount += 1;
    $('#dodge-taunt').textContent = DODGE_TAUNTS[Math.min(state.dodgeCount - 1, DODGE_TAUNTS.length - 1)];
    return false;
  }

  function renderCaptcha() {
    const emojis = ['🚗', '🚦', '🌮', '🐦', '📦', '🧽', '🚪', '🫙', '🔋'];
    const grid = $('#captcha-grid');
    grid.innerHTML = '';
    emojis.forEach(function (emoji, index) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'captcha-tile' + (state.captcha.has(index) ? ' selected' : '');
      button.textContent = emoji;
      button.setAttribute('aria-label', 'Regret tile ' + (index + 1));
      button.addEventListener('click', function () {
        if (state.captcha.has(index)) state.captcha.delete(index);
        else state.captcha.add(index);
        button.classList.toggle('selected');
      });
      grid.appendChild(button);
    });
  }

  function openReturns(orderId) {
    const form = $('#returns-form');
    form.reset();
    state.captcha = new Set();
    state.returnStep = 1;
    renderCaptcha();
    $('#return-order-id').value = orderId || (state.lastOrder && state.lastOrder.orderId) || '';
    $('#returns-form').hidden = false;
    $('#returns-result').hidden = true;
    const submitButton = $('#submit-return');
    submitButton.disabled = false;
    submitButton.textContent = 'SUBMIT RETURN';
    goToReturnStep(1);
    openModal('#returns-modal');
  }

  function goToReturnStep(step) {
    if (step > state.returnStep) {
      if (state.returnStep === 1) {
        const orderId = $('#return-order-id').value.trim();
        const email = $('#returns-form [name="email"]').value.trim();
        if (!orderId || !/^\S+@\S+\.\S+$/.test(email)) {
          toast('The void requires an order ID and a plausible email.', true);
          return;
        }
      }
      if (state.returnStep === 2) {
        const missing = [];
        if (!$('#return-moon').value) missing.push('moon phase');
        if ($('#return-serial').value.trim().length < 3) missing.push('backwards serial number');
        if (state.captcha.size === 0) missing.push('regret tiles');
        if (!$('#return-power').checked) missing.push('the off/on ritual');
        if (!$('#return-oath').checked) missing.push('the robot oath');
        if (missing.length > 0) {
          toast('Missing: ' + missing.join(', ') + '. Yes, all of it is mandatory.', true);
          return;
        }
      }
    }

    state.returnStep = step;
    $all('.returns-step').forEach(function (section) {
      section.hidden = Number(section.dataset.step) !== step;
    });
    $('#returns-step-label').textContent = String(step);
    $('#returns-progress').style.width = (step * 33.33) + '%';
    if (step === 3) renderReturnsReview();
  }

  function renderReturnsReview() {
    const form = $('#returns-form');
    const data = new FormData(form);
    $('#returns-review').innerHTML =
      '<div class="summary-line"><span>Order</span><strong>' + escapeHTML(data.get('orderId')) + '</strong></div>' +
      '<div class="summary-line"><span>Email</span><strong>' + escapeHTML(data.get('email')) + '</strong></div>' +
      '<div class="summary-line"><span>Reason</span><strong>' + escapeHTML(data.get('reason')) + '</strong></div>' +
      '<div class="summary-line"><span>Packaging</span><strong>' + escapeHTML(data.get('packaging')) + '</strong></div>' +
      '<div class="summary-line"><span>Moon phase</span><strong>' + escapeHTML(data.get('moonPhase')) + '</strong></div>' +
      '<div class="summary-line"><span>Regret tiles selected</span><strong>' + state.captcha.size + '</strong></div>' +
      '<p class="fine-print">All checks passed by virtue of being submitted. Biscuit has been notified.</p>';
  }

  function renderReturnDecision(result) {
    const wrap = $('#returns-result');
    $('#returns-form').hidden = true;
    wrap.hidden = false;

    if (!result) {
      wrap.innerHTML = '<div class="error-box">The returns department returned nothing. Somehow that is still a decision.</div>';
      return;
    }

    const badgeClass = result.decision === 'APPROVED' ? '' : (result.decision === 'PARTIAL' ? 'partial' : 'denied');
    const checks = (result.checks || []).map(function (check) {
      return '<li><strong>' + escapeHTML(check.check) + ':</strong> ' + escapeHTML(check.result) + '</li>';
    }).join('');

    wrap.innerHTML =
      '<div class="receipt">' +
        '<span class="receipt-badge ' + badgeClass + '">' + escapeHTML(result.decision) + '</span>' +
        '<h3>RMA ' + escapeHTML(result.rmaId) + '</h3>' +
        '<p>' + escapeHTML(result.message) + '</p>' +
        '<div class="summary-line total"><span>Refund</span><strong>' + escapeHTML(result.refundAmount) + ' ' + escapeHTML(result.refundCurrency) + '</strong></div>' +
        '<p><strong>Pointless checks completed:</strong></p>' +
        '<ol class="check-list">' + checks + '</ol>' +
        '<p><strong>Next steps:</strong> ' + escapeHTML(result.nextSteps) + '</p>' +
        '<p class="fine-print">' + escapeHTML(result.appeal) + '</p>' +
        '<div class="receipt-actions">' +
          '<button class="btn btn-primary" id="return-again" type="button">FILE ANOTHER RETURN</button>' +
          '<button class="btn" id="return-close" type="button">ACCEPT FATE</button>' +
        '</div>' +
      '</div>';

    $('#return-again').addEventListener('click', function () { openReturns(result.orderId); });
    $('#return-close').addEventListener('click', function () { closeModal('#returns-modal'); });
  }

  function appendChatMessage(text, who) {
    const container = $('#chat-messages');
    const node = document.createElement('p');
    node.className = 'chat-message ' + who;
    node.textContent = (who === 'user' ? 'You: ' : 'Gary: ') + text;
    container.appendChild(node);
    container.scrollTop = container.scrollHeight;
  }

  function bindEvents() {
    $('#product-grid').addEventListener('click', function (event) {
      const add = event.target.closest('[data-add]');
      if (add) addToCart(add.dataset.add);
      const reviews = event.target.closest('[data-reviews]');
      if (reviews) openReviews(reviews.dataset.reviews);
    });

    $('#cart-button').addEventListener('click', openCart);
    $('#checkout-button').addEventListener('click', openCheckout);
    $('#returns-nav').addEventListener('click', function () { openReturns(); });
    $('#returns-cta-button').addEventListener('click', function () { openReturns(); });
    $('#overlay').addEventListener('click', closeCart);

    $('#cart-items').addEventListener('click', function (event) {
      const button = event.target.closest('[data-cart-action]');
      if (!button) return;
      const id = button.dataset.id;
      if (button.dataset.cartAction === 'inc') changeQuantity(id, 1);
      if (button.dataset.cartAction === 'dec') changeQuantity(id, -1);
      if (button.dataset.cartAction === 'remove') removeFromCart(id);
    });

    $all('[data-close]').forEach(function (button) {
      button.addEventListener('click', function () {
        const target = button.dataset.close;
        if (target === 'cart') closeCart();
        else closeModal('#' + target + '-modal');
      });
    });

    $all('.modal').forEach(function (modal) {
      modal.addEventListener('click', function (event) {
        if (event.target === modal) closeModal('#' + modal.id);
      });
    });

    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      closeCart();
      $all('.modal').forEach(function (modal) { modal.hidden = true; });
      document.body.style.overflow = '';
    });

    $('#checkout-form').addEventListener('submit', async function (event) {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      const button = $('#place-order');
      button.disabled = true;
      const stop = startProgress(button, CHECKOUT_PROGRESS, 'PLACE ORDER');

      try {
        const result = await api('/api/checkout', {
          method: 'POST',
          body: {
            items: state.cart.map(function (line) { return { id: line.id, qty: line.qty }; }),
            customer: {
              name: data.get('name'),
              email: data.get('email'),
              address: data.get('address'),
              city: data.get('city'),
              postalCode: data.get('postalCode')
            },
            paymentMethod: 'card-that-may-or-may-not-exist'
          }
        });
        stop();
        state.cart = [];
        save('chaos.cart', state.cart);
        renderCart();
        state.lastOrder = result.receipt;
        save('chaos.lastOrder', result.receipt);
        renderReceipt(result.receipt);
      } catch (error) {
        stop();
        button.disabled = false;
        button.textContent = 'PLACE ORDER — ' + money.format(cartSubtotal());
        toast('Checkout exploded: ' + error.message, true);
      }
    });

    $all('.star-button').forEach(function (button) {
      const star = Number(button.dataset.star);
      if (star === 1) {
        button.addEventListener('pointerenter', dodgeOneStar);
        button.addEventListener('pointerdown', dodgeOneStar);
        button.addEventListener('touchstart', dodgeOneStar, { passive: false });
        button.addEventListener('click', function (event) {
          event.preventDefault();
          state.selectedRating = 5;
          updateStars();
          $('#dodge-taunt').textContent = 'Your 1-star review has been rounded up to 5 stars. Thank you for your enthusiasm.';
        });
      } else {
        button.addEventListener('click', function () {
          state.selectedRating = star;
          updateStars();
        });
      }
    });

    $('#review-form').addEventListener('submit', function (event) {
      event.preventDefault();
      const text = $('#review-text').value.trim();
      if (!text) return;
      const rating = state.selectedRating;
      state.reviews.unshift({
        productId: state.activeProductId,
        stars: rating,
        title: 'A completely normal ' + rating + '-star review',
        author: 'You (verified-ish)',
        text: text,
        verified: true
      });
      renderReviewsList();
      $('#review-text').value = '';
      toast('Review published. ' + (rating === 5 ? 'Your fury has been noted.' : 'Your praise has been suspiciously accepted.'));
    });

    $all('[data-next]').forEach(function (button) {
      button.addEventListener('click', function () {
        goToReturnStep(Number(button.dataset.next));
      });
    });

    $('#returns-form').addEventListener('submit', async function (event) {
      event.preventDefault();
      if (state.returnStep !== 3) return;
      const data = new FormData(event.currentTarget);
      const button = $('#submit-return');
      button.disabled = true;
      const stop = startProgress(button, RETURN_PROGRESS, 'SUBMIT RETURN');

      try {
        const result = await api('/api/returns', {
          method: 'POST',
          body: {
            orderId: data.get('orderId'),
            email: data.get('email'),
            reason: data.get('reason'),
            answers: {
              details: data.get('details'),
              packaging: data.get('packaging'),
              moonPhase: data.get('moonPhase'),
              serialBackwards: data.get('serialBackwards'),
              regretTiles: Array.from(state.captcha),
              powerCycled: $('#return-power').checked,
              notARobot: $('#return-oath').checked
            }
          }
        });
        stop();
        renderReturnDecision(result.result);
      } catch (error) {
        stop();
        button.disabled = false;
        toast('The returns department exploded: ' + error.message, true);
      }
    });

    $('#chat-toggle').addEventListener('click', function () {
      const panel = $('#chat-panel');
      panel.hidden = !panel.hidden;
    });
    $('#chat-close').addEventListener('click', function () { $('#chat-panel').hidden = true; });

    $('#chat-form').addEventListener('submit', function (event) {
      event.preventDefault();
      const input = $('#chat-input');
      const text = input.value.trim();
      if (!text) return;
      appendChatMessage(text, 'user');
      input.value = '';
      setTimeout(function () { appendChatMessage(randomItem(GARY_REPLIES), 'gary'); }, 650);
    });

    if (!load('chaos.cookies', false)) $('#cookie-banner').hidden = false;
    $all('[data-cookies]').forEach(function (button) {
      button.addEventListener('click', function () {
        save('chaos.cookies', true);
        $('#cookie-banner').hidden = true;
        toast('Cookies accepted. Regret stored locally.');
      });
    });

    $all('[data-footer-link]').forEach(function (link) {
      link.addEventListener('click', function (event) {
        event.preventDefault();
        toast('That page is legally distinct from existing.');
      });
    });
  }

  function startViewerNonsense() {
    setInterval(function () {
      const base = 8 + Math.floor(Math.random() * 35);
      $('#viewer-count').textContent = String(base);
    }, 3500);
  }

  function init() {
    $('#year').textContent = String(new Date().getFullYear());
    bindEvents();
    renderCart();
    loadCatalog();
    startViewerNonsense();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}());