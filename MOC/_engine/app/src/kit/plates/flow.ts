// FLOW — a process: boxes left to right joined by arrows. Each box is drawn by the pen on its word,
// its name types in, the arrow into it is drawn just before. The camera follows the active box and
// pulls back to show the whole chain after the last one.
// params: { title?: 'How data flows', items: [{ text: 'Image', at?: 'image', note?: '28×28 pixels' }, …] (2-6 items),
//           paper?: bool, caption?: bool }
import { Plate, F, ease, type Cam } from './_base';
import { measure } from '../../engine/type';

interface Box { text: string; note?: string; t: number; x: number; y: number; w: number; h: number }

export default class Flow extends Plate {
  boxes: Box[] = [];
  fs = 40;
  override build() {
    const P = this.P;
    const raw = (P.items ?? []) as { text: string; at?: string; note?: string }[];
    if (raw.length < 2) throw new Error(`plate "${this.ctx.id}" (flow): params.items needs 2-6 items`);
    const n = raw.length;
    const gap = n > 4 ? 70 : 100;
    const bw = Math.min(360, (1640 - gap * (n - 1)) / n), bh = 150;
    const fam = F.mono(500);
    const widest = Math.max(...raw.map((r) => measure(r.text, fam, 40)));
    this.fs = Math.min(40, (40 * (bw - 36)) / widest);
    const x0 = -(n * bw + (n - 1) * gap) / 2, y = -40;
    raw.forEach((r, i) => this.boxes.push({ text: r.text, note: r.note, t: this.tAt(r.at, this.spread(n, i)) - 0.12, x: x0 + i * (bw + gap), y, w: bw, h: bh }));
    this.boxes.forEach((b, i) => {
      this.penRect(b.x, b.y, b.w, b.h, b.t, b.t + 0.3, { kind: 'plot', width: 1.8 });
      if (i > 0) {
        const a = this.boxes[i - 1]!;
        this.penArrow({ x: a.x + a.w + 10, y: a.y + a.h / 2 }, { x: b.x - 10, y: b.y + b.h / 2 }, b.t - 0.22, 0.2, { kind: 'ink' });
      }
    });
    // sound: the pen draws each box, a blip as its label appears
    this.boxes.forEach((b, i) => { this.sound(b.t, 'pen_line', -21, { length: 0.3, pan: -0.5 + i / Math.max(1, n - 1) }); this.sound(b.t + 0.3, 'ui_blip', -24, { rate: 0.95 + 0.05 * i }); });
    // camera: onto each box as the pen draws it, then pull back to the whole chain
    this.focus(this.ctx.start, this.boxes[0]!.x + this.boxes[0]!.w / 2, 40, 1.5);
    this.boxes.forEach((b) => this.focus(b.t - 0.05, b.x + b.w / 2 - 40, 40, n > 3 ? 1.5 : 1.3));
    const last = this.boxes[n - 1]!;
    this.focus(last.t + 1.0, 0, 30, 1.0);
  }
  override draw(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    const P = this.P;
    if (P.title && !this.titleInHead) {
      const k = this.ap(t, this.ctx.start + 0.1, 0.5);
      this.label(ctx, c, String(P.title), this.boxes[0]!.x, -250, 22, { col: this.ACC, a: k });
    }
    const active = this.boxes.filter((b) => t >= b.t).pop();
    this.boxes.forEach((b, i) => {
      if (t < b.t) return;
      const k = this.ap(t, b.t + 0.15, 0.4);
      const on = b === active;
      this.rect(ctx, c, b.x, b.y, b.w, b.h, { fill: this.PANEL, a: 0.75 * k });
      if (on) this.rect(ctx, c, b.x, b.y + b.h - 6, b.w * k, 6, { fill: this.ACC, a: 0.9 });
      this.label(ctx, c, String(i + 1).padStart(2, '0'), b.x + 12, b.y - 14, 14, { col: on ? this.ACC : this.DIM, a: k });
      const s = this.typed(b.text, t, b.t + 0.1, b.t + 0.1 + 0.03 * b.text.length + 0.15);
      this.text(ctx, c, s, b.x + b.w / 2 - measure(b.text, F.mono(500), this.fs) / 2, b.y + b.h / 2 + this.fs * 0.35, this.fs, { fam: F.mono(500), col: this.FG });
      if (b.note) this.text(ctx, c, b.note, b.x + b.w / 2, b.y + b.h + 44, 20, { fam: F.mono(400), col: this.DIM, a: this.ap(t, b.t + 0.4, 0.4), align: 'center' });
    });
  }
}
