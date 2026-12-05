"""Fetch the publisher's single-speaker whisper corpus as one held-out group."""
import hashlib
import json
import sys
import urllib.request
import wave
from pathlib import Path

REPO = "hey-lemon/streaming-dictation-asr"
REV = "1aa347ee84acd5f8c83e8d0e23532c2e170062b6"
root = Path(sys.argv[1])
root.mkdir(parents=True, exist_ok=True)
base = f"https://huggingface.co/datasets/{REPO}/resolve/{REV}/"
api = f"https://huggingface.co/api/datasets/{REPO}/revision/{REV}"
with urllib.request.urlopen(api, timeout=60) as response:
    files = json.load(response)["siblings"]
rows = []
for item in files:
    name = item["rfilename"]
    if not (name.startswith("data/en-dictation-whisper/") and name.endswith(".wav")):
        continue
    url = base + name
    dest = root / Path(name).name
    partial = dest.with_suffix(".part")
    urllib.request.urlretrieve(url, partial)
    with wave.open(str(partial)) as wav:
        assert (wav.getframerate(), wav.getnchannels(), wav.getsampwidth()) == (16000, 1, 2)
        seconds = wav.getnframes() / wav.getframerate()
    partial.replace(dest)
    rows.append(dict(file=dest.name, sha256=hashlib.sha256(dest.read_bytes()).hexdigest(),
                     seconds=seconds, rate=16000, group="hey-lemon-speaker-1",
                     split="test", role="intentional_whisper", language="en", source=url,
                     attribution="Harras Mansoor, Muhammad Wisal, Hassan Bhatti, Masood Shakir",
                     license="CC-BY-4.0", license_url="https://creativecommons.org/licenses/by/4.0/"))
assert len(rows) == 16
(root / "manifest.json").write_text(json.dumps(rows, indent=2), encoding="utf8")
print(len(rows), sum(row["seconds"] for row in rows), "seconds; test only")
