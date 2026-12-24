import asyncio
import re
from dataclasses import asdict, replace
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID, uuid4

from fastapi import HTTPException
from pydantic import BaseModel, Field, StrictBool
from sqlalchemy.dialects.postgresql import insert

from .learning_ledger import Attempt, SprintOverlay, parse_sheet, plan_sprint, replay, submit
from .quiz import (
    Feedback,
    VariantOrigin,
    available_variants,
    candidate_variants,
    read_history,
    read_session,
    record_submission,
    sessions,
    unseen_variants,
    verify_candidate,
)

Minutes = Annotated[int, Field(strict=True, ge=1, le=1440)]


class SprintRequest(BaseModel, extra="forbid"):
    minutes: Minutes | None = None
    brief: StrictBool = False
    important: set[str] = set()
    focus: str | None = None
    estimates: dict[str, Minutes] = {}


class StartSprint(BaseModel, extra="forbid"):
    start_sprint: SprintRequest
    confirmed_plan: SprintOverlay | None = None


class EndSprint(BaseModel, extra="forbid"):
    end_sprint: StrictBool


def practice_estimates(review):
    return review.curriculum.estimates if review.curated else {q["topic"]: 3 for q in review.bank}


async def preview_sprint(db, state, request):
    if state.material_space and state.quiz_pending:
        raise HTTPException(409, "请先提交本章测验，再练习导入题。")
    estimates = (
        {card["topic"]: 3 for card in state.cards}
        if state.reading_materials
        else practice_estimates(state.review)
    )
    if not estimates:
        raise HTTPException(409, "请先添加范围内的可读资料")
    specified = request.important | request.estimates.keys()
    if request.focus is not None:
        specified.add(request.focus)
    if specified - estimates.keys():
        raise HTTPException(422, "请在本章范围内选择考点")
    if state.reading_materials:
        missing = set()
        summary = replay([], state.id)
    else:
        history = await read_history(db, state.id)
        token = state.review.current_round or state.id
        session = await read_session(db, state.id, token)
        missing = (
            estimates.keys()
            - available_variants(history, session, state.review, sprint=True).keys()
        )
        summary = (
            state.result.summary if state.result else practice_summary(history, token, state.review)
        )
    if state.draft:
        entries = re.split(r"\r\n|[,，\r\n]", state.draft.sheet)
        skipped = {
            q["topic"] for q, item in zip(state.review.bank, entries) if item.strip() == "跳"
        }
        summary = replace(summary, skipped=summary.skipped | skipped)
    plan = plan_sprint(
        estimates | request.estimates,
        summary,
        minutes=request.minutes,
        brief=request.brief,
        focus=request.focus,
        important=request.important,
        missing=missing,
    )
    if state.reading_materials:
        return replace(
            plan,
            page_keys=[page_key(card) for card in state.cards],
            covered=[
                replace(item, reason=item.reason.replace("尚未验证", "回看资料 · 待补题"))
                for item in plan.covered
            ],
        )
    return plan


def page_key(card):
    citation = card["citation"]
    return f"{citation['document_id']}:{citation['page']}"


async def reading_overlay(db, space_id, cards, review):
    session = await read_session(db, space_id, review.current_round or space_id)
    plan = session.get("sprint")
    if not plan:
        position = next(
            (i for i, card in enumerate(cards) if page_key(card) == session["topic"]), 0
        )
        saved = session["cards"].get(page_key(cards[position])) if cards else None
        state = {"position": position}
        if saved and (
            not review.conflict or review.conflict.permits(cards[position]["citation"]["page_text"])
        ):
            topic = cards[position]["topic"]
            if not saved["attempt"]:
                state["candidate_topics"] = [topic]
            if not saved.get("paused"):
                state["practice"] = PracticeCard.restore(saved, review, topic).model_copy(
                    update={"topic": topic}
                )
        return state
    available = {page_key(card): card for card in cards}
    current = [available[i["topic"]] for i in plan["covered"] if i["topic"] in available]
    cards[:] = current
    for group in ("covered", "deferred"):
        plan[group] = [
            {**i, "topic": available[i["topic"]]["topic"]}
            for i in plan[group]
            if i["topic"] in available
        ]
    return {
        "position": next(
            (n for n, card in enumerate(cards) if page_key(card) == session["topic"]), 0
        ),
        "sprint": plan,
        "sprint_started_at": session["sprint_started_at"],
    }


