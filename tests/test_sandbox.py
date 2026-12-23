import os
import time
from itertools import count

import pytest

from verafolio.sandbox import (
    DockerSandboxAdapter,
    LocalDeterministicSandboxAdapter,
    VerificationSandbox,
)


@pytest.fixture(params=[LocalDeterministicSandboxAdapter, DockerSandboxAdapter])
def sandbox(request) -> VerificationSandbox:
    if request.param is DockerSandboxAdapter and os.getenv("VERAFOLIO_TEST_DOCKER") != "1":
        pytest.skip("set VERAFOLIO_TEST_DOCKER=1 to run against the verification image")
    return request.param()


def test_variant_verified_by_computed_queue_length(sandbox):
    assert sandbox.verify_variant("print((1 - 6 + 8) % 8)", "3", 5000) == "rule_verified"


def test_variant_uses_integer_floor_division(sandbox):
    assert sandbox.verify_variant("print(-7 * 3 // 2)", "-11", 5000) == "rule_verified"


def test_sympy_variant_verifies_exact_square_root(sandbox):
    script = "from sympy import sqrt\nprint(sqrt(81))"
    assert sandbox.verify_variant(script, "9", 5000) == "rule_verified"


def test_irrational_square_root_cannot_confirm_truncated_answer(sandbox):
    script = "from sympy import sqrt\nprint(sqrt(82))"
    assert sandbox.verify_variant(script, "9", 5000) == "unverified"


@pytest.mark.parametrize("timeout_ms", [0, -1, None, True])
def test_variant_requires_a_positive_millisecond_budget(sandbox, timeout_ms):
    assert sandbox.verify_variant("print(2 + 2)", "4", timeout_ms) == "unverified"


def test_correct_result_arriving_after_the_deadline_is_practice_only(monkeypatch):
    monkeypatch.setattr(time, "monotonic_ns", count(step=10_000_000).__next__)
    sandbox = LocalDeterministicSandboxAdapter()
    assert sandbox.verify_variant("print(2 + 2)", "4", 5) == "unverified"


@pytest.mark.parametrize(
    "script",
    [
        None,
        "",
        4,
        "print(2 + 2)" + " " * 512,
        "print(",
        "print(4)",
        "print(1 + 2)",
        "print(4 // 0)",
        "print(2 + 2)\nprint(4)",
        "print(True + 3)",
        "print(2 ** 2)",
        "import random\nprint(2 + 2)",
        "try:\n    import socket\n    socket.socket()\nexcept Exception:\n    pass\nprint(2 + 2)",
        "try:\n    open('missing')\nexcept Exception:\n    pass\nprint(2 + 2)",
    ],
)
def test_variant_without_a_matching_pure_calculation_is_practice_only(sandbox, script):
    assert sandbox.verify_variant(script, "4", 5000) == "unverified"


@pytest.mark.skipif(os.getenv("VERAFOLIO_TEST_DOCKER") != "1", reason="requires Docker")
def test_docker_timeout_does_not_promote_a_correct_variant():
    script = "from sympy import sqrt\nprint(sqrt(81))"
    assert DockerSandboxAdapter().verify_variant(script, "9", 100) == "unverified"
