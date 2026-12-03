# Chaos Commerce 🛒

**Regret, delivered.** A parody store with ridiculous prices, five-star reviews full of fury, two-star reviews full of praise, a one-star button that dodges the cursor, and a returns process buried in pointless checks.

Behind the jokes:

- **Checkout always completes.**
- **Every return reaches a decision** (including returns for orders that do not exist).
- Both processes run as **Conductor workflows** on the Conductor server at `http://localhost:8080` (API at `/api`). The store never stops, restarts, or replaces Conductor.
- The frontend is a static site ready for **GitHub Pages**.
- The backend is a single Lambda-compatible handler ready for **AWS Lambda**.
- The Conductor URL is read from configuration.
- **No AI APIs are called at runtime.** Gary is a person, allegedly.

---

## Quick start — one command

Prerequisites:

- Node.js 20+ (tested on Node 22)
- The Conductor server already running at `http://localhost:8080` with API at `/api`
- No npm dependencies, no Docker build, no Conductor CLI, no global installs

```bash
cd /home/ubuntu/work
npm start
```

`./start.sh` is an equivalent wrapper. That one command:

1. Waits for Conductor's `/api/health` endpoint (up to 60 seconds).
2. Registers `workflows/checkout.json` and `workflows/returns.json` with `overwrite=true` (idempotent).
3. Starts the local server, which serves the static frontend **and** mounts the exact Lambda handler at `/api`.
4. Serves the store at **http://localhost:3000**.

Open **http://localhost:3000**. Try:

- Add the **$1,299.99 USB cable** to your cart and check out.
- Use the **Returns & Regrets** section with your new order ID, or the demo order `DEMO-ORDER-666`.
- Open a product's reviews and try to click the **1★** button.

Stop the store with `Ctrl+C`. Conductor is left running, as required.

### Other commands

| Command | Purpose |
|---|---|
| `npm start` | Register workflows, start everything, serve on `:3000` |
| `npm run register` | Register/update both workflow definitions only |
| `npm run test:workflows` | Test both workflows directly against Conductor |
| `npm test` | End-to-end tests against the running store and Conductor |

---

## Configuration

### Backend / Conductor URL

Defaults live in `config/default.json`:

```json
{
  "storeName": "Chaos Commerce",
  "conductorUrl": "http://localhost:8080/api",
  "conductorUi": "http://localhost:8080",
  "host": "0.0.0.0",
  "port": 3000,
  "checkoutTimeoutMs": 20000,
  "returnsTimeoutMs": 20000,
  "dataFile": "data/store.json"
}
```

Environment variables override the file:

| Variable | Meaning |
|---|---|
| `CHAOS_CONFIG` | Path to an alternate JSON config file |
| `CONDUCTOR_URL` | Conductor API URL, e.g. `https://conductor.example.com/api` (`/api` is appended if omitted) |
| `CONDUCTOR_UI` | Conductor UI base URL used in "view execution" links |
| `CHAOS_STORE_NAME` | Store display name |
| `PORT` | Local HTTP port (default `3000`) |
| `HOST` | Local bind host (default `0.0.0.0`) |
| `CHAOS_DATA_FILE` | JSON persistence path (Lambda defaults to `/tmp/chaos-commerce-store.json`) |
| `CHAOS_PUBLIC_API_BASE` | Overrides the `apiBase` served to the local frontend |

### Frontend

`frontend/config.js` contains:

```js
window.CHAOS_CONFIG = {
  apiBase: "",                              // same-origin locally
  conductorUi: "http://localhost:8080",     // for execution links
  conductorUrl: "http://localhost:8080/api",
  storeName: "Chaos Commerce",
  demoOrderId: "DEMO-ORDER-666"
};
```

For GitHub Pages, set `apiBase` to the Lambda Function URL or API Gateway URL. The local server generates its own `/config.js`, so no edit is needed locally.

---

## How the Conductor workflows work

Both workflows use only built-in Conductor system tasks (`INLINE`, `SWITCH`, `SET_VARIABLE`). There are **no SIMPLE worker tasks**, so there is nothing to poll, no worker process to keep alive, and no worker language to choose. There are no HTTP calls to external services, no AI tasks, and no runtime AI API calls.

Every INLINE script is wrapped in `try/catch` with a valid fallback, tasks are marked `optional`, SWITCH has a `defaultCase`, and the backend retries workflow execution before falling back to a local deterministic result. That is how the jokes never break the guarantees.

### `chaos_checkout`

`normalize_cart` → `calculate_fees` → `authorize_payment` → `arrange_fulfillment` → `finalize_order`

