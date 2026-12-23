"""Run against one fresh, loopback-only PostgreSQL 17 container per invocation."""

import argparse
import os
import secrets
import shutil
import socket
import subprocess
import sys
import time
from pathlib import Path

import psycopg


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "suite", choices=["all", "backend", "golden", "web"], nargs="?", default="all"
    )
    args = parser.parse_args()
    os.chdir(Path(__file__).resolve().parents[1])
    subprocess.run(["docker", "build", "-t", "verafolio-verifier:2", "verifier"], check=True)
    os.environ["VERAFOLIO_TEST_DOCKER"] = "1"
    password = secrets.token_hex(16)
    container = subprocess.check_output(
        [
            "docker",
            "run",
            "--detach",
            "--rm",
            "--publish",
            "127.0.0.1::5432",
            "-e",
            "POSTGRES_USER=verafolio",
            "-e",
            "POSTGRES_DB=verafolio_test",
            "-e",
            f"POSTGRES_PASSWORD={password}",
            "pgvector/pgvector:pg17",
        ],
        text=True,
    ).strip()
    try:
        address = subprocess.check_output(["docker", "port", container, "5432"], text=True).strip()
        url = f"postgresql://verafolio:{password}@{address}/verafolio_test"
        deadline = time.monotonic() + 45
        while True:
            try:
                with psycopg.connect(url, connect_timeout=2) as db:
                    db.execute("CREATE EXTENSION vector")
                    versions = db.execute(
                        "SELECT current_setting('server_version'), extversion FROM pg_extension WHERE extname = 'vector'"
                    ).fetchone()
                    print(
                        f"PostgreSQL {versions[0]} · pgvector {versions[1]} · {address}", flush=True
                    )
                break
            except psycopg.OperationalError:
                if time.monotonic() >= deadline:
                    raise
                time.sleep(0.5)

        os.environ["VERAFOLIO_TEST_DATABASE_URL"] = url
        if args.suite == "golden":
            subprocess.run(
                [sys.executable, "-m", "pytest", "-q", "tests/test_golden.py"], check=True
            )
            return
        if args.suite != "web":
            subprocess.run([sys.executable, "-m", "pytest", "-q"], check=True)
        if args.suite != "backend":
            os.environ.pop("ACCESS_TOKEN", None)
            os.environ.pop("VERAFOLIO_ACCESS_TOKEN", None)
            os.environ["VERAFOLIO_FAKE_LLM"] = "fail_once"
            with socket.socket() as api, socket.socket() as web, socket.socket() as auth:
                api.bind(("127.0.0.1", 0))
                web.bind(("127.0.0.1", 0))
                auth.bind(("127.0.0.1", 0))
                os.environ["VERAFOLIO_API_PORT"] = str(api.getsockname()[1])
                os.environ["VERAFOLIO_WEB_PORT"] = str(web.getsockname()[1])
                os.environ["VERAFOLIO_AUTH_PORT"] = str(auth.getsockname()[1])
            pnpm = shutil.which("pnpm") or "pnpm"
            subprocess.run([pnpm, "--dir", "web", "build"], check=True)
            subprocess.run([pnpm, "--dir", "web", "test:ledger"], check=True)
            subprocess.run([pnpm, "--dir", "web", "test:standalone"], check=True)
            # A first attempt on desktop must not turn the same mobile quiz into a repeat.
            with psycopg.connect(url, autocommit=True) as db:
                db.execute("CREATE DATABASE verafolio_test_mobile")
                db.execute("CREATE DATABASE verafolio_test_auth")
                db.execute("CREATE DATABASE verafolio_test_mobile_auth")
            for project, database in (("desktop", url), ("mobile", url + "_mobile")):
                subprocess.run(
                    [
                        pnpm,
                        "--dir",
                        "web",
                        "test",
                        "--project",
                        project,
                        "--output",
                        f"test-results/{project}",
                    ],
                    env={
                        **os.environ,
                        "VERAFOLIO_TEST_DATABASE_URL": database,
                        "VERAFOLIO_AUTH_DATABASE_URL": database + "_auth",
                    },
                    check=True,
                )
    finally:
        subprocess.run(["docker", "rm", "-f", "-v", container], check=True)


if __name__ == "__main__":
    main()
