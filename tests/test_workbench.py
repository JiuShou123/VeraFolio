import asyncio
import json

import pytest
from httpx import ASGITransport, AsyncClient

from openmind.curated import QUESTIONS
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


async def import_conflict(client, url):
    for name, text in [("讲义", "rear 指向下一空位。"), ("教材", "P0\n\nrear 指向队尾元素。")]:
        response = await client.post(url + "/documents", json={"name": name, "text": text})
        assert response.status_code == 201
    return response.json()["id"]


async def test_rear_convention_does_not_change_unrelated_topics_that_share_a_question_id(
    client, monkeypatch
):
    sample = (await client.get("/api/spaces")).json()[0]["id"]
    url = f"/api/spaces/{sample}"
    await import_conflict(client, url)
    with monkeypatch.context() as pool:
        pool.setitem(QUESTIONS[1], "topic", "等差数列")
        pool.setitem(QUESTIONS[1], "prompt", "首项 1，公差 2，第二项是多少？")
        pool.setitem(QUESTIONS[1], "options", ["1", "3", "5", "7"])
        pool.setitem(QUESTIONS[1], "explanation", "1 + 2 = 3。")
        _, quiz = await open_quiz(client)
    batch = {**quiz["draft"], "sheet": "A,B,D,C,C", "confirm_submission": True}
    held = (await client.post(url + "/submissions", json=batch)).json()
    assert held["summary"]["mastery"]["等差数列"] == "verified_once"
    chosen = (await client.patch(url, json={"active_convention": "tail"})).json()["result"]
    assert chosen["summary"]["mastery"]["等差数列"] == "verified_once"
    assert chosen["feedback"][1] == held["feedback"][1]
    assert chosen["feedback"][1]["explanation"] == "1 + 2 = 3。"


async def test_key_correction_is_scoped_to_the_submitted_topic(client, monkeypatch):
    url, quiz = await open_quiz(client)
    batch = {**quiz["draft"], "sheet": "B,B,D,C,B", "confirm_submission": True}
    await client.post(url + "/submissions", json=batch)
    dispute = {"batch_token": batch["batch_token"], "question_id": "stack-order", "disputed": True}
    await client.patch(url, json=dispute)
    correction = {**dispute, "disputed": False, "corrected_answer": "B"}
    assert (await client.patch(url, json=correction)).status_code == 200
    with monkeypatch.context() as pool:
        pool.setitem(QUESTIONS[0], "topic", "栈的操作模拟")
        repeat = (await client.patch(url, json={"restart_batch": batch["batch_token"]})).json()
    later = {**batch, "batch_token": repeat["draft"]["batch_token"]}
    result = (await client.post(url + "/submissions", json=later)).json()
    assert result["summary"]["mastery"]["栈的操作模拟"] == "needs_remediation"
    assert result["previous"][0]["feedback"]["corrections"] == ["A", "B"]
    assert result["feedback"][0]["corrections"] == []


async def old_quiz(client, monkeypatch):
    # The original 408 set had no valid tail-element option for either condition.
    with monkeypatch.context() as pool:
        pool.setitem(
            QUESTIONS[1], "options", ["rear = 0", "front = rear", "front = 0", "rear = front + 1"]
        )
        pool.setitem(
            QUESTIONS[2],
            "options",
            [
                "front = rear",
                "rear = N − 1",
                "(front + 1) mod N = rear",
                "(rear + 1) mod N = front",
            ],
        )
        return await open_quiz(client)


