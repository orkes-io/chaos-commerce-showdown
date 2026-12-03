'use strict';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class ConductorClient {
  constructor(baseUrl, options = {}) {
    this.baseUrl = String(baseUrl).replace(/\/+$/, '');
    this.retries = options.retries ?? 3;
    this.retryDelayMs = options.retryDelayMs ?? 250;
  }

  async request(path, { method = 'GET', body, retries = this.retries } = {}) {
    let lastError;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const response = await fetch(`${this.baseUrl}${path}`, {
          method,
          headers: body !== undefined ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
          body: body !== undefined ? JSON.stringify(body) : undefined
        });
        const text = await response.text();
        if (!response.ok) {
          const err = new Error(`Conductor ${method} ${path} -> ${response.status}: ${text.slice(0, 300)}`);
          err.status = response.status;
          // 4xx other than 409/429 will not improve with retries.
          if (response.status >= 400 && response.status < 500 && response.status !== 409 && response.status !== 429) {
            err.noRetry = true;
          }
          throw err;
        }
        if (!text) return null;
        try {
          return JSON.parse(text);
        } catch (_) {
          return text;
        }
      } catch (err) {
        lastError = err;
        if (err.noRetry || attempt === retries) break;
        await sleep(this.retryDelayMs * (attempt + 1));
      }
    }
    throw lastError;
  }

  health() {
    return this.request('/health', { retries: 1 });
  }

  registerWorkflow(definition) {
    return this.request('/metadata/workflow?overwrite=true', { method: 'POST', body: definition, retries: 2 });
  }

  async startWorkflow(name, input, correlationId) {
    const query = correlationId ? `?correlationId=${encodeURIComponent(correlationId)}` : '';
    const id = await this.request(`/workflow/${encodeURIComponent(name)}${query}`, {
      method: 'POST',
      body: input || {},
      retries: 2
    });
    if (!id || typeof id !== 'string') {
      throw new Error(`Conductor did not return a workflow id for ${name}: ${JSON.stringify(id)}`);
    }
    return id;
  }

  getWorkflow(id, includeTasks = false) {
    return this.request(`/workflow/${encodeURIComponent(id)}?includeTasks=${includeTasks ? 'true' : 'false'}`, { retries: 2 });
  }

  retryWorkflow(id) {
    return this.request(`/workflow/${encodeURIComponent(id)}/retry`, { method: 'POST', retries: 1 });
  }

  async waitForCompletion(id, timeoutMs = 20000) {
    const deadline = Date.now() + timeoutMs;
    let lastStatus = 'UNKNOWN';
    while (Date.now() < deadline) {
      const wf = await this.getWorkflow(id, false);
      lastStatus = wf.status;
      if (wf.status === 'COMPLETED') return wf;
      if (wf.status === 'FAILED' || wf.status === 'TIMED_OUT' || wf.status === 'TERMINATED') {
        const err = new Error(`Workflow ${id} ended as ${wf.status}: ${wf.reasonForIncompletion || 'no reason'}`);
        err.workflow = wf;
        err.terminal = true;
        throw err;
      }
      await sleep(150);
    }
    const err = new Error(`Timed out waiting for workflow ${id} (last status ${lastStatus})`);
    err.timeout = true;
    throw err;
  }

  async execute(name, input, { correlationId, timeoutMs = 20000 } = {}) {
    let workflowId = await this.startWorkflow(name, input, correlationId);
    try {
      const wf = await this.waitForCompletion(workflowId, timeoutMs);
      return { workflowId, output: wf.output || {}, status: wf.status };
    } catch (err) {
      if (!err.terminal) throw err;
      // One automatic retry of the failed execution, then a fresh execution.
      try {
        await this.retryWorkflow(workflowId);
        const wf = await this.waitForCompletion(workflowId, timeoutMs);
        return { workflowId, output: wf.output || {}, status: wf.status };
      } catch (_) {
        workflowId = await this.startWorkflow(name, input, correlationId);
        const wf = await this.waitForCompletion(workflowId, timeoutMs);
        return { workflowId, output: wf.output || {}, status: wf.status };
      }
    }
  }
}

module.exports = { ConductorClient };