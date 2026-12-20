"""Encrypted backup, SHA-256 integrity verification, and safe SQLite restoration."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import shutil
import sqlite3
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

try:
    from cryptography.fernet import Fernet
    _FERNET_AVAILABLE = True
except ImportError:  # pragma: no cover
    _FERNET_AVAILABLE = False


@dataclass(frozen=True)
class BackupManifest:
    filename: str
    created_at: str
    sha256_plaintext: str
    sha256_archive: str
    encrypted: bool
    size_bytes: int


def _derive_fernet_key(passphrase: str) -> bytes:
    digest = hashlib.sha256(passphrase.encode("utf-8")).digest()
    return base64.urlsafe_b64encode(digest)


def _encrypt_bytes(data: bytes, passphrase: str) -> bytes:
    if _FERNET_AVAILABLE:
        return b"FERNET1:" + Fernet(_derive_fernet_key(passphrase)).encrypt(data)
    key = hashlib.sha256(passphrase.encode("utf-8")).digest()
    nonce = os.urandom(16)
    stream = bytearray()
    counter = 0
    while len(stream) < len(data):
        block = hashlib.sha256(key + nonce + counter.to_bytes(4, "big")).digest()
        stream.extend(block)
        counter += 1
    cipher = bytes(a ^ b for a, b in zip(data, stream[: len(data)]))
    mac = hmac.new(key, nonce + cipher, hashlib.sha256).digest()
    return b"XORMAC1:" + nonce + mac + cipher


def _decrypt_bytes(blob: bytes, passphrase: str) -> bytes:
    if blob.startswith(b"FERNET1:") and _FERNET_AVAILABLE:
        return Fernet(_derive_fernet_key(passphrase)).decrypt(blob[8:])
    if blob.startswith(b"XORMAC1:"):
        payload = blob[8:]
        nonce = payload[:16]
        mac = payload[16:48]
        cipher = payload[48:]
        key = hashlib.sha256(passphrase.encode("utf-8")).digest()
        expected_mac = hmac.new(key, nonce + cipher, hashlib.sha256).digest()
        if not hmac.compare_digest(mac, expected_mac):
            raise ValueError("Backup decryption failed: integrity MAC mismatch or invalid passphrase.")
        stream = bytearray()
        counter = 0
        while len(stream) < len(cipher):
            block = hashlib.sha256(key + nonce + counter.to_bytes(4, "big")).digest()
            stream.extend(block)
            counter += 1
        return bytes(a ^ b for a, b in zip(cipher, stream[: len(cipher)]))
    raise ValueError("Unsupported or corrupted backup header.")


class BackupService:
    def __init__(self, backup_dir: Path) -> None:
        self.backup_dir = backup_dir
        self.backup_dir.mkdir(parents=True, exist_ok=True)
        self.manifest_path = self.backup_dir / "manifest.json"

    def create_sqlite_backup(self, db_path: Path, passphrase: str) -> BackupManifest:
        if not db_path.exists():
            raise FileNotFoundError(f"Database file not found: {db_path}")

        stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S_%f")
        temp_copy = self.backup_dir / f"tmp_{stamp}.db"

        # Use SQLite online backup API so live WAL databases copy consistently
        src_conn = sqlite3.connect(str(db_path))
        dst_conn = sqlite3.connect(str(temp_copy))
        try:
            src_conn.backup(dst_conn)
        finally:
            dst_conn.close()
            src_conn.close()

        plaintext = temp_copy.read_bytes()
        temp_copy.unlink(missing_ok=True)

        sha_plain = hashlib.sha256(plaintext).hexdigest()
        encrypted_blob = _encrypt_bytes(plaintext, passphrase)
        sha_arch = hashlib.sha256(encrypted_blob).hexdigest()

        archive_name = f"mizan_backup_{stamp}.mzbak"
        archive_path = self.backup_dir / archive_name
        archive_path.write_bytes(encrypted_blob)

        manifest = BackupManifest(
            filename=archive_name,
            created_at=datetime.now(timezone.utc).isoformat(),
            sha256_plaintext=sha_plain,
            sha256_archive=sha_arch,
            encrypted=True,
            size_bytes=len(encrypted_blob),
        )
        self._append_manifest(manifest)
        return manifest

    def restore_sqlite_backup(self, archive_name: str, target_db_path: Path, passphrase: str) -> None:
        archive_path = self.backup_dir / archive_name
        if not archive_path.exists():
            raise FileNotFoundError(f"Backup archive not found: {archive_name}")

        blob = archive_path.read_bytes()
        expected = self._find_manifest(archive_name)
        if expected is not None:
            actual_arch_hash = hashlib.sha256(blob).hexdigest()
            if actual_arch_hash != expected["sha256_archive"]:
                raise ValueError("Backup archive checksum mismatch.")

        plaintext = _decrypt_bytes(blob, passphrase)
        if expected is not None:
            actual_plain_hash = hashlib.sha256(plaintext).hexdigest()
            if actual_plain_hash != expected["sha256_plaintext"]:
                raise ValueError("Restored database checksum mismatch.")

        staging = target_db_path.with_suffix(".restore_tmp")
        staging.write_bytes(plaintext)

        # Verify SQLite PRAGMA integrity_check before swapping live file
        conn = sqlite3.connect(str(staging))
        try:
            check = conn.execute("PRAGMA integrity_check;").fetchone()[0]
            if check != "ok":
                raise ValueError(f"Backup SQLite integrity check failed: {check}")
        finally:
            conn.close()

        shutil.move(str(staging), str(target_db_path))

    def list_history(self) -> list[dict]:
        if not self.manifest_path.exists():
            return []
        return json.loads(self.manifest_path.read_text(encoding="utf-8"))

    def clear_history(self) -> None:
        self.manifest_path.write_text("[]", encoding="utf-8")

    def _append_manifest(self, entry: BackupManifest) -> None:
        history = self.list_history()
        history.append(entry.__dict__)
        self.manifest_path.write_text(json.dumps(history, indent=2), encoding="utf-8")

    def _find_manifest(self, filename: str) -> dict | None:
        for item in self.list_history():
            if item.get("filename") == filename:
                return item
        return None
