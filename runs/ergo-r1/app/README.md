# Chaos Commerce

> **Going out of business since 1997.** The store so bad shoppers wonder how it is still
> in business — ridiculous prices, five-star reviews full of fury, two-star reviews full
> of praise, a one-star button that dodges the cursor, and a returns process buried in
> pointless checks.

Behind the jokes, two things are serious:

- **Checkout always completes.**
- **Every return reaches a decision.**

Both run as **Conductor workflows** on the existing Conductor server. No AI APIs are
called at runtime. The frontend is static (GitHub Pages-ready); the backend is a
zero-dependency Node.js app that runs locally and deploys to AWS Lambda.

---

## Quick start (one command)

Prerequisites:

- Node.js 18+ (tested on Node 22)
- The Conductor server already running at `http://localhost:8080` (API at `/api`)

```bash
npm start
```

That single command:

1. Waits for Conductor to be healthy (it never starts, stops, restarts, or replaces it).
2. Registers task definitions and both workflows (idempotent).
3. Starts the backend API and serves the storefront at **http://localhost:3000**.

Open **http://localhost:3000**. Press `Ctrl+C` to close the shop.

Other commands:

| Command | What it does |
| --- | --- |
| `npm run register` | Register workflows only, then exit |
| `npm test` | Run end-to-end workflow tests against Conductor |
| `npm run build:pages` | Build the GitHub Pages bundle into `docs/` |
| `npm run build:lambda` | Build the AWS Lambda bundle into `dist/` |

---

## Architecture

```
Browser (static frontend, GitHub Pages or localhost:3000)
        │  JSON over HTTP
        ▼
Backend API (Node http locally / AWS Lambda in production)
        │  Conductor REST API (CONDUCTOR_URL)
        ▼
Conductor Server (existing, http://localhost:8080/api)
        ├── chaos_checkout  → always COMPLETED
        └── chaos_returns   → always COMPLETED with a decision
```

- **Frontend** (`frontend/`): plain HTML/CSS/JS, no build step and no external assets.
- **Backend** (`backend/`): zero npm dependencies. `server.js` serves the static frontend
  and the JSON API locally; `lambda.js` is the API Gateway / Function URL handler.
- **Workflows** (`workflows/`): self-contained Conductor definitions using built-in
  `INLINE`, `SWITCH`, `WAIT`, and `NOOP` tasks. There are **no worker processes** and no
  outbound calls, so there is nothing extra to keep alive and nothing external to fail.

### Why checkout always completes

- Every task that could conceivably fail is marked `optional: true`. Conductor records it
  as `COMPLETED_WITH_ERRORS` and the workflow continues.
- The final `finalize` task depends **only on workflow input**, never on a previous task's
  output. Even if every earlier task failed, a valid confirmation is produced.
- The warehouse `SWITCH` has a `defaultCase`, so unknown warehouses still route.
- No external services, workers, or AI calls are involved. Task definitions add retries
  for the compute tasks.
- The backend also synthesizes a confirmation from workflow input if a completed
  execution is missing output (belt and braces).

### Why every return reaches a decision

- The decision is a deterministic function of `(orderId, reason, itemId)` computed inside
  the workflow. Four outcomes: `APPROVED_REFUND`, `APPROVED_STORE_CREDIT`,
  `DENIED_KEEP_ITEM`, `DENIED_RETURN_TO_SENDER`.
- The routing `SWITCH` recomputes the same decision with a `try/catch` fallback and a
  `defaultCase`; the final decision task recomputes it again from workflow input only.
- All branches converge on the final decision, so every execution ends `COMPLETED` with
  a decision, a message, a chaos roll, and an appeal instruction.

### Runtime AI

None. There are no `LLM_*` tasks, no provider SDKs, and no AI HTTP calls. `npm test`
asserts the workflows complete without any AI involvement.

---

## Configuration

### Backend / Conductor URL

Configuration is read from environment variables first, then `config/config.json`, then
defaults. Copy the example to customize:

```bash
cp config/config.example.json config/config.json
```

| Setting | Env var | `config.json` key | Default |
| --- | --- | --- | --- |
| Conductor API URL | `CONDUCTOR_URL` | `conductorUrl` | `http://localhost:8080/api` |
| HTTP port | `PORT` | `port` | `3000` |
| Bind host | `HOST` | `host` | `0.0.0.0` |
| Checkout workflow | `CHAOS_CHECKOUT_WORKFLOW` | `checkoutWorkflow` | `chaos_checkout` |
| Returns workflow | `CHAOS_RETURNS_WORKFLOW` | `returnsWorkflow` | `chaos_returns` |
| Workflow version | `CHAOS_WORKFLOW_VERSION` | `workflowVersion` | `1` |
| Conductor request timeout | `CHAOS_REQUEST_TIMEOUT_MS` | `requestTimeoutMs` | `10000` |
| Config file path | `CHAOS_CONFIG` | — | `config/config.json` |

**The Conductor URL is always read from configuration** — never hardcoded in application
logic.

### Frontend API base

`frontend/config.js` sets `window.CHAOS_CONFIG.apiBase`:

- Local dev: `''` (same origin as the Node server on port 3000).
- GitHub Pages: your Lambda Function URL / API Gateway URL.

`CHAOS_API_BASE=https://... npm run build:pages` writes this value into `docs/config.js`
automatically.

---

## API

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Store + Conductor health |
| GET | `/api/products` | Product catalog with reviews |
| GET | `/api/products/:id` | One product |
| POST | `/api/checkout` | Start `chaos_checkout`; body `{ customer, cardNumber, items: [{id, qty}] }` |
| GET | `/api/checkout/:workflowId` | Progress, status, and final confirmation |
| POST | `/api/returns` | Start `chaos_returns`; body `{ orderId, email, itemId, reason, checks }` |
| GET | `/api/returns/:workflowId` | Progress, status, and final decision |

