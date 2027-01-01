from app.models.audit_event import AuditEvent


def _register_and_login(
    client,
    *,
    email: str,
    full_name: str,
    role: str,
    org_name: str,
    org_code: str,
    password: str = "StrongPass123!",
):
    reg_res = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": full_name,
            "email": email,
            "password": password,
            "role": role,
            "organization_name": org_name,
            "organization_code": org_code,
            "organization_country": "India",
        },
    )
    assert reg_res.status_code == 201, reg_res.text
    user_data = reg_res.json()
    assert "password_hash" not in user_data

    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert login_res.status_code == 200, login_res.text
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    return user_data, headers


def _create_sample_shipment(client, mfg_headers):
    res = client.post(
        "/api/v1/shipments",
        headers=mfg_headers,
        json={
            "product_name": "Vaccine Batch A12",
            "product_description": "Cold chain vials",
            "category": "Pharmaceuticals",
            "quantity": 500,
            "weight_kg": 42.5,
            "origin": "Hyderabad, India",
            "destination": "Hamburg, Germany",
            "seal_id": "SEAL-88412",
        },
    )
    assert res.status_code == 201, res.text
    return res.json()


def test_01_registration(client):
    user, _ = _register_and_login(
        client,
        email="mfg@example.com",
        full_name="Elena Vance",
        role="MANUFACTURER",
        org_name="Apex Pharma Labs",
        org_code="APEX-MFG",
    )
    assert user["email"] == "mfg@example.com"
    assert user["role"] == "MANUFACTURER"
    assert user["organization"]["code"] == "APEX-MFG"


def test_02_login(client):
    _register_and_login(
        client,
        email="login@example.com",
        full_name="Arjun Mehta",
        role="EXPORTER",
        org_name="Meridian Export",
        org_code="MRD-EXP",
    )
    bad = client.post(
        "/api/v1/auth/login",
        json={"email": "login@example.com", "password": "WrongPassword!"},
    )
    assert bad.status_code == 401


def test_03_unauthorized_access(client):
    res = client.get("/api/v1/shipments")
    assert res.status_code == 401

    bad_token = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": "Bearer invalid.jwt.token"},
    )
    assert bad_token.status_code == 401


def test_04_shipment_creation(client):
    mfg, mfg_headers = _register_and_login(
        client,
        email="mfg2@example.com",
        full_name="Elena Vance",
        role="MANUFACTURER",
        org_name="Apex Pharma",
        org_code="APEX-2",
    )
    shipment = _create_sample_shipment(client, mfg_headers)
    assert shipment["shipment_code"].startswith("STL-")
    assert shipment["current_custodian_org"]["id"] == mfg["organization"]["id"]
    assert shipment["status"] == "CREATED"

    # Non-manufacturer cannot create shipment
    _, exp_headers = _register_and_login(
        client,
        email="exp@example.com",
        full_name="Arjun",
        role="EXPORTER",
        org_name="Export Co",
        org_code="EXP-1",
    )
    denied = client.post(
        "/api/v1/shipments",
        headers=exp_headers,
        json={
            "product_name": "Unauthorized Batch",
            "quantity": 10,
            "weight_kg": 1.0,
            "origin": "Mumbai",
            "destination": "Rotterdam",
            "seal_id": "SEAL-1",
        },
    )
    assert denied.status_code == 403


def test_05_transfer_request(client):
    mfg, mfg_headers = _register_and_login(
        client,
        email="mfg3@example.com",
        full_name="Elena",
        role="MANUFACTURER",
        org_name="Apex 3",
        org_code="APEX-3",
    )
    exp, _ = _register_and_login(
        client,
        email="exp3@example.com",
        full_name="Arjun",
        role="EXPORTER",
        org_name="Meridian 3",
        org_code="MRD-3",
    )
    shipment = _create_sample_shipment(client, mfg_headers)

    trf_res = client.post(
        f"/api/v1/custody/shipments/{shipment['id']}/transfers",
        headers=mfg_headers,
        json={"to_org_id": exp["organization"]["id"], "handover_location": "Mumbai Port"},
    )
    assert trf_res.status_code == 201, trf_res.text
    assert trf_res.json()["status"] == "PENDING"

    # Custody MUST still belong to manufacturer before acceptance
    chk = client.get(f"/api/v1/shipments/{shipment['id']}", headers=mfg_headers).json()
    assert chk["current_custodian_org"]["id"] == mfg["organization"]["id"]
    assert chk["status"] == "PENDING_HANDOVER"


