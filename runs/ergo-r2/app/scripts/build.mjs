import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const frontend = new URL("frontend/", root);
const dist = new URL("dist/", root);

export async function build() {
  const config = JSON.parse(await readFile(new URL("config/store.config.json", root), "utf8"));
  const configuredApiBaseUrl = process.env.CHAOS_API_BASE_URL?.trim()
    ? process.env.CHAOS_API_BASE_URL
    : config.frontend?.apiBaseUrl;
  const apiBaseUrl = String(configuredApiBaseUrl ?? "").trim().replace(/\/+$/, "");

  await rm(dist, { recursive: true, force: true });
  await mkdir(dist, { recursive: true });
  await cp(frontend, dist, { recursive: true });
  await cp(new URL("shared/catalog.cjs", root), new URL("catalog.js", dist));

  const browserConfig = {
    apiBaseUrl,
    storeName: "Chaos Commerce",
    currency: "USD"
  };

  await writeFile(
    new URL("config.js", dist),
    `window.CHAOS_CONFIG = Object.freeze(${JSON.stringify(browserConfig, null, 2)});\n`,
    "utf8"
  );
  await cp(new URL("index.html", dist), new URL("404.html", dist));

  console.log(`Built frontend into ${fileURLToPath(dist)}`);
  console.log(apiBaseUrl ? `Frontend API: ${apiBaseUrl}` : "Frontend API: same origin");
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  await build();
}
