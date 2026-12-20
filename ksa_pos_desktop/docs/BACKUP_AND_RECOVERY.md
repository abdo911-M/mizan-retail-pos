# Backup and Recovery Manual

## 1. Encryption & Integrity Guarantees
- SQLite backups use the native `sqlite3.Connection.backup()` online snapshot API so live WAL transactions are captured consistently without locking issues.
- Archives (`.mzbak`) are encrypted with AES-128-CBC + HMAC-SHA256 (`cryptography.fernet`) or authenticated stream encryption fallback.
- Every backup records both `sha256_plaintext` and `sha256_archive` inside `manifest.json`.

## 2. Manual & Scheduled Backups
- Operators with `backup.manage` permission can trigger manual backups from **Backup & Recovery**.
- Scheduled backups should write to a separate physical drive or encrypted cloud sync folder outside `%USERPROFILE%\.mizan_pos`.

## 3. Safe Restoration Procedure
1. Close active POS cashier terminals before restoring.
2. Select the target `.mzbak` archive and enter the backup passphrase.
3. `BackupService.restore_sqlite_backup()` verifies:
   - Archive SHA-256 checksum
   - Decryption MAC / passphrase validity
   - Plaintext SHA-256 checksum
   - `PRAGMA integrity_check == 'ok'` on a staging file before replacing the live database.
