// CHART — a bar or line chart. The pen draws the axes, then each bar grows (or the line is drawn
// through each point) on its word; values count up above the bars.
// params: { title?: 'Accuracy by model', kind?: 'bar' | 'line' (default 'bar'),
//           items: [{ label: '2012', value: 84, at?: 'AlexNet' }, …] (2-10 items),
//           unit?: '%', max?: number (default: largest value), decimals?: 0, highlight?: index of the bar to keep hot,
//           paper?: bool, caption?: bool }
import { Plate, F, ease, setWorld, rgba, clamp, type Cam } from './_base';

interface Pt { label: string; value: number; t: number; x: number }
const X0 = -700, X1 = 760, Y0 = 230, Y1 = -300; // plot area (y up = negative)

export default class Chart extends Plate {
  pts: Pt[] = [];
  max = 1; bw = 80; line = false;
  override build() {
    const P = this.P;
    const raw = (P.items ?? []) as { label: string; value: number; at?: string }[];
    if (raw.length < 2) throw new Error(`plate "${this.ctx.id}" (chart): params.items needs 2-10 items`);
    this.line = P.kind === 'line';
    this.max = Number(P.max ?? Math.max(...raw.map((r) => r.value))) || 1;
    const n = raw.length, step = (X1 - X0) / n;
    this.bw = Math.min(140, step * 0.62);
    const t0 = this.ctx.start + 0.15;
    raw.forEach((r, i) => this.pts.push({ label: r.label, value: Number(r.value), t: this.tAt(r.at, this.spread(n, i) + 0.6), x: X0 + step * (i + 0.5) }));
    // axes by the pen
    this.plot.add([{ x: X0 - 20, y: Y1 - 20 }, { x: X0 - 20, y: Y0 }, { x: X1 + 10, y: Y0 }], t0, t0 + 0.6, 'plot', { pen: true, width: 1.8, ez: ease.inOutCubic });
    for (let g = 1; g <= 4; g++) {
      const y = Y0 + ((Y1 - Y0) * g) / 4;
      this.plot.add([{ x: X0 - 20, y }, { x: X1 + 10, y }], t0 + 0.3 + g * 0.06, t0 + 0.7 + g * 0.06, 'cons', { width: 1, dash: 8, alpha: 0.6 });
    }
    if (this.line) {
      this.pts.forEach((p, i) => {
        if (!i) return;
        const a = this.pts[i - 1]!;
        this.plot.add([{ x: a.x, y: this.yOf(a.value) }, { x: p.x, y: this.yOf(p.value) }], p.t - 0.25, p.t, 'signal', { pen: true, width: 4, ez: ease.inOutCubic });
      });
    }
    // sound: the pen draws the axes, a blip as each bar/point arrives, a hit on the highlight
    this.sound(t0, 'pen_line', -20, { length: 0.6 });
    this.pts.forEach((p, i) => this.sound(p.t, 'ui_blip', -22, { pan: -0.6 + (1.2 * i) / Math.max(1, n - 1), rate: 0.9 + (0.25 * p.value) / this.max }));
    // camera: along the axis as the bars grow, then onto the highlighted (or tallest) bar
    this.focus(this.ctx.start, X0 + 200, 0, 1.3);
    this.focus(this.ctx.start + 0.8, 0, -20, 1.0);
    const hi = P.highlight !== undefined ? this.pts[Number(P.highlight)] : this.pts.reduce((a, b) => (b.value > a.value ? b : a));
    if (hi) {
      this.focus(hi.t - 0.05, hi.x, (this.yOf(hi.value) + Y0) / 2, 1.6);
      this.focus(hi.t + 1.6, 0, -20, 1.0);
      this.punchAt(hi.t + 0.3);
      this.sound(hi.t + 0.3, 'impact_small', -15);
    }
  }
  yOf(v: number) { return Y0 + (Y1 - Y0) * clamp(v / this.max, 0, 1.1); }
  override draw(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    const P = this.P, dec = Number(P.decimals ?? 0), unit = String(P.unit ?? '');
    if (P.title && !this.titleInHead) this.label(ctx, c, String(P.title), X0 - 20, Y1 - 60, 22, { col: this.ACC, a: this.ap(t, this.ctx.start + 0.1, 0.5) });
    // y ticks
    for (let g = 0; g <= 4; g++) this.text(ctx, c, ((this.max * g) / 4).toFixed(dec) + unit, X0 - 36, Y0 + ((Y1 - Y0) * g) / 4 + 6, 16, { fam: F.mono(400), col: this.DIM, a: this.ap(t, this.ctx.start + 0.4, 0.5), align: 'right' });
    const newest = this.pts.filter((p) => t >= p.t - 0.25).pop();
    this.pts.forEach((p, i) => {
      const g = ease.outExpo(clamp((t - (p.t - 0.25)) / 0.6));
      const la = this.ap(t, this.ctx.start + 0.5 + i * 0.05, 0.4);
      this.text(ctx, c, p.label, p.x, Y0 + 40, 20, { fam: F.mono(500), col: this.FG, a: la * 0.85, align: 'center' });
      if (g <= 0) return;
      const v = p.value * g, y = this.yOf(v);
      const hot = p === newest || P.highlight === i;
      if (!this.line) {
        setWorld(ctx, c, 0, 0);
        ctx.fillStyle = hot ? rgba(this.ACC, 0.9) : rgba(this.FG, 0.55);
        ctx.fillRect(p.x - this.bw / 2, y, this.bw, Y0 - y);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      } else {
        setWorld(ctx, c, 0, 0);
        ctx.fillStyle = rgba(hot ? this.ACC : this.FG, g);
        ctx.beginPath(); ctx.arc(p.x, this.yOf(p.value), 9, 0, Math.PI * 2); ctx.fill();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
      this.text(ctx, c, v.toFixed(dec) + unit, p.x, (this.line ? this.yOf(p.value) : y) - 22, 30, { fam: F.archivo(100, 700), col: hot ? this.ACC : this.FG, a: g, align: 'center' });
    });
  }
}
