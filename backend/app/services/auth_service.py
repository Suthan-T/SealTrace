from datetime import datetime, timezone
import re

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.organization import Organization
from app.models.user import User
from app.repositories import get_org_by_code, get_user_by_email
from app.schemas import LoginRequest, RegisterRequest, TokenResponse
from app.security.jwt import create_access_token
from app.security.passwords import hash_password, verify_password


def _slug_code(name: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9]+", "-", name.upper()).strip("-")
    return cleaned[:32] or "ORG"


def register_user(db: Session, payload: RegisterRequest) -> User:
    email = payload.email.lower().strip()
    if get_user_by_email(db, email) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    if payload.organization_id is not None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Self-registration cannot join an existing organization without an administrator invite.",
        )

    org_name = (payload.organization_name or f"{payload.full_name} Org").strip()
    org_code = (payload.organization_code or _slug_code(org_name)).upper().strip()
    if get_org_by_code(db, org_code) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An organization with this code already exists. Choose a unique organization code.",
        )

    organization = Organization(
        name=org_name,
        code=org_code,
        org_type=payload.role.value,
        country=payload.organization_country.strip(),
        city=payload.organization_city.strip() if payload.organization_city else None,
        is_verified=False,
    )
    db.add(organization)
    db.flush()

    user = User(
        organization_id=organization.id,
        full_name=payload.full_name.strip(),
        email=email,
        password_hash=hash_password(payload.password),
        role=payload.role.value,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def authenticate_user(db: Session, payload: LoginRequest) -> TokenResponse:
    user = get_user_by_email(db, payload.email)
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is disabled.",
        )

    user.last_login_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user)

    token, expires_in = create_access_token(
        subject=str(user.id),
        role=user.role,
        organization_id=str(user.organization_id),
    )
    return TokenResponse(
        access_token=token,
        expires_in=expires_in,
        user=user,  # type: ignore[arg-type]
    )
