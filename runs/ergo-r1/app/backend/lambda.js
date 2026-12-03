'use strict';

// AWS Lambda entry point for API Gateway HTTP APIs (payload v2) and Lambda Function URLs.
// The storefront is static (GitHub Pages); this handler serves only the JSON API.
const { route } = require('./app');

const CORS_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type',
  'access-control-allow-methods': 'GET,POST,OPTIONS'
};

function normalizeEvent(event) {
  const method =
    (event.requestContext && event.requestContext.http && event.requestContext.http.method) ||
    event.httpMethod ||
    'GET';
  const path =
    event.rawPath ||
    event.path ||
    (event.requestContext && event.requestContext.http && event.requestContext.http.path) ||
    '/';

  let body = {};
  if (event.body) {
    const raw = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body;
    try {
      body = JSON.parse(raw);
    } catch (err) {
      body = {};
    }
  }
  return { method, path, body };
}

exports.handler = async (event) => {
  try {
    const { method, path, body } = normalizeEvent(event || {});
    const result = await route(method, path, body);
    return {
      statusCode: result.status,
      headers: CORS_HEADERS,
      body: JSON.stringify(result.json)
    };
  } catch (err) {
    return {
      statusCode: 502,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'The chaos engine sputtered.', detail: err.message })
    };
  }
};