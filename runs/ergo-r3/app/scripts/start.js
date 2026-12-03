'use strict';

const http = require('http');
const config = require('../backend/lib/config');
const { startServer } = require('../backend/local-server');

let starting = false;

function launch() {
  if (starting) return;
  starting = true;
  startServer().catch((error) => {
    console.error('Failed to start Chaos Commerce:', error.message);
    process.exit(1);
  });
}

// If a previous `npm start` is still serving the store, do not fight it for
// the port. Registration has already happened at this point, so the command
// is effectively idempotent.
const probe = http.get(
  {
    host: '127.0.0.1',
    port: config.port,
    path: '/api/health',
    timeout: 1500
  },
  (response) => {
    response.resume();
    if (response.statusCode === 200) {
      console.log(`Chaos Commerce is already running at http://localhost:${config.port}`);
      console.log('Workflows were re-registered. Nothing else to do.');
      process.exit(0);
    }
    launch();
  }
);

probe.on('error', launch);
probe.on('timeout', () => {
  probe.destroy();
  launch();
});