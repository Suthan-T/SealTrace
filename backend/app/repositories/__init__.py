import uuid
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.audit_event import AuditEvent
from app.models.custody_transfer import CustodyTransfer
from app.models.inspection import Inspection
from app.models.organization import Organization
from app.models.shipment import Shipment
from app.models.user import User


def get_shipment_for_update(db: Session, shipment_id: uuid.UUID) -> Shipment | None:
    """Lock the shipment row FOR UPDATE to serialize concurrent custody mutations."""
    stmt = select(Shipment).where(Shipment.id == shipment_id)
    if db.bind is not None and db.bind.dialect.name == "postgresql":
        stmt = stmt.with_for_update()
    return db.execute(stmt).scalar_one_or_none()


def get_transfer_for_update(
    db: Session, transfer_id: uuid.UUID
) -> CustodyTransfer | None:
    """Lock the custody transfer row FOR UPDATE to prevent duplicate accept/reject."""
    stmt = select(CustodyTransfer).where(CustodyTransfer.id == transfer_id)
    if db.bind is not None and db.bind.dialect.name == "postgresql":
        stmt = stmt.with_for_update()
    return db.execute(stmt).scalar_one_or_none()


def get_last_audit_event(db: Session, shipment_id: uuid.UUID) -> AuditEvent | None:
    stmt = (
        select(AuditEvent)
        .where(AuditEvent.shipment_id == shipment_id)
        .order_by(AuditEvent.sequence_number.desc())
        .limit(1)
    )
    return db.execute(stmt).scalar_one_or_none()


def list_audit_events(db: Session, shipment_id: uuid.UUID) -> list[AuditEvent]:
    stmt = (
        select(AuditEvent)
        .where(AuditEvent.shipment_id == shipment_id)
        .order_by(AuditEvent.sequence_number.asc())
    )
    return list(db.execute(stmt).scalars().all())


def get_user_by_email(db: Session, email: str) -> User | None:
    return db.execute(
        select(User).where(User.email == email.lower().strip())
    ).scalar_one_or_none()


def get_org_by_code(db: Session, code: str) -> Organization | None:
    return db.execute(
        select(Organization).where(Organization.code == code.upper().strip())
    ).scalar_one_or_none()


def get_latest_inspection(db: Session, shipment_id: uuid.UUID) -> Inspection | None:
    stmt = (
        select(Inspection)
        .where(Inspection.shipment_id == shipment_id)
        .order_by(Inspection.inspected_at.desc())
        .limit(1)
    )
    return db.execute(stmt).scalar_one_or_none()
