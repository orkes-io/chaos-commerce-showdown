'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const config = require('./config');
const { route } = require('./app');

const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'cache-control': 'no-store'
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1024 * 1024) {
        reject(new Error('Request body too large. Even chaos has limits.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error('Invalid JSON body. The chaos must be properly formatted.'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, pathname) {
  let relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  if (relative.endsWith('/')) relative += 'index.html';

  const filePath = path.resolve(FRONTEND_DIR, relative);
  if (!filePath.startsWith(FRONTEND_DIR + path.sep) && filePath !== FRONTEND_DIR) {
    sendJson(res, 403, { error: 'Forbidden. The shed is off limits.' });
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      // Unknown non-API routes get the storefront, so refreshes on anchors work.
      fs.readFile(path.join(FRONTEND_DIR, 'index.html'), (indexErr, indexData) => {
        if (indexErr) {
          sendJson(res, 404, { error: 'Storefront not found.' });
          return;
        }
        res.writeHead(200, { 'content-type': MIME_TYPES['.html'], 'cache-control': 'no-store' });
        res.end(indexData);
      });
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'content-type': MIME_TYPES[ext] || 'application/octet-stream',
      'cache-control': 'no-store'
    });
    res.end(data);
  });
}

function createServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    try {
      if (pathname === '/api' || pathname.startsWith('/api/')) {
        const body = req.method === 'POST' || req.method === 'PUT' ? await readBody(req) : {};
        const result = await route(req.method, pathname, body);
        sendJson(res, result.status, result.json);
        return;
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { error: 'Method not allowed. Chaos only accepts GET here.' });
        return;
      }

      serveStatic(req, res, pathname);
    } catch (err) {
      const status = err.status && err.status >= 400 && err.status < 500 ? err.status : 502;
      sendJson(res, status, {
        error: 'The chaos engine sputtered.',
        detail: err.message
      });
    }
  });
}

if (require.main === module) {
  const server = createServer();
  server.listen(config.port, config.host, () => {
    // eslint-disable-next-line no-console
    console.log(`Chaos Commerce storefront: http://localhost:${config.port}`);
    // eslint-disable-next-line no-console
    console.log(`Conductor: ${config.conductorUrl}`);
  });
}

module.exports = { createServer };