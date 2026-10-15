# Definition of done
A task is **done** only when: (1) real UI and server paths work; (2) persistent data and authorizations enforced; (3) models/migrations/schema updated; (4) input validation and actionable error states; (5) applicable fixtures+tests passing; (6) documentation and usage instructions current; (7) no fake numerical outputs or silent defaults; (8) assumptions/sources/units/currency visible; (9) no regression in prior vertical slices; (10) Codex reports precise tests run and any unverified behavior.

## Phase review questions
What user workflow now works? What was not implemented? Can a tester independently recompute each numeric output? Does the application reject unsupported operations? Did an IFC import use actual model records rather than screen mock data? Can another project access private artifacts? If LLM disabled, do costs and schedules still function? If any answer violates the PRD, phase not done.

## Independent repository checks

For this frontend checkout, run its local lint/typecheck/component checks, production build and relevant genuine browser/API integration. Keep all configuration, scripts, contracts, licences, fixtures and documentation clone-local. Backend schema/migration/native/security tests are reported separately from its independent repository when affected. Browser integration may require a running backend service but must not read sibling checkout files or secrets. Historical phase results do not prove the split passes fresh checks.
