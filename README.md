![Motion-as-Code Banner](docs/assets/banner.jpg)

# Motion-as-Code — Programmatic Explainer Video, Voiceover & Motion Graphics Studio

![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Remotion-3178C6?logo=typescript&logoColor=white)
![Output](https://img.shields.io/badge/Output-1080p_60fps-ff69b4)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)

**Motion-as-Code** is a programmatic video-production workspace combining a Remotion-based motion-graphics engine (`MOC/`), a motion-design kit (`Motion_as_kit/`), Hinglish narration generation (`hinglish/`), and a local VoiceStudio workspace (`voicestudio/`) to turn scripts and timelines into 1080p60 explainer videos with synchronized voiceover, subtitles, and sound effects.

---

## Sample Previews

| CNN Explainer (Quad Preview) | Attention Explainer (Scene Plates) |
| :---: | :---: |
| ![CNN Explainer Quad Preview](MOC/CNN%20Explainer/previews/quad.png) | ![Attention Explainer Plates](MOC/Attention%20Explainer/previews/plates.png) |

---

## Production Workflow

```mermaid
flowchart LR
    A[script.txt + timeline.ts] --> B[Voiceover Generation]
    B --> C[Word-Level Alignment]
    C --> D[Remotion Scene Plates + SFX]
    D --> E[1080p60 MP4 + SRT Subtitles]
```

---

## Key Capabilities

### 1. Programmatic Explainer Pipeline (`MOC/`)
- **Script-to-Video CLI (`MOC/_engine/tools/moc.py`):** Manages `new`, `voice`, `align`, `check`, `still`, `render`, `finish`, and `preview` stages.
- **Word-Level Alignment & Subtitles:** Aligns generated voiceover audio to `script.txt` (`lyrics.json`) and exports `.srt` subtitles.
- **Live Preview Player:** Serves a local preview player at `http://localhost:5173` with keyboard playback and frame seeking.
- **Included Explainer Projects:** `Attention Explainer/` and `CNN Explainer/` (`project.json`, `script.txt`, `timeline.ts`, `sfx.json`, custom `scenes/`).

### 2. Motion-as-Kit & Hinglish Narration
- **Motion-as-Kit (`Motion_as_kit/`):** Modular motion-graphics templates, audio analysis, and scene helpers.
- **Hinglish Voice Scripts (`hinglish/`):** Python generators (`gen.py`, `gen2.py`, `gen3.py`) for Hinglish narration tracks.

### 3. VoiceStudio (`voicestudio/`)
- Local voice synthesis and studio workspace (backend, frontend, CLI, Electron/mobile configs).

---

## Repository Structure

```text
Motion-as-code/
├── MOC/                            # Main Motion-as-Code engine & explainer projects
│   ├── _engine/                    # CLI tools (moc.py), templates, SFX, voice & kit reference
│   ├── Attention Explainer/        # Attention mechanism explainer project
│   ├── CNN Explainer/              # CNN architecture explainer project
│   └── README.md
├── Motion_as_kit/                  # Motion-as-Kit source & templates
├── hinglish/                       # Hinglish narration generation scripts
├── voicestudio/                    # Local VoiceStudio workspace
├── vs-dl/                          # Installer checksums (binaries gitignored)
└── Motion-as-Code-Workflow-Guide.pdf
```

> **Note:** Rendered `.mp4` / `.wav` outputs (`out/`), `.onnx` / `.gguf` model weights, and `.exe` installers are excluded via `.gitignore`.

---

## Quick Start

1. **Install Python & Node.js dependencies** for `MOC/_engine` and `voicestudio` as needed.
2. **Run `MOC` commands** from `MOC/`:
   ```bash
   python _engine/tools/moc.py preview "Attention Explainer"
   python _engine/tools/moc.py render "Attention Explainer"
   python _engine/tools/moc.py finish "Attention Explainer"
   ```
3. See [`MOC/README.md`](MOC/README.md) and `Motion-as-Code-Workflow-Guide.pdf` for the full production workflow.
