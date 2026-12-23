import base64
import json
from io import BytesIO

from conftest import workbench_client
from httpx import AsyncClient, MockTransport, Response
from PIL import Image

from verafolio.tutor import OpenAICompatibleLLM


async def test_vision_requires_one_scoped_preview_and_never_indexes_the_model_reply(database_url):
    calls = []

    def provider(request):
        calls.append(json.loads(request.content))
        return Response(200, json={"choices": [{"message": {"content": r"Wave $\lambda$"}}]})

    async with (
        AsyncClient(base_url="https://vision.example/v1/", transport=MockTransport(provider)) as http,
        workbench_client(database_url, llm=OpenAICompatibleLLM(http, "vision")) as client,
    ):
        url = "/api/spaces/" + (await client.get("/api/spaces")).json()[0]["id"]
        data = BytesIO()
        Image.new("RGB", (32, 32), "white").save(data, "JPEG")
        image = data.getvalue()
        upload = await client.post(url + "/documents/pdf", files={"file": ("scan.jpg", image)})
        doc = url + "/documents/" + upload.json()["id"]
        page = doc + "/pages/1"
        preview = page + "/vision/preview"
        extract = page + "/vision/extract"
        response = await client.post(preview)
        assert response.status_code == 200
        draft = response.json()
        assert draft["provider"] == "https://vision.example/v1/"
        assert draft["model"] == "vision"
        assert draft["images"] == ["data:image/jpeg;base64," + base64.b64encode(image).decode()]
        assert response.headers["cache-control"] == "no-store"
        assert (await client.post(extract, json={"confirm": False, "token": draft["token"]})).status_code == 403
        grant = {"confirm": True, "token": draft["token"]}
        await client.delete(url + "/tutor/consent")
        assert (await client.post(extract, json=grant)).status_code == 409
        grant["token"] = (await client.post(preview)).json()["token"]
        assert not calls
        assert (await client.post(extract, json=grant)).json() == r"Wave $\lambda$"
        assert (await client.post(extract, json=grant)).status_code == 409
        assert (await client.get(page)).json()["page_text"] == ""
        assert calls[0]["messages"][0]["content"][1]["image_url"]["url"] == draft["images"][0]
        grant["token"] = (await client.post(preview)).json()["token"]
        await client.patch(doc, json={"excluded_pages": [1]})
        assert (await client.post(extract, json=grant)).status_code == 404
        assert len(calls) == 1
