# Paste this into Codex from repository root
You are implementing the Construction AI Assistant described by the files in this repository. Treat `AGENTS.md` and `docs/*` as binding requirements.

Git layout: this checkout is the independent `construction-frontend` repository on `main`. Its Compose/Dockerfile/scripts/contracts/licensed fixtures/docs/tests are local to this checkout. There is no parent repository or shared parent configuration. Read `docs/33_FRONTEND_REPOSITORY.md`; do not require sibling files. The separately managed backend creates `construction-ai-local` and exposes API DNS `api`. The user subsequently authorized the initial local commits, grouped by setup, application, tests, operations and documentation. Remotes and pushes remain pending; do not infer push authorization from local commits.

1. Read `README.md`, `AGENTS.md`, `docs/00_PRODUCT_BRIEF.md`, `docs/01_PRD.md`, `docs/02_ARCHITECTURE.md`, `docs/03_DOMAIN_MODEL.md`, `docs/06_SIMULATION_SPEC.md`, `planning/IMPLEMENTATION_BACKLOG.md` and `planning/DEFINITION_OF_DONE.md`.
2. Briefly summarize the system, the two entry paths (constrained concept + IFC upload), current verified slice, authorized next work, non-goals and applicable acceptance criteria. Read the latest slice's workflow/verification document before changing it.
3. Inspect current repository state. If empty, initialize it. If existing, adapt rather than deleting user code. Verify current dependency compatibility and pin versions.
4. For a new unimplemented repository, **implement only P00**: Docker-based Next.js + FastAPI + Pydantic v2 + SQLAlchemy 2.x + Alembic + PostgreSQL + Redis + private Docker-volume local filesystem storage; auth/RBAC, project CRUD, tests and CI. For this existing repository, preserve completed slices and continue only the user's authorized next slice from the backlog. P00–P08, P09.1, P09.2a and bounded P09.2b are complete locally. Bounded P09.2c pose-guided local image-corner suggestions are complete locally; read `docs/32_SITE_CORNER_SUGGESTIONS.md`. Corner response/proximity never proves IFC identity, visibility or accuracy. No automatic matching, fitting, save or approval is authorized by this helper, and full P09.2 real-site evaluation remains incomplete.
5. Run applicable frontend health checks, lint/typecheck, component tests, production build and explicit integration checks. Backend migrations/tests belong to the backend repository. Explain exactly what was run and any failures. Update docs/ADRs when decisions change.
6. End with exact local start commands, files changed, actual checks/results, limitations and the next relevant backlog/document. Do not mark a slice complete before its applicable checks pass or start a later slice without authorization.

Never implement fake working estimates; do not promise construction-grade engineering outputs.

**Hard constraints:** no Django/DRF, MinIO, S3, GCS, Cloud Run, Cloud SQL or other Google Cloud services. Persist media in Docker named volumes; implement authorized file access. Use `docker compose up --build` as the local start target.

Optional OpenAI hosted inference is a separately user-authorized exception described in `docs/29_AI_PROVIDER_CONFIGURATION.md`; it does not add cloud storage or change deterministic authority. Local pose/corner tools make no AI calls and must not inherit provider/network behavior.
