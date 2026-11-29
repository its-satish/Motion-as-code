"""VoiceStudio helpers shared by voiceref.py and voice.py: speech requests, voice profiles, pitch."""
import io, json, mimetypes, urllib.error, urllib.request, uuid, wave
from pathlib import Path
import numpy as np
from moclib import ENGINE, die

BASE = "http://localhost:3900"
VOICE_DIR = ENGINE / "voice"
NARRATOR = VOICE_DIR / "narrator.json"
NARRATOR_WAV = VOICE_DIR / "narrator.wav"

# story2's Rohan (hinglish/gen2.py), read in English. Only used to render the reference clip.
DESIGN = {"instruct": "male, low pitch", "seed": 22, "language": "en", "num_step": 32}
REF_TEXT = ("Here is a simple idea, explained one step at a time. First we look at the whole picture. "
            "Then we zoom in on the one detail that matters, and finally we see why it works.")


APP_EXE = Path(r"C:\Program Files\VoiceStudio\VoiceStudio.exe")
_started = False


def _alive() -> bool:
    try:
        urllib.request.urlopen(f"{BASE}/profiles", timeout=3).read()
        return True
    except Exception:
        return False


def ensure_running():
    """Start VoiceStudio if it is not answering, and wait until it is ready (up to 2 min).
    It is launched THROUGH explorer.exe: started directly from a VS Code / Claude shell it inherits
    ELECTRON_RUN_AS_NODE=1 and exits at once. Only VoiceStudio.exe is ever started (never the
    'Uninstall VoiceStudio.exe' next to it)."""
    global _started
    if _started or _alive():
        _started = True
        return
    if not APP_EXE.exists():
        die(f"VoiceStudio is not answering at {BASE} and {APP_EXE} does not exist.\n"
            "  -> Ask the user to install / start VoiceStudio, then run again.")
    import subprocess, time
    print("VoiceStudio is not running: starting it (explorer.exe VoiceStudio.exe), waiting until it is ready...", flush=True)
    subprocess.Popen(["explorer.exe", str(APP_EXE)])
    for _ in range(60):
        time.sleep(2)
        if _alive():
            print("VoiceStudio is ready.", flush=True)
            _started = True
            return
    die(f"VoiceStudio was started but is still not answering at {BASE} after 2 minutes.\n"
        "  -> Ask the user to open the VoiceStudio window and check it finished loading, then run again.")


def _open(req: urllib.request.Request, what: str) -> bytes:
    ensure_running()
    try:
        return urllib.request.urlopen(req, timeout=900).read()
    except urllib.error.HTTPError as e:
        die(f"VoiceStudio refused {what}: HTTP {e.code} {e.read()[:400].decode('utf-8', 'replace')}")
    except urllib.error.URLError as e:
        die(f"VoiceStudio is not answering at {BASE} ({e.reason}).\n"
            "  -> Ask the user to open the VoiceStudio app and wait until it has loaded, then run again.")


def speech(body: dict) -> tuple[np.ndarray, int]:
    """POST /v1/audio/speech -> mono int16 samples as float32, sample rate."""
    req = urllib.request.Request(f"{BASE}/v1/audio/speech", json.dumps(body).encode(), {"Content-Type": "application/json"})
    w = wave.open(io.BytesIO(_open(req, "the speech request")))
    sr, ch, sw = w.getframerate(), w.getnchannels(), w.getsampwidth()
    if sw != 2:
        die("unexpected sample width from VoiceStudio")
    a = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32)
    if ch > 1:
        a = a.reshape(-1, ch).mean(1)
    return a, sr


def profiles() -> list[dict]:
    return json.loads(_open(urllib.request.Request(f"{BASE}/profiles"), "the profile list"))


def create_profile(name: str, wav: Path, ref_text: str, language: str, seed: int) -> str:
    """POST /profiles (a clone profile from a reference clip) -> profile id."""
    boundary = uuid.uuid4().hex
    parts = []
    for k, v in {"name": name, "ref_text": ref_text, "language": language, "seed": str(seed), "kind": "clone"}.items():
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
    ctype = mimetypes.guess_type(wav.name)[0] or "audio/wav"
    parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="ref_audio"; filename="{wav.name}"\r\nContent-Type: {ctype}\r\n\r\n'.encode()
                 + wav.read_bytes() + b"\r\n")
    parts.append(f"--{boundary}--\r\n".encode())
    req = urllib.request.Request(f"{BASE}/profiles", b"".join(parts), {"Content-Type": f"multipart/form-data; boundary={boundary}"}, method="POST")
    return json.loads(_open(req, "creating the voice profile"))["id"]


