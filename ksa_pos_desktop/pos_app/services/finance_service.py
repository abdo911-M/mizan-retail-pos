"""Financial management service: COGS, gross profit, operating expenses, and net profit."""
from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from pos_app.database.models import Expense, Sale
from pos_app.services.pos_calculator import q2


@dataclass(frozen=True)
class ProfitLossSummary:
    gross_sales_incl_vat: Decimal
    net_sales_excl_vat: Decimal
    vat_collected: Decimal
    cost_of_goods_sold: Decimal
    gross_profit: Decimal
    operating_expenses: Decimal
    net_profit: Decimal


def compute_profit_and_loss(db: Session, store_id: int) -> ProfitLossSummary:
    """Strictly separates Sales Revenue from COGS, Operating Expenses, and Net Profit."""
    sales_row = db.execute(
        select(
            func.coalesce(func.sum(Sale.total_incl_vat), 0),
            func.coalesce(func.sum(Sale.subtotal_excl_vat), 0),
            func.coalesce(func.sum(Sale.vat_amount), 0),
            func.coalesce(func.sum(Sale.total_cogs), 0),
        ).where(Sale.store_id == store_id, Sale.status.in_(["COMPLETED", "RETURNED"]))
    ).one()

    expenses_total = Decimal(
        str(db.scalar(select(func.coalesce(func.sum(Expense.amount), 0)).where(Expense.store_id == store_id)) or 0)
    )

    gross_sales = q2(Decimal(str(sales_row[0])))
    net_sales = q2(Decimal(str(sales_row[1])))
    vat_collected = q2(Decimal(str(sales_row[2])))
    cogs = q2(Decimal(str(sales_row[3])))
    gross_profit = q2(net_sales - cogs)
    op_exp = q2(expenses_total)
    net_profit = q2(gross_profit - op_exp)

    return ProfitLossSummary(
        gross_sales_incl_vat=gross_sales,
        net_sales_excl_vat=net_sales,
        vat_collected=vat_collected,
        cost_of_goods_sold=cogs,
        gross_profit=gross_profit,
        operating_expenses=op_exp,
        net_profit=net_profit,
    )
