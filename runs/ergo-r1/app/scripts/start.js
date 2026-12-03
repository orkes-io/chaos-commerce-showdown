'use strict';

const config = require('../backend/config');
const conductor = require('../backend/conductor');
const { registerAll } = require('./lib/register');
const { createServer } = require('../backend/server');

const HEALTH_ATTEMPTS = 60;
const HEALTH_DELAY_MS = 1000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForConductor() {
  for (let attempt = 1; attempt <= HEALTH_ATTEMPTS; attempt += 1) {
    if (await conductor.health()) return true;
    if (attempt === 1) {
      console.log(`Waiting for Conductor at ${config.conductorUrl} ...`);
    }
    await sleep(HEALTH_DELAY_MS);
  }
  return false;
}

async function main() {
  console.log('============================================================');
  console.log(' CHAOS COMMERCE — going out of business since 1997');
  console.log('============================================================');

  const healthy = await waitForConductor();
  if (!healthy) {
    console.error(`Conductor did not answer at ${config.conductorUrl}.`);
    console.error('This project expects an existing Conductor server and will not start one.');
    process.exit(1);
  }
  console.log(`Conductor is healthy at ${config.conductorUrl}`);

  await registerAll();

  const server = createServer();
  server.listen(config.port, config.host, () => {
    console.log('');
    console.log(`Storefront:  http://localhost:${config.port}`);
    console.log(`API health:  http://localhost:${config.port}/api/health`);
    console.log(`Workflows:   ${config.checkoutWorkflow}, ${config.returnsWorkflow}`);
    console.log('');
    console.log('Checkout always completes. Returns always reach a decision.');
    console.log('No AI APIs are called at runtime. Press Ctrl+C to close the shop.');
  });

  const shutdown = () => {
    console.log('\nClosing the shop. The pigeons will miss you.');
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Startup failed:', err.message);
  process.exit(1);
});