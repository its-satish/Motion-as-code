// KINETIC — the kit hook's hero type ("you can create MOTION GRAPHICS like this"). 1-3 hero words are
// set full width in Archivo Black and land ON their spoken word: 'morph' letters step through the
// font's widths (narrow -> normal), 'slam' letters drop in big and snap to size; each glyph flashes
// ember, turns accent, cools to white. The rest of the shot's words sit as small karaoke rows above and
// below. Options from the kit: the graph paper IGNITES from the type's left edge (axes shoot out, a
// shockwave ring, tick marks), construction lines (cap height / baseline) with tiny labels, a motion
// curve plotted through the type, a width ripple on a word, and a deadpan title block typed in the
// corner.
// params: { words: [{ text: 'MOTION', at: 'motion', style?: 'morph' | 'slam' }] (1-3),
//           igniteAt?: 'create', guides?: true, curveAt?: 'graphics', rippleAt?: 'like',
//           block?: { at?: 'like', rows: [['TITLE', 'motion graphics (this one)'], ['DRAWN BY', 'code']] } }
import { Plate, F, ease, clamp, prog, pulse, mixCss, setWorld, w2s, type Cam, type Word, type At } from './_base';
import { layout, measure, font } from '../../engine/type';
import { LineBatch } from '../../engine/lines';
import { LIN } from '../../engine/palette';
import { fitRow, rowWidth, arc, bezier, rectPts, pt, type P } from '../_vo';
import { TAU } from '../../engine/util';
import type * as THREE from 'three';

const WIDTHS = [62, 75, 87.5, 100, 112.5, 125];
const X0 = -760, CW = 1520;
interface Hero { text: string; w: Word; style: 'morph' | 'slam'; y: number; size: number; row: number }

