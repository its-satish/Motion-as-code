// IMAGE — a picture in a technical frame with a slow push-in; optional pixelation on a word (the image
// turns into its grid of pixels) and callouts (dot + leader line + label) that the pen draws on words.
// params: { src: 'photo.png' (a file in the project's assets/ folder) or 'builtin:digit' (a handwritten 7, 28×28),
//           title?: 'INPUT IMAGE', pixelateAt?: word, pixels?: 28 (grid size when pixelated),
//           callouts?: [{ text: 'edges', x: 0.3, y: 0.4 (0..1 inside the image), at?: word }, …],
//           paper?: bool, caption?: bool }
import { Plate, F, ease, clamp, setWorld, rgba, type Cam } from './_base';

interface Callout { text: string; x: number; y: number; t: number; lx: number; ly: number }

function builtinDigit(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 280;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#000'; c.fillRect(0, 0, 280, 280);
  c.strokeStyle = '#fff'; c.lineWidth = 30; c.lineCap = 'round'; c.lineJoin = 'round';
  c.filter = 'blur(6px)';
  c.beginPath(); c.moveTo(62, 66); c.lineTo(214, 60); c.quadraticCurveTo(170, 130, 120, 226); c.stroke();
  c.beginPath(); c.moveTo(108, 146); c.lineTo(186, 142); c.stroke();
  return cv;
}