async def test_upgraded_408_results_do_not_credit_new_answers_to_old_distractors(
    client, monkeypatch
):
    url, old = await old_quiz(client, monkeypatch)
    batch = {**old["draft"], "sheet": "A,D,B,C,C", "confirm_submission": True}
    initial = (await client.post(url + "/submissions", json=batch)).json()
    assert initial["summary"]["counts"] == {"right": 2, "wrong": 3}
    await client.patch(url, json={"study_mode": "learn_then_test"})
    await import_conflict(client, url)
    _, paused = await open_quiz(client)
    assert paused["result"]["summary"]["counts"] == {"right": 2}
    tail = (await client.patch(url, json={"active_convention": "tail"})).json()
    result = tail["result"]
    assert result["summary"]["counts"] == {"right": 3}
    assert result["summary"]["queue"] == []
    assert result["summary"]["mastery"]["循环队列判空"] == "conflict_suspended"
    assert result["summary"]["mastery"]["循环队列判满"] == "conflict_suspended"
    assert result["feedback"][1:3] == [None, None]
    assert result["attempts"] == initial["attempts"]
    assert tail["questions"][1]["options"][3] == "rear = front + 1"
    assert tail["questions"][2]["options"][1] == "rear = N − 1"
    changed = (await client.patch(url, json={"active_convention": "next_slot"})).json()
    assert changed["result"]["summary"] == initial["summary"]


async def test_old_draft_keeps_original_options_and_no_initial_grade_for_missing_keys(
    client, monkeypatch
):
    url, old = await old_quiz(client, monkeypatch)
    draft = {**old["draft"], "sheet": "A,D,B,C,C"}
    saved = (await client.put(url + "/draft", json=draft)).json()
    await client.patch(url, json={"study_mode": "learn_then_test"})
    await import_conflict(client, url)
    await client.patch(url, json={"active_convention": "tail"})
    _, restored = await open_quiz(client)
    assert restored["draft"] == saved
    assert restored["questions"][1]["options"][3] == "rear = front + 1"
    assert restored["questions"][2]["options"][1] == "rear = N − 1"
    batch = {**saved, "confirm_submission": True}
    result = (await client.post(url + "/submissions", json=batch)).json()
    assert [a["correct"] for a in result["attempts"]] == [True, None, None, True, True]
    assert result["summary"]["counts"] == {"right": 3}
    assert (await client.post(url + "/submissions", json=batch)).json() == result


async def test_after_restarting_legacy_history_uses_its_own_prompt_options_and_key(
    client, monkeypatch
):
    url, old = await old_quiz(client, monkeypatch)
    batch = {**old["draft"], "sheet": "A,D,B,C,C", "confirm_submission": True}
    initial = (await client.post(url + "/submissions", json=batch)).json()
    await client.patch(url, json={"study_mode": "learn_then_test"})
    await import_conflict(client, url)
    await client.patch(url, json={"active_convention": "tail"})
    await open_quiz(client)
    restarted = (await client.patch(url, json={"restart_batch": batch["batch_token"]})).json()
    repeat = {**batch, "batch_token": restarted["draft"]["batch_token"], "sheet": "A,跳,跳,C,C"}
    result = (await client.post(url + "/submissions", json=repeat)).json()
    assert result["summary"]["mastery"]["循环队列判空"] == "conflict_suspended"
    assert result["summary"]["mastery"]["循环队列判满"] == "conflict_suspended"
    empty, full = result["previous"][1:3]
    assert empty["attempt"] == initial["attempts"][1]
    assert full["attempt"] == initial["attempts"][2]
    assert empty["feedback"] is None and full["feedback"] is None
    assert empty["options"][3] == "rear = front + 1"
    assert full["options"][1] == "rear = N − 1"
    assert empty["prompt"] == old["questions"][1]["prompt"]
    assert restarted["questions"][1]["options"][3] == "(rear + 1) mod N = front"
    assert restarted["questions"][2]["options"][1] == "(rear + 2) mod N = front"
    restored = (await client.patch(url, json={"active_convention": "next_slot"})).json()["result"]
    assert restored["previous"][1]["feedback"]["correct"] is False
    assert restored["previous"][2]["feedback"]["correct"] is False
    assert restored["summary"]["mastery"]["循环队列判空"] == "needs_remediation"


