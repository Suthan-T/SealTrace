# SealTrace — Testing & QA Report

## 1. Automated Backend Test Suite (`pytest`)
Command:
```powershell
cd d:\SealTrace\backend
.\.venv\Scripts\python.exe -m pytest -v
```

| Test File | Test Cases | Coverage |
|---|---|---|
| `tests/test_sealtrace.py` | 12 tests | Registration, login, unauthorized access, shipment creation, transfer request, accepted transfer, rejected transfer, quantity mismatch, seal mismatch, hash-chain verification + DB tamper detection, unauthorized custody modification, duplicate acceptance. |
| `tests/test_seed_demo.py` | 2 tests | Idempotent repeated seeding, valid SHA-256 chains across all 4 demo shipments, role authorization enforcement, public verification of `ST-2027-0001` and flagged `ST-2027-0004`. |
| `tests/test_qr_verification.py` | 2 tests | PNG QR image generation, `VERIFIED` / `WARNING` / `INVALID` public statuses, `404` unknown code/token handling, PII non-leakage check. |
| `tests/test_security_audit.py` | 5 tests | Blocks joining existing org on self-registration, blocks self-transfer & sender accepting own transfer, blocks transfer/re-delivery of `DELIVERED` shipments, blocks `PUT`/`DELETE` on audit endpoint, rejects weak default JWT secret in production. |

**Total:** 21 automated backend tests (all passing).

## 2. Frontend Checks
Commands:
```powershell
cd d:\SealTrace\frontend
npm run typecheck
npm run build
```
- `tsc --noEmit`: 0 errors.
- `vite build`: Production bundle builds cleanly.

## 3. Manual / Live Environment Verification Still Recommended
- Run `alembic upgrade head`, `python -m app.scripts.seed_demo`, and `pytest` with `TEST_DATABASE_URL` pointing to your live local PostgreSQL instance to verify native PostgreSQL triggers and `SELECT ... FOR UPDATE` locking.
- Perform a real mobile phone camera scan against the printed/downloaded QR code served over HTTPS (browsers restrict `getUserMedia` camera access to HTTPS or `localhost`).
