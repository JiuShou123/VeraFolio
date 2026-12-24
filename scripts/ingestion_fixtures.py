"""Generate synthetic lessons shared by the LocalVault and KnowledgeVault tests."""

import json
import sys
from pathlib import Path
from zipfile import ZipFile

import pymupdf
from docx import Document
from openpyxl import Workbook
from pptx import Presentation
from pptx.util import Inches


def generate(folder: Path):
    folder.mkdir(parents=True, exist_ok=True)
    diagram = folder / "tides.png"
    first, second = "Diagram of tides", "Moon and ocean"
    with pymupdf.open() as pdf:
        page = pdf.new_page(width=128, height=80)
        page.draw_circle((64, 40), 25, fill=(0, 0.5, 0.8))
        page.draw_oval((10, 10, 118, 70))
        page.get_pixmap().save(str(diagram))
    with pymupdf.open() as pdf:
        page = pdf.new_page()
        page.insert_text((40, 50), first)
        page.insert_image((40, 60, 168, 140), filename=str(diagram))
        pdf.new_page().insert_text((40, 50), second)
        pdf.save(folder / "lesson.pdf")
    with pymupdf.open() as pdf:
        pdf.new_page().insert_text((40, 50), "潮汐", fontname="china-s")
        pdf.save(folder / "ocean.pdf")
    with pymupdf.open() as pdf:
        for number in range(8):
            pdf.new_page().insert_text((40, 50), f"Reading {number + 1}")
        pdf.set_toc([[1, "Preface", 1], [1, "Seagrass", 4], [1, "Index", 8]])
        pdf.save(folder / "textbook.pdf")
    doc = Document()
    doc.add_paragraph(first)
    doc.add_picture(str(diagram))
    doc.add_page_break()
    doc.add_paragraph(second)
    doc.save(str(folder / "lesson.docx"))
    deck = Presentation()
    for title in (first, second):
        slide = deck.slides.add_slide(deck.slide_layouts[5])
        slide.shapes.title.text = title
        if title == first:
            slide.shapes.add_picture(str(diagram), Inches(1), Inches(2))
    deck.save(str(folder / "lesson.pptx"))
    book = Workbook()
    book.active.title = "Coast"
    book.active.append([first, 10])
    book.create_sheet("Sea").append([second, 20])
    book.save(folder / "lesson.xlsx")
    with ZipFile(folder / "lesson.epub", "w") as epub:
        epub.writestr("mimetype", "application/epub+zip")
        epub.writestr("META-INF/container.xml", (
            '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0">'
            '<rootfiles><rootfile full-path="OPS/book.opf" media-type="application/oebps-package+xml"/>'
            '</rootfiles></container>'
        ))
        epub.writestr("OPS/book.opf", (
            '<package xmlns="http://www.idpf.org/2007/opf" version="3.0"><manifest>'
            '<item id="two" href="2.xhtml" media-type="application/xhtml+xml"/>'
            '<item id="one" href="1.xhtml" media-type="application/xhtml+xml"/>'
            '</manifest><spine><itemref idref="one"/><itemref idref="two"/></spine></package>'
        ))
        for n, text in enumerate((first, second), 1):
            epub.writestr(f"OPS/{n}.xhtml", (
                '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Book</title></head>'
                f'<body><p>{text}</p></body></html>'
            ))
    (folder / "lesson.mm").write_text(
        '<map version="1.0.1"><node TEXT="Ocean"><node TEXT="Tides"><node TEXT="Moon"/>'
        '</node><node TEXT="Waves"/></node></map>', encoding="utf-8"
    )
    (folder / "lesson.opml").write_text(
        '<opml version="2.0"><body><outline text="Ocean"><outline text="Tides">'
        '<outline text="Moon"/></outline><outline text="Waves"/></outline></body></opml>',
        encoding="utf-8"
    )
    with ZipFile(folder / "lesson.xmind", "w") as book_map:
        tides = {"title": "Tides", "children": {"attached": [{"title": "Moon"}]}}
        root = {"title": "Ocean", "children": {"attached": [tides, {"title": "Waves"}]}}
        book_map.writestr("content.json", json.dumps([{"rootTopic": root}]))
    with ZipFile(folder / "classic.xmind", "w") as classic:
        classic.writestr("content.xml", (
            '<xmap-content xmlns="urn:xmind:xmap:xmlns:content:2.0"><sheet><topic>'
            '<title>Ocean</title><children><topics type="attached"><topic><title>Tides</title>'
            '<children><topics type="attached"><topic><title>Moon</title></topic></topics></children>'
            '</topic><topic><title>Waves</title></topic></topics></children></topic></sheet></xmap-content>'
        ))


if __name__ == "__main__":
    generate(Path(sys.argv[1]))
