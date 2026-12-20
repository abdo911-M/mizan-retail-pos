import React, { useMemo, useState } from 'react';
import {
  CashShift,
  Customer,
  ExpenseRecord,
  Language,
  Product,
  PurchaseRecord,
  SaleRecord,
  StoreSettings,
  Supplier,
} from '../types/pos';
import { round2 } from '../utils/zatca';

interface FinancePartnersViewProps {
  lang: Language;
  settings: StoreSettings;
  products: Product[];
  sales: SaleRecord[];
  customers: Customer[];
  suppliers: Supplier[];
  purchases: PurchaseRecord[];
  expenses: ExpenseRecord[];
  shift: CashShift;
  selectedWarehouseId: string;
  onCreatePurchase: (payload: {
    supplierId: string;
    productId: string;
    quantity: number;
    unitCost: number;
    paidAmount: number;
  }) => void;
  onAddExpense: (payload: { category: string; description: string; amount: number; method: 'CASH' | 'BANK' }) => void;
  onCashShiftAction: (action: 'DEPOSIT' | 'WITHDRAWAL' | 'CLOSE' | 'OPEN', amount: number) => void;
}

export const FinancePartnersView: React.FC<FinancePartnersViewProps> = ({
  lang,
  settings,
  products,
  sales,
  customers,
  suppliers,
  purchases,
  expenses,
  shift,
  selectedWarehouseId,
  onCreatePurchase,
  onAddExpense,
  onCashShiftAction,
}) => {
  const isAr = lang === 'ar';
  const cur = isAr ? 'ر.س' : 'SAR';

  const [tab, setTab] = useState<'finance' | 'purchases' | 'partners' | 'reports'>('finance');

  // Purchase form
  const [supId, setSupId] = useState(suppliers[0]?.id || '');
  const [purProdId, setPurProdId] = useState(products[0]?.id || '');
  const [purQty, setPurQty] = useState('10');
  const [purCost, setPurCost] = useState('30');
  const [purPaid, setPurPaid] = useState('345');

  // Expense form
  const [expCat, setExpCat] = useState(isAr ? 'مصاريف تشغيلية' : 'Operating Expense');
  const [expDesc, setExpDesc] = useState('');
  const [expAmt, setExpAmt] = useState('');
  const [expMethod, setExpMethod] = useState<'CASH' | 'BANK'>('CASH');

  // Register drawer
  const [drawerAmt, setDrawerAmt] = useState('100');

  const pnl = useMemo(() => {
    const netSales = round2(sales.reduce((s, x) => s + x.subtotalExclVat, 0));
    const vatCollected = round2(sales.reduce((s, x) => s + x.vatAmount, 0));
    const totalSalesInclVat = round2(sales.reduce((s, x) => s + x.totalInclVat, 0));
    const cogs = round2(sales.reduce((s, x) => s + x.totalCogs, 0));
    const grossProfit = round2(netSales - cogs);
    const opEx = round2(expenses.reduce((s, x) => s + x.amount, 0));
    const inputVat = round2(
      purchases.reduce((s, p) => s + p.vatAmount, 0) + expenses.reduce((s, e) => s + e.vatAmount, 0)
    );
    const netProfit = round2(grossProfit - opEx);
    const netVatPayable = round2(vatCollected - inputVat);
    return { netSales, vatCollected, totalSalesInclVat, cogs, grossProfit, opEx, inputVat, netProfit, netVatPayable };
  }, [sales, expenses, purchases]);

  const expectedDrawerCash = round2(
    shift.openingBalance + shift.cashSalesTotal - shift.cashRefundsTotal + shift.deposits - shift.withdrawals
  );

  const exportSalesReportCsv = () => {
    const header = ['Invoice #', 'Type', 'Cashier', 'Subtotal Excl VAT', 'VAT 15%', 'Total Incl VAT', 'COGS', 'Gross Profit', 'Timestamp'];
    const rows = sales.map((s) => [
      s.invoiceNumber,
      s.type,
      `"${s.cashierName}"`,
      s.subtotalExclVat.toFixed(2),
      s.vatAmount.toFixed(2),
      s.totalInclVat.toFixed(2),
      s.totalCogs.toFixed(2),
      s.grossProfit.toFixed(2),
      s.createdAt,
    ]);
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mizan_sales_profit_report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const inventoryValuation = useMemo(() => {
    return products.map((p) => {
      const qty = p.stockByWarehouse[selectedWarehouseId] ?? 0;
      return {
        sku: p.sku,
        name: isAr ? p.nameAr : p.nameEn,
        qty,
        cost: p.purchasePrice,
        value: round2(qty * p.purchasePrice),
      };
    });
  }, [products, selectedWarehouseId, isAr]);

  const handlePurchaseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = parseFloat(purQty) || 0;
    const c = parseFloat(purCost) || 0;
    const paid = parseFloat(purPaid) || 0;
    if (!supId || !purProdId || q <= 0) return;
    onCreatePurchase({ supplierId: supId, productId: purProdId, quantity: q, unitCost: c, paidAmount: paid });
  };

  const handleExpenseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(expAmt) || 0;
    if (!expDesc.trim() || amt <= 0) return;
    onAddExpense({ category: expCat, description: expDesc.trim(), amount: amt, method: expMethod });
    setExpDesc('');
    setExpAmt('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {isAr ? 'المالية والمشتريات والتقارير' : 'Financial Ledger, Purchases & Reports'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? 'فصل المبيعات عن تكلفة البضاعة والمصروفات، صندوق الكاشير، الموردين، وتصدير التقارير'
              : 'COGS vs Gross & Net Profit, Cash Drawer Reconciliation, Purchases & Reports'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {(
            [
              ['finance', isAr ? 'المالية والصندوق' : 'Finance & Drawer'],
              ['purchases', isAr ? 'المشتريات' : 'Purchases'],
              ['partners', isAr ? 'العملاء والموردون' : 'Customers & Suppliers'],
              ['reports', isAr ? 'التقارير والتقييم' : 'Reports & Export'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                tab === k
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'finance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* P&L Statement */}
          <div className="lg:col-span-6 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {isAr ? 'ملخص الأرباح والخسائر والزكاة/الضريبة' : 'Profit & Loss & VAT Summary'}
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">{isAr ? 'إجمالي المبيعات (شامل الضريبة)' : 'Gross Sales (Incl. VAT)'}</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">{pnl.totalSalesInclVat.toFixed(2)} {cur}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">{isAr ? 'صافي الإيرادات (بدون ضريبة)' : 'Net Sales (Excl. VAT)'}</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">{pnl.netSales.toFixed(2)} {cur}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">{isAr ? '(-) تكلفة البضاعة المباعة (COGS)' : '(-) Cost of Goods Sold'}</span>
                <span className="font-mono tabular-nums text-red-600 dark:text-red-400">{pnl.cogs.toFixed(2)} {cur}</span>
              </div>
              <div className="py-2.5 flex justify-between font-semibold">
                <span className="text-slate-900 dark:text-slate-100">{isAr ? '(=) مجمل الربح' : '(=) Gross Profit'}</span>
                <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{pnl.grossProfit.toFixed(2)} {cur}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">{isAr ? '(-) المصروفات التشغيلية' : '(-) Operating Expenses'}</span>
                <span className="font-mono tabular-nums text-red-600 dark:text-red-400">{pnl.opEx.toFixed(2)} {cur}</span>
              </div>
              <div className="py-3 flex justify-between text-base font-bold">
                <span className="text-slate-900 dark:text-slate-100">{isAr ? '(=) صافي الربح' : '(=) Net Profit'}</span>
                <span className="font-mono tabular-nums" style={{ color: settings.accentColor }}>{pnl.netProfit.toFixed(2)} {cur}</span>
              </div>
              <div className="py-2.5 flex justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{isAr ? 'صافي ضريبة القيمة المضافة المستحقة (المخرجات - المدخلات)' : 'Net VAT Payable (Output - Input)'}</span>
                <span className="font-mono tabular-nums">{pnl.netVatPayable.toFixed(2)} {cur}</span>
              </div>
            </div>
          </div>

          {/* Cash Register + Expense Entry */}
          <div className="lg:col-span-6 space-y-6">
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {isAr ? 'صندوق النقدية والمطابقة' : 'Cash Register & Reconciliation'}
                </h2>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {shift.isOpen ? (isAr ? 'الوردية مفتوحة' : 'Shift Open') : isAr ? 'الوردية مغلقة' : 'Shift Closed'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                  <span className="text-slate-500 dark:text-slate-400">{isAr ? 'الرصيد الافتتاحي' : 'Opening Balance'}</span>
                  <p className="mt-1 font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">{shift.openingBalance.toFixed(2)} {cur}</p>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                  <span className="text-slate-500 dark:text-slate-400">{isAr ? 'الرصيد المتوقع بالدرج' : 'Expected Cash in Drawer'}</span>
                  <p className="mt-1 font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">{expectedDrawerCash.toFixed(2)} {cur}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="number"
                  value={drawerAmt}
                  onChange={(e) => setDrawerAmt(e.target.value)}
                  className="w-28 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
                <button
                  onClick={() => onCashShiftAction('DEPOSIT', parseFloat(drawerAmt) || 0)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isAr ? 'إيداع نقدي' : 'Cash In'}
                </button>
                <button
                  onClick={() => onCashShiftAction('WITHDRAWAL', parseFloat(drawerAmt) || 0)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isAr ? 'سحب نقدي' : 'Cash Out'}
                </button>
                <button
                  onClick={() => onCashShiftAction(shift.isOpen ? 'CLOSE' : 'OPEN', parseFloat(drawerAmt) || 0)}
                  style={{ backgroundColor: settings.accentColor }}
                  className="px-3 py-2 rounded-lg text-xs font-semibold text-white"
                >
                  {shift.isOpen ? (isAr ? 'إغلاق ومطابقة الوردية' : 'Close & Reconcile') : isAr ? 'فتح وردية جديدة' : 'Open Shift'}
                </button>
              </div>
            </div>

            <form
              onSubmit={handleExpenseSubmit}
              className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
            >
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isAr ? 'تسجيل مصروف تشغيلي' : 'Record Operating Expense'}
              </h2>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={expCat}
                  onChange={(e) => setExpCat(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                />
                <select
                  value={expMethod}
                  onChange={(e) => setExpMethod(e.target.value as 'CASH' | 'BANK')}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="CASH">{isAr ? 'من الصندوق النقدي' : 'From Cash Drawer'}</option>
                  <option value="BANK">{isAr ? 'تحويل بنكي' : 'Bank Transfer'}</option>
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  placeholder={isAr ? 'بيان المصروف...' : 'Expense description...'}
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                  required
                />
                <input
                  type="number"
                  step="0.01"
                  value={expAmt}
                  onChange={(e) => setExpAmt(e.target.value)}
                  placeholder="SAR"
                  className="w-28 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
                  required
                />
                <button
                  type="submit"
                  style={{ backgroundColor: settings.accentColor }}
                  className="px-4 py-2 rounded-lg text-xs font-bold text-white whitespace-nowrap"
                >
                  {isAr ? 'حفظ' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {tab === 'purchases' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handlePurchaseSubmit}
            className="lg:col-span-4 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isAr ? 'فاتورة مشتريات وتوريد مخزني' : 'Record Purchase Invoice'}
            </h2>
            <select
              value={supId}
              onChange={(e) => setSupId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
            >
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={purProdId}
              onChange={(e) => setPurProdId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {isAr ? p.nameAr : p.nameEn}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{isAr ? 'الكمية' : 'Qty'}</label>
                <input
                  type="number"
                  value={purQty}
                  onChange={(e) => setPurQty(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{isAr ? 'تكلفة الوحدة' : 'Unit Cost'}</label>
                <input
                  type="number"
                  step="0.01"
                  value={purCost}
                  onChange={(e) => setPurCost(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{isAr ? 'المدفوع' : 'Paid'}</label>
                <input
                  type="number"
                  step="0.01"
                  value={purPaid}
                  onChange={(e) => setPurPaid(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
            <button
              type="submit"
              style={{ backgroundColor: settings.accentColor }}
              className="w-full py-2.5 rounded-lg text-xs font-bold text-white"
            >
              {isAr ? 'اعتماد الفاتورة وتحديث المخزون' : 'Receive Purchase & Restock'}
            </button>
          </form>

          <div className="lg:col-span-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 text-start">{isAr ? 'رقم الفاتورة' : 'Invoice #'}</th>
                  <th className="px-4 py-3 text-start">{isAr ? 'المورد' : 'Supplier'}</th>
                  <th className="px-4 py-3 text-end">{isAr ? 'الإجمالي' : 'Total'}</th>
                  <th className="px-4 py-3 text-end">{isAr ? 'المدفوع' : 'Paid'}</th>
                  <th className="px-4 py-3 text-end">{isAr ? 'الحالة' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {purchases.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900 dark:text-slate-100">{p.invoiceNumber}</td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{p.supplierName}</td>
                    <td className="px-4 py-3 text-end font-mono tabular-nums text-slate-900 dark:text-slate-100">{p.totalAmount.toFixed(2)} {cur}</td>
                    <td className="px-4 py-3 text-end font-mono tabular-nums text-slate-600 dark:text-slate-300">{p.paidAmount.toFixed(2)} {cur}</td>
                    <td className="px-4 py-3 text-end font-mono text-slate-600 dark:text-slate-300">{p.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'partners' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm text-slate-900 dark:text-slate-100">
              {isAr ? 'سجل العملاء والأرصدة' : 'Customers & Accounts'}
            </div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 text-start">{isAr ? 'العميل' : 'Customer'}</th>
                  <th className="px-4 py-2.5 text-start">{isAr ? 'الرقم الضريبي' : 'VAT #'}</th>
                  <th className="px-4 py-2.5 text-end">{isAr ? 'الرصيد' : 'Balance'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{c.name}</td>
                    <td className="px-4 py-3 font-mono text-slate-500">{c.vatNumber || '-'}</td>
                    <td className="px-4 py-3 text-end font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">{c.balance.toFixed(2)} {cur}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm text-slate-900 dark:text-slate-100">
              {isAr ? 'سجل الموردين والمستحقات' : 'Suppliers & Balances'}
            </div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 text-start">{isAr ? 'المورد' : 'Supplier'}</th>
                  <th className="px-4 py-2.5 text-start">{isAr ? 'الرقم الضريبي' : 'VAT #'}</th>
                  <th className="px-4 py-2.5 text-end">{isAr ? 'المستحق' : 'Payable'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {suppliers.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{s.name}</td>
                    <td className="px-4 py-3 font-mono text-slate-500">{s.vatNumber || '-'}</td>
                    <td className="px-4 py-3 text-end font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">{s.balance.toFixed(2)} {cur}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'reports' && (
        <div className="space-y-6">
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {isAr ? 'تقييم المخزون وتصدير تقارير المبيعات' : 'Inventory Valuation & Sales Export'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAr ? 'تصدير مباشر بصيغة CSV المتوافقة مع Excel أو طباعة التقرير' : 'Direct Excel-compatible CSV export and printable financial summaries'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={exportSalesReportCsv}
                style={{ backgroundColor: settings.accentColor }}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white"
              >
                {isAr ? 'تصدير تقرير المبيعات والأرباح (CSV)' : 'Export Sales & Profit CSV'}
              </button>
              <button
                onClick={() => window.print()}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isAr ? 'طباعة / حفظ PDF' : 'Print / Save PDF'}
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 text-start">SKU</th>
                  <th className="px-4 py-3 text-start">{isAr ? 'الصنف' : 'Product'}</th>
                  <th className="px-4 py-3 text-end">{isAr ? 'الكمية' : 'Qty'}</th>
                  <th className="px-4 py-3 text-end">{isAr ? 'تكلفة الوحدة' : 'Unit Cost'}</th>
                  <th className="px-4 py-3 text-end">{isAr ? 'إجمالي التقييم' : 'Total Valuation'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {inventoryValuation.map((row) => (
                  <tr key={row.sku}>
                    <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-300">{row.sku}</td>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{row.name}</td>
                    <td className="px-4 py-3 text-end font-mono tabular-nums text-slate-900 dark:text-slate-100">{row.qty}</td>
                    <td className="px-4 py-3 text-end font-mono tabular-nums text-slate-600 dark:text-slate-300">{row.cost.toFixed(2)}</td>
                    <td className="px-4 py-3 text-end font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">{row.value.toFixed(2)} {cur}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
