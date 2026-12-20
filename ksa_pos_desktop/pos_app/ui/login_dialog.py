"""PySide6 Login Dialog with Argon2id verification and lockout feedback."""
from __future__ import annotations

from PySide6.QtCore import Qt
from PySide6.QtWidgets import QDialog, QFormLayout, QLabel, QLineEdit, QMessageBox, QPushButton, QVBoxLayout
from sqlalchemy import select

from pos_app.config.i18n import tr
from pos_app.database.engine import DatabaseManager
from pos_app.database.models import Permission, Role, RolePermission, User
from pos_app.security.auth import (
    AccountLockedError,
    UserSession,
    evaluate_login_attempt,
    verify_password,
)


class LoginDialog(QDialog):
    def __init__(self, db_manager: DatabaseManager, lang: str = "ar", parent=None) -> None:
        super().__init__(parent)
        self.db_manager = db_manager
        self.lang = lang
        self.session: UserSession | None = None
        self.setWindowTitle(tr("login_title", lang))
        self.setMinimumWidth(380)
        self.setLayoutDirection(Qt.LayoutDirection.RightToLeft if lang == "ar" else Qt.LayoutDirection.LeftToRight)

        layout = QVBoxLayout(self)
        title = QLabel(tr("app_title", lang))
        title.setStyleSheet("font-size: 16px; font-weight: 700; margin-bottom: 8px;")
        layout.addWidget(title)

        form = QFormLayout()
        self.username_input = QLineEdit()
        self.password_input = QLineEdit()
        self.password_input.setEchoMode(QLineEdit.EchoMode.Password)
        form.addRow(tr("username", lang), self.username_input)
        form.addRow(tr("password", lang), self.password_input)
        layout.addLayout(form)

        submit_btn = QPushButton(tr("sign_in", lang))
        submit_btn.setObjectName("PrimaryButton")
        submit_btn.clicked.connect(self._attempt_login)
        layout.addWidget(submit_btn)

    def _attempt_login(self) -> None:
        username = self.username_input.text().strip()
        password = self.password_input.text()
        if not username or not password:
            QMessageBox.warning(self, tr("login_title", self.lang), "Username and password are required.")
            return

        with self.db_manager.session_scope() as db:
            user = db.scalar(select(User).where(User.username == username))
            if user is None or not user.is_active:
                QMessageBox.critical(self, tr("login_title", self.lang), "Invalid credentials.")
                return

            try:
                ok, attempts, locked_until = evaluate_login_attempt(
                    user.failed_attempts,
                    user.locked_until,
                    verify_password(password, user.password_hash),
                )
            except AccountLockedError as exc:
                QMessageBox.critical(self, tr("login_title", self.lang), str(exc))
                return

            user.failed_attempts = attempts
            user.locked_until = locked_until
            if not ok:
                QMessageBox.critical(self, tr("login_title", self.lang), "Invalid password.")
                return

            role = db.get(Role, user.role_id)
            perm_codes = set(
                db.scalars(
                    select(Permission.code)
                    .join(RolePermission, RolePermission.permission_id == Permission.id)
                    .where(RolePermission.role_id == user.role_id)
                ).all()
            )
            self.session = UserSession(
                user_id=user.id,
                store_id=user.store_id,
                branch_id=user.branch_id or 1,
                username=user.username,
                full_name=user.full_name,
                role_name=role.name if role else "User",
                permissions=perm_codes,
            )
            self.accept()
