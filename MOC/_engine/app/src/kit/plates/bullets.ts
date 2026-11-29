// BULLETS — a heading and a list; each item slides in on its word, numbered 01, 02 …, with an accent
// tick drawn by the pen. The newest item is hot (accent), older ones settle to white.
// params: { title?: 'What a CNN does', items: [{ text: 'Finds edges', at?: 'edges', note?: 'layer 1' }, …] (2-6 items),
//           paper?: bool, caption?: bool }
import { Plate, F, ease, type Cam } from './_base';
import { measure } from '../../engine/type';

interface Item { text: string; note?: string; t: number; y: number }

export default class Bullets extends Plate {
  override headDefault = 'none' as const;
  items: Item[] = [];
  size = 60; tTitle = 0;
  override build() {
    const P = this.P;
    const raw = (P.items ?? []) as { text: string; at?: string; note?: string }[];
    if (!raw.length) throw new Error(`plate "${this.ctx.id}" (bullets): params.items is required`);
    const n = raw.length;
    const top = P.title ? -230 : -300, bottom = 300;
    const step = Math.min(150, (bottom - top) / n);
    this.size = Math.min(64, step * 0.48);
    const fam = F.archivo(100, 700);
    const widest = Math.max(...raw.map((r) => measure(r.text, fam, this.size)));
    if (widest > 1350) this.size *= 1350 / widest;
    raw.forEach((r, i) => this.items.push({ text: r.text, note: r.note, t: this.tAt(r.at, this.spread(n, i)) - 0.1, y: top + step * (i + 0.65) }));
    this.tTitle = this.ctx.start + 0.1;
    for (const it of this.items) this.plot.add([{ x: -760, y: it.y + 14 }, { x: -700, y: it.y + 14 }], it.t, it.t + 0.18, 'signal', { pen: true, width: 4, ez: ease.inOutCubic });
    // sound: the pen ticks each item's dash, a soft key run as its text lands
    this.items.forEach((it, i) => { this.sound(it.t, 'pen_tick', -17, { pan: -0.3, rate: 1 + 0.04 * i }); this.soundType(it.t + 0.05, it.t + 0.35, 'key_click', -30, 0, 0.07); });
    // camera: onto each item as it lands, then the whole list
    this.focus(this.ctx.start, -300, P.title ? -300 : -150, 1.3);
    this.items.forEach((it, i) => this.focus(it.t, -200 + (i % 2) * 60, it.y, 1.3));
    const last = this.items[this.items.length - 1]!;
    this.focus(last.t + 0.9, 0, 0, 1.0);
  }
  override draw(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    const P = this.P;
    if (P.title) {
      const s = String(P.title);
      this.text(ctx, c, this.typed(s, t, this.tTitle, this.tTitle + 0.02 * s.length + 0.2), -780, -330, 68, { fam: F.archivo(100, 800) });
      const k = this.ap(t, this.tTitle + 0.1, 0.6);
      this.rect(ctx, c, -780, -305, 1560 * k, 2, { fill: this.DIM, a: 0.6 });
    }
    const newest = this.items.filter((i) => t >= i.t).pop();
    this.items.forEach((it, i) => {
      const k = this.ap(t, it.t, 0.45);
      if (k <= 0) return;
      const x = -680 + (1 - k) * -60;
      this.label(ctx, c, String(i + 1).padStart(2, '0'), -820, it.y + 4, 18, { col: this.ACC, a: k });
      const col = it === newest ? this.hotCol(t, it.t + 0.1, this.FG, k) : this.hotCol(t, it.t + 0.1, this.FG, k * 0.85);
      this.text(ctx, c, it.text, x, it.y + this.size * 0.36, this.size, { fam: F.archivo(100, 700), col });
      if (it.note) this.text(ctx, c, it.note, x + measure(it.text, F.archivo(100, 700), this.size) + 28, it.y + this.size * 0.36, Math.max(18, this.size * 0.36), { fam: F.mono(400), col: this.DIM, a: this.ap(t, it.t + 0.3, 0.4) });
    });
  }
}
