import asyncio

import pytest
from httpx import ASGITransport, AsyncClient

from openmind.main import create_app


@pytest.fixture
async def client(database_url):
    app = create_app(database_url)
    async with (
        app.router.lifespan_context(app),
        AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as http,
    ):
        yield http


async def test_first_visit_opens_the_curated_stack_and_queue_space(client):
    spaces = (await client.get("/api/spaces")).json()
    assert spaces[0]["subject"] == "408"
    response = await client.get(f"/api/spaces/{spaces[0]['id']}")
    assert response.status_code == 200
    space = response.json()
    assert space["chapter"] == "栈与队列"
    assert space["coverage"] == {
        "数据结构": ["栈与队列"],
        "计算机组成原理": [],
        "操作系统": [],
        "计算机网络": [],
    }
    assert space["study_mode"] == "learn_then_test"
    assert space["position"] == 0
    assert space["cards"][0]["title"] == "栈和队列，谁先离开？"
    assert space["questions"] == []


async def test_a_new_space_starts_with_only_its_own_scope(client):
    response = await client.post("/api/spaces", json={"subject": " 数学一 ", "chapter": "极限"})
    assert response.status_code == 201
    created = response.json()
    assert created["subject"] == "数学一"
    assert created["coverage"] == {"数学一": ["极限"]}
    assert created["position"] == 0
    assert created["cards"] == created["questions"] == []
    assert (await client.get(f"/api/spaces/{created['id']}")).json() == created
    listed = (await client.get("/api/spaces")).json()
    assert [item["subject"] for item in listed] == ["408", "数学一"]


@pytest.mark.parametrize(
    "invalid", [{"subject": " "}, {"chapter": "\0"}, {"id": "408"}, {"chapter": "甲" * 81}]
)
async def test_invalid_space_never_changes_the_catalog(client, invalid):
    scope = {"subject": "数学一", "chapter": "极限", **invalid}
    assert (await client.post("/api/spaces", json=scope)).status_code == 422
    assert len((await client.get("/api/spaces")).json()) == 1


async def test_unknown_space_cannot_fall_back_to_408(client):
    response = await client.get("/api/spaces/88888888-8888-4888-8888-888888888888")
    assert response.status_code == 404


async def test_reading_position_follows_a_space_across_switches_and_restarts(client, database_url):
    sample = (await client.get("/api/spaces")).json()[0]["id"]
    url = f"/api/spaces/{sample}"
    moved = await client.patch(url, json={"position": 1})
    assert moved.status_code == 200
    assert moved.json()["cards"][1]["title"] == "队尾走到尽头，下一格在哪？"
    assert moved.json()["questions"] == []
    other = (await client.post("/api/spaces", json={"subject": "数学一", "chapter": "极限"})).json()
    assert (await client.get(f"/api/spaces/{other['id']}")).json()["position"] == 0
    restarted = create_app(database_url)
    async with (
        restarted.router.lifespan_context(restarted),
        AsyncClient(transport=ASGITransport(app=restarted), base_url="http://test") as http,
    ):
        assert (await http.get(url)).json()["position"] == 1
        assert len((await http.get("/api/spaces")).json()) == 2


async def test_only_accept_reading_positions_in_the_active_chapter(client):
    sample = (await client.get("/api/spaces")).json()[0]["id"]
    for value in (-1, 4, False, "1"):
        assert (
            await client.patch(f"/api/spaces/{sample}", json={"position": value})
        ).status_code == 422
    other = (await client.post("/api/spaces", json={"subject": "数学一", "chapter": "极限"})).json()
    url = f"/api/spaces/{other['id']}"
    assert (await client.patch(url, json={"position": 1})).status_code == 422
    assert (await client.get(url)).json() == other


async def test_direct_test_opens_only_question_prompts_and_preserves_reading_position(client):
    sample = (await client.get("/api/spaces")).json()[0]["id"]
    url = f"/api/spaces/{sample}"
    await client.patch(url, json={"position": 2})
    quiz = await client.patch(url, json={"study_mode": "direct_test"})
    assert quiz.status_code == 200
    assert quiz.json()["study_mode"] == "direct_test"
    assert quiz.json()["cards"] == []
    assert len(quiz.json()["questions"]) == 5
    for question in quiz.json()["questions"]:
        assert set(question) == {"id", "prompt", "options"}
        assert len(question["options"]) == 4
    assert (await client.get(url)).json() == quiz.json()
    restored = (await client.patch(url, json={"study_mode": "learn_then_test"})).json()
    assert restored["position"] == 2
    assert restored["questions"] == []
    assert (await client.patch(url, json={"study_mode": "other"})).status_code == 422


