# SealTrace — System Architecture

## 1. High-Level Architecture

SealTrace uses a **modular monolithic architecture** split into a clean monorepo. This keeps deployment simple, costs \$0 on free tiers, and stays easy for beginners to understand and maintain.

```mermaid
flowchart LR
    subgraph Client["Client Layer"]
        Web["React + TypeScript SPA<br/>(Desktop Dashboard)"]
        Mobile["Mobile Browser<br/>(Public QR Verification)"]
    end

    subgraph API["Backend Layer (FastAPI)"]
        Router["REST API Routers<br/>/api/v1/*"]
        Auth["Auth & RBAC<br/>JWT + Argon2"]
        Services["Domain Services<br/>Shipments · Transfers · Inspections"]
        Audit["Audit & Hash Engine<br/>SHA-256 Chain Verifier"]
        QR["QR Generator<br/>PNG / SVG / Token"]
    end

    subgraph Data["Data Layer"]
        PG["PostgreSQL<br/>(ACID Transactions &<br/>Row-Level Locking)"]
    end

    Web -->|HTTPS JSON + Bearer JWT| Router
    Mobile -->|HTTPS Public GET| Router
    Router --> Auth
    Router --> Services
    Services --> Audit
    Services --> QR
    Services --> PG
    Audit --> PG
```

---

## 2. Monorepo Structure

```text
SealTrace/
├── frontend/                     # React + TypeScript + Vite SPA
│   ├── src/
│   │   ├── components/
│   │   │   ├── ui/               # shadcn/ui reusable primitives
│   │   │   ├── layout/           # AppShell, Sidebar, Topbar, PublicHeader
│   │   │   ├── shipments/        # Timeline, StatusBadge, QRCard, HandoverModal
│   │   │   ├── audit/            # AuditTable, HashBadge, IntegrityBanner
│   │   │   └── charts/           # Recharts dashboard widgets
│   │   ├── pages/                # Route-level pages
│   │   │   ├── LandingPage.tsx
│   │   │   ├── LoginPage.tsx
│   │   │   ├── RegisterPage.tsx
│   │   │   ├── DashboardPage.tsx
│   │   │   ├── ShipmentsPage.tsx
│   │   │   ├── ShipmentDetailPage.tsx
│   │   │   ├── CreateShipmentPage.tsx
│   │   │   ├── OrganizationsPage.tsx
│   │   │   ├── AuditIntegrityPage.tsx
│   │   │   ├── ScanQRPage.tsx
│   │   │   └── PublicVerifyPage.tsx
│   │   ├── lib/
│   │   │   ├── api.ts            # Axios/Fetch wrapper with JWT handling
│   │   │   ├── auth.tsx          # AuthContext & role helpers
│   │   │   └── utils.ts          # cn(), date formatting, hash truncation
│   │   ├── types/                # Shared TypeScript API DTOs
│   │   ├── App.tsx               # React Router configuration
│   │   └── main.tsx              # QueryClientProvider + entry point
│   ├── index.html
│   ├── package.json
│   └── vite.config.ts
│
├── backend/                      # FastAPI + SQLAlchemy + Alembic
│   ├── alembic/                  # Database schema migrations
│   │   ├── versions/
│   │   └── env.py
│   ├── app/
│   │   ├── main.py               # FastAPI app factory, CORS, exception handlers
│   │   ├── core/
│   │   │   ├── config.py         # Pydantic BaseSettings (.env loader)
│   │   │   ├── database.py       # SQLAlchemy engine, SessionLocal, get_db
│   │   │   ├── security.py       # Argon2 hashing, JWT encode/decode
│   │   │   └── dependencies.py   # get_current_user, require_roles
│   │   ├── models/               # SQLAlchemy ORM models
│   │   │   ├── base.py
│   │   │   ├── organization.py
│   │   │   ├── user.py
│   │   │   ├── shipment.py
│   │   │   ├── custody_transfer.py
│   │   │   ├── inspection.py
│   │   │   └── audit_event.py
│   │   ├── schemas/              # Pydantic request/response DTOs
│   │   ├── services/             # Pure business logic & transaction boundaries
│   │   │   ├── auth_service.py
│   │   │   ├── shipment_service.py
│   │   │   ├── transfer_service.py
│   │   │   ├── inspection_service.py
│   │   │   ├── audit_service.py  # SHA-256 hash chaining & verification
│   │   │   ├── qr_service.py     # QR PNG/SVG generation
│   │   │   └── dashboard_service.py
│   │   ├── api/v1/               # FastAPI routers
│   │   │   ├── router.py
│   │   │   ├── auth.py
│   │   │   ├── organizations.py
│   │   │   ├── shipments.py
│   │   │   ├── transfers.py
│   │   │   ├── inspections.py
│   │   │   ├── audit.py
│   │   │   ├── dashboard.py
│   │   │   └── public.py
│   │   └── scripts/
│   │       └── seed.py           # Idempotent demo data generator
│   ├── tests/                    # Pytest unit & integration tests
│   ├── alembic.ini
│   └── requirements.txt
│
├── docs/
│   ├── PROJECT_PLAN.md
│   ├── ARCHITECTURE.md
│   ├── DATABASE_SCHEMA.md
│   └── API_SPECIFICATION.md
├── .env.example
├── .gitignore
└── README.md
```

