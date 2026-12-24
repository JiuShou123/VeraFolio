import asyncio

import httpx

from conftest import events, workbench_client
from course import CURATED_ID
from fake_llm import DeterministicFakeLLM


async def test_linked_repository_changes_only_approved_hashes_inside_space(database_url):
    link = "https://github.com/owner/notes"
    root = f"/api/spaces/{CURATED_ID}"
    path = root + "/sources"
    calls = []
    tree = {"truncated": False, "tree":[{"type":"blob","path":"guide/intro.md","sha":"a"*40}]}

    def github(request):
        calls.append(request.url.path)
        assert request.url.host == "api.github.com"
        if "trees" in request.url.path:
            return httpx.Response(200,json=tree)
        assert "/git/blobs/" in request.url.path
        return httpx.Response(200, text="Ocean\nTides" if request.url.path.endswith("a") else "Ocean\nCorals")

    async with workbench_client(database_url, public_transport=httpx.MockTransport(github)) as http:
        assert (await http.post(path, json={"url":link})).status_code == 403
        for invalid in ["https://library.local/", "https://user:password@github.com/a/b", "https://127.0.0.1/",
                        "https://docs.example/%252e%252e/secret", "https://docs.example/a?token=test"]:
            assert (await http.post(path, json=dict(url=invalid,approved=invalid))).status_code == 422
        assert not calls
        body = dict(url=link,approved=link)
        response = await http.post(path, json=body)
        assert response.status_code == 200
        status = response.json()
        assert status["count"] == 1 and not status["pending_index_rebuild"]
        doc, = (await http.get(root+"/documents")).json()
        assert doc["name"] == "guide/intro.md"
        doc_path = root+"/documents/"+doc["id"]
        await http.patch(doc_path,json={"excluded_pages":[1]})
        assert (await http.post(path, json=body)).is_success
        assert len(calls) == 3
        tree["tree"][0]["sha"] = "b"*40
        assert (await http.post(path, json=body)).is_success
        changed, = (await http.get(root+"/documents")).json()
        assert changed["id"] == doc["id"] and changed["excluded_pages"] == [1]
        await http.patch(doc_path,json={"excluded_pages":[]})
        assert "Corals" in (await http.get(doc_path+"/pages/1")).json()["page_text"]
        other = (await http.post("/api/spaces",json=dict(subject="Earth",chapter="Air"))).json()["id"]
        assert (await http.get(f"/api/spaces/{other}/sources")).json() == []
        tree["tree"][0]["path"] = "../secret.md"
        assert (await http.post(path, json=body)).status_code == 422
        tree.update(truncated=True, tree=[])
        assert (await http.post(path, json=body)).status_code == 422
        assert len((await http.get(root+"/documents")).json()) == 1
        tree.update(truncated=False)
        assert (await http.post(path, json=body)).is_success
        assert (await http.get(root+"/documents")).json() == []
        assert (await http.delete(path+"/"+status["id"])).is_success
        assert (await http.get(path)).json() == []


