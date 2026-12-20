# Normalized Relational Database Schema

`pos_app/database/models.py` defines 28 relational tables managed by SQLAlchemy 2.0 and Alembic (`alembic/versions/0001_initial_schema.py`):

- **Multi-Tenant & Organization**: `stores`, `branches`, `warehouses`
- **Security & RBAC**: `roles`, `permissions`, `role_permissions`, `users`, `audit_logs`
- **Catalog**: `categories`, `products`, `product_variants`, `barcodes`
- **Inventory**: `inventory` (unique `(warehouse_id, product_id, variant_id)`), `stock_movements`
- **POS & Finance**: `cash_registers`, `cash_movements`, `sales` (unique sequence per store), `sale_items`, `payments`, `expenses`
- **Supply Chain**: `customers`, `suppliers`, `purchases`, `purchase_items`
- **Tax & E-Invoicing**: `invoices` (UUID, ICV, PIH, TLV QR, UBL XML), `tax_records`
- **Platform**: `licenses`, `app_settings`

All financial transactions execute inside atomic `DatabaseManager.session_scope()` blocks, and finalized sales are immutable (reversed only via Credit Notes).
