"""Build a filtered executive brief and data workbook from the same snapshot."""

from io import BytesIO
from xml.sax.saxutils import escape
from itertools import chain
import pandas as pd
from openpyxl import Workbook
from openpyxl.cell import WriteOnlyCell
from openpyxl.styles import Font, PatternFill
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.graphics.shapes import Drawing, Line, String, PolyLine
from .analytics import profile, forecast, anomalies

INK = colors.HexColor("#211d39")
VIOLET = colors.HexColor("#714aca")
MUTED = colors.HexColor("#57536e")


def selection(filters):
    names = {
        "start": "From",
        "end": "Through",
        "metric": "Measure",
        "group": "Group",
        "date": "Date field",
    }
    parts = [
        f"{label} {filters[key]}" for key, label in names.items() if filters.get(key)
    ]
    if filters.get("category") and filters.get("value"):
        parts.append(f"{filters['category']} = {filters['value']}")
    return "  /  ".join(parts) or "All records"


def make_workbook(df, name, filters):
    """Write only the rows currently being exported, even for large workbooks."""
    book = Workbook(write_only=True)

    def sheet(title, rows):
        tab = book.create_sheet(title)
        tab.freeze_panes = "A2"
        for i, row in enumerate(rows):
            cells = []
            for value in row:
                cell = WriteOnlyCell(tab, value=None if pd.isna(value) else value)
                if isinstance(value, str):
                    cell.data_type = "s"
                if not i:
                    cell.font = Font(bold=True, color="FFFFFF")
                    cell.fill = PatternFill("solid", fgColor="443778")
                cells.append(cell)
            tab.append(cells)

    sheet("Data", chain([df.columns], df.itertuples(index=False, name=None)))
    stats = profile(df)
    sheet(
        "Summary",
        [
            ["InsightFlow AI", "Selection"],
            ["Dataset", name],
            ["Filters", selection(filters)],
            ["Records", len(df)],
            ["Missing cells", stats["missing"]],
            ["Duplicate rows", stats["duplicates"]],
            ["Quality (%)", stats["quality"]],
        ],
    )
    sheet(
        "Measures",
        chain(
            [["Column", "Total", "Mean", "Minimum", "Maximum"]],
            (
                [col, s.sum(), s.mean(), s.min(), s.max()]
                for col, s in df.select_dtypes("number").items()
            ),
        ),
    )
    out = BytesIO()
    book.save(out)
    return out.getvalue()


def trend(series):
    drawing = Drawing(460, 108)
    series = series.dropna()
    if len(series) < 2:
        return drawing
    lo, hi = series.min(), series.max()
    points = []
    for i, v in enumerate(series):
        points.extend(
            [
                85 + 360 * i / (len(series) - 1),
                24 + 68 * (v - lo) / max(float(hi - lo), 0.00001),
            ]
        )
    for v, y in [(hi, 92), (lo, 24)]:
        drawing.add(Line(85, y, 445, y, strokeColor=colors.HexColor("#deddec")))
        drawing.add(
            String(
                79, y - 3, f"{v:,.1f}", fontSize=8, textAnchor="end", fillColor=MUTED
            )
        )
    drawing.add(PolyLine(points, strokeColor=VIOLET, strokeWidth=2.2))
    drawing.add(String(85, 6, str(series.index[0]), fontSize=9, fillColor=MUTED))
    drawing.add(
        String(
            445, 6, str(series.index[-1]), fontSize=9, textAnchor="end", fillColor=MUTED
        )
    )
    return drawing


