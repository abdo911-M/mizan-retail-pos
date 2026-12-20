<div dir="rtl">

# نظام ميزان لإدارة المبيعات ونقاط البيع — Mizan Retail POS

**المعاينة المباشرة لواجهة الويب:** https://abdo911-m.github.io/mizan-retail-pos/

</div>

## نبذة عن المشروع

نظام لإدارة المبيعات ونقاط البيع (POS) موجّه للمتاجر في السعودية. المستودع يحتوي على جزأين:

1. **واجهة ويب** مبنية بـ React وTypeScript (في جذر المستودع)، وهي المنشورة على الرابط أعلاه. تحفظ البيانات في المتصفح (localStorage).
2. **برنامج سطح مكتب** لويندوز مكتوب بلغة Python باستخدام PySide6 (في مجلد `ksa_pos_desktop`).

## المميزات الرئيسية لواجهة الويب

- **لوحة التحكم:** ملخص المبيعات والمخزون.
- **نقطة البيع (POS):** إتمام عمليات البيع وإصدار الإيصالات مع رمز QR.
- **المنتجات والمخزون:** إدارة الأصناف والكميات وحركة المخزون.
- **المالية والتقارير:** المبيعات والمشتريات والمصروفات والتقارير المالية.
- **ZATCA والأمان والنظام:** الفوترة الإلكترونية (رمز QR بصيغة TLV)، والصلاحيات والأدوار، وسجل العمليات.
- واجهة عربية/إنجليزية باتجاه RTL.

## التقنيات المستخدمة

- **واجهة الويب:** React 19، TypeScript، Vite، Tailwind CSS 4، Motion، Lucide React، qrcode
- **برنامج سطح المكتب:** Python 3.11–3.13، PySide6، SQLAlchemy، Alembic، SQLite أو PostgreSQL، ReportLab، openpyxl، PyInstaller

## تشغيل واجهة الويب محلياً

المتطلبات: Node.js (إصدار حديث يدعم Vite 8).

```bash
git clone https://github.com/abdo911-M/mizan-retail-pos.git
cd mizan-retail-pos
npm install --legacy-peer-deps
npm run dev
```

ثم افتح: http://localhost:3000/mizan-retail-pos/

ملاحظة: `npm install` يحتاج الخيار `--legacy-peer-deps` بسبب تعارض في إصدارات الحزم بين `vite` و`esbuild`.

لبناء نسخة الإنتاج: `npm run build`

## تشغيل برنامج سطح المكتب

راجع دليل التثبيت: [ksa_pos_desktop/docs/INSTALLATION.md](ksa_pos_desktop/docs/INSTALLATION.md)

```bash
cd ksa_pos_desktop
python -m venv .venv
pip install -r requirements.txt
alembic upgrade head
python -m pos_app.main
```

## النشر

واجهة الويب منشورة مجاناً على GitHub Pages من فرع `gh-pages` الذي يحتوي على ملفات البناء الجاهزة.

المسار الأساسي في `vite.config.ts` مضبوط على `/mizan-retail-pos/` حتى تعمل الملفات على GitHub Pages.

---

## English summary

Mizan Retail POS is a sales and point-of-sale management system for Saudi retail stores. The repository contains a React + TypeScript web interface (repository root, deployed at the link below; data is stored in the browser's localStorage) and a Python/PySide6 Windows desktop application (`ksa_pos_desktop`).

Web interface sections: Dashboard, Point of Sale, Products & Inventory, Finance & Reports, and ZATCA e-invoicing, roles/permissions and system settings.

- **Live demo (web interface):** https://abdo911-m.github.io/mizan-retail-pos/
- **Run the web interface locally:** `npm install --legacy-peer-deps` then `npm run dev`, and open http://localhost:3000/mizan-retail-pos/
- **Desktop app setup:** see [ksa_pos_desktop/docs/INSTALLATION.md](ksa_pos_desktop/docs/INSTALLATION.md)
