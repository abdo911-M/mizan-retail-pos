import React, { useMemo, useState } from 'react';
import {
  Category,
  Language,
  Product,
  StockMovement,
  StoreSettings,
  Warehouse,
} from '../types/pos';

interface CatalogInventoryViewProps {
  lang: Language;
  settings: StoreSettings;
  categories: Category[];
  products: Product[];
  warehouses: Warehouse[];
  movements: StockMovement[];
  selectedWarehouseId: string;
  onAddProduct: (product: Omit<Product, 'id'>) => void;
  onToggleArchiveProduct: (productId: string) => void;
  onAdjustStock: (warehouseId: string, productId: string, delta: number, reason: string) => void;
  onTransferStock: (fromWh: string, toWh: string, productId: string, qty: number, note: string) => void;
}

export const CatalogInventoryView: React.FC<CatalogInventoryViewProps> = ({
  lang,
  settings,
  categories,
  products,
  warehouses,
  movements,
  selectedWarehouseId,
  onAddProduct,
  onToggleArchiveProduct,
  onAdjustStock,
  onTransferStock,
}) => {
  const isAr = lang === 'ar';
  const cur = isAr ? 'ر.س' : 'SAR';

  const [tab, setTab] = useState<'catalog' | 'adjust' | 'movements'>('catalog');
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  // Add Product Form State
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [catId, setCatId] = useState(categories[0]?.id || 'cat-1');
  const [cost, setCost] = useState('25');
  const [price, setPrice] = useState('45');
  const [wholesale, setWholesale] = useState('38');
  const [initStock, setInitStock] = useState('20');
  const [minStock, setMinStock] = useState('5');

  // Stock Adjustment & Transfer State
  const [adjProductId, setAdjProductId] = useState(products[0]?.id || '');
  const [adjDelta, setAdjDelta] = useState('5');
  const [adjReason, setAdjReason] = useState('');
  const [fromWh, setFromWh] = useState(warehouses[0]?.id || 'wh-1');
  const [toWh, setToWh] = useState(warehouses[1]?.id || 'wh-2');
  const [transferQty, setTransferQty] = useState('3');
  const [feedback, setFeedback] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (!showArchived && p.status === 'archived') return false;
      if (!q) return true;
      return (
        p.nameAr.toLowerCase().includes(q) ||
        p.nameEn.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [products, search, showArchived]);

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sku.trim() || !nameAr.trim()) return;
    onAddProduct({
      sku: sku.trim().toUpperCase(),
      barcode: barcode.trim() || `6281${Date.now().toString().slice(-9)}`,
      categoryId: catId,
      nameAr: nameAr.trim(),
      nameEn: nameEn.trim() || nameAr.trim(),
      unit: isAr ? 'قطعة / Pcs' : 'Pcs',
      purchasePrice: Math.max(0, parseFloat(cost) || 0),
      sellingPrice: Math.max(0, parseFloat(price) || 0),
      wholesalePrice: Math.max(0, parseFloat(wholesale) || 0),
      minStockLevel: Math.max(0, parseInt(minStock, 10) || 5),
      status: 'active',
      stockByWarehouse: {
        [selectedWarehouseId]: Math.max(0, parseInt(initStock, 10) || 0),
      },
    });
    setSku('');
    setBarcode('');
    setNameAr('');
    setNameEn('');
    setFeedback(isAr ? 'تمت إضافة الصنف بنجاح.' : 'Product created successfully.');
  };

  const handleAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    const delta = parseFloat(adjDelta);
    if (!adjProductId || isNaN(delta) || delta === 0) return;
    onAdjustStock(selectedWarehouseId, adjProductId, delta, adjReason || (isAr ? 'جرد وتعديل يدوي' : 'Manual count adjustment'));
    setAdjReason('');
    setFeedback(isAr ? 'تم تسجيل حركة التسوية المخزنية.' : 'Stock adjustment recorded.');
  };

  const handleTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseFloat(transferQty);
    if (fromWh === toWh || isNaN(qty) || qty <= 0) {
      setFeedback(isAr ? 'يرجى اختيار مستودعين مختلفين وكمية صحيحة.' : 'Select distinct warehouses and valid quantity.');
      return;
    }
    onTransferStock(fromWh, toWh, adjProductId, qty, isAr ? 'تحويل مخزني بين الفروع' : 'Inter-branch stock transfer');
    setFeedback(isAr ? 'تم التحويل بين المستودعات بنجاح.' : 'Warehouse transfer completed.');
  };

  const exportProductsCsv = () => {
    const header = ['SKU', 'Barcode', 'Name AR', 'Name EN', 'Cost', 'Selling Price', 'Stock'];
    const rows = products.map((p) => [
      p.sku,
      p.barcode,
      `"${p.nameAr}"`,
      `"${p.nameEn}"`,
      p.purchasePrice.toFixed(2),
      p.sellingPrice.toFixed(2),
      p.stockByWarehouse[selectedWarehouseId] ?? 0,
    ]);
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mizan_catalog_${selectedWarehouseId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {isAr ? 'إدارة المنتجات والمستودعات' : 'Products & Multi-Warehouse Inventory'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr ? 'الأصناف، التسعير، الجرد، التحويلات المخزنية، ومنع السحب السالب' : 'Catalog, pricing, stock counts, transfers & negative stock guard'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={exportProductsCsv}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {isAr ? 'تصدير CSV / Excel' : 'Export CSV / Excel'}
          </button>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            {(
              [
                ['catalog', isAr ? 'كتالوج المنتجات' : 'Catalog'],
                ['adjust', isAr ? 'الجرد والتحويل' : 'Adjust & Transfer'],
                ['movements', isAr ? 'حركة المخزون' : 'Movements'],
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
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {feedback}
        </div>
      )}

      {tab === 'catalog' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateProduct}
            className="xl:col-span-4 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isAr ? 'إضافة صنف جديد' : 'Add New Product'}
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="SKU (e.g. COF-901)"
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
                required
              />
              <input
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder={isAr ? 'الباركود (تلقائي إذا فارغ)' : 'Barcode (auto if empty)'}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
              />
            </div>
            <input
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              placeholder={isAr ? 'اسم الصنف بالعربية' : 'Arabic Product Name'}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
              required
            />
            <input
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              placeholder={isAr ? 'الاسم بالإنجليزية' : 'English Product Name'}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
            />
            <select
              value={catId}
              onChange={(e) => setCatId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {isAr ? c.nameAr : c.nameEn}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{isAr ? 'التكلفة' : 'Cost'}</label>
                <input
                  type="number"
                  step="0.01"
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{isAr ? 'سعر البيع' : 'Selling'}</label>
                <input
                  type="number"
                  step="0.01"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{isAr ? 'الجملة' : 'Wholesale'}</label>
                <input
                  type="number"
                  step="0.01"
                  value={wholesale}
                  onChange={(e) => setWholesale(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{isAr ? 'الرصيد الافتتاحي' : 'Initial Qty'}</label>
                <input
                  type="number"
                  value={initStock}
                  onChange={(e) => setInitStock(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{isAr ? 'حد التنبيه' : 'Min Alert'}</label>
                <input
                  type="number"
                  value={minStock}
                  onChange={(e) => setMinStock(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
            <button
              type="submit"
              style={{ backgroundColor: settings.accentColor }}
              className="w-full py-2.5 rounded-lg text-xs font-bold text-white"
            >
              {isAr ? 'حفظ الصنف في القاعدة' : 'Save Product'}
            </button>
          </form>

          <div className="xl:col-span-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isAr ? 'بحث في المنتجات...' : 'Search catalog...'}
                className="w-64 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
              />
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showArchived}
                  onChange={(e) => setShowArchived(e.target.checked)}
                />
                {isAr ? 'عرض الأصناف المؤرشفة' : 'Show archived'}
              </label>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 text-start font-semibold">SKU / Barcode</th>
                    <th className="px-4 py-3 text-start font-semibold">{isAr ? 'الصنف' : 'Product'}</th>
                    <th className="px-4 py-3 text-end font-semibold">{isAr ? 'التكلفة' : 'Cost'}</th>
                    <th className="px-4 py-3 text-end font-semibold">{isAr ? 'البيع' : 'Price'}</th>
                    <th className="px-4 py-3 text-end font-semibold">{isAr ? 'الرصيد' : 'Stock'}</th>
                    <th className="px-4 py-3 text-end font-semibold">{isAr ? 'الحالة' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filtered.map((p) => {
                    const qty = p.stockByWarehouse[selectedWarehouseId] ?? 0;
                    return (
                      <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-300">
                          <div>{p.sku}</div>
                          <div className="text-[11px] text-slate-400">{p.barcode}</div>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                          {isAr ? p.nameAr : p.nameEn}
                        </td>
                        <td className="px-4 py-3 text-end font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {p.purchasePrice.toFixed(2)}
                        </td>
                        <td className="px-4 py-3 text-end font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                          {p.sellingPrice.toFixed(2)} {cur}
                        </td>
                        <td className="px-4 py-3 text-end font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                          {qty}
                        </td>
                        <td className="px-4 py-3 text-end">
                          <button
                            onClick={() => onToggleArchiveProduct(p.id)}
                            className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline"
                          >
                            {p.status === 'active'
                              ? isAr
                                ? 'أرشفة'
                                : 'Archive'
                              : isAr
                              ? 'تفعيل'
                              : 'Restore'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'adjust' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <form
            onSubmit={handleAdjust}
            className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isAr ? 'تسوية وجرد المخزون' : 'Stock Count / Adjustment'}
            </h2>
            <select
              value={adjProductId}
              onChange={(e) => setAdjProductId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} · {isAr ? p.nameAr : p.nameEn} ({p.stockByWarehouse[selectedWarehouseId] ?? 0})
                </option>
              ))}
            </select>
            <input
              type="number"
              value={adjDelta}
              onChange={(e) => setAdjDelta(e.target.value)}
              placeholder={isAr ? 'الفرق (+ للإضافة / - للخصم)' : 'Delta (+ add / - deduct)'}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
            />
            <input
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              placeholder={isAr ? 'سبب التسوية (مثال: جرد دوري / تالف)' : 'Adjustment reason...'}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              style={{ backgroundColor: settings.accentColor }}
              className="w-full py-2.5 rounded-lg text-xs font-bold text-white"
            >
              {isAr ? 'تنفيذ التسوية المخزنية' : 'Apply Stock Adjustment'}
            </button>
          </form>

          <form
            onSubmit={handleTransfer}
            className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isAr ? 'تحويل مخزون بين المستودعات' : 'Inter-Warehouse Transfer'}
            </h2>
            <select
              value={adjProductId}
              onChange={(e) => setAdjProductId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} · {isAr ? p.nameAr : p.nameEn}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={fromWh}
                onChange={(e) => setFromWh(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {isAr ? `من: ${w.nameAr}` : `From: ${w.nameEn}`}
                  </option>
                ))}
              </select>
              <select
                value={toWh}
                onChange={(e) => setToWh(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {isAr ? `إلى: ${w.nameAr}` : `To: ${w.nameEn}`}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="number"
              min={1}
              value={transferQty}
              onChange={(e) => setTransferQty(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg text-xs font-bold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
            >
              {isAr ? 'ترحيل التحويل المخزني' : 'Execute Transfer'}
            </button>
          </form>
        </div>
      )}

      {tab === 'movements' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 text-start font-semibold">{isAr ? 'التاريخ' : 'Timestamp'}</th>
                  <th className="px-4 py-3 text-start font-semibold">{isAr ? 'الصنف' : 'Product'}</th>
                  <th className="px-4 py-3 text-start font-semibold">{isAr ? 'النوع' : 'Type'}</th>
                  <th className="px-4 py-3 text-end font-semibold">{isAr ? 'الكمية' : 'Delta'}</th>
                  <th className="px-4 py-3 text-start font-semibold">{isAr ? 'المرجع' : 'Note'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {new Date(m.createdAt).toLocaleString(isAr ? 'ar-SA' : 'en-GB')}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{m.productName}</td>
                    <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-300">{m.type}</td>
                    <td
                      className={`px-4 py-3 text-end font-mono tabular-nums font-bold ${
                        m.delta >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {m.delta > 0 ? `+${m.delta}` : m.delta}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{m.note}</td>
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
