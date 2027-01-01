# SealTrace – Secure Multi-Level Custody and Authentication Network for Supply Chain

> **Verifiable custody handovers, QR-based public verification, and SHA-256 hash-linked audit trails — built with React, FastAPI, and PostgreSQL.**

- **Live Demo:** `<LIVE_DEMO_URL>` *(placeholder)*
- **Repository:** `<REPOSITORY_URL>` *(placeholder)*
- **API Docs (local):** `http://localhost:8000/docs`

---

## 1. Project Overview

**SealTrace** is a full-stack supply-chain custody tracking and product authentication prototype designed for hackathon demonstrations, engineering portfolios, and public deployment.

It models a six-stage international supply chain — **Manufacturer → Exporter → Logistics Partner → Customs Authority → Importer → Distributor** — and ensures every custody handover is explicitly accepted by the intended receiver and recorded in an append-only, SHA-256 hash-linked audit ledger.

No blockchain, microservices, Kafka, Redis, or paid external services are required.

---

## 2. Problem Statement

Global supply chains commonly suffer from:
- **Blind handovers:** Senders mark shipments transferred without cryptographic or workflow proof that the intended receiver accepted them.
- **Disputed liability:** Quantity shortages or broken tamper-evident seals are discovered downstream with no clear record of who held custody when the issue occurred.
- **Silent record tampering:** Traditional mutable database rows can be altered after the fact without leaving detectable evidence.
- **Opaque provenance:** Buyers, inspectors, and end customers have no simple way to verify a shipment's recorded custody history without logging into internal portals.

---

## 3. Proposed Solution

SealTrace solves these problems using standard relational database guarantees and lightweight cryptography:
1. **Two-Phase Custody Transfers:** Custody changes **only** when the intended receiving organization explicitly accepts the handover inside a locked PostgreSQL transaction.
2. **Automated Inspection Discrepancies:** Recording an observed quantity or seal ID that differs from the manifest automatically flags the shipment.
3. **SHA-256 Hash-Linked Audit Ledger:** Every shipment maintains an independent, ordered sequence of canonical JSON events linked to the preceding event's hash. Any post-hoc modification breaks verification and pinpoints the exact event.
4. **Public QR Verification:** Every shipment receives an opaque random verification URL encoded as a downloadable PNG QR card, exposing sanitized provenance without revealing internal emails or credentials.

---

## 4. Key Features

- **Role-Based Access Control (RBAC)** across 6 supply-chain roles with strict organization ownership checks.
- **Shipment Registration & Tracking** with unique `ST-YYYY-XXXX` codes, route details, weight, quantity, and seal IDs.
- **Downloadable QR Identity Cards** encoding opaque public tokens (`secrets.token_urlsafe(18)`).
- **In-Browser QR Camera Scanner** (`html5-qrcode`) with manual shipment code fallback and invalid-QR handling.
- **Public Verification Statuses:** `VERIFIED`, `WARNING`, or `INVALID` with an explicit physical-authenticity disclaimer.
- **Live Dashboard Analytics** powered by PostgreSQL aggregates and Recharts.
- **On-Demand Hash-Chain Verification** detecting sequence gaps, broken links, or altered event payloads.
- **Idempotent Demo Environment** with 6 organizations, 6 role accounts, and 4 realistic shipments.

---

## 5. Architecture

```mermaid
flowchart LR
    subgraph Client["Client Layer"]
        Web["React + TypeScript SPA<br/>(Dashboard & Custody Console)"]
        Mobile["Mobile / Desktop Browser<br/>(Public QR Verification)"]
    end

    subgraph Backend["FastAPI Backend (/api/v1)"]
        Auth["Auth & RBAC<br/>Argon2id + JWT"]
        API["REST Routers<br/>Shipments · Custody · Inspections"]
        Audit["Audit Engine<br/>SHA-256 Hash Chain"]
        QR["QR Generator<br/>PNG Output"]
    end

    subgraph DB["Data Layer"]
        PG["PostgreSQL<br/>(ACID Transactions · FOR UPDATE ·<br/>Append-Only Audit Trigger)"]
    end

    Web -->|HTTPS JSON + Bearer JWT| API
    Mobile -->|HTTPS Public GET| API
    API --> Auth
    API --> Audit
    API --> QR
    API --> PG
    Audit --> PG
```

---

## 6. Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Radix UI (shadcn/ui primitives), React Router v6, TanStack Query, Recharts, Lucide React, `qrcode.react`, `html5-qrcode`, Sonner |
| **Backend** | Python 3.10+, FastAPI, SQLAlchemy 2.0, Alembic, Pydantic v2, PyJWT, Argon2 (`argon2-cffi`), `qrcode` (Pillow), `psycopg2-binary` |
| **Database** | PostgreSQL 14+ (UUID PKs, foreign keys, check constraints, partial unique index, immutability trigger) |
| **Testing** | Pytest, HTTPX (`TestClient`), TypeScript (`tsc --noEmit`) |

