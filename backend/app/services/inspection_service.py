import uuid

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.enums import AuditEventType, InspectionResult, OrgRole, ShipmentStatus
from app.models.inspection import Inspection
from app.models.user import User
from app.repositories import get_shipment_for_update
from app.schemas import InspectionCreate
from app.services.audit_service import append_audit_event


def record_inspection(
    db: Session,
    shipment_id: uuid.UUID,
    payload: InspectionCreate,
    actor: User,
) -> Inspection:
    """Record an inspection and automatically flag quantity or seal mismatches."""
    shipment = get_shipment_for_update(db, shipment_id)
    if shipment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Shipment not found.",
        )

    if (
        actor.role != OrgRole.CUSTOMS_AUTHORITY.value
        and shipment.current_custodian_org_id != actor.organization_id
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Customs Authority or the current custodian can inspect this shipment.",
        )

    observed_seal = payload.observed_seal.strip()
    qty_mismatch = payload.observed_quantity != shipment.quantity
    seal_mismatch = observed_seal != shipment.seal_id

    if qty_mismatch and seal_mismatch:
        result = InspectionResult.FAIL
    elif qty_mismatch:
        result = InspectionResult.QUANTITY_MISMATCH
    elif seal_mismatch:
        result = InspectionResult.SEAL_MISMATCH
    else:
        result = InspectionResult.PASS

    inspection = Inspection(
        shipment_id=shipment.id,
        inspector_org_id=actor.organization_id,
        inspector_user_id=actor.id,
        expected_quantity=shipment.quantity,
        observed_quantity=payload.observed_quantity,
        expected_seal=shipment.seal_id,
        observed_seal=observed_seal,
        result=result.value,
        notes=payload.notes.strip() if payload.notes else None,
    )
    db.add(inspection)
    db.flush()

    if result != InspectionResult.PASS:
        shipment.status = ShipmentStatus.FLAGGED.value
    elif shipment.status == ShipmentStatus.FLAGGED.value:
        shipment.status = ShipmentStatus.IN_CUSTODY.value
    shipment.version += 1

    append_audit_event(
        db,
        shipment_id=shipment.id,
        event_type=AuditEventType.INSPECTION_RECORDED,
        actor=actor,
        payload={
            "inspection_id": str(inspection.id),
            "expected_quantity": inspection.expected_quantity,
            "observed_quantity": inspection.observed_quantity,
            "expected_seal": inspection.expected_seal,
            "observed_seal": inspection.observed_seal,
            "result": inspection.result,
            "notes": inspection.notes,
        },
    )
    db.commit()
    db.refresh(inspection)
    return inspection
