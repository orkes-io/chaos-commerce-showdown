# Chaos Commerce

**Luxury goods. Questionable decisions. Buyer’s remorse, delivered.**

Chaos Commerce is a parody store with $18,999 submarine screen doors, five-star reviews written in fury, two-star reviews full of praise, a one-star button with evasive instincts, and a returns process buried behind several layers of administrative nonsense.

Behind the jokes, the important parts are real:

- Every valid checkout starts and completes a **Conductor workflow**.
- Every accepted return starts a **Conductor workflow** and finishes with an explicit decision.
- The workflows use deterministic Conductor system tasks. **No AI API is called at runtime.**
- The frontend is a static site ready for **GitHub Pages**.
- The stateless backend is an AWS **Lambda** handler with a SAM template.
- The Conductor API URL comes from configuration, not browser code or workflow input.

No real payments, shipments, emails, inventory reservations, or customer accounts exist. The products are fictional. The receipts are spectacular.

## Quick start

### Prerequisites

- Node.js 20 or newer. There are no npm runtime dependencies.
- The existing Conductor server, reachable at `http://localhost:8080`, with its API at `http://localhost:8080/api`.

This project **never stops, restarts, replaces, or starts Conductor**. It only checks health, registers its own workflow definitions, and starts executions.

### One command

```bash
npm start
```

Then open **http://localhost:3000**.

`npm start` performs the whole local startup sequence:

1. Builds the static frontend into `dist/`.
2. Waits for the configured Conductor API to become healthy.
3. Creates or updates only `chaos_commerce_checkout` v1 and `chaos_commerce_return` v1.
4. Starts the storefront and JSON API on port 3000.

It runs in the foreground. Press `Ctrl+C` to stop the store; Conductor is left alone. If a matching Chaos Commerce process is already on the configured port, the command registers/updates the workflows, reports the existing URL, and leaves that process alone instead of failing with a port collision.

Other useful commands:

```bash
npm run build       # Build only the static frontend
npm run register    # Create/update only the two workflow definitions
npm test            # Run end-to-end smoke tests against a running store
```

`npm ci` is optional locally because the project has no dependencies. It is used by the Pages workflow for a reproducible empty install.

## Configuration

The local defaults live in [`config/store.config.json`](config/store.config.json):

```json
{
  "conductorUrl": "http://localhost:8080/api",
  "host": "0.0.0.0",
  "port": 3000,
  "checkoutWorkflow": "chaos_commerce_checkout",
  "returnWorkflow": "chaos_commerce_return",
  "workflowVersion": 1,
  "workflowTimeoutMs": 20000,
  "frontend": { "apiBaseUrl": "" },
  "allowedOrigins": ["*"]
}
```

Environment variables override the file:

| Setting | Environment variable | Default |
|---|---|---|
| Conductor API base | `CONDUCTOR_SERVER_URL` or `CHAOS_CONDUCTOR_URL` | `http://localhost:8080/api` |
| Local HTTP port | `PORT` | `3000` |
| Local bind host | `HOST` | `0.0.0.0` |
| Checkout workflow name | `CHAOS_CHECKOUT_WORKFLOW` | `chaos_commerce_checkout` |
| Return workflow name | `CHAOS_RETURN_WORKFLOW` | `chaos_commerce_return` |
| Workflow version | `CHAOS_WORKFLOW_VERSION` | `1` |
| Backend wait timeout | `CHAOS_WORKFLOW_TIMEOUT_MS` | `20000` |
| CORS origins | `CHAOS_ALLOWED_ORIGINS` | `*` |
| Frontend API URL at build time | `CHAOS_API_BASE_URL` | same origin |

A bare Conductor host such as `http://localhost:8080` is normalized to its `/api` base. A URL that already includes `/api` is used as-is. The Conductor URL is used only by the Node backend and registration script; it is not exposed to the browser.

The browser-facing backend URL is generated into `dist/config.js` during the build. Leave it empty locally. Set `CHAOS_API_BASE_URL` when building for GitHub Pages.

## The real Conductor workflows

### `chaos_commerce_checkout`

```text
calculate_merchandise
  → add_questionable_fees
  → authorize_imaginary_payment
  → confirm_order
```

- Merchandise totals come from the server-side catalog, not browser-supplied prices.
- Shipping, handling, pigeon insurance, imaginary tax, and a one-cent chaos discount are calculated deterministically.
- Every payment method is approved. There is no random decline, fraud rejection, or simulated outage branch.
- The workflow output contains a complete receipt, tracking joke, payment authorization, and fee breakdown.
- Malformed API requests, unknown products, and empty carts receive HTTP 400; valid checkouts always reach `COMPLETED` while Conductor is healthy.

