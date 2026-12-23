import json
from dataclasses import asdict
from pathlib import Path

import pytest

from openmind.learning_ledger import plan_sprint, replay, submit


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
    del sprint["page_keys"]
    assert {
        **asdict(result),
        "skipped": sorted(result.skipped),
        "evidence": {k: [a.question_id for a in v] for k, v in result.evidence.items()},
        "sprint": sprint,
    } == case["expected"]
