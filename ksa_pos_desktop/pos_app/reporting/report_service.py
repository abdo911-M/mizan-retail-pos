"""Business analytics and operational reporting service."""
from __future__ import annotations

from decimal import Decimal
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from pos_app.database.models import Category, Inventory, Product, Sale, SaleItem, User


class ReportService:
    def sales_by_employee(self, db: Session, store_id: int) -> list[dict]:
        rows = db.execute(
            select(
                User.full_name,
                func.count(Sale.id),
                func.coalesce(func.sum(Sale.total_incl_vat), 0),
                func.coalesce(func.sum(Sale.gross_profit), 0),
            )
            .join(Sale, Sale.cashier_id == User.id)
            .where(Sale.store_id == store_id, Sale.status == "COMPLETED")
            .group_by(User.id, User.full_name)
        ).all()
        return [
            {
                "employee": r[0],
                "transactions": int(r[1]),
                "total_sales": str(Decimal(str(r[2]))),
                "gross_profit": str(Decimal(str(r[3]))),
            }
            for r in rows
        ]

    def sales_by_category(self, db: Session, store_id: int) -> list[dict]:
        rows = db.execute(
            select(
                Category.name_ar,
                func.coalesce(func.sum(SaleItem.quantity), 0),
                func.coalesce(func.sum(SaleItem.line_total), 0),
            )
            .join(Product, Product.category_id == Category.id)
            .join(SaleItem, SaleItem.product_id == Product.id)
            .join(Sale, Sale.id == SaleItem.sale_id)
            .where(Sale.store_id == store_id, Sale.status == "COMPLETED")
            .group_by(Category.id, Category.name_ar)
        ).all()
        return [
            {
                "category": r[0],
                "units_sold": str(Decimal(str(r[1]))),
                "revenue_incl_vat": str(Decimal(str(r[2]))),
            }
            for r in rows
        ]

    def inventory_valuation(self, db: Session, store_id: int) -> list[dict]:
        rows = db.execute(
            select(Product.sku, Product.name_ar, Product.purchase_price, Inventory.quantity)
            .join(Inventory, Inventory.product_id == Product.id)
            .where(Product.store_id == store_id)
        ).all()
        return [
            {
                "sku": r[0],
                "product": r[1],
                "unit_cost": str(r[2]),
                "quantity": str(r[3]),
                "valuation": str((Decimal(str(r[2])) * Decimal(str(r[3]))).quantize(Decimal("0.01"))),
            }
            for r in rows
        ]
