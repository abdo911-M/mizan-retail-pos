import React, { useEffect, useState } from 'react';
import { Language, SaleRecord, StoreSettings } from '../types/pos';
import { formatHijriDate, renderQrDataUrl } from '../utils/zatca';

interface ReceiptModalProps {
  sale: SaleRecord | null;
  settings: StoreSettings;
  lang: Language;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ sale, settings, lang, onClose }) => {
  const [qrUrl, setQrUrl] = useState<string>('');
  const isAr = lang === 'ar';
  const cur = isAr ? 'ر.س' : 'SAR';

  useEffect(() => {
    if (!sale) return;
    let active = true;
    renderQrDataUrl(sale.zatcaQrBase64).then((url) => {
      if (active) setQrUrl(url);
    });
    return () => {
      active = false;
    };
  }, [sale]);

  if (!sale) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="no-print px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {sale.type === 'CREDIT_NOTE'
              ? isAr
                ? 'إشعار دائن ضريبي مبسط (381)'
                : 'Simplified Tax Credit Note (381)'
              : isAr
              ? 'فاتورة ضريبية مبسطة (ZATCA Phase 1 QR)'
              : 'Simplified Tax Invoice (ZATCA Phase 1 QR)'}
          </h3>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              style={{ backgroundColor: settings.accentColor }}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white"
            >
              {isAr ? 'طباعة 80mm' : 'Print 80mm'}
            </button>
            <button
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              {isAr ? 'إغلاق' : 'Close'}
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 text-xs text-slate-800 dark:text-slate-200">
          <div className="text-center space-y-1 pb-3 border-b border-dashed border-slate-300 dark:border-slate-700">
            <p className="text-base font-bold text-slate-900 dark:text-slate-100">
              {isAr ? settings.storeNameAr : settings.storeNameEn}
            </p>
            <p className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {isAr ? `الرقم الضريبي: ${settings.vatNumber}` : `VAT Reg #: ${settings.vatNumber}`}
            </p>
            <p className="font-mono tabular-nums">
              {sale.invoiceNumber} · {new Date(sale.createdAt).toLocaleString(isAr ? 'ar-SA' : 'en-GB')}
            </p>
            {settings.showHijriDate && (
              <p className="text-slate-500 dark:text-slate-400">{formatHijriDate(sale.createdAt, lang)}</p>
            )}
            {sale.originalInvoiceNumber && (
              <p className="font-mono text-red-600 dark:text-red-400">
                {isAr ? `مرجع الفاتورة: ${sale.originalInvoiceNumber}` : `Ref Invoice: ${sale.originalInvoiceNumber}`}
              </p>
            )}
          </div>

          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-1.5 text-start">{isAr ? 'الصنف' : 'Item'}</th>
                <th className="py-1.5 text-center">{isAr ? 'الكمية' : 'Qty'}</th>
                <th className="py-1.5 text-end">{isAr ? 'المبلغ' : 'Total'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sale.items.map((item) => (
                <tr key={item.productId}>
                  <td className="py-2">{isAr ? item.nameAr : item.nameEn}</td>
                  <td className="py-2 text-center font-mono tabular-nums">{item.quantity}</td>
                  <td className="py-2 text-end font-mono tabular-nums">
                    {(item.quantity * item.unitPrice).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="pt-3 border-t border-dashed border-slate-300 dark:border-slate-700 space-y-1.5">
            <div className="flex justify-between">
              <span>{isAr ? 'المبلغ الخاضع للضريبة (غير شامل)' : 'Taxable Subtotal (Excl. VAT)'}</span>
              <span className="font-mono tabular-nums">
                {sale.subtotalExclVat.toFixed(2)} {cur}
              </span>
            </div>
            <div className="flex justify-between">
              <span>{isAr ? 'ضريبة القيمة المضافة (15%)' : 'VAT (15%)'}</span>
              <span className="font-mono tabular-nums">
                {sale.vatAmount.toFixed(2)} {cur}
              </span>
            </div>
            <div className="flex justify-between text-sm font-bold text-slate-900 dark:text-slate-100 pt-1">
              <span>{isAr ? 'الإجمالي شامل الضريبة' : 'Total Including VAT'}</span>
              <span className="font-mono tabular-nums">
                {sale.totalInclVat.toFixed(2)} {cur}
              </span>
            </div>
          </div>

          {/* Real ZATCA TLV QR Code */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col items-center gap-2">
            {qrUrl ? (
              <img
                src={qrUrl}
                alt="ZATCA TLV QR Code"
                className="w-36 h-36 rounded bg-white p-1 border border-slate-200"
              />
            ) : (
              <div className="w-36 h-36 rounded bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                QR
              </div>
            )}
            <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
              {isAr ? settings.receiptFooterAr : settings.receiptFooterEn}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
