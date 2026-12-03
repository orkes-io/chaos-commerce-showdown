'use strict';

const config = require('../backend/config');
const conductor = require('../backend/conductor');
const { registerAll } = require('./lib/register');

async function main() {
  console.log(`Registering Chaos Commerce workflows with ${config.conductorUrl}`);
  const healthy = await conductor.health();
  if (!healthy) {
    console.error(`Conductor is not reachable at ${config.conductorUrl}.`);
    console.error('Start it yourself (this project never stops/restarts it) and try again.');
    process.exit(1);
  }
  await registerAll();
  console.log('Registration complete. No AI APIs were called. Obviously.');
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});