async def test_refresh_preserves_submitted_questions_only_on_unchanged_pages(database_url):
    url = "https://github.com/owner/library"
    body = dict(url=url, approved=url)
    revision = "a"
    texts = {
        "a": "Ocean\nTides\n\nCorals",
        "b": "Ocean\nTides\n\nReefs",
        "c": "Ocean\nTides",
        "d": "Ocean\nWaves",
    }

    def github(request):
        if "/trees/" in request.url.path:
            tree = [dict(path="guide.md", type="blob", sha=revision*40)]
            return httpx.Response(200, json=dict(truncated=False, tree=tree))
        return httpx.Response(200, text=texts[request.url.path[-1]])

    async with workbench_client(database_url, public_transport=httpx.MockTransport(github)) as http:
        space = (await http.post("/api/spaces", json=dict(subject="Earth", chapter="Ocean"))).json()
        root = "/api/spaces/" + space["id"]
        assert (await http.post(root + "/sources", json=body)).is_success
        doc, = (await http.get(root + "/documents")).json()
        item = dict(document_id=doc["id"], page=1, topic="Tides", prompt="Tides?",
                    options=["√", "×"], answer="√", confirm=True)
        assert (await http.post(root + "/questions", json=item)).status_code == 201
        quiz = (await http.patch(root, json={"study_mode": "direct_test"})).json()
        submission = dict(quiz["draft"], sheet="×", confirm_submission=True)
        result = (await http.post(root + "/submissions", json=submission)).json()
        assert result["summary"]["counts"] == {"wrong": 1}
        for revision in ("b", "b", "c", "b"):
            assert (await http.post(root + "/sources", json=body)).is_success
            state = (await http.get(root)).json()
            assert state["result"] == result
            assert state["questions"] == quiz["questions"]
            pages = (await http.get(root + "/documents")).json()[0]["page_count"]
            assert pages == (1 if revision == "c" else 2)
        assert (await http.post(root + "/search", json={"query": "Reefs"})).json()[0]["page"] == 2
        revision = "d"
        assert (await http.post(root + "/sources", json=body)).is_success
        state = (await http.get(root)).json()
        assert state["reading_only"] and state["result"] is None
        assert item["prompt"] not in str(state)


async def test_deleted_linked_file_stays_removed_as_other_sources_change(database_url):
    root = f"/api/spaces/{CURATED_ID}"
    path = root + "/sources"
    url = "https://github.com/owner/library"
    body = dict(url=url, approved=url)
    files = {"ocean.md": "a"}
    downloads = []

    def github(request):
        if "/trees/" in request.url.path:
            tree = [dict(path=name, type="blob", sha=sha*40) for name, sha in files.items()]
            return httpx.Response(200, json={"truncated": False, "tree": tree})
        key = request.url.path[-1]
        downloads.append(key)
        return httpx.Response(200, text={"a": "Whales", "b": "Seals", "c": "Coral"}[key])

    async with workbench_client(database_url, public_transport=httpx.MockTransport(github)) as http:
        assert (await http.post(path, json=body)).json()["count"] == 1
        doc, = (await http.get(root + "/documents")).json()
        assert (await http.delete(root + "/documents/" + doc["id"])).is_success
        assert (await http.get(path)).json()[0]["count"] == 0
        files["reef.md"] = "c"
        assert (await http.post(path, json=body)).json()["count"] == 1
        survivor, = (await http.get(root + "/documents")).json()
        assert survivor["name"] == "reef.md"
        del files["ocean.md"]
        assert (await http.post(path, json=body)).json()["count"] == 1

    async with workbench_client(database_url, public_transport=httpx.MockTransport(github)) as http:
        files["ocean.md"] = "b"
        result = (await http.post(path, json=body)).json()
        assert result["count"] == 1 and not result["pending_index_rebuild"]
        assert (await http.get(root + "/documents")).json() == [survivor]
        hits = (await http.post(root + "/search", json={"query": "Coral"})).json()
        assert [hit["document_id"] for hit in hits] == [survivor["id"]]
        assert downloads == ["a", "c"]


