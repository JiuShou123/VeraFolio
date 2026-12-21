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
    assert fields["study_mode"]["enum"] == ["learn_then_test", "direct_test", "practice_one_by_one"]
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


async def graded_quiz(client, sheet="A,B?,?,跳,D"):
    url, quiz = await open_quiz(client)
    batch = {**quiz["draft"], "sheet": sheet, "confirm_submission": True}
    result = (await client.post(url + "/submissions", json=batch)).json()
    return url, batch["batch_token"], result


async def test_remediation_opens_a_distinct_verified_question_only_after_submission(client):
    url, quiz = await open_quiz(client)
    topic = "循环队列长度"
    start = {"practice": topic, "round_token": quiz["draft"]["batch_token"]}
    assert (await client.patch(url, json=start)).status_code == 409
    _, _, original = await graded_quiz(client)
    for changes in ({"practice": "共享栈"}, {"practice": "别的考点"}, {"round_token": quiz["id"]}):
        assert (await client.patch(url, json={**start, **changes})).status_code == 409
    opened = (await client.patch(url, json=start)).json()
    card = opened["practice"]
    assert card["topic"] == topic and card["verification_status"] == "curated"
    assert card["id"] != "queue-length" and card["hints"] == []
    assert "front = 8" in card["prompt"] and "4 个元素" in card["prompt"]
    assert card["attempt"] is None and card["feedback"] is None
    assert "answer" not in card and "explanation" not in card
    assert opened["result"] == original
    assert (await client.get(url)).json()["practice"] == card
    assert (await client.patch(url, json=start)).json()["practice"] == card


async def start_practice(client, url, token, topic="循环队列长度"):
    response = await client.patch(url, json={"practice": topic, "round_token": token})
    assert response.status_code == 200
    return response.json()["practice"]


async def test_two_step_hints_are_ordered_idempotent_and_restored_without_a_solution(client):
    url, token, original = await graded_quiz(client)
    card = await start_practice(client, url, token)
    step = {"practice_token": card["batch_token"], "hint": 1}
    assert (await client.patch(url, json={**step, "hint": 2})).status_code == 409
    assert (await client.patch(url, json={**step, "hint": True})).status_code == 422
    first = (await client.patch(url, json=step)).json()
    assert first["practice"]["hints"] == ["先在环上找出起点和移动方向。"]
    assert (await client.patch(url, json=step)).json() == first
    two = (await client.patch(url, json={**step, "hint": 2})).json()
    assert two["practice"]["hints"][-1] == "从 8 出发，走两格后回到 0，还要再走两格。"
    assert two["practice"]["feedback"] is None
    assert two["result"] == original
    await client.patch(url, json={"study_mode": "learn_then_test"})
    assert (await client.patch(url, json=step)).status_code == 409
    restored = (await client.patch(url, json={"study_mode": "direct_test"})).json()
    assert restored == two
    assert (await client.patch(url, json=step)).json() == two


async def test_first_hinted_retest_records_one_aided_attempt_across_races_and_retries(client):
    url, token, original = await graded_quiz(client)
    card = await start_practice(client, url, token)
    attempt = {"practice_token": card["batch_token"]}
    for step in [1, 2]:
        await client.patch(url, json={**attempt, "hint": step})
    for invalid in [{"response": "C", "hints_used": 0}, {"response": "C,D"}, {"response": ""}]:
        assert (await client.patch(url, json={**attempt, **invalid})).status_code == 422
    answer = {**attempt, "response": "C"}
    replies = await asyncio.gather(*(client.patch(url, json=answer) for _ in range(3)))
    after = (await client.get(url)).json()
    assert all(reply.json() == after for reply in replies)
    fact = after["practice"]["attempt"]
    assert fact["correct"] and fact["hints_used"] == 2 and fact["variant"]
    assert fact["round_token"] == token
    assert after["result"]["attempts"] == original["attempts"]
    summary = after["result"]["summary"]
    assert summary["mastery"]["循环队列长度"] == "needs_verification"
    assert summary["retest"]["assisted"] == 1 and summary["retest"]["passed"] == 0
    feedback = after["practice"]["feedback"]
    assert feedback["answer"] == "C" and "(8 + 4) mod 10 = 2" in feedback["explanation"]
    assert feedback["citation"]["page"] == 2
    assert (await client.patch(url, json={**attempt, "hint": 1})).status_code == 409
    assert (await client.patch(url, json={**attempt, "response": "B"})).status_code == 409


