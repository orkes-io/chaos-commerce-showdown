import { build } from "./build.mjs";
import { registerWorkflows } from "./register.mjs";
import { loadConfig } from "../backend/config.mjs";

const config = loadConfig();

async function findRunningStore() {
  try {
    const response = await fetch(`http://127.0.0.1:${config.port}/api/health`, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(1500)
    });
    if (!response.ok) return false;
    const health = await response.json();
    return health.store === "Chaos Commerce"
      && health.workflows?.checkout === config.checkoutWorkflow
      && health.workflows?.returns === config.returnWorkflow
      && Number(health.workflows?.version) === Number(config.workflowVersion);
  } catch {
    return false;
  }
}

console.log("Chaos Commerce is preparing its questionable inventory...");
await build();
await registerWorkflows();

if (await findRunningStore()) {
  console.log(`\n  Chaos Commerce is already running at http://localhost:${config.port}`);
  console.log("  Workflows were registered/updated. The existing store process was left alone.\n");
} else {
  await import("../backend/server.mjs");
}
