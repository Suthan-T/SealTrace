import hashlib
import json
import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy.orm import Session

from app.models.audit_event import AuditEvent
from app.models.enums import AuditEventType
from app.models.shipment import Shipment
from app.models.user import User
from app.repositories import get_last_audit_event, list_audit_events
from app.schemas import IntegrityReport

GENESIS_HASH = "0" * 64


def _normalize_timestamp(dt: datetime) -> str:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    else:
        dt = dt.astimezone(timezone.utc)
    return dt.isoformat(timespec="microseconds")


def canonicalize_event_payload(
    *,
    event_id: uuid.UUID,
    shipment_id: uuid.UUID,
    sequence_number: int,
    event_type: str,
    actor_user_id: uuid.UUID,
    actor_org_id: uuid.UUID,
    actor_role: str,
    event_timestamp: datetime,
    payload: dict[str, Any],
) -> str:
    canonical_obj = {
        "event_id": str(event_id),
        "shipment_id": str(shipment_id),
        "sequence_number": sequence_number,
        "event_type": event_type,
        "actor_user_id": str(actor_user_id),
        "actor_org_id": str(actor_org_id),
        "actor_role": actor_role,
        "event_timestamp": _normalize_timestamp(event_timestamp),
        "payload": payload,
    }
    return json.dumps(
        canonical_obj,
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=True,
    )


def compute_event_hash(previous_hash: str, canonical_event_payload: str) -> str:
    """event_hash = SHA256(previous_hash + canonical_event_payload)"""
    digest = hashlib.sha256(
        f"{previous_hash}{canonical_event_payload}".encode("utf-8")
    ).hexdigest()
    return digest


def append_audit_event(
    db: Session,
    *,
    shipment_id: uuid.UUID,
    event_type: AuditEventType,
    actor: User,
    payload: dict[str, Any],
) -> AuditEvent:
    """Append a hash-linked audit event inside the caller's active DB transaction."""
    last = get_last_audit_event(db, shipment_id)
    previous_hash = last.event_hash if last is not None else GENESIS_HASH
    sequence_number = (last.sequence_number + 1) if last is not None else 1

    event_id = uuid.uuid4()
    event_timestamp = datetime.now(timezone.utc)

    canonical = canonicalize_event_payload(
        event_id=event_id,
        shipment_id=shipment_id,
        sequence_number=sequence_number,
        event_type=event_type.value,
        actor_user_id=actor.id,
        actor_org_id=actor.organization_id,
        actor_role=actor.role,
        event_timestamp=event_timestamp,
        payload=payload,
    )
    event_hash = compute_event_hash(previous_hash, canonical)

    event = AuditEvent(
        id=event_id,
        shipment_id=shipment_id,
        sequence_number=sequence_number,
        event_type=event_type.value,
        actor_user_id=actor.id,
        actor_org_id=actor.organization_id,
        actor_role=actor.role,
        event_timestamp=event_timestamp,
        payload=payload,
        previous_hash=previous_hash,
        event_hash=event_hash,
        created_at=event_timestamp,
    )
    db.add(event)
    db.flush()
    return event


def verify_shipment_audit_chain(db: Session, shipment: Shipment) -> IntegrityReport:
    """Recompute every SHA-256 link in chronological order and report integrity."""
    events = list_audit_events(db, shipment.id)
    verified_at = datetime.now(timezone.utc)

    expected_prev = GENESIS_HASH
    expected_seq = 1

    for event in events:
        if event.sequence_number != expected_seq:
            return IntegrityReport(
                shipment_id=shipment.id,
                shipment_code=shipment.shipment_code,
                is_valid=False,
                total_events_checked=expected_seq - 1,
                first_invalid_event_id=event.id,
                first_invalid_sequence=event.sequence_number,
                expected_hash=None,
                stored_hash=event.event_hash,
                reason=f"Sequence gap or reorder detected: expected {expected_seq}, got {event.sequence_number}.",
                verified_at=verified_at,
            )

        if event.previous_hash != expected_prev:
            return IntegrityReport(
                shipment_id=shipment.id,
                shipment_code=shipment.shipment_code,
                is_valid=False,
                total_events_checked=expected_seq,
                first_invalid_event_id=event.id,
                first_invalid_sequence=event.sequence_number,
                expected_hash=expected_prev,
                stored_hash=event.previous_hash,
                reason="Broken hash chain link: previous_hash does not match preceding event_hash.",
                verified_at=verified_at,
            )

        canonical = canonicalize_event_payload(
            event_id=event.id,
            shipment_id=event.shipment_id,
            sequence_number=event.sequence_number,
            event_type=event.event_type,
            actor_user_id=event.actor_user_id,
            actor_org_id=event.actor_org_id,
            actor_role=event.actor_role,
            event_timestamp=event.event_timestamp,
            payload=event.payload,
        )
        recomputed = compute_event_hash(event.previous_hash, canonical)

        if recomputed != event.event_hash:
            return IntegrityReport(
                shipment_id=shipment.id,
                shipment_code=shipment.shipment_code,
                is_valid=False,
                total_events_checked=expected_seq,
                first_invalid_event_id=event.id,
                first_invalid_sequence=event.sequence_number,
                expected_hash=recomputed,
                stored_hash=event.event_hash,
                reason="Hash mismatch: stored event payload or metadata was modified.",
                verified_at=verified_at,
            )

        expected_prev = event.event_hash
        expected_seq += 1

    return IntegrityReport(
        shipment_id=shipment.id,
        shipment_code=shipment.shipment_code,
        is_valid=True,
        total_events_checked=len(events),
        verified_at=verified_at,
    )
