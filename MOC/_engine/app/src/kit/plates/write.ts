// WRITE — the kit's first frame: black sheet, the spark at rest; on the first word it flares and WRITES
// the line in single-stroke plotter lettering, each word's strokes while that word is said, while the
// camera pulls back from a close-up of the pen to the whole sentence. A hairline is ruled under the
// last row and two deadpan mono notes are typed under it ("fig. 0" left, an aside right).
// Use it to open a video on a question, or for one quiet handwritten thought.
// params: { font?: 'readable' (default) | 'script' | 'tech' | 'sans' | 'serif' | 'hscript',
//           note?: 'fig. 0', aside?: 'a rhetorical question', width?: 1180 (row width, px) }
import { Plate, ease, type Cam } from './_base';
import { strokeText, type StrokeFontName } from '../../engine/stroke';
import { pt } from '../_vo';
import type { Word } from '../../engine/lyrics';

export default class Write extends Plate {
  override headDefault = 'none' as const;
  override build() {
    const P = this.P;
    const fontName = (P.font ?? 'readable') as StrokeFontName;
    const maxW = Number(P.width ?? 1180);
    const words = this.words;
    if (!words.length) throw new Error(`plate "${this.ctx.id}" (write): no words in its lines`);
    // one size for every row: the longest line fits maxW, capped so short lines are not huge
    const lineText = (ws: Word[]) => ws.map((w) => w.w).join(' ');
    const perLine = this.win.map((l) => l.words);
    const unit = Math.max(...perLine.map((ws) => strokeText(lineText(ws), fontName, 100).width)) / 100;
    let size = Math.min(150, maxW / Math.max(1e-3, unit));
    // wrap a line into rows if it would be smaller than 90 px
    const rows: Word[][] = [];
    if (size < 90) {
      size = 90;
      for (const ws of perLine) {
        let cur: Word[] = [];
        for (const w of ws) {
          if (cur.length && strokeText(lineText([...cur, w]), fontName, size).width > maxW) { rows.push(cur); cur = []; }
          cur.push(w);
        }
        if (cur.length) rows.push(cur);
      }
    } else rows.push(...perLine);
    const lh = size * 1.45;
    const y0 = -((rows.length - 1) * lh) / 2 + size * 0.3;
    let rest = pt(0, 0);
    let widest = 0;
    rows.forEach((r, i) => {
      const text = lineText(r);
      const w = strokeText(text, fontName, size).width;
      widest = Math.max(widest, w);
      const x = -w / 2, y = y0 + i * lh;
      const st = this.plot.writeWords(text, r, fontName, size, x, y, 'w', { width: 2.2, endEarly: 0.02 });
      if (i === 0 && st.strokes[0]?.[0]) rest = pt(x + st.strokes[0][0]!.x, y + st.strokes[0][0]!.y);
      if (i > 0) this.focus(r[0]!.start - 0.05, 0, y - size * 0.3, 1.2);
    });
    // the pen waits at rest from the first frame, glowing
    const first = words[0]!;
    this.plot.wp(rest, this.ctx.start, Math.max(0.01, first.start - this.ctx.start - 0.01));
    // a hairline ruled under the last row as the last word is said, then the two notes
    const last = words[words.length - 1]!;
    const yb = y0 + (rows.length - 1) * lh + 30;
    this.plot.add([pt(-widest / 2 - 40, yb), pt(widest / 2 + 40, yb)], last.start, last.start + 0.35, 'cons', { ez: ease.outCubic, alpha: 0.6 });
    this.plot.note(String(P.note ?? 'fig. 0'), -widest / 2 - 40, yb + 30, last.start + 0.15, { size: 13, col: this.DIM });
    if (P.aside) this.plot.note(String(P.aside), widest / 2 + 40, yb + 30, last.start + 0.2, { size: 13, col: this.DIM, align: 'right' });
    // sound: the spark flares on the first word and sizzles while it writes
    this.sound(first.start - 0.01, 'spark_ignite', -15);
    this.sound(first.start, 'spark_sizzle', -28, { length: Math.max(0.3, last.end - first.start) });
    // camera: a close-up of the resting pen, pulling back as the words come
    this.focus(this.ctx.start, rest.x, rest.y, 2.4);
    this.focus(first.start + 0.02, rest.x, rest.y, 2.3);
    if (words.length > 3) this.focus(words[3]!.start, rest.x * 0.4, rest.y * 0.5, 1.45);
    this.focus(last.end + 0.1, 0, (y0 + yb) / 2 - size * 0.2, rows.length > 1 ? 0.95 : 1.05);
    this.exitAt(0, y0 - size * 0.3);
  }
  override draw(_ctx: CanvasRenderingContext2D, _t: number, _c: Cam) {}
}
