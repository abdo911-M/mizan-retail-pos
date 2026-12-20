"""Inventory management: stock tracking, warehouse transfers, adjustments, and counts."""
from __future__ import annotations

from decimal import Decimal
from sqlalchemy import select
from sqlalchemy.orm import Session

from pos_app.database.models import Inventory, Product, StockMovement
from pos_app.security.audit import record_audit_event
from pos_app.security.auth import UserSession, require_permission


class InventoryService:
    @require_permission("inventory.adjust")
    def adjust_stock(
        self,
        db: Session,
        *,
        user_session: UserSession,
        warehouse_id: int,
        product_id: int,
        quantity_delta: Decimal,
        reason: str,
        movement_type: str = "ADJUSTMENT",
    ) -> Inventory:
        product = db.get(Product, product_id)
        if product is None or product.store_id != user_session.store_id:
            raise ValueError("Product not found in store.")

        inv = db.scalar(
            select(Inventory).where(
                Inventory.warehouse_id == warehouse_id,
                Inventory.product_id == product_id,
                Inventory.variant_id.is_(None),
            )
        )
        if inv is None:
            inv = Inventory(warehouse_id=warehouse_id, product_id=product_id, quantity=Decimal("0.000"))
            db.add(inv)

        new_qty = inv.quantity + quantity_delta
        if new_qty < 0 and not user_session.has_permission("inventory.negative_stock"):
            raise ValueError("Stock adjustment cannot reduce balance below zero without authorization.")

        old_qty = inv.quantity
        inv.quantity = new_qty

        db.add(
            StockMovement(
                store_id=user_session.store_id,
                warehouse_id=warehouse_id,
                product_id=product_id,
                movement_type=movement_type,
                quantity_delta=quantity_delta,
                unit_cost=product.purchase_price,
                note=reason,
                created_by=user_session.user_id,
            )
        )
        record_audit_event(
            db,
            store_id=user_session.store_id,
            user_id=user_session.user_id,
            action="STOCK_ADJUSTED",
            entity_type="Inventory",
            entity_id=f"{warehouse_id}:{product_id}",
            old_values={"quantity": str(old_qty)},
            new_values={"quantity": str(new_qty), "reason": reason},
        )
        return inv

    @require_permission("inventory.adjust")
    def transfer_stock(
        self,
        db: Session,
        *,
        user_session: UserSession,
        from_warehouse_id: int,
        to_warehouse_id: int,
        product_id: int,
        quantity: Decimal,
        note: str = "Warehouse transfer",
    ) -> None:
        if from_warehouse_id == to_warehouse_id:
            raise ValueError("Source and destination warehouses must differ.")
        if quantity <= 0:
            raise ValueError("Transfer quantity must be positive.")

        self.adjust_stock(
            db,
            user_session=user_session,
            warehouse_id=from_warehouse_id,
            product_id=product_id,
            quantity_delta=-quantity,
            reason=note,
            movement_type="TRANSFER_OUT",
        )
        self.adjust_stock(
            db,
            user_session=user_session,
            warehouse_id=to_warehouse_id,
            product_id=product_id,
            quantity_delta=quantity,
            reason=note,
            movement_type="TRANSFER_IN",
        )
