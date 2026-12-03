'use strict';

const fs = require('fs');
const path = require('path');
const conductor = require('../../backend/conductor');

const WORKFLOW_DIR = path.join(__dirname, '..', '..', 'workflows');

async function registerAll({ log = console.log } = {}) {
  const taskDefsPath = path.join(WORKFLOW_DIR, 'task-defs.json');
  const taskDefs = JSON.parse(fs.readFileSync(taskDefsPath, 'utf8'));
  await conductor.registerTaskDefinitions(taskDefs);
  log(`Registered ${taskDefs.length} task definitions`);

  const files = fs
    .readdirSync(WORKFLOW_DIR)
    .filter((file) => file.endsWith('.json') && file !== 'task-defs.json')
    .sort();

  const registered = [];
  for (const file of files) {
    const definition = JSON.parse(fs.readFileSync(path.join(WORKFLOW_DIR, file), 'utf8'));
    await conductor.registerWorkflow(definition);
    registered.push(`${definition.name} v${definition.version}`);
    log(`Registered workflow ${definition.name} v${definition.version}`);
  }

  return { taskDefs: taskDefs.length, workflows: registered };
}

module.exports = { registerAll, WORKFLOW_DIR };