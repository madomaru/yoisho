# Yoisho

**Yoisho** (yo-ee-sho, よいしょ) is what people in Japan say as they heave themselves up off the couch. It means "up we go".

Yoisho is an app for Even Realities G2 glasses. It's for the moment you know what you should be doing but can't get yourself to start. Say the task once. Claude breaks it into five tiny steps, and the glasses show them one at a time until you're rolling. If you're lying down and the task needs you up, step one is "Sit up". You don't tap anything for it: the glasses' motion sensor notices you sitting up and completes the step by itself.

*Say "yoisho" as you get up.*

Built for the **Heads Up: Even Realities Hackathon**, Track 04: AI Assistants & Work (Claude via OpenRouter).

<!-- DEMO VIDEO LINK: add after upload -->

## Try it yourself (about 2 minutes, no key needed)

You need Node.js 24+. No API key, no glasses and no account. Run each block in its own terminal:

```bash
git clone https://github.com/madomaru/yoisho && cd yoisho/server && npm ci && npm run dev
```

```bash
cd yoisho/app && npm ci && npm run dev
```

```bash
cd yoisho/app && npm run simulate
```

The Even Hub simulator opens. On its phone screen, type a task into the text box (for example "pack for tomorrow's trip") and press **Start**. The glasses show step 1 of 5. Click to tap the step done: you get DONE! and the next step. Down asks for a smaller step, and Up undoes.

Without a key, the steps are built-in samples. To get Claude's real steps, run `cp .env.example .env` in `yoisho/`, put your OpenRouter key after `OPENROUTER_API_KEY=`, and restart the server.

## The problem

The reminder goes off: "Pack for tomorrow's trip". You swipe it away and keep scrolling. Reminders tell you *what* to do, but the hard part is getting your body to start. Yoisho deals with the first few minutes, the part where you get up and start moving.

- **One sentence in, one step at a time out.** Each step fits on one line of the 576 × 288 display, like "Walk to the closet" or "Pull out the suitcase".
- **Works with your hands full.** A tap on the R1 ring finishes a step, even while you're carrying something. The touchpad on the glasses works too.
- **The sit-up counts by itself.** The glasses' IMU notices you going from lying down to sitting up and completes step one. You'll see "NICE YOISHO!".
- **It stays on your face, not your phone.** Your phone is where the scrolling happens. Yoisho keeps the next step in front of your eyes, so you don't have to pick up the phone to see it.

**What Even AI can't do on its own:** Even AI answers questions. Yoisho gets you off the couch: it notices you sitting up and keeps the next step in front of you until you're moving.

## How it works

```mermaid
flowchart LR
  G2["G2 glasses<br/>display · touch · R1 ring · mic · IMU"]
  P["Even app on the phone<br/>Yoisho plugin (WebView)<br/>screens, state, sit-up detection"]
  S["Yoisho server (Node)<br/>holds the OpenRouter key"]
  O["OpenRouter<br/>Whisper Large v3 Turbo<br/>Claude Haiku 5.5 · Claude Sonnet 5.5"]
  G2 <-- "Bluetooth · Even Hub SDK 0.0.16" --> P
  P <-- "HTTP /api (same origin)" --> S
  S <-- HTTPS --> O
```

1. **Talk.** Long-press the temple or ring and say the task. The app records 16 kHz mono audio from the G2 microphone and re-sends what you've said so far about once a second, so your words appear on the glasses as you speak. Tap to send. Swipe down to cancel. It won't send just because you go quiet, so you can pause to think.
2. **Step one first.** Claude Haiku 5.5 writes the first step on its own, a short call that comes back fast. If the IMU says you're lying down, Haiku also decides whether the task needs you up. If it does, step one is **Sit up**, with a 3-2-1 countdown on the glasses. If you can do it lying down (replying to a message, say), step one is something you can do from where you are.
3. **The rest, while you start.** Claude Sonnet 5.5 writes the remaining steps plus a smaller version of each one, as JSON that the server checks and repairs. It starts at once if you're upright, or as soon as step one is known if you're lying down. "Smaller" is ready before you ask for it, so swiping down never makes you wait.
4. **Tap, celebrate, next.** Every step ends with the same short star twinkle, with no random rewards, so it becomes a habit. Taps in the first 1.2 s of the celebration are ignored, so a double tap can't skip a step. After step five ("ROLLING!") the glasses ask *"You've got it from here? Want one more step? Just ask."*

