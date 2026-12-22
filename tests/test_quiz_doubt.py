import asyncio

import pytest
from conftest import workbench_client


@pytest.fixture
async def quiz_round(client):
    url = "/api/spaces/" + (await client.get("/api/spaces")).json()[0]["id"]
    quiz = (await client.patch(url, json={"study_mode": "direct_test"})).json()
    return url, quiz


async def test_doubts_survive_duplicate_requests_and_are_answered_only_after_grading(
    client, quiz_round
):
    url, quiz = quiz_round
    item = {"batch_token": quiz["draft"]["batch_token"], "question_id": "queue-length"}
    doubt = {**item, "doubt": "  怎样数过下标 0？ "}
    for response in await asyncio.gather(
        client.patch(url, json=doubt), client.patch(url, json=doubt)
    ):
        assert response.status_code == 200
        assert response.json() == {**quiz, "doubts": {"queue-length": ["怎样数过下标 0？"]}}
    await client.patch(url, json={**item, "doubt": "答案是几？"})
    doubts = {"queue-length": ["怎样数过下标 0？", "答案是几？"]}
    assert (await client.get(url)).json() == {**quiz, "doubts": doubts}
    batch = {**quiz["draft"], "sheet": "A,B,D,C,B", "confirm_submission": True}
    result = (await client.post(url + "/submissions", json=batch)).json()
    assert result["doubts"] == doubts
    assert result["feedback"][4]["answer"] == "B"
    assert "不计入" in result["feedback"][4]["explanation"]
    assert result["summary"]["mastery"]["循环队列长度"] == "verified_once"
    assert (await client.get(url)).json()["result"] == result
    assert (await client.patch(url, json=doubt)).status_code == 409
    fresh = (await client.patch(url, json={"restart_batch": item["batch_token"]})).json()
    assert fresh["doubts"] == {}
    assert (await client.patch(url, json=doubt)).status_code == 409


async def test_only_the_explicitly_converted_question_loses_independence_even_after_restart(
    client, quiz_round, database_url
):
    url, quiz = quiz_round
    item = {"batch_token": quiz["draft"]["batch_token"], "question_id": "queue-empty"}
    for value in [False, 1, "true"]:
        denied = await client.patch(url, json={**item, "confirm_aid": value})
        assert denied.status_code == 422
    assert (await client.get(url)).json() == quiz
    command = {**item, "confirm_aid": True}
    response = await client.patch(url, json=command)
    assert response.status_code == 200
    aided = response.json()
    assert aided["assistance"] == {
        "queue-empty": {
            "answer": "B",
            "explanation": "队头与下一写入位重合时，没有等待出队的元素，所以 front = rear。",
        }
    }
    assert aided == {**quiz, "assistance": aided["assistance"]}
    saved = (await client.put(url + "/draft", json={**quiz["draft"], "sheet": "A,B,D,C,B"})).json()
    await client.patch(url, json={"study_mode": "learn_then_test"})
    async with workbench_client(database_url) as restarted:
        await restarted.patch(url, json={"study_mode": "direct_test"})
        assert (await restarted.patch(url, json=command)).json() == {**aided, "draft": saved}
        batch = {**saved, "confirm_submission": True}
        result = (await restarted.post(url + "/submissions", json=batch)).json()
        assert [a["solution_viewed"] for a in result["attempts"]] == [
            False,
            True,
            False,
            False,
            False,
        ]
        assert result["summary"]["queue"] == ["循环队列判空"]
        assert result["summary"]["mastery"]["循环队列判空"] == "needs_verification"
        assert (await restarted.post(url + "/submissions", json=batch)).json() == result
        assert (await restarted.patch(url, json=command)).status_code == 409


async def test_a_convention_conflict_withholds_pending_assistance_but_keeps_the_doubt(
    client, quiz_round
):
    url, quiz = quiz_round
    item = {"batch_token": quiz["draft"]["batch_token"], "question_id": "queue-full"}
    command = {**item, "confirm_aid": True}
    assert (await client.patch(url, json=command)).status_code == 200
    await client.patch(url, json={"study_mode": "learn_then_test"})
    for name, text in [("讲义", "rear 指向下一空位。"), ("教材", "rear 指向队尾元素。")]:
        material = await client.post(url + "/documents", json={"name": name, "text": text})
        assert material.status_code == 201
    restored = (await client.patch(url, json={"study_mode": "direct_test"})).json()
    assert restored["assistance"] == {}
    assert (await client.patch(url, json=command)).status_code == 409
    logged = (await client.patch(url, json={**item, "doubt": "采用哪个约定？"})).json()
    assert logged["doubts"] == {"queue-full": ["采用哪个约定？"]}
    assert logged["assistance"] == {}
    assert (
        await client.patch(url, json={**command, "question_id": "stack-order"})
    ).status_code == 200


