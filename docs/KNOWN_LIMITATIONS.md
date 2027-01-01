# SealTrace — Known Limitations

This document honestly tracks current prototype limitations that should be addressed before any real-world production rollout.

1. **In-Memory Rate Limiter:** `SlidingWindowRateLimiter` stores counters per process. Behind multiple workers or replicas, rate limits are not shared (a distributed store or reverse-proxy rate limiter would be needed).
2. **JWT Storage Strategy:** The frontend stores short-lived access tokens (`60m`) in `sessionStorage` instead of `HttpOnly` refresh cookies to keep CORS setup simple between separate local ports. For production, move to `HttpOnly; Secure; SameSite=Lax` cookies with CSRF protection and token revocation/refresh rotation.
3. **No Admin Console / Organization Invite Flow:** Self-registration intentionally blocks joining existing organizations. Adding multiple users to an existing real organization currently requires an admin script or future invite-token workflow.
4. **Physical Authenticity Boundary:** QR codes and hash-linked audit trails prove only the integrity of *recorded digital events*. They cannot prevent a physical label from being cloned onto counterfeit goods.
5. **Test Database Engine:** Automated `pytest` defaults to isolated in-memory SQLite unless `TEST_DATABASE_URL` is set to PostgreSQL. Always run final verification against PostgreSQL to exercise the `BEFORE UPDATE OR DELETE` trigger and `FOR UPDATE` row locks.
6. **Frontend Bundle Size:** Recharts and `html5-qrcode` are bundled into the primary chunk (~1.2 MB minified). Adding route-based `React.lazy()` code splitting would improve initial mobile load time.
