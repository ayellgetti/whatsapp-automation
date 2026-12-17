# Security checklist

- Replace demo `x-tenant-id` middleware with JWT authentication and verified TenantMember membership.
- Hash passwords with Argon2id or bcrypt and rotate refresh tokens.
- Encrypt Baileys credentials and Signal keys at rest with envelope encryption/KMS; restrict filesystem permissions.
- Never return QR codes, pairing codes, auth files or private keys to logs.
- Store OpenAI keys and JWT secrets in a secret manager, not source control.
- Validate and rate-limit every endpoint; apply CSRF protection if cookie-based auth is used.
- Use strict CORS, Helmet, TLS, database backups and audit logs.
- Apply tenant scoping to every query; test cross-tenant access explicitly.
- Keep human takeover and opt-out controls visible and immediate.
- Do not use AI output as authority for price, venue availability, payment or booking confirmation.
