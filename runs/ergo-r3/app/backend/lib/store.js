'use strict';

const fs = require('fs');
const path = require('path');
const config = require('./config');

function loadJson(name) {
  const file = path.join(config.dataDir, name);
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

const products = loadJson('products.json');
const reviews = loadJson('reviews.json');
const productById = new Map(products.map((product) => [product.id, product]));

function listProducts() {
  return products;
}

function getProduct(id) {
  return productById.get(id) || null;
}

function reviewsFor(productId) {
  if (!productId) return reviews;
  return reviews.filter((review) => review.productId === productId);
}

function clampQuantity(value) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(parsed, 99);
}

function roundMoney(value) {
  return Math.round(value * 100) / 100;
}

/**
 * Price a cart using the server-side catalog. Unknown products become a
 * mystery item instead of failing, because Chaos Commerce never lets a
 * little thing like a valid cart stop a sale.
 */
function priceCart(items) {
  const lines = [];
  let subtotal = 0;
  const source = Array.isArray(items) ? items : [];

  for (const raw of source.slice(0, 50)) {
    const id = String((raw && raw.id) || 'unknown');
    const product = getProduct(id);
    const qty = clampQuantity(raw && raw.qty);
    const unitPrice = product ? product.price : 999.99;
    const name = product ? product.name : 'Mystery Item (we do not know either)';
    const lineTotal = roundMoney(unitPrice * qty);
    subtotal += lineTotal;
    lines.push({
      id,
      name,
      qty,
      unitPrice,
      lineTotal,
      emoji: product ? product.emoji : '❓'
    });
  }

  return {
    lines,
    itemCount: lines.reduce((sum, line) => sum + line.qty, 0),
    subtotal: roundMoney(subtotal)
  };
}

function safeText(value, fallback, maxLength) {
  const text = String(value === undefined || value === null ? '' : value).trim();
  return (text || fallback).slice(0, maxLength);
}

module.exports = {
  listProducts,
  getProduct,
  reviewsFor,
  priceCart,
  safeText,
  roundMoney
};