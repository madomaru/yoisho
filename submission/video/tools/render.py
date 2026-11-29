"""Render the HTML stills and the intro animation to images with headless Chromium (Playwright).

  .venv/bin/python tools/render.py            # everything build.py needs (skips files that are up to date)

Outputs under build/render/:
  intro/%04d.png          intro animation frames (assets/intro.html, window.render(t))
  screens/<name>.png      glasses screens from the screen spec (assets/screens/*.html), 576x288 at 2x
  cards/<key>.png         title / end / placeholder cards (assets/card.html)
"""
import hashlib
import json
import pathlib
import sys
import urllib.parse

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
import sys as _sys; _sys.path.insert(0, str(ROOT / "tools"))
OUT = ROOT / "build" / "render"


def card_key(params):
    return hashlib.sha1(json.dumps(params, sort_keys=True).encode()).hexdigest()[:12]


def wanted(tl):
    """Work out which stills the timeline needs."""
    screens, cards = set(), {}
    W, H = tl["size"]
    for seg in tl["segments"]:
        if not seg.get("enabled", True):
            continue
        lay = seg["layout"]
        if lay in ("title", "end"):
            p = {"kind": lay, "text": seg.get("text", ""), "sub": seg.get("sub", ""), "url": seg.get("url", ""), "w": W, "h": H}
            cards[card_key(p)] = p
        for k in ("live", "live2"):
            if k in seg:
                lv = seg[k]
                w, h = (W, H) if lay in ("full", "full2") else (LIVE_W, H)
                p = {"kind": "placeholder", "text": f"{lv['shot']}", "sub": lv["desc"], "file": lv["file"], "w": w, "h": h}
                cards[card_key(p)] = p
        if "glasses" in seg:
            for name, _ in seg["glasses"]["placeholder"]:
                screens.add(name)
    return screens, cards


LIVE_W = 880  # left part of a split scene; keep in step with build.py


def launch(pw):
    """Use Playwright's own Chromium; fall back to any Chromium already in the Playwright cache."""
    try:
        return pw.chromium.launch()
    except Exception:
        cache = pathlib.Path.home() / "Library" / "Caches" / "ms-playwright"
        for exe in sorted(cache.glob("chromium-*/chrome-mac*/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"), reverse=True):
            return pw.chromium.launch(executable_path=str(exe))
        raise SystemExit("No Chromium found: run  .venv/bin/playwright install chromium")


def main():
    tl = __import__("tl").load()
    screens, cards = wanted(tl)
    force = "--force" in sys.argv
    with sync_playwright() as pw:
        b = launch(pw)
        # glasses screens
        pg = b.new_page(viewport={"width": 576, "height": 800}, device_scale_factor=2)
        for name in sorted(screens):
            file, _, query = name.partition("?")
            out = OUT / "screens" / (name.replace("?", "_").replace("=", "-").replace(" ", "_").replace("!", "") + ".png")
            src_hash = hashlib.sha1((ROOT / "assets" / "screens" / f"{file}.html").read_bytes() + query.encode()).hexdigest()
            stamp = out.with_suffix(".src")
            if out.exists() and not force and stamp.exists() and stamp.read_text() == src_hash:
                continue
            out.parent.mkdir(parents=True, exist_ok=True)
            url = (ROOT / "assets" / "screens" / f"{file}.html").as_uri() + (f"?{query}" if query else "")
            pg.goto(url)
            pg.wait_for_timeout(150)
            pg.locator("body div").first.screenshot(path=str(out))
            stamp.write_text(src_hash)
            print("screen", out.name)
        pg.close()
        # cards
        for key, p in cards.items():
            out = OUT / "cards" / f"{key}.png"
            if out.exists() and not force:
                continue
            out.parent.mkdir(parents=True, exist_ok=True)
            pg = b.new_page(viewport={"width": p["w"], "height": p["h"]})
            pg.goto((ROOT / "assets" / "card.html").as_uri() + "?" + urllib.parse.urlencode(p))
            pg.wait_for_timeout(150)
            pg.screenshot(path=str(out), clip={"x": 0, "y": 0, "width": p["w"], "height": p["h"]})
            pg.close()
            print("card", p["kind"], p.get("text", "")[:30].replace("\n", " "))
        # animations (every scene but the end card); they share dotlib.js; anim-s3 also reads imu-real.js, anim-sim the simulator capture
        anims = {s["src"] for s in tl["segments"] if s["layout"] == "anim" and s.get("enabled", True)}
        if "--src" in sys.argv:   # render only these animations (for a short preview)
            anims &= set(sys.argv[sys.argv.index("--src") + 1].split(","))
        lib = (ROOT / "assets" / "dotlib.js").read_bytes() + (ROOT / "assets" / "imu-real.js").read_bytes()
        lib += (ROOT / "assets" / "sim-clip.js").read_bytes() + b"".join(f.read_bytes() for f in sorted((ROOT / "assets" / "sim").glob("*.png")))
        for name in sorted(anims):
            render_anim(b, tl, name, force, lib)
        if FAILS:
            b.close()
            raise SystemExit("\n".join(FAILS))
        b.close()


FAILS = []


def render_anim(b, tl, name, force, lib=b""):
    """assets/intro.html or assets/anim-<name>.html -> build/render/<name>/%04d.png (window.render(t) per frame)."""
    if True:
        intro_dir = OUT / name
        src = ROOT / "assets" / ("intro.html" if name == "intro" else f"anim-{name}.html")
        stamp = intro_dir / ".stamp"
        h = hashlib.sha1(src.read_bytes() + lib + json.dumps(tl.get("lines", {})).encode()).hexdigest()
        if force or not stamp.exists() or stamp.read_text() != h:
            intro_dir.mkdir(parents=True, exist_ok=True)
            for f in intro_dir.glob("*.png"):
                f.unlink()
            W, H = tl["size"]
            pg = b.new_page(viewport={"width": W, "height": H})
            pg.add_init_script("window.__driven = true; window.LINES = " + json.dumps(tl.get("lines", {})))
            pg.goto(src.as_uri())
            pg.wait_for_timeout(300)
            dur = pg.evaluate("window.DURATION")
            fps = tl["fps"]
            for i in range(int(round(dur * fps))):
                pg.evaluate(f"window.render({i / fps})")
                pg.screenshot(path=str(intro_dir / f"{i:04d}.png"))
            bad = pg.evaluate("(window.__violations || []).slice(0, 5)")
            nbad = pg.evaluate("(window.__violations || []).length")
            pg.close()
            if nbad:
                FAILS.append(f"{name}: {nbad} joint-range violations (shoulder -50..180, elbow 0..145, forearm folds forward), e.g. {bad}")
                return
            stamp.write_text(h)
            print(name, "frames", int(round(dur * fps)))


if __name__ == "__main__":
    main()