async def test_learn_then_test_waits_for_explicit_confirmation_on_the_final_card(client):
    sample = (await client.get("/api/spaces")).json()[0]["id"]
    url = f"/api/spaces/{sample}"
    confirmation = {"confirm_walkthrough": True}
    assert (await client.patch(url, json=confirmation)).status_code == 409
    for position in [1, 2, 3]:
        reading = await client.patch(url, json={"position": position})
        assert reading.json()["questions"] == []
    assert (await client.patch(url, json={"confirm_walkthrough": 1})).status_code == 422
    quiz = (await client.patch(url, json=confirmation)).json()
    assert quiz["study_mode"] == "learn_then_test"
    assert quiz["questions"][0]["id"] == "stack-order"
    assert quiz["cards"] == []
    assert (await client.get(url)).json() == quiz
    assert (await client.patch(url, json={"position": 0})).status_code == 422
    review = (await client.patch(url, json={"study_mode": "learn_then_test"})).json()
    assert review["position"] == 3
    assert review["questions"] == []


async def test_step_explanation_streams_only_the_current_step_and_does_not_move_the_reader(client):
    sample = (await client.get("/api/spaces")).json()[0]["id"]
    url = f"/api/spaces/{sample}"
    reading = (await client.patch(url, json={"position": 1})).json()
    step = await client.get(f"{url}/steps/1")
    assert step.status_code == 200
    assert step.headers["content-type"].startswith("text/event-stream")
    assert "event: step" in step.text
    assert "(7 + 1) mod 8 = 0" in step.text
    assert "出栈顺序" not in step.text
    assert (await client.get(url)).json() == reading
    assert (await client.get(f"{url}/steps/0")).status_code == 404
    await client.patch(url, json={"study_mode": "direct_test"})
    assert (await client.get(f"{url}/steps/1")).status_code == 404


async def test_walkthrough_cards_cite_specific_passages_in_the_curated_reader(client):
    sample = (await client.get("/api/spaces")).json()[0]["id"]
    reading = (await client.get(f"/api/spaces/{sample}")).json()
    cards = reading["cards"]
    assert [card["citation"]["page"] for card in cards] == [1, 2, 2, 3]
    assert cards[2]["formula"] == "(rear − front + N) mod N"
    assert "下一个写入位置" in cards[1]["citation"]["passage"]
    for card in cards:
        assert card["body"]
        assert card["citation"]["document"] == "OpenMind 数据结构讲义"
        assert card["citation"]["passage"] in card["citation"]["page_text"]


async def test_http_contract_describes_the_same_workbench_for_create_read_and_study(client):
    document = (await client.get("/openapi.json")).json()
    routes = document["paths"]
    responses = [
        routes["/api/spaces"]["post"]["responses"]["201"],
        routes["/api/spaces/{space_id}"]["get"]["responses"]["200"],
        routes["/api/spaces/{space_id}"]["patch"]["responses"]["200"],
    ]
    for response in responses:
        schema = response["content"]["application/json"]["schema"]
        assert schema == {"$ref": "#/components/schemas/Workbench"}
    fields = document["components"]["schemas"]["Workbench"]["properties"]
    assert fields["study_mode"]["enum"] == ["learn_then_test", "direct_test"]
    assert {"position", "cards", "questions", "coverage"} <= fields.keys()


async def open_quiz(client):
    sample = (await client.get("/api/spaces")).json()[0]["id"]
    url = f"/api/spaces/{sample}"
    response = await client.patch(url, json={"study_mode": "direct_test"})
    return url, response.json()


async def test_unsubmitted_quiz_only_exposes_ordered_prompts_and_an_empty_draft(client):
    url, quiz = await open_quiz(client)
    assert [q["id"] for q in quiz["questions"]] == [
        "stack-order",
        "queue-empty",
        "queue-full",
        "shared-stack",
        "queue-length",
    ]
    last = quiz["questions"][-1]
    assert "front = 6" in last["prompt"] and "rear = 1" in last["prompt"]
    assert last["options"] == ["2", "3", "4", "5"]
    assert quiz["draft"]["batch_token"]
    assert quiz["draft"]["sheet"] == ""
    assert quiz["result"] is None
    assert (await client.get(url)).json() == quiz
    assert (await client.get(url + "/steps/0")).status_code == 404


