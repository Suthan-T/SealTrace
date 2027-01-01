from collections import Counter

from fastapi import APIRouter, Depends
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.audit_event import AuditEvent
from app.models.custody_transfer import CustodyTransfer
from app.models.enums import OrgRole, ShipmentStatus, TransferStatus
from app.models.shipment import Shipment
from app.models.user import User
from app.security.dependencies import get_current_user
from app.services.shipment_service import list_accessible_shipments

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/summary")
def get_dashboard_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shipments = list_accessible_shipments(db, current_user)
    shipment_ids = [s.id for s in shipments]

    status_counts = Counter(s.status for s in shipments)
    role_counts = Counter(s.current_custodian_org.org_type for s in shipments)

    pending_stmt = select(CustodyTransfer).where(
        CustodyTransfer.status == TransferStatus.PENDING.value
    )
    if current_user.role != OrgRole.CUSTOMS_AUTHORITY.value:
        pending_stmt = pending_stmt.where(
            or_(
                CustodyTransfer.to_org_id == current_user.organization_id,
                CustodyTransfer.from_org_id == current_user.organization_id,
            )
        )
    pending_transfers = len(list(db.execute(pending_stmt).scalars().all()))

    recent_events: list[dict] = []
    if shipment_ids:
        events_stmt = (
            select(AuditEvent)
            .where(AuditEvent.shipment_id.in_(shipment_ids))
            .order_by(AuditEvent.event_timestamp.desc())
            .limit(8)
        )
        code_map = {s.id: s.shipment_code for s in shipments}
        for e in db.execute(events_stmt).scalars().all():
            recent_events.append(
                {
                    "id": str(e.id),
                    "shipment_id": str(e.shipment_id),
                    "shipment_code": code_map.get(e.shipment_id, ""),
                    "sequence_number": e.sequence_number,
                    "event_type": e.event_type,
                    "actor_user_id": str(e.actor_user_id),
                    "actor_org_id": str(e.actor_org_id),
                    "actor_role": e.actor_role,
                    "event_timestamp": e.event_timestamp.isoformat(),
                    "payload": e.payload,
                    "previous_hash": e.previous_hash,
                    "event_hash": e.event_hash,
                }
            )

    delivered = status_counts.get(ShipmentStatus.DELIVERED.value, 0)
    flagged = status_counts.get(ShipmentStatus.FLAGGED.value, 0)
    active = sum(
        status_counts.get(st, 0)
        for st in (
            ShipmentStatus.CREATED.value,
            ShipmentStatus.IN_CUSTODY.value,
            ShipmentStatus.PENDING_HANDOVER.value,
        )
    )

    return {
        "total_shipments": len(shipments),
        "active_shipments": active,
        "delivered_shipments": delivered,
        "pending_transfers": pending_transfers,
        "flagged_shipments": flagged,
        "shipments_by_status": [
            {"status": ShipmentStatus.CREATED.value, "label": "Created", "count": status_counts.get(ShipmentStatus.CREATED.value, 0)},
            {"status": ShipmentStatus.IN_CUSTODY.value, "label": "In Custody", "count": status_counts.get(ShipmentStatus.IN_CUSTODY.value, 0)},
            {"status": ShipmentStatus.PENDING_HANDOVER.value, "label": "Pending", "count": status_counts.get(ShipmentStatus.PENDING_HANDOVER.value, 0)},
            {"status": ShipmentStatus.DELIVERED.value, "label": "Delivered", "count": delivered},
            {"status": ShipmentStatus.FLAGGED.value, "label": "Flagged", "count": flagged},
        ],
        "custody_by_role": [
            {"role": role.replace("_", " ").title(), "count": count}
            for role, count in role_counts.items()
        ],
        "recent_events": recent_events,
    }
