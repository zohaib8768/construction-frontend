#!/bin/sh
set -eu
cd "$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
export COMPOSE_PARALLEL_LIMIT="${COMPOSE_PARALLEL_LIMIT:-1}"
# Backend must already run on construction-ai-local with api DNS and localhost:3000 trusted.
# This script starts only the frontend and leaves its lifecycle under user control.
docker compose up --build -d --wait web
docker compose run --build --rm -T e2e npm run test:e2e -- "$@"
