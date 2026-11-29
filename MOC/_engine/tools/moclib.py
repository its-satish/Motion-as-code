"""Shared helpers for the MOC tools: paths, the script format, project settings.

THE SCRIPT FORMAT (script.txt in a project folder)
  - One narration line per text line. Each line becomes one "line" in data/lyrics.json and is
    what plates and cuts anchor to.  Keep a line to one sentence (4-25 words).
  - A blank line = a paragraph break: a longer pause (gap_paragraph seconds) before the next line.
  - Lines starting with '#' are comments (ignored).
  - Numbers, symbols and acronyms MUST be written with a spoken form:  {display|spoken words}
        {CNN|C N N}   {3x3|three by three}   {2D|two D}   {ReLU|relu}   {28×28|twenty eight by twenty eight}
    The display part is ONE token (no spaces) and is what appears on screen; the spoken part is what
    the voice says and what the aligner listens for (letters A-Z and apostrophes only).
  - A token that is only punctuation (—, –, →, -, …) is silent (shown on screen, not spoken).
"""
import json, re, sys, unicodedata
from pathlib import Path

ENGINE = Path(__file__).resolve().parent.parent          # MOC/_engine
MOC = ENGINE.parent                                       # MOC/
APP = ENGINE / "app"
MODELS = ENGINE / "models"
SFX_DIR = ENGINE / "sfx"

DEFAULTS = {
    "title": "Untitled",
    # The speaker is global: every line is cloned from _engine/voice/narrator.json (story2's Rohan).
    # A project only sets takes per line and speed (0.9 = slower).
    "voice": {"takes": 3, "speed": 1.0},
    "gap_line": 0.65,       # pause between lines (s): the kit breathes 0.6-0.86 s between lines (~140 wpm)
    "gap_paragraph": 1.0,   # pause at a blank line in script.txt (s)
    "lead_in": 0.3,         # silence before the first word (s)
    "tail": 1.2,            # silence after the last word (s): room for the last plate's ending
    "theme": {},            # palette overrides, e.g. {"signal": "#2EC4FF", "ember": "#8BE3FF", "blood": "#0E6FA8"}
}

SILENT = set("—–-→←↔…·•|/")


def die(msg: str):
    print(f"\nERROR: {msg}\n", file=sys.stderr)
    sys.exit(1)


def project_dir(arg: str) -> Path:
    """A project by folder name under MOC/ or by path."""
    p = Path(arg)
    if not p.is_absolute():
        p = MOC / arg if (MOC / arg).exists() or not p.exists() else p.resolve()
    if not (p / "script.txt").exists() and not (p / "timeline.ts").exists():
        die(f"not a MOC project folder: {p}")
    return p


def settings(proj: Path) -> dict:
    f = proj / "project.json"
    j = json.loads(f.read_text(encoding="utf-8")) if f.exists() else {}
    out = json.loads(json.dumps(DEFAULTS))
    for k, v in j.items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k].update(v)
        else:
            out[k] = v
    return out


def _spoken_plain(tok: str) -> list[str]:
    """Spoken words for a display token without a {display|spoken} override."""
    s = unicodedata.normalize("NFKC", tok).replace("’", "'").replace("‘", "'")
    if all(ch in SILENT or not ch.isalnum() for ch in s):
        return []  # punctuation-only: silent
    core = re.sub(r"^[^A-Za-z0-9']+|[^A-Za-z0-9']+$", "", s)  # strip leading/trailing punctuation
    core = core.strip("'")
    if re.search(r"[0-9]", core):
        raise ValueError(f"'{tok}' contains a digit: write it as {{{tok}|spoken words}}")
    # inner hyphens/slashes join words: well-known -> WELL KNOWN
    parts = [p for p in re.split(r"[-/]", core) if p]
    out = []
    for p in parts:
        if re.search(r"[^A-Za-z']", p):
            raise ValueError(f"'{tok}' has symbols the aligner cannot read: write it as {{{tok}|spoken words}}")
        out.append(p.upper())
    return out


def fragment(words: list[dict]) -> str:
    """Why a line is a broken-off piece of a sentence ('' if it is fine)."""
    n = sum(1 for w in words if w["spoken"])
    last = words[-1]["w"].rstrip("\"”’)'")
    ends = last.endswith((".", "?", "!", ":", "…"))
    first = re.sub(r"^[^A-Za-z0-9{]+", "", words[0]["w"])
    if n <= 5 and not ends:
        return "is a short fragment: a short line must be a complete punch line ending with . ? or :"
    if n <= 5 and first[:1].islower():
        return "is the tail of the previous sentence (it starts in lower case)"
    if n < 8 and not ends:
        return "stops in the middle of a sentence: finish the sentence on this line"
    return ""


def parse_script(proj: Path):
    """Returns a list of lines: {text, say, words: [{w, spoken: [..]}], pause_before}.
    `text` = display text (what is shown), `say` = what the voice reads."""
    src = (proj / "script.txt").read_text(encoding="utf-8").splitlines()
    lines, para = [], False
    for n, raw in enumerate(src, 1):
        s = raw.strip()
        if not s:
            para = bool(lines)
            continue
        if s.startswith("#"):
            continue
        words, say = [], []
        # tokens: {display|spoken} or runs of non-space
        for m in re.finditer(r"\{([^{}|]+)\|([^{}]+)\}(\S*)|(\S+)", s):
            if m.group(1) is not None:
                disp = m.group(1).strip() + (m.group(3) or "")
                sp_text = m.group(2).strip()
                if " " in m.group(1).strip():
                    die(f"script.txt line {n}: the display part of {{{m.group(1)}|...}} must be ONE token (no spaces)")
                spoken = [w.upper() for w in re.findall(r"[A-Za-z']+", sp_text)]
                if not spoken:
                    die(f"script.txt line {n}: spoken part of {{{m.group(1)}|{m.group(2)}}} has no letters")
                words.append({"w": disp, "spoken": spoken})
                say.append(sp_text + (m.group(3) or ""))
            else:
                tok = m.group(4)
                if "{" in tok or "}" in tok:
                    die(f"script.txt line {n}: broken {{display|spoken}} near '{tok}'")
                try:
                    sp = _spoken_plain(tok)
                except ValueError as e:
                    die(f"script.txt line {n}: {e}")
                words.append({"w": tok, "spoken": sp})
                say.append(tok if sp else ("," if tok in "—–" else ""))
        if not any(w["spoken"] for w in words):
            die(f"script.txt line {n}: nothing to say on this line")
        text = " ".join(w["w"] for w in words)
        frag = fragment(words)
        if frag:
            die(f"script.txt line {n}: \"{text}\" {frag}\n  Each line is voiced on its own, so a broken sentence is read with a pause and a reset in the middle.\n"
                "  Write one whole sentence per line (6-22 words), or a punch line of 1-5 words that ends with . ? or :")
        say_text = re.sub(r"\s+", " ", " ".join(x for x in say if x)).replace(" ,", ",").strip()
        lines.append({"n": n, "text": text, "say": say_text, "words": words, "pause_before": para})
        para = False
    if not lines:
        die("script.txt is empty")
    return lines


def need(path: Path, hint: str):
    if not path.exists():
        die(f"missing {path}\n  -> {hint}")
