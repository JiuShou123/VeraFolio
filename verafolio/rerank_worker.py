"""Keep the optional, local-only Cross-Encoder out of the Hub process."""
import asyncio
import json
import math
import os
import sys
import subprocess
from pathlib import Path


class Reranker:
    idle_seconds = 300

    def __init__(self):
        self.model = os.getenv("VERAFOLIO_RERANK_MODEL")
        self.lock = asyncio.Lock()
        self.worker = self.timer = None

    async def close(self):
        async with self.lock:
            await self._stop()

    async def _stop(self):
        if self.timer:
            self.timer.cancel()
            self.timer = None
        if self.worker:
            self.worker.kill()
            await asyncio.to_thread(self.worker.wait)
            self.worker.stdin.close()
            self.worker.stdout.close()
            self.worker = None

    @staticmethod
    def _exchange(worker, query, passages):
        worker.stdin.write(json.dumps([query, passages]).encode() + b"\n")
        worker.stdin.flush()
        return json.loads(worker.stdout.readline(65536))

    async def score(self, query, passages):
        if not self.model or not passages:
            return None
        async with self.lock:
            if self.timer:
                self.timer.cancel()
            try:
                async with asyncio.timeout(15):
                    if not self.worker:
                        self.worker = subprocess.Popen(
                            [sys.executable, "-m", __name__, self.model],
                            stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                            stderr=subprocess.DEVNULL,
                        )
                    values = await asyncio.to_thread(self._exchange, self.worker, query, passages)
                    if (not isinstance(values, list) or len(values) != len(passages)
                            or any(type(v) not in (float, int) or not math.isfinite(v) for v in values)):
                        raise ValueError("Invalid rank scores")
                    self.timer = asyncio.get_running_loop().call_later(
                        self.idle_seconds, lambda: asyncio.create_task(self.close())
                    )
                    return values
            except asyncio.CancelledError:
                await self._stop()
                raise
            except (OSError, ValueError, OverflowError):
                await self._stop()
                return None


if __name__ == "__main__":
    os.environ["HF_HUB_OFFLINE"] = "1"
    model_path = Path(sys.argv[1])
    if not model_path.is_dir():
        raise SystemExit(1)
    from sentence_transformers import CrossEncoder

    encoder = CrossEncoder(str(model_path), local_files_only=True)
    for line in sys.stdin.buffer:
        query, passages = json.loads(line)
        scores = encoder.predict([(query, passage) for passage in passages])
        print(json.dumps([float(score) for score in scores], allow_nan=False), flush=True)