| Gesture (temple or R1 ring) | What it does |
| --- | --- |
| Tap | Done with this step |
| Long press | Talk (a new task, or add detail mid-task) |
| Swipe down | Make this step smaller |
| Swipe up | Undo the last step you finished |
| Double tap | Finish for today (a word of praise, then the system exit prompt) |

### Sit-up detection (IMU)

The SDK reports raw `x, y, z` IMU samples, without documented units or axes. `app/src/imu/detector.ts` is a pure function that works with any unit:

- it normalizes each sample to a direction and low-pass filters it,
- it measures the tilt angle from an "upright" reference axis, with a gap between the "lying" and "upright" thresholds so wobbling doesn't make it flip back and forth,
- it fires `satUp` once, after you've been lying down and then stayed upright for **2 s**. One sit-up gives exactly one event.

While you're lying down, taps are ignored, so brushing the ring while you scroll on your phone doesn't complete a step. The one exception is the "Not yet? That's OK." screen, where a tap restarts the countdown. The detector is tested by replaying simulated sensor logs (`app/src/imu/replay.ts`). The tests cover sit-ups at 5, 10 and 20 Hz, brief sit-ups that shouldn't count, 10 minutes lying down and scrolling on a phone with no false alarms, and noisy or dropped samples. The thresholds were then tuned on logs recorded on a real G2 (`app/src/imu/fixtures/real/`), which the same tests replay: every marked sit-up in them is caught, with no false alarms. The full app has also been run end to end on a real G2: sitting up completed the step with no tap, and swiping down and up worked as on the simulator. The sit-up graph in the demo video is one of these real logs, replayed through the same detector.

<!-- NUMBERS: add only if they meet the targets (requirements §12):
- First step on screen after you stop talking: median [X.X] s over 10 runs (target ≤ 1.5 s)
- Sit-up detection on real G2: [N]/20, and 0 false alarms in 10 minutes lying with a phone (target ≥ 18/20, 0)
-->

### Engineering notes

