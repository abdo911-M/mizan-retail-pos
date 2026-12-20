"""PySide6 Main Window with RTL/LTR support, Light/Dark theme switching, and modular sidebar."""
from __future__ import annotations

from PySide6.QtCore import Qt
from PySide6.QtWidgets import (
    QFrame,
    QHBoxLayout,
    QLabel,
    QMainWindow,
    QPushButton,
    QStackedWidget,
    QVBoxLayout,
    QWidget,
)

from pos_app.config.i18n import tr
from pos_app.config.settings import AppConfig
from pos_app.config.theme_manager import build_stylesheet
from pos_app.database.engine import DatabaseManager
from pos_app.security.auth import UserSession
from pos_app.ui.dashboard_view import DashboardView
from pos_app.ui.pos_view import PosView


class MainWindow(QMainWindow):
    def __init__(self, config: AppConfig, db_manager: DatabaseManager, session: UserSession) -> None:
        super().__init__()
        self.config = config
        self.db_manager = db_manager
        self.session = session
        self.lang = config.default_language
        self.theme = config.default_theme

        self.setWindowTitle(tr("app_title", self.lang))
        self.resize(1360, 860)
        self._apply_ui_state()

        central = QWidget()
        self.setCentralWidget(central)
        shell = QHBoxLayout(central)

        sidebar = QFrame()
        sidebar.setObjectName("Sidebar")
        sidebar.setFixedWidth(250)
        sb_layout = QVBoxLayout(sidebar)

        brand = QLabel(config.app_name_ar if self.lang == "ar" else config.app_name_en)
        brand.setStyleSheet("font-size: 16px; font-weight: 700; padding: 10px 6px;")
        sb_layout.addWidget(brand)

        self.stack = QStackedWidget()
        self.dashboard_view = DashboardView(db_manager, session, self.lang)
        self.pos_view = PosView(db_manager, session, self.lang)
        self.stack.addWidget(self.dashboard_view)
        self.stack.addWidget(self.pos_view)

        nav_items = [
            (tr("nav_dashboard", self.lang), 0),
            (tr("nav_pos", self.lang), 1),
        ]
        for label, index in nav_items:
            btn = QPushButton(label)
            btn.clicked.connect(lambda _checked=False, idx=index: self._switch_page(idx))
            sb_layout.addWidget(btn)

        sb_layout.addStretch(1)

        theme_btn = QPushButton("Toggle Light / Dark")
        theme_btn.clicked.connect(self._toggle_theme)
        sb_layout.addWidget(theme_btn)

        shell.addWidget(sidebar)
        shell.addWidget(self.stack, stretch=1)

    def _switch_page(self, index: int) -> None:
        if index == 0:
            self.dashboard_view.refresh()
        self.stack.setCurrentIndex(index)

    def _toggle_theme(self) -> None:
        self.theme = "dark" if self.theme == "light" else "light"
        self._apply_ui_state()

    def _apply_ui_state(self) -> None:
        direction = Qt.LayoutDirection.RightToLeft if self.lang == "ar" else Qt.LayoutDirection.LeftToRight
        self.setLayoutDirection(direction)
        self.setStyleSheet(build_stylesheet(self.theme, self.config.accent_color))