---

## 7. System Workflow

```mermaid
flowchart LR
    M["1. Manufacturer<br/>Creates Shipment & QR"] --> E["2. Exporter<br/>Accepts Handover"]
    E --> L["3. Logistics Partner<br/>Transports Cargo"]
    L --> C["4. Customs Authority<br/>Inspects Seal & Qty"]
    C --> I["5. Importer<br/>Accepts Cleared Cargo"]
    I --> D["6. Distributor<br/>Accepts & Marks Delivered"]
```

---

## 8. Multi-Level Custody Explanation

- Every shipment stores `origin_org_id` (immutable) and `current_custodian_org_id` (mutable only via transfer acceptance).
- **Initiating** a transfer creates a `PENDING` row in `custody_transfers` and moves shipment status to `PENDING_HANDOVER`, while **keeping custody with the sender**.
- A **partial unique index** ensures at most one `PENDING` transfer exists per shipment at any time.
- **Accepting** executes inside a transaction that locks `shipments` then `custody_transfers` using `SELECT ... FOR UPDATE` (consistent lock order prevents deadlocks), verifies the caller belongs to `to_org_id`, flips custody atomically, and appends `TRANSFER_ACCEPTED`.
- **Rejecting** records `REJECTED` with notes, leaves custody with the sender, and preserves `FLAGGED` status if an inspection discrepancy is unresolved.

---

## 9. QR Authentication Explanation

- Each shipment receives a unique, unguessable `public_token` (`secrets.token_urlsafe(18)`).
- The generated QR code encodes `{PUBLIC_APP_URL}/verify/{public_token}` — **no passwords, JWTs, or private data are embedded**.
- Scanning the QR (or entering `ST-2027-0001` manually at `/verify`) calls `/api/v1/verification/*` with no login required and returns:
  - **`VERIFIED`:** Identity and recorded SHA-256 audit chain pass with no inspection discrepancies.
  - **`WARNING`:** Flagged status, inspection mismatch (`QUANTITY_MISMATCH`, `SEAL_MISMATCH`, `FAIL`), or empty audit history.
  - **`INVALID`:** Unknown/expired identifier or failed audit-chain integrity check.
- **Important:** A QR code and valid digital audit chain confirm recorded digital history only — they do not alone prove physical authenticity or prevent label cloning. Always verify the physical seal, quantity, and packaging.

---

## 10. SHA-256 Hash-Chain Explanation

Every shipment has its own ordered sequence of `audit_events` (`sequence_number = 1, 2, 3, ...`):

1. Event `#1` (genesis) uses `previous_hash = "0" * 64`.
2. Each subsequent event uses the preceding event's `event_hash` as its `previous_hash`.
3. Event metadata and payload are serialized with deterministic canonical JSON (`sort_keys=True, separators=(",", ":"), ensure_ascii=True`).
4. Hash formula:
   ```text
   event_hash = SHA256(previous_hash + canonical_event_payload)
   ```
5. No `PUT`, `PATCH`, or `DELETE` endpoints exist for audit events, and PostgreSQL applies a `BEFORE UPDATE OR DELETE` trigger blocking mutations directly in the table.
6. The verification service (`GET /api/v1/audit/shipments/{id}/verify`) recomputes the chain chronologically and reports `is_valid`, `total_events_checked`, `first_invalid_sequence`, `expected_hash`, and `stored_hash`.

---

## 11. Database Schema Overview

| Table | Purpose |
|---|---|
| `organizations` | Supply-chain entities (name, unique code, role type, country, city, verification flag). |
| `users` | Authenticated accounts belonging to one organization (`email`, Argon2id `password_hash`, `role`). |
| `shipments` | Tracked cargo with unique `shipment_code`, opaque `public_token`, `seal_id`, `quantity`, `weight_kg`, `origin_org_id`, `current_custodian_org_id`, `version`, and `status`. |
| `custody_transfers` | Two-phase handover proposals (`from_org_id`, `to_org_id`, `status`, notes, timestamps; partial unique index on `PENDING`). |
| `inspections` | Quantity and seal checks (`expected_quantity`, `observed_quantity`, `expected_seal`, `observed_seal`, `result`). |
| `audit_events` | Append-only SHA-256 hash-linked event log (`sequence_number`, `event_type`, `actor_*`, `payload`, `previous_hash`, `event_hash`). |

All core tables use UUID primary keys, UTC timestamps, indexes, and `ON DELETE RESTRICT` foreign keys. See [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) for the ER diagram and column details.

---

## 12. Project Directory Structure

