"""Sound design + final mix for a project: sfx.json cues on the aligned words, ducked under the voice,
loudness-normalised to -14 LUFS. Writes out/mix.wav (48 kHz stereo).

The plates make their own sounds on their own events (data/timeline.json "sounds", written by every
render/check): slam words, typed keys, strikes, stamps, ticks, transitions. sfx.json adds to them:
{
  "auto_sounds": true,          // false = only the cues below
  "auto_db": 0,                 // shift all plate sounds louder (+) / quieter (-)
  "cut_sound": "",              // an extra sound on every plate cut ("" = none, the default with plate sounds)
  "cut_db": -22,
  "cues": [
    { "sound": "impact_small", "line": "words from the line", "word": "word", "db": -16 },
    { "sound": "pen_tick",     "line": "words from the line", "word": "word", "edge": "end", "offset": 0.05 },
    { "sound": "typewriter",   "line": "words from the line", "type": true, "db": -26 },
    { "sound": "riser",        "t": 41.5, "db": -20 }
  ]
}
 line    : any part of one script line (case-insensitive), like lineOf() in the plates
 word    : one word of that line (punctuation ignored), like wordOf(); "nth" picks a repeat (0-based)
 edge    : "start" (default) or "end" of the word;  offset: seconds added
 type    : key clicks over every word of the line (or over "word" only)
 db      : loudness of the effect (-30 quiet … -12 loud; default -18)
 pan     : -1 left … 1 right;  rate: playback speed/pitch (1 = normal)

    python tools/moc.py finish "<Project>"     (mix + mux + subtitles)
"""
import json, re, subprocess, sys, wave
from pathlib import Path
import numpy as np
from moclib import SFX_DIR, die, need, project_dir

SR = 48000
# how a sound is placed on its cue time: onset = its hit lands on the time; peak = its loudest
# point lands on the time (whooshes); end = it finishes on the time (risers, reverse sucks); raw = as recorded
MODE = {"whoosh_fast": "peak", "whoosh_soft": "peak", "reverse_suck": "end", "riser": "end",
        "spark_sizzle": "raw", "projector_run": "raw", "tape_rewind": "raw", "scan_sweep": "raw", "spark_zip": "raw",
        "falling_pieces": "onset", "paper_slide": "onset"}
fold = lambda s: s.lower().replace("’", "'").replace("“", '"').replace("”", '"')
norm = lambda s: re.sub(r"[^a-z0-9()]", "", fold(s))
_cache = {}


