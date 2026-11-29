// SLAM — the attention grabber (the kit's "THIS. IS. CRAZY." moment). The whole frame becomes the
// accent colour; every spoken word of the shot slams in full-frame as huge black type, one word per
// word said (each at its own font width), the LAST word lands letter by letter, its letters stretching
// wide, and holds with a small shake; a corner label and a readout give it a print-sheet feel. At the
// end the colour field closes like a shutter. Cuts in and out are hard cuts (automatic).
// Use for 1-3 short punch lines per video ("Step one. Convolution.", "Seven.").
// params: { label?: 'STEP 01' (top-left corner), tag?: '01' (big mono number bottom-right),
//           skip?: ['the', 'a'] (words NOT to slam; they still count as said), texts?: { word: 'SHOWN' } }
import * as THREE from 'three';
import type { Frame, PostOverrides } from '../../engine/scene';
import { FSPass, W, H } from '../../engine/gl';
import { rgba } from '../../engine/palette';
import { layout } from '../../engine/type';
import { norm, type Word } from '../../engine/lyrics';
import { hash, frameIdx } from '../../engine/util';
import { Plate, F, font, measure, clamp, ease, prog, pulse, noise1, type Cam } from './_base';

const WIDTHS = [62, 75, 87.5, 100, 112.5, 125];
const FIELD = /* glsl */ `
uniform float t, k, close;
void main() {
  vec2 px = FRAG_PX;
  vec2 p = vUv - 0.5;
  vec3 col = C_SIGNAL * (1.0 + 0.12 * (0.5 - length(p * vec2(1.6, 1.0))));
  float h = hatch((px.x + px.y) / 9.0, 0.12 + 0.05 * snoise(px * 0.004 + t * 0.05));
  col = mix(col, C_BLOOD, 0.16 * h);
  col += C_EMBER * 0.25 * k * exp(-dot(p, p) * 6.0);
  float s = step(abs(vUv.y - 0.5), 0.5 * (1.0 - close));
  col = mix(C_INK, col, s);
  fragColor = vec4(col, 1.0);
}`;

interface S { w: Word; text: string; wd: number; size: number }

