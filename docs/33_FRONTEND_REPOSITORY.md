# Independent frontend repository

The user's finalized layout has exactly two independent application repositories, `construction-frontend` and `construction-backend`, under the local `construction-ai` directory. That directory holds no shared Compose, source, fixtures, docs or Git repository. Either repository can be cloned to another location; no relative path to the other is required.

Frontend owns `app/`, `components/`, `lib/`, `public/`, `tests/`, `e2e/`, package/lock/config files, Dockerfile, Compose, environment template, its check scripts/CI, local copies of API contracts and licensed fixtures, product/workflow/verification docs, planning and agent context. Test fixture references resolve inside this repository. The fixtures retain original licences, attribution, exact hashes and synthetic/demo labels. API contracts are a pinned compatibility copy; intentional backend API changes must update this copy alongside affected frontend code.

Backend owns authentication, SQLAlchemy/Alembic/PostgreSQL, Redis/Celery, private local media, IFC isolation, deterministic calculations and optional server-only AI transport. Frontend does not duplicate those services or credentials. The integration boundary is HTTP through the same-origin authenticated proxy and the backend-created Docker network `construction-ai-local`, API alias `api`. This is a local application connection; no cloud service or remote browser is added.

Frontend Compose project `construction-frontend` defines `web`, optional `web-check` and `e2e`. Runtime web has no cross-project `depends_on`; start the backend first using its own instructions. The dependency-only `checks` Docker stage avoids a production Next.js build during component checks. Browser assets and fixtures are all local. CI runs frontend checks/builds; real API/browser verification needs an explicitly running local backend, with migrations and worker healthy.

## Documentation and history

Product/domain documents retain the complete system context. Phase verification documents describe executed checks at the time and are historical evidence, including old paths/combined-service commands. They do not claim the repository move has been verified. Use README and `docs/13_LOCAL_DOCKER_DEPLOYMENT.md` for current commands. Backend-only operations remain the responsibility of the backend repository; this checkout never loads a sibling script or environment file.

This reorganization changes build/test/documentation paths and independent service orchestration. It adds no feature, model/dependency upgrade, migration, automatic AI call, persistence reset, remote, commit or push. Existing backend volume names remain owned and preserved by the backend project.

## Split-specific verification

Verified locally on 2026-10-15 after the repository move:

- All build/bind inputs resolve inside this checkout; all 30 component/browser fixture references resolve locally. Shell syntax and whitespace checks passed.
- `./scripts/check.sh` passed standalone Compose validation, ESLint, TypeScript and **161 component tests across 13 files** in 58.42s, with one worker and networking disabled. Existing test-only duplicate React-key warnings were nonfatal. No runtime code changed.
- A network-disabled check container also ran successfully with a deliberately nonexistent configured backend network. A clone can perform component checks without starting or checking out a backend.
- `docker compose build web` passed the production Next.js build from this repository's own Docker context.
- `docker compose run --no-deps --rm -T web-check npm run test:e2e -- --list` discovered **21 browser cases in 11 files**, verifying imports/fixtures without a browser download or launch. This is discovery, not executed Chromium acceptance.
- This independent frontend Compose project joined backend-created `construction-ai-local` and became healthy. Backend-only and explicit frontend-inclusive runtime gates passed six and ten requests respectively. A separate **24-check HTTP integration** through this production frontend proxy passed account/session/CSRF, project creation/deletion, actual Celery/native IFC import, exact private source and mesh downloads, three authenticated server-rendered pages, logout and anonymous denial. This checks proxy and server rendering, not browser JavaScript/WebGL. The backend used its isolated `_test` database, Redis DB 2 and temporary media; AI was disabled and no provider call occurred.
- Backend validation separately passed **265 unique selected regression cases** across the original run and corrected path rerun, **124 tooling cases** (with 52 release cases rerun after a local-contract default fix), Ruff, migration round-trip/drift, native IFC and worker health. These are backend evidence, not additional frontend tests. The full backend suite was not rerun for the layout change.
- Preservation checks confirmed all 201 runtime application/migration/asset files across both repositories remained byte-identical. The frontend Git repository is unborn `main` with no index entries, remotes, commits or pushes.

Both projects' verification services and networks were stopped/removed after the checks. The temporary media volume and temporary check/test images were removed; existing PostgreSQL/media/Redis/Ollama volumes remain. No AI/model/browser image was downloaded. All 18 new build-cache records were selectively removed while every pre-existing cache record was retained. Runtime application images remain available locally.

The frontend component-check entry point and production build ran locally; hosted GitHub CI and live Chromium workflows were not executed during this split. Prior browser/feature acceptance remains historical. Separate browser integration is available through `./scripts/check-integration.sh` when deliberately requested with a compatible backend running. Backend exact commands, the initial legacy-path failures/corrections and its verification scope are recorded in that repository's `docs/33_REPOSITORY_LAYOUT.md`; this checkout does not load that file.