async def test_corrections_from_an_old_option_set_do_not_relabel_a_new_option(client, monkeypatch):
    url, old = await old_quiz(client, monkeypatch)
    batch = {**old["draft"], "sheet": "A,D,B,C,C", "confirm_submission": True}
    await client.post(url + "/submissions", json=batch)
    dispute = {"batch_token": batch["batch_token"], "question_id": "queue-empty", "disputed": True}
    await client.patch(url, json=dispute)
    corrected = {**dispute, "disputed": False, "corrected_answer": "D"}
    assert (await client.patch(url, json=corrected)).json()["result"]["feedback"][1]["correct"]
    restarted = (await client.patch(url, json={"restart_batch": batch["batch_token"]})).json()
    repeat = {**batch, "batch_token": restarted["draft"]["batch_token"]}
    result = (await client.post(url + "/submissions", json=repeat)).json()
    assert result["previous"][1]["feedback"]["corrections"] == ["B", "D"]
    assert result["feedback"][1]["corrections"] == []
    assert result["feedback"][1]["answer"] == "B"
    assert result["attempts"][1]["correct"] is False


async def test_t05_conflict_withholds_grades_and_sources_until_the_proper_stage(client):
    sample = (await client.get("/api/spaces")).json()[0]["id"]
    url = f"/api/spaces/{sample}"
    await import_conflict(client, url)
    conflict = (await client.get(url)).json()["conflict"]
    assert conflict["tail"]["passage"] == "rear 指向队尾元素。"
    assert conflict["next_slot"]["passage"] == "rear 指向下一空位。"
    assert conflict["active"] is None
    _, quiz = await open_quiz(client)
    assert quiz["conflict"] is None and "P0" not in str(quiz)
    batch = {**quiz["draft"], "sheet": "A,D,B,B,C", "confirm_submission": True}
    result = (await client.post(url + "/submissions", json=batch)).json()
    assert result["conflict"] == conflict
    assert result["summary"]["counts"] == {"right": 1, "wrong": 1}
    assert result["summary"]["queue"] == ["共享栈"]
    assert result["summary"]["mastery"]["循环队列长度"] == "conflict_suspended"
    assert [a["correct"] for a in result["attempts"]] == [True, None, None, False, None]
    assert [i for i, answer in enumerate(result["feedback"]) if answer is None] == [1, 2, 4]
    assert result["diagram"] is None
    assert (await client.get(url)).json()["result"] == result


async def test_t05_switching_convention_regrades_only_queue_items_and_preserves_raw_history(client):
    sample = (await client.get("/api/spaces")).json()[0]["id"]
    url = f"/api/spaces/{sample}"
    await import_conflict(client, url)
    _, quiz = await open_quiz(client)
    choose = {"active_convention": "tail"}
    assert (await client.patch(url, json=choose)).status_code == 409
    batch = {**quiz["draft"], "sheet": "A,D,B,B,C?", "confirm_submission": True}
    raw = (await client.post(url + "/submissions", json=batch)).json()
    tail = (await client.patch(url, json=choose)).json()
    result = tail["result"]
    assert result["conflict"]["active"] == "tail"
    assert result["attempts"] == raw["attempts"]
    assert result["summary"]["counts"] == {"right": 4, "wrong": 1}
    assert result["summary"]["queue"] == ["共享栈", "循环队列长度"]
    assert [f["answer"] for f in result["feedback"]] == ["A", "D", "B", "C", "C"]
    assert [f["correct"] for f in result["feedback"]] == [True, True, True, False, True]
    assert tail["questions"][1]["options"][3] == "(rear + 1) mod N = front"
    assert tail["questions"][2]["options"][1] == "(rear + 2) mod N = front"
    assert "指向队尾元素" in tail["questions"][4]["prompt"]
    assert "6、7、0、1" in result["feedback"][4]["explanation"]
    assert result["feedback"][4]["citation"]["document"] == "教材"
    assert result["diagram"]["path"] == [6, 7, 0, 1]
    assert (await client.post(url + "/submissions", json=batch)).json() == result
    assert (await client.get(url)).json() == tail
    assert (await client.patch(url, json={"active_convention": "other"})).status_code == 422
    changed = (await client.patch(url, json={"active_convention": "next_slot"})).json()["result"]
    assert changed["attempts"] == raw["attempts"]
    assert [f["answer"] for f in changed["feedback"]] == ["A", "B", "D", "C", "B"]
    assert changed["summary"]["counts"] == {"right": 1, "wrong": 4}
    assert changed["summary"]["queue"] == ["循环队列判空", "循环队列判满", "共享栈", "循环队列长度"]
    assert changed["feedback"][3] == result["feedback"][3] == raw["feedback"][3]


