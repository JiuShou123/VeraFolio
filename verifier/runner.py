import ast
import operator
from math import isqrt


_OPERATIONS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
}


def _integer(expr: ast.expr) -> int:
    match expr:
        case ast.Constant(value=n) if type(n) is int:
            return n
        case ast.UnaryOp(ast.USub(), operand):
            return -_integer(operand)
        case ast.BinOp(left, op, right) if type(op) in _OPERATIONS:
            return _OPERATIONS[type(op)](_integer(left), _integer(right))
    raise ValueError


def calculate(script: str, sqrt=isqrt) -> int:
    # Read arithmetic as data. No candidate source is ever executed.
    match ast.parse(script).body:
        case [ast.Expr(ast.Call(ast.Name("print"), [ast.BinOp() as expr], []))]:
            return _integer(expr)
        case [
            ast.ImportFrom("sympy", [ast.alias("sqrt", None)], 0),
            ast.Expr(ast.Call(ast.Name("print"), [ast.Call(ast.Name("sqrt"), [expr], [])], [])),
        ]:
            n = _integer(expr)
            if isqrt(n) ** 2 == n:
                return int(sqrt(n))
    raise ValueError


if __name__ == "__main__":
    import signal
    import sys

    signal.alarm(5)
    from sympy import sqrt

    print(calculate(sys.stdin.read(513), sqrt))
