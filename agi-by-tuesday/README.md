# AGI by Tuesday

A 3-minute nature-documentary parody, built in Three.js and rendered frame by frame. Every picture and sound is made in code, apart from the voices, which are ElevenLabs library voices.

## Render it again

You need Node 22, Playwright with Chromium, Python 3 with numpy, ffmpeg with libass, and the Inter font installed on the system (the files are in `fonts/`).

```
npm install
python3 tools/tts.py            # voices; skipped for lines already in audio/vo_raw. Needs ELEVENLABS_API_KEY
python3 tools/vo_process.py     # trims and levels the voices, measures each line
node tools/timeline.mjs         # lays out the film from the measured lines
python3 tools/sound.py          # music, effects and mix -> out/mix.wav
node tools/render.mjs           # 5,400 PNG frames -> frames/. Resumes where it stopped; --workers 4
bash tools/assemble.sh          # subtitles, title, encode -> out/agi-by-tuesday.mp4
python3 tools/verify.py         # format, sync, blank frames, last frame
bash tools/contact.sh           # one frame every 5 s
```

The voice takes are included, so `tts.py` makes no API calls unless you change a line.

## How it fits together

- `script/lines.json`: the script, voices and voice settings.
- `tools/timeline.mjs`: turns measured voice lengths into `out/timeline.json`. Picture, sound and subtitles all read that file.
- `src/scenes/s1.js` to `s7.js`: one file per scene. `src/kit` holds the shared room and the robot vacuum.
- `src/core`: noise and easing helpers, materials, and the post chain (depth of field, bloom, grade, grain).

Each frame depends only on its frame number. Nothing uses the clock or unseeded randomness, so frames can be rendered in any order and come out the same.

## Fact note

The one real event is the Dartmouth summer study. The proposal is dated 31 August 1955, was for the summer of 1956, and says: "We think that a significant advance can be made in one or more of these problems if a carefully selected group of scientists work on it together for a summer." The chalkboard line "back by september" is a joke.
