# SealTrace — Security Review Report

> **Disclaimer:** SealTrace is a working hackathon/portfolio prototype. This document records an internal code review and testing pass — **it is not a production security certification or external penetration test.**

## 1. Security Controls Implemented

| Domain | Control |
|---|---|
| **Password Storage** | Argon2id hashing via `argon2-cffi` with unique per-user salts; `password_hash` is never returned in any Pydantic schema. |
| **Authentication** | Short-lived HS256 JWT access tokens (`ACCESS_TOKEN_EXPIRE_MINUTES=60`), explicit `type: "access"` claim check, `401` on invalid/expired tokens. |
| **Secret Management** | Environment variables loaded via Pydantic `BaseSettings`; production mode refuses default/weak `JWT_SECRET_KEY`. No secrets exposed in frontend `VITE_*` variables. |
| **RBAC & Object-Level Auth** | Role checks (e.g., only `MANUFACTURER` creates shipments, only `DISTRIBUTOR` marks delivered) and organization ownership checks on every shipment, transfer, inspection, and audit endpoint. |
| **Custody Transfer Safety** | Two-phase handover: `current_custodian_org_id` changes **only** when the intended receiving org accepts. Deadlock-free `SELECT ... FOR UPDATE` row locking (`shipments` → `custody_transfers`), partial unique index limiting max 1 `PENDING` transfer per shipment, and optional optimistic `version` check. |
| **SQL Injection** | 100% SQLAlchemy 2.0 ORM parameterized queries; zero string-interpolated SQL. |
| **CORS & Security Headers** | Origin allowlist via `CORS_ORIGINS` env var; `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`. |
| **Rate Limiting** | In-memory sliding-window rate limiter on `/api/v1/auth/login` and `/api/v1/verification/*`. |
| **Audit Trail Integrity** | Per-shipment SHA-256 hash chain over deterministic canonical JSON (`event_hash = SHA256(previous_hash + canonical_event_payload)`), append-only API (zero PUT/PATCH/DELETE routes), plus PostgreSQL `BEFORE UPDATE OR DELETE` immutability trigger. |
| **Public QR Privacy** | Opaque random `public_token` (`secrets.token_urlsafe(18)`). Public responses strip user emails, internal user IDs, credentials, and private notes. |

## 2. Issues Found & Fixed During Audit

| Severity | Finding | Remediation |
|---|---|---|
| **CRITICAL** | Self-registration (`POST /api/v1/auth/register`) allowed an anonymous caller to join any existing organization by supplying `organization_id` or an existing `organization_code`. | Blocked joining existing orgs via self-registration (`403` on `organization_id`, `409` on duplicate `organization_code`). New self-registered orgs default to `is_verified=False`. |
| **HIGH** | `Settings` permitted the default development `JWT_SECRET_KEY` when `ENVIRONMENT=production`. | Added a Pydantic `@model_validator` rejecting default or `<32`-char JWT secrets in production. |
| **HIGH** | State-machine gaps allowed initiating transfers on `DELIVERED` shipments and marking `FLAGGED`/`DELIVERED` shipments as `DELIVERED`. | Enforced `409 Conflict` guards in `custody_service.request_transfer` and `shipments.mark_shipment_delivered`. |
| **HIGH** | Rejecting a pending transfer could reset a `FLAGGED` shipment back to `IN_CUSTODY` even with an unresolved inspection mismatch. | Updated `reject_transfer` to inspect latest inspection result and preserve `FLAGGED` status when non-`PASS`. |
| **MEDIUM** | Organizations created via `POST /api/v1/organizations` defaulted to `is_verified=True`. | Changed default on API creation to `is_verified=False`. |

## 3. Business Logic Verification Checklist
- Unauthorized user cannot transfer custody (`403`).
- Sender cannot transfer to self (`400`) or accept their own transfer (`403`).
- Rejected transfer leaves custody with sender and preserves `FLAGGED` state if inspection failed.
- Duplicate transfer acceptance returns `409 Conflict`.
- Concurrent handovers are serialized via PostgreSQL `FOR UPDATE` locking + partial unique index.
- Inspection mismatch (`QUANTITY_MISMATCH`, `SEAL_MISMATCH`, `FAIL`) sets shipment to `FLAGGED` and public verification status to `WARNING`.
- Audit events cannot be modified/deleted through HTTP API (`405 Method Not Allowed`).
- QR code encodes only the public verification URL with an opaque token — no private data.
