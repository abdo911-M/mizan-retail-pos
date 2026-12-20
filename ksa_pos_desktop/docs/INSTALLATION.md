# Mizan Retail POS — Installation Guide (Windows 10 / 11 & Developer Setup)

## 1. System Requirements
- **Operating System**: Windows 10 / Windows 11 (64-bit)
- **Python (Source Installation)**: Python 3.11 – 3.13
- **Database**:
  - *Single-Computer Mode*: Built-in SQLite (WAL mode, local disk only — never place SQLite on a shared network drive).
  - *Multi-Branch / Multi-Cashier Mode*: PostgreSQL 15+ hosted centrally + TLS API synchronization.

## 2. Installing from Source
```powershell
cd ksa_pos_desktop
python -m venv .venv
.venv\Scripts\activate
pip install --upgrade pip
pip install -r requirements.txt
```

## 3. Running Database Migrations
```powershell
alembic upgrade head
```

## 4. Launching the Desktop Application
```powershell
python -m pos_app.main
```
Default bootstrap credentials (change immediately after first login):
- **Username**: `admin`
- **Password**: `Mizan@2026!`

## 5. Running Automated Tests
```powershell
python -m unittest discover -s tests -v
# or with pytest:
pytest -v
```
