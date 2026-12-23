import base64
import json
from io import BytesIO
from uuid import uuid4

from conftest import workbench_client
from httpx import AsyncClient, MockTransport, Response
from PIL import Image

from verafolio.tutor import OpenAICompatibleLLM


async def test_scratchpad_vectors_are_scoped_to_questions_and_relayed_as_individual_edits(client):
    space = (await client.get("/api/spaces")).json()[0]["id"]
    url = "/api/spaces/" + space
    quiz = (await client.patch(url, json={"study_mode": "direct_test"})).json()
    targets = [{"question_id": q["id"]} for q in quiz["questions"]]
    stroke = dict(id=str(uuid4()), tool="pen", color="#18181b", width=4, points=[[0, 0.5, 0.95]])
    edit = {"target": targets[0], "add": [stroke], "remove": []}
    assert (await client.post(url + "/ink/edit", json=edit)).status_code == 204
    assert (await client.post(url + "/ink/read", json={"target": targets[0]})).json() == [stroke]
    assert (await client.post(url + "/ink/read", json={"target": targets[1]})).json() == []
    event = dict(event_id=str(uuid4()), device_id=str(uuid4()), hlc=[100, 1], space_id=space,
                 entity_kind="strokes", entity_id=stroke["id"], op="put", blob_hashes=[],
                 payload={**stroke, **targets[0], "document_id": space, "unit_index": 1})
    assert (await client.post("/api/sync/push", json={"events": [event], "cursor": 0})).status_code == 200
    event["payload"]["points"] = [[1, 1, 5]]
    assert (await client.post("/api/sync/push", json={"events": [event], "cursor": 0})).status_code == 422


async def test_diagnosis_requires_exact_preview_once_and_leaves_assessment_untouched(database_url):
    calls = []

    def provider(request):
        calls.append(json.loads(request.content))
        return Response(200, json={"choices": [{"message": {"content": "Step 2: check the stack top."}}]})

    def png(color):
        buf = BytesIO()
        Image.new("RGB", (8, 8), color).save(buf, "PNG")
        return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()

    async with (
        AsyncClient(base_url="https://vision.example/v1/", transport=MockTransport(provider)) as http,
        workbench_client(database_url, llm=OpenAICompatibleLLM(http, "vision")) as client,
    ):
        url = "/api/spaces/" + (await client.get("/api/spaces")).json()[0]["id"]
        assert (await client.put(url + "/domain", json={"pack": "11408"})).status_code == 200
        quiz = (await client.patch(url, json={"study_mode": "direct_test"})).json()
        await client.post(url + "/submissions", json={
            **quiz["draft"], "sheet": "?,?,?,?,?", "confirm_submission": True,
        })
        result = (await client.get(url)).json()["result"]
        assert len(result["attempts"]) == 5
        question = quiz["questions"][0]
        body = {"target": {"question_id": question["id"]}, "image": png("blue"), "output_language": "en-US"}
        preview, send = url + "/ink/preview", url + "/ink/diagnose"
        response = await client.post(preview, json=body)
        assert response.status_code == 200
        draft = response.json()
        assert draft["images"] == [body["image"]]
        assert "diagnosis" in draft["text"] and "定义域" in draft["text"]
        assert draft["provider"] == "https://vision.example/v1/"
        assert draft["model"] == "vision"
        assert question["prompt"] in draft["text"] and "English" in draft["text"]
        consent = {"token": draft["token"], "confirm": False}
        approved = {**body, "approval": consent}
        assert (await client.post(send, json=approved)).status_code == 403
        consent["confirm"] = True
        assert (await client.post(send, json={**approved, "image": png("red")})).status_code == 409
        consent["token"] = (await client.post(preview, json=body)).json()["token"]
        await client.delete(url + "/tutor/consent")
        assert (await client.post(send, json=approved)).status_code == 409
        assert not calls
        consent["token"] = (await client.post(preview, json=body)).json()["token"]
        assert (await client.post(send, json=approved)).json() == "Step 2: check the stack top."
        assert (await client.post(send, json=approved)).status_code == 409
        assert calls == [{"model": "vision", "messages": [{"role": "user", "content": [
            {"type": "text", "text": draft["text"]},
            {"type": "image_url", "image_url": {"url": body["image"]}},
        ]}]}]
        assert (await client.get(url)).json()["result"] == result
