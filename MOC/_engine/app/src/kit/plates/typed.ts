// TYPED — text typed on screen exactly as it is said (the kit's prompt / code / chat idioms).
//  mode 'prompt' (default): a thin field; the words are typed in mono on their spoken words (flash ember,
//    accent while said, cooling white; an accent bar runs under each word); the camera follows the caret,
//    zooming in and out; a return key on the right arms and lights on the last word. A shot leaving by
//    'fill' or 'dive' goes INTO that key (into a slam: the key's orange fills the frame).
//  mode 'code': a listing; each code line types in on its word, numbers in the accent, comments grey,
//    a marker on the current line. The shot's narration sits above as karaoke rows.
//  mode 'chat': every spoken line becomes a message typed as said; a reply (or a 2-line diff) appears
//    under it when the line ends.
// params: { mode?: 'prompt' | 'code' | 'chat', label?: 'PROMPT', typeFrom?: 'Create a' (prompt/chat: the
//           typed text starts at these words; earlier words are a karaoke row above. Default: after a
//           first line that ends with ':'), footer?: ['T 0.7 · output: code, not pixels'] (fine print),
//           lines?: [{ code: "circle(640, 300, 112);", at: 'shapes' }] (code), file?: 'scene.ts' (code),
//           replies?: ['done.', ['- cut()', '+ morph(0.6)']] (chat: one per typed line), replyNote?: 'applied' }
import { Plate, F, ease, clamp, prog, pulse, mixCss, rgba, setWorld, w2s, type Cam, type Word, type At } from './_base';
import { measure, font, plain } from '../../engine/type';
import { Lyrics, type Line } from '../../engine/lyrics';
import { returnArrow } from '../_vo';

const MONO = F.mono(400);
interface Tok { w: Word; text: string; row: number; col: number }
interface Code { text: string; t: number; y: number }
interface Bubble { line: Line; rows: { w: Word; text: string; col: number; row: number }[]; nRows: number; y: number; reply: string | string[] | null; tDone: number }

export default class Typed extends Plate {
  override headDefault = 'none' as const;
  mode: 'prompt' | 'code' | 'chat' = 'prompt';
  // prompt
  toks: Tok[] = [];
  FS = 46; LH = 70; adv = 28;
  fx0 = -820; fx1 = 820; fy0 = 0; fh = 0; tx0 = 0; keyX = 0; keyY = 0; tEnter = 0; tLast = 0;
  // code
  code: Code[] = [];
  px = -820; py = 0;
  // chat
  bubbles: Bubble[] = [];

  override build() {
    const P = this.P;
    this.mode = (P.mode ?? 'prompt') as typeof this.mode;
    if (this.mode === 'code') return this.buildCode();
    const words = this.words;
    let i0 = 0;
    if (P.typeFrom) i0 = words.indexOf(this.word(P.typeFrom as At));
    else if (this.win.length >= 2 && /:$/.test(this.win[0]!.words[this.win[0]!.words.length - 1]!.w)) i0 = this.win[0]!.words.length;
    const lead = words.slice(0, Math.max(0, i0));
    const typed = words.slice(Math.max(0, i0));
    if (!typed.length) throw new Error(`plate "${this.ctx.id}" (typed): nothing left to type after typeFrom`);
    if (this.mode === 'chat') return this.buildChat(lead, typed);
    // ---- prompt: wrap the typed words into rows of the field
    this.adv = measure('0', MONO, this.FS);
    const padL = 96, padR = 150;
    const cols = Math.floor((this.fx1 - this.fx0 - padL - padR) / this.adv);
    let row = 0, col = 0;
    for (const w of typed) {
      const s = plain(w.w);
      if (col > 0 && col + 1 + s.length > cols) { row++; col = 0; }
      if (col > 0) col++;
      this.toks.push({ w, text: s, row, col });
      col += s.length;
    }
    const rows = row + 1;
    this.fh = rows * this.LH + 50;
    this.fy0 = lead.length ? -150 - (rows - 1) * this.LH * 0.5 : -this.fh / 2 - 20;
    this.tx0 = this.fx0 + padL;
    this.keyX = this.fx1 - 76; this.keyY = this.fy0 + this.fh / 2;
    if (lead.length) this.sayLines(lead, this.fx0, this.fy0 - 56, 62, 1640, { dim: false });
    const last = typed[typed.length - 1]!;
    this.tLast = last.start;
    this.tEnter = Math.min(this.t1 - 0.3, last.end + 0.06);
    // camera: the field, then the caret (in and out), then the whole field before the key is hit
    this.focus(this.ctx.start, -200, this.fy0 + this.fh / 2 - 40, 1.12);
    let lastX = -1e9, lastRow = -1, k = 0;
    for (const tk of this.toks) {
      const cx = this.tx0 + (tk.col + tk.text.length) * this.adv;
      if (tk.row !== lastRow || cx - lastX > 380) {
        this.focus(tk.w.start - 0.04, cx + 120, this.baseY(tk.row) - 20, k++ % 2 ? 1.45 : 1.72);
        lastX = cx; lastRow = tk.row;
      }
    }
    this.focus(this.tEnter - 0.25, 0, this.fy0 + this.fh / 2, 1.0);
    this.exitAt(this.keyX, this.keyY);
    this.sound(typed[0]!.start - 0.02, 'ui_blip', -21, { pan: -0.3 });
    this.soundWords(typed, 'key_click', -22, 0.3);
    this.sound(this.tEnter, 'enter_key', -9, { pan: 0.4 });
  }
  baseY(row: number) { return this.fy0 + 62 + row * this.LH; }

