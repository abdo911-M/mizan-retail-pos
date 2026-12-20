"""Exact Decimal financial & VAT calculator for Saudi POS transactions."""
from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP

TWO_DP = Decimal("0.01")


def q2(value: Decimal) -> Decimal:
    return value.quantize(TWO_DP, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class CartLineInput:
    product_id: int
    name: str
    quantity: Decimal
    unit_price: Decimal
    unit_cost: Decimal
    vat_rate: Decimal = Decimal("0.15")
    is_tax_inclusive: bool = True
    discount_amount: Decimal = Decimal("0.00")


@dataclass(frozen=True)
class CalculatedLine:
    product_id: int
    name: str
    quantity: Decimal
    unit_price: Decimal
    unit_cost: Decimal
    discount_amount: Decimal
    subtotal_excl_vat: Decimal
    vat_amount: Decimal
    line_total_incl_vat: Decimal
    line_cogs: Decimal


@dataclass(frozen=True)
class CartSummary:
    lines: list[CalculatedLine]
    subtotal_excl_vat: Decimal
    total_discount: Decimal
    vat_amount: Decimal
    total_incl_vat: Decimal
    total_cogs: Decimal
    gross_profit: Decimal


def calculate_line(item: CartLineInput) -> CalculatedLine:
    if item.quantity <= 0:
        raise ValueError("Line quantity must be positive.")
    if item.unit_price < 0:
        raise ValueError("Unit price cannot be negative.")
    if item.discount_amount < 0:
        raise ValueError("Discount cannot be negative.")

    gross_nominal = q2(item.quantity * item.unit_price)
    net_after_discount = q2(gross_nominal - item.discount_amount)
    if net_after_discount < Decimal("0.00"):
        raise ValueError("Discount cannot exceed line gross amount.")

    if item.is_tax_inclusive:
        divisor = Decimal("1.00") + item.vat_rate
        subtotal_excl = q2(net_after_discount / divisor)
        vat_amt = q2(net_after_discount - subtotal_excl)
        total_incl = net_after_discount
    else:
        subtotal_excl = net_after_discount
        vat_amt = q2(subtotal_excl * item.vat_rate)
        total_incl = q2(subtotal_excl + vat_amt)

    cogs = q2(item.quantity * item.unit_cost)
    return CalculatedLine(
        product_id=item.product_id,
        name=item.name,
        quantity=item.quantity,
        unit_price=item.unit_price,
        unit_cost=item.unit_cost,
        discount_amount=item.discount_amount,
        subtotal_excl_vat=subtotal_excl,
        vat_amount=vat_amt,
        line_total_incl_vat=total_incl,
        line_cogs=cogs,
    )


def calculate_cart_summary(
    items: list[CartLineInput],
    invoice_discount: Decimal = Decimal("0.00"),
) -> CartSummary:
    if not items:
        raise ValueError("Cart cannot be empty.")
    if invoice_discount < 0:
        raise ValueError("Invoice discount cannot be negative.")

    calculated_lines = [calculate_line(i) for i in items]
    raw_subtotal = sum((l.subtotal_excl_vat for l in calculated_lines), Decimal("0.00"))
    raw_vat = sum((l.vat_amount for l in calculated_lines), Decimal("0.00"))
    raw_total = sum((l.line_total_incl_vat for l in calculated_lines), Decimal("0.00"))
    line_discounts = sum((l.discount_amount for l in calculated_lines), Decimal("0.00"))
    total_cogs = sum((l.line_cogs for l in calculated_lines), Decimal("0.00"))

    if invoice_discount > raw_total:
        raise ValueError("Invoice discount exceeds cart total.")

    if invoice_discount > Decimal("0.00") and raw_total > Decimal("0.00"):
        ratio = (raw_total - invoice_discount) / raw_total
        adj_subtotal = q2(raw_subtotal * ratio)
        adj_total = q2(raw_total - invoice_discount)
        adj_vat = q2(adj_total - adj_subtotal)
    else:
        adj_subtotal = q2(raw_subtotal)
        adj_vat = q2(raw_vat)
        adj_total = q2(raw_total)

    gross_profit = q2(adj_subtotal - total_cogs)
    return CartSummary(
        lines=calculated_lines,
        subtotal_excl_vat=adj_subtotal,
        total_discount=q2(line_discounts + invoice_discount),
        vat_amount=adj_vat,
        total_incl_vat=adj_total,
        total_cogs=q2(total_cogs),
        gross_profit=gross_profit,
    )


def validate_split_payments(
    total_due: Decimal,
    payments: list[tuple[str, Decimal, Decimal]],  # (method, amount, tendered)
) -> Decimal:
    """Validates payment rows against total_due and returns total cash change."""
    if not payments:
        raise ValueError("At least one payment entry is required.")
    paid_sum = Decimal("0.00")
    total_change = Decimal("0.00")
    for method, amount, tendered in payments:
        if amount <= 0:
            raise ValueError(f"Payment amount for {method} must be positive.")
        if tendered < amount:
            raise ValueError(f"Tendered amount cannot be less than applied amount for {method}.")
        if method != "CASH" and tendered != amount:
            raise ValueError(f"Non-cash payment {method} cannot have change tendered.")
        paid_sum += amount
        if method == "CASH":
            total_change += q2(tendered - amount)
    if q2(paid_sum) != q2(total_due):
        raise ValueError(f"Paid sum ({paid_sum}) does not equal invoice total ({total_due}).")
    return q2(total_change)
