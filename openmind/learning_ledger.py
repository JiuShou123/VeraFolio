import re
from collections import Counter
from collections.abc import Mapping, Sequence
from collections.abc import Set as AbstractSet
from dataclasses import dataclass, replace
from typing import Literal
from uuid import UUID

type ConfidenceFlag = Literal["confident", "uncertain", "unknown", "self_skipped", "unanswered"]


@dataclass(frozen=True)
class Answer:
    choice: str | None
    confidence: ConfidenceFlag


@dataclass(frozen=True)
class Attempt(Answer):
    batch_token: UUID
    question_id: str
    topic: str
    correct: bool | None
    verification_status: Literal["curated", "user_confirmed", "rule_verified", "unverified"]
    variant: bool = False
    hints_used: int = 0
    solution_viewed: bool = False


def parse_sheet(sheet: str, choices: Sequence[str]) -> list[Answer]:
    flags: dict[str, ConfidenceFlag] = {
        "": "unanswered",
        "稍后": "unanswered",
        "?": "unknown",
        "跳": "self_skipped",
    }
    tokens = re.split(r"\r\n|[,，\r\n]", sheet)
    preview = []
    for i, token in enumerate(tokens):
        if i >= len(choices):
            raise ValueError(f"第 {i + 1} 项超出题数")
        token = token.strip().upper().translate(str.maketrans("ＡＢＣＤ？", "ABCD?"))
        if token in flags:
            preview.append(Answer(None, flags[token]))
        else:
            choice = token.removesuffix("?")
            if len(choice) != 1 or choice not in choices[i]:
                raise ValueError(f"第 {i + 1} 项无法识别")
            preview.append(Answer(choice, "uncertain" if token != choice else "confident"))
    return preview + [Answer(None, "unanswered")] * (len(choices) - len(tokens))


def submit(
    questions: Sequence[dict],
    sheet: str,
    batch_token: UUID,
    *,
    confirm_blanks: bool = False,
    history: Sequence[Attempt] = (),
    suspended: AbstractSet[str] = frozenset(),
) -> list[Attempt]:
    if any(a.batch_token == batch_token for a in history):
        return []
    choices = ["√×" if q["options"] == ["√", "×"] else "ABCD" for q in questions]
    answers = parse_sheet(sheet, choices)
    if not confirm_blanks and any(a.confidence == "unanswered" for a in answers):
        raise ValueError("请补全答案或确认留空")
    return [
        Attempt(
            a.choice,
            a.confidence,
            batch_token,
            question["id"],
            question["topic"],
            a.choice == question["answer"]
            if a.choice
            and question["answer"] is not None
            and question["verification_status"] != "unverified"
            and question["topic"] not in suspended
            else None,
            question["verification_status"],
            question.get("variant", False),
            solution_viewed=question["verification_status"] == "user_confirmed",
        )
        for question, a in zip(questions, answers, strict=True)
    ]


@dataclass(frozen=True)
class IndependentRetestPassRate:
    total: int
    passed: int = 0
    not_started: int = 0
    assisted: int = 0
    missing: int = 0
    failed: int = 0
    abandoned: int = 0


@dataclass(frozen=True)
class Replay:
    counts: dict[str, int]
    mastery: dict[str, str]
    queue: list[str]
    retest: IndependentRetestPassRate


def replay(
    history: Sequence[Attempt],
    batch_token: UUID,
    *,
    missing: AbstractSet[str] = frozenset(),
    suspended: AbstractSet[str] = frozenset(),
    answer_keys: Mapping[tuple[UUID, str], str | None] | None = None,
    disputed: AbstractSet[tuple[UUID, str]] = frozenset(),
) -> Replay:
    counts = Counter()
    mastery = {}
    seen = set()
    last_pass = {}
    weak = {}
    for a in history:
        mastery.setdefault(a.topic, "unverified")
        identity = (a.topic, a.question_id)
        unseen = identity not in seen
        seen.add(identity)
        if a.topic in suspended:
            mastery[a.topic] = "conflict_suspended"
            continue
        key = (a.batch_token, a.question_id)
        if key in disputed:
            if mastery[a.topic] == "unverified":
                mastery[a.topic] = "conflict_suspended"
            continue
        if a.verification_status == "unverified":
            if a.batch_token == batch_token:
                counts["unverified"] += 1
            continue
        if answer_keys and key in answer_keys:
            answer = answer_keys[key]
            if answer is None:
                if mastery[a.topic] == "unverified":
                    mastery[a.topic] = "conflict_suspended"
                continue
            if a.choice:
                a = replace(a, correct=a.choice == answer)
        if a.choice and a.correct is None:
            mastery[a.topic] = "conflict_suspended"
            continue
        if a.batch_token == batch_token:
            outcome = a.confidence if a.correct is None else "right" if a.correct else "wrong"
            counts[outcome] += 1
        deferred = a.confidence in ("unanswered", "self_skipped")
        independent = (
            unseen and a.confidence == "confident" and not (a.hints_used or a.solution_viewed)
        )
        if a.variant and unseen and weak.get(a.topic) in ("missing", "not_started"):
            if deferred:
                weak[a.topic] = "abandoned"
            elif not a.correct:
                weak[a.topic] = "failed"
            else:
                weak[a.topic] = "passed" if independent else "assisted"
        if deferred:
            continue
        previous = last_pass.pop(a.topic, None)
        if not a.correct:
            mastery[a.topic] = "needs_remediation"
        elif not independent:
            mastery[a.topic] = "needs_verification"
        else:
            last_pass[a.topic] = a
            mastery[a.topic] = (
                "provisionally_mastered"
                if previous and (a.variant or previous.variant)
                else "verified_once"
            )
        if a.batch_token == batch_token and (not a.correct or not independent):
            weak[a.topic] = "missing" if a.topic in missing else "not_started"

    queue = [
        topic
        for state in ("needs_remediation", "needs_verification")
        for topic in weak
        if mastery[topic] == state
    ]
    rate = IndependentRetestPassRate(len(weak), **Counter(weak.values()))
    return Replay(dict(counts), mastery, queue, rate)
