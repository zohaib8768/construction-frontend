# Matcher-v2 frontend verification

The 2026-10-19 follow-up updates the independent frontend for `sitetwin-patch-match/2.0.0`. The pinned API contract/types now include fixed reference-sampling scales 0.8/1/1.25, angles −15°/0°/15° and nullable per-point winning values. The transient matching table shows “Reference sampling” as `scale× / angle°` or “Unavailable”. These map target offsets into reference coordinates, not a fitted physical camera/object pose or confidence.

The existing workflow remains explicit: select a currently human-reviewed reference, preview, inspect source/target pixels and ambiguity, choose one proposed pixel, reconfirm coordinates and save an immutable registration needing separate review. No pixel is implicitly used, camera fitted, source modified or review approved. Component and real-browser assertions check the transform diagnostics while preserving those controls and stale-result invalidation.

## Backend-owned generated data

The separate backend repository owns `fixtures/site-registrations/textured-column/` and its `docs/37_TEXTURED_IFC_MATCHING.md`. It contains a built-in AI-generated concrete texture, the exact prompt/hash, attribution for the existing licensed native IFC column, four reproducible virtual-camera views and exact generated native labels. No frontend build/runtime/test depends on that sibling checkout. The actual native generated views are exercised by backend API and offline tests; the frontend browser uses its own deterministic PNG pair, existing licensed IFC and actual API/worker.

All generated views are one synthetic development group, not real photographs or independent projects. At a declared 2px scoring tolerance they produce six proposals (four correct, two incorrect) and 15 abstentions across 21 references. Incorrect proposals are retained, and no real-site accuracy is claimed. Full P09.2 still needs representative permissioned real-site holdouts, semantic correspondence, robust visibility/viewpoint handling and measured acceptance criteria. P09.3/P09.4 remain unstarted.

## Executed checks

ESLint and TypeScript passed. All **172 component/reference tests across 13 files passed** in 81.00s with one CPU. Existing unrelated duplicate-key warnings in revision component fixtures remain nonfatal. The canonical production Docker build passed using cached pinned dependencies; no npm package, model or browser was downloaded. An initial network-disabled check-stage build changed its cache key and failed; normal network settings reused the existing dependency layer. No application assertion was relaxed.

The backend-owned suite separately passed 235 combined offline checks (29 matcher + 206 tooling) and full Ruff lint/format. The eight-service Compose gate and real frontend/API runtime gate passed (10 HTTP requests, zero gate mutations), with real Celery pong. API contract copies are byte-identical. The full backend suite separately passed **838 tests in 1041.63s**, including reversible migrations/schema drift, PostgreSQL/Redis, security/isolation, native IFC and matching integration. Runtime drift and IfcOpenShell 0.9.0 passed; source-generated OpenAPI matches both pinned copies. Focused browser details and cleanup are recorded below; none of these backend results is implied by frontend unit checks.

Browser checks use temporary copies of this repository's actual E2E source/fixtures, pinned Playwright 1.64.0, one worker, existing host Chromium 153.0.8010.12/revision1243 and the repository's action/assertion limits/software WebGL flags. This does not verify the default Playwright Chromium revision1248 or its Linux browser image. Live AI stays disabled. No hosted CI, commit or push is performed.

Start the backend first using its own `docker compose up --build -d --wait`, then use that same command here when you want the application running. Data import remains explicit; startup does not seed or upload fixtures.


## Browser execution details

All three unique registration Chromium cases passed across the focused run and an unchanged single-case rerun: supplied-camera/review/role boundaries, pose/corner previews, and reference-photo matching. The new matching case also passed again for mobile visual inspection, including all seven known displacements, engine-v2 grid/selected-transform diagnostics, zero implicit persistence/use, explicit one-row use and renewed confirmation. At 390px the document had no horizontal overflow; the actual matching screenshot was inspected.

The initial temporary QA bridge was internal-only, which Docker Desktop did not forward to the host; those browser attempts failed before reaching registration. Adding a separate frontend-only edge bridge fixed loopback access while keeping the database/Redis/API/worker private. The first warmup run then passed pose/matching but hit the existing 5-second navigation assertion after a successful registration POST taking about 4.17s; the unchanged supplied-camera case passed separately in 1.6min. The new matching visual rerun passed in 52.0s. No test assertion, timeout, application permission or registration rule was relaxed. A grep selecting no tests was corrected; it is not counted as a pass. This records focused coverage, not a fresh full-app browser suite or genuine-provider rerun.


## Commands and changed boundaries

Backend verification ran the `scripts/check.sh` component commands against a temporary Compose project using the existing frozen runtime and current read-only `app/`, migrations, tests, scripts, fixtures and contract mounts. This does not claim a fresh canonical backend image/dependency rebuild or literal unmodified `scripts/check.sh` startup. The commands include `pytest -q -p no:cacheprovider`, the offline `pytest --noconftest -q -p no:cacheprovider tests/test_site_match_engine.py /checks/tests`, `ruff check`, `ruff format --check`, migration round-trip/`alembic check`, native version, Celery ping and `check-release.py compose/runtime`. Frontend ran `npm run lint && npm run typecheck && npm test -- --maxWorkers=1` in its checks stage, `docker build --target runtime`, and the real repository `e2e/site-registrations.spec.ts` via its pinned Playwright runner and temporary host-browser config.

Changed backend boundaries: the pure `app/sitetwin/match_engine.py`, response schema, generated-view builder/tests/fixture provenance, generated-view API integration test, pinned contract, release lint coverage and documentation. Changed frontend boundaries: response types/contract, matching diagnostics component, component/browser assertions and documentation. No migration, dependency, account/remote, private environment, provider default or deterministic domain calculation changed in this follow-up. The preceding uncommitted reference-matching/evaluation work is preserved.


## Final integration refinement

After the full 838-test run, the generated-view API test was strengthened to use explicit virtual-photo metadata and the shared fixture-root convention, check native world/projection/source/demo provenance, and retain exactly one proposal above 2px in the zoom/roll target. That final test passed independently: **1 passed in 41.73s**, including another test-database migration round-trip/drift check. Ruff lint/format passed for the refined file. Production code did not change after the complete suite. Contract parity, shell syntax and whitespace checks passed; the duplicate historical matching ADR number was disambiguated from the repository-split ADR.


## Completed cleanup

All temporary Construction verification containers, both QA networks and their project data volumes were stopped/removed. The two task-created frontend check/runtime images and five exact new build-cache records (201.4MB) were removed. Temporary Playwright source/runner copies, screenshots, traces, CLI reports and helper files were deleted after recording the results. No Construction service is left running. The three pre-existing unrelated services, original runtime images, private environments and normal PostgreSQL/media/Redis/Ollama volumes were preserved. The requested texture/calibrated-view fixture (about 4.4MiB), source attribution and reproducible generator remain intentionally. The built-in image generator's original output remains in its managed output directory. Changes remain local and uncommitted; no remote or account was modified and no hosted CI/push was run.
