import json
from hashlib import sha256
from pathlib import Path
from uuid import uuid4

import pytest

from verafolio.learning_ledger import Attempt, replay
from verafolio.sync import SyncEnvelope, merge_sync


def test_offline_study_union_preserves_all_attempts():
    events = [
        SyncEnvelope.model_validate(row)
        for row in json.loads(Path(__file__).with_name("sync.json").read_text(encoding="utf8"))
    ]
    union = merge_sync(events)
    assert union == merge_sync(events[::-1] + events)
    attempts = [e.payload for e in union if e.entity_kind == "attempts"]
    assert [a["id"] for a in attempts] == ["a0", "a3", "a1", "a4", "a2"]
    history = [Attempt(**{k: v for k, v in row.items() if k != "id"}) for row in attempts]
    disputes = {(e.payload["batch"], e.payload["id"]) for e in union if e.entity_kind == "disputes"}
    result = replay(history, "a", disputed=disputes)
    assert result.mastery == dict(t0="verified_once", t1="needs_remediation", t2="needs_remediation",
                                  t3="conflict_suspended", t4="needs_remediation")
    assert result.queue == ["t1", "t2"]
    with pytest.raises(ValueError):
        merge_sync([*events, events[0].model_copy(update={"payload": {}})])


async def test_hub_delta_late_arrival_and_shared_blob_purge(client):
    binary = b"synthetic figure"
    digest = sha256(binary).hexdigest()
    path = "/api/sync/blobs/" + digest
    space = str(uuid4())
    device = str(uuid4())

    def event(s, op, time):
        return dict(event_id=str(uuid4()), device_id=device, hlc=[time, 0], space_id=s,
                    entity_kind="spaces", entity_id=s, op=op,
                    payload={"subject": "Maps", "chapter": "Atlas"} if op == "put" else {},
                    blob_hashes=[])

    async def push(*events):
        return await client.post("/api/sync/push", json={"events": events, "cursor": 0})

    async def pull(cursor, pending):
        result = await client.post("/api/sync/pull", json={"cursor": cursor, "pending": pending,
                                                           "hashes": [digest]})
        assert result.status_code == 200
        return result.json()

    a = event(space, "put", 100)
    second = str(uuid4())
    b = event(second, "put", 1)
    fig = {**a, "event_id": str(uuid4()), "entity_kind": "figures", "entity_id": digest,
           "blob_hashes": [digest], "payload": {"mime": "image/png"}}
    assert (await push({**a, "entity_kind": "session", "entity_id": "index"})).status_code == 422
    assert (await push(a, fig)).status_code == 409
    assert (await pull(0, []))["events"] == []
    assert (await client.put(path, content=b"wrong")).status_code == 422
    assert (await client.get(path)).status_code == 404
    assert (await client.put(path, content=binary)).status_code == 201
    assert (await client.put(path, content=binary)).status_code == 204
    assert (await push(a, fig)).json()["events"] == []
    assert (await push(a, fig)).status_code == 200
    assert (await push({**a, "payload": {"subject": "Conflict", "chapter": "Atlas"}})).status_code == 409
    first = await pull(0, [a["event_id"], b["event_id"]])
    assert first["events"] == [fig]
    assert first["missing"] == [b["event_id"]]
    assert first["missing_blobs"] == []
    fig2 = {**fig, "space_id": second, "event_id": str(uuid4())}
    assert (await push(b, fig2)).status_code == 200
    late = await pull(first["cursor"], [])
    assert late["events"] == [b, fig2]
    assert (await pull(late["cursor"], []))["events"] == []
    tombstone = event(space, "delete", 101)
    assert (await push(tombstone)).status_code == 200
    assert (await client.get(path)).content == binary
    assert (await push(a)).status_code == 409
    assert (await push(event(second, "delete", 102))).status_code == 200
    assert (await client.get(path)).status_code == 404
    assert [e["op"] for e in (await pull(0, []))["events"]] == ["delete", "delete"]


async def test_memory_purge_rejects_old_profile_replay(client):
    space, device = str(uuid4()), str(uuid4())

    async def push(time, key, payload):
        event = dict(event_id=str(uuid4()), device_id=device, hlc=[time, 0], space_id=space,
                     entity_kind="memory", entity_id=key, op="put" if payload else "delete",
                     payload=payload, blob_hashes=[])
        return await client.post("/api/sync/push", json={"events": [event], "cursor": 0})

    profile = "LearnerProfile.md"
    data = dict(id=profile, layer="L3", markdown="# My private notes")
    assert (await push(1, profile, data)).status_code == 200
    assert (await push(2, profile, {**data, "markdown": 2})).status_code == 422
    attempt, fact = str(uuid4()), str(uuid4())
    assert (await push(2, attempt, dict(id=attempt, layer="L1", at=100))).status_code == 200
    observation = dict(id=fact, layer="L2", surface="practice", session=str(uuid4()),
                       attempts=[attempt], aided=1, uncertain=0)
    assert (await push(3, fact, observation)).status_code == 200
    for changes in [dict(attempts=[attempt, attempt]), dict(aided=2)]:
        assert (await push(3, fact, {**observation, **changes})).status_code == 422
    assert (await push(4, "*", {})).status_code == 200
    assert (await push(1, profile, data)).status_code == 200
    assert (await push(5, profile, {**data, "markdown": "Revised"})).status_code == 200
    result = await client.post("/api/sync/pull", json={"cursor": 0, "pending": [], "hashes": []})
    assert [event["hlc"] for event in result.json()["events"]] == [[4, 0], [5, 0]]