---

## 3. Core Architectural Patterns

### 3.1 Clean Layered Separation (Backend)
- **Routers (`api/v1/`)**: Parse HTTP requests, enforce auth/RBAC dependencies, call services, return Pydantic responses. **No SQL queries inside routers.**
- **Services (`services/`)**: Enforce business rules, state-machine transitions, ownership checks, manage PostgreSQL transactions, and invoke `audit_service.append_event(...)`.
- **Models (`models/`)**: Define relational structure, constraints, indexes, and foreign keys.
- **Schemas (`schemas/`)**: Strictly validate inputs and shape outputs (never leak `password_hash` or internal secrets).

### 3.2 Two-Phase Custody Transfer State Machine
Custody **never** changes unilaterally. Every transfer follows a strict state machine:

```mermaid
stateDiagram-v2
    [*] --> CREATED: Manufacturer creates shipment
    CREATED --> PENDING_HANDOVER: Initiate transfer
    IN_CUSTODY --> PENDING_HANDOVER: Initiate transfer
    PENDING_HANDOVER --> IN_CUSTODY: Intended receiver ACCEPTS
    PENDING_HANDOVER --> IN_CUSTODY: Receiver REJECTS (sender keeps custody)
    PENDING_HANDOVER --> IN_CUSTODY: Sender CANCELS
    IN_CUSTODY --> FLAGGED: Inspection FAIL / FLAGGED
    PENDING_HANDOVER --> FLAGGED: Inspection FAIL / FLAGGED
    FLAGGED --> IN_CUSTODY: Authorized re-inspection PASS
    IN_CUSTODY --> DELIVERED: Distributor marks final delivery
```

### 3.3 Concurrency Protection on Handover Acceptance
To prevent race conditions (e.g., double-acceptance, simultaneous accept + cancel, or concurrent transfer initiation), `transfer_service` executes inside a single PostgreSQL transaction:

1. Lock the `shipments` row first using `SELECT ... FOR UPDATE`.
2. Lock the `custody_transfers` row using `SELECT ... FOR UPDATE`.
3. Verify:
   - `transfer.status == 'PENDING'`
   - `transfer.to_org_id == current_user.org_id`
   - `transfer.shipment_id == shipment.id`
   - `shipment.current_custodian_org_id == transfer.from_org_id`
   - Optional optimistic lock: `expected_version == shipment.version` (returns `409 Conflict` if stale).
4. Atomically update:
   - `transfer.status = 'ACCEPTED'`, `responded_by_user_id`, `responded_at`
   - `shipment.current_custodian_org_id = transfer.to_org_id`
   - `shipment.status = 'IN_CUSTODY'` (or `'DELIVERED'` if finalized later)
   - `shipment.version += 1`
