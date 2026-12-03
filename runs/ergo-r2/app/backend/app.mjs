import { randomUUID } from "node:crypto";
import catalogPackage from "../shared/catalog.cjs";
import { loadConfig } from "./config.mjs";
import { runWorkflow } from "./conductor.mjs";

const { products, reviews, findProduct, calculateQuote, formatMoney } = catalogPackage;

class HttpError extends Error {
  constructor(statusCode, code, message) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

function cleanText(value, fallback = "", maxLength = 240) {
  if (typeof value !== "string" && typeof value !== "number") return fallback;
  const cleaned = String(value).replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  return (cleaned || fallback).slice(0, maxLength);
}

function safeId(value, prefix) {
  const candidate = cleanText(value, "", 64);
  if (/^[A-Za-z0-9-]{8,64}$/.test(candidate)) return candidate;
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

function parseBody(body) {
  if (body == null || body === "") return {};
  if (Buffer.isBuffer(body)) return JSON.parse(body.toString("utf8") || "{}");
  if (typeof body === "string") return JSON.parse(body);
  if (typeof body === "object") return body;
  throw new HttpError(400, "INVALID_JSON", "The request body must be JSON.");
}

function unwrapResult(value) {
  if (value && typeof value === "object" && Object.hasOwn(value, "result")) return value.result;
  return value;
}

function corsHeaders(config, headers = {}) {
  const requestOrigin = headers.origin || headers.Origin;
  const allowed = config.allowedOrigins || ["*"];
  const origin = allowed.includes("*")
    ? "*"
    : (requestOrigin && allowed.includes(requestOrigin) ? requestOrigin : allowed[0] || "null");

  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type,authorization",
    "access-control-max-age": "86400",
    vary: "Origin"
  };
}

function jsonResponse(statusCode, payload, config, requestHeaders) {
  return {
    statusCode,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...corsHeaders(config, requestHeaders)
    },
    body: JSON.stringify(payload)
  };
}

function buildCheckoutInput(payload) {
  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    throw new HttpError(400, "EMPTY_CART", "Your cart is empty. Even Chaos Commerce has standards.");
  }

  const merged = new Map();
  for (const rawItem of payload.items.slice(0, 50)) {
    const productId = cleanText(rawItem?.id || rawItem?.productId, "", 80);
    const product = findProduct(productId);
    if (!product) {
      throw new HttpError(400, "UNKNOWN_PRODUCT", `Unknown product: ${productId || "(blank)"}`);
    }
    const requestedQuantity = Math.floor(Number(rawItem.quantity) || 1);
    const quantity = Math.min(12, Math.max(1, requestedQuantity));
    merged.set(productId, Math.min(12, (merged.get(productId) || 0) + quantity));
  }

  const items = [...merged.entries()].map(([productId, quantity]) => {
    const product = findProduct(productId);
    return {
      productId,
      name: product.name,
      quantity,
      unitPriceCents: product.priceCents,
      lineTotalCents: product.priceCents * quantity
    };
  });

  const customerPayload = payload.customer || {};
  const customer = {
    name: cleanText(customerPayload.name, "Valued Mistake", 100),
    email: cleanText(customerPayload.email, "shopper@example.invalid", 160),
    address: cleanText(customerPayload.address, "Undisclosed bunker", 400)
  };

  const quote = calculateQuote(items);
  return {
    orderId: safeId(payload.clientOrderId, "CC"),
    placedAt: new Date().toISOString(),
    customer,
    items,
    paymentMethod: cleanText(payload.paymentMethod, "Imaginary Card", 100),
    quotedTotalCents: quote.totalCents
  };
}

function buildReturnInput(payload) {
  const allowedReasons = new Set([
    "changed_mind",
    "never_arrived",
    "not_as_described",
    "haunted",
    "gift",
    "other"
  ]);
  const allowedConditions = new Set(["unopened", "opened", "haunted", "singing", "missing"]);

  let reason = cleanText(payload.reason, "other", 60);
  if (!allowedReasons.has(reason)) reason = "other";
  let itemCondition = cleanText(payload.itemCondition, "opened", 60);
  if (!allowedConditions.has(itemCondition)) itemCondition = "opened";

  let requestedRefundCents = Math.floor(Number(payload.requestedRefundCents));
  if (!Number.isFinite(requestedRefundCents) || requestedRefundCents < 0) {
    const quote = calculateQuote(Array.isArray(payload.items) ? payload.items : []);
    requestedRefundCents = quote.totalCents || 129900;
  }
  requestedRefundCents = Math.min(requestedRefundCents, 100000000);

  const rawChecks = payload.checks || {};
  return {
    returnId: safeId(payload.clientReturnId, "RMA"),
    orderId: cleanText(payload.orderId, "CC-UNKNOWN-ORDER", 80),
    email: cleanText(payload.email, "shopper@example.invalid", 160),
    reason,
    itemCondition,
    packageAura: cleanText(payload.packageAura, "beige", 80),
    moonCount: Math.min(99, Math.max(0, Math.floor(Number(payload.moonCount) || 0))),
    comment: cleanText(payload.comment, "No comment. The item speaks for itself.", 1000),
    requestedRefundCents,
    checks: {
      policyRead: rawChecks.policyRead === true,
      inventedCurrency: rawChecks.inventedCurrency === true,
      notARobot: rawChecks.notARobot === true
    }
  };
}

