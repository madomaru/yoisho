"""Build the demo video from timeline.json in one command.

  .venv/bin/python tools/build.py               # narration + stills + every scene -> build/out/yoisho-demo.mp4
  .venv/bin/python tools/build.py --only 06     # rebuild just the scenes whose id starts with 06, then re-join

Every scene is an animation (layout "anim") or a card. The footage layouts (full, split) are kept from
the filming plan but are unused: there is no filming (2026-11-29).
Note: after editing assets/dotlib.js, run a full build (not --only), since every animated scene uses it.
"""
import json
import os
import pathlib
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
import sys as _sys; _sys.path.insert(0, str(ROOT / "tools"))
B = ROOT / "build"
FOOT = ROOT / "footage"
PY = sys.executable
FONT = "/System/Library/Fonts/HelveticaNeue.ttc"
BG = "0x050805"
DIP = "0xE9EEF4"   # the room's wall colour: animated scenes dip to it, not to black
FPS = 30                      # must match timeline.json "fps"
LIVE_W = 880                 # split scenes: live on the left, glasses on the right
GL_X, GL_Y, GL_W_DEF, GL_H_DEF = 32, 290, 976, 488   # glasses view inside the right panel (816 wide)
ENC = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p"]
AENC = ["-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2"]


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        print(" ".join(str(c) for c in cmd))
        print(r.stderr[-3000:])
        sys.exit(1)
    return r


def has_audio(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", str(path)],
                       capture_output=True, text=True)
    return bool(r.stdout.strip())


def esc_dt(s):
    return s.replace("\\", "\\\\").replace(":", "\\:").replace("'", "’").replace("%", "\\%")


def card_png(p):
    import hashlib
    key = hashlib.sha1(json.dumps(p, sort_keys=True).encode()).hexdigest()[:12]
    return B / "render" / "cards" / f"{key}.png"


def screen_png(name):
    return B / "render" / "screens" / (name.replace("?", "_").replace("=", "-").replace(" ", "_").replace("!", "") + ".png")


def seg_duration(seg, vo):
    end = seg.get("min", 3.0)
    for i, cue in enumerate(seg.get("vo", [])):
        d = max(cue.get("dur", 0), vo[f"{seg['id']}-{i}"]["dur"])
        end = max(end, cue["at"] + d + 0.5)
    return round(end * FPS) / FPS


def media_len(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                       capture_output=True, text=True)
    try:
        return float(r.stdout.strip())
    except ValueError:
        return 0.0


def check_in(f, start, D):
    if start < 0:
        sys.exit(f"ERROR: the scene would start at {start:.1f}s in {f.name}. Check 'in' and 'sync' in timeline.json.")
    n = media_len(f)
    if start >= n:
        sys.exit(f"ERROR: {f.name} is {n:.1f}s long but the scene starts at {start:.1f}s. Fix 'in' (or 'sync') in timeline.json.")
    if start + D > n + 0.05:
        print(f"warning: {f.name} ends {start + D - n:.1f}s before the scene does; its last frame will be held")


def live_input(lv, W, H, D, tl, args, label):
    """Return (ffmpeg input args, filter producing [label], is_real)."""
    f = FOOT / lv["file"]
    if f.exists():
        check_in(f, lv.get("in", 0), D)
        args += ["-ss", str(lv.get("in", 0)), "-t", str(D), "-i", str(f)]
        idx = args.count("-i") - 1
        if lv.get("fit") == "contain":
            vf = f"[{idx}:v]scale={W}:{H}:force_original_aspect_ratio=decrease,pad={W}:{H}:(ow-iw)/2:(oh-ih)/2:color={BG}"
        else:
            vf = f"[{idx}:v]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H}"
        return f"{vf},fps={tl['fps']},setsar=1,tpad=stop_mode=clone:stop_duration={D}[{label}]", (idx, f)
    p = {"kind": "placeholder", "text": f"{lv['shot']}", "sub": lv["desc"], "file": lv["file"], "w": W, "h": H}
    args += ["-loop", "1", "-t", str(D), "-i", str(card_png(p))]
    idx = args.count("-i") - 1
    return f"[{idx}:v]scale={W}:{H},fps={tl['fps']},setsar=1[{label}]", None


