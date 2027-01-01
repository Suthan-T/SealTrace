import uuid
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.session import Base
from app.models.organization import Organization, utcnow


class Inspection(Base):
    __tablename__ = "inspections"
    __table_args__ = (
        CheckConstraint("expected_quantity > 0", name="ck_inspections_expected_qty_pos"),
        CheckConstraint("observed_quantity >= 0", name="ck_inspections_observed_qty_nonneg"),
        Index("ix_inspections_shipment_time", "shipment_id", "inspected_at"),
        Index("ix_inspections_result", "result"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    shipment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("shipments.id", ondelete="RESTRICT"), nullable=False
    )
    inspector_org_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    inspector_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    expected_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    observed_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    expected_seal: Mapped[str] = mapped_column(String(64), nullable=False)
    observed_seal: Mapped[str] = mapped_column(String(64), nullable=False)
    result: Mapped[str] = mapped_column(String(32), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    inspected_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )

    inspector_org: Mapped[Organization] = relationship(foreign_keys=[inspector_org_id])
