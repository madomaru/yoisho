# Demo video toolkit

Builds the Yoisho demo video (about 1:40–2:00, English) from `timeline.json` in one command.

```bash
./setup.sh                          # once: Python venv (Kokoro TTS, Playwright) + Kokoro model files (~350 MB)
.venv/bin/python tools/build.py     # -> build/out/yoisho-demo.mp4 and yoisho-demo.en.srt
```

- `timeline.json`: the scenes, narration, subtitles and footage file names. This is the file you edit.
- `script/script.md`: readable script, generated from the timeline.
- `SHOOTING.md`: shot list and filming instructions (in Japanese, for the person filming).
- `assets/intro.html`: intro animation ("Yoisho = Up we go!" with effort cries in 10 languages).
- `assets/screens/`: the glasses screens from the screen spec, used until real recordings exist.
- `tools/tts.py`: narration with Kokoro (`bf_emma`), runs locally.
- `tools/render.py`: HTML to stills and intro frames (headless Chromium).
- `tools/build.py`: assembles scenes, mixes narration with live sound, burns subtitles.

Missing footage is replaced by a labelled placeholder, so the video always builds end to end.
