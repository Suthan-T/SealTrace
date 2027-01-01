import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.enums import AuditEventType, OrgRole, ShipmentStatus
from app.models.user import User
from app.repositories import get_shipment_for_update
from app.schemas import ShipmentCreate, ShipmentOut
from app.security.dependencies import get_current_user
from app.services.audit_service import append_audit_event
from app.services.shipment_service import (
    assert_can_view_shipment,
    create_shipment,
    generate_qr_png,
    get_shipment_or_404,
    list_accessible_shipments,
)

router = APIRouter(prefix="/shipments", tags=["Shipments"])


@router.post("", response_model=ShipmentOut, status_code=status.HTTP_201_CREATED)
def create_new_shipment(
    payload: ShipmentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return create_shipment(db, payload, current_user)


@router.get("", response_model=list[ShipmentOut])
def list_shipments(
    status_filter: str | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list_accessible_shipments(db, current_user, status_filter=status_filter, query=q)


@router.get("/{shipment_id}", response_model=ShipmentOut)
def get_shipment(
    shipment_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shipment = get_shipment_or_404(db, shipment_id)
    assert_can_view_shipment(db, shipment, current_user)
    return shipment


@router.get("/{shipment_id}/qr")
def get_shipment_qr(
    shipment_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shipment = get_shipment_or_404(db, shipment_id)
    assert_can_view_shipment(db, shipment, current_user)
    png_bytes = generate_qr_png(shipment.public_token)
    return Response(content=png_bytes, media_type="image/png")


@router.post("/{shipment_id}/deliver", response_model=ShipmentOut)
def mark_shipment_delivered(
    shipment_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shipment = get_shipment_for_update(db, shipment_id)
    if shipment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Shipment not found."
        )
    if (
        current_user.role != OrgRole.DISTRIBUTOR.value
        or shipment.current_custodian_org_id != current_user.organization_id
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the holding Distributor can mark a shipment delivered.",
        )

    if shipment.status != ShipmentStatus.IN_CUSTODY.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Shipment cannot be marked delivered from status {shipment.status}.",
        )

    shipment.status = ShipmentStatus.DELIVERED.value
    shipment.version += 1
    append_audit_event(
        db,
        shipment_id=shipment.id,
        event_type=AuditEventType.SHIPMENT_DELIVERED,
        actor=current_user,
        payload={"shipment_code": shipment.shipment_code},
    )
    db.commit()
    db.refresh(shipment)
    return shipment
