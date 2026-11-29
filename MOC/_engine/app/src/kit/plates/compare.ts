// COMPARE — two columns side by side (before / after, A vs B). A divider is drawn by the pen, each
// column's heading slams in, and every item appears on its word. The camera leans toward the side
// being talked about.
// params: { left: { title: 'Normal network', items: [{ text: 'Every pixel to every neuron', at?: 'every' }, …] },
//           right: { title: 'CNN', items: [{ text: 'Small shared filters', at?: 'filters' }, …] },
//           vs?: 'VS' (text in the middle, '' for none), leftAt?: word, rightAt?: word, winner?: 'left' | 'right',
//           paper?: bool, caption?: bool }
import { Plate, F, ease, type Cam } from './_base';
import { measure } from '../../engine/type';

interface Col { title: string; t: number; items: { text: string; t: number }[]; x: number }

export default class Compare extends Plate {
  cols: Col[] = [];
  fs = 44;
  override build() {
    const P = this.P;
    if (!P.left || !P.right) throw new Error(`plate "${this.ctx.id}" (compare): params.left and params.right are required`);
    const all = [...(P.left.items ?? []), ...(P.right.items ?? [])];
    const n = all.length;
    let k = 0;
    const tl = this.tAt(P.leftAt, this.ctx.start + 0.15);
    const tr = this.tAt(P.rightAt, tl + Math.max(0.6, (this.ctx.end - tl) * 0.45));
    const col = (side: any, x: number, tTitle: number): Col => ({
      title: String(side.title ?? ''), t: tTitle, x,
      items: ((side.items ?? []) as { text: string; at?: string }[]).map((it) => ({ text: it.text, t: this.tAt(it.at, Math.max(tTitle + 0.3, this.spread(n, k++))) - 0.1 })),
    });
    this.cols = [col(P.left, -820, tl), col(P.right, 80, tr)];
    const widest = Math.max(1, ...all.map((it: any) => measure(String(it.text), F.archivo(100, 600), 44)));
    this.fs = Math.min(44, (44 * 700) / widest);
    this.plot.add([{ x: 0, y: -360 }, { x: 0, y: 300 }], this.ctx.start + 0.1, this.ctx.start + 0.6, 'cons', { pen: true, width: 1.4, ez: ease.inOutCubic });
    // sound: the divider drawn, a tick per item (left panned left, right panned right), a hit when the right side arrives
    this.sound(this.ctx.start + 0.1, 'pen_line', -22, { length: 0.5 });
    this.cols.forEach((cl, s) => cl.items.forEach((it) => this.sound(it.t, 'ui_tick', -23, { pan: s ? 0.4 : -0.4 })));
    this.sound(tr, 'whoosh_fast', -19, { pan: 0.3 });
    this.sound(tr + 0.02, 'impact_small', -16, { pan: 0.3 });
    // camera: onto the left column, its items, then across to the right, then both
    this.focus(this.ctx.start, -470, -60, 1.3);
    this.cols[0]!.items.forEach((it, i) => this.focus(it.t, -460, -150 + i * this.fs * 2.0, 1.25));
    this.focus(tr - 0.05, 430, -60, 1.3);
    this.cols[1]!.items.forEach((it, i) => this.focus(it.t, 440, -150 + i * this.fs * 2.0, 1.25));
    const lastT = Math.max(tr, ...this.cols[1]!.items.map((it) => it.t));
    this.focus(lastT + 1.2, 0, -40, 1.0);
    this.punchAt(tr);
  }
  override draw(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    const P = this.P;
    const vs = P.vs ?? 'VS';
    if (vs) this.text(ctx, c, String(vs), 0, this.head === 'none' ? -380 : 30, 22, { fam: F.mono(600), col: this.ACC, a: this.ap(t, this.ctx.start + 0.5, 0.4), align: 'center', spacing: 0.2 });
    this.cols.forEach((col, ci) => {
      const k = this.ap(t, col.t, 0.45);
      if (k <= 0) return;
      const win = (P.winner === 'left' && ci === 0) || (P.winner === 'right' && ci === 1);
      this.text(ctx, c, col.title, col.x, -260 - (1 - k) * 30, 72, { fam: F.archivo(100, 900), col: win ? this.ACC : this.FG, a: k });
      this.rect(ctx, c, col.x, -225, 700 * k, 2, { fill: win ? this.ACC : this.DIM, a: 0.7 });
      col.items.forEach((it, i) => {
        const a = this.ap(t, it.t, 0.4);
        if (a <= 0) return;
        const y = -130 + i * this.fs * 2.0;
        this.rect(ctx, c, col.x, y - this.fs * 0.42, 10, 10, { fill: win ? this.ACC : this.FG, a });
        this.text(ctx, c, it.text, col.x + 30 + (1 - a) * 30, y, this.fs, { fam: F.archivo(100, 600), col: this.hotCol(t, it.t + 0.1, this.FG, a) });
      });
    });
  }
}
