import json
from contextlib import asynccontextmanager
from pathlib import Path
from uuid import UUID

from sqlalchemy import inspect, insert
from verafolio.curated import Citation, Curriculum, QueueDiagram
from verafolio.main import create_app as build_app, spaces

CURATED_ID = UUID("00000000-0000-4000-8000-000000000408")
_demo = json.loads(Path(__file__).with_name("curated.json").read_text(encoding="utf-8"))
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


course = Curriculum(
    CURATED_ID, _demo["document"], PAGES, CARDS, STEPS, DIAGRAM, ESTIMATES, QUESTIONS,
    VARIANTS, REAR_TOPICS, TAIL_CARDS, TAIL_STEPS, TAIL_DIAGRAM, TAIL_ANSWERS, TAIL_VARIANTS,
    json.loads(Path(__file__).with_name("curated-en.json").read_text(encoding="utf-8")),
)


def create_app(database_url, **options):
    if "candidates" not in options:
        options["candidates"] = [dict(q, space_id=CURATED_ID, sample=True) for q in SAMPLE_CANDIDATES]
    app = build_app(database_url, curriculum=course, **options)
    lifespan = app.router.lifespan_context

    @asynccontextmanager
    async def seeded(app):
        engine = app.state.vault.engine
        async with engine.connect() as db:
            first = not await db.run_sync(lambda conn: inspect(conn).has_table("spaces"))
        async with lifespan(app):
            if first:
                async with engine.begin() as db:
                    await db.execute(insert(spaces).values(
                        id=CURATED_ID, subject=_demo["subject"], chapter=_demo["chapter"], coverage=SEED_COVERAGE
                    ))
            yield

    app.router.lifespan_context = seeded
    return app
