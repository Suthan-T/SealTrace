from app.models.organization import Organization
from app.models.shipment import Shipment
from app.models.user import User
from app.scripts.seed_demo import seed_demo_data
from app.services.audit_service import verify_shipment_audit_chain


def test_seed_demo_is_idempotent_and_chains_are_valid(db_session):
    first = seed_demo_data(db_session)
    assert first["organizations"] == 6
    assert first["users"] == 6
    assert first["shipments_created"] == 4

    # Running a second time must NOT duplicate any records
    second = seed_demo_data(db_session)
    assert second["shipments_created"] == 0
    assert db_session.query(Organization).count() == 6
    assert db_session.query(User).count() == 6
    assert db_session.query(Shipment).count() == 4

    # Verify SHA-256 hash chain for every seeded shipment
    for shipment in db_session.query(Shipment).all():
        report = verify_shipment_audit_chain(db_session, shipment)
        assert report.is_valid is True, f"{shipment.shipment_code}: {report.reason}"
        assert report.total_events_checked >= 1

    # Confirm flagship ST-2027-0001 details
    flagship = (
        db_session.query(Shipment)
        .filter(Shipment.shipment_code == "ST-2027-0001")
        .one()
    )
    assert flagship.product_name == "Industrial Electronic Components"
    assert flagship.quantity == 100
    assert flagship.weight_kg == 250.0
    assert flagship.seal_id == "ST-SEAL-90821"
    assert flagship.origin == "Shenzhen, China"
    assert flagship.destination == "Chennai, India"
    assert flagship.status == "IN_CUSTODY"


def test_demo_roles_enforce_authorization(client, db_session):
    seed_demo_data(db_session)

    # Login as Logistics Partner
    log_res = client.post(
        "/api/v1/auth/login",
        json={"email": "logistics@sealtrace.demo", "password": "SealTraceDemo!2027"},
    )
    assert log_res.status_code == 200
    log_headers = {"Authorization": f"Bearer {log_res.json()['access_token']}"}

    # Logistics CANNOT create shipments (Manufacturer only)
    denied_create = client.post(
        "/api/v1/shipments",
        headers=log_headers,
        json={
            "product_name": "Illegal Cargo",
            "quantity": 5,
            "weight_kg": 2.0,
            "origin": "Shenzhen",
            "destination": "Chennai",
            "seal_id": "ST-SEAL-X",
        },
    )
    assert denied_create.status_code == 403

    # Public verification works WITHOUT login for flagship ST-2027-0001
    pub = client.get("/api/v1/verification/code/ST-2027-0001")
    assert pub.status_code == 200
    body = pub.json()
    assert body["shipment_code"] == "ST-2027-0001"
    assert body["integrity"]["is_valid"] is True
    assert body["latest_inspection_result"] == "PASS"

    # Flagged shipment ST-2027-0004 shows SEAL_MISMATCH publicly
    flagged = client.get("/api/v1/verification/code/ST-2027-0004")
    assert flagged.status_code == 200
    assert flagged.json()["status"] == "FLAGGED"
    assert flagged.json()["latest_inspection_result"] == "SEAL_MISMATCH"
