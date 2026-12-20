import React, { useMemo, useState } from 'react';
import {
  CartItem,
  Category,
  Customer,
  Language,
  PaymentEntry,
  Product,
  SaleRecord,
  StoreSettings,
  Warehouse,
} from '../types/pos';
import { round2 } from '../utils/zatca';

interface PosTerminalViewProps {
  lang: Language;
  settings: StoreSettings;
  categories: Category[];
  products: Product[];
  customers: Customer[];
  warehouses: Warehouse[];
  selectedWarehouseId: string;
  sales: SaleRecord[];
  onCompleteSale: (payload: {
    items: CartItem[];
    invoiceDiscount: number;
    taxInclusive: boolean;
    customerId?: string;
    payments: PaymentEntry[];
  }) => SaleRecord | null;
  onIssueCreditNote: (originalSale: SaleRecord, reason: string) => void;
  onSelectReceipt: (sale: SaleRecord) => void;
}

export const PosTerminalView: React.FC<PosTerminalViewProps> = ({
  lang,
  settings,
  categories,
  products,
  customers,
  warehouses,
  selectedWarehouseId,
  sales,
  onCompleteSale,
  onIssueCreditNote,
  onSelectReceipt,
}) => {
  const isAr = lang === 'ar';
  const cur = isAr ? 'ر.س' : 'SAR';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [heldCarts, setHeldCarts] = useState<{ id: string; items: CartItem[]; createdAt: string }[]>([]);
  const [invoiceDiscount, setInvoiceDiscount] = useState<number>(0);
  const [taxInclusive, setTaxInclusive] = useState<boolean>(settings.taxInclusiveDefault);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(customers[0]?.id || '');

  // Payment State
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'MADA' | 'SPLIT'>('CASH');
  const [cashTendered, setCashTendered] = useState<string>('');
  const [splitCashAmount, setSplitCashAmount] = useState<string>('0');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [returnTargetInvoice, setReturnTargetInvoice] = useState<string>('');
  const [returnReason, setReturnReason] = useState<string>('');

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (p.status !== 'active') return false;
      if (selectedCategory !== 'ALL' && p.categoryId !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.nameAr.toLowerCase().includes(q) ||
        p.nameEn.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [products, searchQuery, selectedCategory]);

  const addProductToCart = (product: Product) => {
    setErrorMsg('');
    const avail = product.stockByWarehouse[selectedWarehouseId] ?? 0;
    const existing = cart.find((c) => c.productId === product.id);
    const nextQty = (existing?.quantity ?? 0) + 1;
    if (!settings.allowNegativeStock && nextQty > avail) {
      setErrorMsg(
        isAr
          ? `الكمية المطلوبة (${nextQty}) تتجاوز الرصيد المتاح (${avail}) للصنف ${product.nameAr}`
          : `Requested qty (${nextQty}) exceeds available stock (${avail}) for ${product.nameEn}`
      );
      return;
    }

    if (existing) {
      setCart(cart.map((c) => (c.productId === product.id ? { ...c, quantity: c.quantity + 1 } : c)));
    } else {
      setCart([
        ...cart,
        {
          productId: product.id,
          nameAr: product.nameAr,
          nameEn: product.nameEn,
          sku: product.sku,
          quantity: 1,
          unitPrice: product.sellingPrice,
          unitCost: product.purchasePrice,
          discount: 0,
        },
      ]);
    }
  };

  const handleBarcodeEnter = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    const exact = products.find((p) => p.barcode === q || p.sku.toLowerCase() === q.toLowerCase());
    if (exact) {
      addProductToCart(exact);
      setSearchQuery('');
    }
  };

  const updateCartQty = (productId: string, delta: number) => {
    setErrorMsg('');
    const product = products.find((p) => p.id === productId);
    const avail = product?.stockByWarehouse[selectedWarehouseId] ?? 0;

    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId !== productId) return item;
          const next = item.quantity + delta;
          if (next <= 0) return null;
          if (!settings.allowNegativeStock && next > avail) {
            setErrorMsg(
              isAr ? `الحد الأقصى المتاح في المستودع: ${avail}` : `Maximum available in warehouse: ${avail}`
            );
            return item;
          }
          return { ...item, quantity: next };
        })
        .filter((x): x is CartItem => x !== null)
    );
  };

  const totals = useMemo(() => {
    const grossSum = round2(cart.reduce((s, i) => s + Math.max(0, i.quantity * i.unitPrice - i.discount), 0));
    const safeDiscount = Math.min(grossSum, Math.max(0, invoiceDiscount));
    const netLineTotal = round2(grossSum - safeDiscount);
    const cogs = round2(cart.reduce((s, i) => s + i.quantity * i.unitCost, 0));

    let subtotalExclVat = 0;
    let vatAmount = 0;
    let totalInclVat = 0;

    if (taxInclusive) {
      totalInclVat = netLineTotal;
      subtotalExclVat = round2(totalInclVat / (1 + settings.vatRate));
      vatAmount = round2(totalInclVat - subtotalExclVat);
    } else {
      subtotalExclVat = netLineTotal;
      vatAmount = round2(subtotalExclVat * settings.vatRate);
      totalInclVat = round2(subtotalExclVat + vatAmount);
    }

    return {
      subtotalExclVat,
      vatAmount,
      totalInclVat,
      cogs,
      discount: safeDiscount,
    };
  }, [cart, invoiceDiscount, taxInclusive, settings.vatRate]);

  const cashTenderNum = parseFloat(cashTendered) || totals.totalInclVat;
  const splitCashNum = Math.min(totals.totalInclVat, Math.max(0, parseFloat(splitCashAmount) || 0));
  const splitCardNum = round2(totals.totalInclVat - splitCashNum);

  const handleCheckout = () => {
    setErrorMsg('');
    if (cart.length === 0) return;

    let payments: PaymentEntry[] = [];
    if (paymentMode === 'CASH') {
      if (cashTenderNum < totals.totalInclVat) {
        setErrorMsg(isAr ? 'المبلغ المدفوع نقداً أقل من إجمالي الفاتورة.' : 'Cash tendered is less than invoice total.');
        return;
      }
      payments = [
        {
          method: 'CASH',
          amount: totals.totalInclVat,
          tendered: round2(cashTenderNum),
          change: round2(cashTenderNum - totals.totalInclVat),
        },
      ];
    } else if (paymentMode === 'MADA') {
      payments = [
        {
          method: 'MADA',
          amount: totals.totalInclVat,
          tendered: totals.totalInclVat,
          change: 0,
        },
      ];
    } else {
      payments = [];
      if (splitCashNum > 0) {
        payments.push({ method: 'CASH', amount: splitCashNum, tendered: splitCashNum, change: 0 });
      }
      if (splitCardNum > 0) {
        payments.push({ method: 'MADA', amount: splitCardNum, tendered: splitCardNum, change: 0 });
      }
    }

    const created = onCompleteSale({
      items: cart,
      invoiceDiscount: totals.discount,
      taxInclusive,
      customerId: selectedCustomerId || undefined,
      payments,
    });
    if (created) {
      setCart([]);
      setInvoiceDiscount(0);
      setCashTendered('');
      onSelectReceipt(created);
    }
  };

  const holdCurrentCart = () => {
    if (cart.length === 0) return;
    setHeldCarts([
      ...heldCarts,
      { id: `H-${Date.now().toString().slice(-4)}`, items: cart, createdAt: new Date().toLocaleTimeString() },
    ]);
    setCart([]);
    setInvoiceDiscount(0);
  };

  const resumeHeldCart = (heldId: string) => {
    const found = heldCarts.find((h) => h.id === heldId);
    if (!found) return;
    setCart(found.items);
    setHeldCarts(heldCarts.filter((h) => h.id !== heldId));
  };

  const handleReturnSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = sales.find(
      (s) => s.invoiceNumber.toLowerCase() === returnTargetInvoice.trim().toLowerCase() && s.status === 'COMPLETED'
    );
    if (!target) {
      setErrorMsg(isAr ? 'لم يتم العثور على فاتورة مكتملة بهذا الرقم.' : 'Completed invoice not found.');
      return;
    }
    onIssueCreditNote(target, returnReason || (isAr ? 'مرتجع عميل' : 'Customer return'));
    setReturnTargetInvoice('');
    setReturnReason('');
    setErrorMsg('');
  };

  const activeWh = warehouses.find((w) => w.id === selectedWarehouseId);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left / Right Catalog Pane */}
      <div className="lg:col-span-7 space-y-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{isAr ? `المستودع النشط: ${activeWh?.nameAr}` : `Active Warehouse: ${activeWh?.nameEn}`}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTaxInclusive(!taxInclusive)}
                className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {taxInclusive
                  ? isAr
                    ? 'التسعير: شامل الضريبة 15%'
                    : 'Pricing: VAT Inclusive (15%)'
                  : isAr
                  ? 'التسعير: غير شامل الضريبة'
                  : 'Pricing: VAT Exclusive (+15%)'}
              </button>
            </div>
          </div>

          <form onSubmit={handleBarcodeEnter} className="flex gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isAr
                  ? 'امسح الباركود أو ابحث بالاسم أو رمز الصنف (SKU)...'
                  : 'Scan barcode or search by name / SKU...'
              }
              className="flex-1 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:outline-none"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-sm font-semibold text-white whitespace-nowrap shrink-0"
              style={{ backgroundColor: settings.accentColor }}
            >
              {isAr ? 'إضافة سريعة' : 'Quick Scan'}
            </button>
          </form>

          {/* Category Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <button
              onClick={() => setSelectedCategory('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === 'ALL'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {isAr ? 'كل التصنيفات' : 'All Categories'}
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategory === cat.id
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {isAr ? cat.nameAr : cat.nameEn}
              </button>
            ))}
          </div>
        </div>

        {/* Product Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {filteredProducts.map((p) => {
            const stock = p.stockByWarehouse[selectedWarehouseId] ?? 0;
            const outOfStock = stock <= 0 && !settings.allowNegativeStock;
            return (
              <button
                key={p.id}
                onClick={() => addProductToCart(p)}
                disabled={outOfStock}
                className="text-start p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600 transition-colors disabled:opacity-50 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono">
                    <span>{p.sku}</span>
                    <span className="tabular-nums">
                      {isAr ? `الرصيد: ${stock}` : `Stock: ${stock}`}
                    </span>
                  </div>
                  <p className="mt-1.5 font-semibold text-sm text-slate-900 dark:text-slate-100 line-clamp-2">
                    {isAr ? p.nameAr : p.nameEn}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-xs text-slate-500 dark:text-slate-400">{p.unit}</span>
                  <span className="font-bold font-mono tabular-nums text-sm" style={{ color: settings.accentColor }}>
                    {p.sellingPrice.toFixed(2)} {cur}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Controlled Sales Return / Credit Note Box */}
        <form
          onSubmit={handleReturnSubmit}
          className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isAr ? 'مرتجع مبيعات / إشعار دائن نظامي (Credit Note 381)' : 'Sales Return / Credit Note (381)'}
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isAr ? 'لا تُحذف الفواتير المعتمدة' : 'Finalized invoices are never deleted'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={returnTargetInvoice}
              onChange={(e) => setReturnTargetInvoice(e.target.value)}
              placeholder={isAr ? 'رقم الفاتورة (مثال INV-RUH-000001)' : 'Invoice # (e.g. INV-RUH-000001)'}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder={isAr ? 'سبب الإرجاع...' : 'Return reason...'}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="px-3 py-2 rounded-lg text-xs font-semibold bg-red-600 text-white hover:bg-red-700 transition-colors whitespace-nowrap"
            >
              {isAr ? 'إصدار إشعار دائن وإرجاع المخزون' : 'Issue Credit Note & Restock'}
            </button>
          </div>
        </form>
      </div>

      {/* Cart & Checkout Pane */}
      <div className="lg:col-span-5 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {isAr ? 'سلة الفاتورة الحالية' : 'Current Sale Cart'}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={holdCurrentCart}
              disabled={cart.length === 0}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40"
            >
              {isAr ? 'تعليق الفاتورة' : 'Hold'}
            </button>
            <button
              type="button"
              onClick={() => setCart([])}
              disabled={cart.length === 0}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-red-600 dark:text-red-400 disabled:opacity-40"
            >
              {isAr ? 'تفريغ' : 'Clear'}
            </button>
          </div>
        </div>

        {heldCarts.length > 0 && (
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {isAr ? `الفواتير المعلقة (${heldCarts.length})` : `Held Orders (${heldCarts.length})`}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {heldCarts.map((h) => (
                <button
                  key={h.id}
                  onClick={() => resumeHeldCart(h.id)}
                  className="px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-800 dark:text-slate-200"
                >
                  {h.id} · {h.items.length} {isAr ? 'صنف' : 'items'}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
            {isAr ? 'العميل' : 'Customer'}
          </label>
          <select
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
          >
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
          {cart.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              {isAr ? 'اختر أصنافاً أو امسح الباركود لبدء الفاتورة' : 'Select products or scan a barcode to start'}
            </p>
          ) : (
            cart.map((item) => (
              <div key={item.productId} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {isAr ? item.nameAr : item.nameEn}
                  </p>
                  <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {item.unitPrice.toFixed(2)} {cur}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => updateCartQty(item.productId, -1)}
                    className="w-7 h-7 rounded border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200"
                  >
                    -
                  </button>
                  <span className="w-8 text-center font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.quantity}
                  </span>
                  <button
                    onClick={() => updateCartQty(item.productId, 1)}
                    className="w-7 h-7 rounded border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200"
                  >
                    +
                  </button>
                </div>
                <div className="w-20 text-end font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {(item.quantity * item.unitPrice).toFixed(2)}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Totals Breakdown */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-600 dark:text-slate-400">{isAr ? 'خصم على الفاتورة' : 'Invoice Discount'}</span>
            <input
              type="number"
              min={0}
              step="0.5"
              value={invoiceDiscount}
              onChange={(e) => setInvoiceDiscount(Math.max(0, parseFloat(e.target.value) || 0))}
              className="w-24 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-end font-mono tabular-nums text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-between text-slate-600 dark:text-slate-400">
            <span>{isAr ? 'المجموع قبل الضريبة' : 'Subtotal (Excl. VAT)'}</span>
            <span className="font-mono tabular-nums">
              {totals.subtotalExclVat.toFixed(2)} {cur}
            </span>
          </div>
          <div className="flex justify-between text-slate-600 dark:text-slate-400">
            <span>{isAr ? 'ضريبة القيمة المضافة (15%)' : 'Saudi VAT (15%)'}</span>
            <span className="font-mono tabular-nums">
              {totals.vatAmount.toFixed(2)} {cur}
            </span>
          </div>
          <div className="flex justify-between text-lg font-bold text-slate-900 dark:text-slate-100 pt-2 border-t border-slate-200 dark:border-slate-800">
            <span>{isAr ? 'الإجمالي المستحق' : 'Total Due'}</span>
            <span className="font-mono tabular-nums">
              {totals.totalInclVat.toFixed(2)} {cur}
            </span>
          </div>
        </div>

        {/* Payment Method Selector */}
        <div className="space-y-3 pt-2">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['CASH', isAr ? 'نقدي' : 'Cash'],
                ['MADA', isAr ? 'مدى / بطاقة' : 'Mada / Card'],
                ['SPLIT', isAr ? 'دفع مقسم' : 'Split Pay'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPaymentMode(mode)}
                className={`py-2 rounded-lg text-xs font-semibold border transition-colors ${
                  paymentMode === mode
                    ? 'text-white border-transparent'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
                style={paymentMode === mode ? { backgroundColor: settings.accentColor } : undefined}
              >
                {label}
              </button>
            ))}
          </div>

          {paymentMode === 'CASH' && (
            <div className="flex items-center justify-between gap-3 text-xs">
              <div className="flex-1">
                <label className="block text-slate-500 dark:text-slate-400 mb-1">
                  {isAr ? 'المبلغ المستلم نقداً' : 'Cash Tendered'}
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={cashTendered}
                  onChange={(e) => setCashTendered(e.target.value)}
                  placeholder={totals.totalInclVat.toFixed(2)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="text-end">
                <span className="block text-slate-500 dark:text-slate-400 mb-1">{isAr ? 'الباقي للعميل' : 'Change'}</span>
                <span className="font-mono tabular-nums text-base font-bold text-emerald-700 dark:text-emerald-400">
                  {Math.max(0, round2(cashTenderNum - totals.totalInclVat)).toFixed(2)} {cur}
                </span>
              </div>
            </div>
          )}

          {paymentMode === 'SPLIT' && (
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">{isAr ? 'نقداً' : 'Cash Part'}</label>
                <input
                  type="number"
                  min={0}
                  max={totals.totalInclVat}
                  value={splitCashAmount}
                  onChange={(e) => setSplitCashAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">{isAr ? 'مدى / بطاقة' : 'Card Part'}</label>
                <div className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60 font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {splitCardNum.toFixed(2)} {cur}
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={handleCheckout}
            disabled={cart.length === 0}
            style={{ backgroundColor: settings.accentColor }}
            className="w-full py-3 rounded-lg text-sm font-bold text-white hover:opacity-90 transition-opacity disabled:opacity-40"
          >
            {isAr ? 'إتمام البيع وإصدار فاتورة ZATCA' : 'Complete Sale & Issue ZATCA Invoice'}
          </button>
        </div>
      </div>
    </div>
  );
};
