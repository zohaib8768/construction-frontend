# Contributing to the frontend

Start with [AGENTS.md](AGENTS.md), the [README](README.md) and the
[frontend boundary](docs/33_FRONTEND_REPOSITORY.md). UI, assets, contracts and
checks belong to this checkout; backend changes are reviewed in their own repo.

## Choose the relevant verification

| Change | Check | Runtime needed |
| --- | --- | --- |
| Documentation or Git configuration | `git diff --check` and verify relative links | None |
| Compose configuration | `./scripts/check-compose.sh` | Docker Compose CLI and valid local configuration |
| React, TypeScript, styles or client behavior | `./scripts/check.sh` | Docker; one-shot lint/types/component checks, no backend server |
| Production bundling or container setup | `docker compose build web` | Docker and build dependencies; starts no application server |
| Browser/API workflow | `./scripts/check-integration.sh site-registrations.spec.ts` or another relevant spec | Running backend/worker and the shared network; starts web and Chromium |

The component checker uses one Vitest worker and its configured resource bounds.
Browser verification creates labelled synthetic backend records and leaves web
running for inspection. Stop it afterward with `docker compose down`; manage the
backend lifecycle from its own repository.

The backend creates `construction-ai-local` and exposes DNS `api`. Browser-origin
trust must match the frontend port. Retain an existing private frontend `.env`;
its configuration contains frontend settings, while provider/database/session
credentials stay in the backend. See [local operations](docs/13_LOCAL_DOCKER_DEPLOYMENT.md).

## Keep changes reviewable

Coordinate `contracts/openapi.json` when the API changes and preserve licensed
IFC/image fixture provenance. Keep agent mutations subject to human confirmation.
Use an explicit provider-evaluation workflow when actual model behavior is in scope.

Describe the behavior changed and exact commands executed, including failures,
skips and checks left pending. Record scope in the
[frontend ledger](docs/33_FRONTEND_REPOSITORY.md) or relevant feature document.
Component results, browser discovery and executed browser tests are different
forms of evidence; report each by its actual scope.


## Pull request descriptions

Use the [pull request template](.github/pull_request_template.md) to describe the
problem, resulting behavior, exact verification and compatibility notes. Replace
the guidance with evidence for the current change; list unexecuted checks rather
than implying they passed. Keep validation proportional to the files changed.

## Editor settings

This checkout's [.editorconfig](.editorconfig) sets UTF-8, LF endings and consistent
indentation for source and documentation in supporting editors. Markdown keeps
intentional trailing-space line breaks. The rules exclude IFC and binary fixture
formats and do not replace the existing lint/format commands. No bulk reformat is
required when enabling these settings; keep existing fixture bytes intact.

## Reporting bugs

Use the [bug report template](.github/ISSUE_TEMPLATE/bug_report.md) for reproducible
problems. Include expected and actual behavior, the relevant commit/version,
minimal reproduction steps and redacted diagnostics. Note which checks were
actually tried and distinguish demonstration fixtures from genuine model output.

## Inspect recent logs

Run `./scripts/logs.sh --help` to see usage without Docker. The helper prints
the latest 100 lines per container with timestamps and no color. By default it
selects the `web` service.

To see the last 20 lines for `web`, run `./scripts/logs.sh --tail 20 web`.
For a recent incident, run `./scripts/logs.sh --since 15m --tail 20 web`.
The excerpt is limited to 20 lines per container from the last 15 minutes.
You can also pass an RFC 3339 timestamp such as `2026-12-08T09:30:00Z`.
Place both options before service names. `--tail` accepts 1 to 1000 lines.

The helper resolves its own checkout and reads logs once. Docker must already
be available. Review excerpts for sensitive information before attaching them
to bug reports.

## Validate Compose configuration

Run `./scripts/check-compose-helpers.sh` to check the arguments passed to
Compose by the config, status, and log helpers. It uses a Docker stub and runs
without Docker installed. CI runs it before the build steps.

Run `./scripts/check-compose.sh` to validate this checkout's Compose configuration
with all profiles enabled. It uses your local Compose settings, returns the
validation result and keeps the rendered configuration out of the terminal.
The check runs without starting containers. For runtime changes, also use the
applicable build or application checks above.

Run `./scripts/check-compose.sh --services` to list service names from all profiles.
Use those names to select output with `./scripts/logs.sh`.

## Container log rotation

Compose configures Docker to rotate each container's JSON logs at 10 MB per
file and keep up to three files. The settings apply when a container is created.
If you need logs from an existing container, save the relevant excerpts before
recreating it. Use the log helper above to inspect retained output.
[Docker JSON log settings](https://docs.docker.com/engine/logging/drivers/json-file/)