export default class Slam extends Plate {
  override headDefault = 'none' as const;
  field = new FSPass(FIELD, { t: { value: 0 }, k: { value: 0 }, close: { value: 0 } });
  slams: S[] = [];
  override build() {
    const P = this.P;
    const skip = new Set(((P.skip ?? []) as string[]).map(norm));
    const texts = (P.texts ?? {}) as Record<string, string>;
    const ws = this.words.filter((w) => !skip.has(norm(w.w)));
    if (!ws.length) throw new Error(`plate "${this.ctx.id}" (slam): no words in its lines`);
    ws.forEach((w, i) => {
      const last = i === ws.length - 1;
      let s = texts[w.w] ?? texts[norm(w.w)] ?? w.w.toUpperCase();
      s = s.replace(/[,;:!?…]+$/, '');
      if (!last) s = s.replace(/\.$/, '');
      const wd = last ? 125 : WIDTHS[(i * 3 + 1) % WIDTHS.length]!;
      const fam = F.archivo(wd, 900);
      const wid = measure(s, fam, 100) / 100;
      const size = Math.min(1560 / wid, 700);
      this.slams.push({ w, text: s, wd, size });
    });
    for (const s of this.slams) this.punchAt(s.w.start);
    // the kit's CRAZY: a small hit per word, a riser into the last word, the big slam on it
    const last = this.slams[this.slams.length - 1]!;
    this.slams.forEach((s, i) => { if (s !== last) this.sound(s.w.start - 0.005, 'impact_small', -15, { rate: 0.9 + 0.04 * i }); });
    this.sound(last.w.start - 0.03, 'riser', -23);
    this.sound(last.w.start - 0.005, 'impact_slam', -12, { length: 0.6 });
  }
  override draw() {}
  override render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t;
    const last = this.slams[this.slams.length - 1]!;
    const close = ease.inQuart(prog(t, this.ctx.end - 0.24, this.ctx.end));
    // entered by 'fill' the previous shot already filled the frame with the accent: no shutter opening
    const open = this.P._enter === 'fill' ? 1 : ease.outExpo(prog(t, this.ctx.start, this.ctx.start + 0.16));
    this.field.u.t!.value = t;
    this.field.u.k!.value = pulse(t, last.w.start, 0.2);
    this.field.u.close!.value = Math.max(close, 1 - open);
    this.field.render(renderer, out);
    const U = this.ui;
    U.clear();
    const c = U.ctx;
    c.textBaseline = 'alphabetic';
    let cur: S | null = null;
    // (the last word's letters start on its first sound: selecting it early would show an empty field)
    for (const s of this.slams) if (t >= s.w.start - (s === last ? 0 : 0.03)) cur = s;
    if (!cur && t >= this.ctx.start) cur = null;
    const sh = 1 - close;
    if (cur && cur !== last) {
      const age = t - cur.w.start;
      const sc = 1 + 0.25 * (1 - ease.outExpo(clamp(age / 0.16)));
      const fam = F.archivo(cur.wd, 900);
      c.font = font(fam, 100);
      const wid = (measure(cur.text, fam, 100) / 100) * cur.size;
      const x = W / 2 - (wid / 2) * sc, y = H / 2 + 0.35 * cur.size * sc;
      c.setTransform((cur.size / 100) * sc, 0, 0, (cur.size / 100) * sc, x, y);
      c.fillStyle = rgba('ink', 1);
      c.fillText(cur.text, 0, 0);
      c.setTransform(1, 0, 0, 1, 0, 0);
    }
    if (cur === last) {
      // the last word: letters land one by one, stretching through the widths, jittering
      const age = t - last.w.start;
      const lay = layout(last.text, F.archivo(125, 900), 100);
      const size = Math.min(1640 / (lay.width / 100), 760);
      const baseX = W / 2 - (lay.width / 200) * size, y = H / 2 + 0.35 * size;
      const n = lay.glyphs.length;
      const step = Math.min(0.06, Math.max(0.025, (last.w.end - last.w.start) / Math.max(1, n)));
      for (const g of lay.glyphs) {
        const ta = age - g.i * step;
        if (ta < 0 || g.ch === ' ') continue;
        const k = ease.outExpo(clamp(ta / 0.3));
        const wd = WIDTHS[Math.min(5, Math.floor(k * 5.999))]!;
        const fam = F.archivo(wd, 900);
        const gw = measure(g.ch, fam, 100);
        const cx = baseX + ((g.x + g.w / 2) / 100) * size;
        const jit = 6 * pulse(t, last.w.start + g.i * step, 0.12) * sh;
        const fi = frameIdx(t);
        const jx = (hash(g.i, fi, 1) - 0.5) * jit, jy = (hash(g.i, fi, 2) - 0.5) * jit;
        const sc = 1 + 0.3 * (1 - ease.outExpo(clamp(ta / 0.15)));
        c.setTransform((size / 100) * sc, 0, 0, (size / 100) * sc, cx - (gw / 200) * size * sc + jx, y + jy);
        c.font = font(fam, 100);
        c.fillStyle = rgba('ink', 1);
        c.fillText(g.ch, 0, 0);
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
    }
    // corner furniture
    c.globalAlpha = sh * open;
    const id: Cam = { cx: 0, cy: 0, z: 1, roll: 0 };
    if (this.P.label) this.label(c, id, String(this.P.label), -W / 2 + 72, -H / 2 + 90, 15, { col: rgba('ink', 0.85) });
    this.label(c, id, this.words.map((w) => w.w).join(' ').slice(0, 48), -W / 2 + 72, -H / 2 + 114, 13, { col: rgba('ink', 0.5) });
    if (this.P.tag) {
      c.font = font(F.mono(500), 64);
      c.fillStyle = rgba('ink', 0.9);
      c.textAlign = 'right';
      c.fillText(String(this.P.tag), W - 72, H - 84);
      c.textAlign = 'left';
      c.fillStyle = rgba('ink', 0.35);
      c.fillRect(W - 72 - 240, H - 66, 240, 1);
      const v = clamp((t - this.ctx.start) / Math.max(0.1, last.w.end - this.ctx.start));
      c.fillStyle = rgba('ink', 1);
      c.fillRect(W - 72 - 240, H - 67, 240 * v, 3);
    }
    c.globalAlpha = 1;
    comp.draw(renderer, U.upload(), out);
    const lastK = pulse(t, last.w.start, 0.1);
    const kick = Math.max(...this.slams.map((s) => pulse(t, s.w.start, 0.07)));
    const shk = 14 * lastK * sh;
    return {
      bloom: 0.4, bloomThreshold: 1.2, vignette: 0.3, grain: 0.06, zoom: 1 + 0.025 * kick,
      shake: [shk * noise1(t * 50, 1), shk * noise1(t * 50, 2)], ca: 1.2 + 3 * lastK,
    };
  }
}
