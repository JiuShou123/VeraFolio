import json
from dataclasses import asdict
from pathlib import Path

import pytest

from verafolio.learning_ledger import plan_sprint, proactive_brief, replay, submit


@pytest.mark.parametrize(
    "case",
    json.loads(Path(__file__).with_name("brief.json").read_text(encoding="utf-8")),
    ids=lambda case: case["name"],
)
def test_proactive_brief(case):
    assert proactive_brief(**case["input"]) == case["expected"]


@pytest.mark.parametrize(
    "case",
    json.loads(Path(__file__).with_name("ledger.json").read_text(encoding="utf-8")),
    ids=lambda case: case["name"],
)
def test_shared_ledger(case):
    if "error" in case:
        with pytest.raises(ValueError) as raised:
            submit(**case["batches"][0])
        assert str(raised.value) == case["error"]
        return
    history = []
    for batch in case["batches"]:
        history.extend(submit(**batch, history=history))
        assert submit(**batch, history=history) == []
    options = case["options"]
    if "disputed" in options:
        options["disputed"] = set(map(tuple, options["disputed"]))
    if "answer_keys" in options:
        options["answer_keys"] = {(b, q): key for b, q, key in options["answer_keys"]}
    result = replay(history, case["batches"][0]["batch_token"], **options)
    sprint = asdict(plan_sprint(case["estimates"], result, **case["plan"]))
    assert {
        **asdict(result),
        "skipped": sorted(result.skipped),
        "sprint": sprint,
    } == case["expected"]