async def test_solution_then_two_fresh_passes_promote_but_never_rewrite_the_first_retest(client):
    url, token, _ = await graded_quiz(client)
    first = await start_practice(client, url, token)
    reveal = {"practice_token": first["batch_token"], "reveal": True}
    assert (await client.patch(url, json={**reveal, "reveal": False})).status_code == 422
    viewed = (await client.patch(url, json=reveal)).json()
    assert viewed["practice"]["attempt"]["solution_viewed"]
    assert viewed["practice"]["attempt"]["choice"] is None
    assert viewed["practice"]["feedback"]["answer"] == "C"
    assert (await client.patch(url, json=reveal)).json() == viewed
    assert viewed["result"]["summary"]["retest"]["assisted"] == 1
    topic = "循环队列长度"
    evidence = []
    for answer, mastery in (("A", "verified_once"), ("D", "provisionally_mastered")):
        next_card = await start_practice(client, url, token)
        assert next_card["id"] != first["id"] and next_card["hints"] == []
        assert (await client.patch(url, json=reveal)).status_code == 409
        action = {"practice_token": next_card["batch_token"], "response": answer}
        done = (await client.patch(url, json=action)).json()
        summary = done["result"]["summary"]
        evidence.append(next_card["id"])
        assert summary["mastery"][topic] == mastery
        assert [a["question_id"] for a in summary["evidence"][topic]] == evidence
        assert (summary["retest"]["passed"], summary["retest"]["assisted"]) == (0, 1)
    assert topic not in summary["queue"]
    assert (await client.get(url)).json() == done


async def test_unavailable_variants_remain_pending_and_supply_is_per_round(client):
    url, token, _ = await graded_quiz(client)
    for _ in range(3):
        card = await start_practice(client, url, token)
        response = {"practice_token": card["batch_token"], "response": "?"}
        assert (await client.patch(url, json=response)).status_code == 200
    topic = "循环队列长度"
    next_item = await client.patch(url, json={"practice": topic, "round_token": token})
    assert next_item.status_code == 409 and next_item.json()["detail"] == "待补题"
    exhausted = (await client.get(url)).json()["result"]
    assert exhausted["missing_topics"] == [topic]
    assert exhausted["summary"]["retest"]["failed"] == 1
    assert exhausted["summary"]["retest"]["missing"] == 0
    restarted = await client.patch(url, json={"restart_batch": token})
    assert restarted.json()["practice"] is None
    _, token, result = await graded_quiz(client, "跳,B?,?,跳,D")
    assert (await client.get(url)).json()["practice"] is None
    assert result["summary"]["retest"]["missing"] == 1
    assert result["summary"]["retest"]["not_started"] == 2
    assert result["summary"]["retest"]["total"] == 3


async def test_switching_topics_cannot_clear_a_hint_or_lose_a_pending_selection(client):
    url, token, _ = await graded_quiz(client)
    first = await start_practice(client, url, token)
    key = {"practice_token": first["batch_token"]}
    await client.patch(url, json={**key, "hint": 1})
    saved = await client.patch(url, json={**key, "selection": "C?"})
    assert saved.status_code == 200
    assert saved.json()["practice"]["attempt"] is None
    await start_practice(client, url, token, "循环队列判空")
    assert (await client.patch(url, json={**key, "response": "C"})).status_code == 409
    restored = await start_practice(client, url, token)
    assert restored["batch_token"] == first["batch_token"]
    assert restored["sheet"] == "C?" and len(restored["hints"]) == 1
    done = (await client.patch(url, json={**key, "response": "C"})).json()
    assert done["result"]["summary"]["retest"]["assisted"] == 1
    assert (await client.patch(url, json={**key, "selection": "A"})).status_code == 409


