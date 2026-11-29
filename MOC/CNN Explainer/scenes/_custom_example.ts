// A custom plate: copy this file to scenes/<name>.ts and use { from: '…', scene: '<name>' } in timeline.ts.
// Extending Plate gives you the background grid, the camera, the pen, the caption and post for free:
// you only write build() (find word times, lay out, camera keys) and draw() (2D drawing per frame).
// RULES: draw() must be a pure function of t (no state that changes between frames, no Math.random()).
import { Plate, F, ease, type Cam } from '@kit/plates/_base';

export default class CustomExample extends Plate {
  tA = 0;
  override build() {
    // a word from this plate's lines (throws a clear error if it is not there)
    this.tA = this.word('example').start;
    // the pen draws a line under the text when the word is said
    this.plot.add([{ x: -300, y: 40 }, { x: 300, y: 40 }], this.tA, this.tA + 0.4, 'signal', { pen: true, width: 4, ez: ease.inOutCubic });
    // camera: start a bit closer, settle on the word
    this.cam.keys = [];
    this.cam.key(this.ctx.start, 0, 0, 1.1).key(this.tA, 0, 0, 1.0, 0, ease.outExpo).key(this.ctx.end, 0, 0, 1.03, 0, ease.linear);
  }
  override draw(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    const k = this.ap(t, this.tA, 0.5); // 0 -> 1 eased, starting at the word
    this.text(ctx, c, 'EXAMPLE', 0, 0, 160, { fam: F.archivo(112.5, 900), align: 'center', a: k, col: this.hotCol(t, this.tA, this.FG) });
    this.label(ctx, c, 'a custom plate', 0, 110, 20, { align: 'center', a: k });
  }
}
