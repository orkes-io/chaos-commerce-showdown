'use strict';

const config = require('./config');

const TERMINAL = new Set(['COMPLETED', 'FAILED', 'TERMINATED', 'TIMED_OUT']);

class ConductorError extends Error {
  constructor(message, statusCode, details) {
    super(message);
    this.name = 'ConductorError';
    this.statusCode = statusCode || 502;
    this.details = details;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function request(pathname, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.requestTimeoutMs);
  try {
    const response = await fetch(config.conductorUrl + pathname, {
      ...options,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(options.headers || {})
      },
      signal: controller.signal
    });
    const text = await response.text();
    let body = text;
    if (text) {
      try {
        body = JSON.parse(text);
      } catch (_) {
        body = text;
      }
    }
    if (!response.ok) {
      throw new ConductorError(
        `Conductor ${options.method || 'GET'} ${pathname} failed with ${response.status}: ${String(text).slice(0, 300)}`,
        response.status >= 500 ? 502 : response.status,
        body
      );
    }
    return body;
  } catch (error) {
    if (error instanceof ConductorError) throw error;
    throw new ConductorError(
      `Cannot reach Conductor at ${config.conductorUrl}: ${error.message}`,
      502,
      { cause: error.message }
    );
  } finally {
    clearTimeout(timer);
  }
}

async function startWorkflow(name, input) {
  const result = await request(`/workflow/${encodeURIComponent(name)}`, {
    method: 'POST',
    body: JSON.stringify(input || {})
  });
  if (typeof result === 'string') return result;
  if (result && result.workflowId) return result.workflowId;
  throw new ConductorError(`Conductor did not return a workflow id for ${name}`, 502, result);
}

async function getExecution(workflowId) {
  return request(`/workflow/${encodeURIComponent(workflowId)}?includeTasks=true`);
}

async function executeWorkflow(name, input) {
  const workflowId = await startWorkflow(name, input);
  const deadline = Date.now() + config.workflowTimeoutMs;
  let execution = null;

  while (Date.now() < deadline) {
    execution = await getExecution(workflowId);
    if (TERMINAL.has(execution.status)) {
      return execution;
    }
    await sleep(config.pollIntervalMs);
  }

  throw new ConductorError(
    `Workflow ${name} (${workflowId}) did not finish within ${config.workflowTimeoutMs}ms`,
    504,
    { workflowId, status: execution ? execution.status : 'UNKNOWN' }
  );
}

async function health() {
  return request('/health');
}

module.exports = {
  ConductorError,
  startWorkflow,
  getExecution,
  executeWorkflow,
  health,
  request
};