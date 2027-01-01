# SealTrace — Project Plan

**Secure Multi-Level Custody and Authentication Network for Supply Chain**

## 1. Vision & Objective

SealTrace is a working, hackathon-ready supply-chain custody tracking and product authentication prototype designed for live demonstrations, GitHub portfolios, and public cloud deployment.

Supply chains frequently suffer from **blind handovers**, **counterfeit infiltration**, **disputed liability**, and **silent record tampering**. SealTrace solves this without the complexity or cost of blockchain by combining:

- **Two-phase custody handovers** (the intended receiver must explicitly accept before custody changes)
- **QR-based product/shipment identity** (publicly verifiable on any mobile device)
- **SHA-256 hash-linked, append-only audit trails** (every event mathematically links to the previous event, making post-hoc tampering immediately detectable)
- **Strict Role-Based Access Control (RBAC)** and **PostgreSQL transactional concurrency protection**

> **Constraint Alignment:** Monolithic modular architecture (React SPA + FastAPI REST API + PostgreSQL). No blockchain, microservices, Kafka, Redis, or paid external services.

---

## 2. Design Identity

| Attribute | Direction |
|---|---|
| **Brand Tone** | Modern enterprise logistics & trust platform |
| **Color Palette** | Navy (`#0F172A` / `#1E293B`), Crisp White (`#FFFFFF` / `#F8FAFC`), Teal accent (`#0D9488` / `#14B8A6`) |
| **Typography** | Inter (UI), JetBrains Mono (IDs, tracking codes, SHA-256 hashes) |
| **Status Semantics** | Emerald (Verified/Accepted), Amber (Pending/In-Transit), Rose (Rejected/Flagged/Tampered), Slate (Draft/Archived) |
| **Layout** | Desktop-first operational dashboard with collapsible sidebar; mobile-first public QR verification page |
| **Visual Restraint** | Minimal gradients, subtle 1px borders, crisp cards, purposeful micro-transitions only |

---

## 3. Scope & Project Modules

1. **Landing Page** — Product value proposition, how hash-linked custody works, live public verification entry point, sign-in CTA.
2. **Authentication** — Email/password login, self-registration (with org selection or creation), JWT access/refresh handling, Argon2 password hashing, protected routes.
3. **Role-Based Dashboards** — Live PostgreSQL-backed KPIs, Recharts analytics (shipments by status, custody transfers over time, inspection outcomes), pending handover queue, recent audit events.
4. **Organization Management** — View/manage supply chain organizations, member directory, role assignment (admin-scoped), verification status.
5. **Shipment Creation** — Create shipments with SKU, batch/lot number, quantity, origin/destination, product metadata, and initial `CREATED` audit event.
6. **QR Identity Generation** — Cryptographically random `public_token` + printable/downloadable QR code card linking directly to `/verify/{public_token}`.
7. **Multi-Level Custody Transfers** — Initiate transfer to a specific receiving organization; receiver accepts or rejects; optional transfer notes and seal numbers. Custody only changes on receiver acceptance.
8. **Shipment Tracking** — Searchable, filterable shipments list and detailed view with visual custody timeline, current holder, status badge, and pending action panel.
9. **Public QR Verification** — Unauthenticated mobile-friendly page accessible via QR scan (camera scanner or direct URL) showing authentic product metadata, custody chain summary, inspection status, and integrity badge.
10. **Inspection and Authentication** — Record inspections (pass/fail/flagged, seal integrity, condition notes, location) primarily by Customs Authority and authorized receivers.
11. **Hash-Linked Audit Trail** — Chronological, append-only ledger of every shipment mutation displaying `sequence_number`, `event_type`, `actor`, `previous_hash`, `event_hash`, and payload snapshot.
12. **Integrity Verification** — On-demand server-side recomputation of every SHA-256 link in a shipment's audit chain, returning `VALID` or exact `BROKEN` sequence index and reason.
13. **Demo Data and Demo Accounts** — Idempotent seed script creating realistic organizations across all 6 roles, sample shipments at various custody stages, inspections, and pre-verified hash chains for instant hackathon demos.

