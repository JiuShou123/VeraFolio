from conftest import workbench_client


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
