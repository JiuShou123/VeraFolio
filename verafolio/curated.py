import json
from pathlib import Path
from typing import NotRequired, TypedDict
from uuid import UUID


class Citation(TypedDict):
    document_id: NotRequired[UUID]
    label: NotRequired[str]
    figure_hashes: NotRequired[list[str]]
    document: str
    page: int
    page_text: str
    passage: str


class QueueDiagram(TypedDict):
    path: list[int]
    rear: int
    captions: list[str]
    notes: list[str]


_demo = json.loads(Path(__file__).with_suffix(".json").read_text(encoding="utf-8"))
_tail = _demo["tail"]
SEED_COVERAGE = _demo["coverage"]
ESTIMATES = _demo["estimates"]
PAGES = dict(enumerate(_demo["pages"], 1))
DIAGRAM: QueueDiagram = _demo["diagram"]
TAIL_DIAGRAM: QueueDiagram = _tail["diagram"]
STEPS = _demo["steps"]
TAIL_STEPS = [STEPS[0], *_tail["steps"]]
TAIL_CARDS = _tail["cards"]


def citation(page: int, paragraph: int) -> Citation:
    return {
        "document": _demo["document"],
        "page": page,
        "page_text": "\n".join(PAGES[page]),
        "passage": PAGES[page][paragraph - 1],
    }


def _sourced(items):
    return [{**item, "citation": citation(**item["citation"])} for item in items]


CARDS = _sourced(_demo["cards"])
QUESTIONS = _sourced(_demo["questions"])
VARIANTS = _sourced(_demo["variants"])
TAIL_ANSWERS = {
    (q["id"], q["topic"]): (tail["answer"], tail["explanation"])
    for q in QUESTIONS
    if (tail := _tail["questions"].get(q["id"]))
}
TAIL_VARIANTS = {
    (q["id"], q["topic"]): (tail["prompt"], tail["answer"], tail["hints"], tail["explanation"])
    for q in VARIANTS
    if (tail := _tail["questions"].get(q["id"]))
}
REAR_TOPICS = {topic for _, topic in TAIL_ANSWERS}

SAMPLE_CANDIDATES = [
    {
        "topic": "栈的先进后出",
        "parent_id": "stack-order",
        "prompt": "空栈从小到大压入 1 到 12，弹出 4 项，再依次压入 13、14。接下来连续出栈，第 3 项是多少？",
        "options": ["7", "8", "9", "10"],
        "answer": "B",
        "hints": [
            "确定最后入栈的两项各自的出栈次序。",
            "14 和 13 依次出栈后，栈顶恢复到首次弹出 4 项后的位置。",
        ],
        "explanation": "12、11、10、9 已出栈。再次出栈时，14 和 13 先后弹出，第 3 个出栈元素为 8。",
        "script": "print(12 - 4)",
    },
    {
        "topic": "共享栈",
        "parent_id": "shared-stack",
        "prompt": "共享栈两栈顶在下标 3 和 10。若右栈还需压入 2 项，左栈现在最多能压入几项？",
        "options": ["2", "3", "4", "5"],
        "answer": "C",
        "hints": ["计算两个栈顶之间的空位数。", "下标 4 至 9 可用，其中须为右栈预留两个位置。"],
        "explanation": "空位数为 10 − 3 − 1 = 6。为右栈预留 2 个位置后，左栈至多可再压入 4 项。",
    },
]
