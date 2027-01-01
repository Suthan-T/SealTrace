import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.audit_event import AuditEvent
from app.models.user import User
from app.repositories import list_audit_events
from app.schemas import AuditEventOut, IntegrityReport
from app.security.dependencies import get_current_user
from app.services.audit_service import verify_shipment_audit_chain
from app.services.shipment_service import (
    assert_can_view_shipment,
    get_shipment_or_404,
    list_accessible_shipments,
)

router = APIRouter(prefix="/audit", tags=["Audit Trail"])


@router.get("/recent", response_model=list[AuditEventOut])
def get_recent_audit_events(
    limit: int = Query(default=25, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shipments = list_accessible_shipments(db, current_user)
    if not shipments:
        return []
    shipment_ids = [s.id for s in shipments]
    stmt = (
        select(AuditEvent)
        .where(AuditEvent.shipment_id.in_(shipment_ids))
        .order_by(AuditEvent.event_timestamp.desc())
        .limit(limit)
    )
    return list(db.execute(stmt).scalars().all())


@router.get("/shipments/{shipment_id}/events", response_model=list[AuditEventOut])
def get_shipment_audit_events(
    shipment_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Append-only read endpoint. No UPDATE or DELETE routes are exposed."""
    shipment = get_shipment_or_404(db, shipment_id)
    assert_can_view_shipment(db, shipment, current_user)
    return list_audit_events(db, shipment.id)


@router.get("/shipments/{shipment_id}/verify", response_model=IntegrityReport)
def verify_shipment_chain(
    shipment_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shipment = get_shipment_or_404(db, shipment_id)
    assert_can_view_shipment(db, shipment, current_user)
    return verify_shipment_audit_chain(db, shipment)
