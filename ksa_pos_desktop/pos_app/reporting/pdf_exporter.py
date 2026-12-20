"""PDF and 80mm thermal receipt exporter using ReportLab + Arabic reshaping."""
from __future__ import annotations

from pathlib import Path
from typing import Iterable

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas

try:
    import arabic_reshaper
    from bidi.algorithm import get_display

    def shape_ar(text: str) -> str:
        return get_display(arabic_reshaper.reshape(text))
except ImportError:  # pragma: no cover
    def shape_ar(text: str) -> str:
        return text


def export_thermal_receipt_pdf(
    output_path: Path,
    *,
    store_name: str,
    vat_number: str,
    invoice_number: str,
    issued_at_str: str,
    items: Iterable[tuple[str, str, str]],
    subtotal_excl: str,
    vat_amount: str,
    total_incl: str,
    footer_note: str = "شكراً لتسوقكم معنا",
) -> Path:
    width = 80 * mm
    height = 200 * mm
    c = canvas.Canvas(str(output_path), pagesize=(width, height))
    y = height - 10 * mm

    c.setFont("Helvetica-Bold", 11)
    c.drawCentredString(width / 2, y, shape_ar(store_name))
    y -= 6 * mm
    c.setFont("Helvetica", 8)
    c.drawCentredString(width / 2, y, f"VAT: {vat_number}")
    y -= 5 * mm
    c.drawCentredString(width / 2, y, f"{invoice_number} | {issued_at_str}")
    y -= 6 * mm
    c.line(4 * mm, y, width - 4 * mm, y)
    y -= 5 * mm

    for name, qty, line_total in items:
        c.drawString(5 * mm, y, f"{shape_ar(name)} x{qty}")
        c.drawRightString(width - 5 * mm, y, f"{line_total} SAR")
        y -= 4.5 * mm

    y -= 2 * mm
    c.line(4 * mm, y, width - 4 * mm, y)
    y -= 5 * mm
    c.drawString(5 * mm, y, "Subtotal (Excl. VAT):")
    c.drawRightString(width - 5 * mm, y, f"{subtotal_excl} SAR")
    y -= 4.5 * mm
    c.drawString(5 * mm, y, "VAT 15%:")
    c.drawRightString(width - 5 * mm, y, f"{vat_amount} SAR")
    y -= 5 * mm
    c.setFont("Helvetica-Bold", 10)
    c.drawString(5 * mm, y, "Total (Incl. VAT):")
    c.drawRightString(width - 5 * mm, y, f"{total_incl} SAR")
    y -= 8 * mm
    c.setFont("Helvetica", 8)
    c.drawCentredString(width / 2, y, shape_ar(footer_note))
    c.save()
    return output_path


def export_a4_report_pdf(output_path: Path, title: str, rows: list[dict]) -> Path:
    c = canvas.Canvas(str(output_path), pagesize=A4)
    width, height = A4
    y = height - 20 * mm
    c.setFont("Helvetica-Bold", 14)
    c.drawString(20 * mm, y, shape_ar(title))
    y -= 10 * mm
    c.setFont("Helvetica", 9)
    for row in rows:
        line = " | ".join(f"{k}: {v}" for k, v in row.items())
        c.drawString(20 * mm, y, shape_ar(line[:110]))
        y -= 6 * mm
        if y < 20 * mm:
            c.showPage()
            y = height - 20 * mm
    c.save()
    return output_path
