"""Word timings for a project's voiceover: CTC forced alignment of script.txt against voice/voiceover.mp3.
(The kit's align_vo.py + audio_vo.py, reading the script from script.txt.)

wav2vec2-base-960h (quantized ONNX, English, char-level CTC) gives 20 ms log-probs; one Viterbi pass
aligns every character of the spoken forms; word edges are refined against the voice's energy.
Display tokens made of several spoken words get `syl` spans.

Writes data/lyrics.json  { lines: [{ text, start, end, words: [{ w, start, end, syl? }] }] }
   and data/audio.json   (envelopes, word onsets, a nominal beat grid) — the engine's audio API.

    python tools/moc.py align "<Project>"
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np
import onnxruntime as ort
from moclib import MODELS, die, need, parse_script, project_dir

SR, HOP = 16000, 320
FRAME = HOP / SR


def load_audio(path: Path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def emissions(y):
    sess = ort.InferenceSession(str(MODELS / "w2v2_base_960h_q.onnx"), providers=["CPUExecutionProvider"])
    name = sess.get_inputs()[0].name
    n = len(y) // HOP
    out = None
    chunk, ctx = 15 * SR, 2 * SR
    for s in range(0, len(y), chunk):
        a, b = max(0, s - ctx), min(len(y), s + chunk + ctx)
        x = y[a:b]
        x = (x - x.mean()) / np.sqrt(x.var() + 1e-7)
        lg = sess.run(None, {name: x[None].astype(np.float32)})[0][0]
        lg = lg - np.logaddexp.reduce(lg, axis=1, keepdims=True)
        if out is None:
            out = np.full((n, lg.shape[1]), np.nan, np.float32)
        f0 = a // HOP
        lo, hi = s // HOP, min(n, (s + chunk) // HOP)
        seg = lg[lo - f0: hi - f0]
        out[lo: lo + len(seg)] = seg
    bad = np.isnan(out[:, 0])
    if bad.any():
        last = np.where(~bad)[0].max()
        out[last + 1:] = out[last]
    return out


def viterbi(E, tgt):
    T, L = E.shape[0], len(tgt)
    S = 2 * L + 1
    if T < S // 2:
        die("the audio is too short for the script (did voice generation fail?)")
    lab = np.zeros(S, np.int64)
    lab[1::2] = tgt
    NEG = -1e30
    skip = np.zeros(S, bool)
    skip[3::2] = np.array(tgt[1:]) != np.array(tgt[:-1])
    dp = np.full(S, NEG)
    dp[0] = E[0, 0]
    dp[1] = E[0, lab[1]]
    bp = np.zeros((T, S), np.int8)
    for t in range(1, T):
        stay = dp
        one = np.concatenate([[NEG], dp[:-1]])
        two = np.where(skip, np.concatenate([[NEG, NEG], dp[:-2]]), NEG)
        best = np.maximum(stay, np.maximum(one, two))
        bp[t] = np.where(best == stay, 0, np.where(best == one, 1, 2))
        dp = best + E[t, lab]
    s = S - 1 if dp[S - 1] >= dp[S - 2] else S - 2
    path = np.zeros(T, np.int64)
    for t in range(T - 1, -1, -1):
        path[t] = s
        s -= int(bp[t, s])
    return path


def envelope_db(y):
    n = len(y) // 160
    fr = y[: n * 160].reshape(n, 160)
    return 20 * np.log10(np.sqrt((fr ** 2).mean(1) + 1e-12) + 1e-9)


def write_audio_json(proj: Path, y, lines_out):
    """data/audio.json: loudness envelopes + word onsets (the kit's audio_vo.py)."""
    FPS = 100
    dur = len(y) / SR
    hop = SR // FPS
    n = int(np.ceil(dur * FPS))
    win = np.hanning(2 * hop)
    pad = np.concatenate([np.zeros(hop), y, np.zeros(3 * hop)])
    spec = np.abs(np.fft.rfft(np.stack([pad[i * hop: i * hop + 2 * hop] * win for i in range(n)]), axis=1))
    freqs = np.fft.rfftfreq(2 * hop, 1 / SR)

    def norm(x):
        x = np.convolve(x, np.ones(3) / 3, mode="same")
        return np.clip(x / (np.percentile(x, 99.5) + 1e-9), 0, 1)

    rms = norm(np.sqrt((spec ** 2).mean(1)))
    bands = {k: norm(spec[:, (freqs >= a) & (freqs < b)].mean(1)) for k, (a, b) in {"low": (60, 300), "mid": (300, 2000), "high": (2000, 8000)}.items()}
    words = [w for l in lines_out for w in l["words"] if w["end"] > w["start"]]
    vocal_on = [[round(w["start"], 3), round(float(rms[min(n - 1, int(w["start"] * FPS) + 3)]), 3)] for w in words]
    line_on = [[round(l["start"], 3), 1.0] for l in lines_out]
    beats = [round(i * 0.5, 3) for i in range(int(dur / 0.5) + 1)]
    out = {
        "duration": round(dur, 3), "bpm": 120.0, "beat_period": 0.5, "time_signature": 4,
        "beats": beats, "downbeats": beats[::4],
        "sections": [{"name": f"l{i}", "start": l["start"], "end": l["end"]} for i, l in enumerate(lines_out)],
        "fps": FPS, "rms": rms.round(4).tolist(), "vocal": rms.round(4).tolist(),
        "low": bands["low"].round(4).tolist(), "mid": bands["mid"].round(4).tolist(), "high": bands["high"].round(4).tolist(),
        "drums": [0.0] * n, "bass": [0.0] * n, "other": [0.0] * n,
        "onsets": {"vocal": vocal_on, "kick": line_on, "snare": [], "hat": []},
    }
    (proj / "data" / "audio.json").write_text(json.dumps(out), encoding="utf-8")
    return dur


def main():
    proj = project_dir(sys.argv[1])
    audio = proj / "voice" / "voiceover.mp3"
    need(audio, f'run: python tools/moc.py voice "{proj.name}"')
    script = parse_script(proj)
    vocab = json.loads((MODELS / "vocab.json").read_text())
    sep = vocab["|"]
    y = load_audio(audio)
    dur = len(y) / SR
    print(f"audio {dur:.2f}s, {len(script)} lines")
    E = emissions(y)
    db = envelope_db(y)
    voiced = db > np.percentile(db, 99) - 34

    units, tgt = [], []
    for li, ln in enumerate(script):
        for wi, wd in enumerate(ln["words"]):
            for pi, sp in enumerate(wd["spoken"]):
                if tgt:
                    tgt.append(sep)
                pos = []
                for ch in sp:
                    if ch not in vocab:
                        die(f"script.txt line {ln['n']}: cannot align character '{ch}' in '{wd['w']}' (use {{display|spoken}})")
                    pos.append(len(tgt))
                    tgt.append(vocab[ch])
                units.append((li, wi, pi, pos))
    path = viterbi(E, tgt)
    tok_frames: dict[int, list[int]] = {}
    for t, s in enumerate(path):
        if s % 2 == 1:
            tok_frames.setdefault((s - 1) // 2, []).append(t)
    spans = {}
    for li, wi, pi, pos in units:
        fr = [f for p in pos for f in tok_frames.get(p, [])]
        if fr:
            spans[(li, wi, pi)] = [min(fr) * FRAME, (max(fr) + 1) * FRAME]
    order = sorted(spans.keys())
    for k, key in enumerate(order):
        a, b = spans[key]
        nxt = spans[order[k + 1]][0] if k + 1 < len(order) else dur
        prv = spans[order[k - 1]][1] if k > 0 else 0.0
        i = int(a * 100)
        lim = max(int(prv * 100), i - 12)
        while i - 1 > lim and voiced[i - 1]:
            i -= 1
        if i - 1 >= 0 and not voiced[i - 1]:
            a = i / 100
        j = int(b * 100)
        while j < min(len(voiced), int(nxt * 100)) and voiced[j]:
            j += 1
        b = max(b, j / 100)
        spans[key] = [a, min(b, nxt)]
    for k, key in enumerate(order[:-1]):
        nk = order[k + 1]
        if 0 < spans[nk][0] - spans[key][1] < 0.09:
            spans[key][1] = spans[nk][0]

    out_lines, warn = [], []
    for li, ln in enumerate(script):
        ow = []
        for wi, wd in enumerate(ln["words"]):
            ps = [spans[(li, wi, pi)] for pi in range(len(wd["spoken"])) if (li, wi, pi) in spans]
            if ps:
                o = {"w": wd["w"], "start": round(ps[0][0], 3), "end": round(ps[-1][1], 3)}
                if len(ps) > 1:
                    o["syl"] = [[round(a, 3), round(b, 3)] for a, b in ps]
                if o["end"] - o["start"] > 1.6:
                    warn.append(f"line {li + 1}: '{wd['w']}' lasts {o['end'] - o['start']:.2f}s (check the voice for a long pause or a misread)")
            else:
                o = {"w": wd["w"], "start": None, "end": None}
            ow.append(o)
        for i, o in enumerate(ow):  # silent tokens: the pause between their neighbours
            if o["start"] is None:
                prev = next((x for x in reversed(ow[:i]) if x["start"] is not None), None)
                nx = next((x for x in ow[i + 1:] if x["start"] is not None), None)
                o["start"] = prev["end"] if prev else (nx["start"] if nx else 0)
                o["end"] = nx["start"] if nx else o["start"]
        out_lines.append({"text": ln["text"], "start": ow[0]["start"], "end": ow[-1]["end"], "words": ow})
    for a, b in zip(out_lines, out_lines[1:]):
        if b["start"] < a["start"]:
            warn.append(f"lines out of order near '{b['text'][:40]}'")
    (proj / "data").mkdir(exist_ok=True)
    (proj / "data" / "lyrics.json").write_text(json.dumps({"source": "MOC align.py (wav2vec2-base-960h CTC)", "lines": out_lines}, indent=1, ensure_ascii=False), encoding="utf-8")
    write_audio_json(proj, y, out_lines)
    for l in out_lines:
        print(f"{l['start']:7.2f}-{l['end']:7.2f}  {l['text']}")
    print(f"\nwrote data/lyrics.json + data/audio.json  (voice {dur:.2f}s)")
    # pace: spoken words per minute over the talk (first word -> last word). The kit runs ~136.
    n_spoken = sum(len(w["spoken"]) for ln in script for w in ln["words"])
    talk = out_lines[-1]["end"] - out_lines[0]["start"] if out_lines else 0
    if talk > 0:
        wpm = n_spoken * 60 / talk
        hint = "" if 125 <= wpm <= 155 else ("  <- too fast: shorten lines or raise gap_line in project.json" if wpm > 155 else "  <- slow: lower gap_line or tighten the script")
        print(f"pace: {wpm:.0f} words/min over {talk:.1f}s of talk (aim 130-150; the kit: 136){hint}")
    if warn:
        print("\nWARNINGS:\n  " + "\n  ".join(warn))


if __name__ == "__main__":
    main()
