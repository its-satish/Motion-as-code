"""Subtitles (.srt) from data/lyrics.json: one cue per script line, long lines split at word
boundaries (max 42 characters per cue), timed from the aligned words.

    python tools/moc.py finish "<Project>"   (or: python tools/srt.py "<Project>" out.srt)
"""
import json, sys
from pathlib import Path
from moclib import need, project_dir

MAX = 42


def ts(t):
    t = max(0.0, t)
    h, r = divmod(int(round(t * 1000)), 3600000)
    m, r = divmod(r, 60000)
    s, ms = divmod(r, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def chunks(words):
    out, cur = [], []
    for w in words:
        if cur and len(" ".join(x["w"] for x in cur + [w])) > MAX:
            out.append(cur)
            cur = []
        cur.append(w)
    if cur:
        out.append(cur)
    # avoid a lonely last word
    if len(out) > 1 and len(out[-1]) == 1 and len(" ".join(x["w"] for x in out[-2] + out[-1])) <= MAX + 8:
        last = out.pop()
        out[-1] = out[-1] + last
    return out


def make(proj: Path, dest: Path):
    need(proj / "data" / "lyrics.json", f'run: python tools/moc.py align "{proj.name}"')
    lines = json.loads((proj / "data" / "lyrics.json").read_text(encoding="utf-8"))["lines"]
    cues = []
    for l in lines:
        for c in chunks(l["words"]):
            text = " ".join(w["w"] for w in c).strip()
            if text.strip("—–-→… "):
                cues.append([c[0]["start"], c[-1]["end"], text])
    for i, c in enumerate(cues):  # hold each cue a little, never into the next
        nxt = cues[i + 1][0] if i + 1 < len(cues) else c[1] + 1
        c[1] = min(max(c[1] + 0.25, c[0] + 0.8), nxt - 0.02)
    dest.write_text("\n".join(f"{i + 1}\n{ts(a)} --> {ts(b)}\n{t}\n" for i, (a, b, t) in enumerate(cues)), encoding="utf-8")
    print(f"wrote {dest.name} ({len(cues)} cues)")


if __name__ == "__main__":
    p = project_dir(sys.argv[1])
    make(p, Path(sys.argv[2]) if len(sys.argv) > 2 else p / f"{p.name}.srt")
