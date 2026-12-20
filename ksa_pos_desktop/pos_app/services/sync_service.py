"""Centralized multi-branch synchronization client (API-first, never shared SQLite)."""
from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime, timezone


@dataclass
class SyncEnvelope:
    store_code: str
    branch_code: str
    entity_type: str
    payload: dict
    created_at: str


class MultiBranchSyncClient:
    """Queues branch events for TLS API synchronization to PostgreSQL central hub."""

    def __init__(self, endpoint_url: str, api_token: str) -> None:
        self.endpoint_url = endpoint_url.rstrip("/")
        self.api_token = api_token

    def build_envelope(self, store_code: str, branch_code: str, entity_type: str, payload: dict) -> str:
        envelope = SyncEnvelope(
            store_code=store_code,
            branch_code=branch_code,
            entity_type=entity_type,
            payload=payload,
            created_at=datetime.now(timezone.utc).isoformat(),
        )
        return json.dumps(envelope.__dict__, ensure_ascii=False)
