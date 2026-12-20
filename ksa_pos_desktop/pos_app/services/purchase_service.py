"""Purchase orders, supplier invoices, partial payments, and purchase returns."""
from __future__ import annotations

from decimal import Decimal
from sqlalchemy import select
from sqlalchemy.orm import Session

from pos_app.database.models import Inventory, Product, Purchase, PurchaseItem, StockMovement, Supplier
from pos_app.security.audit import record_audit_event
from pos_app.security.auth import UserSession, require_permission
from pos_app.services.pos_calculator import q2


class PurchaseService:
    @require_permission("purchases.manage")
    def receive_purchase_invoice(
        self,
        db: Session,
        *,
        user_session: UserSession,
        supplier_id: int,
        warehouse_id: int,
        invoice_number: str,
        lines: list[tuple[int, Decimal, Decimal]],  # (product_id, qty, unit_cost)
        paid_amount: Decimal = Decimal("0.00"),
        vat_rate: Decimal = Decimal("0.15"),
    ) -> Purchase:
        supplier = db.get(Supplier, supplier_id)
        if supplier is None or supplier.store_id != user_session.store_id:
            raise ValueError("Supplier not found.")

        subtotal = Decimal("0.00")
        vat_total = Decimal("0.00")
        prepared_items: list[tuple[Product, Decimal, Decimal, Decimal, Decimal]] = []

        for product_id, qty, unit_cost in lines:
            if qty <= 0 or unit_cost < 0:
                raise ValueError("Purchase line quantity must be positive and cost non-negative.")
            product = db.get(Product, product_id)
            if product is None or product.store_id != user_session.store_id:
                raise ValueError(f"Product {product_id} not found.")
            line_sub = q2(qty * unit_cost)
            line_vat = q2(line_sub * vat_rate)
            line_tot = q2(line_sub + line_vat)
            subtotal += line_sub
            vat_total += line_vat
            prepared_items.append((product, qty, unit_cost, line_vat, line_tot))

        total_amount = q2(subtotal + vat_total)
        status = "PAID" if paid_amount >= total_amount else ("PARTIAL" if paid_amount > 0 else "RECEIVED")

        purchase = Purchase(
            store_id=user_session.store_id,
            branch_id=user_session.branch_id,
            warehouse_id=warehouse_id,
            supplier_id=supplier_id,
            invoice_number=invoice_number,
            status=status,
            subtotal=q2(subtotal),
            vat_amount=q2(vat_total),
            total_amount=total_amount,
            paid_amount=q2(paid_amount),
            created_by=user_session.user_id,
        )
        db.add(purchase)
        db.flush()

        for product, qty, unit_cost, line_vat, line_tot in prepared_items:
            db.add(
                PurchaseItem(
                    purchase_id=purchase.id,
                    product_id=product.id,
                    quantity=qty,
                    unit_cost=unit_cost,
                    vat_amount=line_vat,
                    line_total=line_tot,
                )
            )
            inv = db.scalar(
                select(Inventory).where(
                    Inventory.warehouse_id == warehouse_id,
                    Inventory.product_id == product.id,
                    Inventory.variant_id.is_(None),
                )
            )
            if inv is None:
                inv = Inventory(warehouse_id=warehouse_id, product_id=product.id, quantity=Decimal("0.000"))
                db.add(inv)
            inv.quantity += qty
            product.purchase_price = unit_cost

            db.add(
                StockMovement(
                    store_id=user_session.store_id,
                    warehouse_id=warehouse_id,
                    product_id=product.id,
                    movement_type="PURCHASE",
                    quantity_delta=qty,
                    unit_cost=unit_cost,
                    reference_type="PURCHASE",
                    reference_id=purchase.id,
                    created_by=user_session.user_id,
                )
            )

        outstanding = q2(total_amount - paid_amount)
        supplier.balance = q2(supplier.balance + outstanding)

        record_audit_event(
            db,
            store_id=user_session.store_id,
            user_id=user_session.user_id,
            action="PURCHASE_RECEIVED",
            entity_type="Purchase",
            entity_id=purchase.id,
            new_values={"invoice_number": invoice_number, "total": str(total_amount)},
        )
        return purchase
