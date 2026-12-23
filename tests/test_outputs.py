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
