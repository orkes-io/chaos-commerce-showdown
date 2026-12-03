'use strict';

const path = require('path');

const root = path.resolve(__dirname, '..', '..');

function intEnv(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) ? value : fallback;
}

function normalizeConductorUrl(raw) {
  let url = String(raw || 'http://localhost:8080/api').trim().replace(/\/+$/, '');
  if (!/\/api$/i.test(url)) url += '/api';
  return url;
}

const config = {
  conductorUrl: normalizeConductorUrl(
    process.env.CONDUCTOR_URL || process.env.CONDUCTOR_SERVER_URL || 'http://localhost:8080/api'
  ),
  host: process.env.HOST || '0.0.0.0',
  port: intEnv('PORT', 3000),
  checkoutWorkflow: process.env.CHECKOUT_WORKFLOW || 'chaos_checkout',
  returnsWorkflow: process.env.RETURNS_WORKFLOW || 'chaos_returns',
  workflowDir: process.env.WORKFLOW_DIR || path.join(root, 'workflows'),
  dataDir: process.env.DATA_DIR || path.join(root, 'backend', 'data'),
  frontendDir: process.env.FRONTEND_DIR || path.join(root, 'frontend'),
  pollIntervalMs: intEnv('CONDUCTOR_POLL_MS', 150),
  workflowTimeoutMs: intEnv('WORKFLOW_TIMEOUT_MS', 25000),
  requestTimeoutMs: intEnv('CONDUCTOR_REQUEST_TIMEOUT_MS', 5000)
};

module.exports = config;