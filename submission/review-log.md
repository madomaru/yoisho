# Review log (提出物のレビュー記録)

Reviewers are sub-agents with three viewpoints: **J** = hackathon judge, **E** = native English editor, **T** = engineer (technical accuracy, reproducibility). Pass mark: all three say "SUBMITTABLE AS IS".

## Cries in the intro (checked before use)

Checked against dictionaries and references (Wiktionary, Larousse, Wikipedia) at 16:20. **Used:** Heave-ho! (English), 영차! (Korean), Hau ruck! (German), Oh hisse ! (French), Oh issa! (Italian), ¡Aúpa! (Spanish), Upa! (Portuguese), Hupsakee! (Dutch), Эй, ухнем! (Russian), 嘿哟！ (Chinese). **Not used:** 嘿咻 (also slang for sex), Эх, ухнем (a variant; Эй is the standard form), Раз-два, взяли (no source found), Hindi (no reliable source), Upsy-daisy (said to children), Hup! (sports cheer).

## Narration voice

Tried Kokoro af_heart, af_bella, am_michael and bf_emma on the same lines and ran each through Whisper. af_heart and af_bella came back as "Yaisho". bf_emma and am_michael came back as "Yoisho". Chose **bf_emma**, the brisker of the two.

## Round 1 (16:55): all three said NOT YET

