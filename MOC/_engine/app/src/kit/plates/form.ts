// FORM — the kit's paper plate (FORM 2-B / FORM 9): bone paper, ink, a printed header band; every line
// of the shot is TYPEWRITTEN into a numbered section as it is said (letters a little uneven); answer
// boxes, the one on its word gets the pen's X; a checklist ticked item by item; deadpan fine print at the
// bottom; a restless hand-held document camera. Always paper (no `paper` param needed), cut in and out.
// Combine with `stamp` (e.g. NO KEYFRAMES on the last word) and `strike` for the full kit look.
// params: { form?: 'FORM 9', title?: 'EXIT QUESTIONNAIRE', sub?: 'ONE ANSWER PER QUESTION · BE HONEST',
//           sections?: ['QUESTION', 'EXCEPTIONS'] (one title per line), options?: [{ text: 'NOT REALLY', at?: 'really' }] (2-4),
//           checks?: [{ text: 'kinetic typography', at?: 'certain' }] (2-6), fine?: '* "Not really" is an accepted answer on this form.' }
import { Plate, F, ease, clamp, prog, mixCss, rgba, type Cam, type At, type Word } from './_base';
import { measure } from '../../engine/type';
import { hash } from '../../engine/util';
import { pt } from '../_vo';

interface Sec { title: string; words: Word[]; y: number }
interface Opt { text: string; t: number; x: number; y: number }
interface Chk { text: string; t: number; y: number }
const X = -860, WD = 1720, MONO = F.mono(400);
// typed lines wrap here: the camera reads the page at zoom 1.32 centred at x -300 (it sees x -1027..427)
const WRAP = 1180;

