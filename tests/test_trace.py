import os

import pytest

from verafolio.sandbox import DockerSandboxAdapter


docker = pytest.mark.skipif(os.getenv("VERAFOLIO_TEST_DOCKER") != "1", reason="requires Docker")


@docker
@pytest.mark.parametrize("language", ["c", "cpp"])
def test_native_cycle_and_arrays(language):
    source = """#include <stdio.h>
typedef struct Node {int value; struct Node* next;} Node;
int main(void) {
    int a[2] = {0, 1};
    scanf("%d", &a[0]);
    Node x = {a[0], NULL};
    Node y = {9, &x};
    Node *head = &x;
    x.next = &y;
    return 0;
}"""
    frames = DockerSandboxAdapter().trace(language, source, [7])
    linked = next(f for f in frames if f.line == 9)
    assert linked.array_slots["a"] == ["7", "1"]
    head = linked.pointer_edges["head"]
    tail = linked.pointer_edges[f"{head}.next"]
    assert linked.pointer_edges[f"{tail}.next"] == head
    assert linked.heap_nodes == {head: "7", tail: "9"}
    assert frames[linked.step - 2].pointer_edges[f"{head}.next"] is None


@docker
def test_native_mutations_inside_a_helper_are_individually_visible():
    source = """struct Node { int value; Node* next; };
void connect(Node* a, Node* b) {
    a->next = b;
    b->next = a;
}
int main(){
    Node first = {3, nullptr};
    Node second = {4, nullptr};
    connect(&first, &second);
    return 0;
}"""
    frames = DockerSandboxAdapter().trace("cpp", source, [])
    linked = next(f for f in frames if f.line == 3)
    a, b = linked.pointer_edges["a"], linked.pointer_edges["b"]
    assert linked.pointer_edges[f"{a}.next"] == b
    assert linked.pointer_edges[f"{b}.next"] is None
    assert frames[linked.step].pointer_edges[f"{b}.next"] == a
    assert frames[-1].pointer_edges["first"] == a


@docker
def test_python_tracks_cycle_allocation_input_and_stack_across_runs():
    source = """a = Node(input[0])
b = Node(input[1])
a.next = b
b.prev = a
a.balance = -1
total = a.value + b.value
input[1] = total"""
    engine = DockerSandboxAdapter()
    frames = engine.trace("python", source, [3, 5])
    assert frames == engine.trace("python", source, [3, 5])
    assert frames[2].line == 3
    assert frames[2].pointer_edges == {"a": "n1", "b": "n2", "n1.next": "n2"}
    assert frames[-1].pointer_edges["n2.prev"] == "n1"
    assert frames[-1].array_slots["input"] == ["3", "8"]
    assert frames[-1].stack_vars["total"] == "8"
    assert frames[-1].heap_nodes["n1"] == "3, balance=-1"


@pytest.mark.parametrize(("language", "source"), [
    ("python", "i=0\nwhile i < 20:\n    i += 1"),
    ("python", "a = bytearray(300_000_000)"),
    ("c", "int main(){\n int x=0;\n while (x<20)\n   x++;\n return 0;\n}"),
    ("cpp", "int main(){\n int *p = new int[100000000]();\n return 0;\n}"),
])
@docker
def test_exhaustion_never_returns_partial_trace(language, source):
    with pytest.raises(ValueError):
        DockerSandboxAdapter().trace(language, source, [], max_steps=6)


@docker
def test_wall_timeout_and_output_budget():
    with pytest.raises(TimeoutError):
        DockerSandboxAdapter().trace("python", "while True: pass", [], timeout_ms=100)
    with pytest.raises(ValueError):
        DockerSandboxAdapter().trace("python", "a = 'x' * 1200000", [])