def make_pdf(df, name, filters):
    out = BytesIO()
    doc = SimpleDocTemplate(
        out,
        title="InsightFlow AI | Analysis report",
        leftMargin=53,
        rightMargin=53,
        topMargin=62,
        bottomMargin=60,
    )
    styles = getSampleStyleSheet()
    styles["Title"].alignment = 0
    styles["Title"].textColor = INK
    styles["Heading2"].textColor = VIOLET
    styles["BodyText"].textColor = INK
    styles["BodyText"].leading = 15
    story = []

    def para(text, style="BodyText"):
        story.append(Paragraph(escape(str(text)), styles[style]))

    def banner(canvas, doc):
        canvas.setFillColor(VIOLET)
        canvas.setFont("Helvetica-Bold", 11)
        canvas.drawString(53, doc.pagesize[1] - 38, "InsightFlow AI")
        canvas.setFont("Helvetica", 9)
        canvas.setFillColor(MUTED)
        canvas.drawRightString(
            doc.pagesize[0] - 53, doc.pagesize[1] - 38, "ANALYTICS REPORT"
        )
        canvas.drawString(53, 29, "Generated from the selected data")
        canvas.drawRightString(doc.pagesize[0] - 53, 29, str(doc.page))

    stats = profile(df)
    para(name, "Title")
    para(selection(filters))
    para("Executive summary", "Heading2")
    para(
        f"{len(df):,} records across {len(df.columns)} fields. The quality score is {stats['quality']}%."
    )
    nums = list(df.select_dtypes("number"))
    dates = [c["name"] for c in stats["columns"] if c["kind"] == "date"]
    groups = [
        c["name"]
        for c in stats["columns"]
        if c["kind"] == "text" and 1 < c["unique"] <= 100
    ]
    if nums and len(df):
        metric = (
            filters.get("metric")
            if filters.get("metric") in nums
            else next((n for n in nums if n.lower() == "revenue"), nums[0])
        )
        values = df[metric].dropna()
        if len(values):
            para(
                f"{metric} totals {values.sum():,.2f} across {len(values):,} observed values, averaging {values.mean():,.2f}."
            )
            group = (
                filters.get("group")
                if filters.get("group") in groups
                else next(
                    (c for c in groups if "category" in c.lower()),
                    next(iter(groups), None),
                )
            )
            if group:
                totals = df.groupby(group)[metric].sum().nlargest(3)
                para(
                    f"Leading totals by {group} include "
                    + ", ".join(f"{k} ({v:,.2f})" for k, v in totals.items())
                    + "."
                )
            if dates:
                date = filters.get("date") if filters.get("date") in dates else dates[0]
                monthly = df.groupby(
                    pd.to_datetime(
                        df[date], errors="coerce", format="mixed"
                    ).dt.to_period("M")
                )[metric].sum()
                if len(monthly) > 1:
                    para(f"Monthly {metric} by {date}", "Heading2")
                    story.append(trend(monthly))
                try:
                    result = forecast(df, metric, date, 3)
                    best = next(
                        s for s in result["scores"] if s["model"] == result["best"]
                    )
                    para("Three-month outlook", "Heading2")
                    para(
                        f"{best['model']} achieved a validation MAE of {best['MAE']:,.2f}. Compare the forecast with seasonal activity before using it for planning."
                    )
                    table = Table(
                        [
                            [v["month"] for v in result["predictions"]],
                            [f"{v['value']:,.2f}" for v in result["predictions"]],
                        ],
                        colWidths=[150] * 3,
                        hAlign="LEFT",
                    )
                    table.setStyle(
                        TableStyle(
                            [
                                ("BACKGROUND", (0, 0), (-1, 0), INK),
                                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                                (
                                    "BACKGROUND",
                                    (0, 1),
                                    (-1, 1),
                                    colors.HexColor("#f2effc"),
                                ),
                                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
                            ]
                        )
                    )
                    story.extend([Spacer(1, 9), table])
                except ValueError as exc:
                    para(str(exc))
            if len(values) >= 8:
                flags = anomalies(df, metric, "IQR")
                para("Anomaly review", "Heading2")
                para(
                    f"{flags['count']:,} records were flagged for review. {flags['reason']}"
                )
                if flags["rows"]:
                    para(
                        "Largest flagged deviations include these values — "
                        + ", ".join(str(r[metric]) for r in flags["rows"][:3])
                        + "."
                    )
    para("Data quality", "Heading2")
    para(
        f"{stats['missing']:,} missing cells and {stats['duplicates']:,} duplicate rows. Review duplicate identifiers and confirm missing entries before drawing conclusions."
        if stats["missing"] or stats["duplicates"]
        else "All cells are populated and every row is unique."
    )
    doc.build(story, onFirstPage=banner, onLaterPages=banner)
    return out.getvalue()
