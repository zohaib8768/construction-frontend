#!/bin/sh
set -eu
# Run from any directory; all inputs belong to this checkout.
cd "$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
export COMPOSE_PARALLEL_LIMIT="${COMPOSE_PARALLEL_LIMIT:-1}"
docker compose --profile test config --quiet
docker compose build web-check
docker compose run --no-deps --rm -T web-check