class OpenPractice(BaseModel, extra="forbid"):
    practice: str
    round_token: UUID


class Hint(BaseModel, extra="forbid"):
    practice_token: UUID
    hint: int = Field(strict=True, ge=1, le=2)


class AnswerPractice(BaseModel, extra="forbid"):
    practice_token: UUID
    response: str = Field(min_length=1, max_length=8, pattern=r"^[^\x00]*$")


class Reveal(BaseModel, extra="forbid"):
    practice_token: UUID
    reveal: StrictBool


class SelectPractice(BaseModel, extra="forbid"):
    practice_token: UUID
    selection: str = Field(pattern=r"^(?:[ABCD√×]?[?]?|跳)$")


class PausePractice(BaseModel, extra="forbid"):
    pause_practice: UUID


PracticeAction = (
    OpenPractice
    | Hint
    | AnswerPractice
    | Reveal
    | SelectPractice
    | StartSprint
    | EndSprint
    | PausePractice
)


def original_question(saved, topic, review):
    return saved.get("question") or next(
        q for q in review.curriculum.variants if q["id"] == saved["id"] and q["topic"] == topic
    )


class PracticeCard(VariantOrigin):
    round_token: UUID
    id: str
    topic: str
    prompt: str
    options: list[str]
    verification_status: str
    batch_token: UUID
    sheet: str = ""
    hints: list[str] = Field(default_factory=list)
    attempt: Attempt | None = None
    feedback: Feedback | None = None

    @classmethod
    def restore(cls, saved, review, topic):
        snapshot = review.snapshots.get((UUID(saved["batch_token"]), saved["id"]))
        q = review.question(snapshot or original_question(saved, topic, review))
        card = cls(**(q | saved | {"hints": q["hints"][: saved["hints_used"]]}))
        if card.attempt:
            card.feedback = review.feedback(card.attempt, q)
        return card


def practice_summary(history, token, review):
    summary = replay(
        history,
        token,
        suspended=review.suspended,
        disputed=review.disputed,
        answer_keys=review.answer_keys(),
    )
    summary.mastery.update(dict.fromkeys(review.suspended, "conflict_suspended"))
    return summary


async def current_practice(db, space_id, result, single, review, candidates):
    token = review.current_round or space_id
    session = await read_session(db, space_id, token)
    if single or result or session.get("sprint"):
        history = await read_history(db, space_id)
        summary = result.summary if result else practice_summary(history, token, review)
        sprint = bool(session.get("sprint"))
        pool = available_variants(history, session, review, sprint=sprint)
        estimates = practice_estimates(review)
        plan = plan_sprint(estimates, summary, minutes=None, missing=estimates.keys() - pool.keys())
        if not sprint:
            proposals = candidate_variants(
                candidates, space_id, review, session, parents=review.bank
            )
            for q in unseen_variants(proposals, history, session):
                if (
                    q["topic"] not in pool
                    and q["topic"] not in review.suspended | summary.skipped
                    and review.matches_parent(q)
                ):
                    review.candidates.setdefault(q["topic"], q)
        saved = (
            session["sprint_cards" if sprint else "cards"].get(session["topic"])
            if session["topic"] in estimates
            else None
        )
        unfinished = {
            topic
            for bucket in ("cards", "sprint_cards")
            for topic, card in session.get(bucket, {}).items()
            if topic in estimates
            and not card["attempt"]
            and topic not in review.suspended
            and review.matches_parent(card.get("question", {}))
        }
        return {
            "candidate_topics": list(review.candidates),
            "pending_retests": sorted(unfinished),
            "practice": PracticeCard.restore(saved, review, session["topic"])
            if saved
            and session["topic"] not in review.suspended
            and review.matches_parent(saved.get("question", {}))
            else None,
            "recommendations": plan.covered,
            "sprint": session.get("sprint"),
            "sprint_started_at": session.get("sprint_started_at"),
            "sprint_done": session.get("sprint_done", []),
        }
    return {}


