"""Write script/script.md (the readable script) from timeline.json and the narration lengths.

  .venv/bin/python tools/script_md.py     (build.py runs it too)
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
from build import seg_duration  # noqa: E402


def fmt(t):
    return f"{int(t // 60)}:{t % 60:04.1f}"


def main():
    tl = json.loads((ROOT / "timeline.json").read_text())
    vo = json.loads((ROOT / "build" / "vo" / "durations.json").read_text())
    out = ["# Yoisho demo video: script", "",
           "Generated from `timeline.json` by `tools/script_md.py`. Edit the timeline, not this file.", "",
           f"Narration voice: Kokoro `{tl['voice']}`. Subtitles: the same English text, burned in, plus `yoisho-demo.en.srt`.", "",
           "| # | Time | Scene | On screen | Narration / subtitle | Footage |", "| --- | --- | --- | --- | --- | --- |"]
    t = 0.0
    for seg in tl["segments"]:
        if not seg.get("enabled", True):
            out.append(f"| {seg['id']} | (off) | {seg['layout']} | {seg.get('text', '').replace(chr(10), ' / ')} | "
                       f"{' '.join(c['text'] for c in seg.get('vo', []))} | {seg.get('_enabled', '')} |")
            continue
        D = seg_duration(seg, vo)
        if seg["layout"] in ("title", "end"):
            screen = (seg.get("text", "") + (" / " + seg["sub"] if seg.get("sub") else "")).replace("\n", " / ")
        elif seg["layout"] == "anim" and seg["src"] == "intro":
            screen = "Intro animation: よいしょ · Yoisho (yo-ee-sho) = Up we go! + effort cries from 10 languages"
        elif seg["layout"] == "anim" and seg["src"] == "sim":
            screen = "REAL CAPTURE (assets/anim-sim.html): the app running in the Even Hub simulator, glasses framebuffer in real time, live Claude reply (tools/sim_clip.py)"
        elif seg["layout"] == "anim" and seg["src"] == "s3":
            screen = "Animated reenactment (assets/anim-s3.html) + graph of a real G2 motion-sensor log (assets/imu-real.js); detection lands on NICE YOISHO!"
        elif seg["layout"] == "anim":
            screen = f"Animated reenactment (assets/anim-{seg['src']}.html), glasses screens recreated from the app"
        elif seg["layout"] == "split":
            fb = seg.get("anim_fallback")
            screen = "Filmed split screen (unused: no filming)" + (f"; shows assets/anim-{fb['src']}.html" if fb else "")
        else:
            screen = "Full-frame live action"
        lines = []
        for c in seg.get("vo", []):
            lines.append(("*(person, synthetic voice)* " if c.get("speech") else "") + f"[{c['at']:.1f}s] {c['text']}")
        foot = []
        for k in ("live", "live2", "glasses"):
            if k in seg:
                foot.append(f"`{seg[k]['file']}`" + (f" — {seg[k]['desc']}" if "desc" in seg[k] else ""))
        out.append(f"| {seg['id']} | {fmt(t)}–{fmt(t + D)} ({D:.1f}s) | {seg['layout']} | {screen} | {'<br>'.join(lines)} | {'<br>'.join(foot)} |")
        t += D
    out += ["", f"**Total: {fmt(t)}** (limit 3:00)."]
    (ROOT / "script").mkdir(exist_ok=True)
    (ROOT / "script" / "script.md").write_text("\n".join(out) + "\n")
    print("script/script.md", fmt(t))


if __name__ == "__main__":
    main()
