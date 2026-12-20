"""Transactional POS service: checkout, hold/resume, returns, and supervised cancellations."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from pos_app.database.models import (
    CashMovement,
    CashRegister,
    Inventory,
    Invoice,
    Payment,
    Product,
    Sale,
    SaleItem,
    StockMovement,
    Store,
)
from pos_app.security.audit import record_audit_event
from pos_app.security.auth import UserSession, require_permission
from pos_app.services.pos_calculator import (
    CartLineInput,
    calculate_cart_summary,
    validate_split_payments,
)
from pos_app.zatca.tlv_qr import ZatcaQrPayload, generate_zatca_tlv_base64
from pos_app.zatca.ubl_xml import (
    ZatcaInvoiceData,
    build_ubl_invoice_xml,
    compute_genesis_pih,
    compute_invoice_hash,
)


class InsufficientStockError(ValueError):
    """Raised when stock deduction would result in negative inventory without override."""


class PosService:
    @require_permission("pos.sell")
    def complete_sale(
        self,
        db: Session,
        *,
        user_session: UserSession,
        warehouse_id: int,
        register_id: int | None,
        customer_id: int | None,
        items: list[CartLineInput],
        payments: list[tuple[str, Decimal, Decimal]],
        invoice_discount: Decimal = Decimal("0.00"),
        allow_negative_stock: bool = False,
        sale_type: str = "RETAIL",
    ) -> Sale:
        if allow_negative_stock and not user_session.has_permission("inventory.negative_stock"):
            raise PermissionError("Supervisor authorization required for negative stock.")
        if invoice_discount > 0 and not user_session.has_permission("pos.discount"):
            raise PermissionError("Permission 'pos.discount' required for manual discounts.")

        summary = calculate_cart_summary(items, invoice_discount=invoice_discount)
        validate_split_payments(summary.total_incl_vat, payments)

        store = db.get(Store, user_session.store_id)
        if store is None:
            raise ValueError("Store configuration missing.")

        next_seq = (
            db.scalar(select(func.coalesce(func.max(Sale.sequence_number), 0)).where(Sale.store_id == store.id))
            or 0
        ) + 1
        invoice_number = f"INV-{store.code}-{next_seq:06d}"

        sale = Sale(
            store_id=store.id,
            branch_id=user_session.branch_id,
            warehouse_id=warehouse_id,
            register_id=register_id,
            cashier_id=user_session.user_id,
            customer_id=customer_id,
            invoice_number=invoice_number,
            sequence_number=next_seq,
            sale_type=sale_type,
            status="COMPLETED",
            subtotal_excl_vat=summary.subtotal_excl_vat,
            discount_amount=summary.total_discount,
            vat_amount=summary.vat_amount,
            total_incl_vat=summary.total_incl_vat,
            total_cogs=summary.total_cogs,
            gross_profit=summary.gross_profit,
        )
        db.add(sale)
        db.flush()

        for line in summary.lines:
            product = db.get(Product, line.product_id)
            if product is None or product.store_id != store.id:
                raise ValueError(f"Product {line.product_id} not found.")

            inv = db.scalar(
                select(Inventory).where(
                    Inventory.warehouse_id == warehouse_id,
                    Inventory.product_id == product.id,
                    Inventory.variant_id.is_(None),
                )
            )
            current_qty = inv.quantity if inv else Decimal("0.000")
            if current_qty < line.quantity and not allow_negative_stock:
                raise InsufficientStockError(
                    f"Insufficient stock for {product.name_en}: available {current_qty}, requested {line.quantity}"
                )

            if inv is None:
                inv = Inventory(warehouse_id=warehouse_id, product_id=product.id, quantity=Decimal("0.000"))
                db.add(inv)
            inv.quantity = current_qty - line.quantity

            db.add(
                StockMovement(
                    store_id=store.id,
                    warehouse_id=warehouse_id,
                    product_id=product.id,
                    movement_type="SALE",
                    quantity_delta=-line.quantity,
                    unit_cost=line.unit_cost,
                    reference_type="SALE",
                    reference_id=sale.id,
                    created_by=user_session.user_id,
                )
            )
            db.add(
                SaleItem(
                    sale_id=sale.id,
                    product_id=product.id,
                    product_name_snapshot=line.name,
                    quantity=line.quantity,
                    unit_price=line.unit_price,
                    unit_cost_snapshot=line.unit_cost,
                    discount_amount=line.discount_amount,
                    vat_rate=product.vat_rate,
                    vat_amount=line.vat_amount,
                    line_total=line.line_total_incl_vat,
                )
            )

        for method, amount, tendered in payments:
            change_amt = tendered - amount if method == "CASH" else Decimal("0.00")
            db.add(
                Payment(
                    sale_id=sale.id,
                    method=method,
                    amount=amount,
                    tendered_amount=tendered,
                    change_amount=change_amt,
                )
            )
            if method == "CASH" and register_id is not None:
                reg = db.get(CashRegister, register_id)
                if reg and reg.status == "OPEN":
                    reg.expected_closing_balance += amount
                    db.add(
                        CashMovement(
                            register_id=register_id,
                            movement_type="SALE_CASH",
                            amount=amount,
                            reason=invoice_number,
                            created_by=user_session.user_id,
                        )
                    )

        # Generate separated ZATCA invoice artifact (TLV QR + UBL XML + hash chain)
        now_utc = datetime.now(timezone.utc)
        vat_num = store.vat_number or "300000000000003"
        qr_b64 = generate_zatca_tlv_base64(
            ZatcaQrPayload(
                seller_name=store.name_ar,
                vat_number=vat_num,
                timestamp_iso=now_utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
                invoice_total=summary.total_incl_vat,
                vat_total=summary.vat_amount,
            )
        )
        prev_inv = db.scalar(select(Invoice).order_by(Invoice.icv.desc()).limit(1))
        pih = prev_inv.current_invoice_hash if prev_inv else compute_genesis_pih()
        icv = (prev_inv.icv + 1) if prev_inv else 1
        inv_uuid = str(uuid.uuid4())
        ubl_xml = build_ubl_invoice_xml(
            ZatcaInvoiceData(
                invoice_number=invoice_number,
                uuid=inv_uuid,
                issue_date=now_utc.strftime("%Y-%m-%d"),
                issue_time=now_utc.strftime("%H:%M:%S"),
                invoice_type_code="388",
                sub_type="0200000",
                icv=icv,
                previous_invoice_hash=pih,
                seller_name=store.name_ar,
                seller_vat_number=vat_num,
                buyer_name=None,
                buyer_vat_number=None,
                subtotal_excl_vat=summary.subtotal_excl_vat,
                vat_amount=summary.vat_amount,
                total_incl_vat=summary.total_incl_vat,
                qr_tlv_base64=qr_b64,
            )
        )
        db.add(
            Invoice(
                sale_id=sale.id,
                uuid=inv_uuid,
                invoice_type_code="388",
                sub_type="0200000",
                icv=icv,
                previous_invoice_hash=pih,
                current_invoice_hash=compute_invoice_hash(ubl_xml.encode("utf-8")),
                zatca_qr_tlv_base64=qr_b64,
                ubl_xml=ubl_xml,
            )
        )
        record_audit_event(
            db,
            store_id=store.id,
            user_id=user_session.user_id,
            action="SALE_COMPLETED",
            entity_type="Sale",
            entity_id=sale.id,
            new_values={"invoice_number": invoice_number, "total": str(summary.total_incl_vat)},
        )
        return sale

    @require_permission("pos.return")
    def issue_credit_note_return(
        self,
        db: Session,
        *,
        user_session: UserSession,
        original_sale_id: int,
        reason: str,
    ) -> Sale:
        """Never deletes finalized sales; creates a negative Credit Note reversal."""
        orig = db.get(Sale, original_sale_id)
        if orig is None or orig.status != "COMPLETED":
            raise ValueError("Only completed sales can be returned via credit note.")

        next_seq = (
            db.scalar(select(func.coalesce(func.max(Sale.sequence_number), 0)).where(Sale.store_id == orig.store_id))
            or 0
        ) + 1
        cn_number = f"CN-{next_seq:06d}"
        credit_note = Sale(
            store_id=orig.store_id,
            branch_id=orig.branch_id,
            warehouse_id=orig.warehouse_id,
            register_id=orig.register_id,
            cashier_id=user_session.user_id,
            customer_id=orig.customer_id,
            invoice_number=cn_number,
            sequence_number=next_seq,
            sale_type=orig.sale_type,
            status="RETURNED",
            subtotal_excl_vat=-orig.subtotal_excl_vat,
            discount_amount=Decimal("0.00"),
            vat_amount=-orig.vat_amount,
            total_incl_vat=-orig.total_incl_vat,
            total_cogs=-orig.total_cogs,
            gross_profit=-orig.gross_profit,
            original_sale_id=orig.id,
            cancellation_reason=reason,
            authorized_by=user_session.user_id,
        )
        db.add(credit_note)
        db.flush()

        for item in orig.items:
            inv = db.scalar(
                select(Inventory).where(
                    Inventory.warehouse_id == orig.warehouse_id,
                    Inventory.product_id == item.product_id,
                )
            )
            if inv:
                inv.quantity += item.quantity
            db.add(
                StockMovement(
                    store_id=orig.store_id,
                    warehouse_id=orig.warehouse_id,
                    product_id=item.product_id,
                    movement_type="RETURN",
                    quantity_delta=item.quantity,
                    unit_cost=item.unit_cost_snapshot,
                    reference_type="CREDIT_NOTE",
                    reference_id=credit_note.id,
                    note=reason,
                    created_by=user_session.user_id,
                )
            )

        record_audit_event(
            db,
            store_id=orig.store_id,
            user_id=user_session.user_id,
            action="CREDIT_NOTE_ISSUED",
            entity_type="Sale",
            entity_id=credit_note.id,
            new_values={"original_sale_id": orig.id, "credit_note": cn_number, "reason": reason},
        )
        return credit_note
