import pytest


@pytest.fixture
async def personal(client):
    created = (await client.post("/api/spaces", json={"subject": "数学", "chapter": "数列"})).json()
    url = "/api/spaces/" + created["id"]
    source = {"name": "课堂笔记", "text": "数列\n后一项减前一项为公差。\n\n等比关系用除法。"}
    doc = (await client.post(url + "/documents", json=source)).json()
    draft = {"chapter": "数列", "topics": ["公差", "公比"], "excluded_pages": []}
    assert (await client.patch(url + "/documents/" + doc["id"], json=draft)).status_code == 204
    item = {
        "document_id": doc["id"],
        "page": 1,
        "topic": "公差",
        "prompt": "等差数列前两项为 3 和 5，公差是多少？",
        "options": ["1", "2", "3", "4"],
        "answer": "B",
        "confirm": True,
    }
    return url, item


async def test_personal_rear_definition_after_preview_cutoff_requires_a_compatible_convention(
    client, personal
):
    url, other = personal
    doc = await client.post(
        url + "/documents",
        json={"name": "甲", "text": "数列\n" + "引言" * 250 + "。rear 指向队尾元素。"},
    )
    source = doc.json()["id"]
    await client.patch(
        url + "/documents/" + source,
        json={"chapter": "数列", "topics": ["队尾"], "excluded_pages": []},
    )
    await client.post(
        url + "/documents", json={"name": "乙", "text": "数列\nrear 指向下一写入位。"}
    )
    item = dict(
        other,
        document_id=source,
        topic="队尾",
        prompt="根据本页定义，rear 是否指向队尾元素？",
        options=["√", "×"],
        answer="√",
    )
    for question in [item, other]:
        assert (await client.post(url + "/questions", json=question)).status_code == 201
    quiz = (await client.patch(url, json={"study_mode": "direct_test"})).json()
    batch = {**quiz["draft"], "sheet": "√,B", "confirm_submission": True}
    result = (await client.post(url + "/submissions", json=batch)).json()
    assert result["summary"]["counts"] == {"right": 1}
    assert result["summary"]["mastery"]["队尾"] == "conflict_suspended"
    assert result["feedback"][0] is None
    wrong = (await client.patch(url, json={"active_convention": "next_slot"})).json()["result"]
    assert wrong["feedback"][0] is None and wrong["summary"]["counts"] == {"right": 1}
    right = (await client.patch(url, json={"active_convention": "tail"})).json()["result"]
    assert right["summary"]["counts"] == {"right": 2}
    assert right["feedback"][0]["correct"] and right["attempts"] == result["attempts"]
    reverted = (await client.patch(url, json={"active_convention": "next_slot"})).json()["result"]
    assert reverted["summary"] == wrong["summary"] and reverted["feedback"] == wrong["feedback"]


async def test_confirmed_personal_items_use_the_edited_topics_and_citations_for_batch_replay(
    client, personal
):
    url, choice = personal
    judgement = dict(
        choice,
        page=2,
        topic="公比",
        prompt="公比用相邻两项相减求得。",
        options=["√", "×"],
        answer="×",
    )
    for item in [choice, judgement]:
        saved = await client.post(url + "/questions", json=item)
        assert saved.status_code == 201
    reading = (await client.get(url)).json()
    assert not reading["reading_only"] and not reading["draft"]
    assert reading["cards"][0]["topics"] == ["公差", "公比"]
    quiz = (await client.patch(url, json={"study_mode": "direct_test"})).json()
    assert not quiz["cards"] and quiz["quiz_pending"]
    assert [q["prompt"] for q in quiz["questions"]] == [choice["prompt"], judgement["prompt"]]
    assert all("answer" not in q and "citation" not in q for q in quiz["questions"])
    batch = {**quiz["draft"], "sheet": "B,√", "confirm_submission": True}
    result = (await client.post(url + "/submissions", json=batch)).json()
    assert result["summary"]["counts"] == {"right": 1, "wrong": 1}
    assert result["summary"]["mastery"] == {
        "公差": "needs_verification",
        "公比": "needs_remediation",
    }
    assert result["summary"]["queue"] == ["公比", "公差"]
    assert not result["summary"]["evidence"] and result["summary"]["retest"]["missing"] == 2
    assert [f["citation"]["page"] for f in result["feedback"]] == [1, 2]
    assert all(a["verification_status"] == "user_confirmed" for a in result["attempts"])
    assert (await client.post(url + "/submissions", json=batch)).json() == result
    assert (await client.get(url)).json()["result"] == result
    item = {"question_id": quiz["questions"][1]["id"], "batch_token": batch["batch_token"]}
    held = (await client.patch(url, json={**item, "disputed": True})).json()
    assert held["result"]["summary"]["counts"] == {"right": 1}
    change = {**item, "disputed": False, "corrected_answer": "√"}
    changed = (await client.patch(url, json=change)).json()
    assert changed["result"]["summary"]["counts"] == {"right": 2}
    assert changed["result"]["attempts"] == result["attempts"]
    retry = (await client.patch(url, json={"restart_batch": batch["batch_token"]})).json()
    assert retry["questions"] == quiz["questions"]


