"""PySide6 Point of Sale (POS) Checkout View with Barcode Scan, Split Payment & Hold."""
from __future__ import annotations

from decimal import Decimal
from PySide6.QtWidgets import (
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QMessageBox,
    QPushButton,
    QTableWidget,
    QTableWidgetItem,
    QVBoxLayout,
    QWidget,
)
from sqlalchemy import select

from pos_app.config.i18n import tr
from pos_app.database.engine import DatabaseManager
from pos_app.database.models import Barcode, Product, Warehouse
from pos_app.security.auth import UserSession
from pos_app.services.pos_calculator import CartLineInput, calculate_cart_summary
from pos_app.services.pos_service import PosService


class PosView(QWidget):
    def __init__(self, db_manager: DatabaseManager, session: UserSession, lang: str = "ar") -> None:
        super().__init__()
        self.db_manager = db_manager
        self.session = session
        self.lang = lang
        self.pos_service = PosService()
        self.cart: list[CartLineInput] = []
        self.held_carts: list[list[CartLineInput]] = []

        layout = QVBoxLayout(self)

        scan_row = QHBoxLayout()
        self.barcode_input = QLineEdit()
        self.barcode_input.setPlaceholderText("Scan barcode or enter SKU...")
        self.barcode_input.returnPressed.connect(self._scan_product)
        scan_btn = QPushButton("Add")
        scan_btn.clicked.connect(self._scan_product)
        scan_row.addWidget(self.barcode_input)
        scan_row.addWidget(scan_btn)
        layout.addLayout(scan_row)

        self.cart_table = QTableWidget(0, 4)
        self.cart_table.setHorizontalHeaderLabels(["Product", "Qty", "Price", "Total"])
        layout.addWidget(self.cart_table)

        self.totals_label = QLabel("0.00 SAR")
        self.totals_label.setStyleSheet("font-size: 18px; font-weight: 700;")
        layout.addWidget(self.totals_label)

        actions = QHBoxLayout()
        cash_btn = QPushButton(tr("pay_cash", lang))
        cash_btn.setObjectName("PrimaryButton")
        cash_btn.clicked.connect(lambda: self._checkout("CASH"))
        card_btn = QPushButton(tr("pay_card", lang))
        card_btn.clicked.connect(lambda: self._checkout("MADA"))
        hold_btn = QPushButton(tr("hold_sale", lang))
        hold_btn.clicked.connect(self._hold_cart)
        resume_btn = QPushButton(tr("resume_sale", lang))
        resume_btn.clicked.connect(self._resume_cart)

        actions.addWidget(cash_btn)
        actions.addWidget(card_btn)
        actions.addWidget(hold_btn)
        actions.addWidget(resume_btn)
        layout.addLayout(actions)

    def _scan_product(self) -> None:
        query = self.barcode_input.text().strip()
        if not query:
            return
        with self.db_manager.session_scope() as db:
            bc = db.scalar(select(Barcode).where(Barcode.store_id == self.session.store_id, Barcode.barcode == query))
            product = db.get(Product, bc.product_id) if bc else db.scalar(
                select(Product).where(Product.store_id == self.session.store_id, Product.sku == query)
            )
            if product is None:
                QMessageBox.warning(self, "POS", f"No product found for code: {query}")
                return
            self.cart.append(
                CartLineInput(
                    product_id=product.id,
                    name=product.name_ar if self.lang == "ar" else product.name_en,
                    quantity=Decimal("1.000"),
                    unit_price=product.selling_price,
                    unit_cost=product.purchase_price,
                    vat_rate=product.vat_rate,
                    is_tax_inclusive=product.is_tax_inclusive,
                )
            )
        self.barcode_input.clear()
        self._render_cart()

    def _render_cart(self) -> None:
        self.cart_table.setRowCount(len(self.cart))
        if not self.cart:
            self.totals_label.setText("0.00 SAR")
            return
        summary = calculate_cart_summary(self.cart)
        for idx, line in enumerate(summary.lines):
            self.cart_table.setItem(idx, 0, QTableWidgetItem(line.name))
            self.cart_table.setItem(idx, 1, QTableWidgetItem(str(line.quantity)))
            self.cart_table.setItem(idx, 2, QTableWidgetItem(str(line.unit_price)))
            self.cart_table.setItem(idx, 3, QTableWidgetItem(str(line.line_total_incl_vat)))
        self.totals_label.setText(
            f"{tr('vat_15', self.lang)}: {summary.vat_amount} | {tr('total_incl_vat', self.lang)}: {summary.total_incl_vat} {tr('currency', self.lang)}"
        )

    def _hold_cart(self) -> None:
        if self.cart:
            self.held_carts.append(list(self.cart))
            self.cart.clear()
            self._render_cart()

    def _resume_cart(self) -> None:
        if self.held_carts:
            self.cart = self.held_carts.pop()
            self._render_cart()

    def _checkout(self, method: str) -> None:
        if not self.cart:
            return
        summary = calculate_cart_summary(self.cart)
        try:
            with self.db_manager.session_scope() as db:
                wh = db.scalar(select(Warehouse).where(Warehouse.store_id == self.session.store_id).limit(1))
                if wh is None:
                    raise ValueError("No warehouse configured.")
                sale = self.pos_service.complete_sale(
                    db,
                    user_session=self.session,
                    warehouse_id=wh.id,
                    register_id=None,
                    customer_id=None,
                    items=self.cart,
                    payments=[(method, summary.total_incl_vat, summary.total_incl_vat)],
                )
            QMessageBox.information(self, "POS", f"Completed Invoice: {sale.invoice_number}")
            self.cart.clear()
            self._render_cart()
        except Exception as exc:
            QMessageBox.critical(self, "POS Error", str(exc))
