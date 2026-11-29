"""English voiceover for the plates, made with VoiceStudio (OmniVoice) instead of ElevenLabs.
Same script as align_vo.py, one clip per line, 3 takes each (cleanest kept), trimmed, 0.5 s gaps.
    python -I analysis/gen_vo_voicestudio.py   ->  audio/voiceover.wav -> mp3 via ffmpeg
Spoken forms mirror SPOKEN in align_vo.py so the forced alignment finds every word."""
import json, urllib.request, wave, sys, array, audioop, io
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
URL = "http://localhost:3900/v1/audio/speech"
VOICE = "male, moderate pitch"; SEED = 7
LINES = [
 "What if I told you... you can create motion graphics like this, without even opening After Effects?",
 "And no. I'm not talking about an After Effects, M C P.",
 "This is Claude Opus five point five.",
 "Instead of controlling After Effects, you basically tell Claude what you want the animation to look like.",
 "For example:",
 "Create a fifteen second cinematic motion graphics sequence with kinetic typography, smooth shape transitions, three D elements and seamless camera movement.",
 "And this is where it gets crazy.",
 "Claude doesn't actually generate an M P four directly.",
 "It writes the animation itself as code.",
 "The text, shapes, positions, easing, transitions, particles. Basically every visual element is defined mathematically over time.",
 "Then that code is rendered frame by frame and turned into a video.",
 "So instead of: After Effects, to layers, to keyframes, to graph editor, to render,",
 "you're essentially doing: Prompt, to code, to render, to video.",
 "And because the animation is procedural, you can literally tell Claude:",
 "Make this transition smoother.",
 "Change the color.",
 "Slow this section down.",
 "Make the ending seamlessly loop into the beginning.",
 "And it can modify the underlying animation, instead of you manually moving hundreds of keyframes.",
 "Does this replace After Effects?",
 "Not really.",
 "But for certain types of motion graphics...",
 "the fact that you can go from an idea to a working animation, without touching a timeline, is pretty insane.",
]
GAP = [0.5]*len(LINES); GAP[4] = 0.7; GAP[12] = 0.5; GAP[19] = 0.6; GAP[20] = 0.5; GAP[21] = 0.45; GAP[-1] = 0.6

def read(d):
    w = wave.open(io.BytesIO(d)); p = w.getparams(); fr = w.readframes(w.getnframes()); w.close(); return p, fr
def score(fr, sr):
    a = array.array("h", fr); n = len(a)
    clip = sum(1 for x in a if abs(x) >= 32000)/n
    mx = max(abs(a[i]-a[i-1]) for i in range(1, n))/32768
    k = int(sr*0.15); head = audioop.rms(fr[:2*k], 2); tot = audioop.rms(fr, 2) or 1
    return clip*50 + mx + (head/tot if head/tot > 1.3 else 0)
best = []
for i, t in enumerate(LINES):
    c = []
    for k in range(3):
        body = json.dumps({"model":"omnivoice","input":t,"voice":"default","instruct":VOICE,"response_format":"wav","seed":SEED+100*k,"language":"en","num_step":32}).encode()
        d = urllib.request.urlopen(urllib.request.Request(URL, body, {"Content-Type":"application/json"}), timeout=900).read()
        p, fr = read(d); c.append((score(fr, p.framerate), p, fr))
    c.sort(key=lambda x: x[0]); print(i, [round(x[0], 3) for x in c], flush=True); best.append(c[0])
sr = best[0][1].framerate
out = wave.open(str(ROOT/"audio"/"voiceover.wav"), "wb"); out.setparams(best[0][1]); fade = int(sr*0.02)
for i, (sc, p, fr) in enumerate(best):
    a = array.array("h", fr); thr = 300; st = 0
    while st < len(a)-1 and abs(a[st]) < thr: st += 1
    en = len(a)
    while en > st+1 and abs(a[en-1]) < thr: en -= 1
    st = max(0, st-int(sr*0.03)); en = min(len(a), en+int(sr*0.05)); a = a[st:en]
    for j in range(min(fade, len(a))): a[j] = int(a[j]*j/fade); a[len(a)-1-j] = int(a[len(a)-1-j]*j/fade)
    out.writeframes(a.tobytes()); out.writeframes(b"\0\0"*int(sr*GAP[i]))
out.close(); print("done")
