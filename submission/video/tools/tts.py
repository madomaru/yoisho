"""Make the English narration with Kokoro (kokoro-onnx, runs locally, no network).

Usage:
  .venv/bin/python tools/tts.py                 # every narration cue in timeline.json -> build/vo/<segment>-<n>.wav
  .venv/bin/python tools/tts.py --try "text"    # one line in each candidate voice -> build/voice-try/

Two voices: the narrator (timeline "voice") and the person on camera (timeline "speech_voice").
Narrator choice (2026-11-29): bf_emma. Of af_heart, af_bella, am_michael and bf_emma, Whisper heard
"Yoisho" correctly only from bf_emma and am_michael; bf_emma is the brisker of the two, which fits 2 minutes.
"""
import argparse
import hashlib
import json
import pathlib

import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = pathlib.Path(__file__).resolve().parent.parent
import sys as _sys; _sys.path.insert(0, str(ROOT / "tools"))
MODELS = ROOT / ".models"
CANDIDATES = ["af_heart", "af_bella", "am_michael", "bf_emma"]
# Kokoro reads some words better when respelled. Subtitles keep the real spelling.
SAY_AS = {"OpenRouter": "Open Router", "G2": "G 2"}


def load():
    return Kokoro(str(MODELS / "kokoro-v1.0.onnx"), str(MODELS / "voices-v1.0.bin"))


def say(k, text, voice, speed, out):
    for a, b in SAY_AS.items():
        text = text.replace(a, b)
    samples, sr = k.create(text, voice=voice, speed=speed, lang="en-us" if voice[0] == "a" else "en-gb")
    out.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(out), samples, sr)
    return len(samples) / sr


def cues(tl):
    for seg in tl["segments"]:
        if not seg.get("enabled", True):
            continue
        for i, cue in enumerate(seg.get("vo", [])):
            yield seg, i, cue


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--try", dest="trial")
    args = ap.parse_args()
    k = load()
    if args.trial:
        for v in CANDIDATES:
            d = say(k, args.trial, v, 1.0, ROOT / "build" / "voice-try" / f"{v}.wav")
            print(f"{v}: {d:.2f}s")
        return
    tl = __import__("tl").load()
    vo_dir = ROOT / "build" / "vo"
    meta_path = vo_dir / "durations.json"
    meta = json.loads(meta_path.read_text()) if meta_path.exists() else {}
    for seg, i, cue in cues(tl):
        key = f"{seg['id']}-{i}"
        # lines said on camera use a second voice (speech_voice), the rest is the narrator
        voice = tl["speech_voice"] if cue.get("speech") else tl["voice"]
        text = cue.get("say", cue["text"])
        h = hashlib.sha1(f"{voice}|{tl.get('speed', 1.0)}|{text}".encode()).hexdigest()[:10]
        out = vo_dir / f"{key}.wav"
        if meta.get(key, {}).get("hash") == h and out.exists():
            continue
        d = say(k, text, voice, tl.get("speed", 1.0), out)
        meta[key] = {"hash": h, "dur": round(d, 3)}
        print(f"{key}: {d:.2f}s")
    meta_path.write_text(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