## Initial standalone Git history

After the split verification above, the user authorized local commits on 2026-10-15. The initial standalone history groups the existing verified snapshot into five commits: dependency/container setup, application implementation, regression tests/contracts/licensed fixtures, operations/CI, and documentation. These commits organize an existing implementation; they do not represent five newly implemented or independently tested phases. The unborn repository status above records the earlier split-verification checkpoint.

Private environment files, archived legacy Git metadata, generated assets and local artifacts remain excluded. This follow-up changes documentation and Git metadata only; it does not rerun application checks, start services, download models or change application code. The split verification and its scope limits remain as recorded above. GitHub remotes and pushes are pending the user's repository/account mapping.

Commit whitespace checks preserve the existing trailing space in the two verbatim upstream licence copies (`fixtures/ifc/LICENSE` and `fixtures/site-registrations/rendered-column/SOURCE_LICENSE.txt`); those files remain byte-identical to the verified inputs. Other staged files pass whitespace validation.

## Subsequent publication and full regression

The initial five-commit history was subsequently published to the matching repository under zohaib8768. Read [post-split regression](34_POST_SPLIT_REGRESSION.md) for the fresh 796 backend / 124 tooling / 161 component / 20 Chromium passes and one optional live-AI skip. This supersedes the earlier lack of full-suite/browser execution for the split; canonical backend dependency rebuilding and hosted CI retain the limits recorded there. Earlier publication-pending statements above describe historical checkpoints.

## CI maintenance — 2026-10-29

Added manual workflow dispatch, cancellation of superseded branch runs, a
30-minute job limit and a high/critical production dependency audit gate.
`npm audit --package-lock-only --omit=dev --audit-level=high --json` passed with
zero reported production vulnerabilities. Offline YAML parsing, trigger,
permission/concurrency/timeout and preserved-check assertions, embedded shell
syntax, README relative links and Git whitespace checks passed. No lockfile or
application source changed. Builds, application/browser tests and hosted Actions
were not run for this CI/docs change; no services, installs or AI calls were needed.

## Docker context maintenance — 2026-11-03

Extended `.dockerignore` for root/nested local credentials, private keys, CLI and
editor metadata, logs, archived local history and host build/hosting outputs.
Existing exclusion rules remain unchanged. A limited static basename-pattern
check covered 21 synthetic root/nested paths; none of the 258 tracked files match
an added exclusion. Git whitespace checks passed. These checks are not Docker's
matcher or an image build. Application source, lockfiles and private files were
not changed; Docker builds, application/browser tests and hosted CI were not run
locally for this configuration/docs change. No services, installs or AI calls were needed.

## Git staging maintenance — 2026-11-04

Added Git exclusions for local package-manager credentials, SSH/CLI credential
directories, editor state and archived local history, including nested copies.
Git's `check-ignore --no-index` passed with 36 private/artifact example paths at
three directory depths and 14 public/source/template example paths. The checks
used disposable repositories with global excludes disabled and also checked
private paths in this checkout. None of the 258 tracked inputs became newly
ignored. Existing rules and `.env.example` trackability are preserved;
whitespace checks passed. Temporary fixtures were removed. Application source
and lockfiles did not change; application/build/browser tests and hosted CI
were not run locally. No services, installs or AI calls were needed.

## CI checkout maintenance — 2026-11-05

Disabled credential persistence on the CI checkout. Offline YAML parsing with
duplicate-key rejection, checkout-input assertions, exact comparison against
the previous workflow after removing that input, embedded shell syntax and Git
whitespace checks passed. Existing permissions, triggers, limits and check
commands are preserved. Application/build/browser tests and hosted Actions were
not run locally for this CI/docs change; no services, installs or AI calls were needed.

## CI result summaries — 2026-11-10

Added a bounded final job summary for the audit, component checks and Docker
build. Offline YAML/unique-step/reference checks, exact preservation of the old
workflow after removing summary additions, shell syntax and six real shell
renders with simulated outcomes passed. Skipped/missing outcomes remain explicit;
browser execution remains a separate workflow. Whitespace checks passed.
Application/build/browser tests and hosted Actions were not run locally for this
CI/docs change. No services, installations or provider calls were needed.

## Contributor documentation — 2026-11-11

Added a standalone contributor guide with verification choices, runtime costs
and review evidence requirements; linked it from the README. Relative links,
five command references, shell syntax, executable scripts/spec paths and Git
whitespace checks passed. The documented startup copy now retains an existing
frontend `.env`; fresh creation and preservation passed using temporary synthetic
files, which were removed. Application tests, builds, browser workflows and
hosted CI were not executed for this docs-only change. No services, installs or AI calls were needed.