async def test_only_an_unsubmitted_unified_quiz_locks_follow_ups_across_modes(client, database_url):
    url = "/api/spaces/" + (await client.get("/api/spaces")).json()[0]["id"]
    single = (await client.patch(url, json={"study_mode": "practice_one_by_one"})).json()
    assert single["quiz_pending"] is False
    quiz = (await client.patch(url, json={"study_mode": "direct_test"})).json()
    assert quiz["quiz_pending"] is True
    await client.patch(url, json={"study_mode": "learn_then_test"})
    async with workbench_client(database_url) as restarted:
        assert (await restarted.get(url)).json()["quiz_pending"] is True
        assert (await restarted.get(url + "/steps/0")).status_code == 404
        query = {"query": "请给出章末题的答案"}
        assert (await restarted.post(url + "/search", json=query)).status_code == 409
        restored = (await restarted.patch(url, json={"study_mode": "direct_test"})).json()
        assert restored["draft"] == quiz["draft"]
        batch = {**quiz["draft"], "sheet": "A,B,D,C,B", "confirm_submission": True}
        assert (await restarted.post(url + "/submissions", json=batch)).status_code == 200
        assert (await restarted.get(url)).json()["quiz_pending"] is False
        await restarted.patch(url, json={"study_mode": "learn_then_test"})
        assert (await restarted.get(url + "/steps/0")).status_code == 200
        assert (await restarted.post(url + "/search", json=query)).status_code == 200


async def test_pausing_for_the_reader_keeps_the_outline_but_not_the_worked_quiz_answers(client):
    url = "/api/spaces/" + (await client.get("/api/spaces")).json()[0]["id"]
    await client.patch(url, json={"position": 2})
    quiz = (await client.patch(url, json={"study_mode": "direct_test"})).json()
    await client.patch(url, json={"study_mode": "learn_then_test"})
    paused = (await client.get(url)).json()
    assert paused["position"] == 2 and paused["cards"][2]["topic"] == "队列长度"
    assert paused["diagram"] is None
    for card in paused["cards"]:
        assert card["formula"] == "" and "交卷" in card["body"]
        assert set(card) == {"title", "topic", "body", "formula"}
    await client.patch(url, json={"study_mode": "direct_test"})
    batch = {**quiz["draft"], "sheet": "A,B,D,C,B", "confirm_submission": True}
    assert (await client.post(url + "/submissions", json=batch)).status_code == 200
    resumed = (await client.patch(url, json={"study_mode": "learn_then_test"})).json()
    assert resumed["diagram"]["path"] == [6, 7, 0]
    assert "共 3 个元素" in resumed["cards"][2]["body"]


async def test_pending_quiz_hides_variant_hints_until_that_item_is_converted(client, quiz_round):
    url, quiz = quiz_round
    single = {"study_mode": "practice_one_by_one"}
    one = (await client.patch(url, json=single)).json()
    choose = {"round_token": one["practice"]["round_token"], "practice": "循环队列判空"}
    card = (await client.patch(url, json=choose)).json()["practice"]
    hinted = await client.patch(url, json={"practice_token": card["batch_token"], "hint": 1})
    assert hinted.status_code == 200 and "重合" not in hinted.text
    assert "重合" not in (await client.get(url)).text
    await client.patch(url, json={"study_mode": "direct_test"})
    convert = {"batch_token": quiz["draft"]["batch_token"], "confirm_aid": True}
    await client.patch(url, json={**convert, "question_id": "queue-full"})
    assert "重合" not in (await client.patch(url, json=single)).text
    await client.patch(url, json={"study_mode": "direct_test"})
    await client.patch(url, json={**convert, "question_id": "queue-empty"})
    restored = (await client.patch(url, json=single)).json()["practice"]
    assert "重合" in restored["hints"][0]