def glasses_input(gl, D, tl, args, label):
    _, _, GL_W, GL_H = gl.get("box", (GL_X, GL_Y, GL_W_DEF, GL_H_DEF))
    f = FOOT / gl["file"]
    if f.exists():
        start = gl.get("in", 0) + tl.get("sync", {}).get(gl["file"], 0.0)
        check_in(f, start, D)
        args += ["-ss", str(start), "-t", str(D), "-i", str(f)]
        idx = args.count("-i") - 1
        c = gl["crop"] if "crop" in gl else tl.get("mirror_crop")
        crop = f"crop={c}," if c else ""
        return (f"[{idx}:v]{crop}scale={GL_W}:{GL_H}:force_original_aspect_ratio=decrease,pad={GL_W}:{GL_H}:(ow-iw)/2:(oh-ih)/2:color=black,"
                f"fps={tl['fps']},setsar=1,tpad=stop_mode=clone:stop_duration={D}[{label}]")
    # placeholder: the screen-spec images in sequence
    lst = B / "tmp" / f"{label}.txt"
    lst.parent.mkdir(parents=True, exist_ok=True)
    lines, last = [], None
    for name, sec in gl["placeholder"]:
        last = screen_png(name)
        lines += [f"file '{last}'", f"duration {sec}"]
    lines.append(f"file '{last}'")
    lst.write_text("\n".join(lines) + "\n")
    args += ["-f", "concat", "-safe", "0", "-i", str(lst)]
    idx = args.count("-i") - 1
    return (f"[{idx}:v]scale={GL_W}:{GL_H}:flags=area:force_original_aspect_ratio=decrease,pad={GL_W}:{GL_H}:(ow-iw)/2:(oh-ih)/2,fps={tl['fps']},setsar=1,tpad=stop_mode=clone:stop_duration={D},"
            f"trim=duration={D}[{label}]")


def badge(chain_in, chain_out, text):
    return (f"[{chain_in}]drawtext=fontfile={FONT}:text='{esc_dt(text)}':x=28:y=24:fontsize=21:fontcolor=white@0.85:"
            f"box=1:boxcolor=black@0.45:boxborderw=8[{chain_out}]")


