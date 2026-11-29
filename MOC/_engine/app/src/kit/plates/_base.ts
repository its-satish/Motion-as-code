// Base class for the ready-made plates. A plate gets its settings from the timeline's `params`, finds
// the words it animates on inside ITS OWN window (the script lines that start inside it), and draws:
//   background (graph paper, dark or `paper: true` light) -> 2D layer (text, boxes) -> pen strokes
//   -> sparks -> HEADLINE (the narration as kinetic type, in the picture) -> transition from the
//   previous shot.
//
// Motion is directed here, so every plate moves like the kit:
//   * CAMERA BEATS: a plate calls `this.focus(t, x, y, z)` for each thing it reveals. The camera SNAPS
//     there (0.4 s, outExpo, real motion blur) and then DRIFTS slowly (a slight push + roll) until the
//     next beat. A plate without beats gets gentle automatic beats on each line.
//   * ENTRY / EXIT (the kit's match cuts): 'dive' (default) = the old shot dives into its last
//     revealed thing (zoom x6, inQuart), hard cut at full zoom, the new shot starts zoomed x4.5 on its
//     first thing and pulls out (outExpo); 'fill' (default into a slam) = an accent disc grows from the
//     last revealed thing until the frame is the slam's colour field; 'cut' (out of a slam, and at a
//     dark <-> paper change); 'whip' = both pan fast sideways; 'zoom' = zoom-blur dissolve; 'flash'
//     = zoom + a white flash.
//   * HEADLINE: the line being said is set big in the frame (top band by default, or a left column),
//     words outlined ahead, wiped in the accent as said, settling white; emphasis words switch to an
//     accent serif italic and punch the frame. Lines slide up and out as the next one lands.
//     Kit-style plates ('none' headline) instead place the said words IN the picture next to what
//     they name (`sayRow` / `sayLines`): earlier lines dim as the next one starts.
//   * OVERLAYS on any plate (params): `notes` (deadpan mono notes, bottom-left), `readout` (a rolling
//     meter, bottom-right), `strike` (the pen strikes the frame through in the accent on a word),
//     `stamp` (a rubber stamp slams on a word).
//
// World coordinates: px, origin at the screen centre, y down. Design content inside x -860..860,
// y -330..400 with a 'top' headline (the camera frames it a little lower), or x -200..860 with 'left'.
import * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../../engine/scene';
import { FSPass, Layer2D, W, H } from '../../engine/gl';
import { LineBatch } from '../../engine/lines';
import { HEX, rgba } from '../../engine/palette';
import { F, font, measure, layout } from '../../engine/type';
import { norm, type Line, type Word } from '../../engine/lyrics';
import { clamp, ease, noise1, prog, pulse, mulberry32 } from '../../engine/util';
import { Cam2D, Plot, gridPass, setGrid, setWorld, drawKaraoke, drawPen, placeRow, rowWidth, w2s, mixCss, type Cam, type KWord, type P } from '../_vo';

