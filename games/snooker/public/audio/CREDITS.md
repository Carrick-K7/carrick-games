# Free recorded table sounds

All source recordings below are **Creative Commons Zero (CC0 1.0)**, free to copy, modify and use commercially. No paid libraries, subscriptions, preview-only commercial licenses or generated impacts are used.
License: https://creativecommons.org/publicdomain/zero/1.0/
Source pages and license links verified on 2026-09-13.

| Local file | Original recording and author | Source | Excerpt (seconds) |
| --- | --- | --- | --- |
| ball-contact.wav / ball-contact-soft.wav / ball-contact-firm.wav | billiard ball clack — Za-Games | https://freesound.org/people/Za-Games/sounds/539854/ | Complete 0.239-second recording |
| cue-strike-1.wav | BILLIARD pool shots- CsG.wav — csaszi | https://freesound.org/people/csaszi/sounds/350918/ | 7.087–7.420 |
| cue-strike-2.wav | Same as above | Same as above | 13.410–13.615 |
| cushion-contact.wav / cushion-contact-soft.wav | pool-ball-bounce-off-rail.wav — mccarthy@bedmas.com | https://freesound.org/people/mccarthy%40bedmas.com/sounds/42364/ | 0.371–0.660 |
| ball-pocket.wav | Potting snooker balls.mp3 — Caitlin_100 | https://freesound.org/people/Caitlin_100/sounds/365525/ | 0.558–1.100 |

Downloaded from Freesound's publicly available high-quality audio previews under the recordings' CC0 license:
- https://cdn.freesound.org/previews/539/539854_12029332-hq.mp3
- https://cdn.freesound.org/previews/350/350918_1147184-hq.mp3
- https://cdn.freesound.org/previews/42/42364_450724-hq.mp3
- https://cdn.freesound.org/previews/365/365525_5407590-hq.mp3

Edits: isolated excerpts, mono conversion, 48 kHz PCM export, DC removal, peak level adjustment, 0.29 ms boundary fade-in and 40 ms fade-out. No pitch shifting or synthesized noise. The collision recordings were remastered on 2026-09-16 with gentle high/low-pass filtering, targeted resonance reduction on ball contacts, and shorter noise tails; separate velocity layers are crossfaded at runtime. Cue and pocket WAVs remain unchanged. Original collision excerpts are in the supplied Carrick-Snooker-v28-source.zip under assets/audio-source. Its scripts/master-collisions.py reproduces the mastered collision files. WAV exports do not imply lossless original-source quality: downloads were compressed previews. The cushion recording was originally made with a Nokia 6125i phone, as disclosed by its author.

Runtime processing in src/impact-audio.ts works on decoded samples at the device sample rate. It trims pre-roll, shortens the cue tail and attenuates the shared collision resonances near 2.07 and 2.27 kHz. The WAVs are unchanged. Cue take 1 supplies the body of every strike. Take 2 adds a brief tip accent that grows with velocity. Ball and cushion layers follow impact speed. At playback, speed and cue offset shape the high frequencies and playback rate. Filtered early reflections arrive from both sides of the room. The pocket sound uses its recorded tail. When a pack splits, the first impact plays at its usual level and closely overlapping contacts are attenuated or omitted. A bus compressor limits louder combined impacts.
