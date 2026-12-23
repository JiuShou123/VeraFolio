import asyncio
import re
from uuid import uuid4

from fastapi import HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.dialects.postgresql import insert

from .quiz import drafts
from .study import digest


class Scope(BaseModel, extra="forbid"):
    chapters: set[str] = Field(min_length=1)
    topics: set[str] = Field(min_length=1)
    count: int = Field(strict=True, ge=1, le=30)
    output_language: str = Field(default="zh-CN", pattern="^(zh-CN|en-US)$")


class GenerateQuiz(BaseModel, extra="forbid"):
    generate_quiz: Scope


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
        matches = [topic for topic in topics or [chapter] if topic in scope.topics]
        if not matches:
            continue
        for line in re.findall(r"[^\s。！？!?][^\n。！？!?]*?(?=[。！？!?]|\.(?:\s|$)|$)", source.page_text, re.M):
            if len(questions) == scope.count:
                break
            if len(line) < 2:
                continue
            key = digest([str(source.document_id), source.page, line])
            if any(q["id"] == "generated-" + key for q in questions):
                continue
            seed = int(key[:2], 16)
            expression = re.fullmatch(r"(\d{1,8}\s*[-+*]\s*\d{1,8})\s*=\s*(-?\d{1,16})", line)
            if expression:
                lhs, rhs = expression.groups()
                prompt = lhs + " = ?"
                options = [str(int(rhs) + i - seed % 4) for i in range(4)]
                answer = "ABCD"[seed % 4]
                status = await asyncio.to_thread(verify, f"print({lhs})", options[seed % 4])
            else:
                cut = len(line) // 2
                first, last = line[:cut], line[cut:]
                proposal = first if seed % 2 else last
                prompt = (f'Does “{proposal}” immediately follow “{first}”?' if english
                          else f"原文中「{first}」之后紧接的是「{proposal}」吗？")
                options = ["√", "×"]
                answer = "√" if proposal == last else "×"
                status = "unverified"
            questions.append(dict(
                id="generated-" + key, chapter=chapter, topic=matches[len(questions) % len(matches)],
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
