# Codex instructions — Construction AI Assistant
These instructions apply throughout this independent frontend repository. All frontend runtime, build, test and documentation inputs must remain inside this checkout; do not recreate a shared parent workspace, reference sibling files or introduce a backend implementation here. The separate backend exposes `api` on the external Docker network `construction-ai-local`. Read `docs/33_FRONTEND_REPOSITORY.md` for the split boundary.

## Operating mode
- First read `README.md`, `docs/00_PRODUCT_BRIEF.md`, `docs/01_PRD.md`, `docs/02_ARCHITECTURE.md`, `docs/06_SIMULATION_SPEC.md` and the relevant backlog phase.
- Start with **P00** only. Implement subsequent phases only after tests for the previous phase pass. Do not implement everything in one pass.
- Before coding: give short implementation plan, affected modules, acceptance tests, and assumptions. After coding: list files changed, commands run, tests, and remaining limitations.
- Prefer cohesive, end-to-end vertical slices over frontend-only scaffolds.
- Default stack: Next.js/TypeScript frontend; FastAPI/Python backend; PostgreSQL with SQLAlchemy 2.x and Alembic; Celery/Redis; local Docker volume file storage; IfcOpenShell; a compatible That Open/Three.js viewer. Verify current SDK/library APIs before coding, lock versions, document conflicts.
- Keep modules isolated: accounts, projects, models, design, quantities, estimating, scheduling, scenarios, assistant, reports, audit.
- Alembic migrations required for database schema edits; FastAPI OpenAPI schemas updated alongside endpoint changes; tests required for nontrivial behavior.

## Non-negotiable rules
1. **Do not fake AI results** or hard-code cost/time figures in production endpoints. Clearly label demonstration fixtures.
2. LLMs are **not** the authority for units, quantities, costs, geometry, structural adequacy, schedule arithmetic, or approvals. Call validated deterministic tools.
3. No unbounded prompt-to-construction-ready BIM. First release: editable parametric massing/concept, labeled conceptual only.
4. Preserve immutable import versions, baseline snapshot, rate library version, calendar, calculation engine version, assumptions, provenance and audit events.
5. Explicit SI base units internally; retain original units/currency. Decimal for money; rounding policy documented. No silent missing data defaults.
6. Auth and authorization on every project-scoped endpoint, local-file download endpoint and asynchronous job. Test tenant/project isolation.
7. Treat IFC and uploaded documents as untrusted. Set file-size limits, sandbox workers, sanitize filenames, avoid SSRF and unsafe parsing.
8. Only support change operations actually computed. Unsupported geometry/edit/class => explicit `unsupported` with explanation.
9. No engineering certification, code compliance or structural safety claims; human review required.
10. Don't automatically approve, publish, overwrite a baseline, send external messages, or purchase materials.
11. No secrets committed; avoid dependency creep; implement meaningful logging and error handling.
12. When uncertain, record the assumption in `docs/11_ADRS_AND_OPEN_QUESTIONS.md` and choose the narrowest workable implementation.

## Completion
Run applicable frontend lint/typecheck, component/reference tests, production builds and genuine API/browser integration tests. Backend migrations, schema generation and native/backend tests run in the backend repository when that code changes; never claim they passed from frontend checks. Record results honestly; failing/unexecuted tests cannot be presented as passed.