def build_segment(seg, D, tl):
    W, H = tl["size"]
    fps = tl["fps"]
    out = B / "seg" / f"{seg['id']}.mp4"
    out.parent.mkdir(parents=True, exist_ok=True)
    args, filt, audio_src = [], [], None
    lay = seg["layout"]
    if lay == "anim":
        args += ["-framerate", str(fps), "-start_number", str(int(round(seg.get("from", 0) * fps))),
                 "-i", str(B / "render" / seg["src"] / "%04d.png")]
        fades = "" if seg["src"] == "intro" else ((f",fade=t=in:st=0:d=0.2:color={DIP}" if not seg.get("cut_in") else "")
                                                   + (f",fade=t=out:st={D - 0.2:.2f}:d=0.2:color={DIP}" if not seg.get("cut_out") else ""))   # dip to the room colour between animated scenes, unless cut_in / cut_out
        filt.append(f"[0:v]scale={W}:{H},setsar=1,tpad=stop_mode=clone:stop_duration={D},trim=duration={D}{fades}[v]")
    elif lay in ("title", "end"):
        p = {"kind": lay, "text": seg.get("text", ""), "sub": seg.get("sub", ""), "url": seg.get("url", ""), "w": W, "h": H}
        args += ["-loop", "1", "-t", str(D), "-i", str(card_png(p))]
        filt.append(f"[0:v]scale={W}:{H},fps={fps},setsar=1,tpad=stop_mode=clone:stop_duration=1,trim=duration={D},fade=t=in:st=0:d=0.3[v]")
    elif lay == "full":
        f, real = live_input(seg["live"], W, H, D, tl, args, "l")
        filt.append(f)
        filt.append("[l]null[v]")
        if real and seg["live"].get("audio"):
            audio_src = (real[0], seg["live"]["audio"])
    elif lay == "full2":
        h1 = round(D / 2, 2)
        f1, r1 = live_input(seg["live"], W, H, h1, tl, args, "a")
        f2, _ = live_input(seg["live2"], W, H, D - h1, tl, args, "b")
        filt += [f1 + "", f2, f"[a]trim=duration={h1}[a2]", f"[b]trim=duration={D - h1}[b2]", "[a2][b2]concat=n=2:v=1:a=0[v]"]
    elif lay == "split" and "anim_fallback" in seg and not (FOOT / seg["live"]["file"]).exists():
        # no footage yet: a full-frame animation of the same moment (it shows the glasses view itself)
        af = seg["anim_fallback"]
        args += ["-framerate", str(fps), "-start_number", str(int(round(af.get("from", 0) * fps))),
                 "-i", str(B / "render" / af["src"] / "%04d.png")]
        filt.append(f"[0:v]scale={W}:{H},setsar=1,tpad=stop_mode=clone:stop_duration={D},trim=duration={D}[v]")
    elif lay == "split":
        f, real = live_input(seg["live"], LIVE_W, H, D, tl, args, "l")
        filt.append(f)
        GX, GY, GW, GH = seg["glasses"].get("box", (GL_X, GL_Y, GL_W_DEF, GL_H_DEF))
        filt.append(glasses_input(seg["glasses"], D, tl, args, "g"))
        label = esc_dt(seg["glasses"].get("label", "On the glasses"))
        g_real = (FOOT / seg["glasses"]["file"]).exists()
        sub = esc_dt(seg["glasses"].get("sublabel", "576 × 288 · one green · what the wearer sees") if g_real
                     else "screen design (not recorded)")
        filt.append(
            f"color=c={BG}:s={W - LIVE_W}x{H}:r={fps}:d={D}[p];"
            f"[p][g]overlay={GX}:{GY}[pg];"
            f"[pg]drawbox=x={GX - 3}:y={GY - 3}:w={GW + 6}:h={GH + 6}:color=0x2a5a2c:t=3,"
            f"drawtext=fontfile={FONT}:text='{label}':x={GL_X}:y={GY - 70}:fontsize=36:fontcolor=0xd8f5d9,"
            f"drawtext=fontfile={FONT}:text='{sub}':x={GL_X}:y={GY + GH + 24}:fontsize=24:fontcolor=0x8fc792[right]")
        filt.append("[l][right]hstack=inputs=2[s]")
        # the "filmed on real G2" badge only goes on scenes that really are footage
        filt.append(badge("s", "v", tl["badge"]) if real and g_real else "[s]null[v]")
        if real and seg["live"].get("audio"):
            audio_src = (real[0], seg["live"]["audio"])
    else:
        raise SystemExit(f"unknown layout {lay}")
    # audio: the live sound where asked (the spoken task, the 'Yoisho!'), otherwise silence
    args += ["-f", "lavfi", "-t", str(D), "-i", "anullsrc=r=48000:cl=stereo"]
    sil = args.count("-i") - 1
    if audio_src and has_audio(FOOT / seg["live"]["file"]):
        filt.append(f"[{audio_src[0]}:a]volume={audio_src[1]},aresample=48000,aformat=channel_layouts=stereo,apad,atrim=duration={D}[a]")
    else:
        filt.append(f"[{sil}:a]anull[a]")
    filt_s = ";".join(filt)
    run(["ffmpeg", "-y", "-v", "error", *args, "-filter_complex", filt_s, "-map", "[v]", "-map", "[a]",
         "-t", str(D), "-r", str(fps), *ENC, *AENC, str(out)])
    return out


def ass_time(t):
    h, rem = divmod(t, 3600)
    m, s = divmod(rem, 60)
    return f"{int(h)}:{int(m):02d}:{s:05.2f}"


def write_ass(cues, W, H):
    head = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: VO,Helvetica Neue,46,&H00FFFFFF,&H00FFFFFF,&H00000000,&H99000000,0,0,0,0,100,100,0,0,4,0,0,2,160,160,48,1
