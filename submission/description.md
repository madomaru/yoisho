# Short description (DoraHacks)

Paste each block into the matching field.

## One-liner

Yoisho (yo-ee-sho): the Japanese "heave-ho" for getting off the couch. Say the task, and your G2 walks you through the first tiny steps.

## Description

Track: 04 · AI Assistants & Work (Claude, OpenRouter)

**Yoisho** (yo-ee-sho, よいしょ) is what people in Japan say when they heave themselves up off the couch.

### The problem

You know what you should be doing, but you can't get yourself to start. The reminder goes off, you swipe it away, and you keep scrolling. Reminders tell you *what* to do. Your body still won't move.

### Who it is for

G2 wearers who put off small everyday things: packing for a trip, getting ready to go out, picking up a half-finished project, the dishes, tidying a room. Especially people who find starting harder than finishing. It helps at work, too: the report you haven't opened, the email you've been avoiding.

### How it works

Long-press the temple or the R1 ring and say the task. Your words appear on the glasses as you speak, and one tap sends them. Yoisho turns the task into five tiny steps, each short enough for one line, and the glasses show them one at a time. The first step appears right away, and the rest arrive while you're doing it. Tap the ring to finish a step, even with your hands full (or tap the temple). Swipe down for a smaller step, or swipe up to undo. If you're lying down and the task needs you up, step one is "Sit up": the G2's motion sensor notices you sitting up and completes the step by itself. NICE YOISHO!

### Why not just Even AI?

Even AI answers questions. Yoisho gets you off the couch: it notices you sitting up and keeps the next step in front of you until you're moving.

### Tech stack

- Glasses app: Even Hub SDK 0.0.16 (TypeScript, Vite). Glasses UI, temple and ring input, microphone, motion sensor.
- Backend: a small Hono server (TypeScript) that calls the models through OpenRouter.
- Models (via OpenRouter): Claude Haiku 5.5 for the first step and the get-up decision, Claude Sonnet 5.5 for the rest.
- Speech-to-text: Whisper Large v3 Turbo (OpenRouter).
- Sit-up detection: the G2 accelerometer, smoothed, upright for 2 seconds. Tuned on logs recorded on a real G2.
- The API key stays on the server, and audio is never stored.

### Business

Plenty of people already pay for focus apps and coaching. Yoisho is the part a phone can't do, because the phone is the distraction. Plan: a hosted version with a small subscription, at about $0.02–0.03 of model cost per task.

### Status

- Tested on a real G2 with a small probe app: temple and ring input, the motion sensor, and taps and motion data still arriving with the Even app in the background on the phone (about 70 s). Replayed through Yoisho's detector, the real logs give 6 of 6 marked sit-ups caught and no false alarms while lying down (including about 10 s scrolling a phone). Not measured yet: a 20-try success rate and a 10-minute false-alarm run.
- The full Yoisho app (voice, steps, sit-up) has run only in the Even Hub simulator, not yet on a real G2. The simulator has no motion sensor, so sit-up is simulated there. 86 app tests and 19 server tests pass.
- Demo video: the scenes are animated reenactments. The glasses screens are recreated from the app code, the voices are synthetic, and no one was filmed. The sit-up graph is real sensor data recorded on a G2, replayed through the app's detector.
