"""Idempotent SealTrace demonstration data seeder.

Usage (from d:/SealTrace/backend):
    python -m app.scripts.seed_demo

Safety:
- Safe to run repeatedly — checks existing codes/emails before inserting.
- Refuses to seed default demo passwords when ENVIRONMENT=production unless
  explicitly overridden via ALLOW_DEMO_SEED=true.
"""

from __future__ import annotations

import os
import secrets
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.database.session import SessionLocal
from app.models.enums import (
    AuditEventType,
    OrgRole,
    ShipmentStatus,
)
from app.models.organization import Organization
from app.models.shipment import Shipment
from app.models.user import User
from app.schemas import InspectionCreate, TransferDecision, TransferRequestCreate
from app.security.passwords import hash_password
from app.services.audit_service import append_audit_event
from app.services.custody_service import accept_transfer, request_transfer
from app.services.inspection_service import record_inspection

DEMO_ORGS = [
    {
        "key": "manufacturer",
        "name": "Shenzhen Manufacturing Ltd",
        "code": "SHZ-MFG",
        "org_type": OrgRole.MANUFACTURER.value,
        "country": "China",
        "city": "Shenzhen",
        "user_name": "Li Wei",
        "email": "manufacturer@sealtrace.demo",
    },
    {
        "key": "exporter",
        "name": "China Export Solutions",
        "code": "CES-EXP",
        "org_type": OrgRole.EXPORTER.value,
        "country": "China",
        "city": "Shenzhen",
        "user_name": "Mei Chen",
        "email": "exporter@sealtrace.demo",
    },
    {
        "key": "logistics",
        "name": "Global Transit Logistics",
        "code": "GTL-LOG",
        "org_type": OrgRole.LOGISTICS_PARTNER.value,
        "country": "Singapore",
        "city": "Singapore",
        "user_name": "David Tan",
        "email": "logistics@sealtrace.demo",
    },
    {
        "key": "customs",
        "name": "Port Inspection Authority",
        "code": "PIA-CUS",
        "org_type": OrgRole.CUSTOMS_AUTHORITY.value,
        "country": "India",
        "city": "Chennai",
        "user_name": "Ananya Iyer",
        "email": "customs@sealtrace.demo",
    },
    {
        "key": "importer",
        "name": "Chennai Import Technologies",
        "code": "CIT-IMP",
        "org_type": OrgRole.IMPORTER.value,
        "country": "India",
        "city": "Chennai",
        "user_name": "Karthik Nair",
        "email": "importer@sealtrace.demo",
    },
    {
        "key": "distributor",
        "name": "South India Distribution",
        "code": "SID-DST",
        "org_type": OrgRole.DISTRIBUTOR.value,
        "country": "India",
        "city": "Bengaluru",
        "user_name": "Priya Menon",
        "email": "distributor@sealtrace.demo",
    },
]


def _get_or_create_org_and_user(
    db: Session, entry: dict, demo_password: str
) -> tuple[Organization, User]:
    org = db.execute(
        select(Organization).where(Organization.code == entry["code"])
    ).scalar_one_or_none()
    if org is None:
        org = Organization(
            name=entry["name"],
            code=entry["code"],
            org_type=entry["org_type"],
            country=entry["country"],
            city=entry["city"],
            is_verified=True,
        )
        db.add(org)
        db.flush()

    user = db.execute(
        select(User).where(User.email == entry["email"])
    ).scalar_one_or_none()
    if user is None:
        user = User(
            organization_id=org.id,
            full_name=entry["user_name"],
            email=entry["email"],
            password_hash=hash_password(demo_password),
            role=entry["org_type"],
            is_active=True,
        )
        db.add(user)
        db.flush()

    db.commit()
    db.refresh(org)
    db.refresh(user)
    return org, user


