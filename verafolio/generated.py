import asyncio
import re
from uuid import uuid4

from fastapi import HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.dialects.postgresql import insert

from .quiz import drafts
from .study import digest, fingerprint, source_spans


class Scope(BaseModel, extra="forbid"):
    chapters: set[str] = Field(min_length=1)
    topics: set[str] = Field(min_length=1)
    count: int = Field(strict=True, ge=1, le=30)
    output_language: str = Field(default="zh-CN", pattern="^(zh-CN|en-US)$")


class GenerateQuiz(BaseModel, extra="forbid"):
    generate_quiz: Scope


NUMBER = re.compile(r"(?<![a-zA-Z0-9_.])[-+]?[0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?")


def quiz_lines(body):
    other = []
    for role, _, text in source_spans(body):
        if role != "text":
            continue
        line = text.rstrip("。！？!?.").strip()
        if len(line) < 2 or not any(c.isalnum() for c in line):
            continue
        if "=" in line:
            for prior in other:
                yield prior, None
            other.clear()
            yield line, None
            continue
        quantity = None if re.search(r"[$`]|\\[\[(]", line) else NUMBER.search(line)
        if quantity and any(c.isalpha() for c in line):
            yield line, quantity
        else:
            other.append(line)
    for line in other:
        yield line, None


def recall(line, quantity, seed, english):
    if quantity:
        end = quantity.end()
        clause = re.split(r"[，；;]|,(?![0-9])", line[end:], maxsplit=1)[0]
        blank = line[:quantity.start()] + "____" + clause
        term = quantity[0]
        alternative = next((n[0] for n in NUMBER.finditer(line, end + len(clause)) if n[0] != term), term)
        proposal = alternative if seed % 2 else term
    else:
        phrase = re.search(r"(?:是指|称为|等于|指向|表示|嵌入|是|为|公式|[：:，；/]|\s)\s*(\S.{1,47})$", line)
        if not phrase:
            return (f'Does the source mention “{line}”?' if english else f"原文提到了「{line}」吗？"), "√"
        proposal = term = phrase[1]
        blank = line[:phrase.start(1)] + "____"
    prompt = (f'According to the source, does “{proposal}” fill the blank in “{blank}”?'
              if english else f"按原文，「{blank}」的空格应填「{proposal}」吗？")
    return prompt, "√" if proposal == term else "×"


async def generate_quiz(db, vault, state, scope, verify):
    active = {chapter for unit in state.coverage.values() for chapter in unit}
    if not state.material_space or state.quiz_pending or not scope.chapters <= active:
        raise HTTPException(409, "请先交卷并核对章节范围。")
    pages = await vault.readings(state.id, sorted(scope.chapters), db)
    available = {topic for chapter, _, topics in pages for topic in topics or [chapter]}
    if not scope.topics <= available:
        raise HTTPException(409, "请核对考点范围。")
    bank = await vault.question_bank(db, state.id, [
        {"title": chapter, "citation": source.model_dump(), "topics": topics}
        for chapter, source, topics in pages
    ])
    questions = [
        dict(q, generated=True) for q in bank
        if q["verification_status"] == "user_confirmed" and q["chapter"] in scope.chapters
        and q["topic"] in scope.topics
    ][:scope.count]
    english = scope.output_language == "en-US"
    for chapter, source, topics in pages:
        if len(questions) == scope.count:
            break
        matches = [topic for topic in topics or [chapter] if topic in scope.topics]
        if not matches:
            continue
        version = fingerprint(source.model_dump())
        for line, quantity in quiz_lines(source.page_text):
            if len(questions) == scope.count:
                break
            topic = matches[len(questions) % len(matches)]
            expression = re.fullmatch(r"(\d{1,8}\s*[-+*]\s*\d{1,8})\s*=\s*(-?\d{1,16})", line)
            identity = [str(source.document_id), source.page, line]
            key = digest(["arithmetic" if expression else "recall", *identity, version, topic, scope.output_language])
            if any(q["id"] == "generated-" + key for q in questions):
                continue
            # Preserve arithmetic option order even when the source revision changes.
            order = digest(identity) if expression else key
            seed = int(order[:2], 16)
            if expression:
                lhs, rhs = expression.groups()
                prompt = lhs + " = ?"
                options = [str(int(rhs) + i - seed % 4) for i in range(4)]
                answer = "ABCD"[seed % 4]
                status = await asyncio.to_thread(verify, f"print({lhs})", options[seed % 4])
            else:
                prompt, answer = recall(line, quantity, seed, english)
                options = ["√", "×"]
                status = "unverified"
            questions.append(dict(
                id="generated-" + key, chapter=chapter, topic=topic,
                prompt=prompt, options=options, answer=answer, generated=True,
                hints=["核对题目条件。", "按原文逐项检查。"],
                verification_status=status, explanation=line,
                citation=dict(source.model_dump(mode="json"), passage=line),
            ))
    if len(questions) != scope.count:
        raise HTTPException(409, f"范围内只有 {len(questions)} 道题，请减少题数或扩大范围。")
    values = dict(batch_token=uuid4(), sheet="", revision=0, questions=questions)
    await db.execute(insert(drafts).values(space_id=state.id, **values).on_conflict_do_update(
        index_elements=[drafts.c.space_id], set_=values,
    ))
