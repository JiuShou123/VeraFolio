import json

import gdb


ids = {}


def snapshot(line, step):
    variables, arrays, nodes, edges = {}, {}, {}, {}
    numbers = (gdb.TYPE_CODE_INT, gdb.TYPE_CODE_BOOL, gdb.TYPE_CODE_FLT, gdb.TYPE_CODE_ENUM)

    def visit(name, value):
        t = value.type.strip_typedefs()
        if t.code in numbers:
            variables[name] = str(value)
        elif t.code == gdb.TYPE_CODE_ARRAY:
            lo, hi = t.range()
            if hi - lo >= 64:
                raise ValueError("array limit")
            if t.target().strip_typedefs().code in numbers:
                arrays[name] = [str(value[i]) for i in range(lo, hi + 1)]
            else:
                for i in range(lo, hi + 1):
                    visit(f"{name}[{i}]", value[i])
        elif t.code == gdb.TYPE_CODE_PTR:
            if int(value) == 0:
                edges[name] = None
            elif t.target().strip_typedefs().code in numbers:
                variables["*" + name] = str(value.dereference())
            elif t.target().strip_typedefs().code == gdb.TYPE_CODE_STRUCT:
                visit(name, value.dereference())
        elif t.code == gdb.TYPE_CODE_STRUCT:
            key = ids.setdefault(int(value.address), f"n{len(ids) + 1}")
            edges[name] = key
            if key in nodes:
                return
            if len(nodes) == 32:
                raise ValueError("node limit")
            nodes[key] = ""
            labels = []
            for field in t.fields():
                if not field.name or field.artificial:
                    continue
                item = value[field.name]
                if item.type.strip_typedefs().code in numbers:
                    labels.append(str(item) if field.name in ("value", "data", "val") else f"{field.name}={item}")
                else:
                    visit(f"{key}.{field.name}", item)
            nodes[key] = ", ".join(labels) or t.name

    block = gdb.selected_frame().block()
    while not block.is_static:
        for symbol in block:
            if (symbol.is_variable or symbol.is_argument) and symbol.line <= line:
                visit(symbol.name, symbol.value(gdb.selected_frame()))
        block = block.superblock
    return dict(step=step, line=line, event="line", stack_vars=variables, array_slots=arrays,
                heap_nodes=nodes, pointer_edges=edges)


stops = []
gdb.events.stop.connect(stops.append)
gdb.execute("set disable-randomization off")
gdb.execute("set debuginfod enabled off")
gdb.execute("skip -gfile /usr/*")
gdb.execute("start < input > /dev/null 2>&1")
frames = []
study = gdb.selected_frame().find_sal().symtab.fullname()
pending = []
limit = int(gdb.parse_and_eval("$limit"))
while gdb.selected_inferior().pid:
    frame = gdb.selected_frame()
    location = frame.find_sal()
    if len(frames) + len(pending) > limit:
        raise ValueError("step limit")
    # A call completes only after the debugger returns to its caller.
    if pending and pending[-1][0] == frame:
        _, line = pending.pop()
        frames.append(snapshot(line, len(frames) + 1))
    if not location.symtab or location.symtab.fullname() != study:
        if not pending:
            break
        gdb.execute("finish")
    else:
        pending.append((frame, location.line))
        gdb.execute("step")
    if isinstance(stops[-1], gdb.SignalEvent):
        raise ValueError("program interrupted")
    if not gdb.selected_inferior().pid:
        break
    if not frame.is_valid() and pending[-1][0] is frame:
        pending.pop()
    if not pending:
        break

with open("frames", "w") as out:
    json.dump(frames, out)
