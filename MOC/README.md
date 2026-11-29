# MOC — Motion-as-Code videos

Every video is one folder here: `MOC\<Project Name>\`. `_engine\` is the shared engine and must not be
edited per project.

## Make a video
In Claude Code, ask for it, for example: *"Use the moc-video skill: a 2-minute CNN explainer with 4-5
layers, explained with an image."* The skill (`C:\Users\Admin\.claude\skills\moc-video\`) then:
1. writes the narration, then **waits for your approval**;
2. records the voice and aligns every word (VoiceStudio is started automatically). Every video uses the
   same narrator, cloned from `_engine\voice\narrator.wav` (approved once with `moc.py voice-ref --approve`);
3. builds the shots and renders preview sheets, then **waits for your approval**;
4. renders the video (high quality, about 40 min per minute of video), adds sound effects and subtitles.

## A project folder
| File | What it is |
|---|---|
| `<Project>.mp4` | the final video (1920×1080, 60 fps, voice + sound effects) |
| `<Project>.srt` | subtitles |
| `script.txt` | the narration |
| `timeline.ts` | the shots (which plate shows which lines) |
| `sfx.json` | sound settings (the plates make their own sounds; extra cues optional) |
| `project.json` | title, pauses between lines, speed, accent colours (no speaker: the narrator is global) |
| `voice\` | voiceover.mp3 / .wav, per-line takes |
| `data\` | word timings (lyrics.json), audio analysis, cut list |
| `previews\` | preview sheets and stills |
| `scenes\` | custom plates (if any) |
| `out\` | the render without sound, and the mix |

## Commands (run by the skill; you can run them too)
```
python "F:/Project/Motion as code/MOC/_engine/tools/moc.py" new|voice|align|check|still|render|finish|preview "<Project>"
python "F:/Project/Motion as code/MOC/_engine/tools/moc.py" voice-ref [--seed N | --approve]     # the narrator (once)
```
`preview` opens a live player at http://localhost:5173 (space = play, arrows = seek).
