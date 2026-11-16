## Change

<!-- Describe the concrete problem and resulting behavior. Include a before/after
example when it helps; link the relevant issue or feature document. -->

## Verification

<!-- Execute checks appropriate to the change, following CONTRIBUTING.md.
Replace this guidance with exact commands, results, failures/skips and checks
left unexecuted. Historical results do not establish a fresh pass. -->

For UI changes, record applicable `./scripts/check.sh` results and production
build results from `docker compose build web`. Browser/API checks use
`./scripts/check-integration.sh` with a relevant spec and an explicitly running
backend. State which browser workflows actually executed; attach screenshots
for visual changes when useful.

## Compatibility and follow-up

Describe API contract coordination, proxy/origin configuration and rebuild needs
when applicable. For agent changes, cover composer behavior, progress/error
states and human confirmation. Keep private provider/session settings server-side
and distinguish genuine provider results from scripted fixtures.
