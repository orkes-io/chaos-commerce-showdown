'use strict';

const fs = require('fs');
const path = require('path');
const { loadConfig } = require('../backend/config');
const { ConductorClient } = require('../backend/conductor');

const WORKFLOW_DIR = path.join(__dirname, '..', 'workflows');

function loadWorkflowDefinitions() {
  return fs.readdirSync(WORKFLOW_DIR)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => ({
      file,
      definition: JSON.parse(fs.readFileSync(path.join(WORKFLOW_DIR, file), 'utf8'))
    }));
}

async function registerWorkflows(conductor, logger = console) {
  const definitions = loadWorkflowDefinitions();
  const registered = [];
  for (const { file, definition } of definitions) {
    await conductor.registerWorkflow(definition);
    registered.push({ file, name: definition.name, version: definition.version });
    logger.log(`  ✓ registered ${definition.name} v${definition.version} (${file})`);
  }
  return registered;
}

async function main() {
  const config = loadConfig();
  const conductor = new ConductorClient(config.conductorUrl);
  console.log(`Registering Chaos Commerce workflows with ${config.conductorUrl}`);
  await conductor.health();
  const registered = await registerWorkflows(conductor);
  console.log(`Registered ${registered.length} workflows.`);
  return registered;
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`Workflow registration failed: ${err.message}`);
    process.exit(1);
  });
}

module.exports = { registerWorkflows, loadWorkflowDefinitions, main };