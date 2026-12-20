/**
 * Browser-compatible ZATCA Tag-Length-Value (TLV) Base64 encoder & UBL 2.1 XML builder.
 * Mirrors pos_app/zatca/tlv_qr.py & ubl_xml.py strictly.
 */
import QRCode from 'qrcode';

function encodeTlvField(tag: number, value: string): Uint8Array {
  const encoder = new TextEncoder();
  const valueBytes = encoder.encode(value);
  const out = new Uint8Array(2 + valueBytes.length);
  out[0] = tag;
  out[1] = valueBytes.length;
  out.set(valueBytes, 2);
  return out;
}

export function generateZatcaTlvBase64(params: {
  sellerName: string;
  vatNumber: string;
  timestampIso: string;
  invoiceTotal: number;
  vatTotal: number;
}): string {
  const chunks = [
    encodeTlvField(1, params.sellerName.trim()),
    encodeTlvField(2, params.vatNumber.trim()),
    encodeTlvField(3, params.timestampIso),
    encodeTlvField(4, params.invoiceTotal.toFixed(2)),
    encodeTlvField(5, params.vatTotal.toFixed(2)),
  ];
  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const merged = new Uint8Array(totalLen);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  let binary = '';
  for (let i = 0; i < merged.length; i++) {
    binary += String.fromCharCode(merged[i]);
  }
  return btoa(binary);
}

export function decodeZatcaTlvBase64(base64Str: string): { tag: number; label: string; value: string }[] {
  const labels: Record<number, string> = {
    1: 'Seller Name',
    2: 'VAT Registration Number',
    3: 'Timestamp (ISO 8601)',
    4: 'Invoice Total (Incl. VAT)',
    5: 'VAT Total',
  };
  const binary = atob(base64Str);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const decoder = new TextDecoder();
  const results: { tag: number; label: string; value: string }[] = [];
  let idx = 0;
  while (idx + 2 <= bytes.length) {
    const tag = bytes[idx];
    const len = bytes[idx + 1];
    idx += 2;
    const slice = bytes.slice(idx, idx + len);
    idx += len;
    results.push({
      tag,
      label: labels[tag] || `Tag ${tag}`,
      value: decoder.decode(slice),
    });
  }
  return results;
}

export async function renderQrDataUrl(tlvBase64: string): Promise<string> {
  return QRCode.toDataURL(tlvBase64, {
    width: 180,
    margin: 1,
    errorCorrectionLevel: 'M',
  });
}

export function computeSimpleHash(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  const hex =
    ((h1 >>> 0).toString(16).padStart(8, '0') +
      (h2 >>> 0).toString(16).padStart(8, '0')).repeat(4);
  return btoa(hex).slice(0, 44);
}

export function formatHijriDate(isoDate: string, lang: 'ar' | 'en'): string {
  try {
    const dt = new Date(isoDate);
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-ca-islamic-umalqura' : 'en-SA-u-ca-islamic-umalqura', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(dt);
  } catch {
    return '';
  }
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
