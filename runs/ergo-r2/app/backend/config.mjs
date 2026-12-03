import { readFileSync } from "node:fs";

const configFile = new URL("../config/store.config.json", import.meta.url);

function numberFrom(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function normalizeConductorUrl(value) {
  const trimmed = String(value || "http://localhost:8080/api").trim().replace(/\/+$/, "");
  try {
    const url = new URL(trimmed);
    if (!url.pathname || url.pathname === "/") url.pathname = "/api";
    return url.toString().replace(/\/+$/, "");
  } catch {
    return trimmed;
  }
}

export function loadConfig() {
  let fileConfig = {};
  try {
    fileConfig = JSON.parse(readFileSync(configFile, "utf8"));
  } catch {
    fileConfig = {};
  }

  const allowedOrigins = process.env.CHAOS_ALLOWED_ORIGINS
    ? process.env.CHAOS_ALLOWED_ORIGINS.split(",").map((origin) => origin.trim()).filter(Boolean)
    : (fileConfig.allowedOrigins || ["*"]);

  return {
    conductorUrl: normalizeConductorUrl(
      process.env.CONDUCTOR_SERVER_URL || process.env.CHAOS_CONDUCTOR_URL || fileConfig.conductorUrl
    ),
    host: process.env.HOST || fileConfig.host || "0.0.0.0",
    port: numberFrom(process.env.PORT, Number(fileConfig.port) || 3000),
    checkoutWorkflow: process.env.CHAOS_CHECKOUT_WORKFLOW || fileConfig.checkoutWorkflow || "chaos_commerce_checkout",
    returnWorkflow: process.env.CHAOS_RETURN_WORKFLOW || fileConfig.returnWorkflow || "chaos_commerce_return",
    workflowVersion: numberFrom(process.env.CHAOS_WORKFLOW_VERSION, Number(fileConfig.workflowVersion) || 1),
    workflowTimeoutMs: numberFrom(process.env.CHAOS_WORKFLOW_TIMEOUT_MS, Number(fileConfig.workflowTimeoutMs) || 20000),
    allowedOrigins
  };
}