async function checkout(payload, config) {
  const input = buildCheckoutInput(payload);
  const { workflowId, execution } = await runWorkflow(
    config,
    config.checkoutWorkflow,
    input,
    input.orderId
  );
  const output = execution.output || {};
  const receipt = unwrapResult(output.receipt);

  if (!receipt || !receipt.totals) {
    throw new Error("Checkout workflow completed without a usable receipt.");
  }

  return {
    ok: true,
    orderId: input.orderId,
    workflowId,
    status: execution.status,
    receipt
  };
}

async function createReturn(payload, config) {
  const input = buildReturnInput(payload);
  const { workflowId, execution } = await runWorkflow(
    config,
    config.returnWorkflow,
    input,
    input.orderId
  );
  const output = execution.output || {};
  const result = unwrapResult(output.result);

  if (!result || result.decided !== true) {
    throw new Error("Return workflow completed without a final decision.");
  }

  return {
    ok: true,
    returnId: input.returnId,
    workflowId,
    status: execution.status,
    decided: true,
    decision: output.decision || result.decision,
    result
  };
}

export async function handleApi({ method = "GET", path = "/api/health", headers = {}, body = "" }, suppliedConfig) {
  const config = suppliedConfig || loadConfig();
  const upperMethod = method.toUpperCase();
  let pathname;

  try {
    pathname = new URL(path, "http://chaos.local").pathname.replace(/\/+$/, "") || "/";
  } catch {
    pathname = path;
  }

  if (upperMethod === "OPTIONS") {
    return {
      statusCode: 204,
      headers: corsHeaders(config, headers),
      body: ""
    };
  }

  try {
    if (upperMethod === "GET" && pathname === "/api/health") {
      return jsonResponse(200, {
        ok: true,
        store: "Chaos Commerce",
        status: "open despite everything",
        conductorConfigured: Boolean(config.conductorUrl),
        workflows: {
          checkout: config.checkoutWorkflow,
          returns: config.returnWorkflow,
          version: config.workflowVersion
        }
      }, config, headers);
    }

    if (upperMethod === "GET" && pathname === "/api/products") {
      return jsonResponse(200, {
        ok: true,
        currency: "USD",
        products,
        reviews
      }, config, headers);
    }

    if (upperMethod === "POST" && pathname === "/api/checkout") {
      let payload;
      try {
        payload = parseBody(body);
      } catch {
        throw new HttpError(400, "INVALID_JSON", "Checkout could not read that JSON.");
      }
      const result = await checkout(payload, config);
      return jsonResponse(200, result, config, headers);
    }

    if (upperMethod === "POST" && pathname === "/api/returns") {
      let payload;
      try {
        payload = parseBody(body);
      } catch {
        throw new HttpError(400, "INVALID_JSON", "The return tribunal could not read that JSON.");
      }
      const result = await createReturn(payload, config);
      return jsonResponse(200, result, config, headers);
    }

    if (["/api/health", "/api/products", "/api/checkout", "/api/returns"].includes(pathname)) {
      throw new HttpError(405, "METHOD_NOT_ALLOWED", "That method is not welcome here.");
    }

    throw new HttpError(404, "NOT_FOUND", "That API aisle does not exist.");
  } catch (error) {
    const isHttpError = error instanceof HttpError;
    const statusCode = isHttpError ? error.statusCode : 502;
    return jsonResponse(statusCode, {
      ok: false,
      error: {
        code: isHttpError ? error.code : "WORKFLOW_ERROR",
        message: isHttpError
          ? error.message
          : "The workflow could not finish. Your cart and dignity remain intact.",
        detail: !isHttpError ? error.message : undefined,
        workflowId: error.workflowId,
        workflowStatus: error.workflowStatus,
        failedTask: error.failedTask,
        reason: error.reason
      }
    }, config, headers);
  }
}

export { buildCheckoutInput, buildReturnInput, formatMoney };
