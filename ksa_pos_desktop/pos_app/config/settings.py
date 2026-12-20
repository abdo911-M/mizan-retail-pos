"""Application configuration and environment management."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path


@dataclass
class DatabaseConfig:
    mode: str = "sqlite"  # "sqlite" (single PC) or "postgresql" (multi-branch API/DB)
    sqlite_path: Path = field(default_factory=lambda: Path.home() / ".mizan_pos" / "mizan_pos.db")
    postgres_dsn: str = ""
    echo_sql: bool = False

    @property
    def url(self) -> str:
        if self.mode == "postgresql" and self.postgres_dsn:
            return self.postgres_dsn
        self.sqlite_path.parent.mkdir(parents=True, exist_ok=True)
        return f"sqlite:///{self.sqlite_path}"


@dataclass
class AppConfig:
    app_name_ar: str = "نظام ميزان لإدارة المبيعات ونقاط البيع"
    app_name_en: str = "Mizan Retail POS"
    default_language: str = "ar"
    default_theme: str = "light"
    accent_color: str = "#0F766E"  # Deep Saudi Teal
    currency_code: str = "SAR"
    currency_symbol_ar: str = "ر.س"
    default_vat_rate: str = "0.15"
    backup_dir: Path = field(default_factory=lambda: Path.home() / ".mizan_pos" / "backups")
    log_dir: Path = field(default_factory=lambda: Path.home() / ".mizan_pos" / "logs")
    license_server_url: str = os.getenv("MIZAN_LICENSE_URL", "https://licensing.mizan-pos.example/api/v1")
    sync_server_url: str = os.getenv("MIZAN_SYNC_URL", "")
    offline_grace_days: int = 14
    db: DatabaseConfig = field(default_factory=DatabaseConfig)

    def ensure_directories(self) -> None:
        self.backup_dir.mkdir(parents=True, exist_ok=True)
        self.log_dir.mkdir(parents=True, exist_ok=True)
        self.db.sqlite_path.parent.mkdir(parents=True, exist_ok=True)
