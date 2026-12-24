# Security Policy

## Reporting a vulnerability

Please report security issues through [GitHub Security Advisories](https://github.com/samaluk/flip-x/security/advisories/new) for this repository. Do not open public issues for exploitable vulnerabilities.

## Authentication model

flip-x does not use accounts or passwords. Players are identified by a browser session ID stored client-side in local storage. Anyone who knows a session ID can act as that player in a match. Treat this as appropriate for casual private lobbies, not for high-stakes or authenticated play.

## Deployment safety

- Tests start their own Workers with empty storage and never contact a deployed one.
- A deployed Worker must not have `ALLOW_STACKED_DECKS`. It lets any client choose the cards.
- The import endpoint only exists while the `IMPORT_TOKEN` secret is set. Delete the secret after use.
- Session IDs travel in request bodies and socket messages, never in URLs, so they stay out of logs.

## Supported versions

Security fixes are applied on the `master` branch and deployed from there.
