"""Automated tests for POS VAT math, discounts, COGS, split payments, and edge cases."""
from __future__ import annotations

from decimal import Decimal
import unittest

from pos_app.services.pos_calculator import (
    CartLineInput,
    calculate_cart_summary,
    calculate_line,
    validate_split_payments,
)


class TestPosCalculator(unittest.TestCase):
    def test_tax_inclusive_vat_15_percent(self) -> None:
        line = calculate_line(
            CartLineInput(
                product_id=1,
                name="قهوة عربية",
                quantity=Decimal("2"),
                unit_price=Decimal("115.00"),
                unit_cost=Decimal("60.00"),
                vat_rate=Decimal("0.15"),
                is_tax_inclusive=True,
            )
        )
        self.assertEqual(line.line_total_incl_vat, Decimal("230.00"))
        self.assertEqual(line.subtotal_excl_vat, Decimal("200.00"))
        self.assertEqual(line.vat_amount, Decimal("30.00"))
        self.assertEqual(line.line_cogs, Decimal("120.00"))

    def test_tax_exclusive_vat_15_percent(self) -> None:
        line = calculate_line(
            CartLineInput(
                product_id=2,
                name="سماعة ذكية",
                quantity=Decimal("1"),
                unit_price=Decimal("100.00"),
                unit_cost=Decimal("55.00"),
                vat_rate=Decimal("0.15"),
                is_tax_inclusive=False,
            )
        )
        self.assertEqual(line.subtotal_excl_vat, Decimal("100.00"))
        self.assertEqual(line.vat_amount, Decimal("15.00"))
        self.assertEqual(line.line_total_incl_vat, Decimal("115.00"))

    def test_cart_discount_and_gross_profit(self) -> None:
        summary = calculate_cart_summary(
            [
                CartLineInput(1, "Item A", Decimal("2"), Decimal("115.00"), Decimal("50.00"), is_tax_inclusive=True),
            ],
            invoice_discount=Decimal("23.00"),
        )
        self.assertEqual(summary.total_incl_vat, Decimal("207.00"))
        self.assertEqual(summary.subtotal_excl_vat, Decimal("180.00"))
        self.assertEqual(summary.vat_amount, Decimal("27.00"))
        self.assertEqual(summary.total_cogs, Decimal("100.00"))
        self.assertEqual(summary.gross_profit, Decimal("80.00"))

    def test_split_payment_and_change(self) -> None:
        change = validate_split_payments(
            Decimal("230.00"),
            [
                ("MADA", Decimal("130.00"), Decimal("130.00")),
                ("CASH", Decimal("100.00"), Decimal("150.00")),
            ],
        )
        self.assertEqual(change, Decimal("50.00"))

    def test_split_payment_mismatch_raises(self) -> None:
        with self.assertRaises(ValueError):
            validate_split_payments(Decimal("200.00"), [("CASH", Decimal("150.00"), Decimal("150.00"))])

    def test_invalid_discount_exceeding_total_raises(self) -> None:
        with self.assertRaises(ValueError):
            calculate_cart_summary(
                [CartLineInput(1, "Item", Decimal("1"), Decimal("50.00"), Decimal("20.00"))],
                invoice_discount=Decimal("60.00"),
            )


if __name__ == "__main__":
    unittest.main()
