# Poliglotta — Multi-Decade Continuity & Recovery Handbook

This handbook documents how to sustain, recover, and hand over **Poliglotta** (`poliglotta.org`) over decades without storing credentials, private keys, or personal email addresses in this public repository.

## 1. Continuity Principles & Licensing

Poliglotta is structured so the learning material and software can survive independently of any single maintainer, vendor, or cloud account:

- **Software & tooling (MIT):** Licensed under [`LICENSE`](../LICENSE). Any steward can fork, audit, build, and host the codebase.
- **Educational content & datasets (CC BY 4.0):** Licensed under [`docs/LICENSE-CONTENT.md`](LICENSE-CONTENT.md). Open snapshots (JSON, SQLite, manifest, schema guide) are exported to `dist/downloads/` by [`scripts/dev/export-datasets.mjs`](../scripts/dev/export-datasets.mjs) via `npm run export:datasets`.
- **Guest-first resilience:** Core study, Anki TSV export, local JSON progress backups, and open-dataset downloads require zero backend account or cloud database.
- **Attribution ledger:** All upstream licenses and link-only references are tracked in [`sources/common/ATTRIBUTIONS.md`](../sources/common/ATTRIBUTIONS.md) and each course's `sources/<iso>/SOURCES.md`.

## 2. Domain & DNS Renewal (`poliglotta.org`)

Keep registrar access separated from day-to-day code deployment:

- **Registrar custody:** Store registrar login, hardware security key/TOTP backup codes, and renewal billing contacts in an institutional password vault accessible to at least two trusted stewards.
- **Renewal policy:** Enable auto-renew, multi-year registration where available, and registrar transfer lock. Schedule an annual review 60 days before expiration.
- **Required DNS records:**
  - Apex (`poliglotta.org`) and `www`: point to the static Pages deployment serving `dist/` (or any static HTTPS mirror).
  - Staff/API subdomain (`staff.poliglotta.org`): routed to the Cloudflare Worker defined in `apps/admin/`.
  - Cloudflare Zero Trust Access application protecting elevated admin endpoints.
  - DNS hygiene: review CAA records, keep TLS strict (full/strict), and verify SPF/DMARC records even if no transactional email is sent.
- **No personal email hardcoding:** Use institutional role mailboxes or GitHub Security Advisories ([`SECURITY.md`](../SECURITY.md)) for public points of contact (example RFC 2606 format: `steward@example.org`).

## 3. Cloudflare, Admin Worker & Zero Trust Recovery

All production infrastructure can be re-provisioned from this repository into a fresh Cloudflare account:

1. **Authenticate locally (never commit `.env.cloudflare` or `.dev.vars`):**
   - Run `npm run cf:setup -- --dry-run` first to inspect planned changes via [`scripts/dev/setup-cloudflare.mjs`](../scripts/dev/setup-cloudflare.mjs).
   - Run `npm run cf:setup` to bootstrap Pages custom domains and Access configuration.
2. **Initialize or restore D1 schema:**
   - Apply [`apps/admin/schema.sql`](../apps/admin/schema.sql) to a fresh D1 database.
   - Alternatively, initialize an empty database from the complete ordered migration sequence. Use one bootstrap path. On an existing database, inspect the installed schema and apply only missing changes after a verified private backup. See [DATABASE](DATABASE.md).
3. **Deploy the Admin Worker:**
   - Use [`scripts/dev/deploy-admin-worker.mjs`](../scripts/dev/deploy-admin-worker.mjs) (`npm run cf:deploy-admin`) after configuring bindings and secrets in Cloudflare.