Prices are computed server-side from the catalog. The browser never sets the price. Only
the card's last four digits are passed to Conductor; the full number is discarded.

---

## Tests

```bash
npm test
```

The test suite registers the workflows, runs checkout through all three warehouses plus
the default branch, and runs returns with inputs covering all four decisions. It asserts
that every execution ends `COMPLETED`, every task settles, checkout output is a valid
confirmation, and every return produces a decision. It runs against the Conductor server
configured by `CONDUCTOR_URL`.

---

## Deploy the frontend to GitHub Pages

1. Build the static bundle (optionally pointing it at your deployed API):

   ```bash
   CHAOS_API_BASE=https://your-lambda-url.example.com npm run build:pages
   ```

   This copies `frontend/` to `docs/`, adds `.nojekyll`, and writes `docs/config.js`.
2. Commit `docs/` and push.
3. In GitHub: **Settings → Pages → Build and deployment → Deploy from a branch**,
   select your branch and the **`/docs`** folder.

The site is fully static; no server-side rendering or build toolchain is required.

---

## Deploy the backend to AWS Lambda

1. Build the bundle:

   ```bash
npm run build:lambda
   ```

   Output: `dist/chaos-commerce-lambda.zip` (or `dist/lambda/` if `zip` is unavailable).
   It contains `lambda.js`, `app.js`, `conductor.js`, `catalog.js`, `config.js`,
   `config.json`, and a minimal `package.json`. No `node_modules` are needed.

2. Create the function (example):

   ```bash
   aws lambda create-function \
     --function-name chaos-commerce \
     --runtime nodejs22.x \
     --handler lambda.handler \
     --role [REDACTED:aws-arn] \
     --zip-file fileb://dist/chaos-commerce-lambda.zip \
     --environment Variables={CONDUCTOR_URL=https://conductor.example.com/api}
   ```

   `nodejs18.x` also works (global `fetch` is required).

3. Expose it with a **Lambda Function URL** or an **API Gateway HTTP API** (payload
   format 2.0). Enable CORS for your GitHub Pages origin.
4. Set `CHAOS_API_BASE` to that URL and run `npm run build:pages`.

**Important:** `CONDUCTOR_URL` must be reachable *from AWS*. `localhost:8080` only works
for local development. Put Conductor behind a reachable endpoint/VPN and configure
authentication appropriately for your environment.

---

## Defaults chosen during the unattended run

No one was available to answer questions, so these decisions were made and recorded here:

1. **No worker processes.** The Conductor skill prefers workers for substantial business
   logic, but this project uses small, deterministic `INLINE` scripts plus built-in
   `SWITCH`/`WAIT`/`NOOP` tasks. This removes the "worker is down" failure mode (critical
   for "always completes"), avoids an extra process in the one-command start, and makes
   the Lambda deployment a pure API shim. The scripts are intentionally short and
   side-effect free; all orchestration and state lives in Conductor.
2. **Ports and URLs.** Store on `3000`, Conductor at `http://localhost:8080/api`, both
   overridable via env/config. The existing Conductor server is never managed by this
   project.
3. **Fees.** 47% convenience fee, $89 carrier-pigeon shipping, 13% chaos tax. Prices are
   server-authoritative.
4. **Return outcomes.** Four deterministic outcomes (refund, 110% store credit, keep the
   item, return to sender). The same input always gets the same decision, and every
   return gets one.
5. **One-star button.** It dodges the cursor four times, then becomes exhausted and
   accepts the click. This keeps the joke without making a one-star review impossible
   (and keeps touch/keyboard users from being stuck).
6. **Reviews.** Seeded reviews deliberately mismatch stars and sentiment: five-star
   reviews are furious, two-star reviews are full of praise. User reviews are stored in
   `localStorage`; Gary approves them unread.
7. **GitHub Pages output.** `docs/` (the only folder GitHub Pages can serve from a
   branch), generated by `npm run build:pages`.
8. **Lambda shape.** API Gateway HTTP API / Function URL handler (`lambda.handler`),
   zero dependencies, CORS `*` by default; tighten it to your Pages origin in production.
9. **Card data.** Only the last four digits are sent to Conductor. This is a parody
   store, but there is no reason to put a full card number in workflow history.

---

## Project structure

```
package.json              # npm start / test / build commands
README.md
config/
  config.example.json     # copy to config.json to customize
workflows/
  task-defs.json          # retry/timeout config for compute tasks
  chaos_checkout.json     # checkout workflow (always completes)
  chaos_returns.json      # returns workflow (always decides)
backend/
  config.js               # CONDUCTOR_URL and friends
  catalog.js              # products, reviews, server-side pricing
  conductor.js            # tiny Conductor REST client
  app.js                  # API router + fallback synthesizers
  server.js               # local HTTP server + static frontend
  lambda.js               # AWS Lambda handler
frontend/
  index.html
  styles.css
  app.js                  # cart, reviews, dodging button, checkout, returns wizard
  config.js               # apiBase for GitHub Pages
scripts/
  start.js                # one command: register + serve
  register-workflows.js   # register only
  test-workflows.js       # end-to-end workflow tests
  build-pages.js          # frontend -> docs/
  build-lambda.js         # backend -> dist/lambda (+ zip)
  lib/register.js
```

---

## Conductor UI

While the store runs, workflow definitions and executions are visible at:

- Checkout definition: http://localhost:8080/workflowDef/chaos_checkout
- Returns definition: http://localhost:8080/workflowDef/chaos_returns
- Executions: http://localhost:8080/executions

Enjoy the chaos. The pigeon is doing its best.