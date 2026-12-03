'use strict';

const { loadConfig } = require('../backend/config');
const { ConductorClient } = require('../backend/conductor');
const { registerWorkflows } = require('./register-workflows');
const { startServer } = require('../backend/local-server');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForConductor(conductor, timeoutMs = 60000) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const health = await conductor.health();
      if (health && health.healthy !== false) return health;
    } catch (err) {
      lastError = err;
    }
    await sleep(1000);
  }
  throw new Error(`Conductor did not become healthy at ${conductor.baseUrl} within ${timeoutMs / 1000}s: ${lastError ? lastError.message : 'no response'}`);
}

async function main() {
  const config = loadConfig();
  const conductor = new ConductorClient(config.conductorUrl);

  console.log('');
  console.log('  CHAOS COMMERCE — one command, zero dignity');
  console.log('  ──────────────────────────────────────────');
  console.log(`  Conductor API : ${config.conductorUrl}`);
  console.log(`  Store URL     : http://localhost:${config.port}`);
  console.log('');

  process.stdout.write('  Waiting for Conductor... ');
  await waitForConductor(conductor);
  console.log('healthy.');

  console.log('  Registering workflows:');
  await registerWorkflows(conductor);

  let server;
  try {
    server = await startServer();
  } catch (err) {
    if (err.code === 'EADDRINUSE') {
      try {
        const response = await fetch(`http://localhost:${config.port}/api/health`);
        const health = await response.json();
        if (response.ok && health.ok && health.store === config.storeName) {
          console.log(`  🛒 ${config.storeName} is already running at http://localhost:${config.port}`);
          console.log('  Workflows are registered. Nothing else to do.');
          return null;
        }
      } catch (_) {
        // Not our store; fall through to the normal error.
      }
    }
    throw err;
  }
  const address = server.address();
  const port = address && address.port ? address.port : config.port;

  console.log('');
  console.log(`  🛒 Store is open at http://localhost:${port}`);
  console.log(`  🎭 Conductor UI: ${config.conductorUi}`);
  console.log('  🧾 Try a return with demo order DEMO-ORDER-666');
  console.log('  Press Ctrl+C to close the store. Conductor will be left alone.');
  console.log('');

  const shutdown = (signal) => {
    console.log(`\n  Received ${signal}. Closing the store (Conductor keeps running).`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  return server;
}

if (require.main === module) {
  main().catch((err) => {
    console.error('');
    console.error(`  Startup failed: ${err.message}`);
    console.error('  The store refuses to open without Conductor. It has standards (one).');
    process.exit(1);
  });
}

module.exports = { main, waitForConductor };