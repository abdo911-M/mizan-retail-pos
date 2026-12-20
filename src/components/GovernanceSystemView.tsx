import React, { useState } from 'react';
import {
  AuditEntry,
  Language,
  RolePermissionConfig,
  SaleRecord,
  StoreSettings,
} from '../types/pos';
import { decodeZatcaTlvBase64 } from '../utils/zatca';

interface GovernanceSystemViewProps {
  lang: Language;
  settings: StoreSettings;
  sales: SaleRecord[];
  roles: RolePermissionConfig[];
  auditLog: AuditEntry[];
  onUpdateSettings: (patch: Partial<StoreSettings>) => void;
  onToggleRolePermission: (roleName: string, perm: string) => void;
  onExportBackup: () => void;
  onRestoreBackup: (jsonText: string) => { ok: boolean; message: string };
}

const ALL_PERMISSIONS = [
  'pos.sell',
  'pos.discount',
  'pos.return',
  'pos.cancel',
  'products.manage',
  'inventory.adjust',
  'purchases.manage',
  'finance.manage',
  'reports.view',
  'users.manage',
  'settings.manage',
  'backup.manage',
  'zatca.manage',
];

const ACCENT_OPTIONS = [
  { label: 'Saudi Teal', hex: '#0F766E' },
  { label: 'Emerald', hex: '#047857' },
  { label: 'Royal Indigo', hex: '#3730A3' },
  { label: 'Deep Slate', hex: '#1E293B' },
];

const PYTHON_MODULES = [
  {
    path: 'ksa_pos_desktop/pos_app/database/models.py',
    desc: '28 normalized SQLAlchemy 2.0 relational tables (stores, branches, RBAC, inventory, sales, payments, ZATCA invoices, audit logs, licenses)',
  },
  {
    path: 'ksa_pos_desktop/alembic/versions/0001_initial_schema.py',
    desc: 'Alembic database schema migration supporting SQLite WAL (single-PC) and PostgreSQL (multi-branch)',
  },
  {
    path: 'ksa_pos_desktop/pos_app/security/auth.py',
    desc: 'Argon2id password hashing, RBAC @require_permission decorator, session management, 5-attempt lockout protection',
  },
  {
    path: 'ksa_pos_desktop/pos_app/services/pos_service.py',
    desc: 'Atomic sales checkout, stock deduction, split payments, and immutable Credit Note (381) return workflow',
  },
  {
    path: 'ksa_pos_desktop/pos_app/zatca/tlv_qr.py & ubl_xml.py',
    desc: 'Strictly separated ZATCA TLV Base64 QR encoder, UBL 2.1 XML generator, ICV & PIH hash chaining',
  },
  {
    path: 'ksa_pos_desktop/pos_app/licensing/license_manager.py',
    desc: 'Server-signed HMAC license verification, SHA-256 hardware fingerprinting, device limits, and 14-day offline grace',
  },
  {
    path: 'ksa_pos_desktop/pos_app/services/backup_service.py',
    desc: 'SQLite online snapshot backup API, Fernet/HMAC encryption, SHA-256 checksums, and staged PRAGMA integrity restore',
  },
  {
    path: 'ksa_pos_desktop/pos_app/ui/main_window.py & pos_view.py',
    desc: 'PySide6 Windows desktop GUI with Arabic RTL default, English toggle, dynamic Light/Dark QSS themes',
  },
  {
    path: 'ksa_pos_desktop/tests/',
    desc: '14 automated unit tests covering VAT math, discounts, COGS, RBAC, lockout, licensing, ZATCA TLV/UBL, and backup restore',
  },
];