def decode(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def takes(name):
    if name not in _cache:
        fs = sorted(SFX_DIR.glob(f"{name}_*.mp3"))
        if not fs:
            have = sorted({re.sub(r"_\d+$", "", f.stem) for f in SFX_DIR.glob("*.mp3")})
            die(f"unknown sound '{name}'. Available: {', '.join(have)}")
        out = []
        for f in fs:
            x = decode(f)
            x = x - x.mean()
            out.append(x / (np.abs(x).max() + 1e-9) * 10 ** (-1 / 20))
        _cache[name] = out
    return _cache[name]


def onset(x):
    a = np.abs(x)
    idx = np.where(a > 0.5 * a.max())[0]
    return max(0, int(idx[0]) - int(0.008 * SR)) if len(idx) else 0


def peak_at(x):
    env = np.convolve(np.abs(x), np.ones(int(0.02 * SR)) / (0.02 * SR), mode="same")
    return int(np.argmax(env))


def resample(x, rate):
    if abs(rate - 1) < 1e-4:
        return x
    n = int(len(x) / rate)
    return np.interp(np.arange(n) * rate, np.arange(len(x)), x).astype(np.float32)


def main():
    proj = project_dir(sys.argv[1])
    need(proj / "data" / "lyrics.json", f'run: python tools/moc.py align "{proj.name}"')
    LY = json.loads((proj / "data" / "lyrics.json").read_text(encoding="utf-8"))["lines"]
    cfg = json.loads((proj / "sfx.json").read_text(encoding="utf-8")) if (proj / "sfx.json").exists() else {}
    vo = decode(proj / "voice" / "voiceover.mp3")
    n = len(vo)
    dur = n / SR

    def line(q, nth=0):
        ls = [l for l in LY if fold(q) in fold(l["text"])]
        if len(ls) <= nth:
            die(f"sfx.json: no script line contains '{q}'")
        return ls[nth]

    def word(l, q, nth=0):
        ws = [w for w in l["words"] if norm(w["w"]) == norm(q)]
        if len(ws) <= nth:
            die(f"sfx.json: word '{q}' not found in line '{l['text']}'")
        return ws[nth]

    cues, count = [], {}

    def cue(t, name, db=-18.0, pan=0.0, rate=1.0, length=None, fade=0.03):
        k = count.get(name, 0)
        count[name] = k + 1
        cues.append(dict(t=float(t), name=name, db=float(db), pan=float(pan), rate=float(rate), k=k, length=length, fade=fade))

    # the plates' own sounds (every slam word, typed key, strike, stamp, transition …), exported by the renderer
    tlf = proj / "data" / "timeline.json"
    tj = json.loads(tlf.read_text(encoding="utf-8")) if tlf.exists() else {}
    auto = tj.get("sounds", []) if cfg.get("auto_sounds", True) else []
    for s in auto:
        cue(s["t"], s["name"], s["db"] + cfg.get("auto_db", 0), s.get("pan", 0.0), s.get("rate", 1.0), length=s.get("length"))
    # optional extra sound on every cut (the plates' transitions already make one)
    snd = cfg.get("cut_sound", "" if auto else "whoosh_soft")
    if snd and tj.get("timeline"):
        for i, e in enumerate(tj["timeline"][1:]):
            cue(e["start"], snd, cfg.get("cut_db", -22), pan=0.25 if i % 2 else -0.25)
    for c in cfg.get("cues", []):
        name = c.get("sound") or die(f"sfx.json cue without 'sound': {c}")
        db, pan, rate = c.get("db", -18), c.get("pan", 0.0), c.get("rate", 1.0)
        if "t" in c:
            cue(c["t"] + c.get("offset", 0), name, db, pan, rate)
            continue
        if "line" not in c:
            die(f"sfx.json cue needs 't' or 'line': {c}")
        l = line(c["line"], c.get("line_nth", 0))
        if c.get("type"):
            ws = [word(l, c["word"], c.get("nth", 0))] if "word" in c else [w for w in l["words"] if w["end"] > w["start"]]
            i = 0
            for w in ws:
                m = max(1, round(len(w["w"]) / 2.6))
                d = max(0.08, (w["end"] - w["start"]) * 0.75)
                for j in range(m):
                    cue(w["start"] + d * j / m, name, db + ((i * 37) % 7 - 3) * 0.5, pan, rate * (1 + 0.05 * (((i * 7919) % 101) / 50 - 1)))
                    i += 1
            continue
        w = word(l, c["word"], c.get("nth", 0)) if "word" in c else l["words"][0]
        t = w["end"] if c.get("edge") == "end" else w["start"]
        cue(t + c.get("offset", 0), name, db, pan, rate)

    bus = np.zeros((2, n), np.float32)
    for c in cues:
        tk = takes(c["name"])
        x = resample(tk[c["k"] % len(tk)], c["rate"])
        mode = MODE.get(c["name"], "onset")
        if mode == "onset":
            x = x[onset(x):]
            start = c["t"]
        elif mode == "peak":
            start = c["t"] - peak_at(x) / SR
        elif mode == "end":
            start = c["t"] - len(x) / SR
        else:
            start = c["t"]
        if c["length"]:
            x = x[: int(c["length"] * SR)].copy()
        fo = min(len(x), int(c["fade"] * SR))
        if fo > 1:
            x = x.copy()
            x[-fo:] *= np.linspace(1, 0, fo)
        g = 10 ** (c["db"] / 20)
        a = (c["pan"] + 1) * np.pi / 4
        i0 = int(round(start * SR))
        j0 = max(0, -i0)
        i0 = max(0, i0)
        seg = x[j0:]
        m = min(len(seg), n - i0)
        if m > 0:
            bus[0, i0:i0 + m] += seg[:m] * g * np.cos(a)
            bus[1, i0:i0 + m] += seg[:m] * g * np.sin(a)
    # duck the effects up to 7 dB under the voice (10 ms attack, 180 ms release)
    hop = int(0.005 * SR)
    env = np.sqrt(np.convolve(vo ** 2, np.ones(hop * 4) / (hop * 4), mode="same"))
    env = env / (np.percentile(env, 99) + 1e-9)
    sm = np.zeros_like(env)
    a_att, a_rel = np.exp(-1 / (0.010 * SR)), np.exp(-1 / (0.180 * SR))
    prev = 0.0
    for i in range(0, n, hop):
        e = float(env[i])
        coef = (a_att if e > prev else a_rel) ** hop
        prev = coef * prev + (1 - coef) * e
        sm[i:i + hop] = prev
    mix = bus * (10 ** (-7 * np.clip(sm, 0, 1) / 20))[None, :] + vo[None, :]
    peak = np.abs(mix).max()
    if peak > 0.99:
        mix *= 0.99 / peak
    (proj / "out").mkdir(exist_ok=True)
    raw = proj / "out" / "mix_raw.wav"
    with wave.open(str(raw), "wb") as f:
        f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR)
        f.writeframes((np.clip(mix.T, -1, 1) * 32767).astype("<i2").tobytes())
    meas = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(raw), "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"], capture_output=True, text=True).stderr
    j = json.loads(meas[meas.rindex("{"): meas.rindex("}") + 1])
    af = (f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:"
          f"measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-af", af, "-ar", str(SR), str(proj / "out" / "mix.wav")], check=True)
    raw.unlink()
    print(f"sfx: {len(cues)} cues, mix {dur:.2f}s at -14 LUFS -> out/mix.wav")


if __name__ == "__main__":
    main()
