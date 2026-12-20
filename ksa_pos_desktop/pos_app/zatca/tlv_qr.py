"""ZATCA Tag-Length-Value (TLV) QR code encoder/decoder.

Implements Saudi ZATCA e-invoicing QR specification:
- Tag 1: Seller Name (UTF-8)
- Tag 2: VAT Registration Number (15 digits)
- Tag 3: Invoice Timestamp (ISO 8601 UTC, e.g. 2026-12-14T12:30:00Z)
- Tag 4: Invoice Total (with VAT, formatted to 2 decimal places)
- Tag 5: VAT Total (formatted to 2 decimal places)
Optional Phase 2 tags (Tags 6-9) are supported when cryptographic stamps are present.
"""
from __future__ import annotations

import base64
from dataclasses import dataclass
from decimal import Decimal


@dataclass(frozen=True)
class ZatcaQrPayload:
    seller_name: str
    vat_number: str
    timestamp_iso: str
    invoice_total: Decimal
    vat_total: Decimal
    xml_hash: str | None = None
    ecdsa_signature: bytes | None = None
    public_key: bytes | None = None
    stamp_signature: bytes | None = None


def encode_tlv_field(tag: int, value: bytes) -> bytes:
    if not (1 <= tag <= 255):
        raise ValueError(f"Invalid TLV tag: {tag}")
    if len(value) > 255:
        raise ValueError(f"TLV field value too long for 1-byte length: {len(value)}")
    return bytes([tag, len(value)]) + value


def generate_zatca_tlv_base64(payload: ZatcaQrPayload) -> str:
    if len(payload.vat_number.strip()) != 15 or not payload.vat_number.strip().isdigit():
        raise ValueError("Saudi VAT registration number must be exactly 15 digits.")

    chunks = [
        encode_tlv_field(1, payload.seller_name.strip().encode("utf-8")),
        encode_tlv_field(2, payload.vat_number.strip().encode("utf-8")),
        encode_tlv_field(3, payload.timestamp_iso.strip().encode("utf-8")),
        encode_tlv_field(4, f"{payload.invoice_total:.2f}".encode("utf-8")),
        encode_tlv_field(5, f"{payload.vat_total:.2f}".encode("utf-8")),
    ]
    if payload.xml_hash:
        chunks.append(encode_tlv_field(6, payload.xml_hash.encode("utf-8")))
    if payload.ecdsa_signature:
        chunks.append(encode_tlv_field(7, payload.ecdsa_signature))
    if payload.public_key:
        chunks.append(encode_tlv_field(8, payload.public_key))
    if payload.stamp_signature:
        chunks.append(encode_tlv_field(9, payload.stamp_signature))

    raw = b"".join(chunks)
    return base64.b64encode(raw).decode("ascii")


def decode_zatca_tlv_base64(encoded: str) -> dict[int, bytes]:
    raw = base64.b64decode(encoded.encode("ascii"))
    idx = 0
    fields: dict[int, bytes] = {}
    while idx < len(raw):
        if idx + 2 > len(raw):
            raise ValueError("Malformed TLV payload header.")
        tag = raw[idx]
        length = raw[idx + 1]
        idx += 2
        if idx + length > len(raw):
            raise ValueError("Malformed TLV payload value length.")
        fields[tag] = raw[idx : idx + length]
        idx += length
    return fields
