// NUMBER — one big number whose digits ROLL like an odometer onto their values on its word (a stat, a
// size, a count), landing left to right with a punch, with a label typed
// underneath and an accent rule. Good for "60,000 images", "99.2% accuracy", "3 layers".
// params: { value: 60000, at?: word (count starts), prefix?: '$', suffix?: '%', decimals?: 0, label?: 'TRAINING IMAGES',
//           sub?: 'small line under the label', paper?: bool, caption?: bool }
import { Plate, F, ease, clamp, setWorld, type Cam } from './_base';
import { measure } from '../../engine/type';

export default class NumberPlate extends Plate {
  tLand = 0; dur = 1.2; size = 260;
  fmt(v: number) {
    const d = Number(this.P.decimals ?? 0);
    const s = v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    return `${this.P.prefix ?? ''}${s}${this.P.suffix ?? ''}`;
  }
  override build() {
    if (this.P.value === undefined) throw new Error(`plate "${this.ctx.id}" (number): params.value is required`);
    this.tLand = this.tAt(this.P.at, this.ctx.start + 0.2);
    this.dur = Math.min(1.6, Math.max(0.6, (this.ctx.end - this.tLand) * 0.35));
    this.size = this.fit(this.fmt(Number(this.P.value)), F.archivo(112.5, 900), 1500, 300);
    const full = measure(this.fmt(Number(this.P.value)), F.archivo(112.5, 900), this.size);
    // sound: the odometer ticking while it rolls (faster, higher), a hit as it lands, a chime, keys for the label
    for (let i = 0, t = this.tLand - 0.1; t < this.tLand + this.dur - 0.05 && i < 40; i++, t += 0.05 + 0.03 * (i / 40)) this.sound(t, 'ui_tick', -27 + i * 0.12, { rate: 0.8 + 0.02 * i });
    this.sound(this.tLand + this.dur, 'impact_small', -13);
    this.sound(this.tLand + this.dur + 0.06, 'confirm_chime', -21);
    if (this.P.label) this.soundType(this.tLand + this.dur * 0.5, this.tLand + this.dur * 0.5 + 0.5, 'key_click', -28, 0.2, 0.06);
    this.focus(this.ctx.start, -full * 0.3, -40, 1.3);
    this.focus(this.tLand + this.dur * 0.5, 0, 0, 1.0);
    if (this.P.label) this.focus(this.tLand + this.dur + 0.5, -full * 0.15, 80, 1.12);
    this.punchAt(this.tLand + this.dur);
  }
  override draw(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    const P = this.P, v = Number(P.value);
    const fam = F.archivo(112.5, 900);
    const fin = this.fmt(v);
    const full = measure(fin, fam, this.size);
    const done = t >= this.tLand + this.dur;
    const a0 = this.ap(t, this.tLand - 0.15, 0.2);
    // odometer: every digit column spins and lands, left to right
    let x = -full / 2;
    const chars = Array.from(fin), nd = chars.filter((ch) => /\d/.test(ch)).length;
    let di = 0;
    for (const ch of chars) {
      const cw = measure(ch, fam, this.size);
      if (/\d/.test(ch)) {
        const tEnd = this.tLand + this.dur * (0.45 + 0.55 * (nd > 1 ? di / (nd - 1) : 1));
        const k = clamp((t - (this.tLand - 0.1)) / Math.max(0.1, tEnd - this.tLand + 0.1));
        const target = Number(ch) + 10 * (2 + di);
        const pos = target * ease.outCubic(k);
        const d0 = Math.floor(pos), f = pos - d0;
        const lh = this.size * 0.95;
        const col = done ? this.hotCol(t, this.tLand + this.dur, this.FG) : t >= tEnd ? this.FG : this.ACC;
        setWorld(ctx, c, 0, 0);
        ctx.save();
        ctx.beginPath(); ctx.rect(x - 4, 60 - this.size * 0.82, cw + 8, this.size * 0.98); ctx.clip();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.text(ctx, c, String(((d0 % 10) + 10) % 10), x, 60 - f * lh, this.size, { fam, col, a: a0 });
        this.text(ctx, c, String((((d0 + 1) % 10) + 10) % 10), x, 60 + (1 - f) * lh, this.size, { fam, col, a: a0 });
        ctx.restore();
        di++;
      } else this.text(ctx, c, ch, x, 60, this.size, { fam, col: done ? this.FG : this.ACC, a: a0 });
      x += cw;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const ra = this.ap(t, this.tLand + this.dur * 0.6, 0.5);
    this.rect(ctx, c, -full / 2, 100, full * ra, 4, { fill: this.ACC });
    if (P.label) this.label(ctx, c, this.typed(String(P.label), t, this.tLand + this.dur * 0.5, this.tLand + this.dur * 0.5 + 0.5), -full / 2, 160, 26, { col: this.FG });
    if (P.sub) this.text(ctx, c, String(P.sub), -full / 2, 215, 34, { fam: F.serif(400, true), col: this.DIM, a: this.ap(t, this.tLand + this.dur, 0.5) });
  }
  override post(t: number) {
    const p = t > this.tLand + this.dur ? Math.pow(0.5, (t - this.tLand - this.dur) / 0.1) : 0;
    return { bloom: 0.7, zoom: 1 + 0.02 * p };
  }
}
