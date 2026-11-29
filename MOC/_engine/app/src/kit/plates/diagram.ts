// DIAGRAM — hairline boxes joined by links with data packets running along them (the kit's
// CLAUDE -> MCP -> AFTER EFFECTS and CLAUDE -> output.mp4 diagrams). Boxes appear on their words. The
// pen can then act on the diagram exactly on a word:
//   cutAt    snips a link: the pen slashes it, sparks fly, the two halves recoil, packets stop
//   xAt      lands a ✕ on a link, with a deadpan note ("no direct path")
//   strikeAt strikes the boxes after the first one through; they sink and dim
//   route    draws the real route: down to a new box under the diagram, then up to the last box
// The said words sit above the diagram as karaoke rows. The shot ends diving into `home` (or the route box).
// params: { nodes: [{ text: 'CLAUDE', sub?: 'the model', at?: 'Claude' }] (2-4), flow?: true,
//           cutAt?: 'not', cutLink?: 0, xAt?: 'doesn’t', xLink?: 0, xNote?: 'no direct path',
//           strikeAt?: 'MCP.', strikeFrom?: 1, route?: { text: '{ code }', at: 'directly.', notes?: ['1  write code', '2  render it'] },
//           home?: 0 }
import { Plate, F, ease, clamp, prog, pulse, rgba, mixCss, setWorld, w2s, type Cam, type At } from './_base';
import { LIN } from '../../engine/palette';
import { measure } from '../../engine/type';
import { hash, TAU } from '../../engine/util';
import { LineBatch } from '../../engine/lines';
import { rectPts, pt, type P } from '../_vo';
import type * as THREE from 'three';

interface Node { text: string; sub: string; t: number; x: number; y: number }
const BW = 420, BH = 150;

export default class Diagram extends Plate {
  override headDefault = 'none' as const;
  nodes: Node[] = [];
  sparks = new LineBatch(8000);
  tCut = NaN; cutLink = 0; tX = NaN; xLink = 0; tStrike = NaN; strikeFrom = 1;
  route: { text: string; t: number; x: number; y: number } | null = null;
  ny = 0; homeI = 0;

