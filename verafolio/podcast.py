import io
import wave
import json
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from time import monotonic

from fastapi import HTTPException


def _evidence(text):
    chars, positions = [], []
    masked = re.sub(r"^[ \t]*\d{1,4}[ \t]*$", lambda m: " " * len(m[0]), text, flags=re.M)
    for i, char in enumerate(masked):
        if not char.isspace() and char not in "-\u00ad\u2010\u2011":
            chars.append(char.casefold())
            positions.extend([i] * len(chars[-1]))
    return "".join(chars), positions


def script(space_id, cards, request, fingerprint):
    by_unit = {(src.get("document_id", space_id), src["page"]): src
               for card in cards if (src := card["citation"])}
    turns = []
    for item in request.quotes:
        source = by_unit.get((item.document_id, item.unit_index))
        if not source or item.fingerprint != fingerprint(source):
            raise HTTPException(409, "请重新核对出处。")
        text = source["page_text"]
        key, _ = _evidence(item.quote)
        body, positions = _evidence(text)
        pos = body.find(key)
        if not key or pos < 0:
            raise HTTPException(409, "引文与原文不符。")
        start = text.find(item.quote)
        if start >= 0:
            quote = item.quote
        else:
            start = positions[pos]
            quote = text[start:positions[pos + len(key) - 1] + 1]
        if len(quote) > 1000:
            raise HTTPException(422, "请缩短引文。")
        anchor = dict(citation=dict(source, passage=quote), start=start)
        en = request.language == "en-US"
        location = source.get("label")
        if not location or location == f"Page {item.unit_index}":
            location = f"Page {item.unit_index}" if en else f"第 {item.unit_index} 页"
        label = source["document"] + " · " + location
        if not turns:
            prompt = f"What should we remember from {label}?" if en else f"读到《{label}》，哪句话值得记住？"
        elif len(turns) + 2 == len(request.quotes) * 2:
            prompt = f"Which line from {label} wraps up our review?" if en else f"最后，能用《{label}》中的哪句话来收尾？"
        elif len(turns) % 4:
            prompt = f"What does {label} add?" if en else f"对照《{label}》，还有什么补充？"
        else:
            prompt = f"How does {label} put it?" if en else f"接着听听《{label}》里是怎么说的？"
        turns.extend([dict(anchor, speaker="A", text=prompt), dict(anchor, speaker="B", text=quote)])
    return turns


_ESPEAK = {"zh-CN": "cmn", "en-US": "en-us"}
_WINDOWS_VOICES = r"""
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$reader=New-Object System.Speech.Synthesis.SpeechSynthesizer
$voices=@($reader.GetInstalledVoices() | Where-Object { $_.Enabled })
"""


def available() -> dict[str, str]:
    espeak = shutil.which("espeak-ng")
    windows = os.name == "nt" and shutil.which("powershell.exe")
    if not (espeak or windows) or not shutil.which("ffmpeg"):
        return {}
    deadline = monotonic() + 4

    def probe(command, data=None):
        remaining = deadline - monotonic()
        if remaining <= 0:
            return b""
        try:
            process = subprocess.run(command, input=data, stdin=subprocess.DEVNULL if data is None else None,
                                     capture_output=True, timeout=remaining,
                                     creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0)
        except (OSError, subprocess.TimeoutExpired):
            return b""
        return process.stdout if process.returncode == 0 else b""

    # Video-only distributions ship an ffmpeg executable without audio codecs.
    silence = io.BytesIO()
    with wave.open(silence, "wb") as stream:
        stream.setparams((1, 2, 8000, 0, "NONE", ""))
        stream.writeframes(bytes(1600))
    if not probe(["ffmpeg", "-nostdin", "-i", "pipe:0", "-f", "mp3", "pipe:1"], silence.getvalue()):
        return {}
    engines = {}
    if espeak:
        rows = probe(["espeak-ng", "--voices"]).splitlines()
        codes = {fields[1] for row in rows if len(fields := row.split()) > 1}
        engines = {lang: "espeak-ng" for lang, voice in _ESPEAK.items() if voice.encode() in codes}
    if windows and len(engines) < len(_ESPEAK):
        command = _WINDOWS_VOICES + "$voices | ForEach-Object { $_.VoiceInfo.Culture.Name }; $reader.Dispose()"
        codes = probe(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", command]).splitlines()
        for lang in _ESPEAK:
            if lang.encode() in codes:
                engines.setdefault(lang, "powershell.exe")
    return engines


# Pass study text as data only. Never interpolate it into the command line.
_WINDOWS = _WINDOWS_VOICES + r"""
$job=Get-Content -LiteralPath script.json -Raw -Encoding UTF8 | ConvertFrom-Json
$voices=@($voices | Where-Object { $_.VoiceInfo.Culture.Name -eq $job.language })
if (!$voices.Count) { throw 'Missing voice' }
$reader.SetOutputToWaveFile((Join-Path $PWD 'voice.wav'))
$i=0
foreach ($line in $job.lines) {
    $reader.SelectVoice($voices[$i % $voices.Count].VoiceInfo.Name)
    $reader.Rate=if ($i % 2) { -1 } else { 1 }
    $reader.Speak($line)
    $i++
}
$reader.Dispose()
"""


def render(turns, language):
    engines = available()
    if language not in engines:
        raise HTTPException(503, f"请检查 {language} 语音包和 FFmpeg，可先导出脚本。")
    lines = [turn["text"] for turn in turns]
    with tempfile.TemporaryDirectory() as tmp:
        def run(*args):
            subprocess.run(args, cwd=tmp, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                           stderr=subprocess.DEVNULL, check=True, timeout=45,
                           creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0)
        try:
            if engines[language] == "espeak-ng":
                voice = _ESPEAK[language]
                for i, line in enumerate(lines):
                    Path(tmp, "line.txt").write_text(line, encoding="utf8")
                    run("espeak-ng", "-v", voice + ("+f3" if i%2 else "+m2"), "-f", "line.txt",
                        "-w", f"{i}.wav")
                Path(tmp, "sources.txt").write_text("".join(f"file {i}.wav\n" for i in range(len(lines))))
                args = ["-f", "concat", "-safe", "1", "-i", "sources.txt"]
            else:
                Path(tmp, "script.json").write_text(json.dumps(dict(language=language, lines=lines)))
                run("powershell.exe", "-NoProfile", "-NonInteractive", "-Command", _WINDOWS)
                args = ["-i", "voice.wav"]
            run("ffmpeg", "-nostdin", *args, "-b:a", "96k", "review.mp3")
            return Path(tmp, "review.mp3").read_bytes()
        except (OSError, subprocess.SubprocessError):
            raise HTTPException(503, "请检查语音包和 FFmpeg，可先导出脚本。") from None