async def test_import_rejects_unknown_sources_topics_and_unconfirmed_or_ambiguous_keys(
    client, personal
):
    url, item = personal
    other = (await client.post("/api/spaces", json={"subject": "数学二", "chapter": "数列"})).json()
    assert (
        await client.post("/api/spaces/" + other["id"] + "/questions", json=item)
    ).status_code == 409
    for wrong in [
        {"confirm": False},
        {"confirm": 1},
        {"page": 0},
        {"answer": "√"},
        {"options": ["x", "x", "y", "z"]},
        {"options": ["√", "×"]},
        {"prompt": " "},
    ]:
        assert (await client.post(url + "/questions", json={**item, **wrong})).status_code == 422
    for wrong in [{"topic": "范围外"}, {"page": 9}]:
        assert (await client.post(url + "/questions", json={**item, **wrong})).status_code == 409
    assert (await client.post(url + "/questions", json=item)).status_code == 201
    assert (await client.post(url + "/questions", json=item)).status_code == 409
    quiz = (await client.patch(url, json={"study_mode": "direct_test"})).json()
    assert len(quiz["questions"]) == 1
    assert (await client.post(url + "/questions", json=item)).status_code == 409
    paused = (await client.patch(url, json={"study_mode": "learn_then_test"})).json()
    assert "公差" not in str(paused)
    assert (await client.post(url + "/questions", json=item)).status_code == 409


async def test_exclusion_and_deletion_remove_dependent_items_and_keep_other_unsubmitted_choices(
    client, personal
):
    url, item = personal
    second = dict(
        item, page=2, topic="公比", prompt="相邻两项的商为公比。", options=["√", "×"], answer="√"
    )
    for q in [item, second]:
        await client.post(url + "/questions", json=q)
    quiz = (await client.patch(url, json={"study_mode": "direct_test"})).json()
    saved = (await client.put(url + "/draft", json={**quiz["draft"], "sheet": "A,√?"})).json()
    await client.patch(url, json={"study_mode": "learn_then_test"})
    path = url + "/documents/" + item["document_id"]
    scope = {"chapter": "数列", "topics": ["公差", "公比"], "excluded_pages": [1]}
    assert (await client.patch(path, json=scope)).status_code == 204
    assert (await client.post(url + "/questions", json=item)).status_code == 409
    restored = (await client.patch(url, json={"study_mode": "direct_test"})).json()
    assert [q["prompt"] for q in restored["questions"]] == [second["prompt"]]
    assert restored["draft"]["sheet"] == "√?"
    expired = await client.post(url + "/submissions", json={**saved, "confirm_submission": True})
    assert expired.status_code == 409
    batch = {**restored["draft"], "confirm_submission": True}
    assert (await client.post(url + "/submissions", json=batch)).json()["summary"]["counts"] == {
        "right": 1
    }
    assert (await client.delete(path)).status_code == 204
    assert second["prompt"] not in (await client.get(url)).text
    await client.patch(url, json={"study_mode": "learn_then_test"})
    new = (
        await client.post(url + "/documents", json={"name": "新讲义", "text": "数列\n公差"})
    ).json()
    await client.post(url + "/questions", json={**item, "document_id": new["id"]})
    quiz = (await client.patch(url, json={"study_mode": "direct_test"})).json()
    result = await client.post(
        url + "/submissions", json={**quiz["draft"], "sheet": "A", "confirm_submission": True}
    )
    assert result.status_code == 200 and second["prompt"] not in result.text
    assert result.json()["deleted_source_topics"] == ["公比"]


