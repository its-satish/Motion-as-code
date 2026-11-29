"""The narrator: ONE voice for every MOC video — story2's Rohan (OmniVoice 'male, low pitch', seed 22), in English.

Designing the voice per request gives a slightly different speaker for every line and seed, so a video
voiced line by line drifts (measured 132-224 Hz between lines). Instead one reference clip is rendered
once, approved by ear, and saved as a VoiceStudio voice profile; voice.py clones every line from it.

  moc.py voice-ref                render _engine/voice/candidate.wav (the user listens to it)
  moc.py voice-ref --seed 122     another candidate, only if the user rejects the first
  moc.py voice-ref --approve      the candidate becomes the narrator of every project
"""
import json, shutil, sys
from vslib import DESIGN, NARRATOR, NARRATOR_WAV, REF_TEXT, VOICE_DIR, create_profile, pitch, speech, write_wav

NAME = "MOC Narrator"


def main():
    args = sys.argv[1:]
    VOICE_DIR.mkdir(parents=True, exist_ok=True)
    cand, meta = VOICE_DIR / "candidate.wav", VOICE_DIR / "candidate.json"
    if "--approve" in args:
        if not cand.exists():
            sys.exit("ERROR: no candidate yet. Run: moc.py voice-ref")
        m = json.loads(meta.read_text(encoding="utf-8"))
        shutil.copyfile(cand, NARRATOR_WAV)
        pid = create_profile(NAME, NARRATOR_WAV, m["ref_text"], m["language"], m["seed"])
        n = {"name": NAME, "profile_id": pid, **m}
        NARRATOR.write_text(json.dumps(n, indent=2), encoding="utf-8")
        print(f"approved: {NARRATOR_WAV} -> VoiceStudio profile '{NAME}' ({pid}), pitch {m['pitch']:.0f} Hz")
        print("every project now clones its lines from this voice. Re-voice old projects with: moc.py voice \"<Project>\"")
        return
    seed = int(args[args.index("--seed") + 1]) if "--seed" in args else DESIGN["seed"]
    body = {"model": "omnivoice", "input": REF_TEXT, "voice": "default", "instruct": DESIGN["instruct"], "response_format": "wav",
            "seed": seed, "language": DESIGN["language"], "num_step": DESIGN["num_step"]}
    a, sr = speech(body)
    write_wav(cand, a, sr)
    p = pitch(a, sr)
    meta.write_text(json.dumps({**DESIGN, "seed": seed, "ref_text": REF_TEXT, "pitch": p, "sr": sr}, indent=2), encoding="utf-8")
    print(f"wrote {cand}  ({len(a) / sr:.1f} s, pitch {p:.0f} Hz; story2 Rohan measured 150-164 Hz)")
    print("ASK THE USER to listen to it. Approve:  moc.py voice-ref --approve    Another try:  moc.py voice-ref --seed 122")


if __name__ == "__main__":
    main()
