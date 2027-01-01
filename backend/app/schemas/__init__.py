from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.enums import OrgRole


class OrganizationCreate(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    code: str = Field(min_length=2, max_length=40)
    org_type: OrgRole
    country: str = Field(min_length=2, max_length=100)
    city: str | None = Field(default=None, max_length=100)


class OrganizationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    code: str
    org_type: OrgRole
    country: str
    city: str | None = None
    is_verified: bool
    created_at: datetime


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    full_name: str
    email: EmailStr
    role: OrgRole
    is_active: bool
    organization: OrganizationOut
    last_login_at: datetime | None = None
    created_at: datetime


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: OrgRole
    organization_id: UUID | None = None
    organization_name: str | None = Field(default=None, min_length=2, max_length=150)
    organization_code: str | None = Field(default=None, min_length=2, max_length=40)
    organization_country: str = Field(default="India", min_length=2, max_length=100)
    organization_city: str | None = Field(default=None, max_length=100)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserOut


class ShipmentCreate(BaseModel):
    product_name: str = Field(min_length=2, max_length=200)
    product_description: str | None = Field(default=None, max_length=2000)
    category: str = Field(default="General", min_length=2, max_length=100)
    quantity: int = Field(gt=0)
    weight_kg: float = Field(ge=0, default=0.0)
    origin: str = Field(min_length=2, max_length=200)
    destination: str = Field(min_length=2, max_length=200)
    seal_id: str = Field(min_length=2, max_length=64)


class ShipmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    shipment_code: str
    public_token: str
    product_name: str
    product_description: str | None = None
    category: str
    quantity: int
    weight_kg: float
    origin: str
    destination: str
    seal_id: str
    status: str
    origin_org: OrganizationOut
    current_custodian_org: OrganizationOut
    version: int
    created_at: datetime
    updated_at: datetime


class TransferRequestCreate(BaseModel):
    to_org_id: UUID
    handover_location: str | None = Field(default=None, max_length=200)
    seal_id: str | None = Field(default=None, max_length=64)
    initiation_notes: str | None = Field(default=None, max_length=1000)


class TransferDecision(BaseModel):
    expected_version: int | None = Field(default=None, ge=1)
    response_notes: str | None = Field(default=None, max_length=1000)


class TransferOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    shipment_id: UUID
    from_org: OrganizationOut
    to_org: OrganizationOut
    initiated_by_user_id: UUID
    responded_by_user_id: UUID | None = None
    status: str
    handover_location: str | None = None
    seal_id: str | None = None
    initiation_notes: str | None = None
    response_notes: str | None = None
    created_at: datetime
    responded_at: datetime | None = None


class InspectionCreate(BaseModel):
    observed_quantity: int = Field(ge=0)
    observed_seal: str = Field(min_length=1, max_length=64)
    notes: str | None = Field(default=None, max_length=2000)


class InspectionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    shipment_id: UUID
    inspector_org: OrganizationOut
    inspector_user_id: UUID
    expected_quantity: int
    observed_quantity: int
    expected_seal: str
    observed_seal: str
    result: str
    notes: str | None = None
    inspected_at: datetime


class AuditEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    shipment_id: UUID
    sequence_number: int
    event_type: str
    actor_user_id: UUID
    actor_org_id: UUID
    actor_role: str
    event_timestamp: datetime
    payload: dict[str, Any]
    previous_hash: str
    event_hash: str


class IntegrityReport(BaseModel):
    shipment_id: UUID
    shipment_code: str
    is_valid: bool
    total_events_checked: int
    first_invalid_event_id: UUID | None = None
    first_invalid_sequence: int | None = None
    expected_hash: str | None = None
    stored_hash: str | None = None
    reason: str | None = None
    verified_at: datetime


class PublicCustodyStep(BaseModel):
    sequence_number: int
    event_type: str
    actor_role: str
    event_timestamp: datetime
    event_hash_short: str


class PublicInspectionRecord(BaseModel):
    result: str
    expected_quantity: int
    observed_quantity: int
    expected_seal: str
    observed_seal: str
    inspector_role: str
    inspected_at: datetime


class PublicVerificationOut(BaseModel):
    verification_status: str  # VERIFIED | WARNING | INVALID
    verification_message: str
    disclaimer: str
    shipment_code: str
    product_name: str
    category: str
    quantity: int
    weight_kg: float
    origin: str
    destination: str
    seal_id: str
    status: str
    current_custodian_name: str
    current_custodian_role: str
    current_custodian_country: str
    integrity: IntegrityReport
    latest_inspection_result: str | None = None
    inspections: list[PublicInspectionRecord]
    custody_history: list[PublicCustodyStep]
