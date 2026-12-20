"""PySide6 Executive Dashboard View backed by SQLAlchemy queries."""
from __future__ import annotations

from PySide6.QtWidgets import QFrame, QGridLayout, QLabel, QTableWidget, QTableWidgetItem, QVBoxLayout, QWidget
from sqlalchemy import func, select

from pos_app.config.i18n import tr
from pos_app.database.engine import DatabaseManager
from pos_app.database.models import Inventory, Product, Sale
from pos_app.security.auth import UserSession
from pos_app.services.finance_service import compute_profit_and_loss


class DashboardView(QWidget):
    def __init__(self, db_manager: DatabaseManager, session: UserSession, lang: str = "ar") -> None:
        super().__init__()
        self.db_manager = db_manager
        self.session = session
        self.lang = lang

        root = QVBoxLayout(self)
        self.kpi_grid = QGridLayout()
        root.addLayout(self.kpi_grid)

        self.recent_table = QTableWidget(0, 4)
        self.recent_table.setHorizontalHeaderLabels(["Invoice", "Subtotal", "VAT (15%)", "Total (SAR)"])
        root.addWidget(self.recent_table)
        self.refresh()

    def refresh(self) -> None:
        with self.db_manager.session_scope() as db:
            pnl = compute_profit_and_loss(db, self.session.store_id)
            tx_count = db.scalar(
                select(func.count(Sale.id)).where(Sale.store_id == self.session.store_id, Sale.status == "COMPLETED")
            ) or 0
            low_stock = db.scalar(
                select(func.count(Inventory.id))
                .join(Product, Product.id == Inventory.product_id)
                .where(Product.store_id == self.session.store_id, Inventory.quantity <= Product.min_stock_level)
            ) or 0
            recent_sales = db.scalars(
                select(Sale)
                .where(Sale.store_id == self.session.store_id)
                .order_by(Sale.created_at.desc())
                .limit(10)
            ).all()

        cards = [
            (tr("today_sales", self.lang), f"{pnl.gross_sales_incl_vat} {tr('currency', self.lang)}"),
            (tr("gross_profit", self.lang), f"{pnl.gross_profit} {tr('currency', self.lang)}"),
            (tr("net_profit", self.lang), f"{pnl.net_profit} {tr('currency', self.lang)}"),
            (tr("transactions_count", self.lang), str(tx_count)),
            (tr("low_stock_alerts", self.lang), str(low_stock)),
        ]
        while self.kpi_grid.count():
            item = self.kpi_grid.takeAt(0)
            if item.widget():
                item.widget().deleteLater()

        for idx, (label, val) in enumerate(cards):
            card = QFrame()
            card.setObjectName("Card")
            vbox = QVBoxLayout(card)
            lbl = QLabel(label)
            val_lbl = QLabel(val)
            val_lbl.setStyleSheet("font-size: 20px; font-weight: 700;")
            vbox.addWidget(lbl)
            vbox.addWidget(val_lbl)
            self.kpi_grid.addWidget(card, 0, idx)

        self.recent_table.setRowCount(len(recent_sales))
        for r_idx, sale in enumerate(recent_sales):
            self.recent_table.setItem(r_idx, 0, QTableWidgetItem(sale.invoice_number))
            self.recent_table.setItem(r_idx, 1, QTableWidgetItem(str(sale.subtotal_excl_vat)))
            self.recent_table.setItem(r_idx, 2, QTableWidgetItem(str(sale.vat_amount)))
            self.recent_table.setItem(r_idx, 3, QTableWidgetItem(str(sale.total_incl_vat)))
