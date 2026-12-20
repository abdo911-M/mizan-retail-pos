# Configuration Guide

## 1. Environment & Database Modes
`pos_app/config/settings.py` controls runtime storage and environment endpoints:
- `DatabaseConfig.mode`: `"sqlite"` (single-PC local store) or `"postgresql"` (multi-device/multi-branch).
- `DatabaseConfig.postgres_dsn`: e.g. `postgresql+psycopg://mizan_user:SECRET@db-host:5432/mizan_pos`.
- `AppConfig.default_language`: `"ar"` (RTL default) or `"en"` (LTR).
- `AppConfig.default_theme`: `"light"` or `"dark"`.
- `AppConfig.accent_color`: Hex accent string (default `#0F766E`).

## 2. Saudi Arabia Tax & Store Settings
Configured inside `stores` and `app_settings` (protected by `settings.manage` permission):
- **Currency**: `SAR` (`ر.س`)
- **VAT Rate**: `0.15` (15% standard Saudi VAT)
- **Pricing Mode**: Tax-Inclusive (`is_tax_inclusive = True`) or Tax-Exclusive (`False`)
- **VAT Registration Number**: 15-digit ZATCA TIN (`3xxxxxxxxxxxxx3`)
- **Calendar**: Gregorian timestamps with optional Hijri display (`hijri-converter`)
- **Thermal Printer**: 80mm ESC/POS or ReportLab thermal PDF profile (`80mm x 200mm`)
