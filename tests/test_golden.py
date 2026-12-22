"""§8.1 acceptance through HTTP and SSE, using the supplied 408 sample."""

import pytest


@pytest.fixture
async def chapter(client):
    spaces = (await client.get("/api/spaces")).json()
    sample = next(s for s in spaces if s["subject"] == "408" and s["chapter"] == "栈与队列")
    return "/api/spaces/" + sample["id"]


async def test_t02_all_five_questions_stay_sealed_until_confirmation(client, chapter):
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