- **A pure state machine.** `app/src/state/reducer.ts` returns side effects as data, and its timers carry tokens, so a stale timer can't fire into a new screen. That's what makes the flow testable without glasses.
- **One queue for the glasses.** `app/src/ui/renderer.ts` sends every display call through a single serial queue, each with a timeout, and the newest update wins. It rebuilds the page only when the layout changes and uses `textContainerUpgrade` otherwise, so step text never flickers.
- **It never hangs.** Server timeouts (3.6 s for step one, 11.5 s for the rest) are shorter than the app's (4 s and 12 s). If the model is slow, the server's fixed steps still reach the app before the app gives up.
- **Live partial transcripts.** Out-of-order partial results are dropped by sequence number, and Whisper's habit of hearing "Thank you." in silence is filtered out (`app/src/audio/transcriber.ts`, `server/src/transcribe.ts`).
- **A spending cap.** The server stops calling paid models once it has spent `YOISHO_BUDGET_USD` (default $8) and falls back to fixed steps.
- **Hard to abuse.** The server listens only on this computer. The dev server forwards `/api` only for devices on your private network (set `YOISHO_ALLOW_IPS` to your phone's IP to narrow it to that phone). The server also caps request sizes (about 60 s of audio) and calls per minute.
- **Tests:** about 100 across the app and server, none of which call a paid API.

### APIs used

| What | Model / API | Through |
| --- | --- | --- |
| Speech to text (with partial results) | `openai/whisper-large-v3-turbo` | OpenRouter `/audio/transcriptions` |
| First step, and whether you need to get up (when lying down) | `anthropic/claude-haiku-5.5` | OpenRouter chat completions |
| The remaining steps and their smaller versions (JSON) | `anthropic/claude-sonnet-5.5` | OpenRouter chat completions |
| Glasses display, input, microphone, IMU | Even Hub SDK `@evenrealities/even_hub_sdk` 0.0.16 | Even app 2.2.10 or later |

A task costs about $0.02–0.03 in API calls.

## Setup

You need: Node.js 24+, an [OpenRouter](https://openrouter.ai) API key, and either the Even Hub simulator or G2 glasses with the Even app 2.2.10+ and developer mode on. To use real glasses, your computer and phone need to be on the same Wi-Fi.

```bash
git clone https://github.com/madomaru/yoisho && cd yoisho
cp .env.example .env          # then put your key after OPENROUTER_API_KEY=
```

```bash
cd server && npm install && npm run dev      # API server on :8787 (reads ../.env)
```

```bash
cd app && npm install && npm run dev         # app on :5173, forwards /api to :8787
```

**On G2:** in another terminal, run `cd app && npx evenhub qr --ip <your computer's LAN IP> --port 5173`. Scan the QR code from the Even app's developer page and Yoisho opens on the glasses. There's no account to connect and no sign-in. The only secret is the OpenRouter key, and it never leaves the server.

**In the simulator:** `cd app && npm run simulate`. The simulator has no IMU, so Yoisho treats you as sitting up. To try the sit-up flow, run `window.__yoisho.lieDown()` in the app's dev console first; the sit-up step then completes with a tap.

No key? The server still runs and answers with built-in sample steps (`source: "mock"`), so you can try the whole flow for free.

Optional server settings in `.env`: `PORT` (default 8787), `YOISHO_BUDGET_USD` (default 8) and the `YOISHO_*_TIMEOUT_MS` timeouts. To let only your phone use the API, start the app with `YOISHO_ALLOW_IPS=<phone IP> npm run dev`. Don't expose port 5173 to the internet (port forwarding, tunnels): anyone who reaches it can spend your credits up to the cap. `GET /api/health` says whether the server is in live or mock mode and how much it has spent, without revealing the key.

Tests: `cd app && npm test` and `cd server && npm test`. Neither calls a paid API.

## Safety and privacy

- **Suggestions only.** Claude writes steps. Yoisho never sends, buys or runs anything for you.
- **No risky steps.** The prompt tells the model never to suggest steps involving fire, blades, driving, heights or medication.
- **Voice isn't kept.** Your audio and the task you say pass through your own server to OpenRouter, which sends them to the speech-to-text and Claude providers. Yoisho never saves them or writes what you said to its logs, and it asks OpenRouter to skip providers that store or train on prompts (`data_collection: deny`; this setting doesn't apply to speech-to-text). Motion data stays on the phone and is used only for sit-up detection.
- **The key stays on the server.** `OPENROUTER_API_KEY` lives only in the server's `.env`, which is gitignored. It's never in the app, the repository or the logs. The app calls a relative `/api` path on its own origin.
- **It keeps working when something fails.** If the AI doesn't answer in time, you get five fixed steps that fit your posture. If the IMU isn't available, a tap completes every step.
- It's a productivity aid, not a medical device, and it makes no health claims.

## Who would pay for it

Plenty of people lose the first half hour of an evening to "I'll start in a minute". Many of them already pay for focus apps, coaching and body-doubling sessions. Yoisho is the part those tools can't do from a phone: it's on your face when your phone is the distraction. The plan is a hosted version with a small subscription. At about $0.02–0.03 per task in model costs, a few tasks a day leaves a healthy margin. Coaching and productivity apps could plug their own task lists into it.

## What existed before November 23

Only the official starting points: the Even Hub **`asr` template** ([even-realities/evenhub-templates](https://github.com/even-realities/evenhub-templates)), the **Even Hub SDK** and CLI/simulator packages, and open-source libraries from npm (Vite, TypeScript, Vitest, Hono, tsx). Everything else was written during the hackathon: the app, the server, the prompts, the sit-up detector, the screen design, the device-check plugin in `probe/` and the demo-video toolkit in `submission/video/`.

## What's next

- **Your own notes as context.** Connect to your home PC over Tailscale and read your Obsidian vault, so steps fit your real projects. Log each "I got started" moment back into Obsidian.
- **Notice the walk.** Use the IMU to tell when you've got up and walked to the next spot, not only sat up.
- **Pick up where you left off.** On launch, offer to continue yesterday's task.
- **A hosted version**, so people can try it without running a server.

## The name

よいしょ (yoisho) is the small sound people in Japan make when they heave something heavy, including themselves. People say it getting out of bed, standing up from the floor or lifting a box. Nearly every language has a word like it: *heave-ho*, *hau ruck*, *oh hisse*, 영차 (yeongcha). Yoisho doesn't listen for the word. It notices you getting up, so saying it is just for fun.
