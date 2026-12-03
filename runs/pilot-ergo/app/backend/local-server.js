'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { handler, getContext } = require('./handler');

const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8'
};

function send(res, statusCode, headers, body) {
  res.writeHead(statusCode, headers);
  res.end(body);
}

function serveStatic(req, res, urlPath) {
  const { config } = getContext();
  if (urlPath === '/config.js') {
    const publicConfig = {
      apiBase: process.env.CHAOS_PUBLIC_API_BASE || '',
      conductorUi: config.conductorUi,
      conductorUrl: config.conductorUrl,
      storeName: config.storeName,
      demoOrderId: 'DEMO-ORDER-666'
    };
    return send(
      res,
      200,
      { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' },
      `window.CHAOS_CONFIG = ${JSON.stringify(publicConfig)};\n`
    );
  }

  let relative = decodeURIComponent(urlPath.split('?')[0]);
  if (relative === '/') relative = '/index.html';
  const filePath = path.normalize(path.join(FRONTEND_DIR, relative));
  if (!filePath.startsWith(FRONTEND_DIR)) {
    return send(res, 403, { 'Content-Type': 'text/plain' }, 'Forbidden');
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      return send(res, 404, { 'Content-Type': 'text/plain; charset=utf-8' }, '404 — even our website is missing.');
    }
    const ext = path.extname(filePath);
    send(res, 200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=60'
    }, data);
  });
}

async function handleApi(req, res) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const rawBody = Buffer.concat(chunks).toString('utf8');
  const host = req.headers.host || 'localhost';
  const url = new URL(req.url, `http://${host}`);
  const event = {
    rawPath: url.pathname,
    rawQueryString: url.search.replace(/^\?/, ''),
    queryStringParameters: Object.fromEntries(url.searchParams.entries()),
    requestContext: { http: { method: req.method, path: url.pathname } },
    headers: req.headers,
    body: rawBody || null,
    isBase64Encoded: false
  };
  const result = await handler(event);
  send(res, result.statusCode, result.headers, result.body);
}

function createServer() {
  return http.createServer((req, res) => {
    const urlPath = req.url || '/';
    if (urlPath.startsWith('/api')) {
      handleApi(req, res).catch((err) => {
        console.error('[server] API error:', err);
        if (!res.headersSent) {
          send(res, 500, { 'Content-Type': 'application/json' }, JSON.stringify({ error: 'Local adapter exploded.' }));
        } else {
          res.end();
        }
      });
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return send(res, 405, { 'Content-Type': 'text/plain' }, 'Method not allowed');
    }
    serveStatic(req, res, urlPath);
  });
}

function startServer(port, host) {
  const { config } = getContext();
  const listenPort = port || config.port;
  const listenHost = host || config.host;
  const server = createServer();
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(listenPort, listenHost, () => resolve(server));
  });
}

module.exports = { createServer, startServer, serveStatic, handleApi };

if (require.main === module) {
  startServer().then((server) => {
    const address = server.address();
    console.log(`Chaos Commerce serving on http://localhost:${address.port}`);
  }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}