export default class ImagePlate extends Plate {
  img: CanvasImageSource | null = null;
  iw = 1; ih = 1;
  small: HTMLCanvasElement | null = null;
  box = { x: -400, y: -330, w: 800, h: 600 };
  tPix = Infinity; pixels = 28;
  calls: Callout[] = [];
  override async init() {
    const src = String(this.ctx.params?.src ?? '');
    if (!src) throw new Error(`plate "${this.ctx.id}" (image): params.src is required ('file.png' in assets/ or 'builtin:digit')`);
    if (src === 'builtin:digit') {
      const cv = builtinDigit();
      this.img = cv; this.iw = cv.width; this.ih = cv.height;
    } else {
      const im = new Image();
      im.src = `assets/${src.replace(/^assets\//, '')}`;
      try { await im.decode(); } catch { throw new Error(`plate "${this.ctx.id}" (image): cannot load assets/${src} (put the file in the project's assets/ folder)`); }
      this.img = im; this.iw = im.naturalWidth; this.ih = im.naturalHeight;
    }
    super.init();
  }
  override build() {
    const P = this.P;
    const maxW = (P.callouts ?? []).length ? 900 : 1100, maxH = 600;
    const s = Math.min(maxW / this.iw, maxH / this.ih);
    const w = this.iw * s, h = this.ih * s;
    this.box = { x: ((P.callouts ?? []).length ? -560 : -w / 2), y: -h / 2 - 40, w, h };
    this.pixels = Math.max(4, Math.min(64, Number(P.pixels ?? 28)));
    if (P.pixelateAt !== undefined) {
      this.tPix = this.word(P.pixelateAt).start;
      const cv = document.createElement('canvas');
      const ar = this.ih / this.iw;
      cv.width = this.pixels; cv.height = Math.max(1, Math.round(this.pixels * ar));
      const c = cv.getContext('2d')!;
      c.imageSmoothingEnabled = true;
      c.drawImage(this.img!, 0, 0, cv.width, cv.height);
      this.small = cv;
    }
    const raw = (P.callouts ?? []) as { text: string; x: number; y: number; at?: string }[];
    raw.forEach((r, i) => {
      const t = this.tAt(r.at, this.spread(raw.length, i) + 0.4) - 0.1;
      const px = this.box.x + clamp(r.x) * w, py = this.box.y + clamp(r.y) * h;
      const lx = this.box.x + w + 90, ly = this.box.y + 60 + i * Math.min(120, (h - 60) / Math.max(1, raw.length - 1 || 1));
      this.calls.push({ text: r.text, x: px, y: py, t, lx, ly });
      this.plot.add([{ x: px, y: py }, { x: lx - 20, y: ly }, { x: lx - 4, y: ly }], t, t + 0.3, 'signal', { pen: true, width: 2, ez: ease.inOutCubic });
    });
    // sound: the picture slides in, crumbles into pixels with a scan, a pen line + tick per callout
    this.sound(this.ctx.start + 0.05, 'projector_click', -20);
    if (Number.isFinite(this.tPix)) { this.sound(this.tPix, 'scan_sweep', -19, { length: 0.8 }); this.sound(this.tPix + 0.1, 'falling_pieces', -20); }
    this.calls.forEach((cl) => { this.sound(cl.t, 'pen_line', -22, { length: 0.3, pan: 0.4 }); this.sound(cl.t + 0.3, 'ui_tick', -24, { pan: 0.4 }); });
    const cx = this.box.x + this.box.w / 2 + (raw.length ? 180 : 0), cy = this.box.y + this.box.h / 2 + 10;
    const bx = this.box.x + this.box.w / 2, by = this.box.y + this.box.h / 2;
    this.focus(this.ctx.start, bx, by, 1.35);
    this.focus(this.ctx.start + 0.9, cx, cy, 1.0);
    if (Number.isFinite(this.tPix)) {
      // dive into the picture as it falls apart into pixels, then pull back
      this.focus(this.tPix - 0.05, this.box.x + this.box.w * 0.62, this.box.y + this.box.h * 0.3, 2.6);
      this.focus(this.tPix + 1.4, cx, cy, 1.02);
      this.punchAt(this.tPix + 0.1);
    }
    this.calls.forEach((cl) => this.focus(cl.t, (cl.x + cl.lx) / 2 + 60, (cl.y + cl.ly) / 2, 1.2));
  }
  override draw(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    const P = this.P, b = this.box;
    const k = this.ap(t, this.ctx.start + 0.05, 0.6);
    const pix = this.small ? ease.inOutCubic(clamp((t - this.tPix) / 0.5)) : 0;
    setWorld(ctx, c, 0, 0);
    ctx.globalAlpha = k;
    ctx.imageSmoothingEnabled = true;
    if (pix < 1) ctx.drawImage(this.img!, b.x, b.y, b.w, b.h);
    if (pix > 0 && this.small) {
      ctx.globalAlpha = k * pix;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.small, b.x, b.y, b.w, b.h);
      ctx.imageSmoothingEnabled = true;
      // the pixel grid
      ctx.globalAlpha = pix * 0.5;
      ctx.strokeStyle = rgba(this.paper ? 'bone' : 'ink', 1);
      ctx.lineWidth = 1 / c.z;
      const nx = this.small.width, ny = this.small.height;
      ctx.beginPath();
      for (let i = 1; i < nx; i++) { const x = b.x + (b.w * i) / nx; ctx.moveTo(x, b.y); ctx.lineTo(x, b.y + b.h); }
      for (let j = 1; j < ny; j++) { const y = b.y + (b.h * j) / ny; ctx.moveTo(b.x, y); ctx.lineTo(b.x + b.w, y); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = rgba(this.FG, 0.7 * k);
    ctx.lineWidth = 1.5 / c.z;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    // corner ticks
    ctx.strokeStyle = rgba(this.ACC, k);
    ctx.lineWidth = 3 / c.z;
    for (const [x, y, sx, sy] of [[b.x, b.y, 1, 1], [b.x + b.w, b.y, -1, 1], [b.x, b.y + b.h, 1, -1], [b.x + b.w, b.y + b.h, -1, -1]] as const) {
      ctx.beginPath(); ctx.moveTo(x + sx * 26, y); ctx.lineTo(x, y); ctx.lineTo(x, y + sy * 26); ctx.stroke();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const title = String(P.title ?? (pix > 0.5 ? `${this.pixels} × ${this.small?.height ?? this.pixels} PIXELS` : 'INPUT IMAGE'));
    this.label(ctx, c, title, b.x, b.y - 18, 16, { a: k, col: pix > 0.5 ? this.ACC : this.DIM });
    for (const cl of this.calls) {
      const a = this.ap(t, cl.t + 0.25, 0.3);
      setWorld(ctx, c, 0, 0);
      ctx.fillStyle = rgba(this.ACC, this.ap(t, cl.t, 0.15));
      if (t >= cl.t) { ctx.beginPath(); ctx.arc(cl.x, cl.y, 7, 0, Math.PI * 2); ctx.fill(); }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.text(ctx, c, this.typed(cl.text, t, cl.t + 0.25, cl.t + 0.25 + 0.03 * cl.text.length + 0.1), cl.lx, cl.ly + 12, 36, { fam: F.archivo(100, 700), col: this.hotCol(t, cl.t + 0.2, this.FG, a) });
    }
  }
}