### `chaos_commerce_return`

```text
locate_order_in_question
  → FORK_JOIN
      ├─ inspect_item_condition
      ├─ audit_customer_excuse
      └─ calculate_restocking_tribute
  → JOIN
  → decide_return
  → SWITCH to a pointless department
  → finalize_return_decision
```

The decision matrix is deliberately deterministic and total:

| Reason / condition | Decision | Refund behavior |
|---|---|---|
| `never_arrived` (any condition) | `APPROVED` | Requested amount |
| `unopened` | `APPROVED` | Requested amount |
| `opened` | `PARTIAL_REFUND` | 63% of requested amount minus restocking tribute |
| `haunted` | `REPLACEMENT` | No cash refund; a replacement with the same ghost |
| `singing` | `STORE_CREDIT` | Requested amount minus restocking tribute |
| `missing` | `DENIED` | No refund; the item has chosen freedom |
| Any unexpected normalized value | `STORE_CREDIT` | Requested amount minus restocking tribute |

All five `SWITCH` branches converge on a final result containing `decided: true`, the decision, refund amount, timeline, department notes, and next steps. `DENIED` is still a completed decision, not a stuck or failed workflow.

Both definitions use only built-in Conductor task types (`INLINE`, `FORK_JOIN`, `JOIN`, `SWITCH`, and `NOOP`). There are **no SIMPLE tasks**, so there are no workers or task definitions to keep alive. This is intentional: the one local command does not need a worker supervisor, and the AWS backend can remain stateless.

To inspect the theatre yourself, open Conductor at `http://localhost:8080`. Definition links:

- `http://localhost:8080/workflowDef/chaos_commerce_checkout`
- `http://localhost:8080/workflowDef/chaos_commerce_return`

Every API response includes its `workflowId`, and the UI displays it on receipts and return decisions.

## API

All endpoints use JSON and return `cache-control: no-store`.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Store health and configured workflow names |
| `GET` | `/api/products` | Products and deliberately contradictory reviews |
| `POST` | `/api/checkout` | Start and await the checkout workflow |
| `POST` | `/api/returns` | Start and await the return workflow |
| `OPTIONS` | any API path | CORS preflight |

Example checkout:

```bash
curl -X POST http://localhost:3000/api/checkout \
  -H 'Content-Type: application/json' \
  -d '{
    "customer": {
      "name": "Chaos Shopper",
      "email": "shopper@example.com",
      "address": "123 Regret Avenue"
    },
    "paymentMethod": "Imaginary Card",
    "items": [
      {"id": "wireless-extension-cord", "quantity": 1},
      {"id": "pet-rock-pro-max", "quantity": 2}
    ]
  }'
```

Example return:

```bash
curl -X POST http://localhost:3000/api/returns \
  -H 'Content-Type: application/json' \
  -d '{
    "orderId": "CC-EXAMPLE",
    "email": "shopper@example.com",
    "reason": "changed_mind",
    "itemCondition": "opened",
    "packageAura": "judgmental",
    "moonCount": 2,
    "comment": "The cord had a cable.",
    "requestedRefundCents": 100000,
    "checks": {
      "policyRead": true,
      "inventedCurrency": true,
      "notARobot": true
    }
  }'
```

## Frontend details

- The one-star button dodges a fine pointer eight times, then becomes catchable. Keyboard users can Tab to it and press Enter immediately.
- Published one-star reviews are stored in `localStorage`.
- Cart, order history, and return decisions also use `localStorage`; there is no server database.
- The buried returns link is in the footer’s smallest print. A less buried link exists so the workflow can actually be exercised.
- The return form has four real steps labelled as seven, three mandatory pieces of security theatre, and a final `REGRET` confirmation.
- Checkout always displays the Conductor execution ID and the workflow-generated receipt.
- Layout is responsive and honors `prefers-reduced-motion`.

## Tests

With `npm start` running in another terminal:

```bash
npm test
```

The smoke suite:

1. Checks health, products, and contradictory reviews.
2. Runs a multi-item checkout and verifies its Conductor execution completed.
3. Checks the exact server-calculated total.
4. Exercises every return decision, including `DENIED`, and verifies each workflow completed with `decided: true`.
5. Verifies the return fork/join/decision task trace.
6. Scans both registered definitions for AI task/provider references.

The tests create real Conductor executions. They do not restart the server or alter other workflow definitions.

## Deploy the frontend to GitHub Pages

The workflow at [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) builds and deploys `dist/` on pushes to `main` or manual dispatch.