  override build() {
    const P_ = this.P;
    const raw = (P_.nodes ?? []) as { text: string; sub?: string; at?: At }[];
    if (raw.length < 2 || raw.length > 4) throw new Error(`plate "${this.ctx.id}" (diagram): params.nodes needs 2-4 boxes, e.g. [{ text: 'CLAUDE', at: 'Claude' }, { text: 'MCP', at: 'MCP' }]`);
    // the said words above: with 1-2 lines, line 1 big and the rest smaller; with 3+ lines all rows one
    // size (the rows stay inside x -750..750 so the camera can lean to every box without cropping them)
    const l0 = this.lineWords(0);
    let y: number;
    if (this.win.length <= 2) {
      const s0 = this.fitWords(l0, 1500, l0.length <= 4 ? 130 : 76, F.archivo(100, l0.length <= 4 ? 900 : 700));
      y = -380 + 0.72 * s0;
      this.sayRow(l0, -750, y, s0, { fam: F.archivo(100, l0.length <= 4 ? 900 : 700) });
      y += s0 * 0.5;
      for (let i = 1; i < this.win.length; i++) y = this.sayLines(this.lineWords(i), -750, y + 56, 54, 1500) - 56;
    } else {
      y = -390;
      for (let i = 0; i < this.win.length; i++) y = this.sayLines(this.lineWords(i), -750, y + 64, 60, 1500) - 50;
    }
    this.ny = Math.max(40, y + 190);
    const n = raw.length, dx = n === 2 ? 800 : n === 3 ? 640 : (1760 - BW) / 3;
    raw.forEach((r, i) => this.nodes.push({ text: String(r.text).toUpperCase(), sub: String(r.sub ?? ''), t: this.tAt(r.at, this.spread(n, i)) - 0.1, x: -((n - 1) * dx) / 2 + i * dx, y: this.ny }));
    const Pl = this.plot;
    if (P_.cutAt) {
      this.tCut = this.word(P_.cutAt as At).start; this.cutLink = Number(P_.cutLink ?? 0);
      const mx = this.linkMid(this.cutLink);
      Pl.add([pt(mx.x + 16, mx.y - 44), pt(mx.x - 16, mx.y + 44)], this.tCut, this.tCut + 0.08, 'signal', { pen: true, width: 3, e0: this.tCut + 0.25, e1: this.tCut + 0.55 });
      this.punchAt(this.tCut);
    }
    if (P_.xAt) {
      this.tX = this.word(P_.xAt as At).start; this.xLink = Number(P_.xLink ?? 0);
      const m = this.linkMid(this.xLink), r = 22;
      Pl.add([pt(m.x - r, m.y - r), pt(m.x + r, m.y + r)], this.tX, this.tX + 0.08, 'signal', { pen: true, width: 4 });
      Pl.add([pt(m.x + r, m.y - r), pt(m.x - r, m.y + r)], this.tX + 0.1, this.tX + 0.18, 'signal', { pen: true, width: 4 });
      Pl.note(String(P_.xNote ?? 'no direct path'), m.x, m.y - 42, this.tX + 0.15, { size: 19, col: this.DIM, align: 'center' });
      this.punchAt(this.tX);
    }
    if (P_.strikeAt) {
      this.tStrike = this.word(P_.strikeAt as At).start; this.strikeFrom = Number(P_.strikeFrom ?? 1);
      this.nodes.slice(this.strikeFrom).forEach((nd, k) => Pl.add([pt(nd.x - 190, nd.y), pt(nd.x + 190, nd.y)], this.tStrike + 0.2 * k, this.tStrike + 0.2 * k + 0.16, 'signal', { pen: true, ez: ease.inOutQuad, width: 5 }));
      this.punchAt(this.tStrike);
    }
    if (P_.route) {
      const r = P_.route as { text: string; at?: At; notes?: string[] };
      const a = this.nodes[0]!, b = this.nodes[n - 1]!;
      const tr = this.tAt(r.at, this.t1 - 1.2) - 0.05;
      const c = pt((a.x + b.x) / 2, this.ny + 280);
      this.route = { text: String(r.text), t: tr, x: c.x, y: c.y };
      Pl.add([pt(a.x, a.y + BH / 2 + 10), pt(a.x, c.y), pt(c.x - 150, c.y)], tr, tr + 0.24, 'plot', { pen: true, ez: ease.inOutQuad, width: 2 });
      Pl.add(rectPts(c.x - 150, c.y - 62, 300, 124), tr + 0.24, tr + 0.4, 'plot', { pen: true, ez: ease.inOutQuad, width: 1.6 });
      Pl.add([pt(c.x + 150, c.y), pt(b.x, c.y), pt(b.x, b.y + BH / 2 + 10)], tr + 0.4, tr + 0.62, 'plot', { pen: true, ez: ease.inOutQuad, width: 2 });
      const [n1, n2] = r.notes ?? [];
      if (n1) Pl.note(n1, a.x + 16, c.y - 18, tr + 0.2, { size: 17, col: this.DIM });
      if (n2) Pl.note(n2, b.x - 16, c.y - 18, tr + 0.55, { size: 17, col: this.DIM, align: 'right' });
    }
    // camera: each box as it appears, the actions, then the whole; the exit dives into home
    this.homeI = clamp(Number(P_.home ?? 0), 0, n - 1);
    this.focus(this.ctx.start, 0, (y + this.ny) / 2 - 80, 1.0);
    // (the camera LEANS toward each box instead of centring it: the said row must stay in frame)
    this.nodes.forEach((nd, i) => this.focus(nd.t, nd.x * 0.1, this.ny - 70 + (i % 2 ? 12 : 0), 1.08 + 0.03 * (i % 2)));
    if (Number.isFinite(this.tX)) this.focus(this.tX - 0.05, this.linkMid(this.xLink).x * 0.1, this.ny - 50, 1.14);
    if (Number.isFinite(this.tCut)) this.focus(this.tCut - 0.05, this.linkMid(this.cutLink).x * 0.1, this.ny - 40, 1.14);
    if (Number.isFinite(this.tStrike)) this.focus(this.tStrike + 0.1, 0, this.ny - 40, 0.95);
    if (this.route) this.focus(this.route.t + 0.1, 0, this.ny + 80, 0.92);
    const hn = this.nodes[this.homeI]!;
    this.exitAt(this.route ? this.route.x : hn.x, this.route ? this.route.y : hn.y);
    // sound: a blip per box, the snip, zaps on the ✕ and the strikes, the pen on the route
    this.nodes.forEach((nd, i) => this.sound(nd.t + 0.1, 'ui_blip', -24, { pan: nd.x / 1200, rate: 1 + 0.06 * i }));
    if (Number.isFinite(this.tCut)) { this.sound(this.tCut, 'snip', -11, { pan: -0.25 }); this.sound(this.tCut + 0.03, 'spark_ignite', -19, { rate: 1.2 }); }
    if (Number.isFinite(this.tX)) { this.sound(this.tX, 'zap_slash', -14, { pan: -0.05 }); this.sound(this.tX + 0.1, 'zap_slash', -15, { pan: 0.05 }); }
    if (Number.isFinite(this.tStrike)) this.nodes.slice(this.strikeFrom).forEach((nd, k) => this.sound(this.tStrike + 0.2 * k, 'zap_slash', -15, { pan: nd.x / 1200 }));
    if (this.route) { this.sound(this.route.t, 'pen_line', -16); this.sound(this.route.t + 0.25, 'ui_blip', -21); this.sound(this.route.t + 0.4, 'pen_line', -17, { rate: 1.1 }); }
  }
  linkMid(i: number): P {
    const a = this.nodes[Math.min(i, this.nodes.length - 2)]!, b = this.nodes[Math.min(i + 1, this.nodes.length - 1)]!;
    return pt((a.x + b.x) / 2, a.y);
  }
  sink(t: number) { return Number.isFinite(this.tStrike) ? ease.inOutCubic(prog(t, this.tStrike + 0.25, this.tStrike + 0.7)) : 0; }

