import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.models.shipment import Shipment
from app.scripts.seed_demo import seed_demo_data


def test_self_registration_cannot_join_existing_org(client, db_session):
    seed_demo_data(db_session)
    victim = (
        db_session.query(Shipment)
        .filter(Shipment.shipment_code == "ST-2027-0001")
        .one()
    )

    # Attempt 1: join by existing organization_id
    by_id = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Attacker",
            "email": "attacker1@example.com",
            "password": "StrongPassword123!",
            "role": "MANUFACTURER",
            "organization_id": str(victim.origin_org_id),
        },
    )
    assert by_id.status_code == 403

    # Attempt 2: join by existing organization_code
    by_code = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Attacker Two",
            "email": "attacker2@example.com",
            "password": "StrongPassword123!",
            "role": "MANUFACTURER",
            "organization_name": "Spoofed Org",
            "organization_code": "SHZ-MFG",
            "organization_country": "China",
        },
    )
    assert by_code.status_code == 409


def test_sender_cannot_accept_own_or_self_transfer(client, db_session):
    seed_demo_data(db_session)
    mfg_login = client.post(
        "/api/v1/auth/login",
        json={"email": "manufacturer@sealtrace.demo", "password": "SealTraceDemo!2027"},
    )
    mfg_headers = {"Authorization": f"Bearer {mfg_login.json()['access_token']}"}
    mfg_org_id = mfg_login.json()["user"]["organization"]["id"]

    # Create fresh shipment
    s = client.post(
        "/api/v1/shipments",
        headers=mfg_headers,
        json={
            "product_name": "Self Transfer Check",
            "quantity": 10,
            "weight_kg": 5.0,
            "origin": "Shenzhen, China",
            "destination": "Chennai, India",
            "seal_id": "ST-SELF-1",
        },
    ).json()

    # Cannot initiate transfer to self
    self_trf = client.post(
        f"/api/v1/custody/shipments/{s['id']}/transfers",
        headers=mfg_headers,
        json={"to_org_id": mfg_org_id},
    )
    assert self_trf.status_code == 400

    # Initiate to exporter; sender attempts to accept their own transfer
    exp_login = client.post(
        "/api/v1/auth/login",
        json={"email": "exporter@sealtrace.demo", "password": "SealTraceDemo!2027"},
    )
    exp_org_id = exp_login.json()["user"]["organization"]["id"]
    trf = client.post(
        f"/api/v1/custody/shipments/{s['id']}/transfers",
        headers=mfg_headers,
        json={"to_org_id": exp_org_id},
    ).json()

    own_accept = client.post(
        f"/api/v1/custody/transfers/{trf['id']}/accept",
        headers=mfg_headers,
        json={},
    )
    assert own_accept.status_code == 403


def test_delivered_and_flagged_state_guards(client, db_session):
    seed_demo_data(db_session)

    dist_login = client.post(
        "/api/v1/auth/login",
        json={"email": "distributor@sealtrace.demo", "password": "SealTraceDemo!2027"},
    )
    dist_headers = {"Authorization": f"Bearer {dist_login.json()['access_token']}"}
    exp_login = client.post(
        "/api/v1/auth/login",
        json={"email": "exporter@sealtrace.demo", "password": "SealTraceDemo!2027"},
    )
    exp_org_id = exp_login.json()["user"]["organization"]["id"]

    delivered = (
        db_session.query(Shipment)
        .filter(Shipment.shipment_code == "ST-2027-0003")
        .one()
    )

    # Cannot initiate transfer on already DELIVERED shipment
    trf_after_delivery = client.post(
        f"/api/v1/custody/shipments/{delivered.id}/transfers",
        headers=dist_headers,
        json={"to_org_id": exp_org_id},
    )
    assert trf_after_delivery.status_code == 409

    # Cannot mark already DELIVERED shipment delivered again
    re_deliver = client.post(
        f"/api/v1/shipments/{delivered.id}/deliver",
        headers=dist_headers,
    )
    assert re_deliver.status_code == 409


def test_audit_events_cannot_be_mutated_via_api(client, db_session):
    seed_demo_data(db_session)
    mfg_login = client.post(
        "/api/v1/auth/login",
        json={"email": "manufacturer@sealtrace.demo", "password": "SealTraceDemo!2027"},
    )
    headers = {"Authorization": f"Bearer {mfg_login.json()['access_token']}"}
    shipment = (
        db_session.query(Shipment)
        .filter(Shipment.shipment_code == "ST-2027-0001")
        .one()
    )

    put_res = client.put(f"/api/v1/audit/shipments/{shipment.id}/events", headers=headers)
    del_res = client.delete(f"/api/v1/audit/shipments/{shipment.id}/events", headers=headers)
    assert put_res.status_code == 405
    assert del_res.status_code == 405

def test_production_rejects_default_jwt_secret():
    with pytest.raises(ValidationError):
        Settings(
            ENVIRONMENT="production",
            JWT_SECRET_KEY="dev-only-change-me-in-env-at-least-32-characters-long",
        )
