"""Desktop application entry point with safe bootstrap, DB integrity check, and clean shutdown."""
from __future__ import annotations

import logging
import sys
from decimal import Decimal

from PySide6.QtWidgets import QApplication
from sqlalchemy import select

from pos_app.config.settings import AppConfig
from pos_app.database.engine import DatabaseManager
from pos_app.database.models import Branch, Permission, Role, RolePermission, Store, User, Warehouse
from pos_app.security.auth import ROLE_PRESETS, SYSTEM_PERMISSIONS, hash_password
from pos_app.ui.login_dialog import LoginDialog
from pos_app.ui.main_window import MainWindow


def bootstrap_initial_store(db_manager: DatabaseManager) -> None:
    """Seeds system permissions, default store, branch, warehouse, and admin if empty."""
    with db_manager.session_scope() as db:
        if db.scalar(select(Store.id).limit(1)) is not None:
            return

        store = Store(
            code="MAIN",
            name_ar="متجر الميزان التجاري",
            name_en="Mizan Commercial Store",
            business_type="retail",
            vat_number="300000000000003",
        )
        db.add(store)
        db.flush()

        branch = Branch(store_id=store.id, code="BR01", name_ar="الفرع الرئيسي", name_en="Main Branch")
        db.add(branch)
        db.flush()

        warehouse = Warehouse(
            store_id=store.id,
            branch_id=branch.id,
            code="WH01",
            name_ar="المستودع الرئيسي",
            name_en="Main Warehouse",
            is_default=True,
        )
        db.add(warehouse)

        perm_map: dict[str, Permission] = {}
        for code, module, desc in SYSTEM_PERMISSIONS:
            perm = Permission(code=code, module=module, description=desc)
            db.add(perm)
            perm_map[code] = perm
        db.flush()

        owner_role_id: int | None = None
        for role_name, perm_codes in ROLE_PRESETS.items():
            role = Role(store_id=store.id, name=role_name, is_system=True)
            db.add(role)
            db.flush()
            if role_name == "Owner":
                owner_role_id = role.id
            for code in perm_codes:
                db.add(RolePermission(role_id=role.id, permission_id=perm_map[code].id))

        if owner_role_id is not None:
            db.add(
                User(
                    store_id=store.id,
                    branch_id=branch.id,
                    role_id=owner_role_id,
                    username="admin",
                    full_name="مدير النظام",
                    password_hash=hash_password("Mizan@2026!"),
                )
            )


def main() -> int:
    config = AppConfig()
    config.ensure_directories()
    logging.basicConfig(
        filename=str(config.log_dir / "mizan_pos.log"),
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )

    db_manager = DatabaseManager(config.db)
    db_manager.create_all()
    ok, msg = db_manager.integrity_check()
    if not ok:
        logging.error("Database integrity check failed: %s", msg)
        return 1

    bootstrap_initial_store(db_manager)

    app = QApplication(sys.argv)
    login = LoginDialog(db_manager, lang=config.default_language)
    if login.exec() != LoginDialog.DialogCode.Accepted or login.session is None:
        return 0

    window = MainWindow(config, db_manager, login.session)
    window.show()
    return app.exec()


if __name__ == "__main__":
    raise SystemExit(main())
