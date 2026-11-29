"""MOC: one command for every step of a Motion-as-Code video.  Run from anywhere:

  python "F:/Project/Motion as code/MOC/_engine/tools/moc.py" <command> "<Project>" [options]

  voice-ref [--seed N | --approve]  ONE-TIME: render / approve the narrator voice (_engine/voice/), see voiceref.py
  new     "<Project>"            create MOC/<Project>/ from the template
  voice   "<Project>"            script.txt -> voice/voiceover.wav/.mp3 in the narrator voice (VoiceStudio must be running)
  align   "<Project>"            voice + script.txt -> data/lyrics.json, data/audio.json (word timings)
  check   "<Project>"            render previews/plates.png (3 frames per plate) + previews/cuts.png; fails on any plate error
  still   "<Project>" 12.5,40    render single frames to previews/f_XXXX.XX.png
  render  "<Project>" [--draft]  the video (no sfx) -> out/render.mp4   (high quality; --draft = fast)
  finish  "<Project>"            sound effects + mix + mux + subtitles -> <Project>.mp4, <Project>.srt
  preview "<Project>"            live preview in the browser (http://localhost:5173), Ctrl+C to stop

<Project> is a folder name inside MOC/ (e.g. "CNN Explainer") or a full path.
"""
import json, os, shutil, subprocess, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from moclib import APP, ENGINE, MOC, die, need, parse_script, project_dir, settings  # noqa: E402

TOOLS = Path(__file__).resolve().parent
PY_DEPS = ["--with", "numpy", "--with", "onnxruntime"]


def exe(name: str) -> str:
    """Full path of a program (on Windows bun/bunx are .cmd/.exe shims that subprocess cannot find by name)."""
    p = shutil.which(name)
    if not p:
        hint = {"bun": "npm i -g bun", "bunx": "npm i -g bun", "uv": "pip install uv", "ffmpeg": "winget install ffmpeg"}.get(name, "")
        die(f"'{name}' is not installed or not on PATH. {('Install: ' + hint) if hint else ''}")
    return p


def run(cmd, env=None, cwd=None):
    print("$ " + " ".join(f'"{c}"' if " " in str(c) else str(c) for c in cmd), flush=True)
    r = subprocess.run([exe(str(cmd[0]))] + [str(c) for c in cmd[1:]], env=env, cwd=cwd)
    if r.returncode != 0:
        die(f"step failed (exit {r.returncode}) — read the messages above")


def py(script, *args):
    """Run a tool under uv (numpy, onnxruntime) with UTF-8 output."""
    env = {**os.environ, "PYTHONIOENCODING": "utf8", "PYTHONUTF8": "1"}
    run(["uv", "run", "--no-project", *PY_DEPS, "python", str(TOOLS / script), *args], env=env)


def bun(proj: Path, *args):
    env = {**os.environ, "MOC_PROJECT": str(proj)}
    run(["bun", "scripts/render.ts", *args], env=env, cwd=APP)


def stale(proj: Path):
    """The plates read data/lyrics.json: it must exist and be newer than script.txt and the voice."""
    ly = proj / "data" / "lyrics.json"
    need(ly, f'run: moc.py voice "{proj.name}"  then  moc.py align "{proj.name}"')
    if (proj / "script.txt").stat().st_mtime > ly.stat().st_mtime + 1:
        die(f'script.txt changed after the last alignment.\n  -> run: moc.py voice "{proj.name}"  then  moc.py align "{proj.name}"')
    vo = proj / "voice" / "voiceover.mp3"
    if vo.exists() and vo.stat().st_mtime > ly.stat().st_mtime + 1:
        die(f'the voiceover is newer than the alignment.\n  -> run: moc.py align "{proj.name}"')


def cmd_new(name: str):
    dest = MOC / name
    if dest.exists():
        die(f"{dest} already exists")
    shutil.copytree(ENGINE / "template", dest)
    pj = dest / "project.json"
    j = json.loads(pj.read_text(encoding="utf-8"))
    j["title"] = name
    pj.write_text(json.dumps(j, indent=2), encoding="utf-8")
    print(f"created {dest}")
    for p in sorted(dest.rglob("*")):
        print("  " + str(p.relative_to(dest)))


def main():
    if len(sys.argv) >= 2 and sys.argv[1] == "voice-ref":
        return py("voiceref.py", *sys.argv[2:])
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    cmd, name = sys.argv[1], sys.argv[2]
    rest = sys.argv[3:]
    if cmd == "new":
        return cmd_new(name)
    proj = project_dir(name)
    if cmd == "voice":
        parse_script(proj)  # fail fast on script errors before calling VoiceStudio
        py("voice.py", str(proj))
    elif cmd == "align":
        py("align.py", str(proj))
    elif cmd == "check":
        stale(proj)
        (proj / "previews").mkdir(exist_ok=True)
        bun(proj, "sheet", "--plates", "--cols", "3", "--out", str(proj / "previews" / "plates.png"))
        bun(proj, "sheet", "--cuts", "--cols", "4", "--out", str(proj / "previews" / "cuts.png"))
        print("\nOK: previews/plates.png (rows = plates, 25% / 55% / 90% through each) and previews/cuts.png (2 frames before + 2 after each cut)")
    elif cmd == "still":
        stale(proj)
        if not rest:
            die("give times, e.g. still \"<Project>\" 3.5,12,40.2")
        bun(proj, "stills", "--t", rest[0], "--samples", "4")
    elif cmd == "render":
        stale(proj)
        (proj / "out").mkdir(exist_ok=True)
        out = str(proj / "out" / "render.mp4")
        t0 = time.time()
        if "--draft" in rest:
            bun(proj, "video", "--samples", "4", "--crf", "20", "--preset", "medium", "--out", out)
        else:
            bun(proj, "video", "--samples", "auto", "--min-samples", "4", "--max-samples", "12", "--shutter", "0.5", "--crf", "17", "--out", out)
        print(f"render done in {(time.time() - t0) / 60:.1f} min -> out/render.mp4")
    elif cmd == "finish":
        stale(proj)
        need(proj / "out" / "render.mp4", f'run: moc.py render "{proj.name}"')
        py("sfx.py", str(proj))
        final = proj / f"{proj.name}.mp4"
        run(["ffmpeg", "-v", "error", "-y", "-i", proj / "out" / "render.mp4", "-i", proj / "out" / "mix.wav", "-map", "0:v", "-map", "1:a",
             "-c:v", "copy", "-c:a", "aac", "-b:a", "320k", "-shortest", "-movflags", "+faststart", final])
        py("srt.py", str(proj), str(proj / f"{proj.name}.srt"))
        d = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(final)], capture_output=True, text=True).stdout.strip()
        print(f"\nDONE: {final.name} ({float(d):.1f} s), {proj.name}.srt, voice/voiceover.mp3")
    elif cmd == "preview":
        stale(proj)
        env = {**os.environ, "MOC_PROJECT": str(proj)}
        print("open http://localhost:5173  (space = play/pause, arrows = seek, [ ] = previous/next plate)")
        subprocess.run([exe("bunx"), "vite", "--port", "5173"], env=env, cwd=APP)
    else:
        print(__doc__)
        die(f"unknown command '{cmd}'")


if __name__ == "__main__":
    main()
