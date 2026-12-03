const catalog = window.ChaosCatalog;
const config = window.CHAOS_CONFIG || {};
const API_BASE = String(config.apiBaseUrl || "").replace(/\/+$/, "");

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const productGrid = $("#product-grid");
const reviewGrid = $("#review-grid");
const cartDrawer = $("#cart-drawer");
const drawerBackdrop = $("#drawer-backdrop");
const cartItems = $("#cart-items");
const cartEmpty = $("#cart-empty");
const cartFooter = $("#cart-footer");
const checkoutDialog = $("#checkout-dialog");
const ordersDialog = $("#orders-dialog");
const returnDialog = $("#return-dialog");
const checkoutForm = $("#checkout-form");
const returnForm = $("#return-form");

function loadStored(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function saveStored(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The store remains open even when browser storage has commitment issues.
  }
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

function money(cents) {
  return catalog.formatMoney(cents);
}

function createClientId(prefix) {
  const random = globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID().slice(0, 8)
    : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${random}`.toUpperCase();
}

let cart = loadStored("chaos-cart", []);
if (!Array.isArray(cart)) cart = [];
cart = cart.filter((line) => catalog.findProduct(line.id)).map((line) => ({
  id: line.id,
  quantity: Math.min(12, Math.max(1, Math.floor(Number(line.quantity) || 1)))
}));

let orders = loadStored("chaos-orders", []);
if (!Array.isArray(orders)) orders = [];

let userReviews = loadStored("chaos-user-reviews", []);
if (!Array.isArray(userReviews)) userReviews = [];

let toastTimer;
let checkoutWaitTimer;
let pendingClientOrderId = null;
let lastCompletedOrderId = null;
let returnStep = 0;
let starCaught = false;
let dodgeCount = 0;

function toast(message) {
  const element = $("#toast");
  element.textContent = message;
  element.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove("show"), 3500);
}

async function api(path, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        accept: "application/json",
        ...(options.body ? { "content-type": "application/json" } : {}),
        ...options.headers
      },
      signal: controller.signal
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.ok === false) {
      const detail = data.error?.detail ? ` ${data.error.detail}` : "";
      throw new Error(`${data.error?.message || `Request failed (${response.status}).`}${detail}`);
    }
    return data;
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("The request timed out. Conductor may still be deliberating; please retry.");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function renderProducts() {
  productGrid.innerHTML = catalog.products.map((product) => `
    <article class="product-card">
      <div class="product-visual" style="--tile-color:${escapeHtml(product.color)}">
        <span class="product-badge">${escapeHtml(product.badge)}</span>
        <span class="product-emoji" role="img" aria-label="${escapeHtml(product.name)}">${product.emoji}</span>
      </div>
      <div class="product-info">
        <div class="product-rating"><span aria-hidden="true">★★★★★</span> ${escapeHtml(product.rating)} · ${escapeHtml(product.reviewLabel)}</div>
        <h3>${escapeHtml(product.name)}</h3>
        <p class="product-tagline">${escapeHtml(product.tagline)}</p>
        <div class="product-price-row">
          <span class="product-price">${money(product.priceCents)}</span>
          <span class="compare-price">${money(product.compareAtCents)}</span>
        </div>
        <button class="add-button" type="button" data-add-product="${escapeHtml(product.id)}">Add to cart · Make it worse</button>
      </div>
    </article>
  `).join("");
}

function renderReviews() {
  const allReviews = [...userReviews, ...catalog.reviews];
  reviewGrid.innerHTML = allReviews.map((review) => {
    const rating = Math.min(5, Math.max(1, Number(review.rating) || 1));
    const stars = `${"★".repeat(rating)}${"☆".repeat(5 - rating)}`;
    const label = rating === 5 ? "FURIOUS, APPARENTLY" : rating === 2 ? "PRAISE, SOMEHOW" : "ACTUAL HONESTY";
    return `
      <article class="review-card" data-rating="${rating}">
        <div class="review-stars"><span aria-label="${rating} out of 5 stars">${stars}</span><small>${label}</small></div>
        <h3>${escapeHtml(review.title)}</h3>
        <blockquote>“${escapeHtml(review.body)}”</blockquote>
        <div class="review-meta">
          <strong>${escapeHtml(review.author)} · ${escapeHtml(review.product)}</strong>
          <span>${escapeHtml(review.meta || "Verified local purchase · Just now")}</span>
        </div>
      </article>
    `;
  }).join("");
}

function cartLines() {
  return cart.map((line) => {
    const product = catalog.findProduct(line.id);
    return {
      ...line,
      product,
      unitPriceCents: product.priceCents,
      lineTotalCents: product.priceCents * line.quantity
    };
  });
}

function currentQuote() {
  return catalog.calculateQuote(cartLines());
}

function totalsMarkup(quote) {
  return `
    <div><dt>Merchandise</dt><dd>${money(quote.subtotalCents)}</dd></div>
    <div><dt>Shipping &amp; handling-ish</dt><dd>${money(quote.shippingCents + quote.handlingCents)}</dd></div>
    <div><dt>Pigeon insurance</dt><dd>${money(quote.pigeonInsuranceCents)}</dd></div>
    <div><dt>Imaginary sales tax</dt><dd>${money(quote.taxCents)}</dd></div>
    <div><dt>Chaos discount</dt><dd>−${money(quote.chaosDiscountCents)}</dd></div>
    <div class="total-row"><dt>Total</dt><dd>${money(quote.totalCents)}</dd></div>
  `;
}

function renderCart() {
  const lines = cartLines();
  const itemCount = lines.reduce((sum, line) => sum + line.quantity, 0);
  $("#cart-count").textContent = itemCount;
  $("#cart-count").setAttribute("aria-label", `${itemCount} item${itemCount === 1 ? "" : "s"}`);

  cartEmpty.hidden = lines.length > 0;
  cartItems.hidden = lines.length === 0;
  cartFooter.hidden = lines.length === 0;

  if (lines.length === 0) {
    cartItems.innerHTML = "";
    return;
  }

  cartItems.innerHTML = lines.map((line) => `
    <article class="cart-line">
      <div class="cart-line-emoji" style="--tile-color:${escapeHtml(line.product.color)}" aria-hidden="true">${line.product.emoji}</div>
      <div>
        <h3>${escapeHtml(line.product.name)}</h3>
        <span class="cart-line-price">${money(line.lineTotalCents)}</span>
        <div class="quantity-control" aria-label="Quantity for ${escapeHtml(line.product.name)}">
          <button type="button" data-cart-action="decrease" data-product-id="${line.id}" aria-label="Decrease quantity">−</button>
          <span>${line.quantity}</span>
          <button type="button" data-cart-action="increase" data-product-id="${line.id}" aria-label="Increase quantity">+</button>
        </div>
      </div>
      <button class="remove-line" type="button" data-cart-action="remove" data-product-id="${line.id}">Remove</button>
    </article>
  `).join("");

  $("#cart-totals").innerHTML = totalsMarkup(currentQuote());
}

function saveCart() {
  saveStored("chaos-cart", cart);
  renderCart();
}

function addToCart(productId) {
  const product = catalog.findProduct(productId);
  if (!product) return;
  const existing = cart.find((line) => line.id === productId);
  if (existing) {
    if (existing.quantity >= 12) {
      toast("Twelve is our legal limit. Even chaos has a warehouse.");
      return;
    }
    existing.quantity += 1;
  } else {
    cart.push({ id: productId, quantity: 1 });
  }
  saveCart();
  toast(`${product.shortName} added. Your wallet felt that.`);
}

function openCart() {
  renderCart();
  drawerBackdrop.hidden = false;
  cartDrawer.classList.add("open");
  cartDrawer.setAttribute("aria-hidden", "false");
  document.body.classList.add("no-scroll");
  $("#close-cart").focus();
}

function closeCart() {
  cartDrawer.classList.remove("open");
  cartDrawer.setAttribute("aria-hidden", "true");
  drawerBackdrop.hidden = true;
  if (!document.querySelector("dialog[open]")) document.body.classList.remove("no-scroll");
}

function openDialog(dialog) {
  if (!dialog.open) dialog.showModal();
  document.body.classList.add("no-scroll");
}

function closeDialog(dialog) {
  if (dialog?.open) dialog.close();
  if (!document.querySelector("dialog[open]") && !cartDrawer.classList.contains("open")) {
    document.body.classList.remove("no-scroll");
  }
}

function resetCheckoutView() {
  $("#checkout-form-view").hidden = false;
  $("#checkout-loading").hidden = true;
  $("#order-success").hidden = true;
  $("#checkout-error").hidden = true;
  $("#place-order-button").disabled = false;
  clearInterval(checkoutWaitTimer);
}

function openCheckout() {
  if (cart.length === 0) return;
  closeCart();
  resetCheckoutView();
  $("#checkout-total").textContent = money(currentQuote().totalCents);
  pendingClientOrderId = createClientId("CC");
  openDialog(checkoutDialog);
}

function showCheckoutWait() {
  $("#checkout-form-view").hidden = true;
  $("#checkout-loading").hidden = false;
  $("#order-success").hidden = true;
  $("#checkout-error").hidden = true;
  const messages = [
    "Reserving inventory that does not exist.",
    "Adding a pigeon insurance premium.",
    "Approving a payment method with no legal standing.",
    "Asking Conductor to make it official."
  ];
  let index = 0;
  clearInterval(checkoutWaitTimer);
  checkoutWaitTimer = setInterval(() => {
    index = (index + 1) % messages.length;
    $("#checkout-wait-message").textContent = messages[index];
  }, 900);
}

function receiptMarkup(rows) {
  return rows.map(([label, value, className = ""]) => `
    <div class="${className}">
      <dt>${escapeHtml(label)}</dt>
      <dd>${escapeHtml(value)}</dd>
    </div>
  `).join("");
}

function showOrderSuccess(result) {
  clearInterval(checkoutWaitTimer);
  const receipt = result.receipt;
  const totals = receipt.totals;
  const orderRecord = {
    orderId: result.orderId,
    email: cleanEmailForStorage($("#checkout-form").elements.email.value),
    placedAt: receipt.placedAt || new Date().toISOString(),
    totalCents: totals.totalCents,
    itemCount: receipt.itemCount,
    workflowId: result.workflowId,
    items: cartLines().map((line) => ({
      id: line.id,
      name: line.product.name,
      quantity: line.quantity,
      unitPriceCents: line.unitPriceCents
    })),
    receipt
  };

  orders = [orderRecord, ...orders.filter((order) => order.orderId !== result.orderId)].slice(0, 20);
  saveStored("chaos-orders", orders);
  lastCompletedOrderId = result.orderId;
  pendingClientOrderId = null;

  $("#order-receipt").innerHTML = receiptMarkup([
    ["Order", result.orderId],
    ["Conductor workflow", result.workflowId],
    ["Payment", receipt.paymentStatus],
    ["Authorization", receipt.authorizationCode],
    ["Items", `${receipt.itemCount} questionable item${receipt.itemCount === 1 ? "" : "s"}`],
    ["Delivery", receipt.deliveryWindow],
    ["Tracking", receipt.trackingNumber],
    ["Total imaginary damage", money(totals.totalCents), "receipt-total"]
  ]);

  cart = [];
  saveCart();
  $("#checkout-form-view").hidden = true;
  $("#checkout-loading").hidden = true;
  $("#checkout-error").hidden = true;
  $("#order-success").hidden = false;
}

function cleanEmailForStorage(value) {
  return String(value || "").trim().slice(0, 160);
}

function showCheckoutError(error) {
  clearInterval(checkoutWaitTimer);
  $("#checkout-form-view").hidden = true;
  $("#checkout-loading").hidden = true;
  $("#order-success").hidden = true;
  $("#checkout-error").hidden = false;
  $("#checkout-error-message").textContent = error.message;
  $("#place-order-button").disabled = false;
}

function renderOrders() {
  const list = $("#orders-list");
  if (orders.length === 0) {
    list.innerHTML = `
      <div class="empty-orders">
        <span aria-hidden="true">🕳️</span>
        <h3>No evidence of poor decisions</h3>
        <p>Complete a checkout and your receipt will appear here.</p>
      </div>
    `;
    return;
  }

  list.innerHTML = orders.map((order) => `
    <article class="order-card">
      <div class="order-card-header">
        <div>
          <h3>${escapeHtml(order.orderId)}</h3>
          <p>${escapeHtml(new Date(order.placedAt).toLocaleString())} · ${escapeHtml(order.itemCount)} item${order.itemCount === 1 ? "" : "s"}</p>
        </div>
        <strong>${money(order.totalCents)}</strong>
      </div>
      <p>${(order.items || []).map((item) => `${escapeHtml(item.quantity)} × ${escapeHtml(item.name)}`).join("<br>")}</p>
      <p>Conductor: ${escapeHtml(order.workflowId)}${order.returnDecision ? ` · Return: ${escapeHtml(order.returnDecision)}` : ""}</p>
      <button class="button button-outline" type="button" data-return-order="${escapeHtml(order.orderId)}">Return this mistake</button>
    </article>
  `).join("");
}

function openOrders() {
  renderOrders();
  openDialog(ordersDialog);
}

const returnStepLabels = ["Step 1 of 7", "Step 2 of 7", "Step 5 of 7", "Step 7 of 7", "Step 7 of 7 · Deliberating", "Decision rendered"];
const returnProgress = [14, 40, 72, 100, 92, 100];

function updateReturnStep() {
  $$(".return-step", returnForm).forEach((section) => {
    section.hidden = Number(section.dataset.returnStep) !== returnStep;
  });
  $("#return-step-label").textContent = returnStepLabels[returnStep];
  $("#return-progress-bar").style.width = `${returnProgress[returnStep]}%`;
}

function resetReturnForm() {
  returnForm.reset();
  returnStep = 0;
  $("#return-moons").value = "1";
  $("#submit-return-button").disabled = false;
  $("#return-next-steps").innerHTML = "";
  updateReturnStep();
}

function openReturns(orderId = "") {
  resetReturnForm();
  if (orderId) {
    $("#return-order-id").value = orderId;
    const order = orders.find((candidate) => candidate.orderId === orderId);
    if (order?.email) $("#return-email").value = order.email;
  }
  openDialog(returnDialog);
}

function validateReturnStep(step) {
  const section = $(`[data-return-step="${step}"]`, returnForm);
  if (!section) return true;
  const fields = $$("input, textarea, select", section).filter((field) => field.required);

  for (const field of fields) {
    field.setCustomValidity("");
    if (field.type === "checkbox" && !field.checked) {
      field.setCustomValidity("The tribunal requires this particular piece of theatre.");
    } else if (field.id === "return-regret" && field.value.trim().toUpperCase() !== "REGRET") {
      field.setCustomValidity("Type REGRET. We need to know you mean it.");
    }
    if (!field.reportValidity()) return false;
  }
  return true;
}

function populateReturnSummary() {
  const reasonSelect = $("#return-reason");
  const conditionSelect = $("#return-condition");
  $("#return-review-summary").innerHTML = receiptMarkup([
    ["Order", $("#return-order-id").value],
    ["Email", $("#return-email").value],
    ["Reason", reasonSelect.options[reasonSelect.selectedIndex].text],
    ["Condition", conditionSelect.options[conditionSelect.selectedIndex].text],
    ["Package aura", $("#return-aura").value],
    ["Visible moons", $("#return-moons").value],
    ["Regret", "Confirmed in writing"]
  ]);
}

function returnPayload() {
  const orderId = $("#return-order-id").value.trim();
  const order = orders.find((candidate) => candidate.orderId === orderId);
  return {
    clientReturnId: createClientId("RMA"),
    orderId,
    email: $("#return-email").value.trim(),
    reason: $("#return-reason").value,
    itemCondition: $("#return-condition").value,
    packageAura: $("#return-aura").value,
    moonCount: Number($("#return-moons").value) || 0,
    comment: $("#return-comment").value.trim(),
    checks: {
      policyRead: returnForm.elements.policyRead.checked,
      inventedCurrency: returnForm.elements.inventedCurrency.checked,
      notARobot: returnForm.elements.notARobot.checked
    },
    requestedRefundCents: order?.totalCents || 129900,
    items: order?.items || []
  };
}

function showReturnDecision(response) {
  const result = response.result;
  returnStep = 5;
  updateReturnStep();

  const titles = {
    APPROVED: "Full refund. We’re as shocked as you are.",
    PARTIAL_REFUND: "A mostly refund has been located.",
    STORE_CREDIT: "Your money is ours now. Here’s some credit.",
    REPLACEMENT: "We will send the same mistake back.",
    DENIED: "The item has chosen freedom."
  };

  $("#return-decision-stamp").textContent = response.decision.replaceAll("_", " ");
  $("#return-decision-title").textContent = titles[response.decision] || "The tribunal has decided.";
  $("#return-decision-message").textContent = result.reason || result.message;
  $("#return-receipt").innerHTML = receiptMarkup([
    ["Return", response.returnId],
    ["Conductor workflow", response.workflowId],
    ["Decision", response.decision.replaceAll("_", " ")],
    ["Refund", money(result.refundCents)],
    ["Restocking tribute", money(result.restockingFeeCents)],
    ["Timeline", result.timeline],
    ["Department note", result.departmentNote]
  ]);
  $("#return-next-steps").innerHTML = `
    <div class="return-steps-list">
      <strong>Your unnecessarily specific next steps</strong>
      <ol>${(result.nextSteps || []).map((step) => `<li>${escapeHtml(step)}</li>`).join("")}</ol>
      <small>${escapeHtml(result.message)}</small>
    </div>
  `;

  orders = orders.map((order) => order.orderId === result.orderId
    ? { ...order, returnDecision: response.decision, returnId: response.returnId }
    : order);
  saveStored("chaos-orders", orders);
}

function showReturnFailure(error) {
  returnStep = 5;
  updateReturnStep();
  $("#return-decision-stamp").textContent = "UNREACHABLE";
  $("#return-decision-title").textContent = "The tribunal is out to lunch.";
  $("#return-decision-message").textContent = `${error.message} No decision has been faked; retry to run the real workflow.`;
  $("#return-receipt").innerHTML = "";
  $("#return-next-steps").innerHTML = `<button class="button button-dark" type="button" id="retry-return-button">Return to the final step</button>`;
  $("#retry-return-button").addEventListener("click", () => {
    returnStep = 3;
    updateReturnStep();
  });
}

function dodgeStar() {
  const button = $("#one-star-button");
  if (starCaught || dodgeCount >= 8 || !window.matchMedia("(pointer: fine)").matches) return;

  const arena = $("#rating-arena");
  const maxX = Math.max(8, arena.clientWidth - button.offsetWidth - 10);
  const maxY = Math.max(8, arena.clientHeight - button.offsetHeight - 10);
  const x = 8 + Math.random() * Math.max(0, maxX - 8);
  const y = 8 + Math.random() * Math.max(0, maxY - 8);
  button.style.left = `${x}px`;
  button.style.top = `${y}px`;
  button.style.transform = `rotate(${Math.round(Math.random() * 12 - 6)}deg)`;
  dodgeCount += 1;

  const messages = [
    "Nope. Too slow.",
    "The button is now behind you.",
    "It has read your review and disagrees.",
    "Nearly. By which we mean no.",
    "The button is considering a career in cardio.",
    "Your cursor has been reported for loitering.",
    "One more attempt. It is getting tired.",
    "The button pulled a muscle. It is catchable now."
  ];
  $("#dodge-message").textContent = messages[dodgeCount - 1];
}

productGrid.addEventListener("click", (event) => {
  const button = event.target.closest("[data-add-product]");
  if (button) addToCart(button.dataset.addProduct);
});

cartItems.addEventListener("click", (event) => {
  const button = event.target.closest("[data-cart-action]");
  if (!button) return;
  const line = cart.find((candidate) => candidate.id === button.dataset.productId);
  if (!line) return;

  if (button.dataset.cartAction === "increase") {
    if (line.quantity >= 12) {
      toast("Twelve is enough. The warehouse has union rules.");
      return;
    }
    line.quantity += 1;
  } else if (button.dataset.cartAction === "decrease") {
    line.quantity -= 1;
    if (line.quantity <= 0) cart = cart.filter((candidate) => candidate.id !== line.id);
  } else if (button.dataset.cartAction === "remove") {
    cart = cart.filter((candidate) => candidate.id !== line.id);
    toast("Removed. A rare moment of financial wisdom.");
  }
  saveCart();
});

$("#cart-button").addEventListener("click", openCart);
$("#close-cart").addEventListener("click", closeCart);
drawerBackdrop.addEventListener("click", closeCart);
$("#checkout-button").addEventListener("click", openCheckout);
$("#empty-shop-button").addEventListener("click", () => {
  closeCart();
  $("#products").scrollIntoView({ behavior: "smooth" });
});

checkoutForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!checkoutForm.reportValidity() || cart.length === 0) return;

  const formData = new FormData(checkoutForm);
  const payload = {
    clientOrderId: pendingClientOrderId || createClientId("CC"),
    customer: {
      name: formData.get("name"),
      email: formData.get("email"),
      address: formData.get("address")
    },
    paymentMethod: formData.get("paymentMethod"),
    items: cart.map((line) => ({ id: line.id, quantity: line.quantity }))
  };

  $("#place-order-button").disabled = true;
  showCheckoutWait();

  try {
    const result = await api("/api/checkout", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    showOrderSuccess(result);
  } catch (error) {
    showCheckoutError(error);
  }
});

$("#retry-checkout-button").addEventListener("click", () => {
  resetCheckoutView();
  $("#checkout-total").textContent = money(currentQuote().totalCents);
});

$("#orders-button").addEventListener("click", openOrders);
$("#footer-orders-button").addEventListener("click", openOrders);
$("#success-orders-button").addEventListener("click", () => {
  closeDialog(checkoutDialog);
  openOrders();
});
$("#success-return-button").addEventListener("click", () => {
  closeDialog(checkoutDialog);
  openReturns(lastCompletedOrderId || "");
});

$("#orders-list").addEventListener("click", (event) => {
  const button = event.target.closest("[data-return-order]");
  if (!button) return;
  closeDialog(ordersDialog);
  openReturns(button.dataset.returnOrder);
});

$$("[data-open-returns]").forEach((button) => {
  button.addEventListener("click", () => openReturns());
});

$$("[data-close-dialog]").forEach((button) => {
  button.addEventListener("click", () => {
    closeDialog(document.getElementById(button.dataset.closeDialog));
  });
});

$$("dialog").forEach((dialog) => {
  dialog.addEventListener("close", () => {
    if (!document.querySelector("dialog[open]") && !cartDrawer.classList.contains("open")) {
      document.body.classList.remove("no-scroll");
    }
  });
});

returnForm.addEventListener("input", (event) => event.target.setCustomValidity?.(""));
returnForm.addEventListener("change", (event) => event.target.setCustomValidity?.(""));

$$("[data-return-next]", returnForm).forEach((button) => {
  button.addEventListener("click", () => {
    if (!validateReturnStep(returnStep)) return;
    if (returnStep === 2) populateReturnSummary();
    returnStep = Math.min(3, returnStep + 1);
    updateReturnStep();
  });
});

$$("[data-return-back]", returnForm).forEach((button) => {
  button.addEventListener("click", () => {
    returnStep = Math.max(0, returnStep - 1);
    updateReturnStep();
  });
});

returnForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (returnStep !== 3 || !validateReturnStep(3)) return;

  $("#submit-return-button").disabled = true;
  returnStep = 4;
  updateReturnStep();

  try {
    const response = await api("/api/returns", {
      method: "POST",
      body: JSON.stringify(returnPayload())
    });
    if (!response.decided || !response.result?.decided) {
      throw new Error("The workflow responded without a final decision.");
    }
    showReturnDecision(response);
  } catch (error) {
    showReturnFailure(error);
  } finally {
    $("#submit-return-button").disabled = false;
  }
});

const oneStarButton = $("#one-star-button");
oneStarButton.addEventListener("pointerenter", (event) => {
  if (event.pointerType !== "touch") dodgeStar();
});

oneStarButton.addEventListener("click", () => {
  starCaught = true;
  oneStarButton.classList.add("caught");
  oneStarButton.innerHTML = "★ <span>Caught it</span>";
  $("#review-rating").value = "★☆☆☆☆ (1/5)";
  $("#submit-review").disabled = false;
  $("#submit-review").textContent = "Publish this brutally honest review";
  $("#dodge-message").textContent = "You caught it. The button has filed a formal complaint.";
});

$("#review-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!starCaught) {
    toast("You must catch the one-star button first.");
    return;
  }
  const form = event.currentTarget;
  if (!form.reportValidity()) return;

  userReviews = [{
    rating: 1,
    title: $("#review-title").value.trim(),
    body: $("#review-body").value.trim(),
    author: "A suspiciously honest local shopper",
    product: "The entire store",
    meta: "Unverified local review · Published just now"
  }, ...userReviews].slice(0, 12);
  saveStored("chaos-user-reviews", userReviews);
  renderReviews();
  form.reset();
  $("#review-rating").value = "★☆☆☆☆ (1/5)";
  toast("One star published. Five stars would have been easier to catch.");
  $("#reviews").scrollIntoView({ behavior: "smooth" });
});

renderProducts();
renderReviews();
renderCart();
updateReturnStep();