async def test_tutor_preview_survives_a_new_revision_with_identical_content(database_url):
    url = "https://github.com/owner/library"
    body = dict(url=url, approved=url)
    sha = "a"

    def github(request):
        if "/trees/" in request.url.path:
            tree = [dict(path="ocean.md", type="blob", sha=sha*40)]
            return httpx.Response(200, json={"truncated": False, "tree": tree})
        return httpx.Response(200, text="Ocean\nTides" if sha != "c" else "Ocean\nCorals")

    async with workbench_client(database_url, llm=DeterministicFakeLLM(), public_transport=httpx.MockTransport(github)) as http:
        space = (await http.post("/api/spaces", json=dict(subject="Earth", chapter="Ocean"))).json()
        root = "/api/spaces/" + space["id"]
        assert (await http.post(root + "/sources", json=body)).is_success
        preview = await http.post(root + "/tutor/preview", json={"query": "Tides"})
        confirm = {"token": preview.json()["token"], "confirm": True}
        sha = "b"
        assert (await http.post(root + "/sources", json=body)).is_success
        reply = await http.post(root + "/tutor/stream", json=confirm)
        assert reply.is_success and events(reply)[-1][0] == "done"
        preview = await http.post(root + "/tutor/preview", json={"query": "Tides"})
        confirm = {"token": preview.json()["token"], "confirm": True}
        sha = "c"
        assert (await http.post(root + "/sources", json=body)).is_success
        assert (await http.post(root + "/tutor/stream", json=confirm)).status_code == 409


async def test_quiz_started_during_refresh_keeps_the_sheet_until_submission(database_url):
    url = "https://docs.example/ocean/"
    body = dict(url=url, approved=url)
    saved = None
    revision = 0
    downloads = []

    async def docs(request):
        nonlocal saved
        downloads.append(revision)
        if revision == 1:
            scope = dict(chapters=["Ocean"], topics=["Tides"], count=1)
            quiz = (await http.patch(root, json={"generate_quiz": scope})).json()
            saved = (await http.put(root + "/draft", json=dict(quiz["draft"], sheet="√"))).json()
        return httpx.Response(200, text="<p>Ocean</p><p>Corals</p>" if revision else "<p>Ocean</p><p>Tides</p>")

    def session():
        return workbench_client(database_url, public_transport=httpx.MockTransport(docs))

    async with session() as http:
        space = (await http.post("/api/spaces", json=dict(subject="Earth", chapter="Ocean"))).json()
        root = "/api/spaces/" + space["id"]
        first = (await http.post(root + "/sources", json=body)).json()
        revision = 1
        refreshed = await http.post(root + "/sources", json=body)
        current = (await http.get(root)).json()
        assert current["quiz_pending"] and current["draft"] == saved
        assert refreshed.status_code == 409
    revision = 2
    async with session() as http:
        assert (await http.get(root)).json()["draft"] == saved
        await asyncio.sleep(0.3)
        assert downloads == [0, 1]
        result = await http.post(root + "/submissions", json=dict(saved, confirm_submission=True))
        assert "Tides" in result.json()["feedback"][0]["citation"]["page_text"]
        deferred, = (await http.get(root + "/sources")).json()
        assert deferred["pending_index_rebuild"] and deferred["due"] != first["due"]
        assert (await http.post(root + "/sources", json=body)).is_success
        doc, = (await http.get(root + "/documents")).json()
        page = await http.get(root + "/documents/" + doc["id"] + "/pages/1")
        assert "Corals" in page.json()["page_text"]


async def test_startup_refresh_waits_for_active_tutor_generation(database_url):
    url = "https://docs.example/ocean/"
    body = dict(url=url, approved=url)
    started = asyncio.Event()
    resume = asyncio.Event()
    text = "<p>Ocean</p><p>Tides</p>"

    class PausedTutor(DeterministicFakeLLM):
        async def stream(self, question, passages, model, manifest):
            started.set()
            await resume.wait()
            yield passages[0]

    async def docs(request):
        if "Corals" in text:
            await started.wait()
        return httpx.Response(200, text=text)

    def session():
        return workbench_client(database_url, public_transport=httpx.MockTransport(docs), llm=PausedTutor())

    async with session() as http:
        space = (await http.post("/api/spaces", json=dict(subject="Earth", chapter="Ocean"))).json()
        root = "/api/spaces/" + space["id"]
        first = (await http.post(root + "/sources", json=body)).json()
        text = "<p>Broken\x00text</p>"
        assert (await http.post(root + "/sources", json=body)).status_code == 422
    text = "<p>Ocean</p><p>Corals</p>"
    async with session() as http, asyncio.timeout(8):
        preview = await http.post(root + "/tutor/preview", json={"query": "Tides"})
        approval = dict(token=preview.json()["token"], confirm=True)
        async with asyncio.TaskGroup() as jobs:
            reply = jobs.create_task(http.post(root + "/tutor/stream", json=approval))
            await started.wait()
            while (link := (await http.get(root + "/sources")).json()[0])["due"] == first["due"]:
                await asyncio.sleep(0.05)
            resume.set()
        assert link["pending_index_rebuild"] and not link["failed"]
        assert events(reply.result())[-1][0] == "done"
        assert "Tides" in reply.result().text
        assert not (await http.post(root + "/sources", json=body)).json()["pending_index_rebuild"]