def test_06_accepted_transfer(client):
    _, mfg_headers = _register_and_login(
        client,
        email="mfg4@example.com",
        full_name="Elena",
        role="MANUFACTURER",
        org_name="Apex 4",
        org_code="APEX-4",
    )
    exp, exp_headers = _register_and_login(
        client,
        email="exp4@example.com",
        full_name="Arjun",
        role="EXPORTER",
        org_name="Meridian 4",
        org_code="MRD-4",
    )
    shipment = _create_sample_shipment(client, mfg_headers)
    trf = client.post(
        f"/api/v1/custody/shipments/{shipment['id']}/transfers",
        headers=mfg_headers,
        json={"to_org_id": exp["organization"]["id"]},
    ).json()

    accept = client.post(
        f"/api/v1/custody/transfers/{trf['id']}/accept",
        headers=exp_headers,
        json={"response_notes": "Seal intact"},
    )
    assert accept.status_code == 200, accept.text
    assert accept.json()["status"] == "ACCEPTED"

    chk = client.get(f"/api/v1/shipments/{shipment['id']}", headers=exp_headers).json()
    assert chk["current_custodian_org"]["id"] == exp["organization"]["id"]
    assert chk["status"] == "IN_CUSTODY"


def test_07_rejected_transfer(client):
    mfg, mfg_headers = _register_and_login(
        client,
        email="mfg5@example.com",
        full_name="Elena",
        role="MANUFACTURER",
        org_name="Apex 5",
        org_code="APEX-5",
    )
    exp, exp_headers = _register_and_login(
        client,
        email="exp5@example.com",
        full_name="Arjun",
        role="EXPORTER",
        org_name="Meridian 5",
        org_code="MRD-5",
    )
    shipment = _create_sample_shipment(client, mfg_headers)
    trf = client.post(
        f"/api/v1/custody/shipments/{shipment['id']}/transfers",
        headers=mfg_headers,
        json={"to_org_id": exp["organization"]["id"]},
    ).json()

    reject = client.post(
        f"/api/v1/custody/transfers/{trf['id']}/reject",
        headers=exp_headers,
        json={"response_notes": "Damaged carton"},
    )
    assert reject.status_code == 200, reject.text
    assert reject.json()["status"] == "REJECTED"

    # Custody stays with manufacturer
    chk = client.get(f"/api/v1/shipments/{shipment['id']}", headers=mfg_headers).json()
    assert chk["current_custodian_org"]["id"] == mfg["organization"]["id"]


def test_08_quantity_mismatch(client):
    _, mfg_headers = _register_and_login(
        client,
        email="mfg6@example.com",
        full_name="Elena",
        role="MANUFACTURER",
        org_name="Apex 6",
        org_code="APEX-6",
    )
    _, cus_headers = _register_and_login(
        client,
        email="cus6@example.com",
        full_name="Hendrik",
        role="CUSTOMS_AUTHORITY",
        org_name="Rotterdam Customs",
        org_code="RTM-CUS6",
    )
    shipment = _create_sample_shipment(client, mfg_headers)

    insp = client.post(
        f"/api/v1/inspections/shipments/{shipment['id']}",
        headers=cus_headers,
        json={"observed_quantity": 480, "observed_seal": "SEAL-88412", "notes": "Short 20 vials"},
    )
    assert insp.status_code == 201, insp.text
    assert insp.json()["result"] == "QUANTITY_MISMATCH"


def test_09_seal_mismatch(client):
    _, mfg_headers = _register_and_login(
        client,
        email="mfg7@example.com",
        full_name="Elena",
        role="MANUFACTURER",
        org_name="Apex 7",
        org_code="APEX-7",
    )
    _, cus_headers = _register_and_login(
        client,
        email="cus7@example.com",
        full_name="Hendrik",
        role="CUSTOMS_AUTHORITY",
        org_name="Rotterdam Customs 7",
        org_code="RTM-CUS7",
    )
    shipment = _create_sample_shipment(client, mfg_headers)

    insp = client.post(
        f"/api/v1/inspections/shipments/{shipment['id']}",
        headers=cus_headers,
        json={"observed_quantity": 500, "observed_seal": "SEAL-TAMPERED", "notes": "Seal mismatch"},
    )
    assert insp.status_code == 201, insp.text
    assert insp.json()["result"] == "SEAL_MISMATCH"