def narrator() -> dict:
    """The approved narrator, with its VoiceStudio profile re-created if VoiceStudio lost it."""
    if not NARRATOR.exists() or not NARRATOR_WAV.exists():
        die('no approved narrator voice yet (one-time setup).\n'
            '  -> run: moc.py voice-ref   (renders _engine/voice/candidate.wav; the user listens)\n'
            '  -> then: moc.py voice-ref --approve')
    n = json.loads(NARRATOR.read_text(encoding="utf-8"))
    if not any(p.get("id") == n["profile_id"] for p in profiles()):
        n["profile_id"] = create_profile(n["name"], NARRATOR_WAV, n["ref_text"], n["language"], n["seed"])
        NARRATOR.write_text(json.dumps(n, indent=2), encoding="utf-8")
        print(f"  (VoiceStudio had no '{n['name']}' profile: re-created it from narrator.wav -> {n['profile_id']})")
    return n


def read_wav(f: Path) -> tuple[np.ndarray, int]:
    w = wave.open(str(f))
    return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32), w.getframerate()


def write_wav(f: Path, a: np.ndarray, sr: int):
    with wave.open(str(f), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes(np.clip(a, -32768, 32767).astype(np.int16).tobytes())


def _mel_fb(sr: int, n_fft: int, n: int = 40, lo: float = 80, hi: float = 7600) -> np.ndarray:
    m = lambda f: 2595 * np.log10(1 + f / 700)
    im = lambda x: 700 * (10 ** (x / 2595) - 1)
    bins = np.floor((n_fft + 1) * im(np.linspace(m(lo), m(hi), n + 2)) / sr).astype(int)
    fb = np.zeros((n, n_fft // 2 + 1))
    for i in range(n):
        a, b, c = bins[i], bins[i + 1], bins[i + 2]
        fb[i, a:b] = (np.arange(a, b) - a) / max(1, b - a)
        fb[i, b:c] = (c - np.arange(b, c)) / max(1, c - b)
    return fb


def timbre(a: np.ndarray, sr: int) -> np.ndarray:
    """The voice's long-term average log-mel spectrum (its tone colour), mean-removed."""
    n_fft, hop = 1024, 256
    x = a / 32768
    if len(x) < n_fft * 4:
        x = np.pad(x, (0, n_fft * 4 - len(x)))
    fr = np.lib.stride_tricks.sliding_window_view(x, n_fft)[::hop] * np.hanning(n_fft)
    S = np.abs(np.fft.rfft(fr, axis=1)) ** 2
    e = S.sum(1)
    S = S[e > np.percentile(e, 50)]
    v = np.log(S @ _mel_fb(sr, n_fft).T + 1e-10).mean(0)
    return v - v.mean()


def same_voice(ref: np.ndarray, a: np.ndarray, sr: int) -> float:
    """Timbre correlation with the reference (1 = same tone colour; a different speaker reads ~0.5-0.8)."""
    return float(np.corrcoef(ref, timbre(a, sr))[0, 1])


def pitch(a: np.ndarray, sr: int) -> float:
    """Median voice pitch (Hz) by autocorrelation over voiced 40 ms frames; 0 if none found."""
    fr, hop = int(sr * 0.04), int(sr * 0.01)
    lo, hi = int(sr / 300), int(sr / 60)
    out = []
    for s in range(0, len(a) - fr, hop):
        x = a[s:s + fr] - a[s:s + fr].mean()
        if np.sqrt((x ** 2).mean()) < 800:
            continue
        c = np.correlate(x, x, "full")[fr - 1:]
        if c[0] <= 0:
            continue
        c = c / c[0]
        k = lo + int(np.argmax(c[lo:hi]))
        if c[k] > 0.5:
            out.append(sr / k)
    return float(np.median(out)) if out else 0.0
