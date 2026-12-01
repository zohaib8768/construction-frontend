---
name: "Bug report"
about: "Report a reproducible Construction AI frontend problem"
title: "bug: "
---

## Problem

<!-- Briefly describe the task you were trying to complete and what went wrong. -->

## Reproduction

1. Start from this page, API call or saved synthetic state:
2. Perform these actions with the smallest reproducible input:
3. Observe the issue:

## Expected and actual behavior

- Expected:
- Actual:
- Does it happen consistently, intermittently or only on a first attempt?

## Environment

- Frontend commit, and backend commit if known:
- Browser/version, OS and viewport size:
- Page path and affected control, viewer or agent panel:
- For agent issues: whether Enter cleared the composer, whether progress appeared,
  and the final ready/error state; identify scripted versus genuine model evidence:

## Diagnostics and checks already tried

Include a redacted screenshot or concise browser console/network error, with the
request path and HTTP status. State whether the page and backend were reachable.
Keep private chat text, photos, cookies, tokens and `.env` contents out of the
report. Read `docs/13_LOCAL_DOCKER_DEPLOYMENT.md` for proxy/network diagnostics;
backend services are managed from their own repository.

### Local Compose diagnostics

For a Compose issue, run these from the affected checkout and report the
validation result and any relevant, redacted log lines.

```sh
./scripts/check-compose.sh
./scripts/logs.sh --tail 20 web
```

Use `./scripts/check-compose.sh --services` to find a different service name.
The config check also works with the Docker daemon stopped. Log capture needs
Docker and an existing container for the selected service.

<!-- List the checks actually performed and their results. Mark anything not
checked explicitly; reporting a bug does not require running the full suite. -->
