"""Narration with VoiceStudio from a project's script.txt, in the ONE approved narrator voice.

Every line is cloned from the narrator profile (see voiceref.py), so the speaker stays the same between
lines. Per line: `takes` takes (seed + 100*k), each scored for clipping, clicks, a noisy start and how
far its tone colour (timbre) and pitch are from the reference clip; the best is kept, trimmed, faded
(20 ms) and joined with gap_line / gap_paragraph pauses. A line whose best take still sounds off gets
up to 3 extra takes, then a WARNING. Takes are cached in voice/lines/ by text + voice, so editing one
line redoes only it. Writes voice/voiceover.wav, voice/voiceover.mp3, voice/spoken.txt.

    python tools/moc.py voice "<Project>"        (runs this under uv with numpy)
"""
import hashlib, json, subprocess, sys
import numpy as np
from moclib import parse_script, project_dir, settings
from vslib import NARRATOR_WAV, narrator, pitch, read_wav, same_voice, speech, timbre, write_wav

DRIFT_OK, DRIFT_MAX = 0.05, 0.15   # pitch away from the reference (expressive lines move some)
SAME_OK, SAME_MIN = 0.95, 0.85     # timbre correlation with the reference


def clean_score(a: np.ndarray, sr: int) -> float:
    """Lower is cleaner: clipping, sample jumps (clicks), a start louder than the rest (noise burst)."""
    clip = float((np.abs(a) >= 32000).mean())
    jump = float(np.abs(np.diff(a)).max() / 32768) if len(a) > 1 else 1
    k = int(sr * 0.3)
    head = float(np.sqrt((a[:k] ** 2).mean() + 1e-9))
    tot = float(np.sqrt((a ** 2).mean() + 1e-9))
    return clip * 50 + jump + (head / tot if head / tot > 1.3 else 0)


def drift(a: np.ndarray, sr: int, ref: float) -> float:
    p = pitch(a, sr)
    return abs(p - ref) / ref if p > 0 else 0.0


def trim(a: np.ndarray, sr: int) -> np.ndarray:
    idx = np.where(np.abs(a) >= 300)[0]
    if not len(idx):
        return a
    a = a[max(0, idx[0] - int(sr * 0.03)): min(len(a), idx[-1] + int(sr * 0.06))].copy()
    f = min(int(sr * 0.02), len(a) // 2)
    if f > 0:
        r = np.linspace(0, 1, f)
        a[:f] *= r
        a[-f:] *= r[::-1]
    return a


def main():
    proj = project_dir(sys.argv[1])
    cfg = settings(proj)
    v = cfg["voice"]
    n = narrator()
    ref = float(n["pitch"])
    lines = parse_script(proj)
    cache = proj / "voice" / "lines"
    cache.mkdir(parents=True, exist_ok=True)
    speed = float(v.get("speed", 1.0))
    takes = int(v.get("takes", 3))

    def body(text: str, seed: int) -> dict:
        b = {"model": "omnivoice", "input": text, "voice": n["profile_id"], "response_format": "wav", "seed": seed,
             "language": n["language"], "num_step": n["num_step"]}
        if abs(speed - 1.0) > 1e-3:
            b["speed"] = speed
        return b

    ra, rsr = read_wav(NARRATOR_WAV)
    ref_t = timbre(ra, rsr)
    off = lambda x, sr_: (drift(x, sr_, ref) > DRIFT_MAX) or (same_voice(ref_t, x, sr_) < SAME_MIN)
    voice_key = {"narrator": n["profile_id"], "ref_pitch": round(ref), "speed": speed, "num_step": n["num_step"], "pick": "timbre"}
    print(f"voice: '{n['name']}' (cloned from _engine/voice/narrator.wav, {ref:.0f} Hz), {len(lines)} lines, {takes} takes each")
    clips, sr, pitches, sames, warn, used = [], None, [], [], [], set()
    for i, ln in enumerate(lines):
        key = hashlib.sha1(json.dumps([ln["say"], voice_key], sort_keys=True).encode()).hexdigest()[:10]
        f = cache / f"{i + 1:03d}_{key}.wav"
        used.add(f.name)
        if f.exists():
            a, sr = read_wav(f)
            tag = "cached"
        else:
            best = None
            seeds = [int(n["seed"]) + 100 * k for k in range(takes)]
            k = 0
            while k < len(seeds):
                x, sr = speech(body(ln["say"], seeds[k]))
                s = (clean_score(x, sr) + max(0.0, drift(x, sr, ref) - DRIFT_OK) * 10
                     + max(0.0, SAME_OK - same_voice(ref_t, x, sr)) * 20)
                if best is None or s < best[0]:
                    best = (s, x)
                k += 1
                if k == len(seeds) and off(best[1], sr) and len(seeds) < takes + 3:
                    seeds.append(int(n["seed"]) + 100 * len(seeds))
            a = trim(best[1], sr)
            write_wav(f, a, sr)
            tag = "new   "
        p, same = pitch(a, sr), same_voice(ref_t, a, sr)
        pitches.append(p); sames.append(same)
        bad = off(a, sr)
        if bad:
            warn.append(i + 1)
        print(f"  {i + 1:3d} {tag} {len(a) / sr:5.2f}s {p:4.0f} Hz voice {same:.2f} {'OFF ' if bad else ''}{ln['say']}", flush=True)
        clips.append(a)
    for f in cache.glob("*.wav"):
        if f.name not in used:
            f.unlink()
    parts = [np.zeros(int(sr * cfg["lead_in"]), np.float32)]
    for i, a in enumerate(clips):
        if i > 0:
            parts.append(np.zeros(int(sr * (cfg["gap_paragraph"] if lines[i]["pause_before"] else cfg["gap_line"])), np.float32))
        parts.append(a)
    parts.append(np.zeros(int(sr * cfg["tail"]), np.float32))
    y = np.concatenate(parts)
    out = proj / "voice" / "voiceover.wav"
    write_wav(out, y, sr)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(out), "-b:a", "192k", str(proj / "voice" / "voiceover.mp3")], check=True)
    (proj / "voice" / "spoken.txt").write_text("\n".join(l["say"] for l in lines) + "\n", encoding="utf-8")
    ps = [p for p in pitches if p > 0]
    print(f"wrote voice/voiceover.wav + .mp3  ({len(y) / sr:.2f} s)")
    print(f"pitch: lines {min(ps):.0f}-{max(ps):.0f} Hz, median {float(np.median(ps)):.0f} Hz (reference {ref:.0f} Hz); "
          f"voice match (timbre): min {min(sames):.2f}, median {float(np.median(sames)):.2f} (1 = identical tone colour)")
    if warn:
        print(f"WARNING: lines {warn} sound unlike the narrator (pitch > {DRIFT_MAX:.0%} off or voice match < {SAME_MIN}). "
              f"Listen to them; reword the line slightly (the cache key changes) and run voice again.")


if __name__ == "__main__":
    main()
