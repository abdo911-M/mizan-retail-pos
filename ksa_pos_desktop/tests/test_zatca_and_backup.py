"""Automated tests for Saudi ZATCA TLV QR, UBL 2.1 XML, and encrypted SQLite backup/restore."""
from __future__ import annotations

from decimal import Decimal
from pathlib import Path
import sqlite3
import tempfile
import unittest

from pos_app.services.backup_service import BackupService
from pos_app.zatca.tlv_qr import ZatcaQrPayload, decode_zatca_tlv_base64, generate_zatca_tlv_base64
from pos_app.zatca.ubl_xml import ZatcaInvoiceData, build_ubl_invoice_xml, compute_genesis_pih, compute_invoice_hash


class TestZatcaAndBackup(unittest.TestCase):
    def test_zatca_tlv_qr_roundtrip_arabic(self) -> None:
        encoded = generate_zatca_tlv_base64(
            ZatcaQrPayload(
                seller_name="مؤسسة الميزان للتجارة",
                vat_number="310123456700003",
                timestamp_iso="2026-12-14T10:00:00Z",
                invoice_total=Decimal("115.00"),
                vat_total=Decimal("15.00"),
            )
        )
        decoded = decode_zatca_tlv_base64(encoded)
        self.assertEqual(decoded[1].decode("utf-8"), "مؤسسة الميزان للتجارة")
        self.assertEqual(decoded[2].decode("utf-8"), "310123456700003")
        self.assertEqual(decoded[3].decode("utf-8"), "2026-12-14T10:00:00Z")
        self.assertEqual(decoded[4].decode("utf-8"), "115.00")
        self.assertEqual(decoded[5].decode("utf-8"), "15.00")

    def test_ubl_xml_generation_and_hash(self) -> None:
        qr_b64 = generate_zatca_tlv_base64(
            ZatcaQrPayload(
                seller_name="Mizan Store",
                vat_number="310123456700003",
                timestamp_iso="2026-12-14T10:00:00Z",
                invoice_total=Decimal("230.00"),
                vat_total=Decimal("30.00"),
            )
        )
        xml_str = build_ubl_invoice_xml(
            ZatcaInvoiceData(
                invoice_number="INV-MAIN-000001",
                uuid="11111111-2222-3333-4444-555555555555",
                issue_date="2026-12-14",
                issue_time="10:00:00",
                invoice_type_code="388",
                sub_type="0200000",
                icv=1,
                previous_invoice_hash=compute_genesis_pih(),
                seller_name="Mizan Store",
                seller_vat_number="310123456700003",
                buyer_name=None,
                buyer_vat_number=None,
                subtotal_excl_vat=Decimal("200.00"),
                vat_amount=Decimal("30.00"),
                total_incl_vat=Decimal("230.00"),
                qr_tlv_base64=qr_b64,
            )
        )
        self.assertIn("INV-MAIN-000001", xml_str)
        self.assertIn("310123456700003", xml_str)
        self.assertEqual(len(compute_invoice_hash(xml_str.encode("utf-8"))), 44)

    def test_encrypted_backup_and_restore(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            db_path = tmp_path / "store.db"
            conn = sqlite3.connect(str(db_path))
            conn.execute("CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT);")
            conn.execute("INSERT INTO items (name) VALUES ('Original Product');")
            conn.commit()
            conn.close()

            svc = BackupService(tmp_path / "backups")
            manifest = svc.create_sqlite_backup(db_path, passphrase="VaultPassword#99")
            self.assertTrue((tmp_path / "backups" / manifest.filename).exists())

            # Mutate live database
            conn = sqlite3.connect(str(db_path))
            conn.execute("DELETE FROM items;")
            conn.commit()
            conn.close()

            # Wrong passphrase must fail
            with self.assertRaises(ValueError):
                svc.restore_sqlite_backup(manifest.filename, db_path, passphrase="WrongPassword")

            # Correct passphrase restores original data cleanly
            svc.restore_sqlite_backup(manifest.filename, db_path, passphrase="VaultPassword#99")
            conn = sqlite3.connect(str(db_path))
            row = conn.execute("SELECT name FROM items;").fetchone()
            conn.close()
            self.assertEqual(row[0], "Original Product")


if __name__ == "__main__":
    unittest.main()
