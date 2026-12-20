"""Immutable audit logging service for sensitive operations."""
from __future__ import annotations

import json
import socket
from typing import Any, Optional

from sqlalchemy.orm import Session

from pos_app.database.models import AuditLog


def record_audit_event(
    db: Session,
    *,
    store_id: int,
    user_id: Optional[int],
    action: str,
    entity_type: str,
    entity_id: Optional[str | int] = None,
    old_values: Optional[dict[str, Any]] = None,
    new_values: Optional[dict[str, Any]] = None,
) -> AuditLog:
    entry = AuditLog(
        store_id=store_id,
        user_id=user_id,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        old_values_json=json.dumps(old_values, default=str, ensure_ascii=False) if old_values else None,
        new_values_json=json.dumps(new_values, default=str, ensure_ascii=False) if new_values else None,
        machine_id=socket.gethostname(),
    )
    db.add(entry)
    return entry
