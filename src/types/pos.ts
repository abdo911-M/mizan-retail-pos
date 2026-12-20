export type Language = 'ar' | 'en';
export type ThemeMode = 'light' | 'dark';
export type BusinessType = 'retail' | 'grocery' | 'clothing' | 'restaurant' | 'general';

export interface StoreSettings {
  appNameAr: string;
  appNameEn: string;
  storeNameAr: string;
  storeNameEn: string;
  vatNumber: string;
  crNumber: string;
  businessType: BusinessType;
  language: Language;
  theme: ThemeMode;
  accentColor: string;
  vatRate: number;
  taxInclusiveDefault: boolean;
  showHijriDate: boolean;
  receiptFooterAr: string;
  receiptFooterEn: string;
  allowNegativeStock: boolean;
}

export interface Category {
  id: string;
  nameAr: string;
  nameEn: string;
}

export interface Warehouse {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
}

export interface Product {
  id: string;
  sku: string;
  barcode: string;
  categoryId: string;
  nameAr: string;
  nameEn: string;
  unit: string;
  purchasePrice: number;
  sellingPrice: number;
  wholesalePrice: number;
  minStockLevel: number;
  status: 'active' | 'archived';
  variantsLabel?: string;
  stockByWarehouse: Record<string, number>;
}

export interface StockMovement {
  id: string;
  warehouseId: string;
  productId: string;
  productName: string;
  type: 'SALE' | 'PURCHASE' | 'TRANSFER_IN' | 'TRANSFER_OUT' | 'ADJUSTMENT' | 'RETURN';
  delta: number;
  note: string;
  createdAt: string;
  actor: string;
}

export interface Customer {
  id: string;
  code: string;
  name: string;
  phone: string;
  vatNumber?: string;
  balance: number;
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  phone: string;
  vatNumber?: string;
  balance: number;
}

export interface CartItem {
  productId: string;
  nameAr: string;
  nameEn: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  discount: number;
}

export interface PaymentEntry {
  method: 'CASH' | 'MADA' | 'CARD' | 'TRANSFER';
  amount: number;
  tendered: number;
  change: number;
}

export interface SaleRecord {
  id: string;
  invoiceNumber: string;
  sequenceNumber: number;
  type: 'TAX_INVOICE' | 'CREDIT_NOTE';
  status: 'COMPLETED' | 'RETURNED';
  originalInvoiceNumber?: string;
  warehouseId: string;
  cashierName: string;
  customerId?: string;
  customerName?: string;
  items: CartItem[];
  subtotalExclVat: number;
  discountAmount: number;
  vatAmount: number;
  totalInclVat: number;
  totalCogs: number;
  grossProfit: number;
  payments: PaymentEntry[];
  zatcaQrBase64: string;
  previousHash: string;
  currentHash: string;
  createdAt: string;
}

export interface PurchaseRecord {
  id: string;
  invoiceNumber: string;
  supplierId: string;
  supplierName: string;
  warehouseId: string;
  items: { productId: string; productName: string; quantity: number; unitCost: number }[];
  subtotal: number;
  vatAmount: number;
  totalAmount: number;
  paidAmount: number;
  status: 'PAID' | 'PARTIAL' | 'UNPAID';
  createdAt: string;
}

export interface ExpenseRecord {
  id: string;
  category: string;
  description: string;
  amount: number;
  vatAmount: number;
  paymentMethod: 'CASH' | 'BANK';
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  action: string;
  actor: string;
  entity: string;
  details: string;
  createdAt: string;
}

export interface RolePermissionConfig {
  roleName: string;
  roleLabelAr: string;
  permissions: string[];
}

export interface CashShift {
  isOpen: boolean;
  openedAt: string;
  openingBalance: number;
  cashSalesTotal: number;
  cashRefundsTotal: number;
  deposits: number;
  withdrawals: number;
}
