# IMU sit-up detection

- `detector.ts` — pure detector (`createSitUpDetector`, `shouldIgnoreTap`, `DEFAULT_CONFIG`). Contract: `docs/interfaces.md` §3.
- `live.ts` — bridge adapter (`startImu`, `stopImu`, `sampleFromEvent`, `createImuRecorder`).
- `replay.ts` — `replay(samples, cfg)` and `parseLog(text)` (probe JSONL or recorder JSON).
- `fixtures/synthetic.ts` — seeded synthetic logs used by `detector.test.ts`.

The detector normalizes each sample, low-pass filters the direction, and compares its angle to an
upright reference (`uprightAxis`). Tilt `<= uprightMaxDeg` is upright, `>= lyingMinDeg` is lying,
in between keeps the previous state. A posture must persist `stableMs`; `satUp` fires once after
the tilt stays strictly `<= uprightMaxDeg` for `holdMs`, following a lying posture. No samples for `gapMs` -> `unknown`
(call `tick(now)` on a timer to notice it without a new sample).

## Current tuning (real G2 log `fixtures/real/imu1.jsonl`, `docs/device-findings.md`)

Accelerometer in g, `mode: 'gravity'`, `uprightAxis: '+z'`, `uprightMaxDeg: 41` (z > 0.75),
`lyingMinDeg: 60` (z < 0.5), `holdMs: 2000`, live pace `ImuReportPace.P100` (~10 Hz). On imu1:
7 satUps = 6 marked sit-ups + 1 unmarked real one, 0 during lying / lying-phone marks.
Still to do: the 10-minute lying-with-phone run (N-03).

## Tuning with a real log

1. Record on the device: the probe (`probe/logs/<session>.jsonl`, with `mark` buttons) or
   `createImuRecorder()` + `download()`. Do lie -> sit up 3-5 times, and some lying-with-phone time.
2. Copy the file into `src/imu/fixtures/real/`. `npx vitest run src/imu` then replays it and checks:
   no `satUp` while marked `lying` / `lying-phone`, and one `satUp` per marked sit-up.
3. Look at the raw values:
   - Magnitude roughly constant (~1, ~9.8 or large counts) -> `mode: 'gravity'`. Angles in degrees
     -> `mode: 'angles'` and set `pitchField` / `rollField` / `uprightPitchDeg`.
     If the values look like rates that return to ~0 at rest, it is a gyroscope and this detector does not apply.
   - Gravity mode: the axis with the largest |value| while sitting is `uprightAxis` (sign included,
     e.g. `'-z'`), or pass the averaged upright vector itself.
4. Print `angleDeg(normalized sample, upright reference)` per mark. Set `uprightMaxDeg` a little above
   the largest "sitting" tilt and `lyingMinDeg` a little below the smallest "lying-phone" tilt,
   keeping a gap of >= 15 deg between them.
5. Update `DEFAULT_CONFIG` (remove the `要実機確認` marks you have verified) and `docs/device-findings.md`.

If the axis cannot be pinned down, `uprightAxis: 'auto'` assumes the app starts while lying, takes
the first stable direction as "lying", and learns the upright direction at the first sit-up. It is
weaker: rolling onto your side while lying can look like a sit-up.
