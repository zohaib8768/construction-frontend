# Construction AI frontend

Next.js, React, TypeScript and Three.js frontend for Construction AI. This is an independent Git repository: application routes, components, API types/contracts, licensed test fixtures, tests, documentation, Docker configuration and CI are all contained here. A fresh clone can build and run component checks without another checkout. Its initial local history is divided into setup, application, tests, operations and documentation commits. The initial history is published to [zohaib8768/construction-frontend](https://github.com/zohaib8768/construction-frontend).

The backend is a separate application repository. This frontend uses its authenticated API through a same-origin Next.js proxy. Geometry, quantities, money, schedules, authorization, source storage and optional AI providers remain backend responsibilities. No private storage, database or provider credential belongs in frontend configuration.

For development and choosing checks, see the [contributor guide](CONTRIBUTING.md).

## Local Docker startup

Start the backend using its own documented Docker Compose command first. Its API must expose the Docker DNS name `api` on the backend-created `construction-ai-local` network. No shared parent files, relative sibling checkout or combined Compose project is required.

From this repository:

```sh
# Fresh checkout only; retain existing frontend settings.
test -f .env || cp .env.example .env
docker compose up --build -d --wait web
```

Open <http://localhost:3000>. `API_INTERNAL_URL=http://api:8000` is server-only; browser requests use the same-origin `/api/v1` proxy. The backend must trust `http://localhost:3000` for its Origin/CSRF rules. If you change `WEB_PORT`, update the backend trusted origin too. The upload byte limit must agree with the backend. `/health` checks the frontend process; it does not certify API availability.

Run `./scripts/status.sh` to see running and stopped containers for this Compose project,
including services from optional profiles.
Use `./scripts/status.sh --running` to show only running containers.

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

Fresh full-suite and browser results, resource bounds and remaining verification limits are recorded in [post-split regression](docs/34_POST_SPLIT_REGRESSION.md).

P09.2d is complete locally and adds [reviewed reference-photo patch matching](docs/35_REFERENCE_PHOTO_MATCHING.md): propose target pixels near a supplied camera using a previously reviewed photo of the same IFC version, inspect similarity/ambiguity and explicitly choose each pixel. This requires similar views and close calibration; semantic first-photo recognition and independent real-site accuracy remain unverified.

Bounded matcher v2 now exposes nine local reference-sampling scale/angle combinations and their winning diagnostics. The separately owned backend includes generated calibrated IFC views with explicit synthetic labels; these are not real-site accuracy evidence. See [verification](docs/37_TEXTURED_IFC_MATCHING.md).

First-photo candidate appearance review: `docs/38_FIRST_PHOTO_CANDIDATE_REVIEW.md` explains supplied-camera selection, explicit OpenAI thumbnail consent, sampled visibility, strict uncertainty and verification limits.

[Predictive research](docs/39_PREDICTIVE_RESEARCH.md) evaluates supplied permissioned, project-separated historical cost/day records locally against a baseline and offers gated research-only forecasts; synthetic data establishes arithmetic only. [IFC placement editing](docs/40_IFC_PLACEMENT_EDITING.md) previews one isolated column translation, validates native vertices/quantities and creates a separately reviewed immutable revision with professional IFC/JSON handoff. Neither changes estimates, schedules or approvals automatically. Final executed checks and cleanup are recorded in [implementation closure](docs/41_IMPLEMENTATION_CLOSURE.md).

**Project agent** uses a light, resizable side panel inspired by the reference application. Open **Ask agent** in the bottom-right corner of any signed-in page. Search previous chats from the header menu, use a suggested starting prompt, or type directly. On desktop the workspace reflows beside the panel; on mobile the chat fills the screen. Type immediately, resume **Chat history** or start **New chat**; the current page or conversational clarification supplies project context. The panel keeps your chat/draft across navigation and minimization. `/agent` lists private chat history; contextual assistant links open the dock with earlier saved answers/briefs. **More** holds optional tools and attachments; changes still need human confirmation. Account/sign-in/password operations are excluded from agent tools. Answers render as markdown; after you confirm or cancel a proposed change the agent continues the same task automatically. See [agent v2](docs/48_AGENT_V2.md), [current agent UI and verification](docs/45_REFERENCE_AGENT_UX.md), [unified result compatibility](docs/43_UNIFIED_AGENT_CHAT.md) and [agent workflows](docs/42_AGENT_WORKFLOWS.md).

**Chat history:** the workspace menu now starts with **Getting started**, then **Projects** and **Chat history**. Open, rename or confirm deletion of your private chats from `/agent`; **Ask agent** remains available in the bottom-right corner. Contextual assistant links still open the dock. See [chat history and verification](docs/46_CHAT_HISTORY.md).

## GitHub checks

The Docker build context excludes common local credentials, private key files,
CLI settings, logs and editor metadata at any depth through `.dockerignore`.
Archived local history and host build/hosting outputs are also excluded.
Recursive rules follow [Docker's ignore syntax](https://docs.docker.com/build/concepts/context/#syntax).

In GitHub, open **Actions → Frontend checks → Run workflow** to recheck a branch
without creating a new commit. Pushes and pull requests also run checks. Runs for
the same branch cancel superseded work and have a 30-minute job limit.

Before Docker checks/builds, CI runs
`npm audit --package-lock-only --omit=dev --audit-level=high` with Node 22.
This checks locked production dependencies against npm advisories without a host
install and fails on high/critical advisories or a registry error. It does not
update the lockfile or automatically fix packages. Development-only dependencies
are outside this gate; a passing audit is not a full security assessment.

Every CI checkout sets `persist-credentials: false` so authentication is not
retained in local Git configuration for subsequent build/test steps; see the
[checkout input reference](https://github.com/actions/checkout/blob/v4/action.yml).

Open a workflow run's **Summary** page for dependency audit, lint/types/component
tests and Docker build outcomes. The final summary step also runs after failures
while the runner is available; cancellation or a job timeout can prevent it.
Browser integration remains the explicit local workflow described above.
See [GitHub job summaries](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-commands#adding-a-job-summary).

## Git line endings

Git ignores local package-manager credentials (`.npmrc`, `.pypirc`, `.netrc`),
SSH/CLI credential directories (`.ssh/`, `.aws/`), editor state, logs and archived
local history, including nested copies. Keep shareable configuration in the
tracked `.env.example` template.

Text files use LF line endings through `.gitattributes`, independent of local
Git settings. Image assets keep their original bytes. Existing files are not
rewritten by this change.
IFC fixtures also retain their exact source bytes for provenance checks.

The [2026-10-28 maintenance audit](docs/47_MAINTENANCE_AUDIT.md) records HTTP
error recovery, full-chat cancellation, dependency updates and verification limits.
