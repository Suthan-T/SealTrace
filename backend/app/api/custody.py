import uuid

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.custody_transfer import CustodyTransfer
from app.models.enums import TransferStatus
from app.models.user import User
from app.schemas import TransferDecision, TransferOut, TransferRequestCreate
from app.security.dependencies import get_current_user
from app.services.custody_service import (
    accept_transfer,
    reject_transfer,
    request_transfer,
)
from app.services.shipment_service import assert_can_view_shipment, get_shipment_or_404

router = APIRouter(prefix="/custody", tags=["Custody Transfers"])


@router.post(
    "/shipments/{shipment_id}/transfers",
    response_model=TransferOut,
    status_code=status.HTTP_201_CREATED,
)
def initiate_transfer(
    shipment_id: uuid.UUID,
    payload: TransferRequestCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return request_transfer(db, shipment_id, payload, current_user)


@router.get("/pending", response_model=list[TransferOut])
def list_pending_transfers(
    direction: str = Query(default="incoming", pattern="^(incoming|outgoing)$"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(CustodyTransfer).where(
        CustodyTransfer.status == TransferStatus.PENDING.value
    )
    if direction == "incoming":
        stmt = stmt.where(CustodyTransfer.to_org_id == current_user.organization_id)
    else:
        stmt = stmt.where(CustodyTransfer.from_org_id == current_user.organization_id)
    stmt = stmt.order_by(CustodyTransfer.created_at.desc())
    return list(db.execute(stmt).scalars().all())


@router.get("/shipments/{shipment_id}/transfers", response_model=list[TransferOut])
def list_shipment_transfers(
    shipment_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shipment = get_shipment_or_404(db, shipment_id)
    assert_can_view_shipment(db, shipment, current_user)
    stmt = (
        select(CustodyTransfer)
        .where(CustodyTransfer.shipment_id == shipment.id)
        .order_by(CustodyTransfer.created_at.desc())
    )
    return list(db.execute(stmt).scalars().all())


@router.post("/transfers/{transfer_id}/accept", response_model=TransferOut)
def accept_transfer_endpoint(
    transfer_id: uuid.UUID,
    payload: TransferDecision,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return accept_transfer(db, transfer_id, payload, current_user)


@router.post("/transfers/{transfer_id}/reject", response_model=TransferOut)
def reject_transfer_endpoint(
    transfer_id: uuid.UUID,
    payload: TransferDecision,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return reject_transfer(db, transfer_id, payload, current_user)
