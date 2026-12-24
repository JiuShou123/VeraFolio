from dataclasses import dataclass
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


@dataclass(frozen=True)
class Curriculum:
    space_id: UUID
    document: str
    pages: dict[int, list[str]]
    cards: list[dict]
    steps: list[str]
    diagram: QueueDiagram
    estimates: dict[str, int]
    questions: list[dict]
    variants: list[dict]
    rear_topics: set[str]
    tail_cards: list[dict]
    tail_steps: list[str]
    tail_diagram: QueueDiagram
    tail_answers: dict
    tail_variants: dict
    translations: dict[str, str]

    def citation(self, page: int, paragraph: int) -> Citation:
        return {
            "document": self.document, "page": page,
            "page_text": "\n".join(self.pages[page]),
            "passage": self.pages[page][paragraph - 1],
        }
