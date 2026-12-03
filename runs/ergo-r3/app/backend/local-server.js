'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const config = require('./lib/config');
const { route, CORS_HEADERS } = require('./lib/router');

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
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json'
};

function send(res, statusCode, headers, body) {
  res.writeHead(statusCode, headers);
  res.end(body);
}

function serveStatic(req, res, pathname) {
  const requested = pathname === '/' ? '/index.html' : pathname;
  const safePath = path.normalize(decodeURIComponent(requested)).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(config.frontendDir, safePath);

  if (!filePath.startsWith(config.frontendDir)) {
    send(res, 403, { 'Content-Type': 'text/plain' }, 'Forbidden');
    return;
  }

  fs.stat(filePath, (statError, stat) => {
    if (!statError && stat.isDirectory()) filePath = path.join(filePath, 'index.html');
    fs.readFile(filePath, (readError, data) => {
      if (readError) {
        // Single-page fallback: unknown non-API routes render the store.
        if (!path.extname(filePath)) {
          fs.readFile(path.join(config.frontendDir, 'index.html'), (fallbackError, fallback) => {
            if (fallbackError) {
              send(res, 404, { 'Content-Type': 'text/plain' }, 'Not found');
              return;
            }
            send(res, 200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' }, fallback);
          });
          return;
        }
        send(res, 404, { 'Content-Type': 'text/plain' }, 'Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      send(
        res,
        200,
        {
          'Content-Type': MIME[ext] || 'application/octet-stream',
          'Cache-Control': ext === '.html' || ext === '.json' ? 'no-cache' : 'public, max-age=300'
        },
        data
      );
    });
  });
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
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function createServer() {
  return http.createServer(async (req, res) => {
    let url;
    try {
      url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    } catch (_) {
      send(res, 400, { 'Content-Type': 'text/plain' }, 'Bad request');
      return;
    }

    if (url.pathname.startsWith('/api') || url.pathname === '/health') {
      let body = {};
      if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
        try {
          const raw = await readBody(req);
          body = raw ? JSON.parse(raw) : {};
        } catch (error) {
          send(
            res,
            400,
            { 'Content-Type': 'application/json', ...CORS_HEADERS },
            JSON.stringify({ ok: false, error: error.message || 'Invalid JSON body.' })
          );
          return;
        }
      }

      try {
        const result = await route(req.method, url.pathname, body, Object.fromEntries(url.searchParams));
        send(res, result.statusCode, result.headers, result.body);
      } catch (error) {
        console.error('API error:', error);
        send(
          res,
          error.statusCode || 502,
          { 'Content-Type': 'application/json', ...CORS_HEADERS },
          JSON.stringify({
            ok: false,
            error: error.message || 'Unexpected chaos.',
            details: error.details || null
          })
        );
      }
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      send(res, 405, { 'Content-Type': 'text/plain' }, 'Method not allowed');
      return;
    }

    serveStatic(req, res, url.pathname);
  });
}

function startServer(port = config.port, host = config.host) {
  const server = createServer();
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const actualPort = server.address().port;
      console.log('');
      console.log('  CHAOS COMMERCE is open for regrettable business');
      console.log(`  Store:     http://localhost:${actualPort}`);
      console.log(`  Conductor: ${config.conductorUrl}`);
      console.log(`  Checkout:  ${config.checkoutWorkflow}`);
      console.log(`  Returns:   ${config.returnsWorkflow}`);
      console.log('');
      resolve(server);
    });
  });
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error('Failed to start Chaos Commerce:', error.message);
    process.exit(1);
  });
}

module.exports = { createServer, startServer };