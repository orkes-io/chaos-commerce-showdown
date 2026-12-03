'use strict';

const config = require('./config');

async function request(method, path, body, { retries = 2, timeoutMs = config.requestTimeoutMs } = {}) {
  const url = `${config.conductorUrl}${path}`;
  let lastError;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method,
        headers: body !== undefined ? { 'content-type': 'application/json' } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal
      });
      clearTimeout(timer);

      const text = await response.text();
      let parsed = text;
      if (text) {
        try {
          parsed = JSON.parse(text);
        } catch (err) {
          // Plain-text responses (workflow ids, etc.) stay as strings.
        }
      }

      if (!response.ok) {
        const error = new Error(
          `Conductor ${method} ${path} failed: HTTP ${response.status} ${typeof parsed === 'string' ? parsed : JSON.stringify(parsed)}`
        );
        error.status = response.status;
        error.body = parsed;
        // 4xx is a caller problem; retrying will not help.
        if (response.status >= 400 && response.status < 500) throw error;
        lastError = error;
      } else {
        return parsed;
      }
    } catch (err) {
      clearTimeout(timer);
      if (err.status && err.status >= 400 && err.status < 500) throw err;
      lastError = err;
    }

    if (attempt < retries) {
      await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
    }
  }

  throw lastError || new Error(`Conductor ${method} ${path} failed`);
}

async function health() {
  try {
    const result = await request('GET', '/admin/health', undefined, { retries: 0, timeoutMs: 3000 });
    return Boolean(result && result.healthy !== false);
  } catch (err) {
    // Older servers expose health at /health; try that before giving up.
    try {
      const result = await request('GET', '/health', undefined, { retries: 0, timeoutMs: 3000 });
      return Boolean(result && result.healthy !== false);
    } catch (err2) {
      return false;
    }
  }
}

async function registerTaskDefinitions(defs) {
  try {
    await request('POST', '/metadata/taskdefs', defs, { retries: 1 });
  } catch (err) {
    // Already registered: update in place.
    await request('PUT', '/metadata/taskdefs', defs, { retries: 1 });
  }
}

async function registerWorkflow(definition) {
  // PUT creates or updates, so `npm start` is idempotent.
  const result = await request('PUT', '/metadata/workflow', [definition], { retries: 1 });
  return result;
}

async function startWorkflow(name, input, correlationId) {
  const body = {
    name,
    version: config.workflowVersion,
    input: input || {},
    correlationId: correlationId || undefined
  };
  const workflowId = await request('POST', '/workflow', body, { retries: 0 });
  if (!workflowId || typeof workflowId !== 'string') {
    throw new Error(`Conductor did not return a workflow id for ${name}: ${JSON.stringify(workflowId)}`);
  }
  return workflowId;
}

async function getWorkflow(workflowId) {
  return request('GET', `/workflow/${encodeURIComponent(workflowId)}?includeTasks=true`, undefined, {
    retries: 2
  });
}

async function getWorkflowStatus(workflowId) {
  return request('GET', `/workflow/${encodeURIComponent(workflowId)}/status`, undefined, { retries: 2 });
}

module.exports = {
  request,
  health,
  registerTaskDefinitions,
  registerWorkflow,
  startWorkflow,
  getWorkflow,
  getWorkflowStatus
};