Style: Speech,Helvetica Neue,46,&H00FFFFFF,&H00FFFFFF,&H00000000,&H99000000,0,1,0,0,100,100,0,0,4,0,0,2,160,160,48,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines = [f"Dialogue: 0,{ass_time(a)},{ass_time(b)},{st},,0,0,0,,{txt}" for a, b, st, txt in cues]
    p = B / "subs.ass"
    p.write_text(head + "\n".join(lines) + "\n")
    # plain SRT as well, to upload next to the video
    srt = []
    for n, (a, b, _, txt) in enumerate(cues, 1):
        fa = f"{int(a // 3600):02d}:{int(a % 3600 // 60):02d}:{a % 60:06.3f}".replace(".", ",")
        fb = f"{int(b // 3600):02d}:{int(b % 3600 // 60):02d}:{b % 60:06.3f}".replace(".", ",")
        srt += [str(n), f"{fa} --> {fb}", txt.replace("\\N", "\n"), ""]
    (B / "out").mkdir(parents=True, exist_ok=True)
    (B / "out" / ".yoisho-demo.tmp.srt").write_text("\n".join(srt))   # moved into place with the mp4 (main)
    return p


def split_sub(text, limit=52):
    """Break long narration into subtitle chunks at sentence ends (a very short sentence joins the next one)."""
    import re
    parts = re.split(r"(?<=[.!?])\s+", text)
    while len(parts) > 1 and len(parts[0]) < 12:
        parts[:2] = [parts[0] + " " + parts[1]]
    chunks, cur = [], ""
    for p in parts:
        if cur and len(cur) + 1 + len(p) > limit:
            chunks.append(cur)
            cur = p
        else:
            cur = (cur + " " + p).strip()
    if cur:
        chunks.append(cur)
    return chunks


def main():
    argv = sys.argv[1:]
    if argv[:1] == ["--frame"]:
        run(["ffmpeg", "-y", "-v", "error", "-ss", argv[2], "-i", argv[1], "-frames:v", "1", str(B / "frame.png")])
        print(B / "frame.png")
        return
    only = argv[argv.index("--only") + 1] if "--only" in argv else None
    tl = __import__("tl").load()
    if tl["fps"] != FPS:
        sys.exit("timeline fps must be 30 (or change FPS in build.py)")
    W, H = tl["size"]
    subprocess.run([PY, str(ROOT / "tools" / "tts.py")], check=True)
    render_args = []
    if "--scenes" in argv:
        keep = argv[argv.index("--scenes") + 1].split(",")
        render_args = ["--src", ",".join(s["src"] for s in tl["segments"] if s.get("enabled", True) and "src" in s and any(s["id"].startswith(k) for k in keep))]
    subprocess.run([PY, str(ROOT / "tools" / "render.py"), *render_args], check=True)
    vo = json.loads((B / "vo" / "durations.json").read_text())
    segs = [s for s in tl["segments"] if s.get("enabled", True)]
    if "--scenes" in argv:   # e.g. --scenes 02,05: a short preview of just these scenes (use with --out)
        keep = argv[argv.index("--scenes") + 1].split(",")
        segs = [s for s in segs if any(s["id"].startswith(k) for k in keep)]
    t0, parts, subs, vo_inputs, rows = 0.0, [], [], [], []
    for seg in segs:
        D = seg_duration(seg, vo)
        rows.append((seg["id"], t0, D))
        out = B / "seg" / f"{seg['id']}.mp4"
        if only is None or seg["id"].startswith(only) or not out.exists():
            build_segment(seg, D, tl)
            print(f"scene {seg['id']}: {D:.1f}s")
        parts.append(out)
        for i, cue in enumerate(seg.get("vo", [])):
            d = vo[f"{seg['id']}-{i}"]["dur"]
            vo_inputs.append((B / "vo" / f"{seg['id']}-{i}.wav", t0 + cue["at"]))
            if cue.get("speech"):
                # the person's line, voiced by speech_voice; the camera's own sound is not used
                if cue.get("nosub"):
                    continue
                subs.append((t0 + cue["at"], t0 + cue["at"] + max(cue.get("dur", 0), d), "Speech", cue["text"]))
                continue
            if cue.get("nosub"):          # the words are already on screen (a title card): voice only
                continue
            chunks = split_sub(cue["text"])
            total = sum(len(c) for c in chunks)
            a = t0 + cue["at"]
            for k, c in enumerate(chunks):
                b = a + d * len(c) / total
                subs.append((a, b + (0.15 if k == len(chunks) - 1 else 0), "VO", c))
                a = b
        t0 += D
    # join scenes
    lst = B / "tmp" / "concat.txt"
    lst.parent.mkdir(parents=True, exist_ok=True)
    lst.write_text("".join(f"file '{p}'\n" for p in parts))
    joined = B / "tmp" / "joined.mp4"
    run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", str(joined)])
    ass = write_ass(subs, W, H)
    # narration on top of the scene sound, subtitles burned in
    args = ["-i", str(joined)]
    mix = []
    for n, (wav, at) in enumerate(vo_inputs, 1):
        args += ["-i", str(wav)]
        ms = int(at * 1000)
        mix.append(f"[{n}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={ms}|{ms}[v{n}]")
    labels = "".join(f"[v{n}]" for n in range(1, len(vo_inputs) + 1))
    mix.append(f"[0:a]{labels}amix=inputs={len(vo_inputs) + 1}:normalize=0:duration=first,alimiter=limit=0.95[a]")
    mix.append(f"[0:v]ass={ass}[v]")
    # write to temp names, then move into place, so a player never reads a half-written file
    # --out NAME writes build/out/NAME.mp4 + NAME.en.srt; an existing output is never overwritten
    name = argv[argv.index("--out") + 1] if "--out" in argv else "yoisho-demo"
    final, tmp = B / "out" / f"{name}.mp4", B / "out" / ".yoisho-demo.tmp.mp4"
    if final.exists():
        sys.exit(f"{final} exists; pick a new --out name (old videos are never overwritten)")
    run(["ffmpeg", "-y", "-v", "error", *args, "-filter_complex", ";".join(mix), "-map", "[v]", "-map", "[a]",
         *ENC, *AENC, "-movflags", "+faststart", str(tmp)])
    os.replace(tmp, final)
    os.replace(B / "out" / ".yoisho-demo.tmp.srt", B / "out" / f"{name}.en.srt")
    bad = check_scenes(rows, final) if only is None else 0
    subprocess.run([PY, str(ROOT / "tools" / "script_md.py")], check=True)
    print(f"done: {final}  ({t0:.1f}s)")
    if t0 > 180:
        print("WARNING: longer than 3 minutes (the hackathon limit)")
    if bad:
        sys.exit(f"scene check failed for {bad} scene(s): see above and build/out/scenes.jpg")


