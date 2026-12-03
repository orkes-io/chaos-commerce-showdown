'use strict';

/**
 * AWS Lambda entry point (API Gateway HTTP API payload v2 or REST proxy).
 * All routing lives in backend/lib/router.js so the exact same code runs
 * locally and in Lambda.
 */
const { route } = require('./lib/router');

function response(statusCode, payload) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,Accept'
    },
    body: JSON.stringify(payload)
  };
}

function parseBody(event) {
  if (!event.body) return {};
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;
  try {
    return JSON.parse(raw);
  } catch (_) {
    const error = new Error('Request body is not valid JSON.');
    error.statusCode = 400;
    throw error;
  }
}

exports.handler = async (event = {}) => {
  const method =
    (event.requestContext && event.requestContext.http && event.requestContext.http.method) ||
    event.httpMethod ||
    'GET';
  let path = event.rawPath || event.path || '/';
  const stage = event.requestContext && event.requestContext.stage;
  if (stage && stage !== '$default' && path.startsWith(`/${stage}/`)) {
    path = path.slice(stage.length + 1);
  }
  const query = event.queryStringParameters || {};

  if (method === 'OPTIONS') {
    return response(204, {});
  }

  let body;
  try {
    body = parseBody(event);
  } catch (error) {
    return response(error.statusCode || 400, { ok: false, error: error.message });
  }

  try {
    return await route(method, path, body, query);
  } catch (error) {
    console.error('Chaos Commerce handler error:', error);
    return response(error.statusCode || 502, {
      ok: false,
      error: error.message || 'Unexpected chaos.',
      details: error.details || null
    });
  }
};

exports.route = route;