async def test_a_lucky_guess_then_independent_variant_only_counts_as_aided_first_try(client):
    url, token, _ = await graded_quiz(client)
    topic = "循环队列判满"
    for response, expected in [("B？", "needs_verification"), ("D", "verified_once")]:
        card = await start_practice(client, url, token, topic)
        action = {"practice_token": card["batch_token"], "response": response}
        after = (await client.patch(url, json=action)).json()
        summary = after["result"]["summary"]
        assert summary["mastery"][topic] == expected and after["practice"]["attempt"]["correct"]
        assert summary["retest"]["assisted"] == 1 and summary["retest"]["passed"] == 0
    empty = await start_practice(client, url, token, "循环队列判空")
    action = {"practice_token": empty["batch_token"], "response": "C"}
    after = (await client.patch(url, json=action)).json()
    rate = after["result"]["summary"]["retest"]
    assert (rate["passed"], rate["total"], rate["assisted"], rate["not_started"]) == (1, 3, 1, 1)


async def test_practice_one_by_one_preserves_a_draft_and_never_submits_the_chapter(client):
    url, quiz = await open_quiz(client)
    saved = (await client.put(url + "/draft", json={**quiz["draft"], "sheet": "A,B?,C"})).json()
    mode = {"study_mode": "practice_one_by_one"}
    one = (await client.patch(url, json=mode)).json()
    assert one["study_mode"] == "practice_one_by_one"
    assert one["draft"] is one["result"] is None and one["questions"] == []
    assert one["practice"]["topic"] == "循环队列长度" and one["practice"]["feedback"] is None
    batch = {**saved, "confirm_submission": True, "confirm_blanks": True}
    assert (await client.post(url + "/submissions", json=batch)).status_code == 409
    answer = {"practice_token": one["practice"]["batch_token"], "response": "C"}
    done = (await client.patch(url, json=answer)).json()
    assert done["practice"]["attempt"]["correct"]
    assert done["practice"]["feedback"]["answer"] == "C"
    assert done["result"] is None
    assert (await client.get(url)).json() == done
    restored = (await client.patch(url, json={"study_mode": "direct_test"})).json()
    assert restored == {**quiz, "draft": saved}
    assert (await client.patch(url, json=mode)).json() == done


async def test_seen_unfinished_questions_do_not_reappear_as_unseen_after_changing_rounds(client):
    url, _ = await open_quiz(client)
    single = (await client.patch(url, json={"study_mode": "practice_one_by_one"})).json()
    practice = single["practice"]
    await client.patch(url, json={"practice_token": practice["batch_token"], "hint": 1})
    _, token, _ = await graded_quiz(client)
    second = await start_practice(client, url, token)
    assert second["id"] == "queue-length-front"
    await client.patch(url, json={"restart_batch": token})
    _, next_token, _ = await graded_quiz(client)
    third = await start_practice(client, url, next_token)
    assert third["id"] == "queue-length-after-pop"
    await client.patch(url, json={"restart_batch": next_token})
    _, _, result = await graded_quiz(client)
    assert result["summary"]["retest"]["missing"] == 1


