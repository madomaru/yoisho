# Optional: what the APIs we used were missing (up to 5)

Paste into the "feature requests" field. Ordered by how much each one cost us.

1. **Even Hub SDK: IMU units and axes aren't documented.** `imuControl()` streams `imuData {x, y, z}`, but the docs don't say whether these are accelerations (g or m/s²), angles or rates, or which axis points where on the frame. We had to write a detector that works with any unit and tune it on simulated logs until we could record real ones. A short table giving the units, the axis directions on the glasses, the sample rate for each `ImuReportPace`, and an example "glasses level / glasses tilted back" reading would save every IMU project a day.

2. **Even Hub SDK 0.0.16: no background-state API in the published package.** The `background-state` skill describes `setBackgroundState` / `onBackgroundRestore`, but neither exists in `@evenrealities/even_hub_sdk@0.0.16` (not in `index.d.ts` or `index.js`). A plugin that should keep its place while the phone is used for something else has to guess what survives. Please publish the API, or document exactly what happens to the WebView and its event stream when the Even app goes to the background.

3. **Even Hub SDK: brightness levels and display update timing aren't documented.** `textColor` 0–4 is the only way to dim text (hints, fades, cross-fades), but the docs don't say how many visibly different levels G2 really shows, or how long a `textContainerUpgrade` takes to show up. With those numbers, developers could plan animations instead of finding the limits by trial and error.

4. **Even Hub SDK and simulator: swipes don't say where they came from, and the simulator has no IMU.** In SDK 0.0.16 only `sysEvent` carries `eventSource` (right temple, left temple, R1 ring). Swipes arrive as `textEvent`, which has no `eventSource`, so an app can't tell a ring swipe from a temple swipe. Please add `eventSource` to `textEvent`. The simulator also sends IMU events with empty data. A way to replay a recorded IMU log there would let teams without glasses build motion features.

5. **OpenRouter: no provider routing for audio transcription.** For `openai/whisper-large-v3-turbo` on `/audio/transcriptions`, we couldn't pick the provider (Groq, for speed) the way chat completions allow. Partial transcription, where you re-send the audio so far about once a second, depends on low and steady latency, so provider routing (or a streaming transcription endpoint) would help voice-first apps on glasses.
