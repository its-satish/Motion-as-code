// GRID — an image as a grid of numbers, with an optional filter window sliding over it and the output
// (feature map) filling in cell by cell. Made for convolution / pooling / "pixels are numbers" moments.
//   1. the cells pop in as shaded pixels;  2. on `numbersAt` each cell shows its value (0-255);
//   3. on `slideAt` the window (accent) slides across, each step writes one output cell (until `slideEnd`).
// params: { title?: 'A 3×3 filter slides', image?: 'digit' | 'edge' | 'checker' | 'gradient' | 'random' (default 'digit'),
//           values?: number[][] (your own grid, 0..1), mode?: 'conv' | 'pool' (default 'conv'),
//           kernel?: number[][] (default vertical-edge 3×3), numbersAt?: word, slideAt?: word, slideEnd?: word,
//           labelIn?: 'INPUT', labelOut?: 'FEATURE MAP', paper?: bool, caption?: bool }
import { Plate, F, ease, clamp, setWorld, rgba, mixCss, type Cam } from './_base';
import { hash, lerp } from '../../engine/util';

const DIGIT7 = [
  '........',
  '.######.',
  '.....##.',
  '....##..',
  '...##...',
  '...##...',
  '..##....',
  '........',
];

function makeImage(kind: string, n: number): number[][] {
  const g: number[][] = [];
  for (let r = 0; r < n; r++) {
    const row: number[] = [];
    for (let c = 0; c < n; c++) {
      let v = 0;
      if (kind === 'digit') v = DIGIT7[Math.floor((r * 8) / n)]![Math.floor((c * 8) / n)] === '#' ? 0.78 + 0.2 * hash(r, c, 3) : 0.04 * hash(r, c, 4);
      else if (kind === 'edge') v = c < n / 2 ? 0.1 : 0.9;
      else if (kind === 'checker') v = (Math.floor(r / 2) + Math.floor(c / 2)) % 2 ? 0.9 : 0.1;
      else if (kind === 'gradient') v = c / (n - 1);
      else v = hash(r, c, 9);
      row.push(Math.max(0, Math.min(1, v)));
    }
    g.push(row);
  }
  return g;
}