  buildCode() {
    const P = this.P;
    const raw = (P.lines ?? []) as { code: string; at?: At }[];
    if (!raw.length || raw.length > 12) throw new Error(`plate "${this.ctx.id}" (typed code): params.lines needs 1-12 code lines, e.g. [{ code: "circle(0, 0, 50);", at: 'circle' }]`);
    const yAfter = this.sayLines(this.words, -820, -380, 56, 1640);
    this.py = Math.max(-260, yAfter - 10);
    raw.forEach((r, i) => this.code.push({ text: String(r.code), t: this.tAt(r.at, this.spread(raw.length, i)), y: this.py + 76 + i * 54 }));
    this.focus(this.ctx.start, 0, -330, 1.12);
    this.code.forEach((l, i) => this.focus(l.t - 0.05, -260 + (i % 2 ? 40 : 0), l.y - 10, 1.3));
    const lastL = this.code[this.code.length - 1]!;
    this.focus(lastL.t + 0.9, 0, (this.py + lastL.y) / 2 - 60, 0.95);
    this.exitAt(-400, lastL.y - 10);
    for (const l of this.code) this.soundType(l.t, l.t + 0.32, 'key_click', -27, -0.5);
  }

  buildChat(lead: Word[], typed: Word[]) {
    const P = this.P;
    const replies = (P.replies ?? []) as (string | string[])[];
    const fs = 30, adv = measure('0', MONO, fs), maxCh = Math.floor((1520 - 80) / adv);
    let y = lead.length ? this.sayLines(lead, -760, -380, 60, 1520, { dim: false }) + 10 : -300;
    const byLine = new Map<number, Word[]>();
    for (const w of typed) { if (!byLine.has(w.line)) byLine.set(w.line, []); byLine.get(w.line)!.push(w); }
    [...byLine.values()].forEach((ws, i) => {
      const line = this.ctx.lyrics.lines[ws[0]!.line]!;
      const rows: Bubble['rows'] = [];
      let r = 0, n = 0;
      for (const w of ws) {
        const s = plain(w.w);
        if (n > 0 && n + 1 + s.length > maxCh) { r++; n = 0; }
        if (n > 0) n++;
        rows.push({ w, text: s, col: n, row: r });
        n += s.length;
      }
      const reply = replies[i] ?? null;
      this.bubbles.push({ line, rows, nRows: r + 1, y, reply, tDone: line.end + 0.12 });
      y += 58 + r * 42 + (reply ? (Array.isArray(reply) ? 104 : 72) : 0) + 44;
    });
    this.focus(this.ctx.start, 0, -200, 1.0);
    this.bubbles.forEach((b, i) => {
      this.focus(b.line.start - 0.05, 40 * (i % 2 ? 1 : -1), b.y + 60, 1.15);
      if (b.reply) this.focus(b.tDone + 0.05, 0, b.y + 90, 1.12);
    });
    const lb = this.bubbles[this.bubbles.length - 1]!;
    this.focus(lb.tDone + 0.9, 0, (this.bubbles[0]!.y + lb.y) / 2 + 40, 0.9);
    this.exitAt(-500, lb.y + 30);
    for (const b of this.bubbles) {
      this.soundWords(b.rows.map((r) => r.w), 'key_click', -23, 0.45);
      if (b.reply) { this.sound(b.tDone, 'confirm_chime', -15, { pan: 0.35 }); this.sound(b.tDone + 0.08, 'whoosh_soft', -21, { pan: -0.45 }); }
    }
  }

