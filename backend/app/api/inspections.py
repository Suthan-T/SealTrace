import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.inspection import Inspection
from app.models.user import User
from app.schemas import InspectionCreate, InspectionOut
from app.security.dependencies import get_current_user
from app.services.inspection_service import record_inspection
from app.services.shipment_service import assert_can_view_shipment, get_shipment_or_404

router = APIRouter(prefix="/inspections", tags=["Inspections"])


@router.post(
    "/shipments/{shipment_id}",
    response_model=InspectionOut,
    status_code=status.HTTP_201_CREATED,
)
def create_inspection(
    shipment_id: uuid.UUID,
    payload: InspectionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return record_inspection(db, shipment_id, payload, current_user)


@router.get("/shipments/{shipment_id}", response_model=list[InspectionOut])
def list_inspections(
    shipment_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shipment = get_shipment_or_404(db, shipment_id)
    assert_can_view_shipment(db, shipment, current_user)
    stmt = (
        select(Inspection)
        .where(Inspection.shipment_id == shipment.id)
        .order_by(Inspection.inspected_at.desc())
    )
    return list(db.execute(stmt).scalars().all())
