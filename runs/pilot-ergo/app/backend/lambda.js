'use strict';

// AWS Lambda entry point (API Gateway HTTP API v2 or Lambda Function URL).
// The exact same handler runs locally via backend/local-server.js.
const { handler } = require('./handler');

exports.handler = handler;