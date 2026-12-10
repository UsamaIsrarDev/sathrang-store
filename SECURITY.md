# Security Policy

Sathrang Store handles customer accounts, addresses and payments. Security issues are taken seriously and fixed before features.

## Supported versions

The project is in development and has no stable release yet.

| Version | Supported |
| --- | --- |
| `main` branch | Yes |
| Any other branch or old commit | No |

Once releases are tagged (`v1.0.0` and later), this table will list the supported release lines.

## Reporting a vulnerability

**Do not open a public issue, pull request or discussion for a security problem.**

Report it privately through GitHub:

1. Open the repository's **Security** tab.
2. Choose **Report a vulnerability** (private vulnerability reporting).
3. Describe the problem using the template below.

Direct link: https://github.com/UsamaIsrarDev/sathrang-store/security/advisories/new

Please include:

- What the problem is and which part is affected (API endpoint, page, module)
- Steps to reproduce, with the smallest example that works
- The impact: what an attacker could read, change or do
- Your suggested fix, if you have one
- Whether you want to be credited

### What to expect

| Step | Target time |
| --- | --- |
| Acknowledgement of your report | within 3 working days |
| First assessment (valid or not, severity) | within 7 days |
| Fix for critical or high severity | as fast as possible, aiming at 14 days |
| Fix for medium or low severity | next planned release |
| Public disclosure | after the fix is released, agreed with the reporter |

Please give a reasonable time to fix the issue before sharing details publicly.

### Scope

In scope:

- The API (`sathrang-api`) and the web client (`sathrang-client`) in this repository
- Authentication, authorisation, payment handling, file upload, injection, data exposure

Out of scope:

- Denial-of-service by sheer volume, spam, social engineering
- Findings in third-party services (Stripe, PayPal, Cloudinary, hosting provider). Report those to the vendor
- Missing best-practice headers with no demonstrated impact
- Vulnerabilities in outdated browsers

### Safe harbour

Good-faith research that follows this policy is welcome. Do not access, change or delete other users' data, do not run tests against production payment systems, and stop once you have shown the issue.

---

## Security rules for contributors

These rules apply to every pull request.

### Secrets

- **Never commit secrets**: `.env` files, API keys, passwords, tokens, private keys, connection strings, webhook secrets. Only `.env.example` with fake or empty values is allowed.
- Secrets are stored outside the repository (password manager or private cloud storage) and in the hosting provider's environment settings.
- Each environment (local, staging, production) has its own secrets. Never reuse a secret from another project.
- **If a secret is committed by mistake, treat it as leaked.** Rotate it first, then clean the history. Deleting the file in a new commit is not enough.
- Generate secrets with at least 48 random bytes: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
- Never put secrets in documentation, issues, screenshots, logs or error messages.

### Authentication and sessions

- Passwords are hashed with a slow algorithm (argon2id preferred, bcrypt with cost 12 or higher as fallback). Plain or reversible storage is forbidden.
- Access tokens are short-lived (15 minutes). Refresh tokens are random, stored only as hashes in the database, rotated on every use, and sent in an `httpOnly`, `Secure`, `SameSite` cookie.
- Tokens are never kept in `localStorage` or `sessionStorage`.
- Login, registration and password reset are rate limited. Responses never reveal whether an email exists.
- Password reset tokens are single-use and expire in 1 hour.

### Authorisation

- Every endpoint is protected by default. Public endpoints are opted in explicitly.
- Roles (`CUSTOMER`, `MANAGER`, `ADMIN`) are checked on the **server**. Hiding a button or route in the client is not security.
- Customers can only read and change their own data (orders, addresses, wishlist, reviews). Check ownership on every query.

### Input and output

- All input is validated with DTOs (class-validator) and unknown fields are rejected (`whitelist`, `forbidNonWhitelisted`).
- Database access goes through Prisma. Raw SQL is avoided; if unavoidable it uses parameters only, never string concatenation.
- API responses use DTOs. Password hashes, refresh token hashes, internal ids and raw payment payloads are never returned.
- The client does not render untrusted HTML. If rich text is needed (blog), it is sanitised.

### Payments

- Card data never touches our servers. Stripe and PayPal hosted fields and checkout are used.
- Order and payment status change **only** from verified webhooks (Stripe signature, PayPal verification). The browser redirect is never trusted.
- Prices and totals are calculated on the server from the database, never taken from the client.
- Webhook handlers are idempotent: the same event delivered twice changes nothing the second time.

### Files and uploads

- Only allowed types (`jpg`, `jpeg`, `png`, `webp`) and a maximum size are accepted. The type is checked by content, not only by extension.
- Files are stored on the image provider, not on the API server's disk.
- Original file names are never used as storage paths.

### Transport and configuration

- HTTPS everywhere in production. HSTS enabled.
- CORS allows only the configured client origin, never `*`.
- Security headers via Helmet (API) and Next.js headers (client): `Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` or `frame-ancestors`.
- Rate limiting on all public endpoints, stricter on authentication and checkout.
- Environment variables are validated at startup; the app refuses to start without required secrets.
- Error responses do not include stack traces or internal messages in production.

### Dependencies

- Lock files are committed (`pnpm-lock.yaml`).
- Dependabot (or equivalent) is enabled for security updates. Update vulnerable packages promptly.
- Run `pnpm audit` before every release.
- Add only maintained, well-known packages. Remove unused ones.

### Logging and data protection

- Log events (login failures, role denials, webhook failures) with request id, but never log passwords, tokens, full card or payment data, or secrets.
- Collect only the personal data the shop needs. Provide a way to delete a customer's account and data.
- Database backups are encrypted and access is restricted.

---

## Repository settings checklist

Enable these in GitHub (Settings):

- [ ] Branch protection on `main`: pull request required, no force-push, no deletion
- [ ] Private vulnerability reporting
- [ ] Dependabot alerts and security updates
- [ ] Secret scanning and push protection
- [ ] Code scanning (CodeQL)
- [ ] Two-factor authentication on the owner account

## Pre-release checklist

- [ ] No secrets in code or git history
- [ ] Production secrets are new and unique
- [ ] `pnpm audit` has no high or critical findings
- [ ] Authorisation tests pass for every role
- [ ] Rate limits and security headers verified
- [ ] Stripe and PayPal webhooks verified with real signatures
- [ ] Backups tested by restoring them

## History note

The first attempt at this project (see [docs/OLD_PROJECT.md](docs/OLD_PROJECT.md)) committed real secrets in a README. This policy exists so that never happens again.