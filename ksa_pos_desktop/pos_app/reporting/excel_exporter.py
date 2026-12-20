"""Excel exporter using Pandas and OpenPyXL."""
from __future__ import annotations

from pathlib import Path
import pandas as pd


def export_records_to_excel(output_path: Path, sheet_name: str, rows: list[dict]) -> Path:
    df = pd.DataFrame(rows)
    with pd.ExcelWriter(output_path, engine="openpyxl") as writer:
        df.to_excel(writer, sheet_name=sheet_name[:31], index=False)
    return output_path