def gray_frame(path, at):
    """One frame at `at` seconds as a 64x36 grayscale byte string."""
    return subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{at:.3f}", "-i", str(path), "-frames:v", "1",
                           "-vf", "scale=64:36", "-f", "rawvideo", "-pix_fmt", "gray", "-"], capture_output=True, check=True).stdout


def check_scenes(rows, final, limit=14.0):
    """Every enabled scene: the final mp4's frame at the scene's midpoint must match build/seg/<id>.mp4 at the same
    moment (mean absolute difference on a 64x36 grayscale frame; burned-in subtitles add a little). Also writes
    build/out/scenes.jpg, one labelled frame per scene."""
    bad, shots = 0, []
    for sid, start, D in rows:
        a, b = gray_frame(final, start + D / 2), gray_frame(B / "seg" / f"{sid}.mp4", D / 2)
        diff = sum(abs(x - y) for x, y in zip(a, b)) / max(1, min(len(a), len(b)))
        flag = "OK" if diff <= limit and len(a) == len(b) == 64 * 36 else "MISMATCH"
        bad += flag != "OK"
        print(f"check {sid}: midpoint {start + D / 2:.1f}s diff {diff:.1f} {flag}")
        shot = B / "tmp" / f"mid-{sid}.jpg"
        run(["ffmpeg", "-y", "-v", "error", "-ss", f"{start + D / 2:.3f}", "-i", str(final), "-frames:v", "1", "-vf",
             f"scale=480:-1,drawtext=fontfile={FONT}:text='{esc_dt(sid)}':x=10:y=10:fontsize=26:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=6",
             str(shot)])
        shots.append(shot)
    cols = 3
    ins = [x for sh in shots for x in ("-i", str(sh))]
    rows_n = (len(shots) + cols - 1) // cols
    layout = "|".join(f"{(i % cols) * 480}_{(i // cols) * 270}" for i in range(len(shots)))
    run(["ffmpeg", "-y", "-v", "error", *ins, "-filter_complex",
         f"{''.join(f'[{i}:v]' for i in range(len(shots)))}xstack=inputs={len(shots)}:layout={layout}:fill=black",
         "-frames:v", "1", str(B / "out" / "scenes.jpg")])
    return bad


if __name__ == "__main__":
    main()
