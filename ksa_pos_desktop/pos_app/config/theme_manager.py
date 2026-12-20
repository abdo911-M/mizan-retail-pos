"""Dynamic PySide6 QSS theme generator supporting Light/Dark modes and custom accents."""
from __future__ import annotations


def build_stylesheet(theme: str = "light", accent: str = "#0F766E") -> str:
    is_dark = theme == "dark"
    bg = "#0B1120" if is_dark else "#F8FAFC"
    surface = "#111827" if is_dark else "#FFFFFF"
    surface_alt = "#1E293B" if is_dark else "#F1F5F9"
    border = "#1F2937" if is_dark else "#E2E8F0"
    text_primary = "#F8FAFC" if is_dark else "#0F172A"
    text_muted = "#94A3B8" if is_dark else "#475569"

    return f"""
    QMainWindow, QDialog, QWidget {{
        background-color: {bg};
        color: {text_primary};
        font-family: "IBM Plex Sans Arabic", "Segoe UI", Tahoma, sans-serif;
        font-size: 13px;
    }}
    QFrame#Sidebar {{
        background-color: {surface};
        border-left: 1px solid {border};
        border-right: 1px solid {border};
    }}
    QFrame#Card {{
        background-color: {surface};
        border: 1px solid {border};
        border-radius: 10px;
    }}
    QPushButton {{
        background-color: {surface_alt};
        color: {text_primary};
        border: 1px solid {border};
        border-radius: 6px;
        padding: 8px 14px;
        font-weight: 600;
    }}
    QPushButton:hover {{
        border-color: {accent};
    }}
    QPushButton#PrimaryButton {{
        background-color: {accent};
        color: #FFFFFF;
        border: none;
    }}
    QPushButton#DangerButton {{
        background-color: #DC2626;
        color: #FFFFFF;
        border: none;
    }}
    QLineEdit, QComboBox, QSpinBox, QDoubleSpinBox, QDateEdit, QTextEdit {{
        background-color: {surface};
        color: {text_primary};
        border: 1px solid {border};
        border-radius: 6px;
        padding: 7px 10px;
    }}
    QLineEdit:focus, QComboBox:focus {{
        border-color: {accent};
    }}
    QTableWidget {{
        background-color: {surface};
        alternate-background-color: {surface_alt};
        gridline-color: {border};
        border: 1px solid {border};
        border-radius: 8px;
    }}
    QHeaderView::section {{
        background-color: {surface_alt};
        color: {text_muted};
        padding: 8px;
        border: none;
        border-bottom: 1px solid {border};
        font-weight: 600;
    }}
    """