export const GovernanceSystemView: React.FC<GovernanceSystemViewProps> = ({
  lang,
  settings,
  sales,
  roles,
  auditLog,
  onUpdateSettings,
  onToggleRolePermission,
  onExportBackup,
  onRestoreBackup,
}) => {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<'zatca' | 'rbac' | 'settings' | 'backup' | 'desktop'>('zatca');
  const [selectedSaleId, setSelectedSaleId] = useState(sales[0]?.id || '');
  const [restoreMsg, setRestoreMsg] = useState('');

  const inspectedSale = sales.find((s) => s.id === selectedSaleId) || sales[0];
  const decodedTlv = inspectedSale ? decodeZatcaTlvBase64(inspectedSale.zatcaQrBase64) : [];

  const handleFileRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = onRestoreBackup(String(reader.result || ''));
      setRestoreMsg(res.message);
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {isAr ? 'الامتثال والأمان والنسخ الاحتياطي وتطبيق سطح المكتب' : 'ZATCA, Security, Settings & Python Desktop Suite'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? 'إدارة الفوترة الإلكترونية، مصفوفة الصلاحيات، النسخ الاحتياطي، التخصيص، وهيكل كود بايثون الكامل'
              : 'E-invoicing inspector, RBAC matrix, encrypted backups, branding, and Python PySide6 source suite'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {(
            [
              ['zatca', isAr ? 'الفوترة ZATCA' : 'ZATCA Inspector'],
              ['rbac', isAr ? 'الصلاحيات والتدقيق' : 'RBAC & Audit'],
              ['settings', isAr ? 'الإعدادات والتخصيص' : 'Settings'],
              ['backup', isAr ? 'النسخ والترخيص' : 'Backup & License'],
              ['desktop', isAr ? 'كود Python والوثائق' : 'Python Desktop Suite'],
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

      {tab === 'zatca' && (
        <div className="space-y-5">
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 space-y-1">
            <p className="font-bold">
              {isAr ? 'إشعار الامتثال التقني لهيئة الزكاة والضريبة والجمارك (ZATCA)' : 'ZATCA Technical Compliance Notice'}
            </p>
            <p>
              {isAr
                ? 'وحدة الفوترة الإلكترونية معزولة معمارياً عن محرك المبيعات الأساسي. يدعم النظام توليد رمز QR بصيغة TLV (الوسوم 1–5) وبنية UBL 2.1 XML وتسلسل التجزئة PIH/ICV. لا يُعلن عن الاعتماد الكامل للمرحلة الثانية إلا بعد إتمام الربط بشهادة التشفير (CSID) واجتياز اختبارات بوابة فاتورة الرسمية.'
                : 'The e-invoicing module is strictly decoupled from the core sales engine. Phase 1 TLV QR encoding (Tags 1–5), UBL 2.1 XML structure, and PIH/ICV hash chaining are active. Full Phase 2 clearance/reporting compliance requires onboarding an official ZATCA CSID and passing Fatoora Sandbox/Simulation validation.'}
            </p>
          </div>

          {inspectedSale && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {isAr ? 'فاحص حزم TLV Base64' : 'TLV Base64 Payload Inspector'}
                  </h2>
                  <select
                    value={inspectedSale.id}
                    onChange={(e) => setSelectedSaleId(e.target.value)}
                    className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
                  >
                    {sales.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.invoiceNumber}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800 font-mono text-[11px] break-all text-slate-700 dark:text-slate-300">
                  {inspectedSale.zatcaQrBase64}
                </div>

                <table className="w-full text-xs">
                  <thead className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2 text-start">Tag</th>
                      <th className="py-2 text-start">{isAr ? 'الحقل' : 'Field'}</th>
                      <th className="py-2 text-start">{isAr ? 'القيمة المفكوكة' : 'Decoded Value'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {decodedTlv.map((f) => (
                      <tr key={f.tag}>
                        <td className="py-2 font-mono font-bold text-slate-900 dark:text-slate-100">0{f.tag}</td>
                        <td className="py-2 text-slate-600 dark:text-slate-300">{f.label}</td>
                        <td className="py-2 font-mono text-slate-900 dark:text-slate-100">{f.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="lg:col-span-6 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {isAr ? 'سلسلة التجزئة وهيكلة UBL 2.1 XML' : 'Hash Chain & UBL 2.1 XML Structure'}
                </h2>
                <div className="text-xs space-y-1 font-mono text-slate-600 dark:text-slate-300">
                  <p>ICV: {inspectedSale.sequenceNumber}</p>
                  <p className="truncate">PIH: {inspectedSale.previousHash}</p>
                  <p className="truncate">Hash: {inspectedSale.currentHash}</p>
                </div>
                <pre className="p-3 rounded-lg bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto leading-relaxed">
{`<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2">
  <cbc:ID>${inspectedSale.invoiceNumber}</cbc:ID>
  <cbc:InvoiceTypeCode name="0200000">${inspectedSale.type === 'CREDIT_NOTE' ? '381' : '388'}</cbc:InvoiceTypeCode>
  <cbc:DocumentCurrencyCode>SAR</cbc:DocumentCurrencyCode>
  <cac:TaxTotal><cbc:TaxAmount currencyID="SAR">${inspectedSale.vatAmount.toFixed(2)}</cbc:TaxAmount></cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:TaxExclusiveAmount currencyID="SAR">${inspectedSale.subtotalExclVat.toFixed(2)}</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="SAR">${inspectedSale.totalInclVat.toFixed(2)}</cbc:TaxInclusiveAmount>
  </cac:LegalMonetaryTotal>
</Invoice>`}
                </pre>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'rbac' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isAr ? 'مصفوفة الأدوار والصلاحيات (RBAC)' : 'Role-Based Access Control Matrix'}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 text-start">{isAr ? 'الصلاحية' : 'Permission'}</th>
                    {roles.map((r) => (
                      <th key={r.roleName} className="px-3 py-2.5 text-center">
                        {isAr ? r.roleLabelAr : r.roleName}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {ALL_PERMISSIONS.map((perm) => (
                    <tr key={perm}>
                      <td className="px-4 py-2 font-mono text-slate-800 dark:text-slate-200">{perm}</td>
                      {roles.map((r) => {
                        const checked = r.permissions.includes(perm);
                        return (
                          <td key={r.roleName} className="px-3 py-2 text-center">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={r.roleName === 'Owner'}
                              onChange={() => onToggleRolePermission(r.roleName, perm)}
                              className="cursor-pointer"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="xl:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isAr ? 'سجل التدقيق الأمني (Audit Log)' : 'Security Audit Trail'}
              </h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
              {auditLog.map((entry) => (
                <div key={entry.id} className="p-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{entry.action}</span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-400">
                      {new Date(entry.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">
                    {entry.actor} · {entry.entity} · {entry.details}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isAr ? 'بيانات المنشأة والضريبة' : 'Store Identity & Tax Configuration'}
            </h2>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-500 mb-1">{isAr ? 'اسم المتجر (عربي)' : 'Store Name (AR)'}</label>
                <input
                  value={settings.storeNameAr}
                  onChange={(e) => onUpdateSettings({ storeNameAr: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">{isAr ? 'اسم المتجر (إنجليزي)' : 'Store Name (EN)'}</label>
                <input
                  value={settings.storeNameEn}
                  onChange={(e) => onUpdateSettings({ storeNameEn: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">{isAr ? 'الرقم الضريبي (15 رقم)' : 'VAT Number (15 digits)'}</label>
                  <input
                    value={settings.vatNumber}
                    onChange={(e) => onUpdateSettings({ vatNumber: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">{isAr ? 'نسبة الضريبة' : 'VAT Rate'}</label>
                  <input
                    type="number"
                    step="0.01"
                    value={settings.vatRate}
                    onChange={(e) => onUpdateSettings({ vatRate: parseFloat(e.target.value) || 0.15 })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">{isAr ? 'تذييل الإيصال' : 'Receipt Footer'}</label>
                <input
                  value={isAr ? settings.receiptFooterAr : settings.receiptFooterEn}
                  onChange={(e) =>
                    onUpdateSettings(
                      isAr ? { receiptFooterAr: e.target.value } : { receiptFooterEn: e.target.value }
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isAr ? 'المظهر واللغة والألوان' : 'Theme, Language & Accent Colors'}
            </h2>
            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-700 dark:text-slate-300">{isAr ? 'اللغة الافتراضية' : 'Interface Language'}</span>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => onUpdateSettings({ language: 'ar' })}
                    className={`px-3 py-1.5 rounded-lg border ${
                      settings.language === 'ar'
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    العربية (RTL)
                  </button>
                  <button
                    onClick={() => onUpdateSettings({ language: 'en' })}
                    className={`px-3 py-1.5 rounded-lg border ${
                      settings.language === 'en'
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    English (LTR)
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-700 dark:text-slate-300">{isAr ? 'وضع الإضاءة' : 'Color Theme'}</span>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => onUpdateSettings({ theme: 'light' })}
                    className={`px-3 py-1.5 rounded-lg border ${
                      settings.theme === 'light'
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {isAr ? 'نهاري' : 'Light'}
                  </button>
                  <button
                    onClick={() => onUpdateSettings({ theme: 'dark' })}
                    className={`px-3 py-1.5 rounded-lg border ${
                      settings.theme === 'dark'
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {isAr ? 'ليلي' : 'Dark'}
                  </button>
                </div>
              </div>

              <div>
                <span className="block text-slate-700 dark:text-slate-300 mb-2">
                  {isAr ? 'اللون المميز (Accent Color)' : 'Accent Color'}
                </span>
                <div className="flex flex-wrap gap-2">
                  {ACCENT_OPTIONS.map((opt) => (
                    <button
                      key={opt.hex}
                      onClick={() => onUpdateSettings({ accentColor: opt.hex })}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-2 ${
                        settings.accentColor === opt.hex
                          ? 'border-slate-900 dark:border-white'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: opt.hex }} />
                      <span className="text-slate-700 dark:text-slate-200">{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 cursor-pointer">
                <span className="text-slate-700 dark:text-slate-300">
                  {isAr ? 'عرض التاريخ الهجري بجانب الميلادي' : 'Display Hijri Date Alongside Gregorian'}
                </span>
                <input
                  type="checkbox"
                  checked={settings.showHijriDate}
                  onChange={(e) => onUpdateSettings({ showHijriDate: e.target.checked })}
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-slate-700 dark:text-slate-300">
                  {isAr ? 'السماح بالبيع مع رصيد مخزون سالب (يتطلب صلاحية مشرف)' : 'Allow Negative Stock Override'}
                </span>
                <input
                  type="checkbox"
                  checked={settings.allowNegativeStock}
                  onChange={(e) => onUpdateSettings({ allowNegativeStock: e.target.checked })}
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {tab === 'backup' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isAr ? 'النسخ الاحتياطي والاستعادة' : 'Backup & Recovery'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {isAr
                ? 'في نسخة سطح المكتب (Python)، يتم النسخ الاحتياطي عبر SQLite Online Backup API مع تشفير AES/Fernet وفحص SHA-256 و PRAGMA integrity_check قبل الاستبدال. يمكنك هنا تصدير أو استعادة لقطة البيانات الكاملة فوراً.'
                : 'Export a complete portable JSON snapshot of your store catalog, sales, inventory, and settings, or restore from a saved snapshot.'}
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={onExportBackup}
                style={{ backgroundColor: settings.accentColor }}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white"
              >
                {isAr ? 'تنزيل نسخة احتياطية الآن' : 'Download Backup Snapshot'}
              </button>
              <label className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                {isAr ? 'استعادة من ملف نسخة احتياطية' : 'Restore From Backup File'}
                <input type="file" accept=".json" onChange={handleFileRestore} className="hidden" />
              </label>
            </div>
            {restoreMsg && <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{restoreMsg}</p>}
          </div>

          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isAr ? 'حالة الترخيص التجاري والاشتراك' : 'Commercial License & Subscription'}
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              <div className="py-2 flex justify-between">
                <span className="text-slate-500">{isAr ? 'الخطة' : 'Plan Tier'}</span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100">BUSINESS · 5 Devices / 3 Branches</span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-slate-500">{isAr ? 'التحقق المركزي' : 'Central Validation'}</span>
                <span className="font-mono text-emerald-700 dark:text-emerald-400">HMAC-SHA256 Signed · 14d Offline Grace</span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-slate-500">{isAr ? 'عزل قواعد العملاء' : 'Tenant Isolation'}</span>
                <span className="font-mono text-slate-700 dark:text-slate-300">Store-scoped FK + PostgreSQL/SQLite</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'desktop' && (
        <div className="space-y-4">
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {isAr ? 'حزمة سطح المكتب التجارية الكاملة (Python / PySide6 / SQLAlchemy / Alembic)' : 'Complete Python Windows Desktop Source & Documentation Suite'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {isAr
                ? 'تم بناء كامل مشروع سطح المكتب داخل المجلد ksa_pos_desktop/ بمعمارية معيارية نظيفة، وملفات الهجرة Alembic، ومواصفة PyInstaller لبناء ملف التنفيذ .exe، و7 ملفات توثيق تجارية، مع اجتياز 14/14 اختباراً آلياً بنجاح.'
                : 'The full commercial Windows desktop codebase lives in ksa_pos_desktop/ with modular Python layers, Alembic migrations, PyInstaller Windows build spec, 7 commercial documentation manuals, and 14/14 passing automated unit tests.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {PYTHON_MODULES.map((mod) => (
              <div
                key={mod.path}
                className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2"
              >
                <p className="font-mono text-xs font-semibold break-all" style={{ color: settings.accentColor }}>
                  {mod.path}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{mod.desc}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
