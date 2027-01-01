import uuid
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.custody_transfer import CustodyTransfer
from app.models.enums import (
    AuditEventType,
    InspectionResult,
    ShipmentStatus,
    TransferStatus,
)
from app.models.organization import Organization
from app.models.user import User
from app.repositories import (
    get_latest_inspection,
    get_shipment_for_update,
    get_transfer_for_update,
)
from app.schemas import TransferDecision, TransferRequestCreate
from app.services.audit_service import append_audit_event


def request_transfer(
    db: Session,
    shipment_id: uuid.UUID,
    payload: TransferRequestCreate,
    actor: User,
) -> CustodyTransfer:
    """Create a pending custody transfer request. Custody does NOT change yet."""
    shipment = get_shipment_for_update(db, shipment_id)
    if shipment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Shipment not found.",
        )

    if shipment.current_custodian_org_id != actor.organization_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the current custodian organization can initiate a transfer.",
        )

    if shipment.status == ShipmentStatus.DELIVERED.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot transfer custody of a shipment that is already delivered.",
        )

    if payload.to_org_id == actor.organization_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot transfer custody to the same organization.",
        )

    target_org = db.get(Organization, payload.to_org_id)
    if target_org is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Intended recipient organization not found.",
        )

    existing_pending = db.execute(
        select(CustodyTransfer.id).where(
            CustodyTransfer.shipment_id == shipment.id,
            CustodyTransfer.status == TransferStatus.PENDING.value,
        )
    ).scalar_one_or_none()
    if existing_pending is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A pending custody transfer already exists for this shipment.",
        )

    transfer = CustodyTransfer(
        shipment_id=shipment.id,
        from_org_id=actor.organization_id,
        to_org_id=target_org.id,
        initiated_by_user_id=actor.id,
        status=TransferStatus.PENDING.value,
        handover_location=payload.handover_location.strip()
        if payload.handover_location
        else None,
        seal_id=(payload.seal_id or shipment.seal_id).strip(),
        initiation_notes=payload.initiation_notes.strip()
        if payload.initiation_notes
        else None,
    )
    shipment.status = ShipmentStatus.PENDING_HANDOVER.value
    shipment.version += 1

    db.add(transfer)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Concurrent pending transfer already exists.",
        )

    append_audit_event(
        db,
        shipment_id=shipment.id,
        event_type=AuditEventType.TRANSFER_REQUESTED,
        actor=actor,
        payload={
            "transfer_id": str(transfer.id),
            "from_org_id": str(transfer.from_org_id),
            "to_org_id": str(transfer.to_org_id),
            "seal_id": transfer.seal_id,
            "handover_location": transfer.handover_location,
        },
    )
    db.commit()
    db.refresh(transfer)
    return transfer


def accept_transfer(
    db: Session,
    transfer_id: uuid.UUID,
    payload: TransferDecision,
    actor: User,
) -> CustodyTransfer:
    """Atomically accept a pending transfer with row-level locking and duplicate protection."""
    # Look up shipment_id first so lock order is ALWAYS shipment -> transfer (deadlock-free)
    peek = db.get(CustodyTransfer, transfer_id)
    if peek is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transfer request not found.",
        )

    shipment = get_shipment_for_update(db, peek.shipment_id)
    transfer = get_transfer_for_update(db, transfer_id)
    if shipment is None or transfer is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transfer or shipment not found.",
        )

    if transfer.to_org_id != actor.organization_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the intended recipient organization can accept this handover.",
        )

    if transfer.status != TransferStatus.PENDING.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Transfer cannot be accepted because its status is {transfer.status}.",
        )

    if shipment.current_custodian_org_id != transfer.from_org_id:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Current custodian no longer matches the transfer sender.",
        )

    if payload.expected_version is not None and shipment.version != payload.expected_version:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Shipment state has changed. Refresh and try again.",
        )

    now = datetime.now(timezone.utc)
    transfer.status = TransferStatus.ACCEPTED.value
    transfer.responded_by_user_id = actor.id
    transfer.response_notes = (
        payload.response_notes.strip() if payload.response_notes else None
    )
    transfer.responded_at = now

    shipment.current_custodian_org_id = transfer.to_org_id
    shipment.status = ShipmentStatus.IN_CUSTODY.value
    shipment.version += 1

    append_audit_event(
        db,
        shipment_id=shipment.id,
        event_type=AuditEventType.TRANSFER_ACCEPTED,
        actor=actor,
        payload={
            "transfer_id": str(transfer.id),
            "from_org_id": str(transfer.from_org_id),
            "to_org_id": str(transfer.to_org_id),
            "seal_id": transfer.seal_id,
            "response_notes": transfer.response_notes,
        },
    )
    db.commit()
    db.refresh(transfer)
    return transfer


def reject_transfer(
    db: Session,
    transfer_id: uuid.UUID,
    payload: TransferDecision,
    actor: User,
) -> CustodyTransfer:
    """Reject a pending handover. Custody remains with the sending organization."""
    peek = db.get(CustodyTransfer, transfer_id)
    if peek is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transfer request not found.",
        )

    shipment = get_shipment_for_update(db, peek.shipment_id)
    transfer = get_transfer_for_update(db, transfer_id)
    if shipment is None or transfer is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transfer or shipment not found.",
        )

    if transfer.to_org_id != actor.organization_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the intended recipient organization can reject this handover.",
        )

    if transfer.status != TransferStatus.PENDING.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Transfer cannot be rejected because its status is {transfer.status}.",
        )

    now = datetime.now(timezone.utc)
    transfer.status = TransferStatus.REJECTED.value
    transfer.responded_by_user_id = actor.id
    transfer.response_notes = (
        payload.response_notes.strip() if payload.response_notes else None
    )
    transfer.responded_at = now

    latest_insp = get_latest_inspection(db, shipment.id)
    has_unresolved_flag = (
        latest_insp is not None and latest_insp.result != InspectionResult.PASS.value
    )
    shipment.status = (
        ShipmentStatus.FLAGGED.value
        if has_unresolved_flag
        else ShipmentStatus.IN_CUSTODY.value
    )
    shipment.version += 1

    append_audit_event(
        db,
        shipment_id=shipment.id,
        event_type=AuditEventType.TRANSFER_REJECTED,
        actor=actor,
        payload={
            "transfer_id": str(transfer.id),
            "from_org_id": str(transfer.from_org_id),
            "to_org_id": str(transfer.to_org_id),
            "response_notes": transfer.response_notes,
        },
    )
    db.commit()
    db.refresh(transfer)
    return transfer
