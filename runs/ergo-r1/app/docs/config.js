// Chaos Commerce frontend configuration.
// Local dev: leave apiBase empty (same origin as the Node server on :3000).
// GitHub Pages: set apiBase to your Lambda Function URL / API Gateway URL,
// or run `CHAOS_API_BASE=https://... npm run build:pages`.
window.CHAOS_CONFIG = window.CHAOS_CONFIG || {
  apiBase: '',
  storeName: 'Chaos Commerce'
};