from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.database.session import get_db
from app.schemas import LoginRequest, RegisterRequest, TokenResponse, UserOut
from app.security.dependencies import get_current_user
from app.security.rate_limit import limit_by_client_ip
from app.services.auth_service import authenticate_user, register_user
from app.models.user import User

router = APIRouter(prefix="/auth", tags=["Authentication"])
settings = get_settings()


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    return register_user(db, payload)


@router.post(
    "/login",
    response_model=TokenResponse,
    dependencies=[
        Depends(limit_by_client_ip("login", settings.LOGIN_RATE_LIMIT_PER_MINUTE))
    ],
)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    return authenticate_user(db, payload)


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user
