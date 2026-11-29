// END — the closing plate: the last lines as big karaoke type, then a title card (title + sub) and a
// slow fade to black over the last second.
// params: { title?: 'CNN', sub?: 'thanks for watching', titleAt?: word (default: after the last word),
//           emphasis?: ['word', …], paper?: bool }
import { Plate, F, ease, clamp, type Cam } from './_base';
import { measure } from '../../engine/type';
import { placeRow, rowWidth, drawKaraoke, type KWord } from '../_vo';
import { norm, type Word } from '../../engine/lyrics';

export default class End extends Plate {
  override headDefault = 'none' as const;
  kws: KWord[] = [];
  tTitle = 0; lastEnd = 0; blockH = 0;
  override build() {
    const P = this.P;
    const fam = F.archivo(100, 800), size = 84, lh = size * 1.15, maxW = 1500;
    const emph = new Set(((P.emphasis ?? []) as string[]).map(norm));
    const rows: Word[][] = [];
    for (const l of this.win) {
      let cur: Word[] = [];
      for (const w of l.words) {
        if (cur.length && rowWidth([...cur, w].map((x) => x.w), size, fam) > maxW) { rows.push(cur); cur = []; }
        cur.push(w);
      }
      if (cur.length) rows.push(cur);
    }
    const shown = rows.slice(-4); // the last 4 rows at most
    this.blockH = shown.length * lh;
    shown.forEach((r, i) => {
      const width = rowWidth(r.map((x) => x.w), size, fam);
      const ws = placeRow(r, -width / 2, -this.blockH / 2 + size * 0.8 + i * lh - 40, size, fam, 'end', { ant: 0.35 }).words;
      for (const k of ws) if (emph.has(norm(k.w.w))) { k.hot = this.ACC; k.done = this.ACC; }
      const ls = this.ctx.lyrics.lines[r[0]!.line]!.start;
      for (const k of ws) k.tAnt = Math.min(k.tAnt, ls - 0.3);
      this.kws.push(...ws);
    });
    this.lastEnd = this.win.length ? this.win[this.win.length - 1]!.end : this.ctx.start;
    this.tTitle = this.tAt(P.titleAt, this.lastEnd + 0.25);
    // sound: the room goes quiet; the title card sucks in and lands
    if (P.title) { this.sound(this.tTitle + 0.25, 'reverse_suck', -16); this.sound(this.tTitle + 0.27, 'impact_slam', -15, { length: 0.8 }); }
    this.focus(this.ctx.start, 0, 0, 1.08);
    if (P.title) { this.focus(this.tTitle, 0, 60, 1.0); this.punchAt(this.tTitle + 0.25); }
  }
  override draw(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    const P = this.P;
    const hasTitle = !!P.title;
    const out = hasTitle ? ease.inOutCubic(clamp((t - this.tTitle) / 0.5)) : 0;
    drawKaraoke(ctx, c, t, this.kws, { paper: this.paper, alpha: () => 1 - out });
    if (hasTitle && out > 0) {
      const fam = F.archivo(112.5, 900), s = String(P.title);
      const size = this.fit(s, fam, 1300, 220), w = measure(s, fam, size);
      this.text(ctx, c, s, -w / 2, 40 + (1 - out) * 40, size, { fam, a: out });
      this.rect(ctx, c, -w / 2, 80, w * this.ap(t, this.tTitle + 0.3, 0.6), 4, { fill: this.ACC });
      if (P.sub) this.text(ctx, c, String(P.sub), -w / 2, 150, 44, { fam: F.serif(400, true), col: this.DIM, a: this.ap(t, this.tTitle + 0.5, 0.6) });
    }
  }
  override post(t: number) {
    return { bloom: 0.7, fade: clamp((t - (this.ctx.end - 1.0)) / 0.95) };
  }
}
