# Yoisho demo video: script

Generated from `timeline.json` by `tools/script_md.py`. Edit the timeline, not this file.

Narration voice: Kokoro `bf_emma`. Subtitles: the same English text, burned in, plus `yoisho-demo.en.srt`.

| # | Time | Scene | On screen | Narration / subtitle | Footage |
| --- | --- | --- | --- | --- | --- |
| 01-intro | 0:00.0–0:06.0 (6.0s) | anim | Intro animation: よいしょ · Yoisho (yo-ee-sho) = Up we go! + effort cries from 10 languages | [0.4s] Yoisho! It's what people in Japan say as they heave themselves up. |  |
| 02-couch | 0:06.0–0:15.4 (9.4s) | anim | Animated reenactment (assets/anim-couch.html), glasses screens recreated from the app | [0.3s] Your flight leaves at seven tomorrow. The reminder went off an hour ago, and you swiped it away. Reminders tell you what to do. Your body still won't move. |  |
| 03-problem | (off) | title | Reminders tell you *what* to do. / Your body still won't move. | Reminders tell you what to do. Your body still won't move. Yoisho handles the moving part. | Off since 18:40: the couch scene already shows the problem (its line moved into scene 02), so the product appears sooner. |
| 04-setup | 0:15.4–0:26.2 (10.8s) | anim | Animated reenactment (assets/anim-setup.html), glasses screens recreated from the app | [0.3s] Yoisho handles the moving part. Setup takes a minute: start a small server with your OpenRouter key, scan the QR code in the Even app, and Yoisho opens on the glasses. |  |
| 05-talk | 0:26.2–0:35.4 (9.2s) | anim | Animated reenactment (assets/anim-talk.html), glasses screens recreated from the app | [0.3s] Still lying down, you hold the ring and say the task.<br>*(person, synthetic voice)* [3.6s] “Pack for tomorrow's trip.”<br>[6.0s] The words appear as you speak. One tap sends them. |  |
| 05b-sim | 0:35.4–0:41.4 (6.0s) | anim | REAL CAPTURE (assets/anim-sim.html): the app running in the Even Hub simulator, glasses framebuffer in real time, live Claude reply (tools/sim_clip.py) | [0.2s] Here's the real app in the simulator. If you're already up, Claude's first step goes straight to the task. |  |
| 06-situp | 0:41.4–0:58.1 (16.7s) | anim | Animated reenactment (assets/anim-s3.html) + graph of a real G2 motion-sensor log (assets/imu-real.js); detection lands on NICE YOISHO! | [0.3s] Back on the couch, it knows you're lying down, and packing means getting up. So step one is simple. Sit up.<br>*(person, synthetic voice)* [7.2s] “Yoisho!”<br>[8.5s] Stay up for two seconds, and the step completes by itself. No tap needed.<br>[13.2s] The bold line is real sensor data from the G2. |  |
| 08-steps | 0:58.1–1:14.1 (16.0s) | anim | Animated reenactment (assets/anim-steps.html), glasses screens recreated from the app | [0.3s] While you were getting up, Claude wrote the next steps. One short line at a time.<br>[6.3s] Hands full? One tap on the ring.<br>[9.8s] Still too big? Swipe down for a smaller step. |  |
| 10-background | 1:14.1–1:20.6 (6.5s) | anim | Animated reenactment (assets/anim-background.html), glasses screens recreated from the app | [0.3s] Even if your phone pulls you back in, a tap on the ring still moves you on. |  |
| 09-rolling | 1:20.6–1:27.6 (7.0s) | anim | Animated reenactment (assets/anim-rolling.html), glasses screens recreated from the app | [0.3s] Five tiny steps, and you're rolling. From here, you can finish on your own. |  |
| 11-other-uses | 1:27.6–1:35.6 (8.0s) | anim | Animated reenactment (assets/anim-other.html), glasses screens recreated from the app | [0.3s] It works for anything you keep putting off. The report you never finished. Or the dishes after dinner. |  |
| 12-numbers | (off) | title | First step on screen in *[MEDIAN] s* / Sit-ups detected: *[N]/20* | The first step appears in [MEDIAN] seconds. Sit-ups caught: [N] of twenty. | Only when the measurements meet requirements 12 (median <= 1.5 s, >= 18/20 sit-ups, 0 false alarms in 10 min). Fill in the numbers, then set enabled to true. |
| 13-end | 1:35.6–1:42.1 (6.5s) | end | Even AI answers questions. / *Yoisho gets you off the couch.* / It notices you sit up and keeps the next step in view. / Say “yoisho” as you get up. | [0.4s] Even AI answers questions. Yoisho gets you off the couch. |  |

**Total: 1:42.1** (limit 3:00).