5. Append the hash-linked `audit_event` within the **same transaction**.
6. `COMMIT`. If any step fails, PostgreSQL rolls back everything atomically.

Locking `shipments` before `custody_transfers` everywhere guarantees a consistent lock order and prevents deadlocks.

---

## 4. SHA-256 Hash-Linked Audit Engine

Every shipment maintains its own independent, monotonically increasing hash chain (`sequence_number`: `1, 2, 3, ...`).

### 4.1 Canonical Hash Formula
For each event on a shipment:

- If `sequence_number == 1`: `previous_hash = "0" * 64` (genesis sentinel).
- Otherwise: `previous_hash = last_event.event_hash` (locked via the parent `shipments` row `FOR UPDATE`).

Canonical JSON payload serialized with `json.dumps(data, sort_keys=True, separators=(",", ":"), ensure_ascii=True)`:

```json
{
  "shipment_id": "<uuid>",
  "sequence_number": 3,
  "event_type": "TRANSFER_ACCEPTED",
  "actor_user_id": "<uuid>",
  "actor_org_id": "<uuid>",
  "actor_role": "EXPORTER",
  "timestamp": "2027-01-01T14:20:00Z",
  "payload": {
    "transfer_id": "<uuid>",
    "from_org_id": "<uuid>",
    "to_org_id": "<uuid>",
    "seal_number": "SEAL-9921"
  },
  "previous_hash": "<64-char-hex>"
}
```

Then:
```text
event_hash = SHA256(canonical_json.encode("utf-8")).hexdigest()
```

### 4.2 Append-Only Guarantees
1. **API Layer:** Zero `PUT`, `PATCH`, or `DELETE` endpoints exist for `audit_events`.
2. **Service Layer:** Only `audit_service.append_event()` performs `INSERT`.
3. **Database Layer (Defense in Depth):** A PostgreSQL trigger raises an exception on any `UPDATE` or `DELETE` attempt against `audit_events` for the application role (documented in `DATABASE_SCHEMA.md`). Note: for the live hackathon tamper-detection demo, a DBA superuser can briefly disable the trigger or insert a synthetic test script to demonstrate detection.

### 4.3 Integrity Verification Algorithm
When `GET /api/v1/shipments/{id}/integrity` (or public verification) is called:
1. Fetch all `audit_events` for `shipment_id` ordered by `sequence_number ASC`.
2. Initialize `expected_prev_hash = "0" * 64` and `expected_seq = 1`.
3. For each event:
   - Check `event.sequence_number == expected_seq` (detects deleted/reordered events).
   - Check `event.previous_hash == expected_prev_hash` (detects broken chain links).
   - Recompute `computed_hash = sha256(canonicalize(event))`.
   - Check `computed_hash == event.event_hash` (detects mutated fields or payloads).
   - Set `expected_prev_hash = event.event_hash`, `expected_seq += 1`.
4. Return structured report: `is_valid`, `total_events`, `broken_at_sequence`, `reason`, `expected_hash`, `actual_hash`, `verified_at`.

---

## 5. QR Identity Architecture

- Each shipment gets an unguessable URL-safe `public_token` (`secrets.token_urlsafe(18)`, 24 characters, ~144 bits of entropy) stored uniquely in PostgreSQL.
- The QR encodes the frontend URL: `{PUBLIC_BASE_URL}/verify/{public_token}`.
- Why an opaque token instead of a sequential ID? Prevents enumeration attacks while keeping URLs short and easily scannable even on small shipping labels.
- QR images are generated on the fly server-side with Python's `qrcode` library (PNG/SVG) and returned with proper `Content-Type` and cache headers.
- Frontend `/scan` uses `html5-qrcode` for live camera scanning plus a manual tracking-code / token input fallback.

---

## 6. Frontend Architecture