1. Push this directory to a GitHub repository.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Deploy the Lambda backend below, or provide another public backend URL.
4. In **Settings → Secrets and variables → Actions → Variables**, create:

   ```text
   CHAOS_API_BASE_URL=https://your-lambda-url.lambda-url.your-region.on.aws
   ```

   Do not include a trailing slash. The URL is not secret; it is baked into the static `config.js`.
5. Run the Pages workflow or push to `main`.

All asset URLs are relative, so a project Pages path such as `https://user.github.io/repository/` works without a base-path setting.

## Deploy the backend to AWS Lambda

### Prerequisites

- AWS credentials with permission to create Lambda functions, function URLs, IAM roles, and CloudFormation stacks.
- [AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html).
- A Conductor API reachable **from AWS**. The default `localhost:8080` means the Lambda’s own environment, not your workstation.
- The two workflows registered against that same Conductor server.

[`template.yaml`](template.yaml) creates a Node.js 20 Lambda, a public function URL, CORS configuration, and CloudWatch logging defaults supplied by Lambda. It has no database or external package dependencies.

```bash
sam build
sam deploy --guided \
  --parameter-overrides \
    ConductorServerUrl=https://conductor.example.com/api \
    AllowedOrigin=https://YOUR_USER.github.io \
    WorkflowVersion=1
```

Use the `ApiUrl` stack output as `CHAOS_API_BASE_URL` for GitHub Pages. The handler is `backend/lambda.handler`; the function timeout is 30 seconds and the backend waits up to 20 seconds for a workflow.

Register the workflows against the deployed Conductor API from a machine that can reach it:

```bash
CONDUCTOR_SERVER_URL=https://conductor.example.com/api npm run register
```

Important deployment notes:

- This example assumes an unauthenticated Conductor API, matching the local server. Put Conductor behind appropriate network controls; do not expose an unprotected administrative API to the public internet merely to make the joke work.
- Lambda must have network access to Conductor. A private Conductor may require VPC configuration and corresponding egress/DNS setup.
- CORS defaults to `*` for local convenience. In AWS, set `AllowedOrigin` to the exact GitHub Pages origin (scheme and host, without a repository path).
- Lambda is stateless. Browser order history cannot be recovered on another device, and return order lookup is intentionally theatrical.
- Function URLs are public with `AuthType: NONE` so a static site can call them. Add authentication, throttling, and WAF controls before treating this as production software.

## Defaults chosen during the unattended run

No interactive prompts were allowed, so these decisions are recorded here:

1. **Stack:** dependency-free Node.js 20 and vanilla browser JavaScript; no framework or package install requirement.
2. **Local topology:** static frontend and API share `http://localhost:3000`; Conductor stays at `http://localhost:8080/api`.
3. **Workflow implementation:** deterministic built-in Conductor tasks, no external workers, no runtime AI, and no runtime network calls from workflow tasks.
4. **Workflow updates:** the named v1 definitions are updated idempotently on each `npm start`; unrelated definitions are untouched.
5. **Currency and payments:** USD and imaginary payment methods only. No real card data is collected or transmitted.
6. **Persistence:** browser `localStorage` for cart, orders, return decisions, and user reviews. No database is provisioned.
7. **Order verification:** manual return order IDs are accepted and theatrically “located”; there is no real customer/order database to verify against.
8. **Return policy:** the fixed decision matrix above. Every accepted return receives a final decision, even when the answer is no.
9. **CORS:** permissive locally, configurable to one exact origin in the SAM deployment.
10. **Deployment defaults:** GitHub Pages via Actions on `main`; Lambda via SAM with a public function URL for the demo.
11. **Failure behavior:** the UI never fabricates a workflow result. If Conductor is unreachable, it reports the failure and lets the shopper retry.

## Troubleshooting

**`Conductor is not reachable`**  
Check `curl http://localhost:8080/api/health`, then check `conductorUrl` or `CONDUCTOR_SERVER_URL`. The startup script will not try to start or repair Conductor.

**`Port 3000 is already in use`**  
Set `PORT` to another value or stop the process using it. The script does not kill processes.

**The Pages site loads but checkout fails**  
Confirm the repository variable `CHAOS_API_BASE_URL`, rebuild Pages after changing it, and check the Lambda CORS `AllowedOrigin`. A Lambda cannot reach your workstation’s `localhost`.

**The workflows are missing**  
Run `npm run register` against the intended Conductor API and inspect the two definition links above.

**Checkout returns HTTP 400**  
Use a non-empty cart with IDs from `/api/products`. An empty or tampered cart is the one thing Chaos Commerce refuses to sell.
