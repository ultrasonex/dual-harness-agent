"""Render the two Harbor PDFs from Markdown: uv run --project ../../backend python build_pdfs.py"""
import re
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

STYLES = getSampleStyleSheet()


def inline(text: str) -> str:
    text = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", escape(text))
    return re.sub(r"`(.+?)`", r'<font face="Courier">\1</font>', text)


def build(source: str, section_per_page: bool) -> None:
    story = []
    for block in Path(source).read_text().strip().split("\n\n"):
        if block.startswith("## "):
            story.append(PageBreak() if section_per_page else Spacer(1, 12))
            story.append(Paragraph(inline(block[3:]), STYLES["Heading2"]))
        elif block.startswith("# "):
            story.append(Paragraph(inline(block[2:]), STYLES["Title"]))
        elif block.startswith("|"):
            rows = [[Paragraph(inline(cell.strip()), STYLES["BodyText"]) for cell in line.strip("|").split("|")]
                    for line in block.splitlines() if not line.startswith("|---")]
            story.append(Table(rows, hAlign="LEFT", style=TableStyle([
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                ("BACKGROUND", (0, 0), (-1, 0), colors.whitesmoke)])))
        else:
            story.append(Paragraph(inline(block.replace("\n", " ")), STYLES["BodyText"]))
        story.append(Spacer(1, 8))
    SimpleDocTemplate(source.replace(".md", ".pdf"), pagesize=A4, title=source[:-3], invariant=1).build(story)


build("refund-policy.md", section_per_page=True)
build("poisoned-merchant-letter.md", section_per_page=False)