4. **Required Worker variables & secrets (names only — store values in Cloudflare / vault):**
   - `CF_ACCESS_TEAM_DOMAIN` — Cloudflare Zero Trust team domain for admin JWT validation.
   - `CF_ACCESS_AUD` — Access application audience tag.
   - `ADMIN_ACCESS_EMAIL` — authorized staff identity email validated at runtime.
   - `SITE_ORIGIN` — canonical public site origin (`https://poliglotta.org`).
   - `TOTP_ENCRYPTION_KEY` — optional (recommended for production) secret key used to encrypt `user_totp.secret` at rest with AES-256-GCM (`enc:v1:...`).
   - `D1_BACKUP_R2_BUCKET` — GitHub Actions secret or variable naming the private R2 bucket that archives daily and pre-migration verified D1 snapshots (see `.github/workflows/d1-backup.yml`).
   - `D1_BACKUP_R2_JURISDICTION` — optional GitHub Actions secret or variable specifying the R2 bucket jurisdiction (e.g. `eu` for EU-jurisdiction buckets), passed as `--jurisdiction` to Wrangler during uploads.
   - `BOOTSTRAP_ADMIN_PASSWORD` — optional one-time bootstrap secret (remove or rotate immediately after initial admin creation).
5. **Post-deploy smoke check:**
   - Verify `GET /api/health` returns `200 OK`.
   - Confirm public static routes (`/`, `/en/`, `/en/a1/`, `/downloads/`, `/governance/`) load without errors.

## 4. D1 Database Backups & Quarterly Restore Drill

Cloud D1 is the single dynamic datastore (accounts, progress snapshots, revisions, verdicts, reputation, and suggestions).

- **Export snapshot:** Run `node scripts/dev/d1-backup-verify.mjs --export` from the repository root. Check the reported table counts against expected activity and retain an encrypted copy outside the runner before relying on it. Release runner snapshots are temporary. The local simulation commands `db:export` and `db:import` cover only three editorial tables.
- **Offline encrypted storage:** Encrypt every backup archive with strong authenticated encryption (e.g., age or GPG) before storing it in off-site redundant storage and offline cold media. **Never commit database dumps or `.sqlite` user backups to Git.**
- **Retention:** Keep daily/weekly snapshots for 30 days, monthly snapshots for 12 months, and yearly archives according to privacy policy.
- **Quarterly restore drill:**
  1. Provision a temporary staging D1 database (never overwrite production during a drill).
  2. Decrypt the latest backup outside Git. Verify it with `node scripts/dev/d1-backup-verify.mjs --verify dump.sql`, then use Wrangler D1 execute with the isolated staging database name and the verified SQL file. Check the target before executing.
  3. Apply any newer migrations from `apps/admin/migrations/`.
  4. Verify table row counts (`utenti`, `user_profiles`, `user_progress`, `content_revisions`, `translation_drafts`).
  5. Test `/api/health`, a login check on a synthetic test account, and progress snapshot decompression.
  6. Record drill date, archive checksum, and findings in private steward notes, then destroy the temporary staging database.

## 5. GitHub Repository, Releases & Security Advisories

- **Admin redundancy:** Maintain at least two repository administrators with hardware 2FA enabled on `vesta-learning/poliglotta`.
- **Branch protection:** Protect `main` so direct pushes are blocked; changes flow through pull requests following [`CONTRIBUTING.md`](../CONTRIBUTING.md) and `.github/pull_request_template.md`.
- **Release & workflow files:**
  - Production deploys run from [`.github/workflows/release.yml`](../.github/workflows/release.yml) (`semantic-release` + Pages `dist/`).
  - Dev preview deploys run from [`.github/workflows/deploy-dev.yml`](../.github/workflows/deploy-dev.yml).
  - After any repository history rewrite or tag discrepancy, preview alignment safely with `npm run release:sync-tags -- --dry-run` ([`scripts/dev/sync-release-tags.mjs`](../scripts/dev/sync-release-tags.mjs)).
- **Security disclosures:** Triage private reports through GitHub Security Advisories as documented in [`SECURITY.md`](../SECURITY.md). Keep `/.well-known/security.txt` current in `scripts/studio/build.mjs`.

