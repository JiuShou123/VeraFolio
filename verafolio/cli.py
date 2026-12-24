import argparse
import json
import os
import socket
import sqlite3
import sys
import tempfile
from contextlib import closing
from pathlib import Path

import httpx

from .sandbox import DockerSandboxAdapter


def model_status():
    address = os.getenv("VERAFOLIO_LLM_BASE_URL")
    if not address:
        return "missing"
    try:
        url = httpx.URL(address)
        if not url.host or url.userinfo or url.query or url.fragment or not (
            url.scheme == "https"
            or url.scheme == "http" and url.host in ("localhost", "127.0.0.1", "::1")
        ):
            return "invalid"
        key = os.getenv("VERAFOLIO_LLM_API_KEY")
        headers = {"Authorization": f"Bearer {key}"} if key else {}
        with httpx.Client(base_url=url, timeout=5, trust_env=False) as client:
            response = client.get("models", headers=headers).raise_for_status()
            if not isinstance(response.json()["data"], list):
                return "invalid"
    except (ValueError, TypeError, KeyError, httpx.InvalidURL):
        return "invalid"
    except httpx.HTTPError:
        return "unavailable"
    return "ready"


def doctor(online):
    try:
        with tempfile.TemporaryDirectory() as root, closing(sqlite3.connect(Path(root) / "test.db")) as db:
            db.execute("CREATE TABLE probe AS SELECT 1 AS value")
            db.commit()
            storage = "ready" if db.execute("SELECT value FROM probe").fetchone() == (1,) else "failed"
    except (OSError, sqlite3.Error):
        storage = "failed"
    ports = {}
    for name, default in (("API", "8000"), ("WEB", "5173")):
        try:
            port = int(os.getenv(f"VERAFOLIO_{name}_PORT", default))
            if not 1 <= port <= 65535:
                raise ValueError
            with socket.socket() as sock:
                sock.bind(("127.0.0.1", port))
            ports[name] = "free"
        except ValueError:
            ports[name] = "invalid"
        except OSError:
            ports[name] = "busy"
    verified = DockerSandboxAdapter().verify_variant("print(1+1)", "2", 5000) == "rule_verified"
    return dict(storage=storage, ports=ports, sandbox="ready" if verified else "unavailable",
                model=model_status() if online else "skipped")


def study(args):
    def emit(event, **fields):
        row = dict(event=event, **fields)
        print(json.dumps(row, ensure_ascii=False) if args.format == "json" else fields["text"], flush=True)

    if not args.source:
        emit("error", text="请用 --source 或 VERAFOLIO_SOURCE 指定要检索的本机资料。")
        return 1
    emit("progress", text="正在检索本机资料")
    from .ingestion import parse
    from .vault import search_terms
    from .vectors import InvalidMaterial

    path = Path(args.source)
    try:
        units = parse(path.name, path.read_bytes())
    except (OSError, InvalidMaterial):
        emit("error", text="无法读取资料，请检查文件和格式。")
        return 1
    terms = set(search_terms(args.message))
    hits = []
    for page, unit in enumerate(units, 1):
        for line in unit.text.splitlines():
            score = len(terms.intersection(search_terms(line)))
            if score:
                hits.append((score, page, line))
    if not hits:
        emit("error", text="当前资料没有匹配的段落。")
        return 1
    hits.sort(key=lambda item: -item[0])
    for _, page, line in hits[:1 if args.capability == "chat" else 5]:
        unit = units[page - 1]
        emit("delta", text=line, citation=dict(document=path.name, page=page, label=unit.label,
                                                page_text=unit.text, passage=line))
    emit("done", text="检索完成")
    return 0


def main():
    parser = argparse.ArgumentParser(prog="verafolio")
    commands = parser.add_subparsers(dest="command", required=True)
    check = commands.add_parser("doctor")
    check.add_argument("--online", action="store_true")
    check.add_argument("--format", choices=["text", "json"], default="text")
    run = commands.add_parser("run", help="Search one local source without a model")
    run.add_argument("capability", choices=["chat", "search"])
    run.add_argument("message")
    run.add_argument("--source", default=os.getenv("VERAFOLIO_SOURCE"), help="Local study file")
    run.add_argument("--format", choices=["text", "json"], default="text")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    if args.command == "run":
        return study(args)
    report = doctor(args.online)
    print(json.dumps(report) if args.format == "json" else "\n".join(f"{k}: {v}" for k, v in report.items()))
    return int(report["storage"] != "ready" or report["sandbox"] != "ready"
               or report["model"] not in ("ready", "skipped") or set(report["ports"].values()) != {"free"})
