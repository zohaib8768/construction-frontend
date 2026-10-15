# Construction AI frontend

Next.js, React, TypeScript and Three.js frontend for Construction AI. This is an independent Git repository: application routes, components, API types/contracts, licensed test fixtures, tests, documentation, Docker configuration and CI are all contained here. A fresh clone can build and run component checks without another checkout. Its initial local history is divided into setup, application, tests, operations and documentation commits. GitHub remotes and pushes remain pending.

The backend is a separate application repository. This frontend uses its authenticated API through a same-origin Next.js proxy. Geometry, quantities, money, schedules, authorization, source storage and optional AI providers remain backend responsibilities. No private storage, database or provider credential belongs in frontend configuration.

## Local Docker startup

Start the backend using its own documented Docker Compose command first. Its API must expose the Docker DNS name `api` on the backend-created `construction-ai-local` network. No shared parent files, relative sibling checkout or combined Compose project is required.

From this repository:

```sh
cp .env.example .env
docker compose up --build -d --wait web
```

Open <http://localhost:3000>. `API_INTERNAL_URL=http://api:8000` is server-only; browser requests use the same-origin `/api/v1` proxy. The backend must trust `http://localhost:3000` for its Origin/CSRF rules. If you change `WEB_PORT`, update the backend trusted origin too. The upload byte limit must agree with the backend. `/health` checks the frontend process; it does not certify API availability.

Stop this repository's services with `docker compose down`. This command does not stop the separately managed backend or remove database/media volumes. The frontend has no persistent project-data volume; backend PostgreSQL and private media own persistence. Never use `down -v` to clean backend project data.

## Verification

```sh
./scripts/check.sh
# Build the production frontend separately:
docker compose build web
# Optional genuine browser integration; requires the running backend and worker:
./scripts/check-integration.sh site-registrations.spec.ts
# Stop the frontend after integration checks:
docker compose down
```

`check.sh` validates Compose, builds the dedicated checks target and runs ESLint, TypeScript and all component tests with one Vitest worker in a network-disabled one-shot container. It starts no server/database/model. It uses only this checkout, pinned npm dependencies and local fixtures. The separate integration script builds/starts only `web`, then runs Chromium against actual backend APIs; it does not bootstrap, download or seed a backend or call an AI provider automatically. Browser tests explicitly create labelled synthetic workspaces and need a suitable local test backend. Optional legacy live-AI cases remain skipped unless deliberately enabled; do not enable them to verify repository layout.

The GitHub workflow runs local component checks and the production frontend build. Browser integration is an explicit local step; no backend checkout URL, secret or hosted test execution is invented. Existing historical verification results are not evidence that a new standalone checkout has passed checks.

See [frontend operations](docs/13_LOCAL_DOCKER_DEPLOYMENT.md), [repository split](docs/33_FRONTEND_REPOSITORY.md), [agent instructions](AGENTS.md), [starting context](codex/START_HERE.md) and the [implementation backlog](planning/IMPLEMENTATION_BACKLOG.md). Product, domain and historical verification documents are retained locally for context. Their pre-split backend/whole-system commands describe their original execution; current frontend commands are above. Backend migrations, backups, provider configuration and native sandbox tests belong to the backend repository.

The Dockerfile installs locked dependencies and generates the pinned Fragments worker locally; no CDN is required. Private environment files, generated assets, dependencies and test artifacts are ignored. Never put API/provider keys in this repository's `.env`, a `NEXT_PUBLIC_*` variable or a browser bundle.