## 6. Secret & Credential Rotation Cadence

| Secret / Credential | Steward Role | Rotation Cadence | Rotation Procedure | Rollback / Notes |
|---|---|---|---|---|
| `CLOUDFLARE_API_TOKEN` | Infra admin | Every 90 days (or immediately on leak) | Mint least-privilege scoped token, update GitHub Actions secret, re-run deploy, revoke old token | Keep previous token revoked after verifying health check |
| `CLOUDFLARE_ACCOUNT_ID` | Infra admin | On account migration only | Update GitHub Actions secret and local `.env.cloudflare` | Non-secret identifier, still keep off public logs |
| Zero Trust Access policy / keys | Security admin | Quarterly policy review; rotate keys on compromise | Update Cloudflare Access application and `CF_ACCESS_AUD` if recreated | Ensure backup admin access path exists before tightening |
| Admin TOTP & recovery codes | Each staff admin | Annual audit + immediate rotation on device loss | Re-enroll TOTP via `/account/` security panel; regenerate recovery code | Recovery clears TOTP and forces fresh enrollment |
| `BOOTSTRAP_ADMIN_PASSWORD` | Infra admin | Delete immediately after bootstrap; single-use only | Unset Worker secret once initial admin account exists | Never reuse across environments |
| `TOTP_ENCRYPTION_KEY` | Security admin | Annual planned rotation or immediate on suspected leak | Re-encrypt `user_totp.secret` rows inside private maintenance window; keep previous key until migration completes | Missing/wrong key fails TOTP checks closed with HTTP `503` |
| `D1_BACKUP_R2_BUCKET` | Infra admin | Review retention & bucket policy quarterly | Verify daily run of `.github/workflows/d1-backup.yml` and pre-migration upload in `release.yml` (set `D1_BACKUP_R2_JURISDICTION=eu` for EU-jurisdiction buckets) | Runner-local snapshots without R2 bucket are ephemeral |
| Scoped agent tokens (`pg_agent_*`) | Editorial/infra admin | Every 90 days or per-agent task end | Mint/revoke via [`scripts/studio/agent-token.mjs`](../scripts/studio/agent-token.mjs) (`npm run admin:agent-token`) | Advisory-only scope; revoke immediately if exposed |

## 7. Planned Handover & Emergency Cold-Start Procedure

### Planned Institutional Handover (30 / 60 / 90 Days)

- **Day 0–30 (Access & Audit):** Add incoming stewards to the GitHub org, password vault, registrar read-only view, and Cloudflare account. Verify `npm run verify` and `npm run audit:public` pass locally.
- **Day 31–60 (Shadow Operations):** Incoming stewards execute one full staging D1 restore drill (verified D1 SQL export and isolated staging restore), one `dev` branch deploy, and one dataset export (`npm run export:datasets`).
- **Day 61–90 (Transfer & Rotation):** Transfer primary billing/registrar ownership, rotate all secrets in Section 6, remove departing access, and update internal contact records.

### Emergency Cold-Start Rebuild (Bus-Factor-Zero)

If all cloud accounts and primary maintainers become unavailable:

1. Mirror or clone the public Git repository (or obtain a verified offline release archive).
2. Install Node 24, Python 3.12, and dependencies with `npm ci`.
3. Rebuild and verify the entire public site and open datasets locally:
   ```bash
   npm run verify
   npm run export:datasets
   ```
4. Publish `dist/` to any static HTTPS host (zero backend required for guest study, Studio lessons, Anki TSV export, and `/downloads/`).
5. If account sync and editorial review are needed, provision a fresh D1 database from [`apps/admin/schema.sql`](../apps/admin/schema.sql) and `apps/admin/migrations/`, deploy `apps/admin/` per Section 3, and restore the latest encrypted backup if available.
6. Update DNS (Section 2) or announce the new mirror domain while preserving MIT / CC BY 4.0 attribution.
