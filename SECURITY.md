# FlowForge 0.4.0 security review

**29 December 2026 · Application code and local test environment**

The hosted edition is suitable for demonstrations with fictional data. Run the account edition on a trusted computer using loopback only. Do not expose it through a public tunnel or a shared network. This review covers the project code and its own test fixtures. It does not certify production readiness or represent an independent penetration test.

## Where data goes

| Feature | Storage and visibility | User control |
| --- | --- | --- |
| Saved demo | This browser profile retains drafts, versions and the last 12 runs in plain text. Other tabs and people using this profile can see them. | Export before resetting. An older tab checks for a changed workspace before saving. This check does not provide atomic multi-user editing. |
| Temporary demo | FlowForge keeps the workspace in memory. It does not write workflows or versions to browser storage. | Reload or close the tab. Downloads, clipboard contents and browser activity can remain. |
| Local accounts | SQLite stores definitions, input, logs, results and snapshots in plain text. The UI loads the latest 100 flows and runs. | Protect the files and backups. Settings can sign out other sessions, revoke trigger keys and clear completed runs across all pages. |
| Fixed HTTP actions | The browser or local server contacts one of three predefined services. The provider receives ordinary network metadata. | Use offline examples to avoid external requests. The app does not attach workflow data, cookies or a referrer to these GETs. |

**Keep credentials and personal data out of workflows.** Common credential property names, bearer-like values and private key markers are blocked, including in nested JSON samples. This cannot identify every sensitive string, every file format or data already stored by previous releases. Removing a workflow also removes its versions. Run snapshots survive until cleared. Clearing history also removes matching inbox items, records and webhook deduplication entries. A repeated webhook can then run again. Clearing is logical deletion and does not erase downloads, backups or database remnants.

## Shared examples and previews

The public template link uses a fixed template name and temporary mode. It does not serialize the current graph or its input. A visitor opens the catalog and explicitly creates the draft. The copy button writes the link to the system clipboard. The clipboard may be shared with other apps.

Boundary previews run in the browser and reject workflows containing HTTP or Delay nodes. They produce no saved jobs, records or notifications. Selecting a result edits the current sample, which follows normal draft saving rules. Pressing Run workflow performs a normal execution.

## Controls implemented

- **Identity** uses asynchronous scrypt with a unique random user ID as salt, a cost of 131072 and up to two concurrent password checks. Recovery codes, session IDs and inbound webhook keys come from 32 random bytes. Only their digests are stored. Reset replaces the recovery code and revokes previous sessions.
- **Sessions** last 24 hours. Cookies use HttpOnly, SameSite Strict and the /api path. Local HTTP cookies lack Secure. Cookies can be shared across ports on the same hostname. Use trusted software on the host. The account email is self-declared.
- **API access** uses owner checks and parameterized queries. The router checks exact operations before dispatch. The server binds to 127.0.0.1, limits Host values, checks browser origin and fetch metadata on writes and expects JSON. Responses disable caching, framing and content sniffing. The demo also carries a content security policy in its HTML.
- **Limits** include 12 authentication attempts and 500 other requests per address per minute, a 100,000-byte body limit with a 1,000,000-byte exception for batch imports, 30 queued or running jobs per owner and three concurrent workers. Counters are local to the process.
- **Workflow validation** checks node types, settings, edges, depth and size. Expressions resolve own-property paths without evaluating code. Each execution has a cooperative 20-second deadline. HTTP actions reject redirects and arbitrary targets, cap response text near 45,000 characters and use eight-second attempts with one retry.
- **Restore** validates a batch before writing, issues new IDs and creates inactive drafts without keys. Browser exports contain definitions including their samples. Review files before sharing. The account server uses a transaction for batch creation.

## What was verified

The Node suite includes synthetic cross-account checks, absent and revoked credentials, rotation, duplicate delivery, reset, malformed input, request size, cross-origin write rejection, session revocation, import rollback and history cleanup. A separate temporary SQLite fixture verifies that a broken schedule is paused while a valid one completes. Chromium tests cover persistence, blocked fields, recovery, temporary storage, comparison and backups. The release audit reported zero known npm vulnerabilities. A dependency audit is a point-in-time result.

Run npm ci, npm run lint, npm run build, npm test, npx playwright install chromium, npm run e2e and npm audit from the extracted project on Node 24. The optional node tests/live.ts command contacts the three fixed providers.

## Before using real business data

Use reviewed HTTPS hosting and secure cookies, verified identities, managed secrets, encrypted storage and protected backups. Define retention and deletion policies, add audit trails and distributed limits, review outbound network controls and test worker recovery under load. Obtain an independent review before offering multi-user hosting. The current edition has no tenant-level database policies, team permissions, general credential vault or email verification.

Report problems privately to the maintainer with a minimal fictional example. Do not attach raw databases, recovery codes or real execution history.