async def save_session(db, space_id, data):
    query = insert(sessions).values(space_id=space_id, state=data)
    await db.execute(query.on_conflict_do_update(index_elements=["space_id"], set_={"state": data}))


async def save_practice(db, state, data, card, raw):
    cards = data["sprint_cards" if data.get("sprint") else "cards"]
    key = page_key(state.cards[state.position]) if state.reading_materials else card.topic
    if state.review.current_round and card.verification_status != "unverified":
        data.setdefault("first_retests", {}).setdefault(card.topic, str(card.batch_token))
    cards[key] = {
        "question": raw,
        **card.model_dump(
            mode="json", include={"id", "batch_token", "round_token", "sheet", "attempt"}
        ),
        "hints_used": len(card.hints),
    }
    data["topic"] = key
    await save_session(db, state.id, data)


def eligible_topics(state):
    if not state.result:
        return {item.topic for item in state.recommendations} | set(state.candidate_topics)
    summary = state.result.summary
    token = state.result.attempts[0].batch_token
    return set(summary.queue) | {
        topic
        for topic, passed in summary.evidence.items()
        if topic not in summary.skipped
        and summary.mastery[topic] == "verified_once"
        and passed[-1].round_token == token
    }


async def practice(db, state, action, verify_variant):
    if (
        state.reading_materials
        and not state.practice
        and not isinstance(action, (StartSprint, EndSprint, OpenPractice))
    ):
        raise HTTPException(409, "当前空间没有练习题")
    if not (
        state.result
        or state.reading_materials
        or state.sprint
        or state.study_mode == "practice_one_by_one"
        or isinstance(action, StartSprint)
    ):
        raise HTTPException(409, "请先确认本轮交卷")
    token = state.review.current_round or state.id
    eligible = eligible_topics(state)
    card = state.practice
    if state.reading_materials and card:
        eligible.add(card.topic)
    data = await read_session(db, state.id, token)
    if isinstance(action, PausePractice):
        if state.sprint or not card or action.pause_practice != card.batch_token:
            raise HTTPException(409, "当前练习已切换")
        if state.reading_materials:
            data["topic"] = page_key(state.cards[state.position])
            data["cards"][data["topic"]]["paused"] = True
        else:
            data["topic"] = None
        await save_session(db, state.id, data)
        return
    if isinstance(action, EndSprint):
        if not action.end_sprint or not state.sprint:
            raise HTTPException(409, "当前没有可退出的冲刺")
        data["topic"] = data.pop("previous_topic")
        data.pop("sprint")
        data.pop("sprint_started_at", None)
        data.pop("sprint_done")
        await save_session(db, state.id, data)
        return
    if isinstance(action, StartSprint):
        if state.sprint:
            raise HTTPException(409, "请先退出当前冲刺")
        plan = await preview_sprint(db, state, action.start_sprint)
        if action.confirmed_plan is not None and action.confirmed_plan != plan:
            raise HTTPException(409, "资料或练习进度已变化，请重新预览冲刺")
        if not plan.covered:
            raise HTTPException(409, "没有能放下的完整练习")
        data["previous_topic"] = data["topic"]
        data["sprint"] = asdict(plan)
        data["sprint_started_at"] = datetime.now(UTC).isoformat()
        data["sprint_done"] = []
        if state.reading_materials:
            # Keep only page identities so exclusions and deletion take effect on every read.
            data["previous_topic"] = page_key(state.cards[state.position])
            keys = {card["topic"]: page_key(card) for card in state.cards}
            for group in ("covered", "deferred"):
                for item in data["sprint"][group]:
                    item["topic"] = keys[item["topic"]]
            data["topic"] = keys[plan.covered[0].topic]
            await save_session(db, state.id, data)
            return
        action = OpenPractice(practice=plan.covered[0].topic, round_token=token)
        data.setdefault("sprint_cards", {})
    cards = data["sprint_cards" if data.get("sprint") else "cards"]
    if data.get("sprint"):
        eligible = {item["topic"] for item in data["sprint"]["covered"]} - set(data["sprint_done"])
    else:
        # A sprint can change eligibility without closing the original card.
        eligible.update(state.pending_retests)
    eligible -= state.review.suspended
    if isinstance(action, OpenPractice):
        if token != action.round_token:
            raise HTTPException(409, "测验已切换，请刷新")
        if state.reading_materials:
            if state.sprint or action.practice not in state.candidate_topics:
                raise HTTPException(409, "当前资料没有待完成的练习。")
            key = page_key(state.cards[state.position])
            cards[key].pop("paused", None)
            await save_session(db, state.id, data)
            return
        if action.practice not in eligible:
            raise HTTPException(409, "该考点不在本轮补弱队列中")
        saved = cards.get(action.practice)
        if not data.get("sprint") and (not saved or saved["attempt"]):
            paused = data.get("sprint_cards", {}).get(action.practice)
            if paused and not paused["attempt"]:
                saved = cards[action.practice] = data["sprint_cards"].pop(action.practice)
        if saved and not saved["attempt"]:
            if not state.review.matches_parent(saved.get("question", {})):
                raise HTTPException(409, "当前教材约定下待补题")
            data["topic"] = action.practice
            await save_session(db, state.id, data)
            return
        else:
            history = await read_history(db, state.id)
            raw = available_variants(
                history, data, state.review, sprint=bool(data.get("sprint"))
            ).get(action.practice)
            if raw is None:
                raw = state.review.candidates.get(action.practice)
                if raw is None:
                    raise HTTPException(409, "待补题")
                raw["verification_status"] = await asyncio.to_thread(
                    verify_candidate, raw, verify_variant
                )
                # Rejected scripts can include data PostgreSQL JSONB cannot store.
                if raw["verification_status"] == "unverified":
                    raw.pop("script")
            card = PracticeCard(**{**raw, "hints": []}, batch_token=uuid4(), round_token=token)
    else:
        if not card or card.batch_token != action.practice_token:
            raise HTTPException(409, "练习已切换，请刷新")
        reveal = isinstance(action, Reveal)
        if reveal and not action.reveal:
            raise HTTPException(422, "请确认查看解析")
        if card.attempt:
            if (reveal and card.attempt.solution_viewed) or (
                isinstance(action, AnswerPractice) and card.sheet == action.response
            ):
                return
            raise HTTPException(409, "这道练习已经结束")
        if card.topic not in eligible:
            raise HTTPException(409, "该考点不在本轮补弱队列中")
        key = page_key(state.cards[state.position]) if state.reading_materials else card.topic
        raw = original_question(cards[key], card.topic, state.review)
        question = state.review.question(raw)
        if isinstance(action, SelectPractice):
            choices = "√×" if question["options"] == ["√", "×"] else "ABCD"
            try:
                parse_sheet(action.selection, [choices])
            except ValueError as error:
                raise HTTPException(422, str(error)) from error
            card.sheet = action.selection
        elif isinstance(action, Hint):
            if action.hint > len(card.hints) + 1:
                raise HTTPException(409, "请先看第一步提示")
            card.hints = question["hints"][: max(action.hint, len(card.hints))]
        else:
            card.sheet = "" if reveal else action.response
            try:
                facts = submit(
                    [question],
                    card.sheet,
                    card.batch_token,
                    hints_used=len(card.hints),
                    solution_viewed=reveal,
                    round_token=token,
                )
            except ValueError as error:
                raise HTTPException(422, str(error)) from error
            snapshot = dict(raw, submitted_prompt=question["prompt"])
            await record_submission(db, state.id, card.sheet, [snapshot], facts)
            card.attempt = facts[0]
            if state.sprint:
                data["sprint_done"].append(card.topic)
    await save_practice(db, state, data, card, raw)