@pytest.mark.parametrize(
    "topic, keys",
    [
        ("循环队列判空", ["B", "D"]),
        ("循环队列判满", ["D", "A"]),
        ("栈的先进后出", ["C", "B"]),
        ("共享栈", ["A", "C"]),
    ],
)
async def test_each_topic_can_recover_from_a_viewed_solution_on_two_verified_new_questions(
    client, topic, keys
):
    url, token, _ = await graded_quiz(client, "?,?,?,?,?")
    card = await start_practice(client, url, token, topic)
    await client.patch(url, json={"practice_token": card["batch_token"], "reveal": True})
    prompts = {card["prompt"]}
    for key in keys:
        next_card = await start_practice(client, url, token, topic)
        assert next_card["prompt"] not in prompts
        prompts.add(next_card["prompt"])
        action = {"practice_token": next_card["batch_token"], "response": key}
        after = (await client.patch(url, json=action)).json()
        assert after["practice"]["attempt"]["correct"]
    assert after["result"]["summary"]["mastery"][topic] == "provisionally_mastered"


async def test_sprint_previews_covered_and_deferred_topics_without_changing_a_draft(client):
    url, quiz = await open_quiz(client)
    draft = (await client.put(url + "/draft", json={**quiz["draft"], "sheet": "A,B?,C,跳"})).json()
    preview = await client.post(url + "/sprint", json={"minutes": 10})
    assert preview.status_code == 200
    plan = preview.json()
    assert [item["topic"] for item in plan["covered"]] == ["循环队列长度", "循环队列判满"]
    assert plan["review_minutes"] == 2
    assert [item["minutes"] for item in plan["covered"]] == [5, 3]
    assert [item["topic"] for item in plan["deferred"]] == [
        "循环队列判空",
        "栈的先进后出",
        "共享栈",
    ]
    assert "跳过" in plan["deferred"][-1]["reason"]
    for hidden in ("answer", "explanation", "hints", "6、7、0"):
        assert hidden not in preview.text
    assert (await client.get(url)).json() == {**quiz, "draft": draft}
    for invalid in ({"minutes": -1}, {"minutes": True}, {"focus": "计组"}, {"important": ["错题"]}):
        assert (await client.post(url + "/sprint", json=invalid)).status_code == 422


async def test_sprint_is_a_resumable_practice_overlay_that_cannot_submit_or_change_the_quiz(client):
    url, quiz = await open_quiz(client)
    draft = (await client.put(url + "/draft", json={**quiz["draft"], "sheet": "A,B?,C"})).json()
    before = (await client.get(url)).json()
    options = {"minutes": 10}
    preview = (await client.post(url + "/sprint", json=options)).json()
    entered = (await client.patch(url, json={"start_sprint": options})).json()
    assert entered["sprint"] == preview
    assert entered["draft"] == draft and entered["result"] is None
    assert entered["study_mode"] == "direct_test" and entered["coverage"] == quiz["coverage"]
    assert entered["practice"]["topic"] == "循环队列长度"
    assert (await client.get(url)).json() == entered
    assert (await client.patch(url, json={"study_mode": "learn_then_test"})).status_code == 409
    batch = {**draft, "confirm_submission": True, "confirm_blanks": True}
    assert (await client.post(url + "/submissions", json=batch)).status_code == 409
    late = {"practice_token": entered["practice"]["batch_token"], "hint": 1}
    assert (await client.patch(url, json=late)).status_code == 200
    assert (await client.patch(url, json={"end_sprint": True})).json() == before
    assert (await client.patch(url, json=late)).status_code == 409
    assert (await client.get(url)).json() == before


async def test_sprint_keeps_prior_remediation_card_and_limits_practice_to_the_confirmed_plan(
    client,
):
    url, token, original = await graded_quiz(client)
    first = await start_practice(client, url, token, "循环队列判空")
    options = {"minutes": 10, "focus": "循环队列长度", "estimates": {"循环队列长度": 8}}
    preview = (await client.post(url + "/sprint", json=options)).json()
    assert [item["topic"] for item in preview["covered"]] == ["循环队列长度"]
    sprint = (await client.patch(url, json={"start_sprint": options})).json()
    outside = {"practice": "循环队列判满", "round_token": token}
    assert (await client.patch(url, json=outside)).status_code == 409
    response = {"practice_token": sprint["practice"]["batch_token"], "response": "C"}
    updated = (await client.patch(url, json=response)).json()
    assert updated["result"]["summary"]["retest"]["passed"] == 1
    assert (
        await client.patch(url, json={"practice": "循环队列长度", "round_token": token})
    ).status_code == 409
    restored = (await client.patch(url, json={"end_sprint": True})).json()
    assert restored["practice"] == first and restored["result"]["attempts"] == original["attempts"]
    assert restored["result"]["summary"]["retest"]["passed"] == 1