export default class Kinetic extends Plate {
  override headDefault = 'none' as const;
  heroes: Hero[] = [];
  ring = new LineBatch(4000);
  O: P = pt(0, 0);
  tIgnite = NaN;
  tRipple = NaN;
  override build() {
    const P_ = this.P;
    const raw = (P_.words ?? []) as { text: string; at?: At; style?: 'morph' | 'slam' }[];
    if (!raw.length || raw.length > 3) throw new Error(`plate "${this.ctx.id}" (kinetic): params.words needs 1-3 hero words, e.g. [{ text: 'MOTION', at: 'motion' }]`);
    const fam = F.archivo(100, 900);
    const sizes = raw.map((r) => fitRow([String(r.text).toUpperCase()], CW, fam, raw.length === 1 ? 460 : 420));
    const total = sizes.reduce((a, s, i) => a + 0.7 * s + (i ? 0.2 * sizes[i - 1]! : 0), 0);
    let y = -total / 2 + 40;
    raw.forEach((r, i) => {
      const s = sizes[i]!;
      y += (i ? 0.2 * sizes[i - 1]! : 0) + 0.7 * s;
      const w = this.word(r.at ?? r.text);
      this.heroes.push({ text: String(r.text).toUpperCase(), w, style: r.style ?? (i % 2 ? 'slam' : 'morph'), y, size: s, row: i });
    });
    const h0 = this.heroes[0]!, hN = this.heroes[this.heroes.length - 1]!;
    const top = h0.y - 0.7 * h0.size, bottom = hN.y;
    // the other said words: small rows above (before the first hero word) and below (the rest)
    const heroSet = new Set(this.heroes.map((h) => h.w));
    const all = this.words;
    const iFirst = Math.min(...this.heroes.map((h) => all.indexOf(h.w)));
    const before = all.slice(0, iFirst).filter((w) => !heroSet.has(w));
    const after = all.slice(iFirst).filter((w) => !heroSet.has(w));
    const sz = 64, fam7 = F.archivo(100, 700);
    const rowsOf = (ws: Word[]) => { const out: Word[][] = [[]]; for (const w of ws) { const r = out[out.length - 1]!; if (r.length && rowWidth([...r, w].map((k) => k.w), sz, fam7) > CW) out.push([]); out[out.length - 1]!.push(w); } return out.filter((r) => r.length); };
    const rb = rowsOf(before);
    rb.forEach((r, i) => this.sayRow(r, X0, top - 40 - (rb.length - 1 - i) * sz * 1.18, sz, { dim: false }));
    const ra = rowsOf(after);
    ra.forEach((r, i) => this.sayRow(r, X0, bottom + 44 + 0.72 * sz + i * sz * 1.18, sz, { dim: false }));
    const Pl = this.plot;
    // ignition: the pen strikes at O (left end of the first baseline): axes, ticks, a ring
    this.O = pt(X0 - 70, h0.y);
    if (P_.igniteAt) {
      const tI = this.word(P_.igniteAt as At).start;
      this.tIgnite = tI;
      const O = this.O;
      Pl.wp(O, tI - 0.01, 0.01);
      const ax = (b: P, d: number) => Pl.add([O, b], tI + d, tI + d + 0.55, 'axis', { ez: ease.outExpo, width: 1.1 });
      ax(pt(O.x + CW + 260, O.y), 0); ax(pt(O.x - 900, O.y), 0.01); ax(pt(O.x, O.y - 900), 0.03); ax(pt(O.x, O.y + 900), 0.04);
      for (let i = 1; i <= 17; i++) {
        const d = i * 100, ti = tI + 0.04 + 0.03 * i;
        Pl.add([pt(O.x + d, O.y - 7), pt(O.x + d, O.y + 7)], ti, ti + 0.04, 'axis', { width: 1 });
        Pl.note(String(i * 100), O.x + d, O.y + 26, ti + 0.02, { size: 11, align: 'center', col: this.DIM, a: 0.7, dur: 0.03 });
      }
      Pl.note('(0, 0)', O.x - 10, O.y + 26, tI + 0.08, { size: 11, align: 'right', col: this.DIM, dur: 0.05 });
      this.punchAt(tI);
    }
    // construction lines: cap height and baseline of each hero word
    if (P_.guides !== false) this.heroes.forEach((h) => {
      const t0 = h.w.start - 0.05;
      Pl.add([pt(X0 - 40, h.y - 0.7 * h.size), pt(X0 + CW + 60, h.y - 0.7 * h.size)], t0, t0 + 0.3, 'cons', { ez: ease.outCubic, alpha: 0.5, dash: 10 });
      Pl.add([pt(X0 - 40, h.y), pt(X0 + CW + 60, h.y)], t0 + 0.02, t0 + 0.32, 'cons', { ez: ease.outCubic, alpha: 0.55 });
      if (h.row === 0) Pl.note('cap height', X0 + CW + 70, h.y - 0.7 * h.size + 4, t0 + 0.3, { size: 11, col: this.DIM });
      if (h === hN) Pl.note('baseline', X0 + CW + 70, h.y + 4, t0 + 0.3, { size: 11, col: this.DIM });
    });
    // a motion curve through the type, with its two handles (the graph editor idiom)
    if (P_.curveAt) {
      const wc = this.word(P_.curveAt as At), g0 = wc.start;
      const c0 = pt(X0 - 20, bottom + 70), c3 = pt(X0 + CW + 20, top - 40);
      const c1 = pt(X0 + CW * 0.62, bottom + 90), c2 = pt(X0 + CW * 0.38, top - 60);
      Pl.add([c0, c1], g0 + 0.02, g0 + 0.12, 'cons', { alpha: 0.7, dash: 6 });
      Pl.add([c3, c2], g0 + 0.04, g0 + 0.14, 'cons', { alpha: 0.7, dash: 6 });
      for (const q of [c1, c2]) Pl.add(arc(q.x, q.y, 7, 0, TAU, 20), g0 + 0.1, g0 + 0.16, 'dim');
      Pl.add(bezier(c0, c1, c2, c3, 80), g0 + 0.06, Math.max(g0 + 0.5, wc.end + 0.05), 'plot', { pen: true, ez: ease.inOutCubic, width: 2.0 });
      Pl.note('ease.inOutCubic', c1.x + 14, c1.y + 24, g0 + 0.18, { size: 12, col: this.DIM });
    }
    if (P_.rippleAt) this.tRipple = this.word(P_.rippleAt as At).start;
    // the deadpan title block, bottom right
    if (P_.block) {
      const b = P_.block as { at?: At; rows: [string, string][] };
      const tt = this.tAt(b.at, hN.w.end + 0.2), rh = 30, bw = 560;
      const rows = (b.rows ?? []).slice(0, 4);
      const bx = X0 + CW - bw, by = bottom + 62 + (ra.length ? ra.length * sz * 1.18 + 10 : 0);
      Pl.add(rectPts(bx, by, bw, rh * rows.length), tt, tt + 0.22, 'cons', { pen: true, alpha: 0.75 });
      for (let r = 1; r < rows.length; r++) Pl.add([pt(bx, by + r * rh), pt(bx + bw, by + r * rh)], tt + 0.1, tt + 0.22, 'cons', { alpha: 0.55 });
      rows.forEach(([k, v], r) => Pl.note(`${String(k).toUpperCase().padEnd(10)} ${v}`, bx + 12, by + r * rh + 20, tt + 0.18 + 0.08 * r, { size: 12, col: r ? this.DIM : this.FG, dur: 0.15 }));
    }
    // sound: ignition, a tick per morphing letter, a hit per slamming letter, the title block typing
    if (Number.isFinite(this.tIgnite)) { this.sound(this.tIgnite - 0.005, 'impact_small', -13, { rate: 0.85 }); this.sound(this.tIgnite, 'spark_ignite', -15, { rate: 0.9 }); }
    this.heroes.forEach((h, hi) => {
      const n = h.text.length, dur = Math.max(0.2, h.w.end - h.w.start);
      if (h.style === 'slam' && hi === 0 && !Number.isFinite(this.tIgnite)) this.sound(h.w.start - 0.01, 'impact_slam', -15, { length: 0.5 });
      for (let i = 0; i < n; i++) {
        const ti = h.w.start + (i / n) * dur * 0.85;
        if (h.style === 'morph') this.sound(ti, 'ui_tick', -24, { rate: 0.85 + 0.05 * i, pan: -0.4 + (0.8 * i) / n });
        else this.sound(ti, 'impact_small', -26, { rate: 1.35 + 0.03 * i, pan: -0.4 + (0.8 * i) / n });
      }
    });
    if (P_.block) { const tt = this.tAt((P_.block as { at?: At }).at, hN.w.end + 0.2); this.soundType(tt + 0.18, tt + 0.6, 'key_click', -29, 0.5); }
    // camera: the row above, each hero word as it lands, then the whole sheet
    const cx = X0 + CW / 2;
    this.focus(this.ctx.start, cx - 120, rb.length ? top - 60 : (top + bottom) / 2, 1.25);
    this.heroes.forEach((h, i) => this.focus(h.w.start - 0.05, cx + (i % 2 ? 30 : -30), h.y - 0.35 * h.size, i % 2 ? 1.02 : 1.1));
    if (Number.isFinite(this.tIgnite)) this.focus(this.tIgnite + 0.05, cx - 40, (top + bottom) / 2, 0.9);
    this.focus(hN.w.end + 0.4, cx, (top + bottom) / 2 + 40, 0.92);
    this.exitAt(cx, h0.y - 0.35 * h0.size);
  }
  override gridReveal(t: number): [number, number, number] {
    if (!Number.isFinite(this.tIgnite)) return [0, 0, 1e5];
    return [this.O.x, this.O.y, t < this.tIgnite ? 0 : 5200 * ease.outCubic(prog(t, this.tIgnite + 0.05, this.tIgnite + 1.4))];
  }
  override draw(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    for (const h of this.heroes) this.drawHero(ctx, t, c, h);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  drawHero(ctx: CanvasRenderingContext2D, t: number, c: Cam, h: Hero) {
    if (t < h.w.start - 0.05) return;
    const lay = layout(h.text, F.archivo(100, 900), 100);
    const n = lay.glyphs.length;
    const dur = Math.max(0.2, h.w.end - h.w.start);
    const fin = this.paper ? 'ink' : 'bone';
    lay.glyphs.forEach((g, i) => {
      const ti = h.w.start + (i / n) * dur * 0.85;
      if (t < ti || g.ch === ' ') return;
      const age = t - ti;
      const cxg = X0 + ((g.x + g.w / 2) / 100) * h.size;
      let wd = 100, dy = 0, sc = 1;
      if (h.style === 'morph') {
        const k = ease.outExpo(clamp(age / 0.32));
        wd = WIDTHS[Math.min(3, Math.floor(k * 3.999))]!;
        dy = (1 - ease.outCubic(clamp(age / 0.25))) * -0.12 * h.size;
      } else sc = 1 + 0.22 * (1 - ease.outExpo(clamp(age / 0.18)));
      const rp = t - this.tRipple - (h.row * 0.14 + i * 0.045);
      if (rp > 0 && rp < 0.42) wd = WIDTHS[Math.min(5, 3 + Math.round(Math.sin((rp / 0.42) * Math.PI) * 2))]!;
      const fam = F.archivo(wd, 900);
      const gw = measure(g.ch, fam, 100);
      const hot = Math.pow(0.5, age / 0.09);
      const cool = prog(t, ti + 0.05, ti + 0.45);
      ctx.font = font(fam, 100);
      setWorld(ctx, c, cxg - (gw / 200) * h.size * sc, h.y + dy, (h.size / 100) * sc);
      ctx.fillStyle = hot > 0.08 ? mixCss('ember', this.ACC, 1 - hot) : mixCss(this.ACC, fin, cool);
      ctx.fillText(g.ch, 0, 0);
    });
  }
  override drawGL(t: number, c: Cam, out: THREE.WebGLRenderTarget) {
    if (!Number.isFinite(this.tIgnite)) return;
    const age = t - this.tIgnite;
    if (age < 0 || age > 0.75) return;
    const L = this.ring; L.clear();
    const R = 30 + 900 * ease.outCubic(age / 0.75), I = Math.pow(1 - age / 0.75, 1.5);
    const sg = LIN.signal, bn = LIN.bone;
    const col: [number, number, number] = [sg[0] * 0.9 * I + bn[0] * 0.35 * I, sg[1] * 0.9 * I + bn[1] * 0.35 * I, sg[2] * 0.9 * I + bn[2] * 0.35 * I];
    let prev: [number, number] | null = null;
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * TAU;
      const cur = w2s(c, this.O.x + R * Math.cos(a), this.O.y + R * Math.sin(a));
      if (prev) L.seg2(prev[0], prev[1], cur[0], cur[1], 1.3, col, I);
      prev = cur;
    }
    L.render(this.ctx.renderer, out);
  }
  override post(t: number) {
    const p = Number.isFinite(this.tIgnite) ? pulse(t, this.tIgnite, 0.25) : 0;
    return p > 0.01 ? { bloom: 0.72 - 0.25 * p, flash: 0.012 * pulse(t, this.tIgnite, 0.03) } : {};
  }
}
