import json

from course import CURATED_ID


async def test_transcript_notes_follow_active_units_and_source_lifetime(client):
    root = f"/api/spaces/{CURATED_ID}"
    media = {"name":"Lake","source":"youtube:dQw4w9WgXcQ","start":0,"cues":[
        {"start":0, "end":5, "text":"Water lilies"},
        {"start":5, "end":9, "text":"Yellow petals"}]}
    for invalid in (
        dict(media, source="javascript:hello"),
        dict(media, source="youtube:" + "水" * 11),
        dict(media, start=False),
        dict(media, cues=[dict(media["cues"][0], start=True)]),
    ):
        assert (await client.post(root + "/media", data={"media": json.dumps(invalid)})).status_code == 422
    response = await client.post(root+"/media", data={"media":json.dumps(media)})
    assert response.status_code == 201
    doc = response.json()
    path = root + "/documents/" + doc["id"]
    assert doc["unit_labels"] == ["00:00:00", "00:00:05"]
    note = {"page":2, "time":6, "text":"Check petals"}
    assert (await client.post(path+"/media", json=note)).is_success
    assert (await client.post(path+"/media", json=dict(note,time=0))).status_code == 422
    assert (await client.post(path+"/media", json=dict(note,page=True,time=1))).status_code == 422
    reading = (await client.get(path+"/media")).json()
    assert reading["cues"][1]["text"] == "Yellow petals"
    assert reading["notes"][0]["text"] == "Check petals"
    other = (await client.post("/api/spaces", json={"subject":"Test","chapter":"A"})).json()["id"]
    assert (await client.get(f"/api/spaces/{other}/documents/{doc['id']}/media")).status_code == 404
    assert (await client.patch(path, json={"excluded_pages":[2]})).is_success
    reading = (await client.get(path+"/media")).json()
    assert len(reading["cues"]) == 1 and not reading["notes"]
    documents = (await client.get(root + "/documents")).json()
    assert "Yellow petals" not in json.dumps(documents)
    assert (await client.post(path+"/media", json=note)).status_code == 422
    assert not (await client.post(root+"/search", json={"query":"petals"})).json()
    assert (await client.delete(path)).is_success
    assert (await client.get(path+"/media")).status_code == 404


async def test_short_link_requires_exact_consent_and_rejects_offsite_redirects(database_url):
    import httpx
    from course import create_app

    calls = []
    def resolve(req):
        calls.append(str(req.url))
        return httpx.Response(302, headers={"location": "https://bad.invalid" if req.url.path == "/bad"
                                            else "https://www.bilibili.com/video/BV1234567890?p=2"})

    app = create_app(database_url, public_transport=httpx.MockTransport(resolve))
    async with app.router.lifespan_context(app), httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),base_url="http://test") as http:
        path = f"/api/spaces/{CURATED_ID}/media/resolve"
        url = "https://b23.tv/good"
        assert (await http.post(path,json={"url":url})).status_code == 403
        assert not calls
        assert (await http.post(path,json={"url":url,"approved":url})).json().endswith("BV1234567890?p=2")
        bad = "https://b23.tv/bad"
        assert (await http.post(path,json={"url":bad,"approved":bad})).status_code == 422
        assert calls == [url,bad]


