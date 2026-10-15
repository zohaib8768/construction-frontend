# Frontend local Docker operations

This independent repository contains the Next.js web application and its own locked build, checks, Chromium tests, fixtures and contracts. All project/database/media persistence stays in the separately managed backend. No cloud hosting/storage, MinIO, AWS or Google Cloud integration is implemented.

## Configuration and startup

Copy `.env.example` to private `.env`. It contains only non-secret frontend settings: loopback `WEB_PORT=3000`, server-only `API_INTERNAL_URL=http://api:8000` and `MAX_UPLOAD_BYTES=10485760`. Never copy the backend environment into this repository: its DB/session/provider secrets are not needed by web or frontend tests.

Start the backend using its own Compose documentation. It creates the external `construction-ai-local` network and gives its API the DNS alias `api`; it must trust `http://localhost:3000` and run its worker for import/browser tests. Then run `docker compose up --build -d --wait web` here. Missing network errors require starting the backend first, rather than recreating storage/services here. A different port requires corresponding backend trusted-origin configuration. Frontend `/health` is process health only; protected pages/proxy requests require a reachable backend.

`docker compose down` stops only this frontend project. There are no frontend persistent data volumes. Backend database/media backups, migrations, restore and optional OpenAI/Ollama configuration must follow backend instructions; those operations do not run from this checkout. Existing backend named volumes and their project name are unaffected by this split.

## Checks and limits

`./scripts/check.sh` runs local Compose validation and the dedicated Docker `checks` target (ESLint, TypeScript, all component tests) with network disabled, one Vitest worker and 2 CPU/2 GB bounds. It starts no server. `docker compose build web` verifies the production build. Dependencies are installed from the committed npm lock during image build.

`./scripts/check-integration.sh site-registrations.spec.ts` explicitly builds/starts this frontend and executes real Chromium/API workflows against the already-running backend. Omit the argument to run all browser cases. This writes ignored local `test-results/` and creates labelled synthetic backend records using ordinary APIs. It leaves web running for inspection; stop it with `docker compose down` when finished. Runtime web and browser containers join the shared application network; the one-shot component checker does not.

The browser keeps trusted `http://localhost:3000` as its origin, using Chromium `MAP localhost web` inside Docker. No host port remapping, cloud browser or backend clone is needed by the browser container. Legacy optional live-AI cases remain skipped by default. No provider key is exposed to these services.

Historical pre-split deployment and verification commands in other retained documents record the original whole-system runs. Use this document and README for current frontend operations. Current split-specific verification, including unexecuted checks, is recorded in [repository layout](33_FRONTEND_REPOSITORY.md).