async def test_unlink_stops_the_next_fetch_and_preserves_the_last_document(database_url):
    root = f"/api/spaces/{CURATED_ID}"
    path = root + "/sources"
    url = "https://docs.example/course/"
    body = dict(url=url, approved=url)
    calls = []

    async def docs(request):
        calls.append(request.url.path)
        if len(calls) == 1:
            return httpx.Response(200, text="<p>First edition</p>")
        if len(calls) == 2:
            assert (await http.delete(path + "/" + key)).is_success
            return httpx.Response(200, text='<a href="chapter.html">Next edition</a>')
        return httpx.Response(200, text="<p>New chapter</p>")

    async with workbench_client(database_url, public_transport=httpx.MockTransport(docs)) as http:
        key = (await http.post(path, json=body)).json()["id"]
        doc, = (await http.get(root + "/documents")).json()
        assert (await http.post(path, json=body)).status_code == 422
        assert calls == ["/course/", "/course/"]
        assert (await http.get(path)).json() == []
        page = await http.get(root + "/documents/" + doc["id"] + "/pages/1")
        assert page.json()["page_text"] == "First edition"


async def test_source_validation_does_not_echo_invalid_credentials(client):
    url = "https://example.org/?token=" + "private-token" * 50
    response = await client.post(f"/api/spaces/{CURATED_ID}/sources", json=dict(url=url, approved=url))
    assert response.status_code == 422
    assert "private-token" not in response.text


async def test_docs_restart_retries_pending_changes_and_keeps_unavailable_pages(database_url):
    root = f"/api/spaces/{CURATED_ID}"
    link = "https://docs.example/guide/"
    path = root + "/sources"
    calls = []
    pages = {
        "/guide/": '<main>Lake <a href="plants.html">Plants</a><a href="https://outside.example/">Other</a></main>',
        "/guide/plants.html": "<p>Yellow petals</p><script>do not import</script>",
    }

    def docs(request):
        assert request.url.host == "docs.example"
        calls.append(request.url.path)
        if request.url.path not in pages:
            raise httpx.ConnectError("password@invalid")
        return httpx.Response(200,text=pages[request.url.path])

    def session():
        return workbench_client(database_url, public_transport=httpx.MockTransport(docs))

    body = dict(url=link, approved=link)
    async with session() as http:
        assert (await http.post(path, json=body)).status_code == 200
        assert len(calls) == 2
        first = (await http.get(root+"/documents")).json()
        assert len(first) == 2
        doc = next(doc for doc in first if doc["name"].endswith("plants.html"))
        url = root + "/documents/" + doc["id"] + "/pages/1"
        assert (await http.get(url)).json()["page_text"] == "Yellow petals"
        del pages["/guide/plants.html"]
        error = await http.post(path, json=body)
        assert error.status_code == 422 and "password" not in error.text
        pages["/guide/plants.html"] = "<p>Broken\x00text</p>"
        assert (await http.post(path, json=body)).status_code == 422
        assert (await http.get(path)).json()[0]["pending_index_rebuild"]
        assert (await http.get(url)).json()["page_text"] == "Yellow petals"
    pages["/guide/plants.html"] = "<p>New petals</p>"
    async with session() as http:
        async with asyncio.timeout(4):
            while (await http.get(path)).json()[0]["pending_index_rebuild"]:
                await asyncio.sleep(0.05)
        assert (await http.get(url)).json()["page_text"] == "New petals"
    count = len(calls)
    async with session() as http:
        await asyncio.sleep(0.15)
        assert len(calls) == count
        pages["/guide/"] = "<p>Just the lake.</p>"
        assert (await http.post(path, json=body)).is_success
        assert (await http.get(url)).status_code == 404


