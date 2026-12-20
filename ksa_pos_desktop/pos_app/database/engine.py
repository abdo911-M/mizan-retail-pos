"""Database engine, session factory, and safe transaction helpers.

Supports:
- Single-computer SQLite with WAL mode & foreign key enforcement (never shared over SMB).
- Multi-branch PostgreSQL with connection pooling and tenant isolation.
"""
from __future__ import annotations

from contextlib import contextmanager
from typing import Iterator

from sqlalchemy import create_engine, event, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from pos_app.config.settings import DatabaseConfig


class Base(DeclarativeBase):
    pass


def build_engine(config: DatabaseConfig) -> Engine:
    if config.mode == "postgresql":
        return create_engine(
            config.url,
            echo=config.echo_sql,
            pool_size=10,
            max_overflow=20,
            pool_pre_ping=True,
        )

    engine = create_engine(
        config.url,
        echo=config.echo_sql,
        connect_args={"check_same_thread": False, "timeout": 30},
    )

    @event.listens_for(engine, "connect")
    def _set_sqlite_pragmas(dbapi_connection, _connection_record) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON;")
        cursor.execute("PRAGMA journal_mode=WAL;")
        cursor.execute("PRAGMA synchronous=NORMAL;")
        cursor.close()

    return engine


class DatabaseManager:
    def __init__(self, config: DatabaseConfig) -> None:
        self.config = config
        self.engine = build_engine(config)
        self.SessionFactory = sessionmaker(
            bind=self.engine,
            autoflush=False,
            expire_on_commit=False,
        )

    def create_all(self) -> None:
        from pos_app.database import models  # noqa: F401
        Base.metadata.create_all(self.engine)

    @contextmanager
    def session_scope(self) -> Iterator[Session]:
        session = self.SessionFactory()
        try:
            yield session
            session.commit()
        except Exception:
            session.rollback()
            raise
        finally:
            session.close()

    def integrity_check(self) -> tuple[bool, str]:
        with self.engine.connect() as conn:
            if self.config.mode == "sqlite":
                result = conn.execute(text("PRAGMA integrity_check;")).scalar()
                return (result == "ok", str(result))
            conn.execute(text("SELECT 1;"))
            return (True, "postgresql_ok")