```text
SealTrace/
├── backend/
│   ├── alembic/                  # Database migrations & immutability trigger
│   ├── app/
│   │   ├── api/                  # FastAPI routers (/api/v1/*)
│   │   ├── core/                 # Settings & environment validation
│   │   ├── database/             # SQLAlchemy 2.0 engine & session
│   │   ├── models/               # ORM models & enums
│   │   ├── repositories/         # Locked query helpers
│   │   ├── schemas/              # Pydantic v2 request/response schemas
│   │   ├── scripts/              # Idempotent demo seeder (seed_demo.py)
│   │   ├── security/             # Argon2id, JWT, RBAC dependencies, rate limiter
│   │   ├── services/             # Business logic & SHA-256 audit engine
│   │   └── main.py               # FastAPI app entrypoint & /health
│   ├── tests/                    # 21 pytest tests
│   ├── .env.example
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/           # UI primitives, layout shell, QR card/scanner
│   │   ├── context/              # AuthContext (JWT sessionStorage lifecycle)
│   │   ├── lib/                  # Helpers & formatting utilities
│   │   ├── pages/                # 9 routes (Landing, Login, Dashboard, etc.)
│   │   ├── services/             # Centralized typed API client
│   │   ├── types/                # Shared TypeScript DTOs
│   │   └── App.tsx               # React Router + TanStack Query setup
│   ├── .env.example
│   └── package.json
├── docs/
│   ├── PROJECT_PLAN.md
│   ├── ARCHITECTURE.md
│   ├── DATABASE_SCHEMA.md
│   ├── API_SPECIFICATION.md
│   ├── SECURITY.md
│   ├── TESTING.md
│   └── KNOWN_LIMITATIONS.md
├── .gitignore
└── README.md
```

---

## 13. Prerequisites

- **Python** 3.10 or newer
- **Node.js** 18+ (tested on v24.3.0) and **npm**
- **PostgreSQL** 14+ installed and running locally
- **Git**

---

## 14. Local Installation Instructions (Windows PowerShell)

Clone the repository:
```powershell
git clone <REPOSITORY_URL>
cd SealTrace
```

### PostgreSQL Database Setup
Open **SQL Shell (psql)** or **pgAdmin** and create the database:
```sql
CREATE DATABASE sealtrace;
```

### Backend Setup & Environment Configuration
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```
Edit `backend\.env` and set your local values (never commit `.env`):
```env
ENVIRONMENT=development
DATABASE_URL=postgresql+psycopg2://postgres:<YOUR_PASSWORD>@localhost:5432/sealtrace
JWT_SECRET_KEY=<GENERATE_A_RANDOM_32_PLUS_CHAR_SECRET>
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
PUBLIC_APP_URL=http://localhost:5173
```

### Run Database Migrations
```powershell
.\.venv\Scripts\python.exe -m alembic upgrade head
```

### Seed Demo Data (Idempotent)
Safe to run repeatedly — skips existing organizations, users, and shipments:
```powershell
.\.venv\Scripts\python.exe -m app.scripts.seed_demo
```

### Start Backend Server
```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

### Frontend Setup & Environment Configuration
Open a **second** PowerShell terminal:
```powershell
cd SealTrace\frontend
npm install
Copy-Item .env.example .env.local
```
Verify `frontend\.env.local`:
```env
VITE_API_BASE_URL=http://localhost:8000/api/v1
VITE_PUBLIC_APP_URL=http://localhost:5173
VITE_DEMO_MODE=true
```
Start the frontend dev server:
```powershell
npm run dev
```
Open `http://localhost:5173`.

---

## 15. Demo Login Accounts

> **Security Warning:** Demo accounts are strictly for local/hackathon demonstration. Do **not** use default demo passwords in production. The seed script refuses to run when `ENVIRONMENT=production` unless overridden, and setting `VITE_DEMO_MODE=false` hides one-click demo buttons on the login page.

Default demo password: **`SealTraceDemo!2027`** *(configurable via `DEMO_USER_PASSWORD` in `.env`)*

| Role | Organization | Email |
|---|---|---|
| Manufacturer | Shenzhen Manufacturing Ltd | `manufacturer@sealtrace.demo` |
| Exporter | China Export Solutions | `exporter@sealtrace.demo` |
| Logistics Partner | Global Transit Logistics | `logistics@sealtrace.demo` |
| Customs Authority | Port Inspection Authority | `customs@sealtrace.demo` |
| Importer | Chennai Import Technologies | `importer@sealtrace.demo` |
| Distributor | South India Distribution | `distributor@sealtrace.demo` |

### Seeded Demo Shipments
| Code | Status | Details |
|---|---|---|
| `ST-2027-0001` | `IN_CUSTODY` | Industrial Electronic Components · 100 units · 250 kg · Seal `ST-SEAL-90821` · Shenzhen → Chennai |
| `ST-2027-0002` | `PENDING_HANDOVER` | Precision PCB Assemblies · awaiting Global Transit Logistics acceptance |
| `ST-2027-0003` | `DELIVERED` | Medical Sensor Modules · full 6-stage custody chain |
| `ST-2027-0004` | `FLAGGED` | Industrial Power Controllers · Customs `SEAL_MISMATCH` (`ST-SEAL-TAMPERED`) |

