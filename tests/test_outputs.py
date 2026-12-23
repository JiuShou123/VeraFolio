import io
import json
import sqlite3
import zipfile

async def test_generated_quiz_checks_scope_and_sandbox_before_any_grading(client):
    space = (await client.post("/api/spaces", json={"subject": "Math", "chapter": "Arithmetic"})).json()
    url = "/api/spaces/" + space["id"]
    text = "2 + 3 = 5。3 * 4 = 11。Addition combines quantities.\n\n5 + 2 = 7。"
    source = (await client.post(url + "/documents", json={"name": "Examples", "text": text})).json()
    scope = {"chapter": "Arithmetic", "topics": ["Numbers"], "excluded_pages": [2]}
    await client.patch(url + "/documents/" + source["id"], json=scope)
    request = {"chapters": ["Arithmetic"], "topics": ["Numbers"], "count": 3}
    for change in [{"topics": ["Other"]}, {"chapters": ["Other"]}, {"count": 4}]:
        assert (await client.patch(url, json={"generate_quiz": request | change})).status_code == 409
    quiz = (await client.patch(url, json={"generate_quiz": request})).json()
    items = quiz["questions"]
    assert [q["verification_status"] for q in items] == ["rule_verified", "unverified", "unverified"]
    assert all("answer" not in q and "citation" not in q for q in items)
    assert "5 + 2" not in str(items)
    assert (await client.patch(url, json={"generate_quiz": request})).status_code == 409
    correct = "ABCD"[items[0]["options"].index("5")]
    batch = dict(quiz["draft"], sheet=f"{correct},A,√", confirm_submission=True)
    result = (await client.post(url + "/submissions", json=batch)).json()
    assert result["summary"]["mastery"] == {"Numbers": "verified_once"}
    assert result["summary"]["counts"] == {"right": 1, "unverified": 2}
    assert result["summary"]["mistakes"] == {}
    assert [a["correct"] for a in result["attempts"]] == [True, None, None]
    assert [a["correct"] for a in result["feedback"]] == [True, None, None]
    assert (await client.get(url)).json()["result"] == result


async def test_deck_uses_current_summaries_selections_and_cited_mistakes(client):
    space = (await client.post("/api/spaces", json={"subject": "Math", "chapter": "Numbers"})).json()
    url = "/api/spaces/" + space["id"]
    text = r"定义：偶数是二的倍数。公式 \(x=2n\)。2 + 3 = 5。"
    doc = (await client.post(url + "/documents", json={"name": "Notes", "text": text})).json()
    path = url + "/documents/" + doc["id"]
    await client.patch(path, json={"chapter": "Numbers", "topics": ["Sum"], "excluded_pages": []})
    study = url + "/study"
    [unit] = (await client.get(study)).json()["outline"]
    await client.put(study, json={"outline": [unit]})
    unit.pop("title")
    anchor = dict(unit, field="source", quote="偶数", start=3)
    await client.post(study + "/selection", json={"anchor": anchor, "flashcard": True})
    scope = {"chapters": ["Numbers"], "topics": ["Sum"], "count": 3}
    quiz = (await client.patch(url, json={"generate_quiz": scope})).json()
    assert (await client.get(study + "/deck")).status_code == 409
    choice = "ABCD"[quiz["questions"][-1]["options"].index("5")]
    batch = dict(quiz["draft"], sheet=f"√,×,{choice}?", confirm_submission=True)
    assert (await client.post(url + "/submissions", json=batch)).status_code == 200
    deck = (await client.get(study + "/deck")).json()
    assert [item["track"] for item in deck] == ["definition", "formula", "selection", "mistake"]
    assert deck[1]["back"] == r"公式 \(x=2n\)。"
    assert deck[2]["back"] == "偶数"
    assert deck[3]["citation"]["passage"] == "2 + 3 = 5"
    assert all(item["citation"]["document_id"] == doc["id"] for item in deck)
    changes = [{"guid": note["guid"], "front": note["front"], "back": note["back"]} for note in deck]
    changes[0]["front"] = "Recall <script>"

    async def export():
        package = await client.post(study + "/deck.apkg", json=changes)
        assert package.status_code == 200
        with zipfile.ZipFile(io.BytesIO(package.content)) as archive:
            assert json.loads(archive.read("media")) == {}
            db = sqlite3.connect(":memory:")
            db.deserialize(archive.read("collection.anki21"))
        assert db.execute("PRAGMA integrity_check").fetchone() == ("ok",)
        assert db.execute("SELECT count(*) FROM cards JOIN notes ON cards.nid=notes.id").fetchone() == (4,)
        models = json.loads(db.execute("SELECT models FROM col").fetchone()[0])
        assert {m["type"] for m in models.values()} == {0, 1}
        assert {m["name"] for m in models.values()} == {"VeraFolio Q&A", "VeraFolio Cloze"}
        decks = json.loads(db.execute("SELECT decks FROM col").fetchone()[0])
        assert "VeraFolio::Math · Numbers" in {d["name"] for d in decks.values()}
        rows = db.execute("SELECT guid,flds FROM notes ORDER BY id").fetchall()
        db.close()
        return dict(rows)

    notes = await export()
    assert "Recall &lt;script&gt;" in notes[changes[0]["guid"]]
    assert r"{{c1::公式 \(x=2n\)。}}" in notes[changes[1]["guid"]]
    assert "Notes" in notes[changes[-1]["guid"]] and "2 + 3 = 5" in notes[changes[-1]["guid"]]
    changes[0]["front"] = "Updated prompt"
    other = await export()
    assert other.keys() == notes.keys() and "Updated prompt" in other[changes[0]["guid"]]
    await client.patch(path, json={"excluded_pages": [1]})
    assert (await client.post(study + "/deck.apkg", json=changes)).status_code == 409
    assert (await client.get(study + "/deck")).json() == []
