# Short description (DoraHacks)

Paste each block into the matching field.

Status, first sentence (waiting for B's run of the full app on a real G2):
- If it runs: add "Yoisho runs on G2 today." at the start of the Status paragraph.
- If it doesn't: add "The full app runs in the Even Hub simulator, and input and the motion sensor are tested on a real G2." instead.

## One-liner

Yoisho (yo-ee-sho): the Japanese "heave-ho" for getting off the couch. Say the task, and your G2 walks you through the first tiny steps.

## Description

Track: 04 · AI Assistants & Work (Claude, OpenRouter)

**Yoisho** (yo-ee-sho, よいしょ) is the little grunt that people in Japan let out as they finally get up, wherever they've been sitting or lying.

### The problem

We're all a bit lazy, and lying down is very comfortable. You know what you should be doing. The reminder goes off, you swipe it away, and five more minutes becomes an hour. No reminder has ever gotten anyone up.

### Who it is for

Anyone with a G2 who puts things off: packing for a trip, getting ready to go out, the dishes, a messy room. At work, it's the report you haven't opened or the email you keep avoiding. It's for people who find starting harder than finishing.

### How it works

Still lying down, press and hold the ring (or the touchpad on your glasses) and say what you're putting off: "Ugh, I really have to pack for tomorrow." Tap once to send.

A first step shows up on your glasses almost at once. If the task needs you on your feet and you're lying down, that step is simply "Sit up". After a 3-2-1 countdown you sit up (yoisho!), and the glasses notice on their own and flash NICE YOISHO!

From there it's one short step at a time, each on a single line: walk to the closet, pull out the suitcase. Tap the ring when a step is done, even with your hands full. If a step feels too big, swipe down and get a smaller one. Five tiny steps later you're moving, and finishing is the easy part.

The G2's built-in Even AI answers your questions. Yoisho is for when you already know the answer and still can't get up.

### Tech stack

- Even Hub SDK (TypeScript): glasses display, ring and touchpad input, microphone, motion sensor.
- Claude Haiku 5.5 writes the first step in one quick call, so something is on your glasses within seconds. Claude Sonnet 5.5 writes the rest while you do it. Both run through OpenRouter, and Whisper Large v3 Turbo handles speech-to-text.
- Sit-up detection uses the G2's accelerometer, tuned on recordings from a real G2.
- A small Hono server holds the API key. Yoisho's server never saves your audio.

### Business

People already pay for focus apps and coaching. Yoisho does the part a phone can't, because the phone is the distraction. The plan is a hosted version with a small subscription. Model costs run about $0.02–0.03 per task.

### Status

The code is open source at github.com/madomaru/yoisho. In the demo video, the sit-up graph is real motion data recorded on a G2.