  // ================================================================== draw
  override draw(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    if (this.mode === 'code') return this.drawCode(ctx, t, c);
    if (this.mode === 'chat') return this.drawChat(ctx, t, c);
    this.drawField(ctx, t, c);
  }

  /** Typed-on-its-word colour: ember flash, accent while said, cooling to white (ink on paper). */
  wordCol(t: number, w: Word, a = 1) {
    const fin = this.paper ? 'ink' : 'bone';
    const flash = Math.pow(0.5, (t - w.start) / 0.06);
    if (t < w.end) return flash > 0.05 ? rgba('ember', a) : rgba(this.ACC, a);
    return mixCss(this.ACC, fin, prog(t, w.end, w.end + 0.35), a);
  }
  nTyped(t: number, w: Word, len: number) { return Math.min(len, Math.ceil(len * clamp((t - w.start) / Math.max(0.08, (w.end - w.start) * 0.7)))); }

  drawField(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    const P = this.P;
    const { fx0, fx1, fy0, fh } = this;
    const rv = ease.outExpo(prog(t, this.ctx.start + 0.02, this.ctx.start + 0.55));
    const fg = this.paper ? 'ink' : 'bone';
    // the field (wipes in from the left)
    this.rect(ctx, c, fx0, fy0, (fx1 - fx0) * rv, fh, { fill: this.paper ? 'bone' : 'ink', a: 0.78 });
    this.rect(ctx, c, fx0, fy0, (fx1 - fx0) * rv, fh, { stroke: fg, a: 0.42, lw: 1 });
    setWorld(ctx, c, 0, 0);
    ctx.strokeStyle = rgba(fg, 0.6 * rv);
    ctx.lineWidth = 1 / c.z;
    ctx.beginPath();
    for (const [x, y, sx, sy] of [[fx0, fy0, -1, -1], [fx1, fy0, 1, -1], [fx0, fy0 + fh, -1, 1], [fx1, fy0 + fh, 1, 1]] as const) {
      ctx.moveTo(x + sx * 6, y); ctx.lineTo(x + sx * 20, y);
      ctx.moveTo(x, y + sy * 6); ctx.lineTo(x, y + sy * 20);
    }
    ctx.stroke();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.text(ctx, c, '›', fx0 + 36, this.baseY(0) - 4, this.FS, { fam: MONO, col: this.DIM, a: 0.8 * rv });
    // labels and fine print under the field
    const nTok = this.toks.filter((k) => k.w.start <= t).length;
    this.label(ctx, c, String(P.label ?? 'PROMPT'), fx0, fy0 + fh + 32, 14, { a: rv });
    ((P.footer ?? []) as string[]).forEach((s, i) => this.text(ctx, c, String(s), fx0, fy0 + fh + 58 + i * 24, 15, { fam: MONO, col: this.DIM, a: 0.85 * rv }));
    if (P.counter !== false) this.label(ctx, c, `TOKENS ${String(nTok).padStart(3, '0')} / 200000`, fx1, fy0 + fh + 32, 14, { a: rv, align: 'right' });
    this.text(ctx, c, 'send', fx1, fy0 + fh + 58, 15, { fam: MONO, col: this.DIM, a: 0.85 * rv, align: 'right' });
    // the tokens
    ctx.textBaseline = 'alphabetic';
    for (const k of this.toks) {
      if (t < k.w.start) break;
      const n = this.nTyped(t, k.w, k.text.length);
      const age = t - k.w.start;
      const drop = (1 - ease.outExpo(clamp(age / 0.18))) * -10;
      const x = this.tx0 + k.col * this.adv, y = this.baseY(k.row);
      this.text(ctx, c, k.text.slice(0, n), x, y + drop, this.FS, { fam: MONO, col: this.wordCol(t, k.w) });
      // the karaoke bar under the word
      const p = Lyrics.wordProgress(k.w, t);
      this.rect(ctx, c, x, y + 16, k.text.length * this.adv * p, 3, { fill: this.ACC, a: 1 - 0.8 * prog(t, k.w.end, k.w.end + 0.4) });
    }
    // the caret
    if (t < this.tEnter + 0.05) {
      const lastK = this.toks.filter((k) => k.w.start <= t).pop();
      const since = lastK ? t - lastK.w.start : 99;
      const on = since < 0.45 || Math.floor(t * 2.2) % 2 === 0;
      if (on) {
        const x = lastK ? this.tx0 + (lastK.col + this.nTyped(t, lastK.w, lastK.text.length)) * this.adv + 4 : this.tx0;
        const y = this.baseY(lastK ? lastK.row : 0);
        this.rect(ctx, c, x, y - this.FS * 0.78, 3.5, this.FS * 0.9, { fill: this.ACC });
      }
    }
    // the return key: arms after the last word, lights when it is hit
    const armed = t >= this.tLast + 0.15 ? 1 : 0, lit = t >= this.tEnter;
    const press = lit ? Math.pow(0.5, (t - this.tEnter) / 0.12) : 0;
    const ks = 32 * (1 - 0.1 * press);
    if (lit) this.rect(ctx, c, this.keyX - ks, this.keyY - ks, ks * 2, ks * 2, { fill: this.ACC });
    this.rect(ctx, c, this.keyX - ks, this.keyY - ks, ks * 2, ks * 2, { stroke: lit ? this.ACC : fg, a: lit ? 1 : (0.35 + 0.35 * armed * (0.5 + 0.5 * Math.cos(t * Math.PI * 5))) * rv, lw: 1 + armed });
    const [sx, sy] = w2s(c, this.keyX, this.keyY);
    ctx.save();
    ctx.strokeStyle = lit ? rgba(this.paper ? 'bone' : 'ink', 1) : rgba(fg, 0.8 * rv);
    ctx.lineWidth = 2.2 * c.z; ctx.lineCap = 'square'; ctx.lineJoin = 'miter';
    returnArrow(ctx, sx, sy, ks * 0.42 * c.z);
    ctx.restore();
  }

