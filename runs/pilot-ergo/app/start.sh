#!/usr/bin/env bash
# One command: register workflows, start the backend, serve the store on :3000.
set -euo pipefail
cd "$(dirname "$0")"
exec npm start