async def test_podcast_validates_source_spans_and_degrades_to_script(client, monkeypatch):
    monkeypatch.setenv("PATH","")
    root = "/api/spaces/" + (await client.post("/api/spaces",json={"subject":"Earth","chapter":"Ocean"})).json()["id"]
    doc = (await client.post(root+"/documents",json={"name":"Book","text":"Ocean\nSea-\n3\ngrass grows."})).json()
    unit, = (await client.get(root+"/study")).json()["outline"]
    quote = dict(document_id=doc["id"],unit_index=1,fingerprint=unit["fingerprint"],quote="SEAGRASS   grows.")
    body = dict(quotes=[quote], language="en-US")
    url = root + "/study/podcast"
    script = await client.post(url,json=body)
    assert script.status_code == 200
    first, second = script.json()
    assert first["speaker"] == "A" and second["speaker"] == "B"
    assert second["citation"]["passage"] == "Sea-\n3\ngrass grows."
    assert second["start"] == 6
    series = await client.post(url, json=dict(language="zh-CN", quotes=[dict(quote, quote="Ocean"), quote]))
    opening, _, followup, _ = series.json()
    assert "第 1 页" in opening["text"] and "Page" not in followup["text"]
    assert opening["text"] != followup["text"]
    for invalid in ["", "3", "Seaweed", "   "]:
        assert (await client.post(url,json=dict(body,quotes=[dict(quote,quote=invalid)]))).status_code in (409,422)
    assert (await client.get(root+"/middleware")).json()["readiness"]["audio"] == "local_fallback"
    assert (await client.post(url+"/audio",json=body)).status_code == 503
    await client.patch(root+"/documents/"+doc["id"],json={"excluded_pages":[1]})
    assert (await client.post(url,json=body)).status_code == 409


async def test_audio_readiness_does_not_wait_for_the_sandbox(database_url, monkeypatch):
    from threading import Event
    from conftest import workbench_client
    from verafolio.sandbox import LocalDeterministicSandboxAdapter

    probing_audio = Event()

    def no_audio():
        probing_audio.set()
        return False

    class WaitingSandbox(LocalDeterministicSandboxAdapter):
        def verify_variant(self, script, expected_answer, timeout_ms):
            if not probing_audio.wait(timeout=2):
                return "unverified"
            return super().verify_variant(script, expected_answer, timeout_ms)

    monkeypatch.setattr("verafolio.middleware.available", no_audio)
    async with workbench_client(database_url, sandbox=WaitingSandbox()) as http:
        response = await http.get(f"/api/spaces/{CURATED_ID}/middleware")
    assert response.status_code == 200
    status = response.json()["readiness"]
    assert status["sandbox"] == "ready"
    assert status["audio"] == "local_fallback"


async def test_podcast_readiness_checks_enabled_windows_voices_without_reading_study_text(client, monkeypatch):
    import subprocess
    from types import SimpleNamespace

    space = await client.post("/api/spaces", json={"subject": "Earth", "chapter": "Ocean"})
    root = "/api/spaces/" + space.json()["id"]
    await client.post(root + "/documents", json={"name": "Book", "text": "Ocean\nPrivate excerpt."})
    installed = b"en-US\r\nfr-FR\r\nen-US\r\n"
    tools = {"ffmpeg", "powershell.exe"}
    probes = []
    codec_error = 0

    def run(command, **options):
        if command[0] == "ffmpeg":
            assert "pipe:0" in command
            return subprocess.CompletedProcess(command, codec_error, stdout=b"codec")
        if command[0] == "espeak-ng":
            assert command == ["espeak-ng", "--voices"]
            return subprocess.CompletedProcess(command, 0, stdout=b" 5 cmn --/M Chinese sit/cmn\n")
        assert command[0] == "powershell.exe"
        assert "GetInstalledVoices" in command[-1] and ".Enabled" in command[-1]
        assert ".Speak(" not in command[-1] and "script.json" not in command[-1] and "Private" not in str(command)
        assert options["stdin"] == subprocess.DEVNULL and options["timeout"] <= 4
        probes.append(command)
        if installed is None:
            raise subprocess.TimeoutExpired(command, options["timeout"])
        return subprocess.CompletedProcess(command, 0, stdout=installed)

    monkeypatch.setattr("verafolio.podcast.os", SimpleNamespace(name="nt"))
    monkeypatch.setattr("verafolio.podcast.shutil", SimpleNamespace(which=lambda name: name if name in tools else None))
    monkeypatch.setattr("verafolio.podcast.subprocess", SimpleNamespace(
        run=run, CREATE_NO_WINDOW=0, DEVNULL=subprocess.DEVNULL, TimeoutExpired=subprocess.TimeoutExpired))
    config = (await client.get(root + "/middleware")).json()
    assert config["audio_languages"] == ["en-US"] and config["readiness"]["audio"] == "ready"
    assert len(probes) == 1
    unit = (await client.get(root + "/study")).json()["outline"][0]
    body = dict(language="zh-CN", quotes=[dict(document_id=unit["document_id"], unit_index=unit["unit_index"],
                                               fingerprint=unit["fingerprint"], quote="Private excerpt.")])
    assert (await client.post(root + "/study/podcast", json=body)).status_code == 200
    assert (await client.post(root + "/study/podcast/audio", json=body)).status_code == 503
    tools.add("espeak-ng")
    assert (await client.get(root + "/middleware")).json()["audio_languages"] == ["en-US", "zh-CN"]
    tools.remove("espeak-ng")
    codec_error = 1
    assert (await client.get(root + "/middleware")).json()["audio_languages"] == []
    codec_error = 0
    for installed, languages in [(b"zh-CN\r\n", ["zh-CN"]), (b"", []), (None, [])]:
        response = await client.get(root + "/middleware")
        assert response.status_code == 200
        assert response.json()["audio_languages"] == languages
        assert response.json()["readiness"]["audio"] == ("ready" if languages else "local_fallback")


