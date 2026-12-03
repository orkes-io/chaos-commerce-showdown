const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class ConductorError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = "ConductorError";
    Object.assign(this, details);
  }
}

async function responseText(response) {
  const text = await response.text();
  if (!response.ok) {
    throw new ConductorError(`Conductor returned HTTP ${response.status}`, {
      statusCode: response.status,
      responseBody: text.slice(0, 2000)
    });
  }
  return text;
}

export async function checkConductorHealth(config) {
  const response = await fetch(`${config.conductorUrl}/health`, {
    headers: { accept: "application/json"},
    signal: AbortSignal.timeout(4000)
  });
  const text = await responseText(response);
  try {
    return JSON.parse(text);
  } catch {
    return { healthy: true, raw: text };
  }
}

export async function startWorkflow(config, name, input, correlationId) {
  const response = await fetch(`${config.conductorUrl}/workflow`, {
    method: "POST",
    headers: {
      accept: "text/plain, application/json",
      "content-type": "application/json"
    },
    body: JSON.stringify({
      name,
      version: config.workflowVersion,
      input,
      correlationId
    }),
    signal: AbortSignal.timeout(8000)
  });

  let text = (await responseText(response)).trim();
  if (text.startsWith('"') && text.endsWith('"')) text = text.slice(1, -1);
  if (!text) throw new ConductorError("Conductor did not return a workflow execution ID");
  return text;
}

export async function getExecution(config, workflowId) {
  const response = await fetch(
    `${config.conductorUrl}/workflow/${encodeURIComponent(workflowId)}?includeTasks=true`,
    {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(5000)
    }
  );
  return JSON.parse(await responseText(response));
}

export async function runWorkflow(config, name, input, correlationId) {
  const workflowId = await startWorkflow(config, name, input, correlationId);
  const deadline = Date.now() + config.workflowTimeoutMs;
  let lastExecution = null;
  let lastPollError = null;

  while (Date.now() < deadline) {
    try {
      lastExecution = await getExecution(config, workflowId);
      lastPollError = null;
    } catch (error) {
      // A just-started execution can briefly be unavailable through the read API.
      // Keep the shopper's request alive until the deadline instead of inventing a result.
      lastPollError = error;
      await sleep(150);
      continue;
    }

    if (lastExecution.status === "COMPLETED") {
      return { workflowId, execution: lastExecution };
    }
    if (["FAILED", "TIMED_OUT", "TERMINATED"].includes(lastExecution.status)) {
      const failedTask = (lastExecution.tasks || []).find((task) =>
        ["FAILED", "TIMED_OUT", "FAILED_WITH_TERMINAL_ERROR"].includes(task.status)
      );
      throw new ConductorError(`Workflow ended with ${lastExecution.status}`, {
        workflowId,
        workflowStatus: lastExecution.status,
        failedTask: failedTask?.referenceTaskName || failedTask?.taskReferenceName,
        reason: failedTask?.reasonForIncompletion || lastExecution.reasonForIncompletion
      });
    }
    await sleep(120);
  }

  throw new ConductorError("Timed out waiting for the Conductor workflow", {
    workflowId,
    workflowStatus: lastExecution?.status || "UNKNOWN",
    reason: lastPollError?.message
  });
}