- **State Management:**
  - **Server State:** TanStack Query (`useQuery`, `useMutation`) with automatic cache invalidation after shipment creation, transfer acceptance/rejection, and inspections.
  - **Auth State:** Lightweight React Context holding current user profile and access token metadata.
- **Routing:** React Router v6 with `<ProtectedRoute>` (requires auth) and optional `<RoleGuard>` wrappers.
- **Security Note:** Frontend never stores secrets, API keys, or DB credentials. Only `VITE_API_BASE_URL` and `VITE_PUBLIC_APP_URL` are exposed via Vite env vars.
- **Real Data Rule:** Every KPI card, chart series, timeline item, and table row comes directly from PostgreSQL through FastAPI.

---

## 7. Security Architecture: Risks & Mitigations

| # | Risk / Threat | Severity | Mitigation |
|---|---|---|---|
| 1 | **Broken Object-Level Authorization (BOLA / IDOR)** — User views/modifies another org's shipment | Critical | Every endpoint enforces org ownership/participation checks (`current_custodian_org_id`, `origin_org_id`, `from_org_id`, `to_org_id`, or `ADMIN`/`CUSTOMS_AUTHORITY` where permitted). |
| 2 | **Unauthorized Custody Hijack** — Sender forces custody onto receiver without consent | Critical | Custody field is never writable via `PATCH /shipments`. Only `POST /transfers/{id}/accept` by `to_org_id` mutates `current_custodian_org_id`. |
| 3 | **Race Condition / Double-Handover** — Two concurrent requests accept/cancel the same transfer | High | `SELECT ... FOR UPDATE` row-level locking (consistent lock order: shipment → transfer) + `version` optimistic check returning `409 Conflict`. |
| 4 | **Password Compromise** | Critical | `argon2-cffi` (Argon2id) password hashing with unique per-user salts; never logged or returned in API responses. |
| 5 | **Audit Log Tampering** | High | SHA-256 hash-chaining per shipment, append-only API (no update/delete routes), PostgreSQL immutability trigger, and on-demand integrity verification endpoint. |
| 6 | **JWT Theft / Replay / Forgery** | High | Short-lived access tokens (30–60 min), HS256 with strong 256-bit `JWT_SECRET_KEY` from env, token `type` claim check, explicit `401` on expiry/invalid signature. |
| 7 | **QR Enumeration / Scraping** | Medium | 144-bit random `public_token` instead of auto-increment integer IDs; public endpoint strips all PII (emails, internal user IDs, private notes). |
| 8 | **Physical QR Cloning** | Medium | Public page displays full custody chain, current location/holder, seal number, and inspection history so buyers/customs can spot inconsistent locations or duplicate claims. |
| 9 | **SQL Injection** | High | 100% SQLAlchemy ORM parameterized queries; zero raw string-interpolated SQL. |
| 10 | **XSS / Malicious Input** | Medium | React automatic HTML escaping + strict Pydantic input validation (lengths, enums, regexes) on backend. |
| 11 | **CORS / Clickjacking** | Medium | Explicit allowlist of frontend origins via `CORS_ORIGINS` env var; security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`). |
| 12 | **Secret Leakage in Repo / Frontend** | High | `.env` in `.gitignore`, `.env.example` with placeholders only, backend-only secrets never prefixed with `VITE_`. |
| 13 | **Brute-Force Login / Public Abuse** | Medium | Lightweight in-memory sliding-window rate limiter on `/auth/login`, `/auth/register`, and `/public/verify/*` (no Redis required). |

---

## 8. Deployment Architecture (Free-Tier Ready)

- **Frontend:** Vercel or Netlify (static build from `frontend/dist`, SPA rewrite rule to `index.html`).
- **Backend:** Render or Railway (FastAPI served by Uvicorn, runs `alembic upgrade head` on release).
- **Database:** Managed PostgreSQL (Neon, Supabase Postgres, or Render Postgres).
- **Environment Variables:** Configured directly in each hosting dashboard; zero secrets committed to Git.
