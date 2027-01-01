# SealTrace — REST API Specification

**Base URL:** `/api/v1`  
**Format:** JSON (`application/json`), except QR image endpoints (`image/png`, `image/svg+xml`).  
**Authentication:** Bearer JWT (`Authorization: Bearer <access_token>`).  
**Validation:** Strict Pydantic v2 schemas; unexpected/invalid fields return `422 Unprocessable Entity`.

---

## 1. Standard Error Format

```json
{
  "detail": "Only the intended receiving organization can accept this handover.",
  "code": "FORBIDDEN_TRANSFER_ACCEPTANCE"
}
```

| HTTP Status | Meaning |
|---|---|
| `200 OK` | Request succeeded |
| `201 Created` | Resource created |
| `400 Bad Request` | Business rule violation (e.g., invalid state transition) |
| `401 Unauthorized` | Missing, expired, or invalid JWT |
| `403 Forbidden` | Authenticated, but insufficient role or wrong organization |
| `404 Not Found` | Resource does not exist |
| `409 Conflict` | Concurrency conflict (stale `version` or existing `PENDING` transfer) |
| `422 Unprocessable Entity` | Pydantic request validation failed |
| `429 Too Many Requests` | Rate limit exceeded |

---

## 2. Health Check

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/v1/health` | Public | Returns API status and database connectivity check |

---

## 3. Authentication (`/api/v1/auth`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/auth/register` | Public | Register a new user under an existing or newly created organization |
| `POST` | `/auth/login` | Public | Verify email/password (Argon2id), return JWT access token + user profile |
| `GET` | `/auth/me` | Required | Return current authenticated user and organization profile |

### `POST /auth/login` Request
```json
{
  "email": "manufacturer@sealtrace.demo",
  "password": "DemoPassword123!"
}
```

### `POST /auth/login` Response (`200 OK`)
```json
{
  "access_token": "<jwt>",
  "token_type": "bearer",
  "expires_in": 3600,
  "user": {
    "id": "uuid",
    "full_name": "Elena Vance",
    "email": "manufacturer@sealtrace.demo",
    "role": "MANUFACTURER",
    "organization": {
      "id": "uuid",
      "name": "Apex Pharma Labs",
      "code": "APEX-MFG",
      "org_type": "MANUFACTURER",
      "country": "India"
    }
  }
}
```

---

## 4. Organizations (`/api/v1/organizations`)

| Method | Endpoint | Roles | Description |
|---|---|---|---|
| `GET` | `/organizations` | All Authenticated | List organizations (filterable by `org_type`, search `q`). Used for selecting transfer recipients. |
| `GET` | `/organizations/{org_id}` | All Authenticated | Get organization summary & member count |
| `POST` | `/organizations` | `ADMIN` | Create a new organization |
| `PATCH` | `/organizations/{org_id}` | `ADMIN` | Update organization details or verification flag |
| `GET` | `/organizations/{org_id}/users` | `ADMIN` or same org | List users belonging to the organization (no `password_hash`) |

---

## 5. Shipments (`/api/v1/shipments`)

| Method | Endpoint | Roles / Access | Description |
|---|---|---|---|
| `POST` | `/shipments` | `MANUFACTURER`, `ADMIN` | Create shipment, generate `tracking_code` & `public_token`, append Event `#1 (SHIPMENT_CREATED)` |
| `GET` | `/shipments` | Authenticated | Paginated list scoped by role/org (`ADMIN` & `CUSTOMS_AUTHORITY` see all; others see shipments they originated, currently hold, or participated in). Supports `status`, `q`, `page`, `limit`. |
| `GET` | `/shipments/{shipment_id}` | Authorized party / `CUSTOMS_AUTHORITY` / `ADMIN` | Full shipment detail including current custodian, active pending transfer, custody history, inspections, and latest integrity status |
| `PATCH` | `/shipments/{shipment_id}` | Current custodian or `ADMIN` | Update non-custody metadata (`description`, `seal_number`, `destination_location`). **Cannot** change `current_custodian_org_id` or `status`. |
| `POST` | `/shipments/{shipment_id}/deliver` | `DISTRIBUTOR` (must be current custodian) | Mark shipment `DELIVERED` and append `SHIPMENT_DELIVERED` event |
| `GET` | `/shipments/{shipment_id}/qr` | Authorized party / `ADMIN` | Return QR image (`?format=png` or `?format=svg`) encoding `{PUBLIC_APP_URL}/verify/{public_token}` |

### `POST /shipments` Request
```json
{
  "product_name": "Vaccine Cold-Chain Batch A12",
  "sku": "VAC-CC-100",
  "batch_number": "LOT-2027-04B",
  "quantity": 500,
  "unit": "vials",
  "origin_location": "Hyderabad, India",
  "destination_location": "Rotterdam, Netherlands",
  "seal_number": "SEAL-88412",
  "description": "Store between 2°C and 8°C"
}
```

---

## 6. Custody Transfers (`/api/v1/transfers`)

| Method | Endpoint | Roles / Access | Description |
|---|---|---|---|
| `POST` | `/shipments/{shipment_id}/transfers` | Current custodian org | Initiate a transfer to `to_org_id`. Fails with `409` if a `PENDING` transfer already exists. Appends `TRANSFER_INITIATED`. |
| `GET` | `/transfers/pending` | Authenticated | List incoming (`direction=incoming`) and outgoing (`direction=outgoing`) pending handovers for the current user's org |
| `GET` | `/shipments/{shipment_id}/transfers` | Authorized party / `CUSTOMS_AUTHORITY` / `ADMIN` | Full transfer history for a shipment |
| `POST` | `/transfers/{transfer_id}/accept` | **Intended receiver (`to_org_id`) only** | Transactional `FOR UPDATE` accept. Transfers `current_custodian_org_id`, increments `version`, appends `TRANSFER_ACCEPTED`. |
| `POST` | `/transfers/{transfer_id}/reject` | **Intended receiver (`to_org_id`) only** | Reject handover with reason. Custody **does not change**. Appends `TRANSFER_REJECTED`. |
| `POST` | `/transfers/{transfer_id}/cancel` | **Sending org (`from_org_id`) only** | Cancel a pending transfer before acceptance. Custody remains with sender. Appends `TRANSFER_CANCELLED`. |

