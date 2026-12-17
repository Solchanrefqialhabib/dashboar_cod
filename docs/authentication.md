# Authentication foundation

The server authentication endpoints are:

- `POST /api/auth/login` validates an email/password pair and returns a short-lived TOTP challenge.
- `POST /api/auth/totp` verifies a six-digit TOTP or a one-time recovery code and creates a database-backed session.
- `POST /api/auth/enroll/start` validates an initial-admin enrollment link and returns its locally generated TOTP QR.
- `POST /api/auth/enroll/confirm` verifies enrollment, activates TOTP, issues recovery codes, and creates a session.
- `GET /api/auth/session` returns the current authenticated user, if any.
- `POST /api/auth/logout` revokes the server-side session and clears the cookie.

All POST handlers require JSON and a same-origin `Origin` header. Request bodies are capped at 8 KiB. Login and OTP failures share a durable 15-minute lockout keyed by normalized email; the durable throttle entry expires after 24 hours. A successful full login clears the entry.

Session cookies contain random 256-bit opaque tokens. PostgreSQL stores only SHA-256 hashes. Sessions have a six-hour absolute lifetime and a 30-minute idle timeout. Cookies are `HttpOnly`, `SameSite=Lax`, `Secure` in production, and use the `__Host-` prefix in production.

Passwords are hashed with Argon2id (19 MiB memory, two iterations, one lane). Imported Apps Script password hashes use the old HMAC-SHA-256 scheme with 1,200 rounds; mark those users with `passwordHashVersion: 0` and populate `legacyPasswordSalt`. The server needs `LEGACY_PASSWORD_PEPPER`, securely copied from the old Apps Script secret properties, to verify them. A successful password verification upgrades the stored hash to Argon2id and clears the legacy salt. Passwords, OTP values, TOTP secrets, and email addresses are excluded from auth audit events.

`TOTP_ENCRYPTION_KEY` must be exactly 32 random bytes encoded as 64 hexadecimal characters. Generate a value locally:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Store it only in the server environment or deployment secret manager. It is used for AES-256-GCM TOTP secret encryption and keyed login-throttle identifiers. Coordinate key rotation with operators; changing it changes throttle identifiers and requires re-encryption of stored TOTP secrets.

The auth migrations are present in `prisma/migrations` but are not applied automatically. Verify `DATABASE_URL`, take a backup, and apply them deliberately before provisioning an account. Existing legacy TOTP secrets and recovery codes are not read by login. After the schema migrations, `npm run migrate:legacy-auth` encrypts old TOTP values, Argon2id-hashes supported legacy recovery codes, and clears their legacy columns. This command changes database data; review the target and backup first. It is not run automatically.

The project uses Prisma 7 with the PostgreSQL driver adapter. `prisma.config.ts` supplies `DATABASE_URL`, and `lib/prisma.ts` configures the runtime client with `@prisma/adapter-pg`. Validating the schema or generating the client does not apply migrations.

## Provision the initial administrator

After applying the reviewed Prisma migrations to the intended database, run `npm run provision:admin` from a trusted interactive terminal. The command refuses non-interactive use, prompts for the initial administrator's name, email, and password (the password is not echoed), and only creates an administrator if none exists. A PostgreSQL advisory lock prevents concurrent bootstrap runs from creating multiple initial administrators.

The command prints a one-time enrollment link valid for 24 hours. Deliver it directly to the administrator over a trusted channel; do not put it in tickets, chat, or logs. The enrollment token is held in the URL fragment, removed from browser history before the browser sends it to the server, and only its SHA-256 hash is stored in PostgreSQL. The enrollment endpoint returns the TOTP secret and a locally generated QR with no-store cache headers. Confirming a valid TOTP enables MFA and, in the same database transaction, consumes the enrollment token, stores ten Argon2id-hashed recovery codes, and creates the initial session.

If the initial link is lost or disclosed before enrollment, run `npm run rotate:admin-enrollment` from a trusted interactive terminal. Confirm the admin email and application origin, then type `ROTATE`; all outstanding enrollment tokens are revoked before a new single-use link is created. The script checks the local app endpoint, prints the link in the terminal, and copies it to the Windows clipboard. Treat the link as a secret: do not paste it into chat, commit it, or share terminal screenshots.

To troubleshoot an enrollment URL without exposing the token, run `npm run check:admin-enrollment`. It reads the token without echoing it, compares only its hash with the configured database, and tests the app endpoint. No token, TOTP secret, QR, or recovery code is printed.

Recovery codes are shown once after enrollment. Each code is one-time use and stored only as an Argon2id hash. Save the codes securely before leaving the enrollment page. The initial bootstrap command is deliberately one-time and does not create a public self-signup or general user-provisioning flow.

The session API is a convenience endpoint, not an authorization boundary for future data routes. Each protected server handler must validate the session and role itself.

Run the focused authentication tests with `npm test`.
