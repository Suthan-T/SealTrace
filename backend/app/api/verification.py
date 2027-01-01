from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.database.session import get_db
from app.models.enums import InspectionResult, ShipmentStatus
from app.models.inspection import Inspection
from app.models.shipment import Shipment
from app.repositories import list_audit_events
from app.schemas import (
    PublicCustodyStep,
    PublicInspectionRecord,
    PublicVerificationOut,
)
from app.security.rate_limit import limit_by_client_ip
from app.services.audit_service import verify_shipment_audit_chain

router = APIRouter(prefix="/verification", tags=["Public Verification"])
settings = get_settings()

AUTHENTICITY_DISCLAIMER = (
    "A QR code and valid digital audit chain confirm recorded custody history only. "
    "They do not by themselves guarantee physical product authenticity—always inspect "
    "the tamper-evident physical seal, quantity, and packaging."
)


def _compute_verification_status(
    *,
    integrity_valid: bool,
    shipment_status: str,
    inspections: list[Inspection],
    events_count: int,
) -> tuple[str, str]:
    if not integrity_valid:
        return (
            "INVALID",
            "Audit-chain integrity verification failed. One or more recorded events appear altered or missing.",
        )

    has_discrepancy = shipment_status == ShipmentStatus.FLAGGED.value or any(
        insp.result != InspectionResult.PASS.value for insp in inspections
    )
    if has_discrepancy:
        return (
            "WARNING",
            "An inspection discrepancy or flagged status was recorded on this shipment.",
        )

    if events_count == 0:
        return (
            "WARNING",
            "No custody audit events were found for this shipment.",
        )

    return (
        "VERIFIED",
        "Shipment identity and recorded SHA-256 audit chain passed verification.",
    )


def _build_public_response(db: Session, shipment: Shipment) -> PublicVerificationOut:
    """Build sanitized public provenance payload with zero emails, user IDs, or private notes."""
    integrity = verify_shipment_audit_chain(db, shipment)
    events = list_audit_events(db, shipment.id)
    inspections = list(
        db.execute(
            select(Inspection)
            .where(Inspection.shipment_id == shipment.id)
            .order_by(Inspection.inspected_at.desc())
        )
        .scalars()
        .all()
    )

    verification_status, verification_message = _compute_verification_status(
        integrity_valid=integrity.is_valid,
        shipment_status=shipment.status,
        inspections=inspections,
        events_count=len(events),
    )

    steps = [
        PublicCustodyStep(
            sequence_number=e.sequence_number,
            event_type=e.event_type,
            actor_role=e.actor_role,
            event_timestamp=e.event_timestamp,
            event_hash_short=f"{e.event_hash[:8]}...{e.event_hash[-6:]}",
        )
        for e in events
    ]

    public_inspections = [
        PublicInspectionRecord(
            result=insp.result,
            expected_quantity=insp.expected_quantity,
            observed_quantity=insp.observed_quantity,
            expected_seal=insp.expected_seal,
            observed_seal=insp.observed_seal,
            inspector_role=insp.inspector_org.org_type,
            inspected_at=insp.inspected_at,
        )
        for insp in inspections
    ]

    return PublicVerificationOut(
        verification_status=verification_status,
        verification_message=verification_message,
        disclaimer=AUTHENTICITY_DISCLAIMER,
        shipment_code=shipment.shipment_code,
        product_name=shipment.product_name,
        category=shipment.category,
        quantity=shipment.quantity,
        weight_kg=shipment.weight_kg,
        origin=shipment.origin,
        destination=shipment.destination,
        seal_id=shipment.seal_id,
        status=shipment.status,
        current_custodian_name=shipment.current_custodian_org.name,
        current_custodian_role=shipment.current_custodian_org.org_type,
        current_custodian_country=shipment.current_custodian_org.country,
        integrity=integrity,
        latest_inspection_result=inspections[0].result if inspections else None,
        inspections=public_inspections,
        custody_history=steps,
    )


@router.get(
    "/token/{public_token}",
    response_model=PublicVerificationOut,
    dependencies=[
        Depends(
            limit_by_client_ip(
                "public_verify", settings.PUBLIC_VERIFY_RATE_LIMIT_PER_MINUTE
            )
        )
    ],
)
def verify_by_token(public_token: str, db: Session = Depends(get_db)):
    shipment = db.execute(
        select(Shipment).where(Shipment.public_token == public_token)
    ).scalar_one_or_none()
    if shipment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Unknown or expired shipment verification identifier.",
        )
    return _build_public_response(db, shipment)


@router.get(
    "/code/{shipment_code}",
    response_model=PublicVerificationOut,
    dependencies=[
        Depends(
            limit_by_client_ip(
                "public_verify", settings.PUBLIC_VERIFY_RATE_LIMIT_PER_MINUTE
            )
        )
    ],
)
def verify_by_code(shipment_code: str, db: Session = Depends(get_db)):
    shipment = db.execute(
        select(Shipment).where(Shipment.shipment_code == shipment_code.upper().strip())
    ).scalar_one_or_none()
    if shipment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Unknown shipment code. Please check the code and try again.",
        )
    return _build_public_response(db, shipment)
