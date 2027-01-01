from app.models.audit_event import AuditEvent
from app.models.shipment import Shipment
from app.scripts.seed_demo import seed_demo_data


def test_qr_generation_returns_png(client, db_session):
    seed_demo_data(db_session)
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "manufacturer@sealtrace.demo", "password": "SealTraceDemo!2027"},
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    shipment = (
        db_session.query(Shipment)
        .filter(Shipment.shipment_code == "ST-2027-0001")
        .one()
    )

    qr_res = client.get(f"/api/v1/shipments/{shipment.id}/qr", headers=headers)
    assert qr_res.status_code == 200
    assert qr_res.headers["content-type"] == "image/png"
    assert qr_res.content.startswith(b"\x89PNG\r\n\x1a\n")


def test_public_verification_statuses_and_privacy(client, db_session):
    seed_demo_data(db_session)

    # 1. VERIFIED on ST-2027-0001 (by both token and code)
    shipment = (
        db_session.query(Shipment)
        .filter(Shipment.shipment_code == "ST-2027-0001")
        .one()
    )
    by_token = client.get(f"/api/v1/verification/token/{shipment.public_token}")
    assert by_token.status_code == 200
    data = by_token.json()
    assert data["verification_status"] == "VERIFIED"
    assert data["integrity"]["is_valid"] is True
    assert len(data["inspections"]) == 1
    assert len(data["custody_history"]) >= 4
    assert "do not by themselves guarantee" in data["disclaimer"].lower()

    # Ensure zero private emails / password hashes leaked
    raw_text = by_token.text
    assert "@sealtrace.demo" not in raw_text
    assert "password_hash" not in raw_text
    assert "actor_user_id" not in raw_text

    # 2. WARNING on flagged ST-2027-0004 (seal mismatch)
    flagged = client.get("/api/v1/verification/code/ST-2027-0004")
    assert flagged.status_code == 200
    assert flagged.json()["verification_status"] == "WARNING"
    assert flagged.json()["inspections"][0]["result"] == "SEAL_MISMATCH"

    # 3. Unknown code / token returns 404
    assert client.get("/api/v1/verification/code/ST-9999-9999").status_code == 404
    assert client.get("/api/v1/verification/token/nonexistent_opaque_token").status_code == 404

    # 4. INVALID when audit chain is tampered in DB
    evt = (
        db_session.query(AuditEvent)
        .filter(AuditEvent.shipment_id == shipment.id, AuditEvent.sequence_number == 1)
        .one()
    )
    evt.payload = {"tampered": "yes"}
    db_session.commit()

    tampered = client.get(f"/api/v1/verification/token/{shipment.public_token}")
    assert tampered.status_code == 200
    assert tampered.json()["verification_status"] == "INVALID"
    assert tampered.json()["integrity"]["is_valid"] is False
