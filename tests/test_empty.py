from conftest import workbench_client
from httpx import ASGITransport, AsyncClient

from verafolio.main import create_app


async def test_new_hub_only_lists_spaces_created_by_the_learner(database_url):
    for first in [True, False]:
        app = create_app(database_url)
        async with (
            app.router.lifespan_context(app),
            AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as http,
        ):
            if first:
                assert (await http.get("/api/spaces")).json() == []
                space = (await http.post("/api/spaces", json={"subject": "写作", "chapter": "笔记"})).json()
            assert (await http.get("/api/spaces")).json() == [
                {"id": space["id"], "subject": "写作", "chapter": "笔记"}
            ]
            state = (await http.get("/api/spaces/" + space["id"])).json()
            assert not state["cards"] and not state["questions"] and not state["diagram"]


async def test_legacy_space_keeps_learner_materials_and_pending_sheet(database_url):
    async with workbench_client(database_url) as http:
        old = (await http.get("/api/spaces")).json()[0]
        path = "/api/spaces/" + old["id"]
        body = old["chapter"] + "\n来自个人的笔记。"
        upload = await http.post(path + "/documents", json={"name": "原稿", "text": body})
        assert upload.status_code == 201
        quiz = (await http.patch(path, json={"study_mode": "direct_test"})).json()
        saved = await http.put(path + "/draft", json={**quiz["draft"], "sheet": "C"})
        assert saved.is_success

    app = create_app(database_url)
    async with (
        app.router.lifespan_context(app),
        AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as http,
    ):
        assert (await http.get("/api/spaces")).json() == [old]
        state = (await http.get(path)).json()
        assert not state["questions"] and not state["quiz_pending"]
        assert state["cards"][0]["body"] == body

    async with workbench_client(database_url) as http:
        assert (await http.get(path)).json()["draft"]["sheet"] == "C"


async def test_untouched_legacy_course_is_absent_from_catalog(database_url):
    async with workbench_client(database_url) as http:
        assert len((await http.get("/api/spaces")).json()) == 1
    app = create_app(database_url)
    async with (
        app.router.lifespan_context(app),
        AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as http,
    ):
        assert (await http.get("/api/spaces")).json() == []
