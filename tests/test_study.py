async def test_summary_quotes_prose_after_markdown_headings_and_keeps_prior_edits(client):
    space = (await client.post("/api/spaces", json={"subject": "数学", "chapter": "面积"})).json()
    url = "/api/spaces/" + space["id"]
    title = "# 🧭 交互图示"
    sentence = "在讲义或辅导回答中用以下代码块嵌入图示。"
    formula = "公式 S = a²。"
    body = title + "\r\n\r\n" + sentence + "下一句。\r\n## 公式\r\n" + formula
    widget = "```verafolio-html\n<button>重置</button>\n```"
    text = body + "\n\n## 面积变化\n\n" + widget + "\n\n# 附录"
    doc = (await client.post(url + "/documents", json={"name": "讲义.md", "text": text})).json()
    scope = {"chapter": "面积", "topics": ["图示"], "excluded_pages": []}
    assert (await client.patch(url + "/documents/" + doc["id"], json=scope)).is_success
    study = url + "/study"
    outline = (await client.get(study)).json()["outline"]
    first, second, last = (await client.put(study, json={"outline": outline})).json()["sections"]
    assert first["citation"]["document_id"] == doc["id"]
    assert first["citation"]["page_text"] == body
    assert first["blocks"] == [
        {"kind": "excerpt", "start": body.index(sentence), "text": sentence},
        {"kind": "formula", "start": body.index(formula), "text": formula},
    ]
    assert second["blocks"] == [{"kind": "widget", "start": len("## 面积变化\n\n"), "text": widget}]
    assert last["blocks"] == [{"kind": "excerpt", "start": 0, "text": "# 附录"}]
    edit = {"id": first["id"], "fingerprint": first["fingerprint"], "start": 0,
            "before": title, "after": "我给旧标题写的笔记"}
    assert (await client.patch(study, json=edit)).is_success
    assert (await client.patch(study, json=edit)).status_code == 409
    current = (await client.put(study, json={"outline": outline})).json()["sections"][0]
    assert current["blocks"] == [
        {"kind": "excerpt", "start": 0, "text": title, "note": edit["after"]}, *first["blocks"]
    ]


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
    from fake_llm import DeterministicFakeLLM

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
        note = "时间的单位是秒。" * 99
        proposal = dict(payload, note=note)
        preview = (await client.post(url, json=dict(proposal, preview=True))).json()["preview"]
        assert preview["note"] == note
        assert (await client.post(url, json=dict(payload, consent=preview, note="改过"))).status_code == 409
        assert (await client.post(url, json=dict(proposal, consent=preview))).status_code == 200
        await client.patch(space + "/documents/" + document, json={"excluded_pages": [1]})
        assert (await client.post(url, json=confirm)).status_code == 409


async def test_insight_is_bound_to_one_consent_and_bad_replies_leave_the_previous_diagram(database_url):
    import json

    from conftest import workbench_client
    from fake_llm import DeterministicFakeLLM

    class Model(DeterministicFakeLLM):
        calls = 0

        async def stream(self, question, passages, model, manifest):
            self.calls += 1
            assert len(passages) == 1 and "v=s/t" in passages[0]
            yield json.dumps(content)

    llm = Model()
    content = {"summary": "速度", "steps": [
        {"label": "起点", "nodes": ["0", "1"], "focus": 0, "detail": "出发"},
        {"label": "终点", "nodes": ["0", "1"], "focus": 1, "detail": "抵达"},
    ]}
    async with workbench_client(database_url, llm=llm) as client:
        space, document = await material(client)
        source = (await client.get(space)).json()["cards"][0]["citation"]
        outline = (await client.get(space + "/study")).json()["outline"][0]
        del outline["title"]
        anchor = dict(outline, field="source", start=0, quote=source["page_text"])
        url = space + "/study/selection"
        read = {"anchor": anchor, "topic_index": 0}
        assert (await client.post(url, json=read)).json() == {"content": None}
        draft = dict(read, query="Explain the motion")
        consent = (await client.post(url, json=dict(draft, preview=True))).json()["preview"]
        assert llm.calls == 0 and consent["quote"] == anchor["quote"]
        submit = dict(draft, consent=consent)
        assert (await client.post(url, json=dict(submit, topic_index=1))).status_code == 409
        assert (await client.post(url, json=submit)).json() == {"content": content}
        assert (await client.post(url, json=submit)).status_code == 409
        assert (await client.post(url, json={"anchor": anchor})).json()["turns"] == []
        content["steps"][1]["focus"] = 2
        submit["consent"] = (await client.post(url, json=dict(draft, preview=True))).json()["preview"]
        assert (await client.post(url, json=submit)).status_code == 502
        assert (await client.post(url, json=submit)).status_code == 409
        assert (await client.post(url, json=read)).json()["content"]["steps"][1]["focus"] == 1
        assert llm.calls == 2
        await client.patch(space + "/documents/" + document, json={"excluded_pages": [1]})
        assert (await client.post(url, json=read)).status_code == 409


