# Chaos Commerce 🛒💥

A parody online store so bad that shoppers wonder how it is still in business — with ridiculous prices, five-star reviews full of fury, two-star reviews full of praise, a one-star button that dodges the cursor, and a returns process buried in pointless checks.

Behind the jokes, the important parts are serious:

- **Checkout always completes.** Every cart (even an empty one, or one full of unknown products) ends in a confirmed order.
- **Every return reaches a decision.** `APPROVED`, `PARTIAL`, or `DENIED` — always final, always deterministic, always after five pointless checks.
- **Both processes run as Conductor workflows** on the Conductor server at `http://localhost:8080` (API at `/api`). This project never stops, restarts, or replaces that server.
- **No AI APIs at runtime.** All decisions are deterministic JavaScript. Gary the chat agent is a `Math.random()` with a name tag.

---

## Quick start (one command)

Prerequisites:

- Node.js 18 or newer (no npm dependencies to install).
- A Conductor server already running at `http://localhost:8080` with its API at `/api`.

```bash
npm start
```

That single command:

1. Copies the catalog data into `frontend/data/` for static hosting (`scripts/sync-data.js`).
2. Registers or updates `chaos_checkout` and `chaos_returns` through the Conductor API (`scripts/register-workflows.js`).
3. Starts the store at **http://localhost:3000** (`backend/local-server.js`).

Open http://localhost:3000 and make some regrettable purchases.

Other commands:

| Command | Purpose |
| --- | --- |
| `npm start` | Sync data, register workflows, serve the store on port 3000 |
| `npm run register` | Sync data and register/update workflows only |
| `npm run serve` | Serve the store without re-registering workflows |
| `npm test` | Run the end-to-end test suite (uses port 3100 unless `STORE_URL` is set) |
| `npm run sync-data` | Copy `backend/data/*.json` into `frontend/data/` |

If port 3000 is already serving Chaos Commerce, `npm start` detects it and leaves the running store alone. If another program owns the port, set `PORT=...`.

---

## Defaults chosen during the unattended build

No one was available to answer questions, so these sensible defaults were chosen and are documented here:

| Area | Default |
| --- | --- |
| Conductor URL | `http://localhost:8080/api`, no authentication |
| Store port | `3000` |
| Workflow style | Server-side Conductor system tasks only (`INLINE`, `DO_WHILE`, `SWITCH`, `SET_VARIABLE`, `FORK_JOIN`, `JOIN`). **No SIMPLE tasks, so no worker processes or task definitions are required.** |
| AI | None. No AI provider is called at runtime or during registration. |
| Payments | Always approved. Fraud score is always 0. The fraud department is a houseplant. |
| Currency | USD. Prices are static and intentionally absurd. |
| Invalid carts | Never rejected. Unknown products become `Mystery Item` at $999.99; empty carts still produce a confirmed order with fees. |
| Return decisions | Deterministic hash of `orderId + reason`, so the same return always gets the same decision. Order IDs are not validated — every return reaches a final decision, even for a nonexistent order. |
| Return checks | All five pointless checks always pass. The loop exists to waste time ceremonially. |
| Persistence | None. No database. Cart and last order live in browser `localStorage`; reviews submitted in the UI are local to that browser session. |
| Chat | Canned replies only. |
| CORS | `*` on the API so a GitHub Pages frontend can call the Lambda backend. |
| Auth / rate limits | None. This is a demo; do not put real money or personal data in it. |
| AWS deployment | AWS SAM, `nodejs20.x`, 30-second timeout, 256 MB, HTTP API. |
| GitHub Pages | Static `frontend/` artifact, deployed by GitHub Actions. |

---

## Architecture

```text
Browser (GitHub Pages or localhost:3000)
  frontend/index.html + styles.css + app.js + config.js
  frontend/data/*.json          # generated copy of the catalog
            |
            | fetch /api/...
            v
Backend (local Node server or AWS Lambda)
  backend/local-server.js       # serves frontend + API locally
  backend/handler.js            # Lambda entry point
  backend/lib/router.js         # shared API routes
  backend/lib/conductor.js      # Conductor client: start + poll
  backend/lib/store.js          # catalog, pricing, reviews
  backend/data/*.json           # canonical catalog + reviews
            |
            | POST /api/workflow/{name}, GET /api/workflow/{id}
            v
Conductor server (already running, never managed by this repo)
  chaos_checkout
  chaos_returns
```