def test_10_audit_hash_verification_and_tamper_detection(client, db_session):
    _, mfg_headers = _register_and_login(
        client,
        email="mfg8@example.com",
        full_name="Elena",
        role="MANUFACTURER",
        org_name="Apex 8",
        org_code="APEX-8",
    )
    exp, exp_headers = _register_and_login(
        client,
        email="exp8@example.com",
        full_name="Arjun",
        role="EXPORTER",
        org_name="Meridian 8",
        org_code="MRD-8",
    )
    shipment = _create_sample_shipment(client, mfg_headers)
    trf = client.post(
        f"/api/v1/custody/shipments/{shipment['id']}/transfers",
        headers=mfg_headers,
        json={"to_org_id": exp["organization"]["id"]},
    ).json()
    client.post(
        f"/api/v1/custody/transfers/{trf['id']}/accept",
        headers=exp_headers,
        json={"response_notes": "All good"},
    )

    # Verify clean chain
    valid_res = client.get(f"/api/v1/audit/shipments/{shipment['id']}/verify", headers=exp_headers)
    assert valid_res.status_code == 200
    assert valid_res.json()["is_valid"] is True
    assert valid_res.json()["total_events_checked"] == 3

    # Simulate direct DB tampering bypassing append-only API
    evt = (
        db_session.query(AuditEvent)
        .filter(AuditEvent.sequence_number == 2)
        .first()
    )
    evt.payload = {"tampered": True}
    db_session.commit()

    broken_res = client.get(f"/api/v1/audit/shipments/{shipment['id']}/verify", headers=exp_headers)
    assert broken_res.status_code == 200
    report = broken_res.json()
    assert report["is_valid"] is False
    assert report["first_invalid_sequence"] == 2
    assert report["expected_hash"] != report["stored_hash"]


def test_11_unauthorized_custody_modification(client):
    _, mfg_headers = _register_and_login(
        client,
        email="mfg9@example.com",
        full_name="Elena",
        role="MANUFACTURER",
        org_name="Apex 9",
        org_code="APEX-9",
    )
    exp, _ = _register_and_login(
        client,
        email="exp9@example.com",
        full_name="Arjun",
        role="EXPORTER",
        org_name="Meridian 9",
        org_code="MRD-9",
    )
    _, outsider_headers = _register_and_login(
        client,
        email="out9@example.com",
        full_name="Mallory",
        role="LOGISTICS_PARTNER",
        org_name="Outsider Logistics",
        org_code="OUT-9",
    )
    shipment = _create_sample_shipment(client, mfg_headers)

    # Outsider cannot initiate a transfer for another org's shipment
    bad_init = client.post(
        f"/api/v1/custody/shipments/{shipment['id']}/transfers",
        headers=outsider_headers,
        json={"to_org_id": exp["organization"]["id"]},
    )
    assert bad_init.status_code == 403

    trf = client.post(
        f"/api/v1/custody/shipments/{shipment['id']}/transfers",
        headers=mfg_headers,
        json={"to_org_id": exp["organization"]["id"]},
    ).json()

    # Outsider cannot accept a transfer intended for exporter
    bad_accept = client.post(
        f"/api/v1/custody/transfers/{trf['id']}/accept",
        headers=outsider_headers,
        json={},
    )
    assert bad_accept.status_code == 403


def test_12_duplicate_transfer_acceptance(client):
    _, mfg_headers = _register_and_login(
        client,
        email="mfg10@example.com",
        full_name="Elena",
        role="MANUFACTURER",
        org_name="Apex 10",
        org_code="APEX-10",
    )
    exp, exp_headers = _register_and_login(
        client,
        email="exp10@example.com",
        full_name="Arjun",
        role="EXPORTER",
        org_name="Meridian 10",
        org_code="MRD-10",
    )
    shipment = _create_sample_shipment(client, mfg_headers)
    trf = client.post(
        f"/api/v1/custody/shipments/{shipment['id']}/transfers",
        headers=mfg_headers,
        json={"to_org_id": exp["organization"]["id"]},
    ).json()

    first = client.post(
        f"/api/v1/custody/transfers/{trf['id']}/accept",
        headers=exp_headers,
        json={},
    )
    assert first.status_code == 200

    second = client.post(
        f"/api/v1/custody/transfers/{trf['id']}/accept",
        headers=exp_headers,
        json={},
    )
    assert second.status_code == 409