async def test_sample_selection_matches_only_the_current_page_in_either_language(client):
    url = "/api/spaces/00000000-0000-4000-8000-000000000408/study"
    unit = (await client.get(url)).json()["outline"][0]
    del unit["title"]
    anchor = dict(unit, field="body", start=2, quote="stack adds")
    for invalid in (dict(anchor, start=3), dict(anchor, fingerprint="0" * 64), dict(anchor, field="source")):
        assert (await client.post(url + "/selection", json={"anchor": invalid})).status_code == 409
    saved = await client.post(url + "/selection", json={"anchor": anchor, "flashcard": True, "query": "stack"})
    assert saved.status_code == 200
    assert "A stack" in saved.json()["turns"][0]["answer"]
    assert (await client.get(url + "/deck")).json()[0]["back"] == "stack adds"
    other, _ = await material(client)
    unit = (await client.get(other + "/study")).json()["outline"][0]
    del unit["title"]
    assert (await client.post(other + "/study/selection", json={"anchor": {**anchor, **unit}})).status_code == 409

async def test_sample_source_selection_needs_a_fresh_preview_for_the_exact_translation(database_url):
    from conftest import workbench_client
    from fake_llm import DeterministicFakeLLM

    async with workbench_client(database_url, llm=DeterministicFakeLLM()) as client:
        url = "/api/spaces/00000000-0000-4000-8000-000000000408/study"
        unit = (await client.get(url)).json()["outline"][0]
        del unit["title"]
        anchor = dict(unit, field="source", start=2, quote="linear list")
        payload = {"anchor": anchor, "query": "How?", "preview": True}
        url += "/selection"
        preview = (await client.post(url, json=payload)).json()["preview"]
        assert preview["quote"] == "linear list"
        assert "stack" not in str(preview)
        confirm = {**payload, "preview": False, "consent": preview}
        changed = dict(anchor, start=0, quote="线性表")
        assert (await client.post(url, json={**confirm, "anchor": changed})).status_code == 409
        assert (await client.post(url, json=confirm)).status_code == 200
        assert (await client.post(url, json=confirm)).status_code == 409


async def test_translated_lesson_anchored_to_an_import_does_not_translate_the_import(client):
    url = "/api/spaces/00000000-0000-4000-8000-000000000408"
    for position in ["下一写入位", "队尾元素"]:
        doc = await client.post(url + "/documents", json={"name": position, "text": "栈与队列\nrear 指向" + position + "。"})
    resolved = await client.patch(url, json={"active_convention": "tail"})
    assert resolved.status_code == 200
    outline = (await client.get(url + "/study")).json()["outline"]
    unit = next(row for row in outline if row["document_id"] == doc.json()["id"])
    del unit["title"]
    anchor = dict(unit, field="body", start=0, quote="The front and rear indices")
    endpoint = url + "/study/selection"
    assert (await client.post(endpoint, json={"anchor": anchor, "flashcard": True})).status_code == 200
    assert (await client.post(endpoint, json={"anchor": dict(anchor, field="source")})).status_code == 409


async def test_summary_revision_requires_the_current_line_and_preserves_the_citation(client):
    space, doc = await material(client)
    url = space + "/study"
    first, _ = (await client.get(url)).json()["outline"]
    section = (await client.put(url, json={"outline": [first]})).json()["sections"][0]
    block = section["blocks"][0]
    edit = {"id": section["id"], "fingerprint": first["fingerprint"], "start": block["start"],
            "before": block["text"], "after": "速度描述位移变化的快慢和方向。"}
    changed = (await client.patch(url, json=edit)).json()["sections"][0]
    assert changed["blocks"][0] == dict(block, note=edit["after"])
    assert changed["citation"] == section["citation"]
    assert (await client.patch(url, json=edit)).status_code == 409
    first["title"] = "速度"
    updated = await client.put(url, json={"outline": [first]})
    assert updated.json()["sections"][0]["blocks"] == changed["blocks"]
    await client.patch(space + "/documents/" + doc, json={"excluded_pages": [1]})
    assert (await client.patch(url, json=edit)).status_code == 409
    assert edit["after"] not in (await client.get(url)).text
