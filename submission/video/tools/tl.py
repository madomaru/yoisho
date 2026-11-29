"""Load timeline.json with its swappable lines filled in.

timeline.json "lines" holds text used in more than one place (narration, subtitles and on-screen text), e.g.
{"speed_line": "First step in seconds"}. Anywhere in a segment, "{speed_line}" is replaced by that text, and
tools/render.py hands the same dict to the animations as window.LINES. Change a line in one place, rebuild.
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent


def _fill(v, lines):
    if isinstance(v, str):
        for k, s in lines.items():
            v = v.replace("{" + k + "}", s)
        return v
    if isinstance(v, list):
        return [_fill(x, lines) for x in v]
    if isinstance(v, dict):
        return {k: _fill(x, lines) for k, x in v.items()}
    return v


def load():
    tl = json.loads((ROOT / "timeline.json").read_text())
    lines = tl.get("lines", {})
    tl["segments"] = _fill(tl["segments"], lines)
    return tl