---

## 4. Custody Roles

| Role Key | Display Name | Primary Responsibilities |
|---|---|---|
| `MANUFACTURER` | Manufacturer | Creates shipments, generates QR identities, initiates first custody handover to Exporter or Logistics Partner. |
| `EXPORTER` | Exporter | Receives goods from Manufacturer, manages export documentation, initiates handover to Logistics Partner. |
| `LOGISTICS_PARTNER` | Logistics Partner | Transports goods across legs, accepts/transfers custody, updates location notes during handovers. |
| `CUSTOMS_AUTHORITY` | Customs Authority | Inspects and authenticates shipments (PASS / FAIL / FLAGGED), clears or holds goods, can receive/release custody. |
| `IMPORTER` | Importer | Receives cleared shipments into destination country, verifies authenticity, transfers to Distributor. |
| `DISTRIBUTOR` | Distributor | Final custody stage; accepts shipments, performs receiving inspection, views full provenance history. |
| `ADMIN` | Platform Admin | Manages organizations and user roles, monitors platform-wide integrity status (does **not** mutate audit history). |

---

## 5. User Journeys

### Journey A: Happy-Path Multi-Level Custody Transfer
1. **Manufacturer** logs in, creates shipment `STL-2027-0001` (e.g., Pharmaceutical Batch), downloads its QR Identity Card.
2. Backend creates shipment row, assigns `current_custodian_org_id = Manufacturer`, and appends Event `#1 (SHIPMENT_CREATED)` linked to genesis hash.
3. **Manufacturer** initiates a transfer to **Exporter**. Shipment status becomes `PENDING_HANDOVER`, while `current_custodian_org_id` **remains Manufacturer**. Event `#2 (TRANSFER_INITIATED)` is appended.
4. **Exporter** sees the pending request on their dashboard, physically inspects the seal, and clicks **Accept Handover**.
5. Inside one PostgreSQL transaction (`SELECT ... FOR UPDATE`), backend verifies receiver authorization, checks shipment version/status, flips `current_custodian_org_id = Exporter`, increments `version`, marks transfer `ACCEPTED`, and appends Event `#3 (TRANSFER_ACCEPTED)`.
6. Flow repeats: Exporter → Logistics Partner → Customs Authority (inspects & marks `PASS`) → Importer → Distributor (`DELIVERED`).

### Journey B: Rejected Custody Handover (Dispute Prevention)
1. **Logistics Partner** initiates transfer to **Importer**.
2. **Importer** notices a broken physical seal and clicks **Reject Handover** with reason `"Tampered carton seal"`.
3. Transfer status becomes `REJECTED`. Custody **does not change** (remains with Logistics Partner). Event `(TRANSFER_REJECTED)` is appended to the immutable chain. Shipment can be flagged for inspection.

### Journey C: Customs Inspection & Authentication
1. **Customs Authority** opens a shipment awaiting clearance or scans its QR code while logged in.
2. Submits inspection record: outcome (`PASS`, `FAIL`, or `FLAGGED`), seal intact (`true/false`), notes, location.
3. If `FAIL` or `FLAGGED`, shipment status moves to `FLAGGED`, alerting all downstream parties on dashboards and the public verification page.
4. Event `(INSPECTION_RECORDED)` is appended to the hash chain.

### Journey D: Public Consumer / Buyer QR Verification
1. Anyone with a smartphone scans the printed QR code (or visits `/scan` in SealTrace).
2. Browser opens `/verify/{public_token}` (no login required).
3. Backend returns non-sensitive public provenance: product summary, status, current custodian organization *name* (no internal emails/PII), simplified custody timeline, latest inspection badge, and live hash-chain integrity check (`VERIFIED` vs `TAMPERED`).