## Project dropdowns — 2026-11-11

`components/project-form.tsx` now uses native, labelled dropdowns for currency,
region and timezone in both project creation and settings. The standalone
`lib/project-options.json` pins 165 currency codes from this repository's
`contracts/openapi.json` project-input enum, 249 country/territory names and 419
timezone IDs (including UTC) from the public-domain IANA tzdb 2026f tables.
Updating this catalog requires no runtime lookup or extra dependency. Currency,
region and timezone remain independent choices. Existing custom regions and
timezone aliases stay selected as explicit saved-value options; edits do not
silently replace them. Existing backend validation remains authoritative.

`tests/forms.test.tsx` covers dropdown defaults, independent selections, exact
submitted values, preservation on editing and currency-contract parity. Updated
`e2e/foundation.spec.ts` for selection/persistence and
`e2e/case-study.spec.ts` to select options instead of filling text fields.

Verification: `docker compose build web-check web` passed the production build;
`docker compose run --no-deps --rm -T web-check` passed lint, TypeScript and all
248 tests in 21 files. A read-only check against the running backend's `ZoneInfo`
accepted all 419 timezone IDs. `docker compose up --no-build -d --wait
--wait-timeout 90 web` started the updated frontend healthy. Native Chrome checks
confirmed all three dropdowns and retained defaults on the real create/settings
pages. The automated Playwright suite was not rerun; no additional browser image
was downloaded, existing projects were not modified and no AI requests were made.


## Pull request review guidance — 2026-11-16

Added `.github/pull_request_template.md` and linked it from `CONTRIBUTING.md`.
The template asks for concrete behavior, scoped verification, unexecuted checks
and applicable compatibility notes, with repository-specific commands and clear
separation of offline, browser and genuine-provider evidence. It adds no CI gate
or runtime dependency.

Verification: local relative-link resolution, referenced script/Make/npm command
checks and Git whitespace checks passed. Application tests, builds, browser
workflows and hosted template rendering were not run for this documentation-only
change. No servers, Docker services, installs, seed/reset actions or provider calls
were needed.

## Editor defaults — 2026-11-18

Added a repository-local `.editorconfig` and contributor guidance. Scoped source
and documentation patterns use UTF-8, LF endings, final newlines and consistent
indentation. Markdown retains intentional trailing-space breaks. Python and shell
indentation use four spaces; existing Makefiles retain tab recipes. IFC and
binary fixture formats do not match the rules. No existing source or fixture was
reformatted, and lint/format tools remain authoritative.

Verification: the already installed Prettier resolved LF and indentation for
6 representative source/document paths, and five IFC/image/PDF/icon paths had
no matching editor configuration. Strict config parsing/property assertions,
contributor links, agreement with Git's LF policy and Git whitespace checks
passed. This validates configuration resolution, not editor UI behavior.
Application tests, builds, browser workflows and hosted CI were not run for this
editor-configuration/docs change. No services, dependency installs or provider
calls were needed.

## Bug report guidance — 2026-11-19

Added `.github/ISSUE_TEMPLATE/bug_report.md` with repository-specific environment
and diagnostic prompts, and linked it from `CONTRIBUTING.md`. Reports ask for a
minimal reproduction, expected/actual behavior, versions and checks actually
tried, distinguishing demonstration wiring from genuine model evidence. Existing
troubleshooting docs are referenced; no runtime or CI behavior changes.

Verification: YAML front matter parsed with duplicate-key rejection using the
existing local PyYAML installation. Metadata fields, Markdown sections/comments,
relative links, diagnostic-document paths, documentation-only change scope and
Git whitespace checks passed. Application tests, builds, browser workflows and
hosted GitHub template rendering were not run for this docs-only change. No
servers, installs, seed/reset operations or provider calls were needed.

## Bounded log inspection — 2026-11-23

Added executable `scripts/logs.sh` and contributor usage guidance. The helper
resolves its own checkout and prints the last 100 lines per container, with
timestamps and no color. Optional arguments select services; frontend defaults
to `web`, while backend defaults to this Compose project's services. Empty or
option-like arguments are rejected so callers cannot enable follow mode or
replace the line limit. Docker exit status is preserved. The helper does not
start services or redact output.

Verification: shell syntax and seven disposable Docker-stub execution cases
passed, covering defaults, explicit services, three invalid arguments, failure
exit propagation and standalone relocation to a path containing spaces. Temporary
paths were resolved canonically for macOS aliases. Contributor links, intended
file scope and Git whitespace checks passed. The installed Compose CLI's logs
help confirmed the flags. Actual service-log retrieval, application tests,
builds, browser workflows and hosted CI were not run for this tooling change.
No servers, installs, seed/reset operations or provider calls were needed.