---

## 16. Screenshots

> *Placeholders — add captured images under `docs/screenshots/` before publishing.*

| View | Screenshot |
|---|---|
| Landing Page | `![Landing Page](docs/screenshots/landing.png)` |
| Role-Based Dashboard | `![Dashboard](docs/screenshots/dashboard.png)` |
| Shipment Detail & QR Card | `![Shipment Detail](docs/screenshots/shipment-detail.png)` |
| Public QR Verification | `![Public Verification](docs/screenshots/verification.png)` |
| Security Audit & Hash Chain | `![Security Audit](docs/screenshots/audit.png)` |

---

## 17. API Documentation

When the backend is running locally:
- **Interactive Swagger UI:** `http://localhost:8000/docs`
- **ReDoc:** `http://localhost:8000/redoc`
- **Health Check:** `http://localhost:8000/health`
- **Written Specification:** [docs/API_SPECIFICATION.md](docs/API_SPECIFICATION.md)

---

## 18. Testing Instructions

```powershell
# Backend automated tests (21 tests)
cd backend
.\.venv\Scripts\python.exe -m pytest -v

# Optional: run pytest against PostgreSQL instead of in-memory SQLite
$env:TEST_DATABASE_URL="postgresql+psycopg2://postgres:<YOUR_PASSWORD>@localhost:5432/sealtrace_test"
.\.venv\Scripts\python.exe -m pytest -v

# Frontend typecheck & production build
cd ..\frontend
npm run typecheck
npm run build
```

See [docs/TESTING.md](docs/TESTING.md) for full test coverage details.

---

## 19. Deployment Architecture

Recommended free-tier friendly deployment topology:
- **Frontend:** Static build (`frontend/dist`) hosted on Vercel or Netlify with SPA fallback routing to `index.html`. Set `VITE_API_BASE_URL`, `VITE_PUBLIC_APP_URL`, and `VITE_DEMO_MODE=false` (for non-demo deployments).
- **Backend:** FastAPI served via Uvicorn on Render or Railway. Run `alembic upgrade head` on release. Set `ENVIRONMENT=production`, a strong `JWT_SECRET_KEY`, `DATABASE_URL`, and `CORS_ORIGINS`.
- **Database:** Managed PostgreSQL (Neon, Supabase Postgres, or Render Postgres).

---

## 20. Security Considerations

See [docs/SECURITY.md](docs/SECURITY.md) for the complete review summary. Highlights:
- Argon2id password hashing; `password_hash` is never returned by any endpoint.
- Production startup rejects default or `<32`-character `JWT_SECRET_KEY`.
- Self-registration cannot join existing organizations (prevents unauthorized org takeover).
- Strict role/ownership checks, `SELECT ... FOR UPDATE` row locking, and `409 Conflict` guards on duplicate acceptance and invalid state transitions.
- **Not certified for production compliance:** This is a prototype reviewed internally, not an externally audited enterprise platform.

---

## 21. Known Limitations

See [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md). Key items:
- Rate limiter is in-memory per process (not distributed across workers).
- Frontend stores short-lived JWTs in `sessionStorage` instead of `HttpOnly` refresh cookies.
- No admin UI/invite-token workflow yet for adding users to an existing organization.
- Physical QR label cloning cannot be prevented by software verification alone.
- Default `pytest` runs on in-memory SQLite unless `TEST_DATABASE_URL` is configured for PostgreSQL.
- Frontend JS bundle is ~1.2 MB minified and would benefit from route-based code splitting.

---

## 22. Future Improvements

- HttpOnly cookie refresh-token flow with CSRF protection and token revocation.
- Admin dashboard and invite-token onboarding for existing organizations.
- Route-based `React.lazy()` code splitting to reduce initial mobile bundle size.
- Shared rate limiting (e.g., reverse-proxy or database-backed) for multi-worker deployments.
- Exportable PDF/CSV compliance reports for shipments and inspections.
- CI pipeline (GitHub Actions) running `pytest`, `typecheck`, and `vite build` on every pull request.

---

## 23. Contributing

1. Fork the repository and create a feature branch (`git checkout -b feature/your-change`).
2. Keep changes focused and modular.
3. Run all checks before opening a pull request:
   - `pytest -v` in `backend/`
   - `npm run typecheck` and `npm run build` in `frontend/`
4. Never commit `.env` files, passwords, or secret keys.
5. Open a pull request describing your change and how you tested it.

---

## 24. License

This project is licensed under the **MIT License**. Add a `LICENSE` file if distributing publicly.