  drawCode(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    const P = this.P;
    const fs = 34, adv = measure('0', MONO, fs);
    const lastL = this.code[this.code.length - 1]!;
    const ph = lastL.y - this.py + 40;
    const a0 = this.ap(t, this.ctx.start, 0.4);
    this.rect(ctx, c, this.px, this.py, 1640, ph, { fill: this.PANEL, a: 0.85 * a0 });
    this.rect(ctx, c, this.px, this.py, 1640, ph, { stroke: this.FG, a: 0.3 * a0, lw: 1 });
    this.label(ctx, c, String(P.file ?? 'scene.ts'), this.px, this.py - 14, 14, { a: a0, col: this.FG });
    let cur = -1;
    this.code.forEach((l, i) => { if (t >= l.t) cur = i; });
    this.code.forEach((l, i) => {
      if (t < l.t) return;
      const n = Math.ceil(l.text.length * clamp((t - l.t) / 0.35));
      const hot = Math.pow(0.5, (t - l.t) / 0.25);
      const x0 = this.px + 90;
      this.text(ctx, c, String(i + 1).padStart(2, ' '), this.px + 54, l.y, fs, { fam: MONO, col: 'graphite', align: 'right' });
      if (i === cur) this.rect(ctx, c, this.px + 66, l.y - fs * 0.78, 6, fs * 1.0, { fill: this.ACC, a: 0.9 });
      const s = l.text.slice(0, n);
      if (/^\s*(\/\/|#)/.test(s)) this.text(ctx, c, s, x0, l.y, fs, { fam: MONO, col: this.DIM });
      else {
        let x = x0;
        for (const tok of s.split(/(\d+(?:\.\d+)?|'[^']*'?|"[^"]*"?)/)) {
          if (!tok) continue;
          const num = /^\d/.test(tok), str = /^['"]/.test(tok);
          const col = hot > 0.05 ? mixCss(this.FG, this.ACC, hot) : num ? rgba(this.ACC, 0.95) : rgba(this.FG, str ? 1 : 0.8);
          this.text(ctx, c, tok, x, l.y, fs, { fam: MONO, col });
          x += measure(tok, MONO, fs);
        }
      }
      if (i === cur && n < l.text.length) this.rect(ctx, c, x0 + measure(s, MONO, fs) + 6, l.y - fs * 0.74, adv * 0.9, fs * 0.88, { fill: this.ACC });
    });
    ((P.footer ?? []) as string[]).forEach((s, i) => this.text(ctx, c, String(s), this.px + 1640, this.py + ph + 30 + i * 24, 15, { fam: MONO, col: this.DIM, a: this.ap(t, lastL.t + 0.4, 0.3), align: 'right' }));
  }

  drawChat(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    const P = this.P;
    const fs = 30, adv = measure('0', MONO, fs), X = -760, Wd = 1520;
    this.label(ctx, c, String(P.label ?? 'CHAT'), X, this.bubbles[0]!.y - 18, 14, { a: this.ap(t, this.ctx.start, 0.3) });
    for (const b of this.bubbles) {
      if (t < b.line.start - 0.15) continue;
      const bh = 58 + (b.nRows - 1) * 42;
      const a = this.ap(t, b.line.start - 0.15, 0.25);
      this.rect(ctx, c, X, b.y, Wd, bh, { fill: this.PANEL, a: 0.95 * a });
      this.rect(ctx, c, X, b.y, Wd, bh, { stroke: this.FG, a: 0.35 * a, lw: 1 });
      this.text(ctx, c, '›', X + 16, b.y + 40, fs, { fam: MONO, col: this.DIM, a });
      let cx = X + 46, cy = b.y + 40;
      for (const r of b.rows) {
        if (t < r.w.start) break;
        const n = this.nTyped(t, r.w, r.text.length);
        const x = X + 46 + r.col * adv, y = b.y + 40 + r.row * 42;
        this.text(ctx, c, r.text.slice(0, n), x, y, fs, { fam: MONO, col: this.wordCol(t, r.w) });
        cx = x + n * adv; cy = y;
      }
      if (t > b.line.start && t < b.tDone) this.rect(ctx, c, cx + 3, cy - 26, 3, 34, { fill: this.ACC, a: Math.floor(t * 4) % 2 ? 1 : 0.4 });
      if (b.reply && t > b.tDone - 0.05) {
        const k = prog(t, b.tDone - 0.05, b.tDone + 0.25);
        const ry = b.y + bh + 40;
        const diff = Array.isArray(b.reply) ? b.reply : null;
        if (diff) {
          const [m, p] = [String(diff[0] ?? ''), String(diff[1] ?? '')];
          this.text(ctx, c, m.slice(0, Math.ceil(m.length * k)), X + 46, ry, 24, { fam: MONO, col: this.DIM, a: 0.8 * k });
          this.rect(ctx, c, X + 68, ry - 8, (measure(m, MONO, 24) - 22) * k, 1.6, { fill: this.DIM, a: 0.7 * k });
          const k2 = prog(t, b.tDone + 0.05, b.tDone + 0.35);
          const hot = pulse(t, b.tDone + 0.05, 0.15);
          this.text(ctx, c, p.slice(0, Math.ceil(p.length * k2)), X + 46, ry + 34, 24, { fam: MONO, col: hot > 0.05 ? mixCss(this.ACC, 'ember', hot) : rgba(this.ACC, 1) });
        } else {
          const s = String(b.reply);
          this.text(ctx, c, s.slice(0, Math.ceil(s.length * k)), X + 46, ry, 26, { fam: MONO, col: this.FG, a: 0.9 });
        }
        if (P.replyNote) this.text(ctx, c, String(P.replyNote), X + Wd, ry, 15, { fam: MONO, col: this.DIM, a: prog(t, b.tDone + 0.25, b.tDone + 0.4), align: 'right' });
      }
    }
  }
}