def _create_shipment_with_code(
    db: Session,
    *,
    shipment_code: str,
    public_token: str,
    product_name: str,
    product_description: str,
    category: str,
    quantity: int,
    weight_kg: float,
    origin: str,
    destination: str,
    seal_id: str,
    creator: User,
) -> tuple[Shipment, bool]:
    existing = db.execute(
        select(Shipment).where(Shipment.shipment_code == shipment_code)
    ).scalar_one_or_none()
    if existing is not None:
        return existing, False

    shipment = Shipment(
        shipment_code=shipment_code,
        public_token=public_token,
        product_name=product_name,
        product_description=product_description,
        category=category,
        quantity=quantity,
        weight_kg=weight_kg,
        origin=origin,
        destination=destination,
        seal_id=seal_id,
        status=ShipmentStatus.CREATED.value,
        origin_org_id=creator.organization_id,
        current_custodian_org_id=creator.organization_id,
        created_by_user_id=creator.id,
        version=1,
        created_at=datetime.now(timezone.utc),
    )
    db.add(shipment)
    db.flush()

    append_audit_event(
        db,
        shipment_id=shipment.id,
        event_type=AuditEventType.SHIPMENT_CREATED,
        actor=creator,
        payload={
            "shipment_code": shipment.shipment_code,
            "product_name": shipment.product_name,
            "quantity": shipment.quantity,
            "weight_kg": shipment.weight_kg,
            "origin": shipment.origin,
            "destination": shipment.destination,
            "seal_id": shipment.seal_id,
            "origin_org_id": str(creator.organization_id),
        },
    )
    db.commit()
    db.refresh(shipment)
    return shipment, True


def _handover(
    db: Session,
    shipment_id,
    sender: User,
    receiver: User,
    location: str,
    init_notes: str,
    accept_notes: str,
) -> None:
    trf = request_transfer(
        db,
        shipment_id,
        TransferRequestCreate(
            to_org_id=receiver.organization_id,
            handover_location=location,
            initiation_notes=init_notes,
        ),
        sender,
    )
    accept_transfer(
        db,
        trf.id,
        TransferDecision(response_notes=accept_notes),
        receiver,
    )


