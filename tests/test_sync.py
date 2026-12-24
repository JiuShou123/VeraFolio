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


async def test_hub_forgets_document_history_even_after_stale_push_and_preserves_shared_bytes(client):
    device, doc = str(uuid4()), str(uuid4())
    first, second = str(uuid4()), str(uuid4())
    source, figure = b"only in first", b"shared pixels"
    original, pixels = (sha256(data).hexdigest() for data in (source, figure))
    path = "/api/sync/blobs/"
    for digest, data in [(original, source), (pixels, figure)]:
        assert (await client.put(path + digest, content=data)).status_code == 201

    def event(space, kind, key, payload, *hashes):
        return dict(event_id=str(uuid4()), device_id=device, hlc=[100, 0], space_id=space,
                    entity_kind=kind, entity_id=key, op="put" if payload else "delete",
                    payload=payload, blob_hashes=list(hashes))

    async def push(*events):
        result = await client.post("/api/sync/push", json={"events": events, "cursor": 0})
        assert result.status_code == 200

    unit = event(first, "units", doc + ":1", dict(document_id=doc, text="private excerpt"), pixels)
    image = event(first, "figures", pixels, dict(mime="image/png"), pixels)
    step = {"nodes": ["A", "B"], "label": "Move", "detail": "Advance", "focus": 0}
    insight_id = doc + ":1:0"
    content = {"summary": "Private diagram", "steps": [step, dict(step, focus=1)]}
    insight = event(first, "insights", insight_id, dict(id=insight_id, document_id=doc, unit_index=1,
                    topic_index=0, fingerprint="a" * 64, content=content))
    invalid = dict(insight, payload=dict(insight["payload"], content=dict(content, steps=[step])))
    assert (await client.post("/api/sync/push", json={"events": [invalid], "cursor": 0})).status_code == 422
    await push(insight)
    await push(event(first, "documents", doc, dict(id=doc, source_hash=original), original),
               event(first, "questions", "q", dict(citation=dict(document_id=doc, passage="private excerpt"))),
               unit, image, event(second, "units", doc + ":1", dict(document_id=doc), pixels),
               event(second, "figures", pixels, dict(mime="image/png"), pixels))
    tombstone = event(first, "documents", doc, {})
    await push(tombstone)
    await push(unit, image, insight)
    result = await client.post("/api/sync/pull", json={"cursor": 0, "pending": [], "hashes": []})
    assert [e for e in result.json()["events"] if e["space_id"] == first] == [tombstone]
    assert (await client.get(path + original)).status_code == 404
    assert (await client.get(path + pixels)).content == figure
    await push(event(second, "documents", doc, {}))
    assert (await client.get(path + pixels)).status_code == 404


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


def test_synced_media_notes_preserve_text_and_canonical_identifiers():
    data = json.loads(Path(__file__).with_name("media_sync.json").read_text(encoding="utf8"))
    note = data["note"]
    event = dict(event_id=str(uuid4()), device_id=str(uuid4()), space_id=str(uuid4()), hlc=[1, 0],
                 entity_kind="media_notes", entity_id=note["id"], op="put", blob_hashes=[])
    for patch in data["invalidNotes"]:
        with pytest.raises(ValueError):
            SyncEnvelope(**event, payload={**note, **patch})
    payload = dict(note, text="🔍" * 2000)
    assert merge_sync([SyncEnvelope(**event, payload=payload)])[0].payload == payload


async def test_hub_rejects_invalid_media_before_publishing_any_part_of_a_delta(client):
    data = json.loads(Path(__file__).with_name("media_sync.json").read_text(encoding="utf8"))
    space, doc = json.loads(Path(__file__).with_name("sync.json").read_text(encoding="utf8"))[:2]

    def change(media, **patch):
        return dict(doc, event_id=str(uuid4()), payload=dict(doc["payload"], media=media, **patch))

    async def push(events):
        return await client.post("/api/sync/push", json={"events": events, "cursor": 0})

    for media in [*data["invalid"], data["local"]]:
        assert (await push([space, change(media)])).status_code == 422, media
    for patch in data["invalidDocuments"]:
        assert (await push([change(data["valid"][0], **patch)])).status_code == 422, patch
    recording = b"recording"
    digest = sha256(recording).hexdigest()
    assert (await client.put("/api/sync/blobs/" + digest, content=recording)).status_code == 201
    local = dict(change(data["local"], source_hash=digest), blob_hashes=[digest])
    assert (await push([dict(local, blob_hashes=[])])).status_code == 422
    assert (await push([dict(local, payload=dict(local["payload"], media=data["valid"][0]))])).status_code == 422
    pull = {"cursor": 0, "pending": [], "hashes": []}
    assert (await client.post("/api/sync/pull", json=pull)).json()["events"] == []
    changes = [space, *map(change, data["valid"]), local]
    for index, event in enumerate(changes):
        event["hlc"] = [100, index]
    assert (await push(changes)).status_code == 200
    assert (await client.post("/api/sync/pull", json=pull)).json()["events"] == changes


