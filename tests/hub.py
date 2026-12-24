import asyncio
import sys

from verafolio.__main__ import main
from .course import create_app
from .fake_llm import DeterministicFakeLLM


if __name__ == "__main__":
    model = DeterministicFakeLLM(fail_once="--interrupt-stream" in sys.argv, delay=2.3)
    asyncio.run(main(create_app, model), loop_factory=asyncio.SelectorEventLoop)
