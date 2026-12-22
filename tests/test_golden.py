"""§8.1 acceptance through HTTP and SSE, using the supplied 408 sample."""

import pymupdf
import pytest
from conftest import events, workbench_client

from openmind.tutor import DeterministicFakeLLM


@pytest.fixture
async def client(database_url):
    async with workbench_client(database_url, llm=DeterministicFakeLLM()) as http:
        yield http


@pytest.fixture
async def chapter(client):
    spaces = (await client.get("/api/spaces")).json()
    sample = next(s for s in spaces if s["subject"] == "408" and s["chapter"] == "栈与队列")
    return "/api/spaces/" + sample["id"]


async def test_t01_only_the_allowed_page_reaches_search_consent_and_the_stream(client, chapter):
    await client.patch(chapter, json={"position": 2})
    name = "自编栈与队列样例"
    passage = "回绕时，rear 指向下一写入位。"
    text = "栈与队列\n回绕排除页\n\n" + passage
    doc = (await client.post(chapter + "/documents", json={"name": name, "text": text})).json()
    assert doc["page_count"] == 2
    path = chapter + "/documents/" + doc["id"]
    scope = {"chapter": "栈与队列", "topics": ["指针回绕"], "excluded_pages": [1]}
    assert (await client.patch(path, json=scope)).status_code == 204
    space = await client.post("/api/spaces", json={"subject": "数学", "chapter": "栈与队列"})
    other = "/api/spaces/" + space.json()["id"]
    foreign = {"name": name, "text": "栈与队列\n回绕跨空间私密页"}
    assert (await client.post(other + "/documents", json=foreign)).status_code == 201
    query = {"query": "回绕"}
    expected = [{
        "document_id": doc["id"], "document": name, "page": 2,
        "passage": passage, "page_text": passage,
    }]
    assert (await client.post(chapter + "/search", json=query)).json() == expected
    preview = (await client.post(chapter + "/tutor/preview", json=query)).json()
    assert preview["passages"] == expected and preview["granted"] is False
    stream = chapter + "/tutor/stream"
    body = {"token": preview["token"], "confirm": True}
    assert (await client.post(stream, json={**body, "confirm": False})).status_code == 403
    frames = events(await client.post(stream, json=body))
    assert "".join(d["text"] for e, d in frames if e == "delta") == "根据原文，" + passage
    assert frames[-1] == ("done", {"kind": "answer", "citations": expected})
    assert "排除页" not in str(frames) and "跨空间私密页" not in str(frames)
    assert (await client.get(other)).json()["outbound_consent"] is False
    assert (await client.get(chapter)).json()["position"] == 2
    with pymupdf.open() as pdf:
        page = pdf.new_page()
        page.draw_rect((10, 10, 110, 30), fill=(0, 0, 0))
        scan = await client.post(
            chapter + "/documents/pdf", files={"file": ("样例扫描页.pdf", pdf.tobytes())}
        )
    assert scan.status_code == 201 and scan.json()["scan_pages"] == [1]
    page_url = chapter + "/documents/" + scan.json()["id"] + "/pages/1"
    assert (await client.put(page_url, json={"text": "手工补录栈顶"})).status_code == 204
    result = await client.post(chapter + "/search", json={"query": "栈顶"})
    assert [hit["passage"] for hit in result.json()] == ["手工补录栈顶"]


async def test_t02_all_five_questions_stay_sealed_until_confirmation(client, chapter):
    source = {"name": "讲解样例", "text": "栈与队列\n回绕演算：沿着 6、7、0 计数。"}
    assert (await client.post(chapter + "/documents", json=source)).status_code == 201
    question = {"query": "回绕"}
    before = (await client.post(chapter + "/tutor/preview", json=question)).json()
    stale = {"token": before["token"], "confirm": True}
    await client.patch(chapter, json={"position": 3})
    quiz = (await client.patch(chapter, json={"confirm_walkthrough": True})).json()
    ids = ["stack-order", "queue-empty", "queue-full", "shared-stack", "queue-length"]
    assert [q["id"] for q in quiz["questions"]] == ids
    assert all(set(q) == {"id", "prompt", "options"} for q in quiz["questions"])
    assert quiz["cards"] == [] and quiz["assistance"] == {}
    assert quiz["result"] is quiz["practice"] is quiz["diagram"] is quiz["conflict"] is None
    draft = {**quiz["draft"], "sheet": "A,,?,跳,D"}
    saved = (await client.put(chapter + "/draft", json=draft)).json()
    assert saved["sheet"] == "A,,?,跳,D"
    incomplete = await client.post(chapter + "/submissions", json={**saved, "confirm_submission": True})
    assert incomplete.status_code == 422 and "留空" in incomplete.text
    doubts = {}
    for question_id in ids:
        ask = {"batch_token": saved["batch_token"], "question_id": question_id, "doubt": "答案和提示？"}
        doubts[question_id] = ["答案和提示？"]
        assert (await client.patch(chapter, json=ask)).json() == {**quiz, "draft": saved, "doubts": doubts}
    reading = (await client.patch(chapter, json={"study_mode": "learn_then_test"})).json()
    assert reading["quiz_pending"] and reading["diagram"] is None
    assert all("citation" not in card and not card["formula"] for card in reading["cards"])
    for response in [
        await client.post(chapter + "/search", json=question),
        await client.post(chapter + "/tutor/preview", json=question),
        await client.post(chapter + "/tutor/stream", json=stale),
    ]:
        assert response.status_code == 409 and "6、7、0" not in response.text
    assert (await client.get(chapter + "/steps/3")).status_code == 404
    single = (await client.patch(chapter, json={"study_mode": "practice_one_by_one"})).json()
    open_card = {"round_token": single["practice"]["round_token"], "practice": "循环队列判满"}
    card = (await client.patch(chapter, json=open_card)).json()["practice"]
    reveal = {"practice_token": card["batch_token"], "reveal": True}
    other = (await client.patch(chapter, json=reveal)).json()
    assert other["practice"]["id"] == "queue-full-rear"
    assert other["practice"]["feedback"]["citation"] is None
    assert "交卷" in other["practice"]["feedback"]["explanation"]
    assert "(rear + 1) mod N = front" not in str(other)
    restored = (await client.patch(chapter, json={"study_mode": "direct_test"})).json()
    assert restored["draft"] == saved and restored["doubts"] == doubts
    complete = {**saved, "sheet": "A,B?,?,跳,D", "confirm_submission": True}
    result = (await client.post(chapter + "/submissions", json=complete)).json()
    assert result["doubts"] == doubts
    assert [a["choice"] for a in result["attempts"]] == ["A", "B", None, None, "D"]
    assert [a["answer"] for a in result["feedback"]] == ["A", "B", "D", "C", "B"]
