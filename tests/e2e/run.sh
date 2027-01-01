#!/usr/bin/env bash
# Build the web version, serve it on :8081, run the browser tests, then stop the server.
set -euo pipefail
cd "$(dirname "$0")/../.."
npx expo export --platform web >/dev/null
node tests/e2e/serve.js "$PWD/dist" 8081 & SERVER=$!
trap 'kill $SERVER' EXIT
sleep 1
node tests/e2e/journey.js "${1:-}"
node tests/e2e/features.js
node tests/e2e/accounts.js
node tests/e2e/reminders.js
node tests/e2e/ai.js
node tests/e2e/health.js
node tests/e2e/groups.js
