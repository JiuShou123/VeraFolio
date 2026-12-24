import asyncio
import json
from dataclasses import dataclass

from httpx import ReadError

from verafolio.tutor import NewVariant


@dataclass
class DeterministicFakeLLM:
    fail_once: bool = False
    delay: float = 0
    provider = "本机演示（不联网）"
    model = "verafolio-test"
    client = None

    async def stream(self, question, passages, model, manifest):
        await asyncio.sleep(self.delay)
        if isinstance(question, NewVariant):
            yield json.dumps(
                {
                    "prompt": "根据原文，以下哪项与资料一致？",
                    "options": [
                        passages[0],
                        "以上内容已被原文否定",
                        "本页只列出例题",
                        "无法从本页判断",
                    ],
                    "answer": "A",
                    "hints": ["回到本页的原文。", "留意条件与结论的对应关系。"],
                    "explanation": "第一项与原文一致。",
                }
            )
            return
        if not passages:
            yield f"{manifest['count']} · " + "、".join(d["name"] for d in manifest["documents"])
            return
        yield "根据原文，"
        if self.fail_once:
            self.fail_once = False
            raise ReadError("stream interrupted")
        yield passages[0]
