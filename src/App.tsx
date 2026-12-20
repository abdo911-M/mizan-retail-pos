import { useEffect, useState } from 'react';
import {
  BarChart3,
  Boxes,
  FileCheck2,
  LayoutDashboard,
  Moon,
  ShoppingCart,
  Sun,
} from 'lucide-react';
import {
  INITIAL_AUDIT_LOG,
  INITIAL_CATEGORIES,
  INITIAL_CUSTOMERS,
  INITIAL_EXPENSES,
  INITIAL_MOVEMENTS,
  INITIAL_PRODUCTS,
  INITIAL_PURCHASES,
  INITIAL_ROLES,
  INITIAL_SALES,
  INITIAL_SETTINGS,
  INITIAL_SHIFT,
  INITIAL_SUPPLIERS,
  INITIAL_WAREHOUSES,
} from './data/initialStore';
import {
  AuditEntry,
  CartItem,
  CashShift,
  Customer,
  ExpenseRecord,
  PaymentEntry,
  Product,
  PurchaseRecord,
  RolePermissionConfig,
  SaleRecord,
  StockMovement,
  StoreSettings,
  Supplier,
} from './types/pos';
import { computeSimpleHash, generateZatcaTlvBase64, round2 } from './utils/zatca';
import { DashboardView } from './components/DashboardView';
import { PosTerminalView } from './components/PosTerminalView';
import { CatalogInventoryView } from './components/CatalogInventoryView';
import { FinancePartnersView } from './components/FinancePartnersView';
import { GovernanceSystemView } from './components/GovernanceSystemView';
import { ReceiptModal } from './components/ReceiptModal';

type NavTab = 'dashboard' | 'pos' | 'catalog' | 'finance' | 'governance';

const STORAGE_KEY = 'mizan_retail_pos_v1';

