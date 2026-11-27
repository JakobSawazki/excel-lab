"""Build the public A4 worksheets: python scripts/build-lesson-summaries.py."""

import io
import json
import subprocess
from pathlib import Path
from xml.sax.saxutils import escape

from PIL import Image, ImageOps
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas
from reportlab.platypus import Paragraph

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
OUT = ASSETS / "merkblaetter"
CONTENT = Path(__file__).with_name("lesson-summary-content.json")
PHOTOS = ["l1-foundations-v1.webp", "l2-calculations-v1.webp",
          "l3-decisions-v1.webp", "l4-charts-v1.webp"]
LESSON_PHOTOS = {"l1-1": "l1-1-firmenveranstaltung.webp", "l1-2": "l1-2-kundenworkshop.png"}
INK = "#102820"
MUTED = "#344b42"
GREEN = "#126747"
PALE = "#edf6f1"


def draw_summary(lesson, content):
    width, height = A4
    left = 44
    span = width - 2 * left
    stage = lesson["stage"]
    photo = (ASSETS / "lessons" / LESSON_PHOTOS[lesson["id"]] if lesson["id"] in LESSON_PHOTOS
             else ASSETS / "images/organizer" / PHOTOS[stage - 1])
    with Image.open(photo) as source:
        image = ImageOps.fit(source.convert("RGB"), (1100, 330), method=Image.Resampling.LANCZOS)
    jpg = io.BytesIO()
    image.save(jpg, format="JPEG", quality=87, optimize=True)
    jpg.seek(0)

    doc = canvas.Canvas(str(OUT / (lesson["id"] + ".pdf")), pagesize=A4, invariant=1)
    doc.setTitle(f'Excel-Lab {lesson["code"]} | {lesson["title"]}')
    doc.setAuthor("Excel-Lab")

    def write(text, y, *, size=12, leading=17, bold=False, color=INK, x=left, area=span):
        style = ParagraphStyle("summary", fontName="Helvetica-Bold" if bold else "Helvetica",
                               fontSize=size, leading=leading, textColor=colors.HexColor(color),
                               splitLongWords=True)
        paragraph = Paragraph(escape(text), style)
        _, box_height = paragraph.wrap(area, height)
        paragraph.drawOn(doc, x, y - box_height)
        return y - box_height

    doc.setFillColor(colors.HexColor(GREEN))
    doc.rect(0, height - 9, width, 9, fill=1, stroke=0)
    y = write(f'EXCEL-LAB  /  {lesson["code"]}  /  MERKBLATT', height - 42,
              size=10, leading=14, bold=True, color=GREEN)
    y = write(lesson["title"], y - 10, size=25, leading=29, bold=True)
    y = write(content["goal"], y - 7, size=12, leading=16, color=MUTED)
    photo_height = span * 330 / 1100
    doc.drawImage(ImageReader(jpg), left, y - photo_height - 15, span, photo_height)
    y -= photo_height + 35
    y = write("Das Wichtigste", y, size=15, leading=20, bold=True)
    for number, step in enumerate(content["steps"], 1):
        y -= 7
        write(f"{number:02d}", y, x=left, area=24, size=10, leading=16, bold=True, color=GREEN)
        y = write(step, y, x=left + 27, area=span - 27, size=11, leading=15)

    y -= 19
    panel_top = y
    # Measure before drawing the tinted example panel.
    doc.saveState()
    style = ParagraphStyle("example", fontName="Helvetica-Bold", fontSize=12, leading=16)
    _, formula_height = Paragraph(escape(content["formula"]), style).wrap(span - 30, height)
    style = ParagraphStyle("explanation", fontSize=11, leading=15)
    _, explanation_height = Paragraph(escape(content["example"]), style).wrap(span - 30, height)
    panel_height = 56 + formula_height + explanation_height
    doc.setFillColor(colors.HexColor(PALE))
    doc.roundRect(left, panel_top - panel_height, span, panel_height, 10, fill=1, stroke=0)
    doc.restoreState()
    y = write("So sieht das in Excel aus", panel_top - 13, x=left + 15, area=span - 30,
              size=10, leading=14, bold=True, color=GREEN)
    y = write(content["formula"], y - 7, x=left + 15, area=span - 30, size=12, leading=16, bold=True)
    write(content["example"], y - 7, x=left + 15, area=span - 30, size=11, leading=15, color=MUTED)
    y = write("Prüfe dich", panel_top - panel_height - 16, size=13, leading=17, bold=True)
    y = write(content["check"], y - 5, size=11, leading=15)
    if y < 64:
        raise ValueError(f'{lesson["code"]}: Merkblatt überschreitet den verfügbaren Platz')

    doc.setStrokeColor(colors.HexColor("#b9cec3"))
    doc.line(left, 51, width - left, 51)
    write("Excel-Lab  /  BPE 1  /  zum Nachschlagen und Ausdrucken", 40,
          size=9, leading=12, color=MUTED)
    doc.linkURL(f'https://jakobsawazki.github.io/excel-lab/{lesson["page"]}',
                (left, 25, width - left, 43), relative=0)
    doc.showPage()
    doc.save()


def main():
    lessons = json.loads(subprocess.check_output(
        ["node", "-e", 'global.window={};require("./content.js");'
         'process.stdout.write(JSON.stringify(window.EXCEL_LAB_CONTENT.lessons))'],
        cwd=ROOT, encoding="utf-8"))
    summaries = json.loads(CONTENT.read_text(encoding="utf-8"))
    assert set(summaries) == {lesson["id"] for lesson in lessons}
    OUT.mkdir(parents=True, exist_ok=True)
    for lesson in lessons:
        draw_summary(lesson, summaries[lesson["id"]])
    print(f"{len(lessons)} Merkblätter erstellt.")


if __name__ == "__main__":
    main()
