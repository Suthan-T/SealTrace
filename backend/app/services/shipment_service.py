import io
import secrets
import uuid
from datetime import datetime, timezone

import qrcode
from fastapi import HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.custody_transfer import CustodyTransfer
from app.models.enums import AuditEventType, OrgRole, ShipmentStatus
from app.models.shipment import Shipment
from app.models.user import User
from app.schemas import ShipmentCreate
from app.services.audit_service import append_audit_event


def _generate_shipment_code(db: Session) -> str:
    year = datetime.now(timezone.utc).year
    count = db.execute(select(func.count(Shipment.id))).scalar_one() or 0
    candidate = f"STL-{year}-{count + 1:04d}"
    while (
        db.execute(
            select(Shipment.id).where(Shipment.shipment_code == candidate)
        ).scalar_one_or_none()
        is not None
    ):
        count += 1
        candidate = f"STL-{year}-{count + 1:04d}"
    return candidate


def create_shipment(db: Session, payload: ShipmentCreate, actor: User) -> Shipment:
    """Create a shipment with server-assigned custodian (actor's org) and genesis audit event."""
    if actor.role != OrgRole.MANUFACTURER.value:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Manufacturer accounts can create new shipments.",
        )

    shipment_code = _generate_shipment_code(db)
    public_token = secrets.token_urlsafe(18)

    shipment = Shipment(
        shipment_code=shipment_code,
        public_token=public_token,
        product_name=payload.product_name.strip(),
        product_description=payload.product_description.strip()
        if payload.product_description
        else None,
        category=payload.category.strip(),
        quantity=payload.quantity,
        weight_kg=payload.weight_kg,
        origin=payload.origin.strip(),
        destination=payload.destination.strip(),
        seal_id=payload.seal_id.strip(),
        status=ShipmentStatus.CREATED.value,
        origin_org_id=actor.organization_id,
        current_custodian_org_id=actor.organization_id,
        created_by_user_id=actor.id,
        version=1,
    )
    db.add(shipment)
    db.flush()

    append_audit_event(
        db,
        shipment_id=shipment.id,
        event_type=AuditEventType.SHIPMENT_CREATED,
        actor=actor,
        payload={
            "shipment_code": shipment.shipment_code,
            "product_name": shipment.product_name,
            "quantity": shipment.quantity,
            "weight_kg": shipment.weight_kg,
            "origin": shipment.origin,
            "destination": shipment.destination,
            "seal_id": shipment.seal_id,
            "origin_org_id": str(actor.organization_id),
        },
    )
    db.commit()
    db.refresh(shipment)
    return shipment


def list_accessible_shipments(
    db: Session,
    actor: User,
    status_filter: str | None = None,
    query: str | None = None,
) -> list[Shipment]:
    stmt = select(Shipment)
    if actor.role != OrgRole.CUSTOMS_AUTHORITY.value:
        transfer_subq = select(CustodyTransfer.shipment_id).where(
            or_(
                CustodyTransfer.from_org_id == actor.organization_id,
                CustodyTransfer.to_org_id == actor.organization_id,
            )
        )
        stmt = stmt.where(
            or_(
                Shipment.origin_org_id == actor.organization_id,
                Shipment.current_custodian_org_id == actor.organization_id,
                Shipment.id.in_(transfer_subq),
            )
        )

    if status_filter:
        stmt = stmt.where(Shipment.status == status_filter)
    if query and query.strip():
        like = f"%{query.strip()}%"
        stmt = stmt.where(
            or_(
                Shipment.shipment_code.ilike(like),
                Shipment.product_name.ilike(like),
                Shipment.seal_id.ilike(like),
            )
        )

    stmt = stmt.order_by(Shipment.created_at.desc())
    return list(db.execute(stmt).scalars().all())


def assert_can_view_shipment(db: Session, shipment: Shipment, actor: User) -> None:
    if actor.role == OrgRole.CUSTOMS_AUTHORITY.value:
        return
    if (
        shipment.origin_org_id == actor.organization_id
        or shipment.current_custodian_org_id == actor.organization_id
    ):
        return
    participated = db.execute(
        select(CustodyTransfer.id)
        .where(
            CustodyTransfer.shipment_id == shipment.id,
            or_(
                CustodyTransfer.from_org_id == actor.organization_id,
                CustodyTransfer.to_org_id == actor.organization_id,
            ),
        )
        .limit(1)
    ).scalar_one_or_none()
    if participated is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to access this shipment.",
        )


def generate_qr_png(public_token: str) -> bytes:
    settings = get_settings()
    verify_url = f"{settings.PUBLIC_APP_URL.rstrip('/')}/verify/{public_token}"
    qr = qrcode.QRCode(box_size=8, border=2)
    qr.add_data(verify_url)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#0B1220", back_color="white")
    buffer = io.BytesIO()
    img.save(buffer, format="PNG")
    return buffer.getvalue()


def get_shipment_or_404(db: Session, shipment_id: uuid.UUID) -> Shipment:
    shipment = db.get(Shipment, shipment_id)
    if shipment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Shipment not found.",
        )
    return shipment