async def test_t05_dispute_and_withdrawal_replay_one_attempt_without_losing_the_sheet(
    client, database_url
):
    url, quiz = await open_quiz(client)
    batch = {**quiz["draft"], "sheet": "B,B,D,C,B", "confirm_submission": True}
    original = (await client.post(url + "/submissions", json=batch)).json()
    dispute = {"batch_token": batch["batch_token"], "question_id": "stack-order", "disputed": True}
    held = (await client.patch(url, json=dispute)).json()["result"]
    assert held["attempts"] == original["attempts"]
    assert held["feedback"][0]["disputed"] is True
    assert held["feedback"][0]["correct"] is None
    assert held["summary"]["counts"] == {"right": 4}
    assert held["summary"]["queue"] == []
    assert held["summary"]["retest"]["total"] == 0
    assert (await client.patch(url, json=dispute)).json()["result"] == held
    assert (await client.post(url + "/submissions", json=batch)).json() == held
    app = create_app(database_url)
    async with (
        app.router.lifespan_context(app),
        AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as http,
    ):
        assert (await http.get(url)).json()["result"] == held
        withdrawal = {**dispute, "disputed": False}
        assert (await http.patch(url, json=withdrawal)).json()["result"] == original


async def test_disputed_key_correction_is_a_separate_record_for_the_same_question_and_convention(
    client,
):
    sample = (await client.get("/api/spaces")).json()[0]["id"]
    url = f"/api/spaces/{sample}"
    await import_conflict(client, url)
    await client.patch(url, json={"active_convention": "next_slot"})
    _, quiz = await open_quiz(client)
    batch = {**quiz["draft"], "sheet": "A,B,D,C,D?", "confirm_submission": True}
    original = (await client.post(url + "/submissions", json=batch)).json()
    dispute = {"batch_token": batch["batch_token"], "question_id": "queue-length", "disputed": True}
    resolve = {**dispute, "disputed": False, "corrected_answer": "D"}
    assert (await client.patch(url, json=resolve)).status_code == 409
    assert (await client.patch(url, json=dispute)).status_code == 200
    for rejected in [{"corrected_answer": "E"}, {"corrected_answer": "×"}, {"disputed": True}]:
        assert (await client.patch(url, json={**resolve, **rejected})).status_code == 422
    corrected = (await client.patch(url, json=resolve)).json()["result"]
    assert corrected["attempts"] == original["attempts"]
    assert corrected["attempts"][4]["correct"] is False
    assert corrected["feedback"][4]["correct"] is True
    assert corrected["feedback"][4]["answer"] == "D"
    assert corrected["feedback"][4]["corrections"] == ["B", "D"]
    assert " = 3" not in corrected["feedback"][4]["explanation"]
    assert corrected["summary"]["counts"] == {"right": 5}
    assert corrected["summary"]["mastery"]["循环队列长度"] == "needs_verification"
    assert (await client.patch(url, json=resolve)).json()["result"] == corrected
    tail = (await client.patch(url, json={"active_convention": "tail"})).json()["result"]
    assert tail["feedback"][4]["answer"] == "C"
    assert tail["feedback"][4]["corrections"] == []
    restored = (await client.patch(url, json={"active_convention": "next_slot"})).json()["result"]
    assert restored == corrected
    restarted = (await client.patch(url, json={"restart_batch": batch["batch_token"]})).json()
    repeat = {**batch, "batch_token": restarted["draft"]["batch_token"]}
    result = (await client.post(url + "/submissions", json=repeat)).json()
    assert result["attempts"][4]["correct"] is True
    assert result["summary"]["counts"] == {"right": 5}