### `POST /transfers/{transfer_id}/accept` Request
```json
{
  "expected_version": 2,
  "seal_number": "SEAL-88412",
  "response_notes": "Seal intact, carton count verified (500 vials)."
}
```

---

## 7. Inspections & Authentication (`/api/v1/inspections`)

| Method | Endpoint | Roles / Access | Description |
|---|---|---|---|
| `POST` | `/shipments/{shipment_id}/inspections` | `CUSTOMS_AUTHORITY`, current custodian, or `ADMIN` | Record inspection (`PASS`, `FAIL`, `FLAGGED`). Moves shipment to `FLAGGED` if `FAIL`/`FLAGGED`; clears `FLAGGED` back to `IN_CUSTODY` if `PASS` by `CUSTOMS_AUTHORITY`/`ADMIN`. Appends `INSPECTION_RECORDED`. |
| `GET` | `/shipments/{shipment_id}/inspections` | Authorized party / `CUSTOMS_AUTHORITY` / `ADMIN` | Chronological list of inspections |

---

## 8. Audit Trail & Integrity Verification (`/api/v1/audit`)

| Method | Endpoint | Roles / Access | Description |
|---|---|---|---|
| `GET` | `/shipments/{shipment_id}/audit-events` | Authorized party / `CUSTOMS_AUTHORITY` / `ADMIN` | Append-only chronological event log with `sequence_number`, `previous_hash`, `event_hash`, `payload`, and actor details |
| `GET` | `/shipments/{shipment_id}/integrity` | Authorized party / `CUSTOMS_AUTHORITY` / `ADMIN` | Recomputes every SHA-256 hash in the shipment's chain and reports `is_valid` or exact break details |
| `GET` | `/audit-events/recent` | Authenticated | Latest audit events visible to the user's role/org (used on dashboards & Audit page) |
| `GET` | `/audit/integrity-summary` | `ADMIN`, `CUSTOMS_AUTHORITY` | Verifies all shipments (or recent N) and returns overall integrity health summary |

### `GET /shipments/{shipment_id}/integrity` Response (`200 OK`)
```json
{
  "shipment_id": "uuid",
  "tracking_code": "STL-2027-0001",
  "is_valid": true,
  "total_events": 6,
  "verified_at": "2027-01-01T14:30:00Z",
  "broken_at_sequence": null,
  "reason": null,
  "expected_hash": null,
  "actual_hash": null
}
```

> **Note:** By design, there are **zero** `PUT`, `PATCH`, or `DELETE` endpoints for `audit_events`.

---

## 9. Dashboard Analytics (`/api/v1/dashboard`)

| Method | Endpoint | Roles / Access | Description |
|---|---|---|---|
| `GET` | `/dashboard/summary` | Authenticated | Live PostgreSQL aggregates scoped to the user's org (or platform-wide for `ADMIN`/`CUSTOMS_AUTHORITY`): KPI counts, `shipments_by_status` (for bar/pie chart), `transfers_over_time` (last 14/30 days line chart), `inspections_by_outcome`, `pending_incoming_count`, `pending_outgoing_count`, `recent_events` |

---

## 10. Public Verification (`/api/v1/public`)

No authentication required. Returns **sanitized, non-PII** provenance data only.

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/public/verify/{public_token}` | Public | Verify a shipment via QR `public_token`. Returns product info, status, current custodian org name & country, timeline of org-to-org handovers, inspection summary, and live SHA-256 integrity status. |
| `GET` | `/public/lookup/{tracking_code}` | Public | Convenience fallback for `/scan` page when a user types a tracking code manually (returns the same sanitized view or `public_token` redirect payload). |

### `GET /public/verify/{public_token}` Response (`200 OK`)
```json
{
  "tracking_code": "STL-2027-0001",
  "product_name": "Vaccine Cold-Chain Batch A12",
  "sku": "VAC-CC-100",
  "batch_number": "LOT-2027-04B",
  "quantity": 500,
  "unit": "vials",
  "origin_location": "Hyderabad, India",
  "destination_location": "Rotterdam, Netherlands",
  "seal_number": "SEAL-88412",
  "status": "IN_CUSTODY",
  "current_custodian": {
    "name": "EuroPort Imports B.V.",
    "org_type": "IMPORTER",
    "country": "Netherlands",
    "is_verified": true
  },
  "integrity": {
    "is_valid": true,
    "total_events": 6,
    "verified_at": "2027-01-01T14:30:00Z"
  },
  "latest_inspection": {
    "outcome": "PASS",
    "seal_intact": true,
    "location": "Rotterdam Port Customs",
    "inspected_at": "2027-01-01T12:15:00Z"
  },
  "custody_timeline": [
    {
      "sequence_number": 1,
      "event_type": "SHIPMENT_CREATED",
      "organization_name": "Apex Pharma Labs",
      "organization_role": "MANUFACTURER",
      "timestamp": "2026-12-28T09:00:00Z",
      "event_hash_short": "a91f3c...90be"
    }
  ]
}
```