export default class Grid extends Plate {
  img: number[][] = [];
  out: number[][] = [];
  n = 8; k = 3; stride = 1; on = 0; cell = 60;
  inX = 0; outX = 0; y0 = 0;
  tNum = Infinity; tS = Infinity; tE = Infinity; tIn = 0;
  slide = false;
  override build() {
    const P = this.P;
    this.img = Array.isArray(P.values) ? (P.values as number[][]).map((r) => r.map((v) => (v > 1 ? v / 255 : v))) : makeImage(P.image ?? 'digit', 8);
    this.n = this.img.length;
    const pool = P.mode === 'pool';
    const kern: number[][] = pool ? [[1, 1], [1, 1]] : (P.kernel ?? [[1, 0, -1], [1, 0, -1], [1, 0, -1]]);
    this.k = kern.length;
    this.stride = pool ? 2 : 1;
    this.on = Math.floor((this.n - this.k) / this.stride) + 1;
    // the output
    let mx = 1e-6;
    for (let r = 0; r < this.on; r++) {
      const row: number[] = [];
      for (let c = 0; c < this.on; c++) {
        let s = pool ? -1e9 : 0;
        for (let i = 0; i < this.k; i++) for (let j = 0; j < this.k; j++) {
          const v = this.img[r * this.stride + i]![c * this.stride + j]!;
          s = pool ? Math.max(s, v) : s + v * kern[i]![j]!;
        }
        if (!pool) s = Math.max(0, s); // ReLU
        mx = Math.max(mx, s);
        row.push(s);
      }
      this.out.push(row);
    }
    this.out = this.out.map((r) => r.map((v) => v / mx));
    this.slide = P.slideAt !== undefined;
    this.tIn = this.ctx.start + 0.15;
    this.tNum = P.numbersAt !== undefined ? this.word(P.numbersAt).start : Infinity;
    if (this.slide) {
      this.tS = this.word(P.slideAt).start;
      this.tE = P.slideEnd !== undefined ? this.word(P.slideEnd).end : Math.min(this.ctx.end - 0.8, this.tS + 4.5);
      if (this.tE < this.tS + 1) this.tE = this.tS + 1;
    }
    const area = this.slide ? 600 : 640;
    this.cell = area / this.n;
    this.inX = this.slide ? -720 : -area / 2;
    this.outX = 180;
    this.y0 = -area / 2 - 30;
    // sound: the grid blips in, a tick run as the numbers appear, the window scanning, a hit when it finishes
    this.sound(this.tIn, 'ui_blip', -23);
    if (Number.isFinite(this.tNum)) this.soundType(this.tNum, this.tNum + 0.5, 'ui_tick', -28, -0.3, 0.04);
    if (this.slide) {
      this.sound(this.tS, 'scan_sweep', -21, { length: this.tE - this.tS });
      this.soundType(this.tS, this.tE, 'ui_tick', -31, 0.3, Math.max(0.06, (this.tE - this.tS) / Math.max(1, this.on * this.on)));
      this.sound(this.tE, 'impact_small', -15);
    }
    // camera beats: the input; a dive into the numbers; the window; the output filling; the whole
    const icx = this.inX + area / 2, icy = this.y0 + area / 2;
    this.focus(this.ctx.start, icx, icy, this.slide ? 1.25 : 1.05);
    if (Number.isFinite(this.tNum)) {
      this.focus(this.tNum - 0.05, this.inX + area * 0.3, this.y0 + area * 0.3, 2.0);
      this.focus(this.tNum + 1.3, icx, icy, 1.0);
    }
    if (this.slide) {
      const ocs = Math.min(this.cell * 1.15, 560 / this.on);
      this.focus(this.tS - 0.05, this.inX + this.k * this.cell, this.y0 + this.k * this.cell * 0.8, 1.6);
      this.focus(this.tS + (this.tE - this.tS) * 0.3, (this.inX + this.outX + this.on * ocs) / 2, icy, 0.98);
      this.focus(this.tS + (this.tE - this.tS) * 0.62, this.outX + (this.on * ocs) / 2, icy, 1.35);
      this.focus(this.tE + 0.1, (this.inX + this.outX + this.on * ocs) / 2, icy, 1.0);
      this.punchAt(this.tE);
    }
  }
  /** Window position (in output cells, fractional while moving) at t. */
  pos(t: number) {
    const P = this.on * this.on;
    const u = clamp((t - this.tS) / (this.tE - this.tS)) * P;
    const i = Math.min(P - 1, Math.floor(u)), f = ease.outExpo(clamp((u - i) * 2.5));
    const a = { r: Math.floor(i / this.on), c: i % this.on };
    const j = Math.min(P - 1, i + 1);
    const b = { r: Math.floor(j / this.on), c: j % this.on };
    const wrap = b.r !== a.r;
    return { r: wrap ? a.r + (f > 0.5 ? 1 : 0) : a.r, c: wrap ? (f > 0.5 ? b.c : a.c) : lerp(a.c, b.c, f), done: Math.floor(u) };
  }
  override draw(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    const P = this.P, n = this.n, cs = this.cell;
    if (P.title && !this.titleInHead) this.label(ctx, c, String(P.title), this.inX, this.y0 - 70, 22, { col: this.ACC, a: this.ap(t, this.ctx.start + 0.1, 0.5) });
    this.label(ctx, c, P.labelIn ?? `INPUT ${n}×${n}`, this.inX, this.y0 - 20, 16, { a: this.ap(t, this.tIn, 0.4) });
    const num = this.ap(t, this.tNum, 0.5);
    setWorld(ctx, c, 0, 0);
    for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) {
      const k = this.ap(t, this.tIn + 0.012 * (r + q), 0.4);
      if (k <= 0) continue;
      const v = this.img[r]![q]!;
      const x = this.inX + q * cs, y = this.y0 + r * cs;
      const g = Math.round(lerp(14, 236, v));
      ctx.fillStyle = `rgba(${g},${g},${Math.round(g * 0.97)},${k * (1 - 0.55 * num)})`;
      ctx.fillRect(x + 1, y + 1, cs - 2, cs - 2);
      ctx.strokeStyle = rgba(this.DIM, 0.35 * k);
      ctx.lineWidth = 1 / c.z;
      ctx.strokeRect(x, y, cs, cs);
    }
    if (num > 0) {
      ctx.font = `${Math.round(cs * 0.3)}px "${F.mono(500)}"`;
      ctx.textAlign = 'center';
      for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) {
        const v = this.img[r]![q]!;
        ctx.fillStyle = rgba(v > 0.5 ? this.FG : this.DIM, num * (v > 0.5 ? 1 : 0.8));
        ctx.fillText(String(Math.round(v * 255)), this.inX + (q + 0.5) * cs, this.y0 + (r + 0.62) * cs);
      }
      ctx.textAlign = 'left';
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!this.slide || t < this.tS - 0.4) return;
    // output grid
    const on = this.on, ocs = Math.min(cs * 1.15, 560 / on);
    const oy = this.y0 + (n * cs - on * ocs) / 2;
    const ka = this.ap(t, this.tS - 0.4, 0.4);
    this.label(ctx, c, P.labelOut ?? (P.mode === 'pool' ? `MAX POOL ${on}×${on}` : `FEATURE MAP ${on}×${on}`), this.outX, oy - 20, 16, { a: ka, col: this.ACC });
    const p = this.pos(t);
    setWorld(ctx, c, 0, 0);
    for (let r = 0; r < on; r++) for (let q = 0; q < on; q++) {
      const idx = r * on + q;
      const x = this.outX + q * ocs, y = oy + r * ocs;
      ctx.strokeStyle = rgba(this.DIM, 0.3 * ka);
      ctx.lineWidth = 1 / c.z;
      ctx.strokeRect(x, y, ocs, ocs);
      if (idx < p.done || t >= this.tE) {
        const v = this.out[r]![q]!;
        const fresh = idx === p.done - 1 && t < this.tE ? 1 : 0;
        ctx.fillStyle = fresh ? rgba(this.ACC, 0.9) : mixCss(this.paper ? 'bone' : 'ink2', this.ACC, Math.pow(v, 0.8), 0.25 + 0.75 * v);
        ctx.fillRect(x + 1, y + 1, ocs - 2, ocs - 2);
      }
    }
    // the window + its link to the output cell
    if (t < this.tE + 0.6) {
      const wa = 1 - clamp((t - this.tE) / 0.6);
      const wx = this.inX + p.c * this.stride * cs, wy = this.y0 + p.r * this.stride * cs, ws = this.k * cs;
      ctx.fillStyle = rgba(this.ACC, 0.12 * wa);
      ctx.fillRect(wx, wy, ws, ws);
      ctx.strokeStyle = rgba(this.ACC, wa);
      ctx.lineWidth = 3.5 / c.z;
      ctx.strokeRect(wx, wy, ws, ws);
      const ox = this.outX + (p.c + 0.5) * ocs, oyy = oy + (p.r + 0.5) * ocs;
      ctx.strokeStyle = rgba(this.ACC, 0.55 * wa);
      ctx.lineWidth = 1.5 / c.z;
      ctx.beginPath();
      ctx.moveTo(wx + ws, wy); ctx.lineTo(ox, oyy);
      ctx.moveTo(wx + ws, wy + ws); ctx.lineTo(ox, oyy);
      ctx.stroke();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  override post(t: number) {
    const tick = this.slide && t > this.tS && t < this.tE ? 0.004 : 0;
    return { zoom: 1 + tick };
  }
}
