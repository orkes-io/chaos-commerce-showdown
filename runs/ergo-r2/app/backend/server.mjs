import http from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { handleApi } from "./app.mjs";
import { loadConfig } from "./config.mjs";

const config = loadConfig();
const distDirectory = fileURLToPath(new URL("../dist/", import.meta.url));
const distRoot = path.resolve(distDirectory);

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8"
};

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(payload));
}

async function serveStatic(request, response, pathname) {
  if (!["GET", "HEAD"].includes(request.method)) {
    response.writeHead(405, { allow: "GET, HEAD" });
    response.end("Method not allowed");
    return;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    response.writeHead(400);
    response.end("Bad request");
    return;
  }

  const relativePath = decodedPath === "/" ? "index.html" : decodedPath.replace(/^\/+/, "");
  let filePath = path.resolve(distRoot, relativePath);

  if (filePath !== distRoot && !filePath.startsWith(`${distRoot}${path.sep}`)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  try {
    const fileStat = await stat(filePath);
    if (fileStat.isDirectory()) filePath = path.join(filePath, "index.html");
    await stat(filePath);
  } catch {
    filePath = path.join(distRoot, "index.html");
  }

  const extension = path.extname(filePath).toLowerCase();
  response.writeHead(200, {
    "content-type": mimeTypes[extension] || "application/octet-stream",
    "cache-control": extension === ".html" || filePath.endsWith("config.js")
      ? "no-store"
      : "public, max-age=300",
    "x-content-type-options": "nosniff"
  });

  if (request.method === "HEAD") {
    response.end();
    return;
  }
  const stream = createReadStream(filePath);
  stream.on("error", () => {
    if (!response.headersSent) {
      response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    }
    response.end("Not found");
  });
  stream.pipe(response);
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);

  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
    const chunks = [];
    let size = 0;
    let tooLarge = false;

    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > 1024 * 1024) {
        tooLarge = true;
        chunks.length = 0;
      } else if (!tooLarge) {
        chunks.push(chunk);
      }
    });

    request.on("end", async () => {
      if (tooLarge) {
        sendJson(response, 413, {
          ok: false,
          error: { code: "TOO_LARGE", message: "That request is too large for our tiny warehouse." }
        });
        return;
      }

      try {
        const result = await handleApi({
          method: request.method,
          path: `${url.pathname}${url.search}`,
          headers: request.headers,
          body: Buffer.concat(chunks).toString("utf8")
        }, config);
        response.writeHead(result.statusCode, result.headers);
        response.end(result.body);
      } catch {
        sendJson(response, 500, {
          ok: false,
          error: { code: "SERVER_ERROR", message: "The server tripped over a cable." }
        });
      }
    });

    request.on("error", () => {
      if (!response.headersSent) sendJson(response, 400, { ok: false, error: { message: "Bad request" } });
    });
    return;
  }

  await serveStatic(request, response, url.pathname);
});

server.listen(config.port, config.host, () => {
  console.log(`\n  CHAOS COMMERCE is open at http://localhost:${config.port}`);
  console.log(`  Conductor API: ${config.conductorUrl}`);
  console.log("  Checkout: always completes. Returns: always decided. AI: nowhere.\n");
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${config.port} is already in use. Set PORT or stop the other process; Conductor was not touched.`);
  } else {
    console.error(error);
  }
  process.exitCode = 1;
});

function shutdown() {
  server.close(() => process.exit(0));
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
