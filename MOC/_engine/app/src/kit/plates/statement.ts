// STATEMENT — the narration itself as big kinetic typography (the kit's karaoke look): every line of
// the plate is set large; unsaid words are hairline outlines, the word being said pops and wipes in the
// accent, said words settle to white. Emphasis words switch to an accent serif italic, a size up, and
// punch the frame. The camera snaps from row to row.
// params: { emphasis?: ['word', ...] (these stay in the accent colour), size?: 64..140 (default 96),
//           align?: 'left' | 'center', paper?: bool }
import { Plate, F, W, type Cam } from './_base';
import { placeRow, rowWidth, drawKaraoke, type KWord } from '../_vo';
import { layout } from '../../engine/type';
import { norm, type Word } from '../../engine/lyrics';

export default class Statement extends Plate {
  override headDefault = 'none' as const;
  kws: KWord[] = [];
  rows: { y: number; t: number }[] = [];
  override build() {
    const P = this.P;
    const fam = F.archivo(100, 800), serif = F.serif(600, true);
    const size = Math.max(48, Math.min(160, Number(P.size ?? 96)));
    const maxW = 1560, lh = size * 1.15;
    const emph = new Set(((P.emphasis ?? []) as string[]).map(norm));
    // wrap each script line into rows of at most maxW
    const rows: Word[][] = [];
    for (const l of this.win) {
      let cur: Word[] = [];
      for (const w of l.words) {
        if (cur.length && rowWidth([...cur, w].map((x) => x.w), size, fam) > maxW) { rows.push(cur); cur = []; }
        cur.push(w);
      }
      if (cur.length) rows.push(cur);
    }
    rows.forEach((r, i) => {
      const y = i * lh;
      const width = rowWidth(r.map((x) => x.w), size, fam);
      const x0 = P.align === 'left' ? -maxW / 2 : -width / 2;
      const ws = placeRow(r, x0, y, size, fam, 'r' + i, { ant: 0.35 }).words;
      for (const k of ws) if (emph.has(norm(k.w.w))) {
        k.hot = this.ACC; k.done = this.ACC; k.fam = serif; k.size = size * 1.12; k.lay = layout(k.text, serif, 100);
        this.punchAt(k.w.start);
      }
      // the whole line shows as outlines when it starts (rows stay balanced), words fill in as said
      const ls = this.ctx.lyrics.lines[r[0]!.line]!.start;
      for (const k of ws) k.tAnt = Math.min(k.tAnt, ls - 0.3);
      this.kws.push(...ws);
      this.rows.push({ y, t: r[0]!.start });
    });
    // sound: a quiet tick as each row starts (the emphasis words get their hit from the base plate)
    this.rows.forEach((r, i) => this.sound(r.t - 0.02, 'ui_tick', -29, { pan: i % 2 ? 0.2 : -0.2 }));
    // camera: one beat per row (the row being said a little above centre), a slight lean each time
    const mid = (i: number) => this.rows[i]!.y - 0.37 * size; // vertical centre of row i
    if (this.rows.length <= 3) {
      const yc = (mid(0) + mid(this.rows.length - 1)) / 2;
      this.rows.forEach((r, i) => this.focus(r.t - 0.08, i % 2 ? 30 : -30, yc + (i - (this.rows.length - 1) / 2) * lh * 0.25, 1.0 + 0.06 * i));
    } else {
      this.rows.forEach((r, i) => this.focus(r.t - 0.08, i % 2 ? 30 : -30, mid(Math.max(1, i)) - lh * 0.3, 1.06));
    }
    void W;
  }
  override draw(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    drawKaraoke(ctx, c, t, this.kws, { paper: this.paper, pop: 0.2 });
  }
  override post() { return { bloom: 0.7 }; }
}
