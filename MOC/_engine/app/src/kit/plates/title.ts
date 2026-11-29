// TITLE — a big kinetic title. The letters drop in one by one, each stretching from narrow to wide, an accent rule is drawn under them,
// a small mono kicker types in above and an italic subtitle settles in below.
// params: { title: 'CNN', kicker?: 'EXPLAINER · PART 1', sub?: 'How machines learn to see',
//           at?: word (title lands on it; default: plate start), subAt?: word, paper?: bool, caption?: bool }
import { Plate, F, font, clamp, ease, prog, setWorld, rgba, type Cam } from './_base';
import { measure } from '../../engine/type';

export default class Title extends Plate {
  override headDefault = 'none' as const;
  tLand = 0; tSub = 0; size = 200; fam = F.archivo(112.5, 900); width = 0;
  override build() {
    const P = this.P;
    if (!P.title) throw new Error(`plate "${this.ctx.id}" (title): params.title is required`);
    this.tLand = this.tAt(P.at, this.ctx.start + 0.2);
    this.size = this.fit(String(P.title), this.fam, 1500, 260);
    this.width = measure(String(P.title), this.fam, this.size);
    this.tSub = this.tAt(P.subAt, this.tLand + 0.5 + 0.05 * String(P.title).length);
    const y = 40;
    this.plot.add([{ x: -this.width / 2, y: y + 40 }, { x: this.width / 2, y: y + 40 }], this.tLand + 0.35, this.tLand + 0.8, 'signal', { pen: true, width: 5, ez: ease.inOutCubic });
    // sound: the kicker typed, a riser into the landing, a tick per letter, the slam as the last letter lands
    const nT = String(P.title).length, tHit = this.tLand + 0.05 * Math.max(0, nT - 1) + 0.12;
    if (P.kicker) this.soundType(this.ctx.start + 0.1, this.ctx.start + 0.7, 'key_click', -28, -0.2, 0.06);
    if (this.tLand - this.ctx.start > 0.9) this.sound(this.tLand, 'riser', -21);
    for (let i = 0; i < nT; i++) this.sound(this.tLand + i * 0.045, 'ui_tick', -26, { rate: 0.85 + 0.04 * i });
    this.sound(tHit, 'impact_slam', -13, { length: 0.6 });
    if (P.sub) this.sound(this.tSub, 'whoosh_soft', -25);
    this.focus(this.ctx.start, -this.width * 0.25, -40, 1.25);
    this.focus(this.tLand + 0.05, 0, 10, 1.0);
    if (P.sub) this.focus(this.tSub, 0, 50, 1.06);
    this.punchAt(this.tLand + 0.05 * Math.max(0, String(P.title).length - 1) + 0.12);
  }
  override draw(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    const P = this.P, title = String(P.title);
    const y = 40;
    // letters drop in, staggered
    let x = -this.width / 2;
    for (let i = 0; i < title.length; i++) {
      const ch = title[i]!;
      const w = measure(ch, this.fam, this.size);
      const k = prog(t, this.tLand + i * 0.045, this.tLand + i * 0.045 + 0.45, ease.outExpo);
      if (k > 0) {
        const wd = [62, 75, 87.5, 100, 112.5][Math.min(4, Math.floor(k * 4.999))]!;
        const fam = F.archivo(wd, 900), gw = measure(ch, fam, this.size);
        setWorld(ctx, c, x + (w - gw) / 2, y - (1 - k) * 120, this.size / 100);
        ctx.font = font(fam, 100);
        const hot = clamp(1 - (t - this.tLand - i * 0.045) / 0.5);
        ctx.fillStyle = hot > 0 ? `rgba(255,255,255,${k})` : rgba(this.FG, k);
        ctx.fillText(ch, 0, 0);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
      x += w;
    }
    if (P.kicker) this.label(ctx, c, this.typed(String(P.kicker), t, this.ctx.start + 0.1, this.ctx.start + 0.7), -this.width / 2, y - this.size * 0.78, 22, { col: this.ACC });
    if (P.sub) {
      const k = this.ap(t, this.tSub, 0.6);
      this.text(ctx, c, String(P.sub), -this.width / 2, y + 110 + (1 - k) * 20, 52, { fam: F.serif(400, true), a: k * 0.92 });
    }
  }
  override post(t: number) {
    return { bloom: 0.75, zoom: 1 + 0.02 * Math.pow(0.5, Math.max(0, t - this.tLand - 0.3) / 0.1) * (t > this.tLand + 0.3 ? 1 : 0) };
  }
}
