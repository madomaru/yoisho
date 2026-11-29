# Yoisho demo video: script

Generated from `timeline.json` by `tools/script_md.py`. Edit the timeline, not this file.

Narration voice: Kokoro `bf_emma`. Subtitles: the same English text, burned in, plus `yoisho-demo.en.srt`.

| # | Time | Scene | On screen | Narration / subtitle | Footage |
| --- | --- | --- | --- | --- | --- |
| 01-intro | 0:00.0–0:06.0 (6.0s) | anim | Intro animation: よいしょ · Yoisho (yo-ee-sho) = Up we go! + effort cries from 10 languages | [0.4s] Yoisho! It's what people in Japan say as they heave themselves up. |  |
| 02-couch | 0:06.0–0:15.4 (9.4s) | anim | Animated reenactment (assets/anim-couch.html), glasses screens recreated from the app | [0.3s] Your flight leaves at seven tomorrow. The reminder went off an hour ago, and you swiped it away. Reminders tell you what to do. Your body still won't move. |  |
| 03-problem | (off) | title | Reminders tell you *what* to do. / Your body still won't move. | Reminders tell you what to do. Your body still won't move. Yoisho handles the moving part. | Off since 18:40: the couch scene already shows the problem (its line moved into scene 02), so the product appears sooner. |
| 04-setup | (off) | anim |  | Yoisho handles the moving part. Setup takes a minute: start a small server with your OpenRouter key, scan the QR code in the Even app, and Yoisho opens on the glasses. | Off (user review, 2026-11-29): setup belongs in the README; in the video it made the app look tedious. Its first line moved to 05-talk. |
| 05-talk | 0:15.4–0:27.6 (12.2s) | anim | Animated reenactment (assets/anim-talk.html), glasses screens recreated from the app | [0.3s] Yoisho handles the moving part.<br>[2.5s] Still lying down, you hold the ring and say the task.<br>*(person, synthetic voice)* [5.9s] “Ugh… I really have to pack for tomorrow.”<br>[8.7s] The words appear as you speak. One tap sends them. |  |
| 05b-sim | 0:27.6–0:33.6 (6.0s) | anim | REAL CAPTURE (assets/anim-sim.html): the app running in the Even Hub simulator, glasses framebuffer in real time, live Claude reply (tools/sim_clip.py) | [0.2s] Here's the real app in the simulator. If you're already up, Claude's first step goes straight to the task. |  |
| 06-situp | 0:33.6–0:50.3 (16.7s) | anim | Animated reenactment (assets/anim-s3.html) + graph of a real G2 motion-sensor log (assets/imu-real.js); detection lands on NICE YOISHO! | [0.3s] Back on the couch, it knows you're lying down, and packing means getting up. So step one is simple. Sit up.<br>*(person, synthetic voice)* [7.2s] “Yoisho!”<br>[8.5s] Stay up for two seconds, and the step completes by itself. No tap needed.<br>[13.2s] The bold line is real sensor data from the G2. |  |
| 08-steps | 0:50.3–1:09.1 (18.8s) | anim | Animated reenactment (assets/anim-steps.html), glasses screens recreated from the app | [0.3s] While you were getting up, Claude wrote the next steps. One short line at a time.<br>[7.9s] Hands full? One tap on the ring.<br>[11.0s] Still feels like too much? Swipe down, and it breaks into an even smaller step. |  |
| 10-background | (off) | anim |  | Even if your phone pulls you back in, a tap on the ring still moves you on. | Off (user review, 2026-11-29): staying alive in the background is Even's platform behaviour, not Yoisho's selling point. 08 ends on step 4 'Unzip it'; 09 opens on step 5 with the case open, so the count runs straight on. |
| 09-rolling | 1:09.1–1:20.3 (11.2s) | anim | Animated reenactment (assets/anim-rolling.html), glasses screens recreated from the app | [0.3s] Five tiny steps, and you're rolling.<br>[5.2s] Once you've started, the rest just follows. |  |
| 11-other-uses | 1:20.3–1:29.5 (9.2s) | anim | Animated reenactment (assets/anim-other.html), glasses screens recreated from the app | [0.3s] It works for anything you keep putting off. The report you never finished. Or the dishes after dinner. |  |
| 12-numbers | (off) | title | First step on screen in *[MEDIAN] s* / Sit-ups detected: *[N]/20* | The first step appears in [MEDIAN] seconds. Sit-ups caught: [N] of twenty. | Only when the measurements meet requirements 12 (median <= 1.5 s, >= 18/20 sit-ups, 0 false alarms in 10 min). Fill in the numbers, then set enabled to true. |
| 13-end | 1:29.5–1:36.0 (6.5s) | end | Even AI answers questions. / *Yoisho gets you off the couch.* / It notices you sit up and keeps the next step in view. / Say “yoisho” as you get up. | [0.4s] Even AI answers questions. Yoisho gets you off the couch. |  |

**Total: 1:36.0** (limit 3:00).
