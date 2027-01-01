from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.enums import OrgRole
from app.models.organization import Organization
from app.models.user import User
from app.repositories import get_org_by_code
from app.schemas import OrganizationCreate, OrganizationOut
from app.security.dependencies import get_current_user

router = APIRouter(prefix="/organizations", tags=["Organizations"])


@router.get("", response_model=list[OrganizationOut])
def list_organizations(
    org_type: OrgRole | None = Query(default=None),
    current_user: User = Depends(get_current_user),  # noqa: ARG001
    db: Session = Depends(get_db),
):
    stmt = select(Organization).order_by(Organization.name.asc())
    if org_type is not None:
        stmt = stmt.where(Organization.org_type == org_type.value)
    return list(db.execute(stmt).scalars().all())


@router.post("", response_model=OrganizationOut, status_code=status.HTTP_201_CREATED)
def create_organization(
    payload: OrganizationCreate,
    current_user: User = Depends(get_current_user),  # noqa: ARG001
    db: Session = Depends(get_db),
):
    if get_org_by_code(db, payload.code) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An organization with this code already exists.",
        )
    org = Organization(
        name=payload.name.strip(),
        code=payload.code.upper().strip(),
        org_type=payload.org_type.value,
        country=payload.country.strip(),
        city=payload.city.strip() if payload.city else None,
        is_verified=False,
    )
    db.add(org)
    db.commit()
    db.refresh(org)
    return org