function loadState<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY}_${key}`);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [settings, setSettings] = useState<StoreSettings>(() => loadState('settings', INITIAL_SETTINGS));
  const [products, setProducts] = useState<Product[]>(() => loadState('products', INITIAL_PRODUCTS));
  const [sales, setSales] = useState<SaleRecord[]>(() => loadState('sales', INITIAL_SALES));
  const [purchases, setPurchases] = useState<PurchaseRecord[]>(() => loadState('purchases', INITIAL_PURCHASES));
  const [expenses, setExpenses] = useState<ExpenseRecord[]>(() => loadState('expenses', INITIAL_EXPENSES));
  const [customers] = useState<Customer[]>(() => loadState('customers', INITIAL_CUSTOMERS));
  const [suppliers, setSuppliers] = useState<Supplier[]>(() => loadState('suppliers', INITIAL_SUPPLIERS));
  const [movements, setMovements] = useState<StockMovement[]>(() => loadState('movements', INITIAL_MOVEMENTS));
  const [roles, setRoles] = useState<RolePermissionConfig[]>(() => loadState('roles', INITIAL_ROLES));
  const [auditLog, setAuditLog] = useState<AuditEntry[]>(() => loadState('auditLog', INITIAL_AUDIT_LOG));
  const [shift, setShift] = useState<CashShift>(() => loadState('shift', INITIAL_SHIFT));
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>(INITIAL_WAREHOUSES[0].id);
  const [receiptSale, setReceiptSale] = useState<SaleRecord | null>(null);

  const isAr = settings.language === 'ar';

  // Sync HTML dir, lang, and Tailwind v4 dark class
  useEffect(() => {
    const root = document.documentElement;
    root.lang = settings.language;
    root.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.language, settings.theme]);

  // Persist workspace state
  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY}_settings`, JSON.stringify(settings));
    localStorage.setItem(`${STORAGE_KEY}_products`, JSON.stringify(products));
    localStorage.setItem(`${STORAGE_KEY}_sales`, JSON.stringify(sales));
    localStorage.setItem(`${STORAGE_KEY}_purchases`, JSON.stringify(purchases));
    localStorage.setItem(`${STORAGE_KEY}_expenses`, JSON.stringify(expenses));
    localStorage.setItem(`${STORAGE_KEY}_suppliers`, JSON.stringify(suppliers));
    localStorage.setItem(`${STORAGE_KEY}_movements`, JSON.stringify(movements));
    localStorage.setItem(`${STORAGE_KEY}_roles`, JSON.stringify(roles));
    localStorage.setItem(`${STORAGE_KEY}_auditLog`, JSON.stringify(auditLog));
    localStorage.setItem(`${STORAGE_KEY}_shift`, JSON.stringify(shift));
  }, [settings, products, sales, purchases, expenses, suppliers, movements, roles, auditLog, shift]);

  const appendAudit = (action: string, entity: string, details: string) => {
    setAuditLog((prev) => [
      {
        id: `aud-${Date.now()}`,
        action,
        actor: isAr ? 'مدير النظام' : 'Store Admin',
        entity,
        details,
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  const handleCompleteSale = (payload: {
    items: CartItem[];
    invoiceDiscount: number;
    taxInclusive: boolean;
    customerId?: string;
    payments: PaymentEntry[];
  }): SaleRecord | null => {
    const grossSum = round2(payload.items.reduce((s, i) => s + i.quantity * i.unitPrice - i.discount, 0));
    const netAfterDiscount = round2(Math.max(0, grossSum - payload.invoiceDiscount));
    const totalCogs = round2(payload.items.reduce((s, i) => s + i.quantity * i.unitCost, 0));

    let subtotalExclVat = 0;
    let vatAmount = 0;
    let totalInclVat = 0;

    if (payload.taxInclusive) {
      totalInclVat = netAfterDiscount;
      subtotalExclVat = round2(totalInclVat / (1 + settings.vatRate));
      vatAmount = round2(totalInclVat - subtotalExclVat);
    } else {
      subtotalExclVat = netAfterDiscount;
      vatAmount = round2(subtotalExclVat * settings.vatRate);
      totalInclVat = round2(subtotalExclVat + vatAmount);
    }

    const nextSeq = (sales.reduce((m, s) => Math.max(m, s.sequenceNumber), 0) || 0) + 1;
    const invoiceNumber = `INV-RUH-${String(nextSeq).padStart(6, '0')}`;
    const timestampIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const prevHash = sales[0]?.currentHash || computeSimpleHash('0');
    const currentHash = computeSimpleHash(invoiceNumber + prevHash + totalInclVat.toFixed(2));
    const zatcaQrBase64 = generateZatcaTlvBase64({
      sellerName: settings.storeNameAr,
      vatNumber: settings.vatNumber,
      timestampIso,
      invoiceTotal: totalInclVat,
      vatTotal: vatAmount,
    });

    const cust = customers.find((c) => c.id === payload.customerId);
    const newSale: SaleRecord = {
      id: `sale-${Date.now()}`,
      invoiceNumber,
      sequenceNumber: nextSeq,
      type: 'TAX_INVOICE',
      status: 'COMPLETED',
      warehouseId: selectedWarehouseId,
      cashierName: isAr ? 'مدير النظام' : 'Store Admin',
      customerId: cust?.id,
      customerName: cust?.name,
      items: payload.items,
      subtotalExclVat,
      discountAmount: payload.invoiceDiscount,
      vatAmount,
      totalInclVat,
      totalCogs,
      grossProfit: round2(subtotalExclVat - totalCogs),
      payments: payload.payments,
      zatcaQrBase64,
      previousHash: prevHash,
      currentHash,
      createdAt: timestampIso,
    };

    // Deduct stock atomically
    setProducts((prev) =>
      prev.map((p) => {
        const sold = payload.items.find((i) => i.productId === p.id);
        if (!sold) return p;
        const curQty = p.stockByWarehouse[selectedWarehouseId] ?? 0;
        return {
          ...p,
          stockByWarehouse: {
            ...p.stockByWarehouse,
            [selectedWarehouseId]: round2(curQty - sold.quantity),
          },
        };
      })
    );

    const newMovs: StockMovement[] = payload.items.map((i, idx) => ({
      id: `mov-${Date.now()}-${idx}`,
      warehouseId: selectedWarehouseId,
      productId: i.productId,
      productName: isAr ? i.nameAr : i.nameEn,
      type: 'SALE',
      delta: -i.quantity,
      note: invoiceNumber,
      createdAt: timestampIso,
      actor: isAr ? 'مدير النظام' : 'Store Admin',
    }));
    setMovements((prev) => [...newMovs, ...prev]);

    const cashPortion = payload.payments
      .filter((p) => p.method === 'CASH')
      .reduce((s, p) => s + p.amount, 0);
    if (cashPortion > 0 && shift.isOpen) {
      setShift((prev) => ({ ...prev, cashSalesTotal: round2(prev.cashSalesTotal + cashPortion) }));
    }

    setSales((prev) => [newSale, ...prev]);
    appendAudit('SALE_COMPLETED', invoiceNumber, `${totalInclVat.toFixed(2)} SAR`);
    return newSale;
  };

  const handleIssueCreditNote = (orig: SaleRecord, reason: string) => {
    const nextSeq = (sales.reduce((m, s) => Math.max(m, s.sequenceNumber), 0) || 0) + 1;
    const cnNumber = `CN-RUH-${String(nextSeq).padStart(6, '0')}`;
    const timestampIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const prevHash = sales[0]?.currentHash || computeSimpleHash('0');
    const qr = generateZatcaTlvBase64({
      sellerName: settings.storeNameAr,
      vatNumber: settings.vatNumber,
      timestampIso,
      invoiceTotal: Math.abs(orig.totalInclVat),
      vatTotal: Math.abs(orig.vatAmount),
    });

    const cn: SaleRecord = {
      ...orig,
      id: `cn-${Date.now()}`,
      invoiceNumber: cnNumber,
      sequenceNumber: nextSeq,
      type: 'CREDIT_NOTE',
      status: 'RETURNED',
      originalInvoiceNumber: orig.invoiceNumber,
      subtotalExclVat: -orig.subtotalExclVat,
      vatAmount: -orig.vatAmount,
      totalInclVat: -orig.totalInclVat,
      totalCogs: -orig.totalCogs,
      grossProfit: -orig.grossProfit,
      zatcaQrBase64: qr,
      previousHash: prevHash,
      currentHash: computeSimpleHash(cnNumber + prevHash),
      createdAt: timestampIso,
    };

    // Restock returned items
    setProducts((prev) =>
      prev.map((p) => {
        const retItem = orig.items.find((i) => i.productId === p.id);
        if (!retItem) return p;
        const curQty = p.stockByWarehouse[orig.warehouseId] ?? 0;
        return {
          ...p,
          stockByWarehouse: {
            ...p.stockByWarehouse,
            [orig.warehouseId]: round2(curQty + retItem.quantity),
          },
        };
      })
    );

    const retMovs: StockMovement[] = orig.items.map((i, idx) => ({
      id: `mov-ret-${Date.now()}-${idx}`,
      warehouseId: orig.warehouseId,
      productId: i.productId,
      productName: isAr ? i.nameAr : i.nameEn,
      type: 'RETURN',
      delta: i.quantity,
      note: `${cnNumber} · ${reason}`,
      createdAt: timestampIso,
      actor: isAr ? 'مدير النظام' : 'Store Admin',
    }));
    setMovements((prev) => [...retMovs, ...prev]);
    setSales((prev) => [cn, ...prev]);
    appendAudit('CREDIT_NOTE_ISSUED', cnNumber, `Ref: ${orig.invoiceNumber} · ${reason}`);
    setReceiptSale(cn);
  };

  const handleAddProduct = (prod: Omit<Product, 'id'>) => {
    const created: Product = { ...prod, id: `prd-${Date.now()}` };
    setProducts((prev) => [created, ...prev]);
    appendAudit('PRODUCT_CREATED', created.sku, created.nameAr);
  };

  const handleToggleArchiveProduct = (productId: string) => {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId ? { ...p, status: p.status === 'active' ? 'archived' : 'active' } : p
      )
    );
  };

  const handleAdjustStock = (warehouseId: string, productId: string, delta: number, reason: string) => {
    const target = products.find((p) => p.id === productId);
    if (!target) return;
    const cur = target.stockByWarehouse[warehouseId] ?? 0;
    if (!settings.allowNegativeStock && cur + delta < 0) return;

    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? { ...p, stockByWarehouse: { ...p.stockByWarehouse, [warehouseId]: round2(cur + delta) } }
          : p
      )
    );
    setMovements((prev) => [
      {
        id: `mov-adj-${Date.now()}`,
        warehouseId,
        productId,
        productName: isAr ? target.nameAr : target.nameEn,
        type: 'ADJUSTMENT',
        delta,
        note: reason,
        createdAt: new Date().toISOString(),
        actor: isAr ? 'مدير النظام' : 'Store Admin',
      },
      ...prev,
    ]);
    appendAudit('STOCK_ADJUSTED', target.sku, `${delta > 0 ? '+' : ''}${delta} · ${reason}`);
  };

  const handleTransferStock = (fromWh: string, toWh: string, productId: string, qty: number, note: string) => {
    const target = products.find((p) => p.id === productId);
    if (!target) return;
    const fromCur = target.stockByWarehouse[fromWh] ?? 0;
    const toCur = target.stockByWarehouse[toWh] ?? 0;
    if (!settings.allowNegativeStock && fromCur < qty) return;

    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? {
              ...p,
              stockByWarehouse: {
                ...p.stockByWarehouse,
                [fromWh]: round2(fromCur - qty),
                [toWh]: round2(toCur + qty),
              },
            }
          : p
      )
    );
    const now = new Date().toISOString();
    setMovements((prev) => [
      {
        id: `mov-tin-${Date.now()}`,
        warehouseId: toWh,
        productId,
        productName: isAr ? target.nameAr : target.nameEn,
        type: 'TRANSFER_IN',
        delta: qty,
        note,
        createdAt: now,
        actor: isAr ? 'مدير النظام' : 'Store Admin',
      },
      {
        id: `mov-tout-${Date.now()}`,
        warehouseId: fromWh,
        productId,
        productName: isAr ? target.nameAr : target.nameEn,
        type: 'TRANSFER_OUT',
        delta: -qty,
        note,
        createdAt: now,
        actor: isAr ? 'مدير النظام' : 'Store Admin',
      },
      ...prev,
    ]);
    appendAudit('STOCK_TRANSFER', target.sku, `${qty} units (${fromWh} -> ${toWh})`);
  };

  const handleCreatePurchase = (payload: {
    supplierId: string;
    productId: string;
    quantity: number;
    unitCost: number;
    paidAmount: number;
  }) => {
    const sup = suppliers.find((s) => s.id === payload.supplierId);
    const prod = products.find((p) => p.id === payload.productId);
    if (!sup || !prod) return;
    const sub = round2(payload.quantity * payload.unitCost);
    const vat = round2(sub * settings.vatRate);
    const total = round2(sub + vat);
    const invNum = `SUP-${Date.now().toString().slice(-6)}`;
    const status = payload.paidAmount >= total ? 'PAID' : payload.paidAmount > 0 ? 'PARTIAL' : 'UNPAID';

    setPurchases((prev) => [
      {
        id: `pur-${Date.now()}`,
        invoiceNumber: invNum,
        supplierId: sup.id,
        supplierName: sup.name,
        warehouseId: selectedWarehouseId,
        items: [
          {
            productId: prod.id,
            productName: isAr ? prod.nameAr : prod.nameEn,
            quantity: payload.quantity,
            unitCost: payload.unitCost,
          },
        ],
        subtotal: sub,
        vatAmount: vat,
        totalAmount: total,
        paidAmount: payload.paidAmount,
        status,
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);

    setProducts((prev) =>
      prev.map((p) =>
        p.id === prod.id
          ? {
              ...p,
              purchasePrice: payload.unitCost,
              stockByWarehouse: {
                ...p.stockByWarehouse,
                [selectedWarehouseId]: round2((p.stockByWarehouse[selectedWarehouseId] ?? 0) + payload.quantity),
              },
            }
          : p
      )
    );
    setSuppliers((prev) =>
      prev.map((s) =>
        s.id === sup.id ? { ...s, balance: round2(s.balance + (total - payload.paidAmount)) } : s
      )
    );
    appendAudit('PURCHASE_RECEIVED', invNum, `${total.toFixed(2)} SAR`);
  };

  const handleAddExpense = (payload: {
    category: string;
    description: string;
    amount: number;
    method: 'CASH' | 'BANK';
  }) => {
    const vat = round2(payload.amount * settings.vatRate);
    setExpenses((prev) => [
      {
        id: `exp-${Date.now()}`,
        category: payload.category,
        description: payload.description,
        amount: payload.amount,
        vatAmount: vat,
        paymentMethod: payload.method,
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
    if (payload.method === 'CASH' && shift.isOpen) {
      setShift((prev) => ({ ...prev, withdrawals: round2(prev.withdrawals + payload.amount) }));
    }
    appendAudit('EXPENSE_RECORDED', payload.category, `${payload.amount.toFixed(2)} SAR`);
  };

  const handleCashShiftAction = (action: 'DEPOSIT' | 'WITHDRAWAL' | 'CLOSE' | 'OPEN', amount: number) => {
    if (action === 'DEPOSIT') {
      setShift((prev) => ({ ...prev, deposits: round2(prev.deposits + amount) }));
    } else if (action === 'WITHDRAWAL') {
      setShift((prev) => ({ ...prev, withdrawals: round2(prev.withdrawals + amount) }));
    } else if (action === 'CLOSE') {
      setShift((prev) => ({ ...prev, isOpen: false }));
      appendAudit('CASH_SHIFT_CLOSED', 'Drawer', `Reconciled`);
    } else {
      setShift({
        isOpen: true,
        openedAt: new Date().toISOString(),
        openingBalance: amount,
        cashSalesTotal: 0,
        cashRefundsTotal: 0,
        deposits: 0,
        withdrawals: 0,
      });
      appendAudit('CASH_SHIFT_OPENED', 'Drawer', `Opening: ${amount.toFixed(2)} SAR`);
    }
  };

  const handleToggleRolePermission = (roleName: string, perm: string) => {
    setRoles((prev) =>
      prev.map((r) => {
        if (r.roleName !== roleName) return r;
        const exists = r.permissions.includes(perm);
        return {
          ...r,
          permissions: exists ? r.permissions.filter((p) => p !== perm) : [...r.permissions, perm],
        };
      })
    );
    appendAudit('RBAC_UPDATED', roleName, perm);
  };

  const handleExportBackup = () => {
    const snapshot = {
      exportedAt: new Date().toISOString(),
      version: '1.0.0',
      settings,
      products,
      sales,
      purchases,
      expenses,
      suppliers,
      movements,
      roles,
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mizan_pos_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    appendAudit('BACKUP_EXPORTED', 'Database', 'Full JSON snapshot');
  };

  const handleRestoreBackup = (jsonText: string): { ok: boolean; message: string } => {
    try {
      const parsed = JSON.parse(jsonText);
      if (!parsed.products || !parsed.sales || !parsed.settings) {
        return { ok: false, message: isAr ? 'ملف النسخة الاحتياطية غير مكتمل.' : 'Invalid backup structure.' };
      }
      setSettings(parsed.settings);
      setProducts(parsed.products);
      setSales(parsed.sales);
      if (parsed.purchases) setPurchases(parsed.purchases);
      if (parsed.expenses) setExpenses(parsed.expenses);
      if (parsed.suppliers) setSuppliers(parsed.suppliers);
      if (parsed.movements) setMovements(parsed.movements);
      if (parsed.roles) setRoles(parsed.roles);
      appendAudit('BACKUP_RESTORED', 'Database', 'Restored snapshot');
      return { ok: true, message: isAr ? 'تمت استعادة البيانات بنجاح.' : 'Backup restored successfully.' };
    } catch {
      return { ok: false, message: isAr ? 'تعذر قراءة ملف النسخة الاحتياطية.' : 'Failed to parse backup file.' };
    }
  };

  const navItems: { id: NavTab; labelAr: string; labelEn: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', labelAr: 'لوحة التحكم', labelEn: 'Dashboard', icon: LayoutDashboard },
    { id: 'pos', labelAr: 'نقطة البيع (POS)', labelEn: 'Point of Sale', icon: ShoppingCart },
    { id: 'catalog', labelAr: 'المنتجات والمخزون', labelEn: 'Products & Inventory', icon: Boxes },
    { id: 'finance', labelAr: 'المالية والتقارير', labelEn: 'Finance & Reports', icon: BarChart3 },
    { id: 'governance', labelAr: 'ZATCA والأمان والنظام', labelEn: 'ZATCA, RBAC & Desktop', icon: FileCheck2 },
  ];

  const activeNavLabel = navItems.find((n) => n.id === activeTab);

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Sidebar Navigation */}
      <aside className="no-print hidden md:flex md:w-64 md:flex-col border-e border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
        <div className="h-16 px-5 flex items-center border-b border-slate-200 dark:border-slate-800">
          <span className="text-base font-bold tracking-tight whitespace-nowrap truncate">
            {isAr ? settings.appNameAr : settings.appNameEn}
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                style={active ? { backgroundColor: settings.accentColor } : undefined}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{isAr ? item.labelAr : item.labelEn}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs text-slate-500 dark:text-slate-400">
          <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">
            {isAr ? settings.storeNameAr : settings.storeNameEn}
          </p>
          <p className="font-mono tabular-nums">VAT · {settings.vatNumber}</p>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean 3-Zone Top Header */}
        <header className="no-print h-16 px-4 md:px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
              {isAr ? activeNavLabel?.labelAr : activeNavLabel?.labelEn}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <select
              aria-label="Warehouse Selector"
              value={selectedWarehouseId}
              onChange={(e) => setSelectedWarehouseId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200"
            >
              {INITIAL_WAREHOUSES.map((w) => (
                <option key={w.id} value={w.id}>
                  {isAr ? w.nameAr : w.nameEn}
                </option>
              ))}
            </select>

            <button
              onClick={() => setSettings((s) => ({ ...s, language: s.language === 'ar' ? 'en' : 'ar' }))}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
            >
              {isAr ? 'EN' : 'عربي'}
            </button>

            <button
              onClick={() => setSettings((s) => ({ ...s, theme: s.theme === 'light' ? 'dark' : 'light' }))}
              aria-label="Toggle Theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
            >
              {settings.theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Mobile Tab Switcher */}
        <div className="no-print md:hidden flex overflow-x-auto gap-1 px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 ${
                activeTab === item.id ? 'text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
              style={activeTab === item.id ? { backgroundColor: settings.accentColor } : undefined}
            >
              {isAr ? item.labelAr : item.labelEn}
            </button>
          ))}
        </div>

        <main className="flex-1 p-4 md:p-6 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              lang={settings.language}
              settings={settings}
              sales={sales}
              products={products}
              expenses={expenses}
              warehouses={INITIAL_WAREHOUSES}
              selectedWarehouseId={selectedWarehouseId}
              onGoToPos={() => setActiveTab('pos')}
              onSelectReceipt={setReceiptSale}
            />
          )}

          {activeTab === 'pos' && (
            <PosTerminalView
              lang={settings.language}
              settings={settings}
              categories={INITIAL_CATEGORIES}
              products={products}
              customers={customers}
              warehouses={INITIAL_WAREHOUSES}
              selectedWarehouseId={selectedWarehouseId}
              sales={sales}
              onCompleteSale={handleCompleteSale}
              onIssueCreditNote={handleIssueCreditNote}
              onSelectReceipt={setReceiptSale}
            />
          )}

          {activeTab === 'catalog' && (
            <CatalogInventoryView
              lang={settings.language}
              settings={settings}
              categories={INITIAL_CATEGORIES}
              products={products}
              warehouses={INITIAL_WAREHOUSES}
              movements={movements}
              selectedWarehouseId={selectedWarehouseId}
              onAddProduct={handleAddProduct}
              onToggleArchiveProduct={handleToggleArchiveProduct}
              onAdjustStock={handleAdjustStock}
              onTransferStock={handleTransferStock}
            />
          )}

          {activeTab === 'finance' && (
            <FinancePartnersView
              lang={settings.language}
              settings={settings}
              products={products}
              sales={sales}
              customers={customers}
              suppliers={suppliers}
              purchases={purchases}
              expenses={expenses}
              shift={shift}
              selectedWarehouseId={selectedWarehouseId}
              onCreatePurchase={handleCreatePurchase}
              onAddExpense={handleAddExpense}
              onCashShiftAction={handleCashShiftAction}
            />
          )}

          {activeTab === 'governance' && (
            <GovernanceSystemView
              lang={settings.language}
              settings={settings}
              sales={sales}
              roles={roles}
              auditLog={auditLog}
              onUpdateSettings={(patch) => setSettings((s) => ({ ...s, ...patch }))}
              onToggleRolePermission={handleToggleRolePermission}
              onExportBackup={handleExportBackup}
              onRestoreBackup={handleRestoreBackup}
            />
          )}
        </main>
      </div>

      <ReceiptModal
        sale={receiptSale}
        settings={settings}
        lang={settings.language}
        onClose={() => setReceiptSale(null)}
      />
    </div>
  );
}
