"""UBL 2.1 XML generator & invoice hash chaining for ZATCA e-invoicing.

Kept strictly separated from the core POS sales engine.
"""
from __future__ import annotations

import base64
import hashlib
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from decimal import Decimal


UBL_NS = "urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
CAC_NS = "urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
CBC_NS = "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"


@dataclass
class ZatcaInvoiceData:
    invoice_number: str
    uuid: str
    issue_date: str
    issue_time: str
    invoice_type_code: str  # "388" Tax Invoice, "381" Credit Note
    sub_type: str  # "0200000" Simplified B2C, "0100000" Standard B2B
    icv: int
    previous_invoice_hash: str
    seller_name: str
    seller_vat_number: str
    buyer_name: str | None
    buyer_vat_number: str | None
    subtotal_excl_vat: Decimal
    vat_amount: Decimal
    total_incl_vat: Decimal
    qr_tlv_base64: str


def compute_genesis_pih() -> str:
    """Standard ZATCA genesis Previous Invoice Hash: Base64(SHA-256('0'))."""
    digest = hashlib.sha256(b"0").digest()
    return base64.b64encode(digest).decode("ascii")


def compute_invoice_hash(xml_bytes: bytes) -> str:
    digest = hashlib.sha256(xml_bytes).digest()
    return base64.b64encode(digest).decode("ascii")


def build_ubl_invoice_xml(data: ZatcaInvoiceData) -> str:
    ET.register_namespace("", UBL_NS)
    ET.register_namespace("cac", CAC_NS)
    ET.register_namespace("cbc", CBC_NS)

    root = ET.Element(f"{{{UBL_NS}}}Invoice")
    ET.SubElement(root, f"{{{CBC_NS}}}ProfileID").text = "reporting:1.0"
    ET.SubElement(root, f"{{{CBC_NS}}}ID").text = data.invoice_number
    ET.SubElement(root, f"{{{CBC_NS}}}UUID").text = data.uuid
    ET.SubElement(root, f"{{{CBC_NS}}}IssueDate").text = data.issue_date
    ET.SubElement(root, f"{{{CBC_NS}}}IssueTime").text = data.issue_time

    type_code = ET.SubElement(root, f"{{{CBC_NS}}}InvoiceTypeCode", name=data.sub_type)
    type_code.text = data.invoice_type_code
    ET.SubElement(root, f"{{{CBC_NS}}}DocumentCurrencyCode").text = "SAR"
    ET.SubElement(root, f"{{{CBC_NS}}}TaxCurrencyCode").text = "SAR"

    # ICV Reference
    icv_ref = ET.SubElement(root, f"{{{CAC_NS}}}AdditionalDocumentReference")
    ET.SubElement(icv_ref, f"{{{CBC_NS}}}ID").text = "ICV"
    ET.SubElement(icv_ref, f"{{{CBC_NS}}}UUID").text = str(data.icv)

    # PIH Reference
    pih_ref = ET.SubElement(root, f"{{{CAC_NS}}}AdditionalDocumentReference")
    ET.SubElement(pih_ref, f"{{{CBC_NS}}}ID").text = "PIH"
    pih_att = ET.SubElement(pih_ref, f"{{{CAC_NS}}}Attachment")
    ET.SubElement(pih_att, f"{{{CBC_NS}}}EmbeddedDocumentBinaryObject", mimeCode="text/plain").text = data.previous_invoice_hash

    # QR Reference
    qr_ref = ET.SubElement(root, f"{{{CAC_NS}}}AdditionalDocumentReference")
    ET.SubElement(qr_ref, f"{{{CBC_NS}}}ID").text = "QR"
    qr_att = ET.SubElement(qr_ref, f"{{{CAC_NS}}}Attachment")
    ET.SubElement(qr_att, f"{{{CBC_NS}}}EmbeddedDocumentBinaryObject", mimeCode="text/plain").text = data.qr_tlv_base64

    # Supplier
    supplier_party = ET.SubElement(root, f"{{{CAC_NS}}}AccountingSupplierParty")
    party = ET.SubElement(supplier_party, f"{{{CAC_NS}}}Party")
    tax_scheme_party = ET.SubElement(party, f"{{{CAC_NS}}}PartyTaxScheme")
    ET.SubElement(tax_scheme_party, f"{{{CBC_NS}}}CompanyID").text = data.seller_vat_number
    legal = ET.SubElement(party, f"{{{CAC_NS}}}PartyLegalEntity")
    ET.SubElement(legal, f"{{{CBC_NS}}}RegistrationName").text = data.seller_name

    # Tax Total
    tax_total = ET.SubElement(root, f"{{{CAC_NS}}}TaxTotal")
    ET.SubElement(tax_total, f"{{{CBC_NS}}}TaxAmount", currencyID="SAR").text = f"{data.vat_amount:.2f}"

    # Legal Monetary Total
    monetary = ET.SubElement(root, f"{{{CAC_NS}}}LegalMonetaryTotal")
    ET.SubElement(monetary, f"{{{CBC_NS}}}TaxExclusiveAmount", currencyID="SAR").text = f"{data.subtotal_excl_vat:.2f}"
    ET.SubElement(monetary, f"{{{CBC_NS}}}TaxInclusiveAmount", currencyID="SAR").text = f"{data.total_incl_vat:.2f}"
    ET.SubElement(monetary, f"{{{CBC_NS}}}PayableAmount", currencyID="SAR").text = f"{data.total_incl_vat:.2f}"

    return ET.tostring(root, encoding="unicode")