The frontend and backend are deliberately separate:

- **Frontend:** plain HTML/CSS/JS with no build step. GitHub Pages can serve `frontend/` directly.
- **Backend:** dependency-free Node.js. The same router runs under `backend/local-server.js` locally and `backend/handler.js` in Lambda.

### Configuration

Frontend (`frontend/config.js`):

- `apiUrl: ''` means same origin (local development).
- Set `apiUrl` to the Lambda/API Gateway URL for GitHub Pages.
- Or open the store once with `?api=https://your-backend.example.com`; the value is saved in `localStorage` under `chaos.api`.

Backend (environment variables):

| Variable | Default | Purpose |
| --- | --- | --- |
| `CONDUCTOR_URL` | `http://localhost:8080/api` | Conductor API base URL. `/api` is appended if omitted. |
| `PORT` | `3000` | Local store port |
| `HOST` | `0.0.0.0` | Local bind address |
| `CHECKOUT_WORKFLOW` | `chaos_checkout` | Checkout workflow name |
| `RETURNS_WORKFLOW` | `chaos_returns` | Returns workflow name |
| `WORKFLOW_TIMEOUT_MS` | `25000` | Backend wait for a workflow to finish |
| `CONDUCTOR_POLL_MS` | `150` | Poll interval while waiting |
| `CONDUCTOR_REQUEST_TIMEOUT_MS` | `5000` | Per-request Conductor timeout |
| `WORKFLOW_DIR` | `workflows` | Where registration reads definitions |
| `DATA_DIR` | `backend/data` | Catalog/review data |
| `FRONTEND_DIR` | `frontend` | Static frontend root |

---

## API

All responses are JSON. CORS is open.

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Store health plus Conductor connectivity |
| `GET` | `/api` | Endpoint listing |
| `GET` | `/api/products` | The eight regrettable products |
| `GET` | `/api/reviews` | All reviews (optional `?productId=...`) |
| `GET` | `/api/products/:id/reviews` | Reviews for one product |
| `POST` | `/api/checkout` | Starts `chaos_checkout`, waits for completion, returns an order receipt |
| `POST` | `/api/returns` | Starts `chaos_returns`, waits for a decision, returns the decision |

Example checkout body:

```json
{
  "items": [{"id": "left-handed-hdmi", "qty": 1}],
  "customer": {"name": "Regina Regret", "email": "regina@example.com"},
  "paymentMethod": "card"
}
```

Example returns body:

```json
{
  "orderId": "CC-XXXXXXXX-XXXXXX",
  "email": "regina@example.com",
  "reason": "It works, which is suspicious",
  "answers": {"moonPhase": "The moon is a phase", "serialBackwards": "0000"}
}
```

---

## Conductor workflows

### `chaos_checkout`

`validate_cart` → fork (`chaos_fees`, `shipping_pigeon`, `aura_check`) → join → `finalize_order`.

- Computes a real subtotal, then adds a convenience fee, inconvenience fee, premium air tax, fee processing fee, and CEO yacht round-up.
- Generates a pigeon tracking number and an aura-based fraud verdict.
- Always finishes `COMPLETED` with `status: CONFIRMED` and `paymentStatus: APPROVED`.
- Uses retries on the deterministic steps and no external dependencies, so there is no worker to forget to start.

### `chaos_returns`

`log_return` → `DO_WHILE` five pointless checks → deterministic decision → `SWITCH` → final decision.

- Checks: packaging symmetry, moon phase verification, backwards serial number, vowel inventory, and manager review by Biscuit the office dog.
- Decision is a deterministic hash of `orderId + reason`:
  - `APPROVED`: 100 Chaos Credits (cash value $3.00).
  - `PARTIAL`: 13 Chaos Credits and a life lesson.
  - `DENIED`: 0, plus instructions to shout at a houseplant.
