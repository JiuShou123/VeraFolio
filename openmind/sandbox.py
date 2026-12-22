import subprocess
import time
from abc import ABC, abstractmethod
from typing import Literal
from uuid import uuid4

from verifier.runner import calculate


class VerificationSandbox(ABC):
    def verify_variant(
        self, script: str | None, expected_answer: str, timeout_ms: int
    ) -> Literal["rule_verified", "unverified"]:
        if type(timeout_ms) is not int or timeout_ms <= 0:
            return "unverified"
        if type(script) is not str or not 0 < len(script) <= 512 or not script.isascii():
            return "unverified"
        budget_ms = min(timeout_ms, 5000)
        deadline = time.monotonic_ns() + budget_ms * 1_000_000
        try:
            answer = self._run(script, budget_ms)
        except (ArithmeticError, SyntaxError, ValueError, OSError, subprocess.SubprocessError):
            return "unverified"
        if answer != expected_answer or time.monotonic_ns() >= deadline:
            return "unverified"
        return "rule_verified"

    @abstractmethod
    def _run(self, script: str, timeout_ms: int) -> str: ...


class LocalDeterministicSandboxAdapter(VerificationSandbox):
    def _run(self, script: str, timeout_ms: int) -> str:
        return str(calculate(script))


class DockerSandboxAdapter(VerificationSandbox):
    def _run(self, script: str, timeout_ms: int) -> str:
        name = f"openmind-verify-{uuid4().hex}"
        command = [
            "docker",
            "run",
            "--rm",
            "-i",
            "--init",
            "--name",
            name,
            "--pull=never",
            "--network=none",
            "--read-only",
            "--user=65534:65534",
            "--cap-drop=ALL",
            "--security-opt=no-new-privileges",
            "--cpus=0.5",
            "--memory=128m",
            "--memory-swap=128m",
            "--pids-limit=32",
            "openmind-verifier:1",
        ]
        try:
            result = subprocess.run(
                command,
                input=script.encode("ascii"),
                stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL,
                check=True,
                timeout=timeout_ms / 1000,
            )
        except subprocess.TimeoutExpired:
            # Killing the CLI leaves the container running until it exits.
            subprocess.run(
                ["docker", "rm", "--force", name],
                check=False,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=2,
            )
            raise
        return result.stdout.decode("ascii").removesuffix("\n")
