# SealTrace — Database Schema

**Engine:** PostgreSQL 15+  
**ORM:** SQLAlchemy 2.0 (Typed Declarative)  
**Migrations:** Alembic  
**Primary Keys:** UUIDv4 (`uuid.uuid4`) across all core tables for non-enumerable identifiers.

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ USERS : "employs"
    ORGANIZATIONS ||--o{ SHIPMENTS : "originates (origin_org_id)"
    ORGANIZATIONS ||--o{ SHIPMENTS : "holds (current_custodian_org_id)"
    USERS ||--o{ SHIPMENTS : "creates (created_by_user_id)"

    SHIPMENTS ||--o{ CUSTODY_TRANSFERS : "has"
    ORGANIZATIONS ||--o{ CUSTODY_TRANSFERS : "sends (from_org_id)"
    ORGANIZATIONS ||--o{ CUSTODY_TRANSFERS : "receives (to_org_id)"
    USERS ||--o{ CUSTODY_TRANSFERS : "initiates (initiated_by_user_id)"
    USERS ||--o{ CUSTODY_TRANSFERS : "responds (responded_by_user_id)"

    SHIPMENTS ||--o{ INSPECTIONS : "undergoes"
    ORGANIZATIONS ||--o{ INSPECTIONS : "conducts (inspector_org_id)"
    USERS ||--o{ INSPECTIONS : "performs (inspector_user_id)"

    SHIPMENTS ||--o{ AUDIT_EVENTS : "records"
    USERS ||--o{ AUDIT_EVENTS : "triggers (actor_user_id)"
    ORGANIZATIONS ||--o{ AUDIT_EVENTS : "acts_for (actor_org_id)"
```

---

## 2. Enumerated Types

Using string-backed PostgreSQL enums (or `CHECK` constraints for straightforward Alembic evolution):

| Enum Name | Allowed Values |
|---|---|
| `org_role_enum` | `MANUFACTURER`, `EXPORTER`, `LOGISTICS_PARTNER`, `CUSTOMS_AUTHORITY`, `IMPORTER`, `DISTRIBUTOR`, `ADMIN` |
| `shipment_status_enum` | `CREATED`, `IN_CUSTODY`, `PENDING_HANDOVER`, `FLAGGED`, `DELIVERED` |
| `transfer_status_enum` | `PENDING`, `ACCEPTED`, `REJECTED`, `CANCELLED` |
| `inspection_outcome_enum` | `PASS`, `FAIL`, `FLAGGED` |
| `audit_event_type_enum` | `SHIPMENT_CREATED`, `SHIPMENT_UPDATED`, `QR_GENERATED`, `TRANSFER_INITIATED`, `TRANSFER_ACCEPTED`, `TRANSFER_REJECTED`, `TRANSFER_CANCELLED`, `INSPECTION_RECORDED`, `SHIPMENT_FLAGGED`, `SHIPMENT_CLEARED`, `SHIPMENT_DELIVERED` |

---

## 3. Table Definitions

### 3.1 `organizations`
Represents each supply-chain entity participating in SealTrace.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | PK | Unique organization identifier |
| `name` | `VARCHAR(150)` | NOT NULL, UNIQUE | Display name (e.g., `"Apex Pharma Labs"`) |
| `code` | `VARCHAR(40)` | NOT NULL, UNIQUE | Short uppercase slug/code (e.g., `"APEX-MFG"`) |
| `org_type` | `VARCHAR(32)` | NOT NULL | Primary custody role (`org_role_enum`) |
| `country` | `VARCHAR(100)` | NOT NULL | Operating country |
| `city` | `VARCHAR(100)` | NULL | Primary city |
| `contact_email` | `VARCHAR(255)` | NULL | Business contact email (never exposed publicly) |
| `is_verified` | `BOOLEAN` | NOT NULL, DEFAULT `true` | Admin verification badge |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `now()` | Record creation time |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `now()` | Last update time |

**Indexes:** `UNIQUE(code)`, `INDEX(org_type)`

---

### 3.2 `users`
Individual authenticated accounts belonging to one organization.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | PK | Unique user identifier |
| `organization_id` | `UUID` | FK → `organizations.id`, NOT NULL | Organization the user belongs to |
| `full_name` | `VARCHAR(120)` | NOT NULL | User display name |
| `email` | `VARCHAR(255)` | NOT NULL, UNIQUE | Login email (stored lowercased) |
| `password_hash` | `TEXT` | NOT NULL | Argon2id password hash |
| `role` | `VARCHAR(32)` | NOT NULL | Role (`org_role_enum`) |
| `is_active` | `BOOLEAN` | NOT NULL, DEFAULT `true` | Soft disable flag |
| `last_login_at` | `TIMESTAMPTZ` | NULL | Last successful login timestamp |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `now()` | Last update timestamp |

**Indexes:** `UNIQUE(email)`, `INDEX(organization_id)`, `INDEX(role)`

---

### 3.3 `shipments`
Core tracked asset/batch with current custody pointer and optimistic concurrency version.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | PK | Internal shipment identifier |
| `tracking_code` | `VARCHAR(32)` | NOT NULL, UNIQUE | Human-readable ID (e.g., `STL-2027-0001`) |
| `public_token` | `VARCHAR(64)` | NOT NULL, UNIQUE | Unguessable URL-safe QR verification token |
| `product_name` | `VARCHAR(200)` | NOT NULL | Product/cargo name |
| `sku` | `VARCHAR(64)` | NULL | Stock keeping unit |
| `batch_number` | `VARCHAR(64)` | NOT NULL | Lot or batch identifier |
| `quantity` | `INTEGER` | NOT NULL, CHECK `> 0` | Unit count |
| `unit` | `VARCHAR(32)` | NOT NULL, DEFAULT `'units'` | Packaging unit (boxes, vials, pallets) |
| `origin_location` | `VARCHAR(200)` | NOT NULL | Origin city/facility |
| `destination_location` | `VARCHAR(200)` | NOT NULL | Intended final destination |
| `seal_number` | `VARCHAR(64)` | NULL | Latest physical tamper-evident seal code |
| `description` | `TEXT` | NULL | Optional shipment notes/handling instructions |
| `status` | `VARCHAR(32)` | NOT NULL, DEFAULT `'CREATED'` | Current lifecycle status |
| `origin_org_id` | `UUID` | FK → `organizations.id`, NOT NULL | Creating manufacturer org |
| `current_custodian_org_id` | `UUID` | FK → `organizations.id`, NOT NULL | Authoritative current holder |
| `created_by_user_id` | `UUID` | FK → `users.id`, NOT NULL | User who created shipment |
| `version` | `INTEGER` | NOT NULL, DEFAULT `1` | Optimistic concurrency version counter |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `now()` | Last mutation timestamp |

**Indexes:** `UNIQUE(tracking_code)`, `UNIQUE(public_token)`, `INDEX(current_custodian_org_id)`, `INDEX(origin_org_id)`, `INDEX(status)`, `INDEX(created_at DESC)`

---

### 3.4 `custody_transfers`
Represents a two-phase handover proposal between two organizations.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | PK | Transfer identifier |
| `shipment_id` | `UUID` | FK → `shipments.id`, NOT NULL | Target shipment |
| `from_org_id` | `UUID` | FK → `organizations.id`, NOT NULL | Sending custodian org |
| `to_org_id` | `UUID` | FK → `organizations.id`, NOT NULL | Intended receiving org |
| `initiated_by_user_id` | `UUID` | FK → `users.id`, NOT NULL | Sender user who initiated |
| `responded_by_user_id` | `UUID` | FK → `users.id`, NULL | Receiver/sender user who accepted/rejected/cancelled |
| `status` | `VARCHAR(24)` | NOT NULL, DEFAULT `'PENDING'` | `PENDING`, `ACCEPTED`, `REJECTED`, `CANCELLED` |
| `handover_location` | `VARCHAR(200)` | NULL | Location where handover occurs |
| `seal_number` | `VARCHAR(64)` | NULL | Physical seal verified at handover |
| `initiation_notes` | `TEXT` | NULL | Notes from sender |
| `response_notes` | `TEXT` | NULL | Acceptance/rejection reason |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `now()` | When transfer was initiated |
| `responded_at` | `TIMESTAMPTZ` | NULL | When transfer was resolved |

**Constraints:**
- `CHECK (from_org_id <> to_org_id)` — cannot transfer to self.
- **Partial Unique Index:** `UNIQUE (shipment_id) WHERE status = 'PENDING'` — guarantees at most **one** pending handover per shipment at the database level!

**Indexes:** `INDEX(shipment_id, created_at DESC)`, `INDEX(to_org_id, status)`, `INDEX(from_org_id, status)`

---

### 3.5 `inspections`
Records physical, customs, or quality authentication checks.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | PK | Inspection identifier |
| `shipment_id` | `UUID` | FK → `shipments.id`, NOT NULL | Inspected shipment |
| `inspector_org_id` | `UUID` | FK → `organizations.id`, NOT NULL | Inspecting org |
| `inspector_user_id` | `UUID` | FK → `users.id`, NOT NULL | Inspecting user |
| `outcome` | `VARCHAR(24)` | NOT NULL | `PASS`, `FAIL`, `FLAGGED` |
| `seal_intact` | `BOOLEAN` | NOT NULL | Whether tamper-evident seal was intact |
| `location` | `VARCHAR(200)` | NOT NULL | Inspection port/warehouse |
| `notes` | `TEXT` | NULL | Findings / observations |
| `inspected_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `now()` | Inspection timestamp |

**Indexes:** `INDEX(shipment_id, inspected_at DESC)`, `INDEX(outcome)`

---

### 3.6 `audit_events` (Append-Only Hash-Linked Ledger)
Immutable event log forming a per-shipment SHA-256 hash chain.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | PK | Event identifier |
| `shipment_id` | `UUID` | FK → `shipments.id`, NOT NULL | Shipment this event belongs to |
| `sequence_number` | `INTEGER` | NOT NULL, CHECK `>= 1` | Strictly sequential per shipment |
| `event_type` | `VARCHAR(40)` | NOT NULL | Event classification (`audit_event_type_enum`) |
| `actor_user_id` | `UUID` | FK → `users.id`, NOT NULL | User who caused event |
| `actor_org_id` | `UUID` | FK → `organizations.id`, NOT NULL | Organization acting |
| `actor_role` | `VARCHAR(32)` | NOT NULL | Snapshot of actor's role at event time |
| `payload` | `JSONB` | NOT NULL | Canonical event data snapshot |
| `previous_hash` | `CHAR(64)` | NOT NULL | Hex SHA-256 of previous event (`'0'*64` for seq 1) |
| `event_hash` | `CHAR(64)` | NOT NULL, UNIQUE | Hex SHA-256 of canonical event record |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | UTC timestamp included in hash calculation |

**Constraints & Indexes:**
- `UNIQUE (shipment_id, sequence_number)` — prevents duplicate or forked chains.
- `INDEX (shipment_id, sequence_number ASC)` — fast ordered integrity verification.
- `INDEX (event_type)` and `INDEX (created_at DESC)` — fast dashboard queries.

**Defense-in-Depth Immutability Trigger (PostgreSQL):**
```sql
CREATE OR REPLACE FUNCTION prevent_audit_event_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'audit_events is append-only: % is not permitted', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_events_immutable
BEFORE UPDATE OR DELETE ON audit_events
FOR EACH ROW EXECUTE FUNCTION prevent_audit_event_mutation();
```

---

## 4. Relationship Summary

1. **Organization → Users (1:N):** Each user belongs to one organization.
2. **Organization → Shipments (1:N, dual FKs):**
   - `origin_org_id`: immutable creator organization.
   - `current_custodian_org_id`: current legal/physical custodian, updated **only** upon receiver acceptance.
3. **Shipment → Custody Transfers (1:N):** Full handover history; partial unique index guarantees max one `PENDING` transfer at a time.
4. **Shipment → Inspections (1:N):** Full history of customs/receiving checks.
5. **Shipment → Audit Events (1:N):** Strictly ordered, hash-linked event sequence (`1..N`) with DB-enforced immutability.

## 5. Why `ON DELETE RESTRICT` Everywhere?
No foreign key in SealTrace uses `ON DELETE CASCADE` on core custody or audit tables. Shipments, transfers, inspections, and audit events represent historical accountability records and must never vanish accidentally when a user or organization is deactivated (use `is_active = false` instead).
