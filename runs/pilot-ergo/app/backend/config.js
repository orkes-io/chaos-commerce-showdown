'use strict';

const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  storeName: 'Chaos Commerce',
  conductorUrl: 'http://localhost:8080/api',
  conductorUi: '',
  host: '0.0.0.0',
  port: 3000,
  checkoutTimeoutMs: 20000,
  returnsTimeoutMs: 20000,
  dataFile: 'data/store.json'
};

function normalizeConductorUrl(value) {
  let url = String(value || DEFAULTS.conductorUrl).trim().replace(/\/+$/, '');
  if (!/\/api$/i.test(url)) url += '/api';
  return url;
}

function loadConfig() {
  const configPath = process.env.CHAOS_CONFIG
    ? path.resolve(process.env.CHAOS_CONFIG)
    : path.join(__dirname, '..', 'config', 'default.json');

  let fileConfig = {};
  try {
    fileConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch (err) {
    if (process.env.CHAOS_CONFIG) {
      console.warn(`[config] Could not read ${configPath}: ${err.message}`);
    }
  }

  const config = { ...DEFAULTS, ...fileConfig };
  config.conductorUrl = normalizeConductorUrl(process.env.CONDUCTOR_URL || config.conductorUrl);
  config.conductorUi = (process.env.CONDUCTOR_UI || config.conductorUi || config.conductorUrl.replace(/\/api$/i, '')).replace(/\/+$/, '');
  if (process.env.CHAOS_STORE_NAME) config.storeName = process.env.CHAOS_STORE_NAME;
  if (process.env.PORT) config.port = Number(process.env.PORT);
  if (process.env.HOST) config.host = process.env.HOST;
  if (process.env.CHAOS_DATA_FILE) config.dataFile = process.env.CHAOS_DATA_FILE;
  config.isLambda = Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);
  if (config.isLambda && !process.env.CHAOS_DATA_FILE) {
    config.dataFile = '/tmp/chaos-commerce-store.json';
  }
  config.configPath = configPath;
  return config;
}

module.exports = { loadConfig, normalizeConductorUrl, DEFAULTS };