async def test_knowledge_frontier_shares_one_gap_and_never_imports_results(database_url):
    from datetime import UTC, datetime

    calls = []
    recent = datetime.now(UTC).isoformat()

    def search(request):
        calls.append(request)
        assert request.url.host == "export.arxiv.org"
        assert request.url.path == "/api/query" and request.method == "GET"
        assert request.url.params["search_query"] == 'all:"ocean waves"'
        assert request.url.params["sortBy"] == "submittedDate" and request.url.params["sortOrder"] == "descending"
        assert request.url.params["max_results"] == "5"
        assert "authorization" not in request.headers and "cookie" not in request.headers
        return httpx.Response(200, text=f"""<feed xmlns="http://www.w3.org/2005/Atom">
          <entry><id>http://arxiv.org/abs/2501.01234v1</id><published>{recent}</published>
          <title>Wave   dynamics</title><summary>   A model of waves. </summary></entry>
          <entry><id>http://arxiv.org/abs/1201.0123</id><published>2012-01-01T00:00:00Z</published>
          <title>Outdated</title><summary>Historical.</summary></entry></feed>""")

    async with workbench_client(database_url, public_transport=httpx.MockTransport(search)) as http:
        async def make(chapter):
            state = await http.post("/api/spaces", json={"subject": "Physics", "chapter": chapter})
            return "/api/spaces/" + state.json()["id"]

        root = await make("Waves")
        other = await make("Light")
        path = root + "/frontier"
        assert (await http.get(path)).json() == []
        document = await http.post(root + "/documents", json={"name": "Private", "text": "Secret local passage."})
        assert document.status_code == 201
        assert (await http.get(path)).json() == []
        changed = await http.patch(root + "/documents/" + document.json()["id"],
                                   json={"excluded_pages": [], "chapter": "Waves", "topics": ["Waves"]})
        assert changed.is_success
        before = (await http.get(root + "/documents")).json()
        assert (await http.get(path)).json() == [{"topic": "Waves", "reason": "unverified"}]
        draft = {"topic": "Waves", "query": "ocean waves"}
        result = await http.post(path, json=draft)
        assert result.headers["cache-control"] == "no-store"
        preview = result.json()["preview"]
        assert preview["provider"] == "https://export.arxiv.org/api/query"
        assert preview["query"] == "ocean waves" and "Private" not in result.text
        confirmed = dict(draft, consent=preview)
        assert (await http.post(other + "/frontier", json=confirmed)).status_code == 409
        assert (await http.post(path, json=dict(confirmed, query="new query"))).status_code == 409
        assert not calls
        result = await http.post(path, json=confirmed)
        assert result.json()["papers"] == [{"title": "Wave dynamics", "abstract": "A model of waves.",
            "url": "https://arxiv.org/abs/2501.01234v1", "published": recent[:10]}]
        assert (await http.post(path, json=confirmed)).status_code == 409
        assert (await http.get(root + "/documents")).json() == before
        consent = (await http.post(path, json=draft)).json()["preview"]
        await http.patch(root + "/documents/" + document.json()["id"], json={"excluded_pages": [1]})
        assert (await http.get(path)).json() == []
        assert (await http.post(path, json=dict(draft, consent=consent))).status_code == 409
        assert len(calls) == 1
