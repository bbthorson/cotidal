#!/usr/bin/env bash
# Runs the screenshot tests (playwright.visual.config.ts) against a browser in
# Playwright's own Linux image, so the pixels are the same on every machine.
# Needs Docker and a build (`npm run test:visual` does both). Extra arguments
# go to `playwright test`, e.g. --update-snapshots.
set -euo pipefail

version=$(node -p "require('@playwright/test/package.json').version")
port=${PW_VISUAL_PORT:-3000}
name="cotidal-visual-$$"

# The server is the repo's own playwright-core (plain JavaScript), mounted
# read-only, so the container downloads nothing; the image brings the browser.
docker run -d --rm --init --name "$name" -p "127.0.0.1:${port}:3000" \
  --user pwuser -v "$PWD/node_modules/playwright-core:/pw:ro" \
  "mcr.microsoft.com/playwright:v${version}-noble" \
  node /pw/cli.js run-server --port 3000 --host 0.0.0.0 >/dev/null
trap 'docker stop "$name" >/dev/null 2>&1 || true' EXIT

ready=
for _ in $(seq 1 60); do
  if docker logs "$name" 2>&1 | grep -q "Listening on"; then ready=1; break; fi
  sleep 1
done
if [ -z "$ready" ]; then
  echo "The browser container did not start:" >&2
  docker logs "$name" >&2 || true
  exit 1
fi

PW_VISUAL_WS="ws://127.0.0.1:${port}/" npx playwright test -c playwright.visual.config.ts "$@"
