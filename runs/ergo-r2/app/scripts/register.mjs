import { readFile } from "node:fs/promises";
import { loadConfig } from "../backend/config.mjs";

const config = loadConfig();
const workflowFiles = [
  {
    file: new URL("../workflows/checkout.json", import.meta.url),
    name: config.checkoutWorkflow
  },
  {
    file: new URL("../workflows/return.json", import.meta.url),
    name: config.returnWorkflow
  }
];

async function request(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      accept: "application/json",
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...options.headers
    },
    signal: AbortSignal.timeout(8000)
  });
  const text = await response.text();
  return { response, text };
}

async function waitForConductor() {
  const deadline = Date.now() + 20000;
  let lastError;

  while (Date.now() < deadline) {
    try {
      const { response, text } = await request(`${config.conductorUrl}/health`);
      if (response.ok) return;
      lastError = new Error(`Health returned ${response.status}: ${text.slice(0, 200)}`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  throw new Error(
    `Conductor is not reachable at ${config.conductorUrl}. ` +
    `Start it separately or set CONDUCTOR_SERVER_URL. Last error: ${lastError?.message || "unknown"}`
  );
}

async function registerDefinition(definition) {
  const definitionUrl = `${config.conductorUrl}/metadata/workflow/${encodeURIComponent(definition.name)}?version=${encodeURIComponent(definition.version)}`;
  const existing = await request(definitionUrl);

  const isUpdate = existing.response.ok;
  const url = isUpdate
    ? `${config.conductorUrl}/metadata/workflow?overwrite=true`
    : `${config.conductorUrl}/metadata/workflow`;
  const method = isUpdate ? "PUT" : "POST";

  let { response, text } = await request(url, {
    method,
    body: JSON.stringify([definition])
  });

  if (!response.ok && !isUpdate) {
    ({ response, text } = await request(`${config.conductorUrl}/metadata/workflow?overwrite=true`, {
      method: "PUT",
      body: JSON.stringify([definition])
    }));
  }

  if (!response.ok) {
    throw new Error(
      `Could not register ${definition.name}: HTTP ${response.status} ${text.slice(0, 1000)}`
    );
  }

  const verify = await request(definitionUrl);
  if (!verify.response.ok) {
    throw new Error(`Registration verification failed for ${definition.name}: HTTP ${verify.response.status}`);
  }

  console.log(`${isUpdate ? "Updated" : "Registered"} ${definition.name} v${definition.version}`);
}

export async function registerWorkflows() {
  await waitForConductor();
  for (const workflow of workflowFiles) {
    const definition = JSON.parse(await readFile(workflow.file, "utf8"));
    definition.name = workflow.name;
    definition.version = config.workflowVersion;
    await registerDefinition(definition);
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  try {
    await registerWorkflows();
  } catch (error) {
    console.error(`Workflow registration failed: ${error.message}`);
    process.exit(1);
  }
}