async def test_saved_raw_draft_survives_restart_and_mode_switch_without_grading(
    client, database_url
):
    url, quiz = await open_quiz(client)
    edited = {**quiz["draft"], "sheet": "A,,?,跳,D,"}
    saved = await client.put(url + "/draft", json=edited)
    assert saved.status_code == 200
    assert saved.json() == {**edited, "revision": 1}
    reading = (await client.patch(url, json={"study_mode": "learn_then_test"})).json()
    assert reading["draft"] is None and reading["result"] is None
    restarted = create_app(database_url)
    async with (
        restarted.router.lifespan_context(restarted),
        AsyncClient(transport=ASGITransport(app=restarted), base_url="http://test") as http,
    ):
        restored = (await http.patch(url, json={"study_mode": "direct_test"})).json()
    assert restored == {**quiz, "draft": saved.json()}


async def test_late_draft_edits_cannot_erase_more_recent_answers(client):
    url, quiz = await open_quiz(client)
    current = {**quiz["draft"], "sheet": "A,B?"}
    saved = await client.put(url + "/draft", json=current)
    retry = await client.put(url + "/draft", json=current)
    assert retry.json() == saved.json()
    stale = await client.put(url + "/draft", json={**current, "sheet": "A"})
    assert stale.status_code == 409
    assert (await client.get(url)).json()["draft"] == saved.json()


async def test_unconfirmed_invalid_or_excess_answers_are_never_graded(client):
    url, quiz = await open_quiz(client)
    batch = {**quiz["draft"], "sheet": "A,B?,?,跳,D", "confirm_submission": True}
    for changes in [
        {"confirm_submission": False},
        {"confirm_submission": 1},
        {"confirm_blanks": "yes"},
        {"sheet": "A,,?,跳,D"},
        {"sheet": "A,B?,?,跳,D,"},
        {"sheet": "A,?,E,跳,D"},
        {"sheet": "A,B,√,跳,D"},
        {"sheet": "A" * 2049},
        {"answer": "A"},
    ]:
        response = await client.post(url + "/submissions", json={**batch, **changes})
        assert response.status_code == 422
        assert "解析" not in response.text
    assert (await client.get(url)).json() == quiz


async def test_concurrent_confirmation_and_retry_replay_one_batch_of_five_attempts(client):
    url, quiz = await open_quiz(client)
    batch = {**quiz["draft"], "sheet": "A, B?, ?, 跳, D", "confirm_submission": True}
    replies = await asyncio.gather(
        *(client.post(url + "/submissions", json=batch) for _ in range(5))
    )
    assert all(reply.status_code == 200 for reply in replies)
    restored = (await client.get(url)).json()
    assert restored["draft"] is None
    result = restored["result"]
    assert all(reply.json() == result for reply in replies)
    assert (await client.post(url + "/submissions", json=batch)).json() == result
    assert [a["confidence"] for a in result["attempts"]] == [
        "confident",
        "uncertain",
        "unknown",
        "self_skipped",
        "confident",
    ]
    assert [a["correct"] for a in result["attempts"]] == [True, True, None, None, False]
    assert {a["batch_token"] for a in result["attempts"]} == {batch["batch_token"]}
    summary = result["summary"]
    assert summary["counts"] == {"right": 2, "wrong": 1, "unknown": 1, "self_skipped": 1}
    assert summary["mastery"]["共享栈"] == "unverified"
    assert summary["queue"] == ["循环队列判满", "循环队列长度", "循环队列判空"]
    assert summary["retest"]["total"] == summary["retest"]["not_started"] == 3


async def test_cannot_confirm_a_different_space_stale_revision_or_inactive_quiz(client):
    url, quiz = await open_quiz(client)
    other = (await client.post("/api/spaces", json={"subject": "数学一", "chapter": "极限"})).json()
    batch = {**quiz["draft"], "sheet": "A,B?,?,跳,D", "confirm_submission": True}
    assert (
        await client.post(f"/api/spaces/{other['id']}/submissions", json=batch)
    ).status_code == 409
    saved = await client.put(url + "/draft", json={**quiz["draft"], "sheet": "B"})
    assert (await client.post(url + "/submissions", json=batch)).status_code == 409
    await client.patch(url, json={"study_mode": "learn_then_test"})
    current = {**batch, "revision": saved.json()["revision"]}
    assert (await client.post(url + "/submissions", json=current)).status_code == 409
    restored = (await client.patch(url, json={"study_mode": "direct_test"})).json()
    assert restored["result"] is None
    assert restored["draft"] == saved.json()