- The `SWITCH` has a `defaultCase`, so even an unexpected code would produce a final decision.

The registration script enforces a worker gate: if a workflow ever contains a `SIMPLE` task, registration fails with instructions instead of leaving an execution stuck.

---

## Testing

```bash
npm test
```

The suite registers workflows, starts a temporary store on port 3100 (or uses `STORE_URL`), and verifies:

- The storefront and static catalog are served.
- The dodging one-star button code is present.
- Reviews include furious five-star and praising two-star entries.
- Checkout completes for normal, empty, and unknown-product carts, and the Conductor execution is `COMPLETED`.
- Returns reach a decision with all five checks, all three decision branches are exercised, and a nonexistent order still gets a decision.
- No workflow contains a `SIMPLE` task.

---

## Deploying the frontend to GitHub Pages

1. Push this repository to GitHub.
2. In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions**.
3. The included `.github/workflows/pages.yml` runs `npm run sync-data`, uploads `frontend/`, and deploys on every push to `main` (or via **Run workflow**).
4. Point the frontend at your backend by either:
   - Editing `frontend/config.js` and setting `apiUrl` to the API Gateway URL, or
   - Opening the Pages URL once with `?api=https://your-api-id.execute-api.us-east-1.amazonaws.com` (remembered in `localStorage`).

Without a configured backend, the storefront still renders from the static catalog, but checkout and returns will show a connection error.

---

## Deploying the backend to AWS Lambda

The backend is a single Lambda function behind an HTTP API, defined in `template.yaml` (AWS SAM).

Prerequisites: AWS CLI, AWS SAM CLI, and credentials with permission to create Lambda, API Gateway, IAM, and S3 resources.

```bash
sam build
sam deploy --guided
```

When prompted:

- Set `ConductorUrl` to a Conductor API URL that **the Lambda can reach** (for example a public endpoint or a VPC-routable address). The default `http://localhost:8080/api` only works if Conductor runs on the Lambda's own localhost, which it does not — change it.
- Accept or override the workflow names.
- Note the `ApiUrl` output and use it as the frontend `apiUrl`.

The Lambda handler is `backend/handler.handler`; it uses the same router as the local server. `.samignore` keeps the deployment package limited to the backend code and data.

> **Networking note:** this demo's Conductor server has no authentication. Do not expose it to the public internet without adding appropriate network controls.

---

## Project layout

```text
frontend/                 Static storefront (GitHub Pages artifact)
  index.html
  styles.css
  app.js                  Cart, checkout, returns, reviews, dodging button, Gary
  config.js               apiUrl setting / ?api= override
  data/                   Generated by npm run sync-data (gitignored)
backend/
  handler.js              AWS Lambda entry point
  local-server.js         Local static + API server on port 3000
  data/
    products.json         Canonical ridiculous catalog
    reviews.json          Furious five-star and praising two-star reviews
  lib/
    config.js             Environment-driven configuration
    conductor.js          Start/poll Conductor client
    router.js             Shared API routes
    store.js              Catalog, pricing, review helpers
workflows/
  chaos_checkout.json
  chaos_returns.json
scripts/
  sync-data.js
  register-workflows.js   Idempotent registration + worker gate
  test-e2e.js
template.yaml             AWS SAM template
samconfig.toml            SAM defaults
.github/workflows/pages.yml
```

---

## Troubleshooting

- **`Conductor is not reachable`** — start Conductor yourself at `http://localhost:8080`; this project intentionally does not manage it. Check `curl http://localhost:8080/api/health`.
- **Port 3000 in use** — if it is an old Chaos Commerce server, `npm start` detects it. Otherwise run `PORT=3001 npm start`.
- **Checkout/returns show a connection error on GitHub Pages** — set `apiUrl` in `frontend/config.js` or use `?api=...`.
- **Lambda cannot reach Conductor** — the URL must be routable from the Lambda's network. `localhost` inside Lambda is the Lambda itself.
- **Want to change products?** Edit `backend/data/products.json`, then run `npm start` (or `npm run sync-data`). The backend prices carts from this file, so the browser cannot tamper with prices.