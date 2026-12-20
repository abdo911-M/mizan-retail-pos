"""Security, Argon2id password hashing, RBAC permissions, and lockout protection."""
from __future__ import annotations

import hashlib
import hmac
import os
import secrets
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from functools import wraps
from typing import Callable

try:
    from argon2 import PasswordHasher
    from argon2.exceptions import VerifyMismatchError

    _ARGON2_AVAILABLE = True
    _PH = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=4)
except ImportError:  # pragma: no cover - test fallback when argon2-cffi isn't installed
    _ARGON2_AVAILABLE = False
    _PH = None


MAX_FAILED_ATTEMPTS = 5
LOCKOUT_MINUTES = 15

SYSTEM_PERMISSIONS: list[tuple[str, str, str]] = [
    ("pos.sell", "pos", "Create and complete POS sales"),
    ("pos.discount", "pos", "Apply manual discounts"),
    ("pos.return", "pos", "Issue sales returns and credit notes"),
    ("pos.cancel", "pos", "Cancel or void sales with supervisor override"),
    ("products.view", "products", "View products and prices"),
    ("products.manage", "products", "Create, edit, and archive products"),
    ("inventory.view", "inventory", "View stock levels and movements"),
    ("inventory.adjust", "inventory", "Perform stock adjustments and counts"),
    ("inventory.negative_stock", "inventory", "Authorize negative stock override"),
    ("purchases.manage", "purchases", "Create purchase orders and supplier invoices"),
    ("finance.view", "finance", "View cash registers, expenses, and P&L"),
    ("finance.manage", "finance", "Record expenses and reconcile registers"),
    ("reports.view", "reports", "View and export business reports"),
    ("users.manage", "users", "Manage users, roles, and permissions"),
    ("settings.manage", "settings", "Modify VAT, store branding, and hardware settings"),
    ("backup.manage", "backup", "Create and restore encrypted backups"),
    ("zatca.manage", "zatca", "Manage ZATCA onboarding and invoice reporting"),
]

ROLE_PRESETS: dict[str, list[str]] = {
    "Owner": [p[0] for p in SYSTEM_PERMISSIONS],
    "Manager": [
        "pos.sell", "pos.discount", "pos.return", "pos.cancel",
        "products.view", "products.manage", "inventory.view", "inventory.adjust",
        "purchases.manage", "finance.view", "finance.manage", "reports.view",
        "zatca.manage",
    ],
    "Cashier": ["pos.sell", "products.view", "inventory.view"],
    "Accountant": ["products.view", "inventory.view", "finance.view", "finance.manage", "reports.view", "zatca.manage"],
}


class AuthorizationError(PermissionError):
    """Raised when a user lacks a required permission."""


class AccountLockedError(RuntimeError):
    """Raised when an account is temporarily locked due to failed logins."""


def hash_password(plain_password: str) -> str:
    if len(plain_password) < 8:
        raise ValueError("Password must be at least 8 characters.")
    if _ARGON2_AVAILABLE and _PH is not None:
        return _PH.hash(plain_password)
    salt = os.urandom(16)
    dk = hashlib.scrypt(plain_password.encode("utf-8"), salt=salt, n=16384, r=8, p=1, dklen=32)
    return f"scrypt${salt.hex()}${dk.hex()}"


def verify_password(plain_password: str, stored_hash: str) -> bool:
    if stored_hash.startswith("$argon2") and _ARGON2_AVAILABLE and _PH is not None:
        try:
            return _PH.verify(stored_hash, plain_password)
        except VerifyMismatchError:
            return False
    if stored_hash.startswith("scrypt$"):
        _, salt_hex, dk_hex = stored_hash.split("$", 2)
        salt = bytes.fromhex(salt_hex)
        dk = hashlib.scrypt(plain_password.encode("utf-8"), salt=salt, n=16384, r=8, p=1, dklen=32)
        return hmac.compare_digest(dk.hex(), dk_hex)
    return False


@dataclass
class UserSession:
    session_id: str = field(default_factory=lambda: secrets.token_urlsafe(24))
    user_id: int = 0
    store_id: int = 1
    branch_id: int = 1
    username: str = ""
    full_name: str = ""
    role_name: str = ""
    permissions: set[str] = field(default_factory=set)
    authenticated_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))

    def has_permission(self, permission_code: str) -> bool:
        return permission_code in self.permissions


def require_permission(permission_code: str) -> Callable:
    def decorator(func: Callable) -> Callable:
        @wraps(func)
        def wrapper(*args, **kwargs):
            session: UserSession | None = kwargs.get("user_session")
            if session is None:
                for arg in args:
                    if isinstance(arg, UserSession):
                        session = arg
                        break
            if session is None or not session.has_permission(permission_code):
                raise AuthorizationError(f"Missing required permission: {permission_code}")
            return func(*args, **kwargs)
        return wrapper
    return decorator


def evaluate_login_attempt(
    failed_attempts: int,
    locked_until: datetime | None,
    password_valid: bool,
    now: datetime | None = None,
) -> tuple[bool, int, datetime | None]:
    """Pure state transition for failed login lockout enforcement."""
    current = now or datetime.now(timezone.utc)
    if locked_until is not None and current < locked_until:
        raise AccountLockedError(f"Account locked until {locked_until.isoformat()}")
    if password_valid:
        return (True, 0, None)
    new_attempts = failed_attempts + 1
    new_lock = current + timedelta(minutes=LOCKOUT_MINUTES) if new_attempts >= MAX_FAILED_ATTEMPTS else None
    return (False, new_attempts, new_lock)