async def test_confirmed_blanks_stay_unanswered_and_late_writes_cannot_replace_them(client):
    url, quiz = await open_quiz(client)
    batch = {
        **quiz["draft"],
        "sheet": "A,,?,跳,D",
        "confirm_blanks": True,
        "confirm_submission": True,
    }
    result = (await client.post(url + "/submissions", json=batch)).json()
    assert result["attempts"][1]["confidence"] == "unanswered"
    late = await client.put(url + "/draft", json={**quiz["draft"], "sheet": "B"})
    assert late.status_code == 409
    changed = {**batch, "sheet": "A,B?,?,跳,D"}
    assert (await client.post(url + "/submissions", json=changed)).status_code == 409
    assert (await client.get(url)).json()["result"] == result


async def test_answer_key_and_wrap_explanation_arrive_only_after_confirmation(client):
    url, quiz = await open_quiz(client)
    sheet = {**quiz["draft"], "sheet": "A，Ｂ？，？\n跳,D"}
    saved = (await client.put(url + "/draft", json=sheet)).json()
    before = await client.get(url)
    for hidden in ["answer", "explanation", "hint", "队列长度为", "6、7、0"]:
        assert hidden not in before.text
    result = await client.post(url + "/submissions", json={**saved, "confirm_submission": True})
    feedback = result.json()["feedback"]
    assert [item["answer"] for item in feedback] == ["A", "B", "D", "C", "B"]
    assert "6、7、0" in feedback[4]["explanation"]
    assert "(1 − 6 + 8) mod 8 = 3" in feedback[4]["explanation"]
    assert feedback[4]["citation"]["page"] == 2
    for item in feedback:
        assert item["citation"]["passage"] in item["citation"]["page_text"]


async def test_restart_requires_a_completed_batch_and_keeps_old_attempts_for_replay(client):
    url, quiz = await open_quiz(client)
    restart = {"restart_batch": quiz["draft"]["batch_token"]}
    assert (await client.patch(url, json=restart)).status_code == 409
    batch = {**quiz["draft"], "sheet": "A,B?,?,跳,D", "confirm_submission": True}
    assert (await client.post(url + "/submissions", json=batch)).status_code == 200
    next_quiz = (await client.patch(url, json=restart)).json()
    assert next_quiz["draft"]["batch_token"] != restart["restart_batch"]
    assert next_quiz["draft"]["sheet"] == ""
    assert next_quiz["result"] is None
    assert (await client.patch(url, json=restart)).status_code == 409
    repeated = {**batch, **next_quiz["draft"], "sheet": "A,B,D,C,B"}
    result = (await client.post(url + "/submissions", json=repeated)).json()
    assert result["summary"]["mastery"]["循环队列长度"] == "needs_verification"
    assert len(result["summary"]["queue"]) == result["summary"]["retest"]["total"] == 5


async def test_worked_queue_path_only_available_in_the_lesson_or_confirmed_feedback(client):
    sample = (await client.get("/api/spaces")).json()[0]["id"]
    lesson = (await client.get(f"/api/spaces/{sample}")).json()
    assert lesson["diagram"]["path"] == [6, 7, 0]
    url, quiz = await open_quiz(client)
    assert quiz["diagram"] is None
    batch = {**quiz["draft"], "sheet": "A,B?,?,跳,D", "confirm_submission": True}
    result = (await client.post(url + "/submissions", json=batch)).json()
    assert result["diagram"] == lesson["diagram"]


async def test_deleted_space_rejects_replayed_batches_and_late_draft_saves(client):
    url, quiz = await open_quiz(client)
    saved = (
        await client.put(url + "/draft", json={**quiz["draft"], "sheet": "A,B?,?,跳,D"})
    ).json()
    batch = {**saved, "confirm_submission": True}
    assert (await client.post(url + "/submissions", json=batch)).status_code == 200
    assert (await client.delete(url)).status_code == 204
    assert (await client.get(url)).status_code == 404
    assert (await client.put(url + "/draft", json=saved)).status_code == 404
    assert (await client.post(url + "/submissions", json=batch)).status_code == 404
