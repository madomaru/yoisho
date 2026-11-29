# Demo video toolkit

Builds the Yoisho demo video (about 1:35, English) from `timeline.json` in one command.
Every scene is an animation, with no camera footage and no recorded human voice. The narrator and
the person's two short lines are synthetic Kokoro voices. The sit-up scene overlays a real
motion-sensor log recorded on a G2.

```bash
./setup.sh                          # once: Python venv (Kokoro TTS, Playwright) + Kokoro model files (~350 MB)
.venv/bin/python tools/build.py     # -> build/out/yoisho-demo.mp4 and yoisho-demo.en.srt
```

- `timeline.json`: the scenes, narration and subtitles. This is the file you edit.
- `script/script.md`: the readable script, generated from the timeline.
- `assets/anim-*.html`, `assets/dotlib.js`: the dot-matrix scene animations. The glasses screens in them follow the app code.
- `assets/imu-real.js`: one real sit-up from `app/src/imu/fixtures/real/imu1.jsonl`, replayed through the app's detector. Regenerate it with `node --experimental-strip-types tools/imu_clip.mjs` (Node 22.6 or later).
- `assets/intro.html`: the intro animation ("Yoisho = Up we go!", with effort cries in 10 languages).
- `tools/tts.py`: narration with Kokoro (`bf_emma`, plus `am_michael` for the person's lines). Runs locally.
- `tools/render.py`: renders the HTML scenes to frames in headless Chromium.
- `tools/build.py`: assembles the scenes, mixes the voices and burns in the subtitles.
- `SHOOTING.md`: why there is no filming (kept as a record).
