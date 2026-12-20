"""Commercial software licensing manager with HMAC/server verification and offline grace."""
from __future__ import annotations

import hashlib
import hmac
import json
import platform
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone


PLAN_FEATURES: dict[str, dict[str, object]] = {
    "STARTER": {"max_branches": 1, "max_devices": 1, "zatca_phase2": False, "cloud_sync": False},
    "BUSINESS": {"max_branches": 3, "max_devices": 5, "zatca_phase2": True, "cloud_sync": True},
    "ENTERPRISE": {"max_branches": 999, "max_devices": 100, "zatca_phase2": True, "cloud_sync": True},
}


def get_hardware_fingerprint() -> str:
    raw = f"{platform.node()}|{platform.machine()}|{platform.system()}|{uuid.getnode()}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32].upper()


@dataclass
class LicensePayload:
    license_key: str
    customer_name: str
    plan_tier: str
    max_devices: int
    hardware_fingerprint: str
    issued_at: str
    expires_at: str
    status: str  # ACTIVE, REVOKED, EXPIRED
    signature: str = ""


class LicenseManager:
    def __init__(self, signing_secret: bytes, offline_grace_days: int = 14) -> None:
        self._secret = signing_secret
        self.offline_grace_days = offline_grace_days

    def sign_payload(self, payload: LicensePayload) -> str:
        canonical = json.dumps(
            {
                "license_key": payload.license_key,
                "customer_name": payload.customer_name,
                "plan_tier": payload.plan_tier,
                "max_devices": payload.max_devices,
                "hardware_fingerprint": payload.hardware_fingerprint,
                "issued_at": payload.issued_at,
                "expires_at": payload.expires_at,
                "status": payload.status,
            },
            sort_keys=True,
        ).encode("utf-8")
        return hmac.new(self._secret, canonical, hashlib.sha256).hexdigest()

    def validate_license(
        self,
        payload: LicensePayload,
        current_fingerprint: str,
        last_online_check: datetime | None,
        now: datetime | None = None,
    ) -> tuple[bool, str]:
        current_time = now or datetime.now(timezone.utc)
        expected_sig = self.sign_payload(payload)
        if not hmac.compare_digest(expected_sig, payload.signature):
            return (False, "INVALID_SIGNATURE")

        if payload.status == "REVOKED":
            return (False, "LICENSE_REVOKED")

        if payload.hardware_fingerprint != current_fingerprint:
            return (False, "HARDWARE_MISMATCH")

        expires_dt = datetime.fromisoformat(payload.expires_at)
        if expires_dt.tzinfo is None:
            expires_dt = expires_dt.replace(tzinfo=timezone.utc)
        if current_time > expires_dt:
            return (False, "LICENSE_EXPIRED")

        if last_online_check is not None:
            if last_online_check.tzinfo is None:
                last_online_check = last_online_check.replace(tzinfo=timezone.utc)
            if current_time - last_online_check > timedelta(days=self.offline_grace_days):
                return (False, "OFFLINE_GRACE_EXCEEDED")

        return (True, "VALID")

    def is_feature_enabled(self, plan_tier: str, feature_name: str) -> bool:
        tier = PLAN_FEATURES.get(plan_tier, PLAN_FEATURES["STARTER"])
        return bool(tier.get(feature_name, False))