  override draw(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    const fg = this.FG;
    const sink = this.sink(t);
    const isOut = (i: number) => Number.isFinite(this.tStrike) && i >= this.strikeFrom;
    this.nodes.forEach((nd, i) => {
      const a0 = this.ap(t, nd.t, 0.25);
      if (a0 <= 0) return;
      const far = isOut(i) ? sink : 0;
      const y = nd.y + far * 40, al = a0 * (1 - 0.7 * far);
      const isHome = i === this.homeI && !this.route && t > this.t1 - 0.8;
      this.rect(ctx, c, nd.x - BW / 2, y - BH / 2, BW, BH, { fill: this.PANEL, a: 0.92 });
      this.rect(ctx, c, nd.x - BW / 2, y - BH / 2, BW, BH, { stroke: isHome ? this.ACC : fg, a: (isHome ? 0.95 : 0.45) * al, lw: 1 });
      setWorld(ctx, c, nd.x - BW / 2, y - BH / 2);
      ctx.strokeStyle = rgba(fg, 0.7 * al);
      ctx.lineWidth = 1 / c.z;
      ctx.beginPath();
      for (const [x, yy, sx, sy] of [[0, 0, -1, -1], [BW, 0, 1, -1], [0, BH, -1, 1], [BW, BH, 1, 1]] as const) {
        ctx.moveTo(x + sx * 6, yy); ctx.lineTo(x + sx * 18, yy);
        ctx.moveTo(x, yy + sy * 6); ctx.lineTo(x, yy + sy * 18);
      }
      ctx.stroke();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const lw = measure(nd.text, F.mono(500), 30) + 0.2 * 30 * nd.text.length;
      const fs = Math.min(30, (30 * (BW - 40)) / Math.max(1, lw));
      this.label(ctx, c, nd.text, nd.x, y + (nd.sub ? 0 : 10), fs, { col: fg, a: 0.92 * al, align: 'center' });
      if (nd.sub) this.text(ctx, c, nd.sub, nd.x, y + 38, 18, { fam: F.mono(400), col: this.DIM, a: 0.85 * al, align: 'center' });
      this.label(ctx, c, `0${i + 1}`, nd.x - BW / 2, y - BH / 2 - 12, 12, { col: this.ACC, a: 0.9 * al });
    });
    // links
    for (let i = 0; i + 1 < this.nodes.length; i++) {
      const a = this.nodes[i]!, b = this.nodes[i + 1]!;
      const t0 = Math.max(a.t, b.t) + 0.1;
      const la = prog(t, t0, t0 + 0.3, ease.outCubic);
      if (la <= 0) continue;
      const ya = a.y + (isOut(i) ? sink * 40 : 0), yb = b.y + (isOut(i + 1) ? sink * 40 : 0);
      const xa = a.x + BW / 2, xb = b.x - BW / 2;
      ctx.strokeStyle = rgba(fg, 0.75 * (1 - 0.7 * (isOut(i + 1) ? sink : 0)));
      ctx.lineWidth = 1.4;
      if (i === this.cutLink && t > this.tCut) {
        const age = t - this.tCut, mx = (xa + xb) / 2;
        const gap = 14 + 90 * clamp(1 - Math.exp(-age * 9) * Math.cos(age * 30) * 0.15, 0, 1.2);
        const p1 = w2s(c, xa, ya), m1 = w2s(c, mx - gap, ya + 26 * clamp(age * 3)), m2 = w2s(c, mx + gap, yb + 34 * clamp(age * 3)), p2 = w2s(c, xb, yb);
        ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(m1[0], m1[1]); ctx.moveTo(m2[0], m2[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke();
        continue;
      }
      const p0 = w2s(c, xa, ya), p1 = w2s(c, xa + (xb - xa) * la, ya + (yb - ya) * la);
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
      if (la >= 1) {
        const e = w2s(c, xb, yb);
        ctx.beginPath(); ctx.moveTo(e[0] - 11 * c.z, e[1] - 6 * c.z); ctx.lineTo(e[0], e[1]); ctx.lineTo(e[0] - 11 * c.z, e[1] + 6 * c.z); ctx.stroke();
      }
    }
    // the route box
    if (this.route && t > this.route.t + 0.25) {
      const r = this.route, k = prog(t, r.t + 0.25, r.t + 0.45);
      this.text(ctx, c, r.text, r.x, r.y + 14, 40, { fam: F.mono(500), col: mixCss(this.ACC, fg, prog(t, r.t + 0.45, r.t + 0.85), k), align: 'center' });
    }
  }
  override drawGL(t: number, c: Cam, out: THREE.WebGLRenderTarget) {
    const X = this.sparks; X.clear();
    const sink = this.sink(t);
    // packets: a steady stream along every drawn link, none leave after the cut
    if (this.P.flow !== false) for (let i = 0; i + 1 < this.nodes.length; i++) {
      const a = this.nodes[i]!, b = this.nodes[i + 1]!;
      const t0 = Math.max(a.t, b.t) + 0.45;
      if (t < t0) continue;
      const xa = a.x + BW / 2 + 5, xb = b.x - BW / 2 - 8, len = xb - xa;
      const out1 = Number.isFinite(this.tStrike) && i + 1 >= this.strikeFrom ? sink : 0;
      for (let k = 0; k < 6; k++) {
        const tb0 = t0 + k * 0.22, per = 1.32, nn = Math.floor((t - tb0) / per);
        if (nn < 0) continue;
        const tb = tb0 + nn * per;
        if (i === this.cutLink && tb > this.tCut) continue;
        if (i === this.xLink && tb > this.tX) continue;
        const s = (t - tb) * 520;
        if (s < 0 || s > len) continue;
        const [sx, sy] = w2s(c, xa + s, a.y + out1 * 40 * (s / len));
        const I = 1.6 * (1 - 0.7 * out1);
        X.seg2(sx - 9 * c.z, sy, sx, sy, 3 * c.z, [LIN.signal[0] * I, LIN.signal[1] * I, LIN.signal[2] * I], 0.9);
        X.seg2(sx, sy, sx + 0.01, sy, 5 * c.z, [LIN.ember[0] * 2 * I, LIN.ember[1] * 2 * I, LIN.ember[2] * 2 * I], 1);
      }
    }
    // the snip throws sparks
    if (Number.isFinite(this.tCut)) {
      const age = t - this.tCut - 0.04, p = this.linkMid(this.cutLink);
      if (age > 0 && age < 0.8) for (let i = 0; i < 70; i++) {
        const life = 0.3 + 0.45 * hash(i, 31);
        if (age > life) continue;
        const an = hash(i, 33) * TAU, sp = 120 + 520 * hash(i, 34) ** 2;
        const pos = (u: number) => w2s(c, p.x + Math.cos(an) * sp * u, p.y + Math.sin(an) * sp * u + 420 * u * u);
        const q1 = pos(age), q0 = pos(Math.max(0, age - 0.022)), k = 1 - age / life;
        X.seg2(q0[0], q0[1], q1[0], q1[1], 1.1 + k, [(LIN.signal[0] + k) * 2.2, (LIN.signal[1] + 0.6 * k * k) * 2.2, (LIN.signal[2] + 0.3 * k * k) * 2.2], Math.min(1, k * 1.5));
      }
    }
    if (X.count) X.render(this.ctx.renderer, out);
    void pulse;
  }
}
