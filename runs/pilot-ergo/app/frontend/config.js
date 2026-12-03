// Frontend configuration for Chaos Commerce.
// Local development: leave apiBase as "" (the local server mounts the Lambda handler at /api).
// GitHub Pages: set apiBase to your Lambda Function URL or API Gateway URL, e.g.
//   apiBase: "https://abc123.lambda-url.us-east-1.on.aws"
// conductorUi is only used for "view execution" links.
window.CHAOS_CONFIG = Object.assign(
  {
    apiBase: "",
    conductorUi: "http://localhost:8080",
    conductorUrl: "http://localhost:8080/api",
    storeName: "Chaos Commerce",
    demoOrderId: "DEMO-ORDER-666"
  },
  window.CHAOS_CONFIG || {}
);