async def test_summary_keeps_widget_fences_and_source_offsets_across_upgrades(client):
    response = await client.post("/api/spaces", json={"subject": "物理", "chapter": "速度"})
    space = "/api/spaces/" + response.json()["id"]
    pages = [f"```{prefix}-html\n<button>重置</button>\n```" for prefix in ("verafolio", "openmind")]
    text = "\n\n".join("🛰️。\n" + page for page in pages)
    doc = await client.post(space + "/documents", json={"name": "讲义", "text": text})
    change = {"chapter": "速度", "topics": ["速度"], "excluded_pages": []}
    assert (await client.patch(space + "/documents/" + doc.json()["id"], json=change)).status_code == 204
    url = space + "/study"
    outline = (await client.get(url)).json()["outline"]
    result = await client.put(url, json={"outline": outline})
    assert result.status_code == 200, result.text
    for section, page in zip(result.json()["sections"], pages, strict=True):
        assert section["blocks"][-1] == {"kind": "widget", "start": 4, "text": page}


async def material(client):
    response = await client.post("/api/spaces", json={"subject": "物理", "chapter": "运动"})
    url = "/api/spaces/" + response.json()["id"]
    text = "定义：速度是位移随时间的变化率。约定：向东为正。公式 v=s/t。注意 t 不能为零。"
    doc = await client.post(url + "/documents", json={"name": "讲义", "text": text + "\n\n第二页。"})
    id = doc.json()["id"]
    change = {"chapter": "运动", "topics": ["速度"], "excluded_pages": []}
    assert (await client.patch(url + "/documents/" + id, json=change)).status_code == 204
    return url, id


async def test_summary_requires_current_outline_and_withdraws_only_affected_claims(client):
    space, doc = await material(client)
    url = space + "/study"
    preview = await client.get(url)
    assert preview.status_code == 200
    assert preview.headers["cache-control"] == "no-store"
    first, second = preview.json()["outline"]
    assert preview.json()["sections"] == []
    first["title"] = "速度和方向"
    assert (await client.put(url, json={"outline": [first, first]})).status_code == 422
    changed = {**first, "fingerprint": "0" * 64}
    assert (await client.put(url, json={"outline": [changed]})).status_code == 409
    result = await client.put(url, json={"outline": [second, first]})
    other, section = result.json()["sections"]
    assert section["title"] == "速度和方向"
    assert section["citation"]["document_id"] == doc
    assert section["citation"]["page"] == 1
    assert [b["kind"] for b in section["blocks"]] == ["definition", "convention", "formula", "pitfall"]
    for block in section["blocks"]:
        assert section["citation"]["page_text"].startswith(block["text"], block["start"])
    assert (await client.patch(space + "/documents/" + doc, json={"excluded_pages": [1]})).status_code == 204
    current = (await client.get(url)).json()
    assert current["outline"] == [second]
    assert current["sections"][0] == other
    assert current["sections"][1]["stale"]
    assert "v=s/t" not in str(current)
    assert (await client.put(url, json={"outline": [first]})).status_code == 409
    refreshed = await client.patch(url, json={"id": section["id"]})
    assert refreshed.json()["sections"] == [other]
    await client.delete(space + "/documents/" + doc)
    assert not (await client.get(url)).json()["sections"]


async def test_selection_thread_previews_only_the_quote_and_does_not_take_main_consent(database_url):
    from conftest import events, workbench_client
    from verafolio.tutor import DeterministicFakeLLM

    llm = DeterministicFakeLLM()
    async with workbench_client(database_url, llm=llm) as client:
        space, document = await material(client)
        main = await client.post(space + "/tutor/preview", json={"query": "速度"})
        assert main.status_code == 200
        unit = (await client.get(space + "/study")).json()["outline"][0]
        del unit["title"]
        text = (await client.get(space)).json()["cards"][0]["body"]
        anchor = dict(unit, field="source", start=text.index("v=s/t"), quote="v=s/t")
        url = space + "/study/selection"
        assert (await client.post(url, json={"anchor": dict(anchor, start=0)})).status_code == 409
        payload = {"anchor": anchor, "query": "时间可以为零吗？"}
        local = await client.post(url, json=payload)
        assert local.json()["turns"][0]["answer"] == "注意 t 不能为零。"
        saved = await client.post(url, json={"anchor": anchor, "flashcard": True})
        assert saved.json()["saved"]
        preview = await client.post(url, json={**payload, "preview": True})
        consent = preview.json()["preview"]
        assert consent["quote"] == "v=s/t"
        assert "向东" not in preview.text
        assert "verafolio-test" == consent["model"]
        confirm = {**payload, "consent": consent}
        changed = await client.post(url, json={**confirm, "query": "无关"})
        assert changed.status_code == 409
        generated = await client.post(url, json=confirm)
        assert generated.json()["turns"][-1]["answer"] == "根据原文，v=s/t"
        assert (await client.post(url, json=confirm)).status_code == 409
        assert len((await client.post(url, json={"anchor": anchor})).json()["turns"]) == 2
        result = await client.post(space + "/tutor/stream", json={"token": main.json()["token"], "confirm": True})
        assert events(result)[-1][0] == "done"
        preview = await client.post(url, json={**payload, "preview": True})
        revoked = {**payload, "consent": preview.json()["preview"]}
        await client.delete(space + "/tutor/consent")
        assert (await client.post(url, json=revoked)).status_code == 409
        preview = await client.post(url, json={**payload, "preview": True})
        interrupted = {**payload, "consent": preview.json()["preview"]}
        llm.fail_once = True
        assert (await client.post(url, json=interrupted)).status_code == 502
        assert (await client.post(url, json=interrupted)).status_code == 409
        assert len((await client.post(url, json={"anchor": anchor})).json()["turns"]) == 2
        await client.patch(space + "/documents/" + document, json={"excluded_pages": [1]})
        assert (await client.post(url, json=confirm)).status_code == 409
