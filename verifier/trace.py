import json
import os
import subprocess
import sys
from pathlib import Path


def native(language, source, numbers, limit):
    compiler = {"c": "gcc", "cpp": "g++"}[language]
    file = "study." + language
    Path(file).write_text(source)
    Path("input").write_text(" ".join(map(str, numbers)) + "\n")
    subprocess.run(
        [compiler, "-O0", "-g", "-ftrivial-auto-var-init=zero", file, "-o", "study"],
        stdout=subprocess.DEVNULL, check=True, timeout=4,
    )
    subprocess.run(
        ["gdb", "-nx", "-batch", "-iex", "set auto-load off", "-ex", f"set $limit = {limit}",
         "-x", "/native.py", "./study"],
        stdout=subprocess.DEVNULL, check=True, timeout=4,
    )
    return Path("frames").read_bytes()


class Node:
    def __init__(self, value):
        self.value = value


def python(source, numbers, limit):
    frames, previous, allocated = [], {}, {}
    scalars = (int, float, str, bool)

    def collect(frame, event, arg):
        if frame.f_code.co_filename != "study.py" or event not in ("line", "return"):
            return collect
        line = previous.pop(frame, None)
        if event == "line":
            previous[frame] = frame.f_lineno
        if line is None:
            return collect
        if len(frames) == limit:
            raise ValueError("step limit")
        variables, arrays, nodes, edges = {}, {}, {}, {}

        active = set()

        def visit(name, obj):
            if isinstance(obj, scalars):
                variables[name] = str(obj)
            elif obj is None:
                edges[name] = None
            elif isinstance(obj, (list, tuple)):
                if len(obj) > 64 or id(obj) in active:
                    raise ValueError("oversized or recursive array")
                if all(isinstance(x, scalars) for x in obj):
                    arrays[name] = list(map(str, obj))
                else:
                    active.add(id(obj))
                    for i, item in enumerate(obj):
                        visit(f"{name}[{i}]", item)
                    active.remove(id(obj))
            elif not callable(obj) and hasattr(obj, "__dict__") and type(obj).__module__ != "builtins":
                # Keep a reference so allocation addresses cannot be recycled between snapshots.
                key, _ = allocated.setdefault(id(obj), (f"n{len(allocated) + 1}", obj))
                edges[name] = key
                if key in nodes:
                    return
                if len(nodes) == 32:
                    raise ValueError("node limit")
                nodes[key] = ""
                labels = []
                for field, item in vars(obj).items():
                    if isinstance(item, scalars):
                        labels.append(str(item) if field in ("value", "val", "data") else f"{field}={item}")
                    else:
                        visit(f"{key}.{field}", item)
                nodes[key] = ", ".join(labels) or type(obj).__name__

        for name, value in frame.f_locals.items():
            if not name.startswith("__"):
                visit(name, value)
        frames.append(dict(step=len(frames)+1, line=line, event=event, stack_vars=variables,
                           array_slots=arrays, heap_nodes=nodes, pointer_edges=edges))
        return collect

    code = compile(source, "study.py", "exec")
    sys.settrace(collect)
    exec(code, {"Node": Node, "input": numbers, "__name__": "__main__"})
    sys.settrace(None)
    return json.dumps(frames).encode()


if __name__ == "__main__":
    language, source, numbers, limit = json.load(sys.stdin)
    with os.fdopen(os.dup(1), "wb") as out, open(os.devnull, "wb") as null:
        os.dup2(null.fileno(), 1)
        if language == "python":
            out.write(python(source, numbers, limit))
        else:
            out.write(native(language, source, numbers, limit))
