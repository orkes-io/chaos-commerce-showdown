import { handleApi } from "./app.mjs";
import { loadConfig } from "./config.mjs";

const config = loadConfig();

export async function handler(event = {}) {
  const method = event.requestContext?.http?.method || event.httpMethod || "GET";
  const path = event.rawPath || event.path || "/api/health";
  const queryString = event.rawQueryString ? `?${event.rawQueryString}` : "";
  let body = event.body || "";

  if (event.isBase64Encoded && typeof body === "string") {
    body = Buffer.from(body, "base64").toString("utf8");
  }

  if (path === "/" && method.toUpperCase() === "GET") {
    return {
      statusCode: 200,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "access-control-allow-origin": "*"
      },
      body: JSON.stringify({
        ok: true,
        store: "Chaos Commerce API",
        health: "/api/health",
        products: "/api/products",
        checkout: "POST /api/checkout",
        returns: "POST /api/returns"
      })
    };
  }

  return handleApi({
    method,
    path: `${path}${queryString}`,
    headers: event.headers || {},
    body
  }, config);
}
