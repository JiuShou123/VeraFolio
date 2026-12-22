from conftest import workbench_client


async def test_interrupted_quiz_resumes_its_own_batch_once_after_restart(database_url):
    async with workbench_client(database_url) as client:
        url = "/api/spaces/" + (await client.get("/api/spaces")).json()[0]["id"]
        quiz = (await client.patch(url, json={"study_mode": "direct_test"})).json()
        saved = await client.put(url + "/draft", json={**quiz["draft"], "sheet": "A,B?, ?,跳,D"})
        draft = saved.json()
    async with workbench_client(database_url) as client:
        state = (await client.get(url)).json()
        assert state["quiz_pending"] and state["draft"] == draft
        batch = {**draft, "confirm_submission": True}
        result = (await client.post(url + "/submissions", json=batch)).json()
        assert len(result["attempts"]) == 5
        assert not (await client.get(url)).json()["quiz_pending"]
        assert (await client.post(url + "/submissions", json=batch)).json() == result