export type Params = Record<string, any>;
/** A word anchor in params: "word", "two words" (first word of the phrase), or { at, nth }. */
export type At = string | { at: string; nth?: number } | undefined;
export type HeadMode = 'top' | 'left' | 'none';
export type Trans = 'zoom' | 'whip' | 'cut' | 'flash' | 'dive' | 'fill';
const arr = <T>(v: T | T[] | undefined): T[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

interface Beat { t: number; x: number; y: number; z: number }
interface HeadLine { line: Line; kws: KWord[]; next: number }

const UNDER = /* glsl */ `
uniform sampler2D tex; uniform float k, whip;
void main() {
  vec2 uv = vUv;
  vec2 dir = whip > 0.5 ? vec2(0.16 * k, 0.0) : (uv - 0.5) * 0.35 * k;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 12; i++) acc += texture(tex, uv - dir * (float(i) / 11.0)).rgb;
  acc /= 12.0;
  float a = 1.0 - smoothstep(0.0, 1.0, k);
  fragColor = vec4(acc * a, a);
}`;

export abstract class Plate extends Scene {
  cam = new Cam2D();
  grid = gridPass(24, 96);
  ui = new Layer2D();
  hud = new Layer2D();
  lines = new LineBatch(40000, { blend: 'normal' });
  fx = new LineBatch(20000);
  plot = new Plot();
  P: Params = {};
  paper = false;
  /** Script lines that start inside this plate's window. */
  win: Line[] = [];
  /** Headline placement; a plate sets its default in `headDefault`, params.head overrides. */
  headDefault: HeadMode = 'top';
  head: HeadMode = 'top';
  private headLines: HeadLine[] = [];
  private headTop = -400;
  /** True when the headline shows params.title as its kicker (plates then skip drawing their own title). */
  get titleInHead() { return this.head !== 'none' && !!this.P.title && this.headLines.length > 0; }
  private beats: Beat[] = [];
  private home: Beat = { t: 0, x: 0, y: 0, z: 1 };
  private punches: number[] = [];
  private under = new FSPass(UNDER, { tex: { value: null }, k: { value: 0 }, whip: { value: 0 } }, { blending: THREE.CustomBlending, transparent: true });
  /** Seconds of camera drift / noise strength. */
  drift = 1;
  /** The shot's real cut times (the entry may start a little earlier / end later for the overlap). */
  t0 = 0; t1 = 0;
  /** Said words placed in the picture (kit style), drawn after `draw()`; group -> time it dims. */
  said: KWord[] = [];
  private dimAt = new Map<string, number>();
  private sayN = 0;
  /** Where a 'dive' / 'fill' exit goes (world); default: the last camera beat. */
  private exitT: { x: number; y: number } | null = null;
  /** Sound cues this shot makes on its own events (exported to data/timeline.json, mixed by `finish`). */
  sounds: { t: number; name: string; db: number; pan?: number; rate?: number; length?: number }[] = [];
  private notes: { text: string; t: number }[] = [];
  private readout: { label: string; value: number; t: number; dec: number; suffix: string } | null = null;
  private stamps: { cv: HTMLCanvasElement; t: number }[] = [];

  override init() {
    this.handlesTransition = true;
    const m = this.under.mat;
    m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
    m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    this.P = this.ctx.params ?? {};
    this.paper = !!this.P.paper;
    this.plot.paper = this.paper;
    const ly = this.ctx.lyrics;
    const [s, e] = (this.P._win as [number, number]) ?? [this.ctx.start, this.ctx.end];
    this.t0 = s; this.t1 = e;
    this.win = ly.lines.filter((l) => l.start >= s - 0.01 && l.start < e);
    if (!this.win.length) this.win = ly.lines.filter((l) => l.end > s && l.start < e);
    this.head = (this.P.head as HeadMode) ?? (this.P.caption === false ? 'none' : this.headDefault);
    this.build();
    this.compileCam();
    if (this.head !== 'none') this.layoutHead();
    for (const a of (this.P.punch ?? []) as At[]) this.punches.push(this.word(a).start);
    this.buildOverlays();
    this.baseSounds();
  }

  // ------------------------------------------------------------ sound (the kit: every visual event has its sound)
  /** A sound cue at time t (names: _engine/sfx, e.g. 'impact_small'); db -30 quiet … -8 loud. */
  sound(t: number, name: string, db: number, o: { pan?: number; rate?: number; length?: number } = {}) {
    if (Number.isFinite(t)) this.sounds.push({ t, name, db, ...o });
  }
  /** Key clicks every `step` s from t0 to t1. */
  soundType(t0: number, t1: number, name = 'key_click', db = -26, pan = 0, step = 0.055) {
    let i = 0;
    for (let t = t0; t < t1 && i < 200; t += step, i++) this.sound(t, name, db + (((i * 37) % 7) - 3) * 0.5, { pan, rate: 1 + 0.05 * (((i * 7919) % 101) / 50 - 1) });
  }
  /** Key clicks over each word while it is said (about one per 2.6 letters). */
  soundWords(words: Word[], name = 'key_click', db = -24, pan = 0) {
    let i = 0;
    for (const w of words) {
      const m = Math.max(1, Math.round(w.w.length / 2.6)), d = Math.max(0.08, (w.end - w.start) * 0.75);
      for (let j = 0; j < m; j++, i++) this.sound(w.start + (d * j) / m, name, db + (((i * 37) % 7) - 3) * 0.5, { pan, rate: 1 + 0.05 * (((i * 7919) % 101) / 50 - 1) });
    }
  }
  private baseSounds() {
    const P = this.P;
    const enter = P._enter as Trans | undefined, exit = P._exit as Trans | 'none' | undefined;
    const side = (this.t0 * 7) % 2 > 1 ? 0.2 : -0.2;
    if (this.paper && enter === 'cut') this.sound(this.t0, 'paper_slide', -12);
    else if (enter === 'dive' || enter === 'whip') this.sound(this.t0 - 0.03, 'whoosh_fast', -17, { pan: side });
    else if (enter === 'zoom') this.sound(this.t0, 'whoosh_soft', -21, { pan: side });
    else if (enter === 'flash') this.sound(this.t0 + 0.12, 'reverse_suck', -16);
    else if (enter === 'cut' && this.t0 > 0.5) this.sound(this.t0 + 0.04, 'whoosh_fast', -18, { rate: 0.85 });
    if (exit === 'fill') this.sound(this.t1, 'reverse_suck', -14);
    for (const a of [...arr(P.emphasis as string[]), ...arr(P.punch as At[])]) {
      try { this.sound(this.word(a).start - 0.005, 'impact_small', -17); } catch { /* an emphasis word outside the lines is only a style hint */ }
    }
    for (const a of arr(P.strike as At | At[])) this.sound(this.word(a).start, 'marker_strike', -9);
    for (const s of this.stamps) this.sound(s.t + 0.02, 'stamp', -8);
    this.notes.forEach((n, i) => this.sound(n.t, 'ui_tick', -26, { pan: -0.5, rate: 1 + 0.08 * i }));
    if (this.readout) { this.sound(this.readout.t, 'ui_blip', -22, { pan: 0.5 }); for (let i = 1; i <= 4; i++) this.sound(this.readout.t + i * 0.09, 'ui_tick', -27, { pan: 0.5, rate: 1 + 0.1 * i }); }
  }

  /** params.notes / readout / strike / stamp, available on every plate. */
  private buildOverlays() {
    const P = this.P;
    arr(P.notes as ({ text: string; at?: At } | string)[]).forEach((n, i) => {
      const o = typeof n === 'string' ? { text: n } : n;
      this.notes.push({ text: String(o.text), t: this.tAt(o.at, this.t0 + 0.6 + 0.35 * i) });
    });
    if (P.readout) {
      const r = P.readout as { label: string; value: number; at?: At; decimals?: number; suffix?: string };
      this.readout = { label: String(r.label ?? ''), value: Number(r.value ?? 0), t: this.tAt(r.at, this.t0 + 0.4), dec: r.decimals ?? (Number.isInteger(Number(r.value)) ? 0 : 2), suffix: r.suffix ?? '' };
    }
    // strike: the pen crosses the whole frame out in the accent, wobbling like a marker
    for (const a of arr(P.strike as At | At[])) {
      const t0 = this.word(a).start;
      const c = this.cam.at(t0 + 0.05);
      const half = (0.43 * W) / c.z, y = c.cy + 24 / c.z;
      const pts: P[] = [];
      for (let i = 0; i <= 80; i++) {
        const u = i / 80;
        pts.push({ x: c.cx - half + 2 * half * u, y: y + (6 * Math.sin(u * 9.3) + 5 * noise1(u * 13, 4) - 12 * u) / c.z });
      }
      this.plot.add(pts, t0, t0 + 0.32, 'signal', { pen: true, ez: ease.inOutQuad, width: 12 });
      this.punchAt(t0);
    }
    for (const s of arr(P.stamp as { text: string; sub?: string; at: At } | undefined)) {
      const t = this.word(s.at).start;
      this.stamps.push({ cv: this.makeStamp(String(s.text), s.sub ? String(s.sub) : ''), t });
      this.punchAt(t);
    }
  }
  private makeStamp(text: string, sub: string) {
    const cv = document.createElement('canvas');
    const SW = 1400, SH = 340;
    cv.width = SW; cv.height = SH;
    const c = cv.getContext('2d')!;
    c.strokeStyle = HEX.signal; c.fillStyle = HEX.signal;
    c.lineWidth = 12; c.strokeRect(16, 16, SW - 32, SH - 32);
    c.lineWidth = 4; c.strokeRect(40, 40, SW - 80, SH - 80);
    const fam = F.archivo(100, 900);
    c.font = font(fam, Math.min(170, (150 * (SW - 180)) / measure(text, fam, 150)));
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.fillText(text, SW / 2, sub ? 236 : 222);
    if (sub) { c.font = font(F.mono(500), 28); c.letterSpacing = '9px'; c.fillText(sub.toUpperCase(), SW / 2, 290); c.letterSpacing = '0px'; }
    // dry ink: knock out speckles and streaks
    c.globalCompositeOperation = 'destination-out';
    const r = mulberry32(7);
    for (let i = 0; i < 3600; i++) { c.globalAlpha = 0.25 + 0.75 * r(); c.beginPath(); c.arc(r() * SW, r() * SH, 0.6 + r() * 2.4, 0, 6.3); c.fill(); }
    for (let i = 0; i < 34; i++) { c.globalAlpha = 0.18 * r(); c.fillRect(r() * SW, r() * SH, 60 + r() * 300, 2 + r() * 5); }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    return cv;
  }

  // ------------------------------------------------------------ said words in the picture (kit style)
  /** The words of the i-th line of this shot. */
  lineWords(i: number): Word[] { return this.win[i]?.words ?? []; }
  /**
   * Place said words as one karaoke row at (x, baseline y): outlined before they are said, wiped in
   * the accent as said, settling white (ink on paper). A row dims to 30 % when the next line starts.
   * Returns the row width.
   */
  sayRow(words: Word[], x: number, y: number, size: number, o: { fam?: string; hot?: string; dim?: boolean; align?: 'left' | 'center' } = {}) {
    if (!words.length) return 0;
    const fam = o.fam ?? F.archivo(100, 700);
    const g = 'say' + this.sayN++;
    const w = rowWidth(words.map((k) => k.w), size, fam);
    const x0 = o.align === 'center' ? x - w / 2 : x;
    // o.hot: a row that stays in that colour (e.g. the accent for the key phrase)
    const r = placeRow(words, x0, y, size, fam, g, { ant: 0.25, hot: o.hot ?? this.ACC, done: o.hot });
    this.said.push(...r.words);
    if (o.dim !== false) {
      const li = this.ctx.lyrics.lines[words[words.length - 1]!.line];
      const next = li ? this.ctx.lyrics.lines[li.i + 1] : undefined;
      if (next && next.start < this.t1) this.dimAt.set(g, next.start);
    }
    return r.width;
  }
  /** Lay words out in rows of at most maxW (wrapping), from baseline y; returns the y after the last row. */
  sayLines(words: Word[], x: number, y: number, size: number, maxW: number, o: { fam?: string; hot?: string; dim?: boolean; align?: 'left' | 'center' } = {}) {
    const fam = o.fam ?? F.archivo(100, 700);
    let cur: Word[] = [];
    const flush = () => { if (cur.length) { this.sayRow(cur, x, y, size, o); y += size * 1.18; cur = []; } };
    for (const w of words) {
      if (cur.length && (rowWidth([...cur, w].map((k) => k.w), size, fam) > maxW || cur[cur.length - 1]!.line !== w.line)) flush();
      cur.push(w);
    }
    flush();
    return y;
  }
  /** Font size at which the words fit one row of width maxW (capped). */
  fitWords(words: Word[], maxW: number, max: number, fam = F.archivo(100, 700)) {
    return Math.min(max, maxW / Math.max(1e-3, rowWidth(words.map((k) => k.w), 1, fam)));
  }
  private sayAlpha(g: string, t: number) {
    const d = this.dimAt.get(g);
    return d === undefined ? 1 : 1 - 0.7 * prog(t, d - 0.1, d + 0.3);
  }
  /** The thing a 'dive' / 'fill' exit dives into (world px). */
  exitAt(x: number, y: number) { this.exitT = { x, y }; return this; }

  /** Subclass: read this.P, find word times, lay out, call this.focus(...) for camera beats. */
  abstract build(): void;
  /** Subclass: draw the plate's 2D content (world space through cam c). */
  abstract draw(ctx: CanvasRenderingContext2D, t: number, c: Cam): void;
  /** Subclass: extra GL (pen strokes are drawn by the base). */
  drawGL(_t: number, _c: Cam, _out: THREE.WebGLRenderTarget) {}
  /** Subclass: post overrides (bloom, zoom pulses …). */
  post(_t: number): PostOverrides { return {}; }
  /** Subclass: the graph paper's reveal disc [x, y, radius] (world); default: all revealed. */
  gridReveal(_t: number): [number, number, number] { return [0, 0, 1e5]; }

  // ------------------------------------------------------------ colours
  get FG() { return this.paper ? 'ink' : 'bone'; }
  get DIM() { return this.paper ? 'graphite' : 'ash'; }
  get ACC() { return this.paper ? 'blood' : 'signal'; }
  get PANEL() { return this.paper ? 'bone' : 'ink2'; }

  // ------------------------------------------------------------ word anchors
  /** All words of the plate's lines, in order. */
  get words(): Word[] { return this.win.flatMap((l) => l.words); }
  /**
   * The word an anchor points at, searched in this plate's lines (then the whole script).
   * "convolution" -> that word; "the filter" -> the first word of that phrase; nth picks a repeat.
   */
  word(a: At, nth = 0): Word {
    if (a === undefined || a === null) throw new Error(`plate "${this.ctx.id}": missing word anchor`);
    const q = typeof a === 'string' ? a : a.at;
    const n = typeof a === 'string' ? nth : a.nth ?? nth;
    const toks = String(q).split(/\s+/).map(norm).filter(Boolean);
    const find = (ws: Word[]) => {
      const hits: Word[] = [];
      for (let i = 0; i + toks.length <= ws.length; i++) if (toks.every((tk, k) => norm(ws[i + k]!.w) === tk)) hits.push(ws[i]!);
      return hits;
    };
    let hits = find(this.words);
    if (hits.length <= n) hits = find(this.ctx.lyrics.words);
    const w = hits[n];
    if (!w) throw new Error(`plate "${this.ctx.id}": word "${q}" (nth ${n}) is not in its lines: ${this.win.map((l) => '"' + l.text + '"').join(' ')}`);
    return w;
  }
  /** Start time of an anchor, or `fallback` when the anchor is missing. */
  tAt(a: At, fallback: number): number { return a === undefined || a === null || a === '' ? fallback : this.word(a).start; }
  /** n evenly spaced times through the plate (for items without an anchor). */
  spread(n: number, i: number) {
    const s = this.t0 + 0.35, e = Math.max(s + 0.5, this.t1 - 0.9);
    return n <= 1 ? s : s + ((e - s) * i) / (n - 1);
  }

  // ------------------------------------------------------------ camera direction
  /** Camera beat: at time t snap to look at world (x, y) with zoom z (1 = whole 1920×1080 frame). */
  focus(t: number, x: number, y: number, z = 1) {
    if (Number.isFinite(t)) this.beats.push({ t, x, y, z });
    return this;
  }
  /** Where the headline leaves room: the content is framed a little lower ('top') or to the right ('left'). */
  private frameOf(b: Beat): Beat {
    const z = b.z * (this.head === 'none' ? 1 : 0.93);
    const ox = this.head === 'left' ? 230 : 0, oy = this.head === 'top' ? 55 : 0;
    return { t: b.t, x: b.x - ox / z, y: b.y - oy / z, z };
  }
  private compileCam() {
    const s = this.ctx.start, e = this.ctx.end;
    const enter = (this.P._enter as Trans) ?? 'cut', exit = (this.P._exit as Trans | 'none') ?? 'none';
    let bs = this.beats.filter((b) => b.t < this.t1 - 0.45).sort((a, b) => a.t - b.t);
    if (!bs.length) {
      // automatic beats: one per line, alternating a gentle lean left / right
      bs = this.win.map((l, i) => ({ t: l.start - 0.1, x: i % 2 ? 40 : -40, y: i % 2 ? 10 : -10, z: i % 2 ? 1.05 : 1.0 }));
      if (!bs.length) bs = [{ t: s, x: 0, y: 0, z: 1 }];
    }
    // the first beat is the opening framing; merge beats closer than 0.5 s (the later one wins)
    bs[0] = { ...bs[0]!, t: s };
    const m: Beat[] = [];
    for (const b of bs) { if (m.length && b.t - m[m.length - 1]!.t < 0.5 && m.length > 1) m[m.length - 1] = b; else m.push(b); }
    const F_ = m.map((b) => this.frameOf(b));
    this.home = F_[0]!;
    if (!this.exitT) this.exitT = { x: m[m.length - 1]!.x, y: m[m.length - 1]!.y };
    const K = this.cam;
    K.keys = [];
    const roll = (i: number) => (i % 2 ? 1 : -1) * 0.006;
    const b0 = F_[0]!;
    const tSettle = s + (enter === 'cut' || enter === 'fill' ? 0.5 : enter === 'dive' ? 0.45 : 0.6);
    if (enter === 'zoom' || enter === 'flash') K.key(s, b0.x, b0.y, b0.z * 1.7, -0.025);
    else if (enter === 'dive') {
      // pull out of the first thing that is already on screen (the first said word, shown as an outline)
      const k = this.said[0];
      const a = k ? { x: k.x + (k.lay.width / 200) * k.size, y: k.y - 0.35 * k.size } : b0;
      K.key(s, a.x, a.y, b0.z * 3.2, 0);
    }
    else if (enter === 'whip') K.key(s, b0.x - 900 / b0.z, b0.y, b0.z, 0.02);
    else K.key(s, b0.x, b0.y, b0.z * 1.05, 0);
    K.key(tSettle, b0.x, b0.y, b0.z, roll(0), enter === 'cut' || enter === 'fill' ? ease.outCubic : ease.outExpo);
    let prev = { ...b0, t: tSettle };
    const lead = exit === 'dive' ? 0.5 : exit === 'fill' ? 0.3 : 0.22;
    const tExit = exit === 'none' || exit === 'cut' ? e : Math.max(prev.t + 0.2, this.t1 - lead);
    const drifted = (b: Beat, dur: number) => ({ ...b, z: b.z * (1 + Math.min(0.05, 0.012 * dur)) });
    for (let i = 1; i < F_.length; i++) {
      const b = F_[i]!;
      const tb = m[i]!.t;
      if (tb + 0.42 >= tExit) break;
      if (tb - 0.04 > prev.t) { const d = drifted(prev, tb - prev.t); K.key(tb - 0.04, d.x, d.y, d.z, roll(i - 1), ease.linear); }
      K.key(tb + 0.42, b.x, b.y, b.z, roll(i), ease.outExpo);
      prev = { ...b, t: tb + 0.42 };
    }
    const d = drifted(prev, tExit - prev.t);
    K.key(tExit, d.x, d.y, d.z, roll(F_.length), ease.linear);
    if (exit === 'zoom' || exit === 'flash') K.key(e, d.x, d.y, d.z * 2.3, roll(F_.length) + 0.02, ease.inCubic);
    else if (exit === 'whip') K.key(e, d.x + 900 / d.z, d.y, d.z, 0.02, ease.inCubic);
    else if (exit === 'dive') K.key(e, this.exitT.x, this.exitT.y, d.z * 6, 0, ease.inQuart);
    else if (exit === 'fill') K.key(e, (d.x + this.exitT.x) / 2, (d.y + this.exitT.y) / 2, d.z * 1.3, roll(F_.length), ease.inCubic);
  }

  // ------------------------------------------------------------ headline
  private layoutHead() {
    const emph = new Set(((this.P.emphasis ?? []) as string[]).map(norm));
    const base = F.archivo(100, 700), serif = F.serif(600, true);
    const left = this.head === 'left';
    const boxW = left ? 620 : 1640, maxRows = left ? 4 : 2;
    let size0 = Number(this.P.headSize ?? (left ? 70 : 64));
    this.win.forEach((l, li) => {
      let size = size0, rows: Word[][] = [];
      const wOf = (w: Word, sz: number) => {
        const em = emph.has(norm(w.w));
        return (layout(w.w, em ? serif : base, 100).width / 100) * sz * (em ? 1.1 : 1);
      };
      for (let tries = 0; tries < 8; tries++) {
        rows = [];
        let cur: Word[] = [], cw = 0;
        const sp = size * 0.26;
        for (const w of l.words) {
          const ww = wOf(w, size);
          if (cur.length && cw + sp + ww > boxW) { rows.push(cur); cur = []; cw = 0; }
          cw += (cur.length ? sp : 0) + ww;
          cur.push(w);
        }
        if (cur.length) rows.push(cur);
        if (rows.length <= maxRows) break;
        size *= 0.9;
      }
      const lh = size * 1.14;
      const y0 = left ? -((rows.length - 1) * lh) / 2 + size * 0.35 : -395 + size * 0.8;
      if (li === 0 || y0 - size < this.headTop) this.headTop = Math.min(li === 0 ? 1e9 : this.headTop, y0 - size);
      const kws: KWord[] = [];
      rows.forEach((r, ri) => {
        let x = left ? -840 : -820;
        const y = y0 + ri * lh;
        for (const w of r) {
          const em = emph.has(norm(w.w));
          const fam = em ? serif : base, sz = em ? size * 1.1 : size;
          const lay = layout(w.w, fam, 100);
          kws.push({ w, text: w.w, x, y, size: sz, fam, lay, group: 'h' + li, tAnt: l.start - (li === 0 ? 0.35 : 0.1), tracking: 0, hot: this.ACC, done: em ? this.ACC : undefined });
          x += (lay.width / 100) * sz + size * 0.26;
        }
      });
      const next = this.win[li + 1]?.start ?? this.ctx.end + 10;
      this.headLines.push({ line: l, kws, next });
    });
    for (const a of emph) {
      for (const w of this.words) if (norm(w.w) === a) this.punches.push(w.start);
    }
  }
  private drawHead(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    const h = this.home;
    const cl = (v: number, m: number) => Math.max(-m, Math.min(m, v));
    const hc: Cam = { cx: cl(0.06 * (c.cx - h.x) * c.z, 30), cy: cl(0.06 * (c.cy - h.y) * c.z, 18), z: 1 + cl(0.12 * (c.z / h.z - 1), 0.12), roll: c.roll * 0.4 };
    // the plate's title rides above the headline as a small accent kicker
    if (this.titleInHead) {
      const k = prog(t, this.t0 - 0.1, this.t0 + 0.3, ease.outExpo);
      const s = String(this.P.title).toUpperCase();
      this.text(ctx, hc, s.slice(0, Math.ceil(s.length * k)), this.head === 'left' ? -840 : -820, this.head === 'left' ? this.headTop - 70 : -438, 17, { fam: F.mono(500), col: this.ACC, spacing: 0.22 });
    }
    let shown = 0;
    for (const L of this.headLines) {
      const ls = L.line.start;
      // the next line lands only after this one has left (no double exposure)
      const first = L === this.headLines[0];
      const a = first ? prog(t, ls - 0.38, ls - 0.02, ease.outExpo) : prog(t, ls - 0.1, ls + 0.22, ease.outExpo);
      const b = prog(t, L.next - 0.34, L.next - 0.12, ease.inCubic);
      const al = a * (1 - b);
      if (al <= 0.003) continue;
      shown = Math.max(shown, al);
      const yo = (1 - a) * 34 - b * 40;
      drawKaraoke(ctx, { ...hc, cy: hc.cy - yo }, t, L.kws, { paper: this.paper, pop: 0.14, alpha: () => al });
    }
    return shown;
  }

  /** Screen-space furniture: deadpan notes (bottom-left), the readout (bottom-right), stamps. */
  private drawOverlays(g: CanvasRenderingContext2D, t: number) {
    const fg = this.paper ? 'ink' : 'bone', dim = this.paper ? 'graphite' : 'ash';
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    let y = H - 64;
    for (const n of [...this.notes].reverse()) {
      if (t >= n.t) {
        const s = n.text.slice(0, Math.ceil(n.text.length * clamp((t - n.t) / Math.min(0.45, 0.02 * n.text.length + 0.08))));
        g.font = font(F.mono(400), 17);
        const hot = 1 - prog(t, n.t + 0.2, n.t + 0.8);
        g.fillStyle = hot > 0.02 ? mixCss(dim, this.ACC, hot, 0.95) : rgba(dim, 0.95);
        g.fillText(s, 72, y);
      }
      y -= 28;
    }
    if (this.readout && t >= this.readout.t - 0.2) {
      const r = this.readout;
      const a = prog(t, r.t - 0.2, r.t + 0.1);
      const v = r.value * ease.outExpo(prog(t, r.t, r.t + 0.7)) + (Math.abs(r.value) * 0.004) * noise1(t * 3, 7);
      const x = W - 72 - 240, yy = H - 92;
      g.globalAlpha = a;
      g.font = font(F.mono(500), 14); g.letterSpacing = '3px';
      g.fillStyle = rgba(dim, 1);
      g.fillText(r.label.toUpperCase(), x, yy - 48);
      g.letterSpacing = '0px';
      g.font = font(F.mono(400), 44);
      g.fillStyle = rgba(fg, 0.95);
      g.fillText(v.toFixed(r.dec) + r.suffix, x - 2, yy);
      g.fillStyle = rgba(dim, 0.5);
      g.fillRect(x, yy + 16, 240, 1);
      for (let i = 0; i <= 10; i++) g.fillRect(x + 24 * i, yy + 16 - (i % 5 === 0 ? 6 : 3), 1, i % 5 === 0 ? 6 : 3);
      g.fillStyle = rgba(this.ACC, 1);
      // the bar: a fraction (0..1) as itself, a percentage of 100, anything else fills as it rolls up
      const frac = r.suffix === '%' ? v / 100 : Math.abs(r.value) <= 1 ? v : v / r.value;
      g.fillRect(x, yy + 15, 240 * clamp(frac), 3);
      g.globalAlpha = 1;
    }
    for (const s of this.stamps) {
      if (t < s.t) continue;
      const age = t - s.t;
      const sc = 1 + 0.6 * (1 - ease.outExpo(clamp(age / 0.12)));
      const k = 0.6 * sc, rot = -0.07;
      g.setTransform(k * Math.cos(rot), k * Math.sin(rot), -k * Math.sin(rot), k * Math.cos(rot), W * 0.54, H * 0.64);
      g.globalAlpha = 0.92 * clamp(age / 0.05);
      g.drawImage(s.cv, -700, -170, 1400, 340);
      g.globalAlpha = 1;
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
  }

  // ------------------------------------------------------------ drawing helpers (world space)
  text(ctx: CanvasRenderingContext2D, c: Cam, s: string, x: number, y: number, size: number, o: { fam?: string; col?: string; a?: number; align?: CanvasTextAlign; spacing?: number } = {}) {
    if (!s || (o.a ?? 1) <= 0.003) return;
    setWorld(ctx, c, x, y, size / 100);
    ctx.font = font(o.fam ?? F.archivo(100, 700), 100);
    ctx.letterSpacing = `${(o.spacing ?? 0) * 100}px`;
    ctx.textAlign = o.align ?? 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = o.col?.startsWith('rgba') ? o.col : rgba(o.col ?? this.FG, o.a ?? 1);
    ctx.fillText(s, 0, 0);
    ctx.letterSpacing = '0px';
    ctx.textAlign = 'left';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  /** Spaced mono caps label (the kit's UI voice). */
  label(ctx: CanvasRenderingContext2D, c: Cam, s: string, x: number, y: number, size = 16, o: { col?: string; a?: number; align?: CanvasTextAlign } = {}) {
    this.text(ctx, c, s.toUpperCase(), x, y, size, { fam: F.mono(500), col: o.col ?? this.DIM, a: o.a, align: o.align, spacing: 0.2 });
  }
  rect(ctx: CanvasRenderingContext2D, c: Cam, x: number, y: number, w: number, h: number, o: { fill?: string; stroke?: string; lw?: number; a?: number } = {}) {
    const a = o.a ?? 1;
    if (a <= 0.003) return;
    setWorld(ctx, c, x, y);
    if (o.fill) { ctx.fillStyle = o.fill.startsWith('rgba') ? o.fill : rgba(o.fill, a); ctx.fillRect(0, 0, w, h); }
    if (o.stroke) { ctx.strokeStyle = o.stroke.startsWith('rgba') ? o.stroke : rgba(o.stroke, a); ctx.lineWidth = (o.lw ?? 1.5) / Math.max(0.2, c.z); ctx.strokeRect(0, 0, w, h); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  /** 1 while word w is being said, cooling to 0 over `cool` s after it. */
  hot(t: number, w: Word | number, cool = 0.6) {
    const s = typeof w === 'number' ? w : w.start, e = typeof w === 'number' ? w + 0.3 : w.end;
    if (t < s) return 0;
    if (t < e) return 1;
    return 1 - clamp((t - e) / cool);
  }
  /** Colour that is the accent while hot, settling to `base`. */
  hotCol(t: number, w: Word | number, base: string, a = 1) {
    const h = this.hot(t, w);
    return h > 0.01 ? mixCss(base, this.ACC, h, a) : rgba(base, a);
  }
  /** Eased 0..1 appearance from t0 over d seconds. */
  ap(t: number, t0: number, d = 0.35, ez = ease.outExpo) { return Number.isFinite(t0) ? prog(t, t0, t0 + d, ez) : 0; }
  /** Typewriter: the first n characters of s, n growing from t0 to t1. */
  typed(s: string, t: number, t0: number, t1: number) { return s.slice(0, Math.ceil(s.length * clamp((t - t0) / Math.max(0.05, t1 - t0)))); }
  /** Fit a font size so text is at most maxW wide. */
  fit(s: string, fam: string, maxW: number, max: number) { return Math.min(max, (100 * maxW) / Math.max(1, measure(s, fam, 100))); }
  /** Pen-drawn rectangle outline (world), drawn from t0 to t1. */
  penRect(x: number, y: number, w: number, h: number, t0: number, t1: number, o: { kind?: 'plot' | 'ink' | 'signal' | 'cons'; width?: number; pen?: boolean } = {}) {
    const pts: P[] = [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }, { x, y }];
    this.plot.add(pts, t0, t1, o.kind ?? 'plot', { pen: o.pen ?? true, width: o.width ?? 1.6, ez: ease.inOutCubic });
  }
  /** Pen-drawn arrow a -> b (world). */
  penArrow(a: P, b: P, t0: number, d = 0.22, o: { kind?: 'plot' | 'ink' | 'signal'; width?: number } = {}) {
    const ang = Math.atan2(b.y - a.y, b.x - a.x), s = 13;
    this.plot.add([a, b], t0, t0 + d, o.kind ?? 'plot', { pen: true, width: o.width ?? 2, ez: ease.inOutQuad });
    this.plot.add([{ x: b.x + Math.cos(ang + 2.6) * s, y: b.y + Math.sin(ang + 2.6) * s }, b, { x: b.x + Math.cos(ang - 2.6) * s, y: b.y + Math.sin(ang - 2.6) * s }], t0 + d * 0.9, t0 + d + 0.06, o.kind ?? 'plot', { pen: true, width: o.width ?? 2 });
  }
  /** Punch the frame (zoom kick + colour split) at these times — use for big reveals. */
  punchAt(...ts: number[]) { for (const t of ts) if (Number.isFinite(t)) this.punches.push(t); }

  /** The camera at t (keys + a little handheld noise). */
  camAt(t: number): Cam {
    const k = this.cam.at(t);
    const d = this.drift;
    return { cx: k.cx + 5 * d * noise1(t * 0.5, 11), cy: k.cy + 4 * d * noise1(t * 0.45, 12), z: k.z, roll: k.roll + 0.002 * d * noise1(t * 0.4, 13) };
  }

  /** Composite the previous shot over ours while the shots overlap (zoom / whip blur dissolve). */
  protected transitionIn(f: Frame, out: THREE.WebGLRenderTarget) {
    if (!f.under || f.tin >= 1) return;
    this.under.u.tex!.value = f.under;
    this.under.u.k!.value = ease.inOutQuad(clamp(f.tin));
    this.under.u.whip!.value = this.P._enter === 'whip' ? 1 : 0;
    this.under.render(this.ctx.renderer, out);
  }
  /** Shared post: punches on emphasis / punch words, a flash on 'flash' entries. */
  protected basePost(t: number): PostOverrides {
    let p = 0;
    for (const tp of this.punches) p = Math.max(p, pulse(t, tp, 0.09));
    const fl = this.P._enter === 'flash' ? 0.9 * pulse(t, this.ctx.start + 0.12, 0.06) * (t >= this.ctx.start + 0.12 ? 1 : 0) : 0;
    const out: PostOverrides = {};
    if (p > 0.002) { out.zoom = 1 + 0.03 * p; out.ca = 1.2 + 3 * p; out.shake = [6 * p * noise1(t * 50, 1), 6 * p * noise1(t * 50, 2)]; }
    if (fl > 0.002) out.flash = fl;
    return out;
  }

  // ------------------------------------------------------------ frame
  override render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t;
    const c = this.camAt(t);
    const pen = this.plot.penAt(t);
    const ps = pen ? w2s(c, pen.x, pen.y) : null;
    setGrid(this.grid, c, { reveal: this.gridReveal(t), ink: this.paper ? 0.55 : 0.75, paper: this.paper ? 1 : 0, pen: ps ? [ps[0], ps[1], 1] : [0, 0, 0] });
    this.grid.render(renderer, out);
    const U = this.ui;
    U.clear();
    this.draw(U.ctx, t, c);
    if (this.said.length) drawKaraoke(U.ctx, c, t, this.said, { paper: this.paper, pop: 0.12, alpha: (g, tt) => this.sayAlpha(g, tt) });
    comp.draw(renderer, U.upload(), out);
    const L = this.lines;
    L.clear();
    this.plot.draw(t, c, L);
    L.render(renderer, out);
    this.drawGL(t, c, out);
    const X = this.fx;
    X.clear();
    if (!this.paper) drawPen(X, t, (tt) => {
      const q = this.plot.penAt(tt);
      // the spark only shows while a stroke is being laid down
      const busy = this.plot.pens.some((s) => tt >= s.t0 - 0.02 && tt <= s.t1 + 0.05);
      return q && busy ? w2s(c, q.x, q.y) : null;
    }, { scale: 0.6, rate: 40, intensity: 0.8 });
    X.render(renderer, out);
    const exit = this.P._exit as Trans | 'none' | undefined;
    const fillK = exit === 'fill' ? ease.inQuart(prog(t, this.t1 - 0.28, this.t1)) : 0;
    if (this.headLines.length || this.notes.length || this.readout || this.stamps.length || fillK > 0) {
      const Hd = this.hud;
      Hd.clear();
      const g = Hd.ctx;
      if (this.headLines.length) {
        // a soft band of shade behind the headline keeps it readable over content
        const vis = this.head === 'top' ? this.headVisible(t) : 0;
        if (vis > 0.01) {
          const gr = g.createLinearGradient(0, 0, 0, 300);
          const bg = this.paper ? '237,233,222' : '10,10,11';
          gr.addColorStop(0, `rgba(${bg},${0.8 * vis})`); gr.addColorStop(0.7, `rgba(${bg},${0.45 * vis})`); gr.addColorStop(1, `rgba(${bg},0)`);
          g.fillStyle = gr; g.fillRect(0, 0, W, 300);
        }
        this.drawHead(g, t, c);
      }
      this.drawOverlays(g, t);
      if (fillK > 0 && this.exitT) {
        // the accent disc grows out of the last revealed thing until it is the next slam's field
        const [sx, sy] = w2s(c, this.exitT.x, this.exitT.y);
        g.fillStyle = rgba('signal', 1);
        g.beginPath(); g.arc(sx, sy, 2400 * fillK, 0, Math.PI * 2); g.fill();
      }
      comp.draw(renderer, Hd.upload(), out);
    }
    this.transitionIn(f, out);
    const base: PostOverrides = this.paper
      ? { bloom: 0.15, bloomThreshold: 1.4, vignette: 0.28, grain: 0.04, halation: 0.05, ca: 0.6, paper: 1 }
      : { bloom: 0.6, bloomThreshold: 0.85, vignette: 0.4, grain: 0.05 };
    return { ...base, ...this.basePost(t), ...this.post(t) };
  }
  private headVisible(t: number) {
    let v = 0;
    for (const L of this.headLines) v = Math.max(v, prog(t, L.line.start - 0.38, L.line.start - 0.1) * (1 - prog(t, L.next - 0.1, L.next + 0.2)));
    return v;
  }
}

export { F, font, measure, rgba, clamp, ease, prog, noise1, pulse, setWorld, w2s, mixCss, type Cam, type Word, type Line, W, H };