async def test_expandable_evidence_uses_submitted_prompts_and_a_paused_card_can_resume(client):
    url, token, original = await graded_quiz(client)
    card = await start_practice(client, url, token)
    pause = {"pause_practice": card["batch_token"]}
    paused = (await client.patch(url, json=pause)).json()
    assert paused["practice"] is None and paused["result"] == original
    assert await start_practice(client, url, token) == card
    attempt = {"practice_token": card["batch_token"], "response": "C"}
    first = (await client.patch(url, json=attempt)).json()
    next_card = await start_practice(client, url, token)
    attempt = {"practice_token": next_card["batch_token"], "response": "A"}
    final = (await client.patch(url, json=attempt)).json()["result"]
    assert final["retests"][0]["attempt"] == first["practice"]["attempt"]
    assert [test["prompt"] for test in final["retests"]] == [card["prompt"], next_card["prompt"]]
    assert [test["feedback"]["answer"] for test in final["retests"]] == ["C", "A"]
    assert "queue-length-after-pop" not in str(final)


async def test_single_practice_recommendations_include_reasons_minutes_and_round_skips(client):
    url, _ = await open_quiz(client)
    one = (await client.patch(url, json={"study_mode": "practice_one_by_one"})).json()
    assert [item["topic"] for item in one["recommendations"]][:2] == [
        "循环队列长度",
        "循环队列判满",
    ]
    assert one["recommendations"][0]["minutes"] == 5
    answer = {"practice_token": one["practice"]["batch_token"], "response": "跳"}
    done = (await client.patch(url, json=answer)).json()
    assert done["practice"]["attempt"]["confidence"] == "self_skipped"
    assert "循环队列长度" not in [item["topic"] for item in done["recommendations"]]
    skipped = {"practice": "循环队列长度", "round_token": one["id"]}
    assert (await client.patch(url, json=skipped)).status_code == 409
    nxt = await start_practice(client, url, one["id"], "共享栈")
    wrong = {"practice_token": nxt["batch_token"], "response": "A"}
    plan = (await client.patch(url, json=wrong)).json()["recommendations"]
    assert plan[0]["topic"] == "共享栈" and "答错" in plan[0]["reason"]


async def test_one_card_sprint_is_scoped_to_available_materials_and_restores_reading_position(client):
    sample = (await client.get("/api/spaces")).json()[0]["id"]
    url = f"/api/spaces/{sample}"
    reading = (await client.patch(url, json={"position": 2})).json()
    options = {"brief": True, "important": ["共享栈"], "estimates": {"共享栈": 6}}
    plan = (await client.post(url + "/sprint", json=options)).json()
    assert plan["brief"] and plan["minutes"] is None
    assert plan["covered"] == [{"topic": "共享栈", "minutes": 6, "reason": "重要 · 尚未验证"}]
    entered = (await client.patch(url, json={"start_sprint": options})).json()
    assert entered["sprint"] == plan and entered["practice"]["topic"] == "共享栈"
    assert (await client.patch(url, json={"end_sprint": True})).json() == reading
    other = (await client.post("/api/spaces", json={"subject": "数学一", "chapter": "极限"})).json()
    path = f"/api/spaces/{other['id']}"
    assert (await client.post(path + "/sprint", json=options)).status_code == 409
    assert (await client.patch(path, json={"start_sprint": options})).status_code == 409
    assert (await client.get(path)).json() == other