## Log helper usage — 2026-11-24

Added standalone `-h`/`--help` to `scripts/logs.sh` and documented it in the
contributor guide. Help describes service selection, repository defaults and the
100-line limit, exits successfully without Docker and runs before directory
resolution. Mixed help/service arguments remain usage errors. Normal bounded
logging and Docker error propagation remain intact.

Verification: shell syntax and 12 execution cases passed, including both help
flags with an empty PATH, six invalid/mixed argument cases, default and explicit
service selection, Docker failure propagation and standalone relocation to a
path containing spaces. Docker calls used a disposable stub. Contributor links,
intended file scope and Git whitespace checks passed. Temporary fixtures were
removed. Actual service-log retrieval, application tests, builds, browser
workflows and hosted CI were not run for this helper change. No servers,
installs, seed/reset operations or provider calls were needed.

## Log excerpt size — 2026-11-25

`scripts/logs.sh --tail N` accepts 1 to 1000 lines per container before any
service names. Omitting the option still returns the latest 100 lines.
The contributor guide shows how to request a short excerpt.

Shell syntax, Git whitespace and 18 local execution cases passed. The cases
covered help, default and explicit services, the line limits, rejection of
invalid inputs and Docker exit status propagation. The checks used a temporary
Docker stub. Live log retrieval and application suites were outside this check.

## Compose configuration preflight — 2026-11-26

Added `scripts/check-compose.sh` to validate local Compose inputs across all
profiles, with usage in the contributor guide. The installed Compose CLI passed
from outside the checkout with an unavailable Docker socket. A malformed
temporary Compose file returned a validation error. Shell syntax, argument
rejection, contributor links and Git whitespace checks passed. This check covers
configuration parsing. Application tests and container startup were outside this check.

## Compose log rotation — 2026-11-29

Set Docker's `json-file` log rotation to 10 MB per file and up to three files
per container. The contributor guide explains when the new settings take effect.

The Compose CLI validated all profiles without a Docker daemon. Comparison with
HEAD confirmed the expected logging options on every service and found no other
resolved configuration differences. Git whitespace checks passed.
Runtime log rotation remains unverified.

## Compose service listing — 2026-12-01

Added `./scripts/check-compose.sh --services` to list service names from all
profiles for use with the log helper. Calling the script without arguments
still validates quietly.

Both modes passed with the Compose CLI from another directory and an unavailable
Docker socket. The checks verified the expected service names, argument handling
and failure on malformed YAML. Shell syntax and Git whitespace checks passed.

## Compose diagnostics in bug reports — 2026-12-01

The bug report template now points reporters to the Compose config check and a
short log excerpt for the relevant service. Verified the documented service
name using the Compose CLI, ran configuration validation with an unavailable
Docker socket, and checked the log helper's usage output. Template content
outside the new section and Git whitespace checks passed. Log retrieval
requires an existing container and was outside this documentation check.

## Compose validation before builds — 2026-12-03

The frontend check command validates all Compose profiles before building the check image. Verified in an isolated checkout with an unavailable Docker socket. The Compose CLI accepted valid configuration and rejected malformed YAML before the build path. Shell syntax and the check command’s preflight order were checked. The Docker builds and runtime suites were outside this local check.

## Local container status — 2026-12-07

Run `./scripts/status.sh` to list running and stopped containers across all Compose profiles. Shell syntax, help and invalid arguments, checkout resolution, Compose arguments, and error propagation passed with a Docker stub. The real CLI reported the expected error with an unavailable Docker socket. Listing live containers requires a running Docker engine.

The `--running` option filters the listing by Docker’s running state. Verified shell syntax and used a Docker stub to check the default and filtered arguments, rejection of invalid arguments, and propagation of Docker’s exit status. The Compose CLI accepted the filter and reached the intentionally unavailable socket. Live container output was outside this check.

## Time-filtered log excerpts — 2026-12-08

The log helper accepts `--since` with a duration or a timestamp and keeps the existing per-container line limit. Shell syntax and Git whitespace checks passed. A Docker stub verified default and filtered arguments, both option orders, rejected arguments, and exit status propagation. The Compose CLI reached an intentionally unavailable Docker socket with both filters selected. Live log retrieval was outside this check.

## Offline Compose helper checks — 2026-12-09

The CI workflow runs `./scripts/check-compose-helpers.sh` before its build steps. The check uses a Docker stub to verify Compose command arguments, checkout resolution, help, and rejection of invalid options. Ran the check locally from outside the checkout with an unavailable Docker socket. Deliberate changes to service listing, status filtering, and log filtering in temporary copies each caused the check to fail. Also verified CI step order, workflow YAML and shell syntax, and Git whitespace. Full builds and runtime tests were outside this local check.
