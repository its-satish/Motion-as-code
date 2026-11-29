// DEFINE — a dictionary entry (the kit's "pro·ce·dur·al (adj.)"): the headword in Cormorant, its
// syllables lighting up one by one while the word is said; the part of speech; numbered senses typed in
// serif italic; a grey afterthought and a deadpan "see also" in mono. The shot's said words sit above.
// The ONE place the serif italic is used for a whole passage: it slows the video down (a calm beat).
// params: { word: 'pro·ce·dur·al' (· marks the syllables), at: 'procedural', pos?: 'adj.',
//           senses: ['made by a procedure, not stored by hand.', { text: 'a function of time, f(t).', at?: 'function' }] (1-3),
//           note?: 'Change the function and every frame follows.', seeAlso?: 'keyframe (obs.)' }
import { Plate, F, prog, mixCss, rgba, setWorld, type Cam, type At } from './_base';
import { font } from '../../engine/type';

interface Sense { text: string; t: number; y: number }
const X = -760;

export default class Define extends Plate {
  override headDefault = 'none' as const;
  syl: string[] = [];
  tw0 = 0; tw1 = 0; hy = 0;
  senses: Sense[] = [];
  tNote = 0; tSee = 0;
  override build() {
    const P = this.P;
    if (!P.word || !P.at) throw new Error(`plate "${this.ctx.id}" (define): needs params.word ('pro·ce·dur·al') and params.at (the spoken word)`);
    this.syl = String(P.word).split('·').map((s, i) => (i ? '·' + s : s));
    const w = this.word(P.at as At);
    this.tw0 = w.start; this.tw1 = Math.max(w.start + 0.3, w.end);
    const yAfter = this.sayLines(this.words, X, -400, 58, 1560);
    this.hy = Math.max(-150, yAfter + 120);
    const raw = (P.senses ?? []) as (string | { text: string; at?: At })[];
    raw.slice(0, 3).forEach((s, i) => {
      const o = typeof s === 'string' ? { text: s } : s;
      this.senses.push({ text: `${i + 1}.  ${o.text}`, t: this.tAt(o.at, this.tw1 + 0.1 + 0.45 * i), y: this.hy + 110 + i * 66 });
    });
    const lastS = this.senses[this.senses.length - 1];
    this.tNote = (lastS?.t ?? this.tw1) + 0.4;
    this.tSee = this.tNote + 0.35;
    // sound: a tick per syllable, soft keys while each sense is typed
    this.syl.forEach((_, i) => this.sound(this.tw0 + (i / this.syl.length) * (this.tw1 - this.tw0), 'ui_tick', -23, { rate: 0.9 + 0.05 * i }));
    for (const s of this.senses) this.soundType(s.t, s.t + 0.45, 'key_click', -29, 0.3, 0.07);
    this.focus(this.ctx.start, X + 600, -260, 1.1);
    this.focus(this.tw0 - 0.1, X + 420, this.hy - 30, 1.3);
    this.senses.forEach((s, i) => this.focus(s.t - 0.05, X + 640, s.y - 20 - (i ? 0 : 40), 1.12));
    this.focus(this.tSee + 0.4, X + 700, this.hy + 60, 0.98);
    this.exitAt(X + 300, this.hy - 50);
  }
  override draw(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    const P = this.P;
    const fg = this.FG;
    // the headword: outlined, each syllable fills (accent, cooling) during its quarter of the word
    setWorld(ctx, c, X, this.hy, 1.5);
    ctx.font = font(F.serif(600), 100);
    ctx.textBaseline = 'alphabetic';
    let x = 0;
    const n = this.syl.length, d = this.tw1 - this.tw0;
    this.syl.forEach((s, i) => {
      const ti = this.tw0 + (i / n) * d;
      if (t < ti) { ctx.lineWidth = 1 / (c.z * 1.5); ctx.strokeStyle = rgba(this.DIM, 0.4 * this.ap(t, this.ctx.start, 0.4)); ctx.strokeText(s, x, 0); }
      else { ctx.fillStyle = mixCss(fg, this.ACC, 1 - prog(t, ti + 0.15, ti + 0.6)); ctx.fillText(s, x, 0); }
      x += ctx.measureText(s).width;
    });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (P.pos) this.text(ctx, c, `(${String(P.pos).replace(/[()]/g, '')})`, X, this.hy - 118, 30, { fam: F.serif(400, true), col: this.DIM, a: this.ap(t, this.tw0 - 0.2, 0.3) });
    // the senses, typed in serif italic
    for (const s of this.senses) if (t >= s.t) this.text(ctx, c, s.text.slice(0, Math.ceil(s.text.length * prog(t, s.t, s.t + 0.5))), X, s.y, 44, { fam: F.serif(400, true), col: fg, a: 0.92 });
    const yN = (this.senses[this.senses.length - 1]?.y ?? this.hy + 40) + 58;
    if (P.note && t >= this.tNote) { const s = '     ' + String(P.note); this.text(ctx, c, s.slice(0, Math.ceil(s.length * prog(t, this.tNote, this.tNote + 0.5))), X, yN, 44, { fam: F.serif(400, true), col: this.DIM, a: 0.9 }); }
    if (P.seeAlso && t >= this.tSee) { const s = `see also: ${P.seeAlso}`; this.text(ctx, c, s.slice(0, Math.ceil(s.length * prog(t, this.tSee, this.tSee + 0.3))), X, yN + (P.note ? 66 : 8), 20, { fam: F.mono(400), col: this.DIM, a: 0.85 }); }
  }
}
