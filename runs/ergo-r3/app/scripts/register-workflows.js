'use strict';

const fs = require('fs');
const path = require('path');
const config = require('../backend/lib/config');
const conductor = require('../backend/lib/conductor');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function findSimpleTasks(tasks, found = []) {
  for (const task of tasks || []) {
    if (task.type === 'SIMPLE') found.push(task.name);
    findSimpleTasks(task.loopOver, found);
    for (const branch of task.forkTasks || []) findSimpleTasks(branch, found);
    for (const branch of Object.values(task.decisionCases || {})) findSimpleTasks(branch, found);
    findSimpleTasks(task.defaultCase, found);
  }
  return found;
}

async function waitForConductor(attempts = 30, delayMs = 1000) {
  let lastError;
  for (let i = 0; i < attempts; i += 1) {
    try {
      await conductor.health();
      return;
    } catch (error) {
      lastError = error;
      if (i < attempts - 1) await sleep(delayMs);
    }
  }
  throw new Error(
    `Conductor is not reachable at ${config.conductorUrl}. Start it yourself; this script will not stop, restart, or replace it. Last error: ${lastError ? lastError.message : 'unknown'}`
  );
}

async function registerWorkflows(log = console.log) {
  await waitForConductor();

  const files = fs
    .readdirSync(config.workflowDir)
    .filter((name) => name.endsWith('.json'))
    .sort();

  if (files.length === 0) {
    throw new Error(`No workflow definitions found in ${config.workflowDir}`);
  }

  for (const file of files) {
    const definition = JSON.parse(fs.readFileSync(path.join(config.workflowDir, file), 'utf8'));

    // Worker gate: this project intentionally uses only server-side system
    // tasks so checkout and returns never depend on a separate worker process.
    const simpleTasks = findSimpleTasks(definition.tasks);
    if (simpleTasks.length > 0) {
      throw new Error(
        `${definition.name} contains SIMPLE tasks (${simpleTasks.join(', ')}). ` +
          'Register matching task definitions and run workers, or convert them to system tasks.'
      );
    }

    let exists = true;
    try {
      await conductor.request(`/metadata/workflow/${encodeURIComponent(definition.name)}`);
    } catch (error) {
      if (error.statusCode === 404) exists = false;
      else throw error;
    }

    if (exists) {
      await conductor.request('/metadata/workflow', {
        method: 'PUT',
        body: JSON.stringify([definition])
      });
      log(`Updated workflow ${definition.name} (v${definition.version})`);
    } else {
      await conductor.request('/metadata/workflow', {
        method: 'POST',
        body: JSON.stringify(definition)
      });
      log(`Registered workflow ${definition.name} (v${definition.version})`);
    }
  }

  log('Workflow registration complete. No external workers are required.');
}

if (require.main === module) {
  registerWorkflows().catch((error) => {
    console.error(`Workflow registration failed: ${error.message}`);
    process.exit(1);
  });
}

module.exports = { registerWorkflows, findSimpleTasks };