async def test_paused_personal_quiz_can_exclude_a_page_without_revealing_or_replacing_topics(
    client, personal
):
    url, first = personal
    second = dict(first, topic="公比", page=2, prompt="等比数列 2、4、8 的公比是多少？")
    for item in [first, second]:
        await client.post(url + "/questions", json=item)
    quiz = (await client.patch(url, json={"study_mode": "direct_test"})).json()
    paused = (await client.patch(url, json={"study_mode": "learn_then_test"})).json()
    assert "公差" not in str(paused) and "公比" not in str(paused)
    ids = [q["id"] for q in quiz["questions"]]
    assert paused["paused_quiz"] == {
        "batch_token": quiz["draft"]["batch_token"],
        "pages": {qid: [first["document_id"], i] for i, qid in enumerate(ids, 1)},
    }
    path = url + "/documents/" + first["document_id"]
    assert (await client.patch(path, json={"excluded_pages": [1]})).status_code == 204
    updated = (await client.get(url)).json()["paused_quiz"]
    assert list(updated["pages"]) == ids[1:]
    assert updated["batch_token"] != quiz["draft"]["batch_token"]
    restored = (await client.patch(url, json={"study_mode": "direct_test"})).json()
    assert restored["questions"] == quiz["questions"][1:]
    batch = {**restored["draft"], "sheet": "B", "confirm_submission": True}
    assert (await client.post(url + "/submissions", json=batch)).status_code == 200
    assert (await client.get(path.rsplit("/", 1)[0])).json()[0]["topics"] == ["公差", "公比"]


async def test_personal_single_practice_and_sprints_use_only_the_imported_question_pool(
    client, personal
):
    url, item = personal
    q = dict(
        item, page=2, topic="公比", prompt="公比是相邻两项的商。", options=["√", "×"], answer="√"
    )
    await client.post(url + "/questions", json=q)
    await client.post(url + "/questions", json=item)
    single = (await client.patch(url, json={"study_mode": "practice_one_by_one"})).json()
    assert single["practice"] and single["practice"]["prompt"] == q["prompt"]
    assert single["practice"]["provenance"] == "imported"
    action = {"practice_token": single["practice"]["batch_token"]}
    assert (await client.patch(url, json={**action, "selection": "√?"})).status_code == 200
    assert (await client.patch(url, json={**action, "selection": "D"})).status_code == 422
    answered = (await client.patch(url, json={**action, "response": "√?"})).json()
    assert answered["practice"]["attempt"]["correct"] and answered["result"] is None
    plan = (await client.post(url + "/sprint", json={"minutes": 10})).json()
    assert [entry["topic"] for entry in plan["covered"]] == ["公差"]
    entered = (await client.patch(url, json={"start_sprint": {"minutes": 10}})).json()
    assert entered["practice"]["prompt"] == item["prompt"]
    await client.patch(url, json={"end_sprint": True})
    quiz = (await client.patch(url, json={"study_mode": "direct_test"})).json()
    assert len(quiz["questions"]) == 2
    switched = (await client.patch(url, json={"study_mode": "practice_one_by_one"})).json()
    assert "公比是相邻两项的商" not in str(switched) and not switched.get("practice")
    assert not (await client.post(url + "/sprint", json={"minutes": 10})).json().get("covered")


async def test_active_imports_follow_scope_edits_without_stranding_the_unsubmitted_sheet(
    client, personal
):
    url, item = personal
    other = (
        await client.post(url + "/documents", json={"name": "课本", "text": "函数\n单调性"})
    ).json()
    coverage = {"数学": ["数列", "函数"]}
    await client.patch(url, json={"coverage": coverage})
    also = dict(item, topic="单调性", document_id=other["id"], prompt="一次函数的斜率是多少？")
    await client.post(url + "/questions", json=item)
    await client.post(url + "/questions", json=also)
    quiz = (await client.patch(url, json={"study_mode": "direct_test"})).json()
    draft = (await client.put(url + "/draft", json={**quiz["draft"], "sheet": "A,B"})).json()
    await client.patch(url, json={"study_mode": "learn_then_test"})
    shrink = {"coverage": {"数学": ["数列"]}}
    assert (await client.patch(url, json=shrink)).status_code == 409
    revise = {"chapter": "函数", "topics": ["奇偶性"], "excluded_pages": []}
    assert (await client.patch(url + "/documents/" + other["id"], json=revise)).status_code == 409
    assert (await client.patch(url, json={"study_mode": "direct_test"})).json()["draft"] == draft
    result = await client.post(url + "/submissions", json={**draft, "confirm_submission": True})
    assert result.status_code == 200
    await client.patch(url, json={"study_mode": "learn_then_test"})
    assert (await client.patch(url, json=shrink)).status_code == 200
    current = (await client.patch(url, json={"study_mode": "direct_test"})).json()
    assert [q["prompt"] for q in current["questions"]] == [item["prompt"]]
    assert current["quiz_pending"] and current["draft"]["sheet"] == ""