async def test_review_audio_is_playable_mp3(client):
    import shutil
    import subprocess

    import pytest

    if not (shutil.which("ffmpeg") and (shutil.which("espeak-ng") or shutil.which("powershell.exe"))
            and b"mp3" in subprocess.check_output(["ffmpeg", "-hide_banner", "-encoders"])):
        pytest.skip("Requires a local speech engine and FFmpeg")
    root = "/api/spaces/" + (await client.post("/api/spaces",json={"subject":"Earth","chapter":"Ocean"})).json()["id"]
    await client.post(root+"/documents",json={"name":"Book","text":"Ocean\nOcean tides."})
    unit, = (await client.get(root+"/study")).json()["outline"]
    unit.pop("title")
    episode = dict(quotes=[dict(unit, quote="Ocean tides.")], language="en-US")
    response = await client.post(root + "/study/podcast/audio", json=episode)
    assert response.status_code == 200
    assert response.headers["content-type"] == "audio/mpeg"
    result = subprocess.run(["ffmpeg","-v","error","-i","pipe:0","-f","s16le","-"],
                            input=response.content, capture_output=True, check=True)
    assert len(result.stdout) > 8000 and max(result.stdout) > 0


async def test_transcript_embedding_requires_the_exact_caption_preview(database_url):
    import httpx
    from conftest import workbench_client
    from verafolio.vault import OpenAICompatibleEmbedder

    sent = []

    def embed(request):
        sent.append(json.loads(request.content)["input"])
        return httpx.Response(200, json={"data": [{"index": 0, "embedding": [1.0] * 1024}]})

    async with (
        httpx.AsyncClient(base_url="https://vectors.example/v1/", transport=httpx.MockTransport(embed)) as http,
        workbench_client(database_url, embedder=OpenAICompatibleEmbedder(http, "test-model")) as client,
    ):
        root = f"/api/spaces/{CURATED_ID}"
        track = {"name": "Lecture", "source": "bili:BV1234567890:1", "start": 0,
                 "cues": [{"start": 0, "end": 3, "text": "Ocean tides"}]}
        data = {"media": json.dumps(track)}
        denied = await client.post(root + "/media", data=data)
        assert denied.status_code == 403
        preview = denied.json()["preview"]
        assert preview["passages"] == ["Ocean tides"]
        data["embedding_consent"] = json.dumps(preview)
        stale = dict(data, media=json.dumps(track).replace("tides", "waves"))
        assert (await client.post(root + "/media", data=stale)).status_code == 403
        assert (await client.get(root + "/documents")).json() == [] and not sent
        assert (await client.post(root + "/media", data=data)).status_code == 201
        assert sent == [["Ocean tides"]]
