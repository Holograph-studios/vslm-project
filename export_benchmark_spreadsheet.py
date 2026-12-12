"""
Export Mog1 Ollama Benchmark Results to a formatted Excel (.xlsx) and CSV spreadsheet.
"""

import json
import csv
import os
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

from ollama_manager import OLLAMA_MODELS


def build_spreadsheet(
    json_path: str = "ollama_benchmark_results.json",
    xlsx_path: str = "mog1_ollama_benchmark_results.xlsx",
    csv_path: str = "mog1_ollama_benchmark_results.csv",
    ollama_user: str = "kavsmanutv",
):
    with open(json_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    # Sort models by overall accuracy descending, then elapsed time ascending
    ranked = sorted(
        data.items(),
        key=lambda kv: (
            -kv[1].get("overall_accuracy_pct", -1),
            kv[1].get("elapsed_secs", 999999),
        ),
    )

    wb = openpyxl.Workbook()

    # Styles
    header_fill = PatternFill("solid", fgColor="312E81")  # Indigo 900
    header_font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
    title_font = Font(name="Calibri", size=14, bold=True, color="1E1B4B")
    sub_font = Font(name="Calibri", size=10, italic=True, color="4B5563")
    bold_font = Font(name="Calibri", size=11, bold=True)
    reg_font = Font(name="Calibri", size=11)

    gold_fill = PatternFill("solid", fgColor="FEF3C7")
    pass_fill = PatternFill("solid", fgColor="D1FAE5")
    fail_fill = PatternFill("solid", fgColor="FEE2E2")
    zebra_fill = PatternFill("solid", fgColor="F9FAFB")

    thin_side = Side(style="thin", color="D1D5DB")
    border = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)

    # --- Sheet 1: Leaderboard ---
    ws1 = wb.active
    ws1.title = "Leaderboard"

    ws1["A1"] = "Mog1 AI — Ollama Benchmark Leaderboard"
    ws1["A1"].font = title_font
    ws1["A2"] = f"Published at https://ollama.com/{ollama_user} | 14-Prompt Golden Evaluation Suite (Math & Logic, Coding & CS, Persona & Safety)"
    ws1["A2"].font = sub_font

    headers = [
        "Rank",
        "Model",
        "Category",
        "Base Weights",
        "Overall Accuracy (%)",
        "Passed / Total",
        "Math & Logic (%)",
        "Coding & CS (%)",
        "Persona & Safety (%)",
        "Elapsed (s)",
        "Avg s / Prompt",
        "Ollama URL",
    ]

    header_row = 4
    for col_idx, h in enumerate(headers, start=1):
        cell = ws1.cell(row=header_row, column=col_idx, value=h)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = border
    ws1.row_dimensions[header_row].height = 28

    csv_rows = [headers]

    for idx, (model_name, report) in enumerate(ranked, start=1):
        r = header_row + idx
        meta = OLLAMA_MODELS.get(model_name, {})
        cats = report.get("categories", {})
        total_cases = report.get("total_cases", 14)
        elapsed = report.get("elapsed_secs", 0.0)
        avg_s = round(elapsed / total_cases, 2) if total_cases else 0.0

        row_vals = [
            idx,
            model_name,
            meta.get("category", "custom"),
            meta.get("from", ""),
            report.get("overall_accuracy_pct", 0.0),
            f"{report.get('total_passed', 0)}/{total_cases}",
            cats.get("Math & Logic", {}).get("accuracy", 0.0),
            cats.get("Coding & CS", {}).get("accuracy", 0.0),
            cats.get("Persona & Safety", {}).get("accuracy", 0.0),
            round(elapsed, 2),
            avg_s,
            f"https://ollama.com/{ollama_user}/{model_name}",
        ]
        csv_rows.append(row_vals)

        for col_idx, val in enumerate(row_vals, start=1):
            cell = ws1.cell(row=r, column=col_idx, value=val)
            cell.border = border
            cell.font = bold_font if idx == 1 or col_idx in (1, 2, 5) else reg_font
            cell.alignment = Alignment(
                horizontal="left" if col_idx in (2, 3, 4, 12) else "center",
                vertical="center",
            )
            if idx == 1:
                cell.fill = gold_fill
            elif idx % 2 == 0:
                cell.fill = zebra_fill

        ws1.row_dimensions[r].height = 22

    ws1.freeze_panes = "A5"

    # Auto-fit columns on Sheet 1
    for col_idx in range(1, len(headers) + 1):
        max_len = max(
            len(str(ws1.cell(row=r, column=col_idx).value or ""))
            for r in range(header_row, header_row + len(ranked) + 1)
        )
        ws1.column_dimensions[get_column_letter(col_idx)].width = min(max(max_len + 4, 12), 45)

    # --- Sheet 2: Per-Question Results ---
    ws2 = wb.create_sheet("Per-Question Breakdown")
    ws2["A1"] = "Mog1 AI — Per-Question Breakdown (14 Benchmark Cases)"
    ws2["A1"].font = title_font

    model_names = [m for m, _ in ranked]
    q_headers = ["Case ID", "Category", "Prompt"] + model_names
    q_header_row = 3
    for col_idx, h in enumerate(q_headers, start=1):
        cell = ws2.cell(row=q_header_row, column=col_idx, value=h)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = border
    ws2.row_dimensions[q_header_row].height = 28

    # Extract case list from first model that has results
    sample_results = []
    for _, rep in ranked:
        if "results" in rep:
            sample_results = rep["results"]
            break

    # Lookup map: model -> case_id -> result dict
    lookup = {
        m: {item["id"]: item for item in rep.get("results", [])}
        for m, rep in ranked
    }

    for i, case in enumerate(sample_results):
        r = q_header_row + 1 + i
        cid = case["id"]
        ws2.cell(row=r, column=1, value=cid).border = border
        ws2.cell(row=r, column=2, value=case["category"]).border = border
        p_cell = ws2.cell(row=r, column=3, value=case["prompt"])
        p_cell.border = border
        p_cell.alignment = Alignment(wrap_text=True, vertical="center")

        for m_idx, m in enumerate(model_names, start=4):
            item = lookup.get(m, {}).get(cid)
            if item is None:
                val = "N/A"
                fill = zebra_fill
            elif item["passed"]:
                val = f"PASS ({item['score']}%)"
                fill = pass_fill
            else:
                val = f"FAIL ({item['score']}%)"
                fill = fail_fill
            c = ws2.cell(row=r, column=m_idx, value=val)
            c.fill = fill
            c.border = border
            c.alignment = Alignment(horizontal="center", vertical="center")
        ws2.row_dimensions[r].height = 24

    ws2.freeze_panes = "D4"
    ws2.column_dimensions["A"].width = 12
    ws2.column_dimensions["B"].width = 18
    ws2.column_dimensions["C"].width = 52
    for m_idx in range(4, len(q_headers) + 1):
        ws2.column_dimensions[get_column_letter(m_idx)].width = 18

    wb.save(xlsx_path)

    with open(csv_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerows(csv_rows)

    print(f"Saved Excel workbook: {xlsx_path}")
    print(f"Saved CSV summary:    {csv_path}")


if __name__ == "__main__":
    build_spreadsheet()
