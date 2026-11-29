// STACK — layers side by side as 3D slabs (the classic neural-network / architecture diagram).
// Each slab grows in on its word and glows while it is the active one; thin connector lines are drawn
// by the pen from slab to slab. Labels sit under each slab.
// params: { title?: 'CNN architecture', items: [{ text: 'Conv 3×3', at?: 'convolution', note?: '32 filters',
//             h?: 0.2..1 (slab height, default 1), d?: 0.05..1 (slab thickness, default 0.3) }, …] (2-8 items),
//           paper?: bool, caption?: bool }
import { Plate, F, ease, setWorld, rgba, mixCss, type Cam } from './_base';

interface Slab { text: string; note?: string; t: number; x: number; h: number; d: number }
const DX = 0.75, DY = -0.5; // the depth direction (screen px per unit of depth)

export default class Stack extends Plate {
  slabs: Slab[] = [];
  H0 = 430; fs = 26;
  override build() {
    const P = this.P;
    const raw = (P.items ?? []) as { text: string; at?: string; note?: string; h?: number; d?: number }[];
    if (raw.length < 2) throw new Error(`plate "${this.ctx.id}" (stack): params.items needs 2-8 items`);
    const n = raw.length;
    const total = 1500;
    let thick = raw.map((r) => 40 + 200 * Math.max(0.05, Math.min(1, r.d ?? 0.3)));
    // many slabs: shrink the depths so slabs + gaps of at least 90 px fit the width
    const room = total - 90 * (n - 1), sum = thick.reduce((a, b) => a + b, 0);
    if (sum > room) thick = thick.map((d) => (d * room) / sum);
    const gap = Math.max(40, (total - thick.reduce((a, b) => a + b, 0)) / Math.max(1, n - 1));
    let x = -total / 2 - 40;
    raw.forEach((r, i) => {
      this.slabs.push({ text: r.text, note: r.note, t: this.tAt(r.at, this.spread(n, i)) - 0.12, x, h: this.H0 * Math.max(0.15, Math.min(1, r.h ?? 1)), d: thick[i]! });
      x += thick[i]! + gap;
    });
    this.fs = Math.min(26, (gap + 60) / 6);
    this.slabs.forEach((s, i) => {
      if (!i) return;
      const a = this.slabs[i - 1]!;
      // connector from the previous slab's front-right edge centre to this slab's front-left edge centre
      this.penArrow({ x: a.x + 34 + a.d * DX + 8, y: (a.d * DY) / 2 }, { x: s.x - 8, y: 0 }, s.t - 0.2, 0.18, { kind: 'plot', width: 1.4 });
    });
    // sound: each slab lands with a small hit, the connector drawn into it
    this.slabs.forEach((s, i) => { if (i) this.sound(s.t - 0.2, 'pen_line', -24, { length: 0.2 }); this.sound(s.t, 'impact_small', -19, { pan: -0.5 + i / Math.max(1, n - 1), rate: 1.1 - 0.04 * i }); });
    // camera: onto each slab as it lands (close), then pull back to the whole network
    this.focus(this.ctx.start, this.slabs[0]!.x + 200, -40, 1.5);
    this.slabs.forEach((s) => this.focus(s.t, s.x + s.d * DX * 0.5 + 60, -20, n > 4 ? 1.45 : 1.25));
    const last = this.slabs[n - 1]!;
    this.focus(last.t + 1.0, 0, 30, 0.95);
    this.punchAt(last.t + 0.1);
  }
  override draw(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    const P = this.P;
    if (P.title && !this.titleInHead) this.label(ctx, c, String(P.title), -790, -380, 22, { col: this.ACC, a: this.ap(t, this.ctx.start + 0.1, 0.5) });
    const active = this.slabs.filter((s) => t >= s.t).pop();
    // draw back to front (left to right is fine: depth goes up-right)
    for (const s of this.slabs) {
      if (t < s.t) continue;
      const g = this.ap(t, s.t, 0.5);
      const h = s.h * g;
      const on = s === active;
      const depth = s.d;
      const x0 = s.x, y0 = -h / 2;
      const front = 34; // the front face is a thin board; the depth runs back up-right
      const ox = depth * DX, oy = depth * DY;
      const edge = on ? mixCss(this.FG, this.ACC, this.hot(t, s.t + 0.1, 1.2), 0.95) : rgba(this.FG, 0.75);
      const fillA = on ? 0.22 : 0.09;
      setWorld(ctx, c, 0, 0);
      ctx.lineWidth = 1.6 / c.z;
      ctx.strokeStyle = edge;
      // top face
      ctx.beginPath();
      ctx.moveTo(x0, y0); ctx.lineTo(x0 + ox, y0 + oy); ctx.lineTo(x0 + ox + front, y0 + oy); ctx.lineTo(x0 + front, y0); ctx.closePath();
      ctx.fillStyle = rgba(on ? this.ACC : this.FG, fillA * 1.3); ctx.fill(); ctx.stroke();
      // side face (the long one, going back)
      ctx.beginPath();
      ctx.moveTo(x0 + front, y0); ctx.lineTo(x0 + front + ox, y0 + oy); ctx.lineTo(x0 + front + ox, y0 + oy + h); ctx.lineTo(x0 + front, y0 + h); ctx.closePath();
      ctx.fillStyle = rgba(on ? this.ACC : this.FG, fillA * 0.7); ctx.fill(); ctx.stroke();
      // front face
      ctx.beginPath();
      ctx.rect(x0, y0, front, h);
      ctx.fillStyle = rgba(on ? this.ACC : this.FG, fillA * 1.8); ctx.fill(); ctx.stroke();
      // feature-map texture on the side face: faint grid lines
      ctx.strokeStyle = rgba(on ? this.ACC : this.FG, 0.18 * g);
      ctx.lineWidth = 1 / c.z;
      const rows = Math.max(2, Math.round(h / 40));
      for (let r = 1; r < rows; r++) { const yy = y0 + (h * r) / rows; ctx.beginPath(); ctx.moveTo(x0 + front, yy); ctx.lineTo(x0 + front + ox, yy + oy); ctx.stroke(); }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      // labels
      const k = this.ap(t, s.t + 0.2, 0.4);
      const cx = x0 + (front + ox) / 2;
      this.text(ctx, c, s.text, cx, this.H0 / 2 + 70, this.fs, { fam: F.mono(500), col: this.hotCol(t, s.t + 0.1, this.FG, k), align: 'center' });
      if (s.note) this.text(ctx, c, s.note, cx, this.H0 / 2 + 70 + this.fs * 1.4, this.fs * 0.75, { fam: F.mono(400), col: this.DIM, a: k, align: 'center' });
    }
  }
}