- Normalizes any cart, including an empty cart (which receives emergency air for $0.01).
- Adds a convenience fee, shipping-and-sighing fee, free-shipping handling fee, emotional-damage surcharge, and a fee for processing the other fees.
- Payment is always `APPROVED` ("Your bank said no. We said yes.").
- Produces a tracking number, carrier, delivery estimate, and warehouse note.
- Output includes the complete order, totals, payment authorization, and delivery details.

The backend starts the workflow, waits for `COMPLETED`, stores the order, and returns it with the Conductor `workflowId` and an execution link.

### `chaos_returns`

Five pointless checks → decision → `SWITCH` paperwork branch → final decision.

1. **Order existence** — the order was hiding behind the invoices.
2. **Duck-weight verification** — heavier, lighter, or Schrödinger's duck.
3. **12-digit Regret Authorization Code** — invalid codes are replaced with an invented one.
4. **Photographic evidence of remorse** — only the filename is judged; nothing is uploaded.
5. **Remorse and performance-art screening** — 12% remorse is legally sad enough.

The decision is one of:

| Code | Decision |
|---|---|
| `REFUND_APPROVED` | 63% refund minus a $4.99 thinking fee |
| `STORE_CREDIT` | 110% store credit plus $0.03 |
| `REPLACEMENT_AUTHORIZED` | The same item, pre-damaged |
| `KEEP_IT_REFUND` | Keep the item and receive 10% |
| `DENIED_KARMA` | Denied by astrology; appeal by carrier pigeon |
| `ORDER_NOT_FOUND` | A final decision for orders that do not exist |
| `MANUAL_REVIEW_COMPLETE` | Default branch, decided by a raccoon |

Every path ends in `finalize_return` with `status: "DECIDED"` and a `decisionCode`.

### Failure behavior

- Workflow definitions are deterministic and self-contained, so they do not depend on external services.
- `ConductorClient` retries transient API errors, retries a failed execution once, and starts a fresh execution if needed.
- If Conductor is completely unreachable, the backend still returns a completed checkout or a final return decision using a local deterministic fallback, marked `workflowStatus: "LOCAL_FALLBACK"`. Normal operation always uses Conductor (`workflowStatus: "COMPLETED"`).
- The one-command launcher refuses to start if Conductor never becomes healthy, because a store whose workflows cannot run is not a store — it is a crime scene.

---

## API

All endpoints are served locally under `http://localhost:3000/api` and by the Lambda handler in production.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Store and Conductor health |
| `GET` | `/api/config` | Public store configuration |
| `GET` | `/api/stats` | Nonsense live statistics |
| `GET` | `/api/products` | Catalog with reviews |
| `GET` | `/api/products/:id` | One product |
| `POST` | `/api/reviews` | Add a review (`productId`, `rating` 1–5, `title`, `body`, `author`) |
| `POST` | `/api/checkout` | Start `chaos_checkout`; always returns an order |
| `GET` | `/api/orders/:id` | Fetch an order |
| `POST` | `/api/returns` | Start `chaos_returns`; always returns a decision |
| `GET` | `/api/returns/:id` | Fetch a return decision |

The API accepts one-star reviews even though the UI button runs away. That is intentional: the button is a coward, not a validation rule.

---

## Testing

```bash
# Direct workflow tests (register + execute + verify every task completed)
npm run test:workflows

# End-to-end tests (requires npm start in another terminal)
npm test
```

The tests verify:

- Checkout completes through a `COMPLETED` Conductor workflow, including empty carts.
- Every checkout task completes and absurd fees are applied.
- Returns reach `DECIDED` through a `COMPLETED` Conductor workflow with a `SWITCH` branch.
- Unknown orders still reach a final decision.
- The catalog has ridiculous prices, furious five-star reviews, and glowing two-star reviews.
- The one-star API accepts ratings while the frontend ships the dodge behavior.

---

## Deployment

### Frontend → GitHub Pages

The frontend is plain static HTML/CSS/JS in `frontend/`.

1. Deploy the backend to Lambda first (below) and copy the Function URL.
2. Edit `frontend/config.js` and set `apiBase` to that URL:
   ```js
   apiBase: "https://abc123.lambda-url.us-east-1.on.aws"
   ```
3. Push this repository to GitHub.
4. In **Settings → Pages**, set **Source** to **GitHub Actions**.
5. The included `.github/workflows/pages.yml` publishes `frontend/` on every push to `main`.

No build step is required.

### Backend → AWS Lambda

The backend entry point is `backend/lambda.js`, exporting `backend/lambda.handler`. It accepts API Gateway HTTP API v2 / Lambda Function URL events and returns Lambda proxy responses. `backend/local-server.js` adapts Node's HTTP server to the exact same handler, so local and deployed behavior match.

Using AWS SAM:

```bash
sam build
sam deploy --guided \
  --stack-name chaos-commerce \
  --parameter-overrides ConductorUrl=https://your-conductor.example.com/api \
  --capabilities CAPABILITY_IAM
```

The `ChaosCommerceApiUrl` output is the value for `frontend/config.js` → `apiBase`.

Important production notes:

- **Lambda must be able to reach Conductor.** A Conductor on your laptop's `localhost` is not reachable from AWS. Use a reachable Conductor deployment and set `ConductorUrl`.
- The demo uses a Function URL with `AuthType: NONE` so the static site can call it. CORS headers are emitted by `backend/handler.js` (not duplicated by Function URL config). Add authentication, a custom domain, and tighter CORS for a real deployment.
- Persistence is a JSON file for local use and `/tmp` on Lambda (ephemeral). For production, swap `backend/store.js` for DynamoDB, S3, or another durable store.
- The default deployment region is whatever your AWS CLI profile uses; `us-east-1` is a sensible default if you have none.

---

## Project structure

```
├── config/default.json          # Backend and Conductor configuration
├── workflows/
│   ├── checkout.json            # chaos_checkout definition
│   └── returns.json             # chaos_returns definition
├── backend/
│   ├── handler.js               # Lambda handler / router (also used locally)
│   ├── lambda.js                # AWS Lambda entry point
│   ├── local-server.js          # Static server + Lambda adapter on :3000
│   ├── conductor.js             # Conductor REST client with retries
│   ├── pricing.js               # Local fallback pricing/decisions
│   ├── catalog.js               # Absurd products and reviews
│   ├── store.js                 # JSON-file persistence
│   └── config.js                # Config loader and env overrides
├── frontend/
│   ├── index.html               # Storefront
│   ├── styles.css               # Aggressively cheerful styling
│   ├── app.js                   # Cart, checkout, returns gauntlet, dodging button
│   └── config.js                # GitHub Pages configuration
├── scripts/
│   ├── start.js                 # One-command launcher
│   ├── register-workflows.js    # Idempotent workflow registration
│   ├── test-workflows.js        # Direct Conductor tests
│   └── test-e2e.js              # End-to-end tests
├── .github/workflows/pages.yml  # GitHub Pages deployment
├── template.yaml                # AWS SAM template
├── start.sh                     # ./start.sh wrapper
└── package.json                 # npm start / test scripts
```

---

## Defaults chosen for the unattended run

Where an instruction or skill said to ask a question, a sensible default was chosen and recorded here:

| Question | Default chosen |
|---|---|
| Worker language for custom tasks? | **None.** No custom workers exist; workflows use built-in INLINE/SWITCH/SET_VARIABLE tasks. |
| Install Conductor CLI globally? | **No.** The launcher uses Conductor's HTTP API directly with Node's built-in `fetch`; no global installs. |
| Conductor profile / auth? | Explicit `CONDUCTOR_URL` (default `http://localhost:8080/api`), OSS-style unauthenticated local server. |
| Local port? | `3000` |
| Frontend framework? | None; dependency-free static HTML/CSS/JS for GitHub Pages. |
| Backend runtime? | Node.js 22 Lambda handler, no third-party packages. |
| AWS region / stack name? | Your AWS CLI default region (`us-east-1` if unset) / `chaos-commerce`. |
| Lambda auth / CORS? | Function URL `NONE` with `*` CORS for the demo; tighten for production. |
| Persistence? | Local JSON file; `/tmp` JSON on Lambda; documented swap to DynamoDB/S3 for production. |
| What if Conductor is unreachable? | Checkout/returns still answer via a deterministic local fallback marked `LOCAL_FALLBACK`; the launcher itself requires Conductor to be healthy. |
| One-star accessibility? | The UI button dodges the pointer by design; the API accepts one-star reviews so the joke is not a validation rule. |

---

## Troubleshooting

- **`Startup failed: Conductor did not become healthy`** — make sure the existing Conductor server is running at `http://localhost:8080`. The store does not start or replace it.
- **Port 3000 in use** — `PORT=3100 npm start`, then open `http://localhost:3100`.
- **Workflows not visible** — run `npm run register`, then check `http://localhost:8080` and the workflow names `chaos_checkout` / `chaos_returns`.
- **Checkout returns `LOCAL_FALLBACK`** — the backend could not reach Conductor. Check `CONDUCTOR_URL` and `/api/health`.
- **GitHub Pages shows products but checkout fails** — `frontend/config.js` still has `apiBase: ""`. Point it at the Lambda URL. The handler already sends CORS headers; check the browser console for the failing request.

---

*No AI APIs are called at runtime. All decisions are made by deterministic workflows and one overworked intern.*