| # | From | Finding | What we did |
| --- | --- | --- | --- |
| 1 | J, T | The repo isn't public yet. `app/` and `server/` are only on branch `impl`; README and `submission/` aren't committed. | **Not C's to do:** the main session merges `impl` and the user pushes. Re-check from a fresh clone after the push. |
| 2 | J | The video is all placeholders; the organizers asked for a live run. | **Waiting on filming (20:15–21:30)**, see SHOOTING.md. The "Filmed on real G2" badge now shows only on scenes built from real footage. |
| 3 | J | Scene 10 (keeps working in the background) isn't checked on the device. | Depends on B's device check 2. If it fails, set `10-background` `enabled: false`. |
| 4 | J, E, T | "First step in about a second" isn't backed by a measurement (1.37–1.8 s measured). | Description now says "right away". The numbers stay hidden until they meet requirements §12. |
| 5 | J | Track 04 is "& Work", but every example is domestic. | Description adds a work example (the report, the email). Scene 11 is now "the report you never finished" (work and half-finished) plus the dishes. Shot S5 changed to `S5-report.mov`. |
| 6 | J | "Even AI answers questions…" is easy to argue against. | Kept the punchline and added the reason: "it notices you sitting up and keeps the next step in front of you until you're moving" (README, description, end card). |
| 7 | J | Nothing on business potential. | Added a "Who would pay for it" section to the README and a Business line to the description. |
| 8 | J | The glasses view is too small in the split scenes. | Widened the glasses panel from 768 to 976 px (live side 880 px). |
| 9 | E | Calling a tap "hands-free" is wrong. | Now "Works with your hands full" (ring tap), in both README and description. |
| 10 | E | Scene 07: "The motion sensor sees **it**" suggests it hears "yoisho". | Now "feels me sit up". |
| 11 | E, T | README, table and description disagree about when Haiku runs. | Checked the code (impl, in progress): Haiku is always called and decides `needsUp` when you're lying down. All three places now say the same. |
| 12 | E | Smaller wording edits (sends on silence, them/it, "splits", the Obsidian line, "Even Realities app", api-feedback #3 title, badge, the quoted "yoisho", "Especially", the scene 12 line, the over-long scene 04 line). | All applied. |
| 13 | T | api-feedback #4 blamed the simulator for an SDK limit (`textEvent` has no `eventSource` in 0.0.16). | Reworded as an SDK request, plus the simulator IMU part, which is correct. |
| 14 | T | build.py: an `in` past the end of the footage silently dropped the scene's video. | Now checks with ffprobe: an error if `in` is past the end, a warning if the footage is shorter than the scene. |
| 15 | T | Camera and phone recordings share one `in`, but they never start at the same moment. | Added `sync` (seconds per glasses file) to the timeline. Line it up with the clap. |
| 16 | T | iPhone HDR footage will look washed out. | SHOOTING.md: turn HDR video off. |
| 17 | T | README says the IMU tests replay "recorded" logs, but they're simulated. | Now "simulated sensor logs"; real logs go in `fixtures/real/`. |
| 18 | T | The simulator never shows "Sit up" because there's no IMU. | README explains `window.__yoisho.lieDown()`. |
| 19 | T | README misses the budget cap, PORT, timeouts and `/api/health`. | Added (checked against `server/src/env.ts` and `app.ts`). |
| 20 | T | Minor build issues: scene durations not a whole number of frames, subtitle chunks overlapping, screens not rebuilt after an edit, unpinned packages. | All fixed. Paths with `:` or `'` are not escaped; the current path has neither, so left as is. |
| 21 | E | Listen-check that Kokoro says "Yoisho" correctly. | Already checked with Whisper (see Narration voice). |
| 22 | T (code review of impl) | tsc fails; F-10/F-21/F-14 missing; `cors()` allows everything; plan merge after a timeout; celebration timing; the renderer stops after one failure, plus 6 minor items. | Sent to A at 16:52 (shared note `C-code-review-impl.md`). The README claims only what is (or will be) in the code; re-check it before submitting. |

## Round 2 (17:20)

- **E: SUBMITTABLE AS IS.** Applied its last small edits: api-feedback #1 now says "simulated logs", "physical" dropped, "It helps at work, too", end-card comma, scene 12 wording, the Whisper "Thank you." line.
- **J: NOT YET.** The documents pass. The plans for the deferred items had gaps:
  1. No checkpoint for whether the features the video shows (F-10, F-21) are in the code before filming. → Added a go/no-go table at the top of SHOOTING.md (decided by 20:00, with what to rewrite if a feature is missing). F-14 is not claimed anywhere.
  2. No Plan B if the sit-up doesn't fire on set. → SHOOTING.md: after 3 failed takes, finish the sit-up with a ring tap. The scene 07 line and the README/description wording to switch to are written in advance.
  3. "Physical steps" vs the work examples. → "physical" removed from README and description.
- **T:** pending.
- **J (round 3): SUBMITTABLE AS IS**, provided the deferred items happen as logged. Its last small gap (two more README lines for Plan B) was added to SHOOTING.md.
- **T (round 2): NOT YET → fixed.** README step 3 was wrong when you start lying down: Sonnet runs after step one and writes only the remaining steps. Fixed step 3 and the API table. Minor: a negative `sync` now stops the build, the fps lives in one place, and the badge font is smaller so it fits the 880 px live panel.
- **T (round 3): SUBMITTABLE AS IS.**

**Result (17:35): all three reviewers say SUBMITTABLE AS IS**, provided the deferred items happen: the merge and push, then a fresh-clone check; filming; the go/no-go checks in SHOOTING.md; the demo link in the README.

## Change (17:58): the person's lines get their own voice

Requested by the user (through the main session). The lines said on camera ("Pack for tomorrow's trip." and "Yoisho!") are now made by Kokoro with a second voice, `speech_voice` = **am_michael** (US male), clearly different from the narrator bf_emma. The camera's own sound is no longer used anywhere. Tried am_michael, am_puck and am_fenrir with Whisper. am_puck's "Pack" was heard as "Back". For "Yoisho!" the TTS is fed "Yo, ee, show!", the spelling Whisper heard closest to "Yoisho"; the subtitle keeps "Yoisho!". SHOOTING.md now says to whisper or only mouth the lines, but to say step 2 clearly enough for the glasses' microphone.

## Update (18:05): A's fixes, and an animation stand-in for S3

- A pushed e63df43, which fixes the code-review items. A fresh clone gives app 86/86 (tsc included) and server 18/18. The server now listens only on 127.0.0.1. README updated: the sit-up hold is now 2 s (it was 2.5 s), the IMU thresholds are tuned on real G2 logs, and taps and the IMU keep working with another app open (B checked this for 70 s). Latency stays hidden: A's 1.30 s (upright) / 1.16 s (lying) medians are server-side only, and requirements §12 measures from when you stop talking.
- Prototype for the user to check: `assets/anim-s3.html`, a dot-matrix animation in G2 green (lying with the phone, then the "Sit up" and 3-2-1 glasses view, then "Yoisho!" and rising with easing, a 2 s hold, then NICE YOISHO! and the twinkle). It replaces scenes 06 and 07 while `S3-main.mov` is missing (`anim_fallback` in timeline.json) and is labelled "Animation" on screen so it can't pass for footage.

## Animations replace most footage (18:20–18:50)

The user cut filming to the S3 key moment: two files, under 20 minutes. Every other scene is a dot-matrix animation (`assets/anim-*.html` on the shared `assets/dotlib.js`). Scenes 05–07 also use animations until the footage exists. The person's lines use a second TTS voice.

### Whole video, reviewed once (J judge, E editor, T engineer): all NOT YET → fixed

| From | Finding | What we did |
| --- | --- | --- |
| J, E | The narrator says "I", but the person's lines are a different voice. | All narration is now in the second person ("you hold the ring…"). Intro: "what people in Japan say". |
| J | Nothing says what is real and what is drawn. | Every animated scene is labelled "Animated reenactment · glasses screens recreated from the app". Filmed scenes keep the badge, now with "voices re-recorded". If M3 is missing, the right panel says "screen design (not recorded)". |
| J | The product first appears at 0:28. | Scene 03 dropped; its line moved into 02. The product now appears at about 0:15. |
| J, motion | ROLLING (5/5), then a scene back at 3/5. | The background scene now comes between steps and rolling, as step 4 → 5. |
| E | The task title changes partway through. | It is "Pack for tomorrow's trip" everywhere. |
| T | step-4 DONE showed 3/5; subtitle chunk of 0.36 s; title/end lost a frame; stamp written before the screenshot; stale docstring. | All fixed. |
| J (not taken) | "Use the real voice in 05/07." | The user asked for a separate TTS voice, so we kept it. |
| J (not taken) | "Scene 10 is unverified." | It is verified: B kept the Even app in the background for 70 s on G2 and taps and IMU still arrived (`device-findings.md`). |

### Animations, round 1 (J judge, M motion designer, G G2 technician): all NOT YET → fixed

| From | Finding | What we did |
| --- | --- | --- |
| G | The celebration screens followed old spec copies. The app shows a full-screen star field (RING / FULL tables) with no header, stars that stop after 6 frames, fixed SIT UP! text, the countdown digit as 6×8 dot art, "get ready" left-aligned, then a 4-step cross-fade (166 ms) into the next step. | `dotlib.js` D.screen now copies `twinkle.ts`, `art.ts`, `strings.ts` and `layouts.ts` from origin/impl. |
| G | A DONE between the two "smaller" steps; NICE YOISHO! held 5.6 s; countdown at 2.2 s; no "sending...". | Removed the DONE; NICE YOISHO! now holds 1.5 s, then cross-fades to step 2. The countdown starts at 2.0 s. "sending..." added. |
| G | Inputs shown on the temple, but only the ring was tested on G2. | All presses, taps and swipes are drawn on the R1 ring, labelled "hold/tap the ring", "↓ swipe on the ring". |
| G | The "why" line was missing; the one-more text sat too low; hint brightness differed. | Fixed. |
| M | Arms stretched; feet slid; pose snapped at the end of the walk; the suitcase passed through the body; the person bent backwards. | Two-bone arms with a fixed length. The walk cycle follows distance and settles. The person steps back, then pulls the case in front (with a small overshoot) and tips it away. |
| M, J | Couch figure sitting (but the next line says "still lying"); static figure; white iOS banner off the phone. | The figure lies down with a phone flick every 1.1 s. The banner is green, inside the phone, drops in with an overshoot and is swiped out with acceleration. |
| M | Sit-up lacked weight; scenery under the glasses panel; kneeling figure clipped; hard cuts. | Small sink before the rise and slight overshoot. Sofa narrowed. Rolling shift removed. 0.2 s dip to black between animated scenes. |
| J, M | Ring tap hard to see; setup panel in a different place. | Bright flash and double ring on tap, larger labels. The setup panel uses the same top-right position. |

### Animations, round 2 (18:55): all three USABLE AS IS

- **G (G2 technician): USABLE AS IS.** Leftover: in the app, ROLLING! cuts to the one-more screen without a cross-fade. Fixed.
- **J (judge): USABLE AS IS.** Recommended: the background scene ticked "Unzip it" off with no suitcase in frame, which reads as "tap to skip". Fixed: the case lies on the sofa and you unzip it with your free hand while the video plays, then tap the ring. Optional: a heavier sit-up. Done: a slower first third of the rise.
- **M (motion designer): USABLE AS IS.** Optional: the tipped case landed inside the closet outline (the action now ends 40 dots further left), and the lid was a stick (now a thin filled shell that opens upward). Both done.
- Result: all three reviewers say the animations can be used as they are. The video is 1:35 (`build/out/yoisho-demo.mp4`).

## No filming: real G2 sensor data instead (2026-11-29, evening)

User decision: no filming, no footage or recorded voice of any person. Every scene is an animation. Scene 06 (the old 06 and 07 merged) overlays a real G2 IMU log: `tools/imu_clip.mjs` replays `app/src/imu/fixtures/real/imu1.jsonl` through the app's own detector (`replay.ts`, `DEFAULT_CONFIG`), takes the 2nd of its 7 satUps (held 2099 ms), and writes `assets/imu-real.js`. The graph plays it in real time with satUp on the frame the glasses switch to NICE YOISHO!, and the figure's rise is timed to the line. `SHOOTING.md` now only records that there is no filming.

### Round 1 (J judge, M motion designer, T G2 technician + English editor)

Verdicts: J SUBMITTABLE, M USABLE AS IS, T NEEDS FIXES (English OK).

| From | Finding | What we did |
| --- | --- | --- |
| T, J | The graph plotted raw z, but the detector decides on the low-pass-filtered tilt. At detection, raw z dipped to 0.66, under the upright line, so it looked as if detection fired as the person slumped. Raw spikes reached 1.24. | `imu_clip.mjs` also exports the smoothed z (the same filter as `detector.ts`, run over the whole log). It is drawn as the bold line ("head tilt the app uses"), with raw z faint behind it. The smoothed line crosses 0.75 at −2.10 s, exactly where the 2.1 s hold starts, and stays near 0.95 through detection. |
| M, J, T | "up/flat" repeated "UPRIGHT/LYING"; the thresholds had no values; there was no legend. | Dropped up/flat. 0.75 and 0.5 are labelled at the right end of each line, and a legend sits above the plot. |
| M | The DETECTED label covered the plateau. | Moved it to the LYING band as "SIT-UP DETECTED", with a 0.2 s pop. |
| J | Narration lagged the event ("That line is real sensor data" played over the detection). | Now "Stay up for two seconds, and the step completes by itself. No tap needed." at 8.5 s (during the hold), then "That line is real sensor data from the G2." at 13.1 s. |
| J | The caption could imply this exact moment was recorded. | Caption: "A sit-up logged on a real G2, replayed through Yoisho's detector". |
| M | Type too small; the graph appeared during the countdown; three hold indicators competed; particles fell inside the graph. | Larger type (32/23/24/26 px). The graph fades in at 4.3 s, after "1". The figure's dot ring is dimmed to 0.35. The panel has a dark backing. |
| T (English) | "from G2" → "from the G2"; "Motion sensor on G2" → "G2 motion sensor". | Done. |
| T | Optional README sentence saying that the video graph is one of the real logs. | Added to README §Sit-up detection. |
| J | `README.md` "[N]/20" is unfilled. | Not changed: it is inside the hidden `<!-- NUMBERS -->` comment and is not rendered. |
| J | Optional: a 2–3 s real capture of the app (simulator or Even app mirror). | Not done this round (see the report to the parent). |

### Round 2 (re-check): J SUBMITTABLE, M USABLE AS IS, T OK (English OK)

Optional leftovers, all done: the clip starts 0.5 s later so the smoothed line no longer opens with a settling dip (`BEFORE` 7.5). The "Yoisho!" bubble moved 30 px right, clear of the "0.75" label. "That line" became "The bold line" (the graph has two lines). Subtitle cues no longer overlap (checked over all 28 cues). The video is 1:36 (`build/out/yoisho-demo.mp4`).

## Real capture in the simulator (2026-11-29, evening)

Scene 05b-sim (6 s) is a real capture, not a reenactment: the app (main) running in the Even Hub simulator with the live OpenRouter key. Frames come from the simulator's glasses framebuffer (`/api/screenshot/glasses`, about 150 polls a second) and play back in real time. The task went in through the app's dev command hook (`?devcmd`: hold, two partials, then say), because the simulator has no microphone. The first step, "Pick up your bag", is Claude Haiku 5.5's live reply (1530 ms in the server log). The capture tool is `tools/sim_clip.py`; the frames are in `assets/sim/`.

Review (J judge, T G2 technician, E English editor): J SUBMITTABLE, T OK (the screens match the animated ones), E NEEDS FIXES. All fixed:

| From | Finding | What we did |
| --- | --- | --- |
| E, T | "Sitting up, Claude's first step…" has a dangling modifier, and the capture's posture was "unknown". | "If you're already up, Claude's first step goes straight to the task." |
| E | "the spoken task was entered with a dev command": nothing was spoken. | "…so speech input was simulated with a dev command." |
| J | Weak bridge back to the lying-down scene. | Scene 06 opens with "Back on the couch, it knows you're lying down…". |
| T | The reenactment's why line was lower case; the real app shows a capital. | "why: So tomorrow morning is calm". |
| E | Optional rewording of the second caption line. | "Recorded from the simulator's glasses display in real time." |
| T | No tap in the capture (`say` sends the final transcript). | Left as is; the caption says input was simulated. |

## User video reviews #1-#8 and the new ending (2026-11-29, 19:00-19:45)

Built by a fork of C. That fork could not start sub-agents, so the reviewer rounds below were done by the same model, reading contact sheets (one frame every 1.1-2.5 s, plus `build/out/scenes.jpg`). They were not independent reviewers. Independent reviews (motion designer, first-time viewer, illustrator/animator) are still to do.

| # | User review item | Where now | What changed |
| --- | --- | --- | --- |
| 1 | Rooms in G2 green dots look like the glasses screen | All scenes | The room is a flat full-colour illustration on a light palette (`dotlib.js`). G2 green appears only inside the glasses panel, which is drawn as a lens (dark rim, bridge, "What the glasses show"). The intro has the same palette. The real-data graph is a white data card. |
| 2 | Setup scene makes it look tedious | 04-setup off | Its line "Yoisho handles the moving part." opens 05-talk. |
| 3 | The person's line should sound reluctant | 05-talk | "Ugh… I really have to pack for tomorrow." (am_michael). Tried 4 spellings; Whisper heard "Ugh..." correctly with a 0.24 s pause, so that one was kept. The transcript on the glasses follows it; the task title stays "Pack for tomorrow's trip". |
| 4 | "Still too big?" is unclear | 08-steps | "Still feels like too much? Swipe down, and it breaks into an even smaller step." The swipe lands on "Swipe down". |
| 5 | Background scene is Even's platform behaviour | 10-background off | 08 ends on step 4, 09 opens on step 5. |
| 6 | Cause and effect too fast | 05, 06, 08, 09, 11, 12 | Each tap is one beat: the action finishes, a cut to the ring close-up for the tap, then the glasses view grows over a dimmed room to show DONE / NICE YOISHO! / ROLLING!, then back. Narration lands with or before the action. |
| 7 | Rolling needs a break; one-more screen as a side note; no blank | 09-rolling | Headline "Once you've started, the rest just follows." (narrated). Then the one-more screen, small, with "Want more help? Tap for one more step. Leave it, and the glasses clear after a minute." This matches reducer.ts: oneMore appears after ROLLING_MS 3 s and goes blank after BLANK_MS 60 s. No blank tail. |
| 8 | Anatomy, ring, glasses, overlaps, quality | All scenes | Arms start at the shoulder: upper arm 15, forearm 13.5, tapered limbs, hands with thumbs, shoes, a shaded torso. The head has a nose, ear, eye and hair. The G2 is drawn in profile (front rim plus temple arm). The lying pose has the head on the armrest, a raised knee, and the phone held above the face. Hold, tap and swipe on the R1 are full-screen close-ups of a hand with the ring on the index finger and the thumb working it. The speech bubble moved clear of the phone and the panel. |
| E1 | Three other uses, about 6 s each | 11-uses | App ("Okay. Back to my app." → Open your laptop), dishes ("Ugh, the dishes." → Turn on the tap), report ("That report…" → Open the doc). Each one goes: say it → step 1 → do it → ring close-up → DONE. |
| E2 | Why glasses | 12-why | Notifications pile up on a phone. Then hands full with a laundry basket while the step stays in view. Then a ring tap → DONE. |
| E3 | Speed and how it works | 12b-how | "Claude writes your steps", "G2's motion sensor knows when you sit up" and `lines.speed_line` "First step in seconds". The median of 2.17 s is above 1.5 s, so no number is shown. |
| E4 | Close and final line | 14-close | `lines.closing_line`, then "Even AI answers your questions. Yoisho gets you moving." with "Built for Even G2", then the logo, `lines.final_line` "Yoisho. Up we go.", the repo URL, and a small reprise of the cries. |

Build: output is written atomically (temp name, then `os.replace`). After every full build, each scene's midpoint frame in the final mp4 is compared with `build/seg/<id>.mp4`, and `build/out/scenes.jpg` is written. All 11 scenes passed (diff ≤ 3.5 / 255). Length 2:13.5.

### Reviews of cdf8047 (run by the coordinator): first-time viewer CLEAR with fixes, motion designer NEEDS FIXES, illustrator NOT YET → fixed

| Item | What changed (scene, time in the new cut) |
| --- | --- |
| A1 ring arm grows from the chest | The near arm is drawn after the torso (`front2`), from the shoulder with the elbow down to the seat. In 05-talk (0:15-0:27) the ring hand rests on the chest. |
| A2 narrow shoulders, mitten hands | The chest is ±9 dots with a rounded shoulder. The neck is 3.5 dots wide. Short sleeves have a hem line and there is an elbow crease. Hands have a palm, four fingers and a thumb at −50°. |
| A3 phone reads as a bar | 5×9 phone in 3/4 view, tilted toward the face, with a glowing screen. Fingers wrap the far edge and the thumb the near edge. |
| A4 glasses read as a T or a magnifier | 3.2×2.2 rounded lens frame with a faint green tint in front of the eye, and a 0.9-dot temple to the ear, hooked down behind it. |
| A5 the sit-up is a pivot | Over 1.0 s: a 3° lean back, then the hand plants on the cushion 10 dots behind the hip and pushes, 4° overshoot and settle. The legs swing down from 0.4 s and the head leads by 0.1 s. The phone is put down on the cushion (06, about 0:34.8). |
| A6 bubble | "Yoisho!" sits 20 dots up and to the left of the head. The chart is hidden during the sit-up. |
| A7 walking, basket, close-up hand | Hands swing ±12 dots opposite the legs, elbows bent, with a 1.5-dot hip bob and a 3° lean. The basket has handles that the hands grip. In the ring close-up the wrist tapers, there is a palm crease, and the curled fingers are three capsules. |
| B1 three places at once | The graph is off during the countdown and sit-up. After NICE YOISHO! and step 2, it is shown alone, 1120 px wide, over the dimmed room (06, 0:40.7-0:45.2), with "The bold line is real sensor data from the G2." The countdown has "Get ready…". |
| B2 the corner view flips during the close-up | The corner view holds still during every close-up. The tap close-up is a hard cut (ripple, then 0.3 s hold), then a hard cut to the enlarged DONE / ROLLING!. The dissolves are gone. |
| B3 first tap unexplained | The walk ends at 4.4, the hand rises, and the tap comes at 6.2 (0:51.4), after "One short line at a time", with "Done? One tap on the ring." Then "Hands full? Still one tap." at the second tap (0:57.0). |
| B4 the real capture interrupts the story | Moved after 09-rolling (1:20.3-1:28.3), 8 s (re-cut 2.0-10.0 s of the capture). Narration: "Here's the real app in the simulator, with Claude's live reply." |
| B5 other uses | Speech starts 2.6 s into the scene, 6.5 s per use. "Okay. Back to my side project." Home desk (wood, window, plant, lamp) and office desk (grey, blinds, wall clock). Bubble times follow the cues. |
| B6 fourth tap beat | Dropped from 12-why. It ends on "the next step stays in front of you" (7.4 s). |
| B7 how-it-works card | Icons 150×120, labels 40 px, centred, "First step in seconds" 52 px orange, 7.8 s. |
| B8 close | "Yoisho gets you moving." rises in with the voice (0.3 s). "Built for Even G2" is 22 px. |
| B9 small glasses text | The corner glasses view is 1.15× larger (top right). Results are still shown on the enlarged view. Kept at 1.15 instead of 1.3 so the view does not cover the room. |
| B10 SRT | Two overlaps fixed (06 and 12b). Strict overlaps: 0 of 37 cues. |

Length 2:17.9. Per-scene check: 11 of 11 OK. The contact sheet (one frame every 2 s) was checked: no overlaps, and the glasses text is readable.

### Round 2 reviews of e606f52: viewer CLEAR (barely), motion designer NEEDS FIXES, illustrator NOT YET → fixed

| Item | What changed (scene, time in the new cut, 2:19.7) |
| --- | --- |
| *1 carry | 12-why 1:51.4–1:58.8: the basket sits in front of the belly with both hands through the near-side handle, elbows bent, and it bobs with the hip. The walk stops at about 700 px, clear of the glasses view. |
| *2 lying face | The face turns to the phone (`lookPhone`), and the top of the head stays square to the face. There is a visible near-shoulder cap. The lens frame is in front of the eye and the temple runs to the ear (02, 05, 06). |
| 3 suitcase moved untouched | 08 0:47.6–1:09.4: he walks to the closet, reaches in, grips the pulled-up trolley handle, and steps back pulling it on its wheels. Later he kneels, pushes the top, and it tips over away from him. He ends kneeling, the same pose 09 opens with. |
| 4 close-up thumb | The thumb starts at the side of the index knuckle. The hand moved 120 px left. |
| 5 dishes | 11 about 1:38: he holds a plate under the tap with the other hand. |
| 6 hands, phone on the seat | Fingers have visible gaps. The phone left on the cushion lies face-up in 3/4 view. |
| 7 sit-up, bubble | 1.0 s with the hand planted on the cushion (already in e606f52). The bubble is clamped inside the frame. |
| 8 dark bar at the panel's edge | Removed (it was the lens bridge stub). |
| *9 real capture | 05b 1:20.0–1:29.6: a 0.5 s "REAL CAPTURE" title card, then the framebuffer at 2.3× (70% width) with 30 px captions. Narration: "Everything so far was a reenactment. This is the real app, running in the simulator, with Claude's live reply. … Sitting up, Claude skips the sit-up." The hourglass wait is real time and was not cut. |
| *10 after rolling | 09 1:09.4–1:20.0: the "Want more help?" caption sits below the glasses view on a white card. The hold after it is about 1.3 s. The headline's narration has no subtitle (`nosub`). |
| *11 DONE stars over the next step | `celebrate`: the stars fade out over 2 steps, then the next step fades in over 2 steps (still 4 × 166 ms), so they never overlap. |
| 12 "Back on the couch?" | Now "Step one is simple: sit up." followed by "Get ready…". |
| 13 graph | Shown at 1.5× and held 1 s longer (06 0:42.1–0:47.6). The caption is "A real sit-up, recorded on a G2 · replayed through Yoisho's detector". |
| 14 talk | 05: "The words appear as you speak." comes after the spoken line ends, then "One tap sends them." comes before the close-up, and the tap lands at 0:27.6. The bubble is smaller. |
| 15 fourth tap, jump to kneeling | The last tap in 08 stays in the room (no close-up). 08 ends kneeling, so the cut to 09 doesn't jump. |
| 16 polish | 06→08 is a straight cut (`cut_out` / `cut_in`). The walk-in starts at once. The how-it-works icons are 200×160, labels 50 px, the speed line 60 px, with about 0.9 s of hold. |

The per-scene check passed 11 of 11 scenes, with strict subtitle overlaps at 0 of 39 cues. On the contact sheet (one frame every 2 s), no element hides another and the glasses text is readable.

### Round 3 on 2d7deec: all three passed (illustrator USABLE, motion designer USABLE AS IS, viewer CLEAR). Last polish pass → 2:15.0

| Item | What changed (time in the new cut) |
| --- | --- |
| 1 other uses drag | Each vignette is now 4.8 s: say it → step 1 → do it → tap close-up → DONE on the enlarged view for about 1 s, then the next vignette. The scene went from 21.8 s to 16.7 s (1:30.3–1:47.0). |
| 2 rolling order | ROLLING! is held 1.5 s, then the small "Want more help?" side note for about 2 s, then the headline card to the end of the scene (1:11.0–1:20.0). There is no jump back. |
| 3 capture line | "You're already sitting up, so Claude skips that step." |
| 4 lying glasses and face | The near lens is a foreshortened dark oval with a green glint, in front of the eye. The frame line runs to the ear. The nose is larger and there is an eye and a brow, all turned to the phone. |
| 5 suitcase tip | The palm stays on the top edge through the whole tip, then rests on the case and runs the zip. |
| 6 fourth tap | 08 ends with the unzip, then a ring tap with a ripple in the room and DONE, then a hard cut (`cut_out`/`cut_in`) to 09 on "Put in one shirt" (1:10–1:11). |
| 7 (optional) | "SIT-UP DETECTED" is larger (32 px). The phone drop, the close-up's curled fingers and centring the how-it-works card were not done. |

The per-scene check passed 11 of 11 scenes, with strict subtitle overlaps at 0 of 39. The contact sheet (one frame every 2 s plus dense frames at the scene joins) shows no hidden elements, no blank holds and no backwards jumps.
