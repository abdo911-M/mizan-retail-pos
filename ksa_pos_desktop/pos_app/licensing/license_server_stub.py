"""Reference Central Licensing Server API (HTTP handler specification).

In production, deploy this service behind TLS on your commercial licensing server
with PostgreSQL to enforce device activations, renewals, and revocations centrally.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone


@dataclass
class CentralLicenseRecord:
    license_key: str
    customer_name: str
    plan_tier: str
    max_devices: int
    expires_at: str
    revoked: bool = False
    activated_fingerprints: set[str] = field(default_factory=set)


class CentralLicenseRegistry:
    """Server-side authoritative license registry."""

    def __init__(self) -> None:
        self._records: dict[str, CentralLicenseRecord] = {}

    def register(self, record: CentralLicenseRecord) -> None:
        self._records[record.license_key] = record

    def activate_device(self, license_key: str, fingerprint: str) -> tuple[bool, str]:
        rec = self._records.get(license_key)
        if rec is None:
            return (False, "LICENSE_NOT_FOUND")
        if rec.revoked:
            return (False, "LICENSE_REVOKED")
        if datetime.now(timezone.utc) > datetime.fromisoformat(rec.expires_at):
            return (False, "LICENSE_EXPIRED")
        if fingerprint not in rec.activated_fingerprints:
            if len(rec.activated_fingerprints) >= rec.max_devices:
                return (False, "DEVICE_LIMIT_REACHED")
            rec.activated_fingerprints.add(fingerprint)
        return (True, "ACTIVATED")

    def revoke(self, license_key: str) -> None:
        if license_key in self._records:
            self._records[license_key].revoked = True