async def test_only_graded_attempts_in_this_space_can_be_disputed_even_after_restarting(client):
    url, quiz = await open_quiz(client)
    batch = {
        **quiz["draft"],
        "sheet": "B,?,跳,,C",
        "confirm_submission": True,
        "confirm_blanks": True,
    }
    dispute = {"batch_token": batch["batch_token"], "question_id": "stack-order", "disputed": True}
    assert (await client.patch(url, json=dispute)).status_code == 409
    first = (await client.post(url + "/submissions", json=batch)).json()
    other = (
        await client.post("/api/spaces", json={"subject": "408", "chapter": "栈与队列"})
    ).json()
    assert (await client.patch("/api/spaces/" + other["id"], json=dispute)).status_code == 409
    for question in ("queue-empty", "queue-full", "shared-stack", "unknown"):
        assert (
            await client.patch(url, json={**dispute, "question_id": question})
        ).status_code == 409
    assert (await client.patch(url, json={**dispute, "disputed": 1})).status_code == 422
    assert (await client.get(url)).json()["result"] == first
    repeat = (await client.patch(url, json={"restart_batch": batch["batch_token"]})).json()
    assert repeat["result"] is None
    later = {**batch, "batch_token": repeat["draft"]["batch_token"], "sheet": "跳,B,D,C,B"}
    second = (await client.post(url + "/submissions", json=later)).json()
    assert second["summary"]["mastery"]["栈的先进后出"] == "needs_remediation"
    held = (await client.patch(url, json=dispute)).json()["result"]
    assert held["summary"]["mastery"]["栈的先进后出"] == "conflict_suspended"
    assert held["summary"]["counts"] == second["summary"]["counts"]
    assert held["previous"][0]["attempt"] == first["attempts"][0]
    assert held["previous"][0]["feedback"]["disputed"] is True
    assert held["feedback"][0]["disputed"] is False
    resolved = {**dispute, "disputed": False, "corrected_answer": "B"}
    result = (await client.patch(url, json=resolved)).json()["result"]
    assert result["previous"][0]["feedback"]["correct"] is True
    assert result["summary"]["mastery"]["栈的先进后出"] == "verified_once"


async def test_active_convention_updates_lessons_steps_and_grades_until_a_source_disappears(client):
    sample = (await client.get("/api/spaces")).json()[0]["id"]
    url = f"/api/spaces/{sample}"
    _, quiz = await open_quiz(client)
    batch = {**quiz["draft"], "sheet": "A,B,D,C,B", "confirm_submission": True}
    original = (await client.post(url + "/submissions", json=batch)).json()
    await client.patch(url, json={"study_mode": "learn_then_test"})
    document = await import_conflict(client, url)
    paused = (await client.patch(url, json={"study_mode": "direct_test"})).json()["result"]
    assert paused["summary"]["counts"] == {"right": 2}
    assert paused["attempts"] == original["attempts"]
    await client.patch(url, json={"study_mode": "learn_then_test"})
    await client.patch(url, json={"position": 2})
    lesson = (await client.patch(url, json={"active_convention": "tail"})).json()
    assert lesson["cards"][2]["formula"] == "(rear − front + 1 + N) mod N"
    assert lesson["cards"][3]["formula"] == "(rear + 2) mod N = front"
    assert all(card["citation"]["document"] == "教材" for card in lesson["cards"][1:])
    assert lesson["diagram"]["path"] == [6, 7, 0, 1]
    step = await client.get(url + "/steps/2")
    assert "6、7、0、1" in json.loads(step.text.split("data: ", 1)[1])
    tail = (await client.patch(url, json={"study_mode": "direct_test"})).json()["result"]
    assert tail["summary"]["counts"] == {"right": 2, "wrong": 3}
    restart = (await client.patch(url, json={"restart_batch": batch["batch_token"]})).json()
    assert "指向队尾元素" in restart["questions"][4]["prompt"]
    assert "P0" not in str(restart)
    repeat = {**batch, "batch_token": restart["draft"]["batch_token"], "sheet": "A,D,B,C,C"}
    result = (await client.post(url + "/submissions", json=repeat)).json()
    assert all(a["correct"] for a in result["attempts"])
    assert (await client.delete(f"{url}/documents/{document}")).status_code == 204
    restored = (await client.get(url)).json()
    assert restored["result"]["conflict"] is None and "P0" not in str(restored)
    assert restored["result"]["summary"]["counts"] == {"right": 2, "wrong": 3}
    assert restored["result"]["attempts"] == result["attempts"]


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
