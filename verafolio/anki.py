import base64
import hashlib
import html
import io
import json
import sqlite3
import time
import zipfile
from contextlib import closing
from pathlib import Path

from fastapi import HTTPException
from pydantic import BaseModel, Field


class Edit(BaseModel, extra="forbid", str_strip_whitespace=True):
    guid: str = Field(pattern=r"^[a-f0-9]{20}$")
    front: str = Field(min_length=1, pattern=r"^[^\x00-\x08\x0b-\x1f]+$")
    back: str = Field(min_length=1, pattern=r"^[^\x00-\x08\x0b-\x1f]+$")


def markup(value):
    return html.escape(value, quote=False).replace("\n", "<br>")


async def package(vault, state, cards, edits):
    notes = {card["guid"]: card for card in cards}
    if not edits or len({edit.guid for edit in edits}) != len(edits) or any(e.guid not in notes for e in edits):
        raise HTTPException(409, "请核对卡片来源。")
    media = {}
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive, closing(sqlite3.connect(":memory:")) as db:
        db.executescript(Path(__file__).with_suffix(".sql").read_text(encoding="utf-8"))
        db.execute("INSERT INTO deck VALUES (?,?)", (int(state.id.hex[:12], 16) + 2,
                   f"VeraFolio::{state.subject} · {state.chapter}"))
        now = int(time.time())
        for index, edit in enumerate(edits):
            note = notes[edit.guid]
            citation = note["citation"]
            cloze = note["track"] == "formula"
            prompt, answer = markup(edit.front), markup(edit.back)
            if cloze:
                prompt += "<br>{{c1::" + answer + "}}"
                answer = ""
            label = citation.get("label") or f"Page {citation['page']}"
            location = markup(f"{citation['document']} · {label}")
            answer += f"<hr>{location}<br>{markup(citation['passage'])}"
            for digest in citation.get("figure_hashes", []):
                if digest not in media:
                    data = await vault.figure(state.id, citation["document_id"], citation["page"], digest)
                    header, payload = data.split(",", 1)
                    name = digest + "." + header.split("/")[1].split(";")[0]
                    archive.writestr(str(len(media)), base64.b64decode(payload, validate=True))
                    media[digest] = name
                answer += f'<br><img src="{media[digest]}">'
            checksum = int(hashlib.sha1(edit.front.encode()).hexdigest()[:8], 16)
            db.execute("INSERT INTO notes VALUES (?,?,?,?,-1,?,?,?,?,0,'')", (
                now * 1000 + index * 2, edit.guid, 1799086501 + cloze, now, " VeraFolio ",
                prompt + "\x1f" + answer, edit.front, checksum,
            ))
        db.commit()
        archive.writestr("collection.anki21", db.serialize())
        archive.writestr("media", json.dumps(dict(enumerate(media.values()))))
    return output.getvalue()