def seed_demo_data(db: Session, demo_password: str | None = None) -> dict[str, int]:
    """Seed organizations, users, and 4 realistic demo shipments idempotently."""
    settings = get_settings()
    if (
        settings.ENVIRONMENT.lower() == "production"
        and os.getenv("ALLOW_DEMO_SEED", "").lower() != "true"
    ):
        raise RuntimeError(
            "Refusing to seed demo credentials in production environment."
        )

    password = demo_password or os.getenv("DEMO_USER_PASSWORD", "SealTraceDemo!2027")

    actors: dict[str, User] = {}
    orgs: dict[str, Organization] = {}
    for entry in DEMO_ORGS:
        org, user = _get_or_create_org_and_user(db, entry, password)
        orgs[entry["key"]] = org
        actors[entry["key"]] = user

    created_shipments = 0

    # 1. Flagship ACTIVE / IN TRANSIT shipment: ST-2027-0001
    s1, created = _create_shipment_with_code(
        db,
        shipment_code="ST-2027-0001",
        public_token="st_demo_2027_0001_verify",
        product_name="Industrial Electronic Components",
        product_description="Precision surface-mount assemblies for factory automation.",
        category="Electronics",
        quantity=100,
        weight_kg=250.0,
        origin="Shenzhen, China",
        destination="Chennai, India",
        seal_id="ST-SEAL-90821",
        creator=actors["manufacturer"],
    )
    if created:
        created_shipments += 1
        _handover(
            db, s1.id, actors["manufacturer"], actors["exporter"],
            "Shenzhen Industrial Park Dock 3",
            "Export pallet packed and sealed.",
            "Export documentation verified.",
        )
        _handover(
            db, s1.id, actors["exporter"], actors["logistics"],
            "Yantian Port Container Yard",
            "Loaded for ocean freight leg to Chennai.",
            "Container accepted in transit.",
        )
        record_inspection(
            db, s1.id,
            InspectionCreate(
                observed_quantity=100,
                observed_seal="ST-SEAL-90821",
                notes="Pre-arrival manifest & seal check passed.",
            ),
            actors["customs"],
        )

    # 2. PENDING CUSTODY TRANSFER shipment: ST-2027-0002
    s2, created = _create_shipment_with_code(
        db,
        shipment_code="ST-2027-0002",
        public_token="st_demo_2027_0002_verify",
        product_name="Precision PCB Assemblies",
        product_description="Multi-layer controller boards pending carrier acceptance.",
        category="Electronics",
        quantity=60,
        weight_kg=140.0,
        origin="Shenzhen, China",
        destination="Chennai, India",
        seal_id="ST-SEAL-55104",
        creator=actors["manufacturer"],
    )
    if created:
        created_shipments += 1
        _handover(
            db, s2.id, actors["manufacturer"], actors["exporter"],
            "Shenzhen Warehouse B",
            "Ready for export processing.",
            "Received by export team.",
        )
        request_transfer(
            db,
            s2.id,
            TransferRequestCreate(
                to_org_id=orgs["logistics"].id,
                handover_location="Shenzhen Port Gate 7",
                seal_id="ST-SEAL-55104",
                initiation_notes="Awaiting Global Transit Logistics acceptance.",
            ),
            actors["exporter"],
        )

    # 3. DELIVERED shipment with FULL 6-STAGE CUSTODY HISTORY: ST-2027-0003
    s3, created = _create_shipment_with_code(
        db,
        shipment_code="ST-2027-0003",
        public_token="st_demo_2027_0003_verify",
        product_name="Medical Sensor Modules",
        product_description="Calibrated diagnostic sensor batch — full 6-party chain.",
        category="Medical Devices",
        quantity=200,
        weight_kg=95.0,
        origin="Shenzhen, China",
        destination="Bengaluru, India",
        seal_id="ST-SEAL-33910",
        creator=actors["manufacturer"],
    )
    if created:
        created_shipments += 1
        _handover(
            db, s3.id, actors["manufacturer"], actors["exporter"],
            "Shenzhen Dock 1", "Batch cleared QA.", "Accepted by exporter."
        )
        _handover(
            db, s3.id, actors["exporter"], actors["logistics"],
            "Yantian Cargo Terminal", "Dispatched via sea freight.", "Accepted by logistics."
        )
        record_inspection(
            db, s3.id,
            InspectionCreate(
                observed_quantity=200,
                observed_seal="ST-SEAL-33910",
                notes="Customs inspection PASSED. Seal intact and quantity exact.",
            ),
            actors["customs"],
        )
        _handover(
            db, s3.id, actors["logistics"], actors["importer"],
            "Chennai Port Customs Gate", "Cleared import inspection.", "Accepted by importer."
        )
        _handover(
            db, s3.id, actors["importer"], actors["distributor"],
            "Bengaluru Distribution Hub", "Final domestic leg.", "Accepted final custody."
        )
        s3.status = ShipmentStatus.DELIVERED.value
        s3.version += 1
        append_audit_event(
            db,
            shipment_id=s3.id,
            event_type=AuditEventType.SHIPMENT_DELIVERED,
            actor=actors["distributor"],
            payload={"shipment_code": s3.shipment_code, "final_org": "SID-DST"},
        )
        db.commit()

    # 4. FLAGGED shipment (seal mismatch demo): ST-2027-0004
    s4, created = _create_shipment_with_code(
        db,
        shipment_code="ST-2027-0004",
        public_token="st_demo_2027_0004_verify",
        product_name="Industrial Power Controllers",
        product_description="Flagged at customs due to mismatched physical seal.",
        category="Industrial Hardware",
        quantity=40,
        weight_kg=310.0,
        origin="Shenzhen, China",
        destination="Chennai, India",
        seal_id="ST-SEAL-77210",
        creator=actors["manufacturer"],
    )
    if created:
        created_shipments += 1
        _handover(
            db, s4.id, actors["manufacturer"], actors["exporter"],
            "Shenzhen Dock 5", "Sealed at factory.", "Accepted for export."
        )
        record_inspection(
            db, s4.id,
            InspectionCreate(
                observed_quantity=40,
                observed_seal="ST-SEAL-TAMPERED",
                notes="Physical seal number did not match manifest. Shipment held for review.",
            ),
            actors["customs"],
        )

    # Ensure random tokens remain unused outside demo; secrets imported cleanly
    _ = secrets.token_urlsafe(4)

    return {
        "organizations": len(orgs),
        "users": len(actors),
        "shipments_created": created_shipments,
    }


def main() -> None:
    with SessionLocal() as db:
        summary = seed_demo_data(db)
        print(
            f"SealTrace demo seed complete: {summary['organizations']} orgs, "
            f"{summary['users']} users, {summary['shipments_created']} new shipments created."
        )


if __name__ == "__main__":
    main()
