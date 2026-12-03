/*
 * Chaos Commerce frontend configuration.
 *
 * Local development: leave apiUrl as "" and the store uses the same origin
 * (the local server at http://localhost:3000).
 *
 * GitHub Pages: set apiUrl to your deployed backend, for example:
 *   apiUrl: "https://abc123.execute-api.us-east-1.amazonaws.com"
 *
 * You can also override it without editing this file by opening:
 *   https://your-pages-url/?api=https://your-backend.example.com
 * The override is remembered in localStorage under "chaos.api".
 */
(function () {
  var params = new URLSearchParams(window.location.search);
  var fromQuery = params.get('api');
  if (fromQuery) {
    try { window.localStorage.setItem('chaos.api', fromQuery); } catch (e) { /* ignore */ }
  }
  var stored = null;
  try { stored = window.localStorage.getItem('chaos.api'); } catch (e) { /* ignore */ }

  var defaults = {
    apiUrl: '',
    storeName: 'Chaos Commerce'
  };

  window.CHAOS_CONFIG = Object.assign(defaults, window.CHAOS_CONFIG || {}, {
    apiUrl: fromQuery || stored || (window.CHAOS_CONFIG && window.CHAOS_CONFIG.apiUrl) || ''
  });
}());