export default class Form extends Plate {
  override headDefault = 'none' as const;
  secs: Sec[] = []; opts: Opt[] = []; checks: Chk[] = []; fineY = 520;
  override build() {
    this.paper = true; this.plot.paper = true;
    this.drift = 1.6;
    const P = this.P;
    const titles = (P.sections ?? []) as string[];
    let y = -240;
    const optRaw = (P.options ?? []) as { text: string; at?: At }[];
    const chkRaw = (P.checks ?? []) as { text: string; at?: At }[];
    this.win.forEach((l, i) => {
      this.secs.push({ title: String(titles[i] ?? (i === 0 ? 'QUESTION' : 'NOTE')).toUpperCase(), words: l.words, y });
      // a typed line wraps at WRAP px (the same wrap as draw())
      let x = 0, rows = 1;
      for (const w of l.words) { const wW = measure(w.w + ' ', MONO, 40); if (x > 0 && x + wW > WRAP) { x = 0; rows++; } x += wW; }
      y += 64 + rows * 54;
      if (i === 0 && optRaw.length) {
        let x = X + 100;
        optRaw.forEach((o, k) => {
          this.opts.push({ text: String(o.text).toUpperCase(), t: o.at ? this.word(o.at).start : NaN, x, y: y - 10 });
          x += 90 + measure(String(o.text).toUpperCase(), F.mono(500), 26) + 4 * 26 * 0.15 * String(o.text).length;
          void k;
        });
        y += 80;
      }
    });
    if (chkRaw.length) {
      const last = this.win[this.win.length - 1]!;
      chkRaw.forEach((ch, k) => this.checks.push({ text: String(ch.text), t: this.tAt(ch.at, last.start + ((last.end - last.start) * (k + 0.5)) / chkRaw.length), y: y + k * 46 }));
      y += chkRaw.length * 46 + 20;
    }
    this.fineY = Math.max(520, y + 60);
    const Pl = this.plot;
    for (const o of this.opts) if (Number.isFinite(o.t)) {
      const s = 30;
      Pl.add([pt(o.x + 6, o.y + 6), pt(o.x + s - 6, o.y + s - 6)], o.t, o.t + 0.1, 'signal', { pen: true, width: 5 });
      Pl.add([pt(o.x + s - 6, o.y + 6), pt(o.x + 6, o.y + s - 6)], o.t + 0.12, o.t + 0.22, 'signal', { pen: true, width: 5 });
      this.punchAt(o.t);
    }
    for (const ch of this.checks) Pl.add([pt(X + 105, ch.y + 14), pt(X + 112, ch.y + 22), pt(X + 126, ch.y + 4)], ch.t + 0.08, ch.t + 0.18, 'signal', { pen: true, width: 4 });
    // sound: the typewriter on every typed word, the pen on the boxes
    this.secs.forEach((s) => this.soundWords(s.words, 'typewriter', -19, -0.2));
    for (const o of this.opts) if (Number.isFinite(o.t)) this.sound(o.t, 'pen_tick', -15);
    for (const ch of this.checks) this.sound(ch.t + 0.08, 'pen_tick', -18, { pan: 0.2 });
    // camera: reads down the page
    this.focus(this.ctx.start, -330, -260, 1.3);
    this.secs.forEach((s, i) => this.focus(s.words[0]!.start - 0.05, -300 + (i % 2 ? 40 : 0), s.y + 40, 1.32));
    const tickO = this.opts.find((o) => Number.isFinite(o.t));
    if (tickO) this.focus(tickO.t - 0.05, tickO.x + 120, tickO.y, 1.4);
    if (this.checks.length) this.focus(this.checks[0]!.t - 0.1, -300, this.checks[0]!.y + 60, 1.2);
    this.focus(this.t1 - 1.0, 0, (this.fineY - 470) / 2 - 20, Math.min(1.0, 1080 / (this.fineY + 560)));
    this.exitAt(0, 0);
  }
  override draw(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    const P = this.P;
    // header band
    this.rect(ctx, c, X, -470, WD, 104, { fill: 'ink', a: 0.94 });
    this.text(ctx, c, String(P.form ?? 'FORM 1'), X + 34, -470 + 76, 64, { fam: F.archivo(112.5, 900), col: 'bone', a: 0.97 });
    this.label(ctx, c, String(P.title ?? 'QUESTIONNAIRE'), X + 470, -470 + 44, 19, { col: 'bone', a: 0.95 });
    if (P.sub) this.label(ctx, c, String(P.sub), X + 470, -470 + 76, 14, { col: 'bone', a: 0.75 });
    this.rect(ctx, c, X, -320, WD, 1.6 / c.z, { fill: 'ink', a: 0.85 });
    // sections: the line typewritten as it is said
    this.secs.forEach((s, i) => {
      if (t < s.words[0]!.start - 0.4) return;
      this.label(ctx, c, `${i + 1}.  ${s.title}`, X, s.y, 18, { col: 'ink', a: 0.9 });
      let x = 0, row = 0;
      const fs = 40;
      for (const w of s.words) {
        const tx = w.w;
        const wW = measure(tx + ' ', MONO, fs);
        if (x > 0 && x + wW > WRAP) { x = 0; row++; }
        if (t >= w.start) {
          const n = Math.ceil(tx.length * clamp((t - w.start) / Math.max(0.1, (w.end - w.start) * 0.8)));
          const hot = t < w.end ? 1 : 1 - clamp((t - w.end) / 0.35);
          for (let k = 0; k < Math.min(n, tx.length); k++) {
            const col = hot > 0 ? mixCss('signal', 'ink', 1 - hot, 0.92) : rgba('ink', 0.88);
            this.text(ctx, c, tx[k]!, X + x + measure(tx.slice(0, k), MONO, fs), s.y + 58 + row * 54 + (hash(i, k, w.start) - 0.5) * 1.6, fs, { fam: MONO, col });
          }
        }
        x += wW;
      }
    });
    // answer boxes
    const a = this.opts.length ? prog(t, this.secs[0]!.words[this.secs[0]!.words.length - 1]!.end - 0.1, this.secs[0]!.words[this.secs[0]!.words.length - 1]!.end + 0.25) : 0;
    for (const o of this.opts) {
      this.rect(ctx, c, o.x, o.y, 30, 30, { stroke: 'ink', a: 0.85 * a, lw: 2 });
      const ticked = Number.isFinite(o.t) && t > o.t;
      this.label(ctx, c, o.text, o.x + 48, o.y + 26, 26, { col: ticked ? 'blood' : 'ink', a: 0.9 * a });
    }
    // the checklist
    for (const ch of this.checks) {
      if (t < ch.t - 0.12) continue;
      this.rect(ctx, c, X + 100, ch.y, 28, 28, { stroke: 'ink', a: 0.8, lw: 1.6 });
      this.text(ctx, c, ch.text.slice(0, Math.ceil(ch.text.length * prog(t, ch.t - 0.12, ch.t + 0.03))), X + 148, ch.y + 24, 26, { fam: MONO, col: 'ink', a: 0.9 });
    }
    // fine print
    if (P.fine) {
      this.rect(ctx, c, X, this.fineY - 30, WD, 1.2 / c.z, { fill: 'ink', a: 0.6 });
      this.text(ctx, c, String(P.fine), X, this.fineY, 15, { fam: MONO, col: 'ink', a: 0.75 });
    }
    void ease;
  }
}
