# Security review

Use fictional input only. Report problems privately to the maintainer with a minimal synthetic reproduction. Keep credentials and raw database files out of reports.

- Registration uses Node scrypt with a unique random user ID salt and a 128 MiB work setting. Sessions expire after 24 hours. HttpOnly SameSite Strict cookies are scoped to the loopback service. Recovery codes and incoming bearer keys are random and stored as hashes. Rotation invalidates the previous key.
- Parameterized SQL, ownership checks, a fixed table selection, origin checks and JSON-only writes constrain API access. The fixed-window counters allow 12 authentication attempts and 500 other requests per address per minute.
- The HTTP adapter uses fixed HTTPS URLs, rejects redirects, omits credentials, retries once, caps decoded response length and limits each attempt to eight seconds. Workflow data is never added to the outbound request. The provider can see the client's IP. Expressions do not run code.
- Inputs, node config, outputs and errors can contain sensitive data. They are retained in plain text. No general PII detection or log redaction is provided. Exercise care with exports and downloads. Demo storage is shared across tabs and users of one browser profile. Reset after use.
- SQLite access is application-scoped. No database RLS, email ownership check, distributed rate limiting or hardened public authentication is provided. Synchronous hashing can block the local process. Use one server process only. Session cookies for loopback HTTP lack Secure. Never expose this service to a public network.
- No general credential vault, OAuth integrations, payment or external email sender is present. The dependency audit is a point-in-time check. This review is not an independent penetration test.
