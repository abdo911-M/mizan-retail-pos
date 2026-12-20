"""Automated tests for password security, RBAC permissions, lockout, and commercial licensing."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
import unittest

from pos_app.licensing.license_manager import LicenseManager, LicensePayload
from pos_app.licensing.license_server_stub import CentralLicenseRecord, CentralLicenseRegistry
from pos_app.security.auth import (
    AccountLockedError,
    AuthorizationError,
    UserSession,
    evaluate_login_attempt,
    hash_password,
    require_permission,
    verify_password,
)


@require_permission("pos.cancel")
def _protected_cancel_action(user_session: UserSession) -> str:
    return "CANCELLED"


class TestSecurityAndLicensing(unittest.TestCase):
    def test_password_hash_and_verify(self) -> None:
        hashed = hash_password("StrongPass#2026")
        self.assertNotEqual(hashed, "StrongPass#2026")
        self.assertTrue(verify_password("StrongPass#2026", hashed))
        self.assertFalse(verify_password("WrongPass", hashed))

    def test_failed_login_lockout(self) -> None:
        now = datetime(2026, 12, 14, 12, 0, tzinfo=timezone.utc)
        attempts = 0
        locked = None
        for _ in range(5):
            ok, attempts, locked = evaluate_login_attempt(attempts, locked, False, now=now)
            self.assertFalse(ok)
        self.assertEqual(attempts, 5)
        self.assertIsNotNone(locked)
        with self.assertRaises(AccountLockedError):
            evaluate_login_attempt(attempts, locked, True, now=now + timedelta(minutes=5))

    def test_rbac_permission_enforcement(self) -> None:
        cashier = UserSession(user_id=2, username="cashier1", permissions={"pos.sell"})
        manager = UserSession(user_id=1, username="mgr1", permissions={"pos.sell", "pos.cancel"})
        with self.assertRaises(AuthorizationError):
            _protected_cancel_action(user_session=cashier)
        self.assertEqual(_protected_cancel_action(user_session=manager), "CANCELLED")

    def test_license_validation_and_edge_cases(self) -> None:
        mgr = LicenseManager(b"commercial-signing-secret-key", offline_grace_days=14)
        now = datetime(2026, 12, 14, 12, 0, tzinfo=timezone.utc)
        fp = "HW-FINGERPRINT-001"
        payload = LicensePayload(
            license_key="MZN-2026-KSA-0001",
            customer_name="Al-Noor Hypermarket",
            plan_tier="BUSINESS",
            max_devices=3,
            hardware_fingerprint=fp,
            issued_at=(now - timedelta(days=10)).isoformat(),
            expires_at=(now + timedelta(days=355)).isoformat(),
            status="ACTIVE",
        )
        payload.signature = mgr.sign_payload(payload)

        valid, reason = mgr.validate_license(payload, fp, now - timedelta(days=2), now=now)
        self.assertTrue(valid)
        self.assertEqual(reason, "VALID")

        # Hardware mismatch
        ok, code = mgr.validate_license(payload, "OTHER-DEVICE", now, now=now)
        self.assertFalse(ok)
        self.assertEqual(code, "HARDWARE_MISMATCH")

        # Offline grace exceeded
        ok, code = mgr.validate_license(payload, fp, now - timedelta(days=20), now=now)
        self.assertFalse(ok)
        self.assertEqual(code, "OFFLINE_GRACE_EXCEEDED")

        # Revocation
        payload.status = "REVOKED"
        payload.signature = mgr.sign_payload(payload)
        ok, code = mgr.validate_license(payload, fp, now, now=now)
        self.assertFalse(ok)
        self.assertEqual(code, "LICENSE_REVOKED")

    def test_central_registry_device_limits(self) -> None:
        reg = CentralLicenseRegistry()
        reg.register(
            CentralLicenseRecord(
                license_key="KEY-1",
                customer_name="Test Co",
                plan_tier="STARTER",
                max_devices=1,
                expires_at="2028-01-01T00:00:00+00:00",
            )
        )
        self.assertEqual(reg.activate_device("KEY-1", "DEV-A"), (True, "ACTIVATED"))
        self.assertEqual(reg.activate_device("KEY-1", "DEV-A"), (True, "ACTIVATED"))
        self.assertEqual(reg.activate_device("KEY-1", "DEV-B"), (False, "DEVICE_LIMIT_REACHED"))


if __name__ == "__main__":
    unittest.main()
