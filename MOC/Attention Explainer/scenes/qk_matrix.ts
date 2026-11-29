// QK_MATRIX — a labeled N×N self-attention matrix: rows = query words, columns = key words, each cell
// shaded + numbered by its attention weight. Camera opens on the whole grid, then dives and punches on
// the highlighted (query, key) pair when `revealAt` is said, then pulls back.
// params: { title?: 'Q · K MATRIX', words: string[] (3-6, used for BOTH rows and columns),
//           values: number[][] (same length as words, each cell 0..1), highlightRow?: number (default: the max cell's row),
//           highlightCol?: number (default: the max cell's col), revealAt?: word }
import { Plate, F, rgba, mixCss, setWorld, type Cam } from '@kit/plates/_base';

interface Cell { r: number; c: number; x: number; y: number; v: number }

export default class QkMatrix extends Plate {
  cells: Cell[] = [];
  labels: string[] = [];
  cs = 100;
  x0 = 0; y0 = 0;
  hr = 0; hc = 0;
  tReveal = 0;
  override build() {
    const P = this.P;
    this.labels = (P.words ?? []) as string[];
    const vals = (P.values ?? []) as number[][];
    const n = this.labels.length;
    if (n < 2 || vals.length !== n) throw new Error(`plate "${this.ctx.id}" (qk_matrix): words and values must be the same length (2-6)`);
    this.cs = Math.min(100, 500 / n);
    const area = this.cs * n;
    this.x0 = -area / 2 + 70;
    this.y0 = -area / 2 + 20;
    let mr = 0, mc = 0, mv = -1;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const v = vals[r]![c]!;
      this.cells.push({ r, c, x: this.x0 + c * this.cs, y: this.y0 + r * this.cs, v });
      if (v > mv) { mv = v; mr = r; mc = c; }
    }
    this.hr = P.highlightRow ?? mr;
    this.hc = P.highlightCol ?? mc;
    this.tReveal = P.revealAt !== undefined ? this.word(P.revealAt).start : this.ctx.start + 1.6;
    const cx = this.x0 + area / 2, cy = this.y0 + area / 2;
    const hx = this.x0 + this.hc * this.cs + this.cs / 2, hy = this.y0 + this.hr * this.cs + this.cs / 2;
    this.focus(this.ctx.start, cx, cy, 1.0);
    this.focus(this.tReveal - 0.1, hx, hy, 1.85);
    this.punchAt(this.tReveal);
    this.focus(this.tReveal + 1.1, cx, cy, 1.0);
  }
  override draw(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    const P = this.P, n = this.labels.length, cs = this.cs;
    const area = n * cs;
    if (P.title && !this.titleInHead) this.label(ctx, c, String(P.title), this.x0 + area / 2, this.y0 - 70, 22, { col: this.ACC, a: this.ap(t, this.ctx.start + 0.1, 0.5) });
    const hotA = this.hot(t, this.tReveal);
    setWorld(ctx, c, 0, 0);
    ctx.font = `600 16px "${F.mono(600)}"`;
    ctx.textAlign = 'center';
    for (let q = 0; q < n; q++) {
      const k = this.ap(t, this.ctx.start + 0.05 * q, 0.4);
      ctx.fillStyle = q === this.hc ? rgba(this.ACC, k) : rgba(this.DIM, k);
      ctx.fillText(this.labels[q]!, this.x0 + (q + 0.5) * cs, this.y0 - 14);
    }
    ctx.textAlign = 'right';
    for (let r = 0; r < n; r++) {
      const k = this.ap(t, this.ctx.start + 0.05 * r, 0.4);
      ctx.fillStyle = r === this.hr ? rgba(this.ACC, k) : rgba(this.DIM, k);
      ctx.fillText(this.labels[r]!, this.x0 - 14, this.y0 + (r + 0.68) * cs);
    }
    ctx.textAlign = 'center';
    for (const cell of this.cells) {
      const k = this.ap(t, this.ctx.start + 0.03 * (cell.r + cell.c), 0.4);
      if (k <= 0) continue;
      const isHot = cell.r === this.hr && cell.c === this.hc;
      ctx.fillStyle = mixCss(this.paper ? 'bone' : 'ink2', this.ACC, Math.pow(cell.v, 0.7), k);
      ctx.fillRect(cell.x + 2, cell.y + 2, cs - 4, cs - 4);
      ctx.strokeStyle = isHot ? rgba(this.ACC, k * (0.4 + 0.6 * hotA)) : rgba(this.DIM, 0.35 * k);
      ctx.lineWidth = (isHot ? 1 + 2 * hotA : 1) / c.z;
      ctx.strokeRect(cell.x, cell.y, cs, cs);
      ctx.font = `${Math.round(cs * 0.28)}px "${F.mono(500)}"`;
      ctx.fillStyle = rgba(cell.v > 0.35 ? this.FG : this.DIM, 1);
      ctx.globalAlpha = k;
      ctx.fillText(cell.v.toFixed(2), cell.x + cs / 2, cell.y + cs / 2 + cs * 0.1);
      ctx.globalAlpha = 1;
    }
    ctx.textAlign = 'left';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
}