### Journey E: Tamper Detection Demo (Hackathon Highlight)
1. Presenter opens a shipment's **Audit & Integrity** tab and clicks **Verify Chain Integrity** → green `INTEGRITY VERIFIED` badge.
2. To demonstrate tamper-evidence, a database administrator alters a single field in an old `audit_events` row directly in PostgreSQL (bypassing the API).
3. Presenter clicks **Verify Chain Integrity** again → backend recomputes SHA-256 hashes, detects mismatch at the exact modified sequence number, and displays a red `TAMPER DETECTED` alert showing the expected vs. computed hash.

---

## 6. Implementation Phases

| Phase | Name | Deliverables | Exit Criteria |
|---|---|---|---|
| **Phase 0** | Architecture & Planning | `docs/PROJECT_PLAN.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_SPECIFICATION.md` | Approved by user *(Current Phase)* |
| **Phase 1** | Repository & Foundation | Monorepo skeleton (`frontend/`, `backend/`), `.gitignore`, `.env.example`, `README.md`, FastAPI health endpoint, SQLAlchemy + Alembic + PostgreSQL connection, Vite + React + Tailwind + shadcn/ui setup | Both servers start cleanly; Alembic runs initial empty check |
| **Phase 2** | Database, Auth & RBAC | All ORM models & Alembic migration, Argon2 hashing, JWT auth endpoints, RBAC dependency guards, org management endpoints, idempotent seed script | Auth + org Pytest suite passes; demo accounts can log in |
| **Phase 3** | Shipments, QR & Audit Engine | Shipment CRUD, `public_token` generation, QR PNG/SVG endpoint, canonical SHA-256 hash-chaining service, integrity verification service | Creating shipments produces valid hash chains verified by tests |
| **Phase 4** | Custody Transfers & Inspections | Transactional handover initiate/accept/reject/cancel with `SELECT ... FOR UPDATE` + optimistic version check, inspection recording, concurrency tests | Race-condition & unauthorized-transfer tests pass |
| **Phase 5** | Frontend Shell & Dashboards | Navy/White/Teal design system, Landing page, Login/Register, role-based Dashboard with live KPIs & Recharts charts, Org Management page | Zero hardcoded metrics; full responsive layout |
| **Phase 6** | Core Frontend Workflows | Shipments list/detail/create, printable QR card, Custody handover UI, Inspection modal, Audit trail viewer & live Integrity Verification UI | Full happy-path & rejection flows work end-to-end |
| **Phase 7** | Public Verification & QR Scanner | Mobile-friendly `/verify/:publicToken` page, camera-based QR scanner (`/scan`) using `html5-qrcode`, tamper-warning banner | Works on desktop & mobile viewport without login |
| **Phase 8** | Hardening, Testing & Polish | Security headers, rate limiting on auth/public endpoints, full Pytest suite, frontend production build check, final README with demo credentials & deployment guide | All tests green; ready for live demo & deployment |

---

## 7. Hackathon Demo Strategy

- **Live Storyline (3–5 minutes):**
  1. Show the sleek Landing Page and scan a shipment QR live from a phone.
  2. Log in as **Manufacturer** → create a shipment → show auto-generated QR card & Event `#1`.
  3. Initiate transfer to **Exporter** → prove custody *has not changed yet*.
  4. Switch to **Exporter** → accept handover → show custody flip & updated dashboard chart.
  5. Switch to **Customs Authority** → inspect and approve.
  6. Open **Audit Trail** → click **Verify Chain Integrity** (green). Optionally trigger a live SQL tamper demo (red) to clinch the cybersecurity story.

---

## 8. Key Risks & Mitigations Summary

Detailed security threat modeling is documented in [`ARCHITECTURE.md`](./ARCHITECTURE.md#7-security-architecture-risks--mitigations). Project-level delivery risks:

- **Scope Creep:** Mitigated by strict phase gates and excluding blockchain/Kafka/Redis.
- **Database Hosting Free-Tier Sleep:** Mitigated by clean Alembic migrations, fast connection pooling, and concise health checks.
- **Camera Scanner Permissions on HTTP:** Mitigated by providing both live camera scanning and manual tracking-code / token lookup fallback on `/scan`.
