import json
import os
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path


def cli(*args, address="https://unsafe.invalid?key=synthetic-secret"):
    return subprocess.run(
        [str(Path(sys.executable).with_name("verafolio.exe" if os.name == "nt" else "verafolio")),
         *args, "--format", "json"],
        capture_output=True, text=True, encoding="utf-8", timeout=20,
        env={**os.environ, "VERAFOLIO_LLM_BASE_URL": address, "VERAFOLIO_LLM_API_KEY": "synthetic-secret"},
    )


def test_doctor_offline_online_and_redaction():
    calls = []

    class Models(BaseHTTPRequestHandler):
        def do_GET(self):
            calls.append(self.path)
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b'{"data":[{"id":"example"}]}')

    with HTTPServer(("127.0.0.1", 0), Models) as server:
        address = f"http://127.0.0.1:{server.server_port}/v1"
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            offline = json.loads(cli("doctor", address=address).stdout)
            assert not calls and offline["model"] == "skipped"
            assert offline["storage"] == "ready" and "sandbox" in offline and "ports" in offline
            online = cli("doctor", "--online", address=address)
            assert json.loads(online.stdout)["model"] == "ready" and calls == ["/v1/models"]
        finally:
            server.shutdown()
    result = cli("doctor", "--online")
    assert result.returncode and json.loads(result.stdout)["model"] == "invalid"
    assert "synthetic-secret" not in result.stderr + result.stdout


def test_study_cli_streams_only_ndjson_and_no_user_input_on_failure(tmp_path, monkeypatch):
    monkeypatch.delenv("VERAFOLIO_SOURCE", raising=False)
    missing = cli("run", "search", "synthetic-secret")
    assert missing.returncode and "synthetic-secret" not in missing.stdout + missing.stderr
    assert json.loads(missing.stdout.splitlines()[-1])["event"] == "error"
    source = tmp_path / "lecture.md"
    source.write_text("第一段\n\n队列遵循先进先出的顺序。", encoding="utf8")
    result = cli("run", "chat", "队列\n怎么用？", "--source", str(source))
    assert result.returncode == 0
    events = [json.loads(line) for line in result.stdout.splitlines()]
    assert events[0]["event"] == "progress" and events[-1]["event"] == "done"
    assert "队列" in events[1]["text"] and events[1]["citation"]["page"] > 0
    assert events[1]["citation"]["document"] == source.name and events[1]["citation"]["page"] == 2
    monkeypatch.setenv("VERAFOLIO_SOURCE", str(source))
    failed = cli("run", "search", "unknownsyntheticword")
    assert failed.returncode and "unknownsyntheticword" not in failed.stdout + failed.stderr
    assert json.loads(failed.stdout.splitlines()[-1])["event"] == "error"