async def test_planning_contract_round_trip(client):
    data = json.loads(Path(__file__).with_name("planning.json").read_text(encoding="utf8"))
    space, device = str(uuid4()), str(uuid4())

    def change(payload, index=0):
        return dict(event_id=str(uuid4()), space_id=space, device_id=device, hlc=[100, index],
                    entity_kind="planning", entity_id=payload["id"], op="put", payload=payload, blob_hashes=[])

    async def push(events):
        return await client.post("/api/sync/push", json={"events": events, "cursor": 0})

    changes = [change(p, i) for i, p in enumerate(data["valid"])]
    for p in data["invalid"]:
        assert (await push([change(p)])).status_code == 422
    for edit in [dict(entity_id="different"), dict(blob_hashes=["0"*64])]:
        assert (await push([{**changes[0], **edit}])).status_code == 422
    assert (await push(changes)).status_code == 200
    assert (await push(changes[::-1])).status_code == 200
    result = await client.post("/api/sync/pull", json={"cursor": 0, "pending": [], "hashes": []})
    assert result.json()["events"] == changes


async def test_hub_requires_a_date_for_each_live_task_after_merging_deltas(client):
    space, other, device, task = (str(uuid4()) for _ in range(4))

    def change(field, time, value=None, scope=space):
        key = field + ":" + task
        return dict(event_id=str(uuid4()), device_id=device, space_id=scope, hlc=[time, 0],
                    entity_kind="planning", entity_id=key, op="delete" if value is None else "put",
                    payload={} if value is None else dict(id=key, kind=field, value=value), blob_hashes=[])

    async def push(*events):
        return await client.post("/api/sync/push", json={"events": events, "cursor": 0})

    title = change("task", 1, "Read")
    date = change("date", 2, "2031-03-10")
    assert (await push(title, change("date", 2, "2031-03-10", other))).status_code == 409
    assert (await push(date, title)).status_code == 200
    renamed = change("task", 3, "Read notes")
    moved = change("date", 5, "2031-03-12")
    late = change("date", 4)
    for event in (renamed, moved, late):
        assert (await push(event)).status_code == 200
    remove_date = change("date", 6)
    assert (await push(change("task", 7, "Invalid"), remove_date)).status_code == 409
    result = await client.post("/api/sync/pull", json={"cursor": 0, "pending": [], "hashes": []})
    assert result.json()["events"] == [title, date, renamed, moved, late]
    assert (await push(change("task", 7), remove_date)).status_code == 200
    assert (await push(title, date)).status_code == 200
    deleted = dict(change("task", 9), entity_kind="spaces", entity_id=space)
    assert (await push(change("task", 8, "Discard"), deleted)).status_code == 200
    result = await client.post("/api/sync/pull", json={"cursor": 0, "pending": [], "hashes": []})
    assert result.json()["events"] == [deleted]


def test_summary_note_is_bound_to_one_line_and_contains_no_source_text():
    doc = str(uuid4())
    key = f"{doc}:2:0"
    note = dict(id=key, document_id=doc, unit_index=2, start=0, fingerprint="c"*64, text="My note")
    event = dict(event_id=str(uuid4()), device_id=str(uuid4()), space_id=str(uuid4()), hlc=[1, 0],
                 entity_kind="summary_notes", entity_id=key, op="put", payload=note, blob_hashes=[])
    assert SyncEnvelope.model_validate(event).payload == note
    for patch in (dict(start=1), dict(text=" "), dict(quote="source"), dict(fingerprint="wrong")):
        with pytest.raises(ValueError):
            SyncEnvelope.model_validate(dict(event, payload=dict(note, **patch)))
