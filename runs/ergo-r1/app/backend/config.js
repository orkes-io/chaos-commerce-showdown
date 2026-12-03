'use strict';

const fs = require('fs');
const path = require('path');

function loadFileConfig() {
  const candidates = [
    process.env.CHAOS_CONFIG,
    path.join(__dirname, '..', 'config', 'config.json'),
    path.join(__dirname, 'config.json')
  ].filter(Boolean);

  for (const file of candidates) {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (err) {
      // Missing/invalid config file is fine; env vars and defaults win.
    }
  }
  return {};
}

const fileConfig = loadFileConfig();

function pick(envName, fileKey, fallback) {
  if (process.env[envName] !== undefined && process.env[envName] !== '') {
    return process.env[envName];
  }
  if (fileConfig[fileKey] !== undefined) return fileConfig[fileKey];
  return fallback;
}

const config = {
  // The Conductor server URL is configuration, never hardcoded in app logic.
  conductorUrl: String(pick('CONDUCTOR_URL', 'conductorUrl', 'http://localhost:8080/api')).replace(/\/+$/, ''),
  port: Number(pick('PORT', 'port', 3000)),
  host: String(pick('HOST', 'host', '0.0.0.0')),
  checkoutWorkflow: String(pick('CHAOS_CHECKOUT_WORKFLOW', 'checkoutWorkflow', 'chaos_checkout')),
  returnsWorkflow: String(pick('CHAOS_RETURNS_WORKFLOW', 'returnsWorkflow', 'chaos_returns')),
  workflowVersion: Number(pick('CHAOS_WORKFLOW_VERSION', 'workflowVersion', 1)),
  requestTimeoutMs: Number(pick('CHAOS_REQUEST_TIMEOUT_MS', 'requestTimeoutMs', 10000))
};

module.exports = config;