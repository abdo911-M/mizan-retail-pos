import React, { useMemo } from 'react';
import {
  ExpenseRecord,
  Language,
  Product,
  SaleRecord,
  StoreSettings,
  Warehouse,
} from '../types/pos';
import { formatHijriDate, round2 } from '../utils/zatca';

interface DashboardViewProps {
  lang: Language;
  settings: StoreSettings;
  sales: SaleRecord[];
  products: Product[];
  expenses: ExpenseRecord[];
  warehouses: Warehouse[];
  selectedWarehouseId: string;
  onGoToPos: () => void;
  onSelectReceipt: (sale: SaleRecord) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  lang,
  settings,
  sales,
  products,
  expenses,
  warehouses,
  selectedWarehouseId,
  onGoToPos,
  onSelectReceipt,
}) => {
  const isAr = lang === 'ar';
  const cur = isAr ? 'ر.س' : 'SAR';

  const metrics = useMemo(() => {
    const validSales = sales.filter((s) => s.status === 'COMPLETED' || s.status === 'RETURNED');
    const totalRevenueInclVat = round2(validSales.reduce((sum, s) => sum + s.totalInclVat, 0));
    const netSalesExclVat = round2(validSales.reduce((sum, s) => sum + s.subtotalExclVat, 0));
    const totalVat = round2(validSales.reduce((sum, s) => sum + s.vatAmount, 0));
    const totalCogs = round2(validSales.reduce((sum, s) => sum + s.totalCogs, 0));
    const grossProfit = round2(netSalesExclVat - totalCogs);
    const totalExpenses = round2(expenses.reduce((sum, e) => sum + e.amount, 0));
    const netProfit = round2(grossProfit - totalExpenses);
    const completedCount = sales.filter((s) => s.status === 'COMPLETED').length;

    const lowStockItems = products
      .filter((p) => p.status === 'active')
      .map((p) => ({
        product: p,
        qty: p.stockByWarehouse[selectedWarehouseId] ?? 0,
      }))
      .filter((entry) => entry.qty <= entry.product.minStockLevel);

    const productSalesMap = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const sale of validSales) {
      for (const item of sale.items) {
        const sign = sale.type === 'CREDIT_NOTE' ? -1 : 1;
        const prev = productSalesMap.get(item.productId) || {
          name: isAr ? item.nameAr : item.nameEn,
          qty: 0,
          revenue: 0,
        };
        prev.qty += item.quantity * sign;
        prev.revenue = round2(prev.revenue + item.quantity * item.unitPrice * sign);
        productSalesMap.set(item.productId, prev);
      }
    }
    const topProducts = Array.from(productSalesMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    return {
      totalRevenueInclVat,
      netSalesExclVat,
      totalVat,
      totalCogs,
      grossProfit,
      totalExpenses,
      netProfit,
      completedCount,
      lowStockItems,
      topProducts,
    };
  }, [sales, products, expenses, selectedWarehouseId, isAr]);

  const activeWarehouse = warehouses.find((w) => w.id === selectedWarehouseId);
  const maxTopRev = Math.max(1, ...metrics.topProducts.map((p) => p.revenue));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {isAr ? 'ملخص الأداء التجاري والمالي' : 'Commercial & Financial Overview'}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{isAr ? settings.storeNameAr : settings.storeNameEn}</span>
            <span aria-hidden="true">·</span>
            <span>{isAr ? activeWarehouse?.nameAr : activeWarehouse?.nameEn}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">VAT {settings.vatNumber}</span>
            {settings.showHijriDate && (
              <>
                <span aria-hidden="true">·</span>
                <span>{formatHijriDate(new Date().toISOString(), lang)}</span>
              </>
            )}
          </div>
        </div>
        <button
          onClick={onGoToPos}
          style={{ backgroundColor: settings.accentColor }}
          className="px-4 py-2 text-sm font-semibold text-white rounded-lg hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
        >
          {isAr ? 'فتح نقطة البيع (الكاشير)' : 'Open POS Terminal'}
        </button>
      </div>

      {/* Primary KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr ? 'إجمالي المبيعات (شامل الضريبة)' : 'Gross Sales (Incl. VAT)'}
          </p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {metrics.totalRevenueInclVat.toFixed(2)} <span className="text-xs font-normal">{cur}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {isAr ? `الضريبة المحصلة: ${metrics.totalVat.toFixed(2)}` : `VAT: ${metrics.totalVat.toFixed(2)}`}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr ? 'صافي الإيرادات (بدون ضريبة)' : 'Net Revenue (Excl. VAT)'}
          </p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {metrics.netSalesExclVat.toFixed(2)} <span className="text-xs font-normal">{cur}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {isAr ? `تكلفة البضاعة: ${metrics.totalCogs.toFixed(2)}` : `COGS: ${metrics.totalCogs.toFixed(2)}`}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr ? 'مجمل الربح (Gross Profit)' : 'Estimated Gross Profit'}
          </p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {metrics.grossProfit.toFixed(2)} <span className="text-xs font-normal">{cur}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {isAr ? `المصروفات: ${metrics.totalExpenses.toFixed(2)}` : `Expenses: ${metrics.totalExpenses.toFixed(2)}`}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr ? 'صافي الربح الفعلي' : 'Net Profit (After Expenses)'}
          </p>
          <p
            className={`mt-2 text-2xl font-bold font-mono tabular-nums ${
              metrics.netProfit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
            }`}
          >
            {metrics.netProfit.toFixed(2)} <span className="text-xs font-normal">{cur}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {isAr ? 'الربح الحقيقي بعد التكلفة والمصاريف' : 'True profit after COGS & OpEx'}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr ? 'العمليات وتنبيهات المخزون' : 'Transactions & Alerts'}
          </p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {metrics.completedCount}
          </p>
          <p
            className={`mt-1 text-xs font-medium tabular-nums ${
              metrics.lowStockItems.length > 0
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {isAr
              ? `${metrics.lowStockItems.length} أصناف قاربت النفاد`
              : `${metrics.lowStockItems.length} low-stock alerts`}
          </p>
        </div>
      </div>

      {/* Main Split: Top Products + Low Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {isAr ? 'المنتجات الأكثر مبيعاً' : 'Top-Selling Products'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {isAr ? 'مرتبة حسب صافي قيمة المبيعات الفعلية' : 'Ranked by realized sales revenue'}
          </p>
          <div className="mt-5 space-y-4">
            {metrics.topProducts.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {isAr ? 'لا توجد مبيعات مسجلة بعد.' : 'No sales recorded yet.'}
              </p>
            ) : (
              metrics.topProducts.map((item) => {
                const pct = Math.max(6, Math.round((item.revenue / maxTopRev) * 100));
                return (
                  <div key={item.name} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-4 text-sm">
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{item.name}</span>
                      <span className="font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 shrink-0">
                        {item.qty} × · {item.revenue.toFixed(2)} {cur}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded transition-all"
                        style={{ width: `${pct}%`, backgroundColor: settings.accentColor }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-5 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {isAr ? 'تنبيهات انخفاض المخزون' : 'Low-Stock Alerts'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {isAr ? 'الأصناف التي وصلت للحد الأدنى في المستودع المحدد' : 'Items at or below minimum threshold'}
          </p>
          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {metrics.lowStockItems.length === 0 ? (
              <p className="py-4 text-sm text-emerald-700 dark:text-emerald-400">
                {isAr ? 'جميع الأصناف فوق الحد الأدنى الآمن.' : 'All active items are above minimum stock levels.'}
              </p>
            ) : (
              metrics.lowStockItems.map(({ product, qty }) => (
                <div key={product.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {isAr ? product.nameAr : product.nameEn}
                    </p>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400">{product.sku}</p>
                  </div>
                  <div className="text-end shrink-0">
                    <p className="text-sm font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
                      {qty} / {product.minStockLevel}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isAr ? 'الرصيد / الحد الأدنى' : 'Stock / Min'}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Sales Table */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {isAr ? 'أحدث الفواتير والعمليات' : 'Recent Invoices & Transactions'}
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {sales.length} {isAr ? 'سجل' : 'records'}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3 text-start font-semibold">{isAr ? 'رقم الفاتورة' : 'Invoice #'}</th>
                <th className="px-4 py-3 text-start font-semibold">{isAr ? 'النوع' : 'Type'}</th>
                <th className="px-4 py-3 text-start font-semibold">{isAr ? 'الكاشير' : 'Cashier'}</th>
                <th className="px-4 py-3 text-end font-semibold">{isAr ? 'الضريبة' : 'VAT 15%'}</th>
                <th className="px-4 py-3 text-end font-semibold">{isAr ? 'الإجمالي' : 'Total'}</th>
                <th className="px-4 py-3 text-end font-semibold">{isAr ? 'مجمل الربح' : 'Gross Profit'}</th>
                <th className="px-4 py-3 text-end font-semibold">{isAr ? 'الإجراء' : 'Action'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sales.slice(0, 8).map((sale) => (
                <tr key={sale.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3 font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {sale.invoiceNumber}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                    {sale.type === 'CREDIT_NOTE'
                      ? isAr
                        ? 'إشعار دائن (مرتجع)'
                        : 'Credit Note (381)'
                      : isAr
                      ? 'فاتورة ضريبية'
                      : 'Tax Invoice (388)'}
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{sale.cashierName}</td>
                  <td className="px-4 py-3 text-end font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {sale.vatAmount.toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-end font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {sale.totalInclVat.toFixed(2)} {cur}
                  </td>
                  <td className="px-4 py-3 text-end font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {sale.grossProfit.toFixed(2)} {cur}
                  </td>
                  <td className="px-4 py-3 text-end">
                    <button
                      onClick={() => onSelectReceipt(sale)}
                      className="text-xs font-semibold hover:underline"
                      style={{ color: settings.accentColor }}
                    >
                      {isAr ? 'عرض الفاتورة و QR' : 'Receipt & QR'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
