from fastapi import APIRouter

from app.api import (
    audit,
    auth,
    custody,
    dashboard,
    inspections,
    organizations,
    shipments,
    users,
    verification,
)

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(organizations.router)
api_router.include_router(shipments.router)
api_router.include_router(custody.router)
api_router.include_router(inspections.router)
api_router.include_router(verification.router)
api_router.include_router(audit.router)
api_router.include_router(dashboard.router)
