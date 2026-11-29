// A custom plate: copy this file to scenes/<name>.ts and use { from: '…', scene: '<name>' } in timeline.ts.
// Extending Plate gives you for free: the background grid, the headline (the narration as kinetic type),
// the camera director, the transitions, the pen + sparks, punches and post.
// You only write build() (find word times, lay out, camera beats) and draw() (2D drawing per frame).
// RULES: draw() must be a pure function of t (no state that changes between frames, no Math.random()).
import { Plate, F, ease } from '@kit/plates/_base';
import type { Cam } from '@kit/plates/_base';

export default class CustomExample extends Plate {
  tA = 0;
  override build() {
    // a word from this plate's lines (throws a clear error if it is not there)
    this.tA = this.word('example').start;
    // the pen draws a line under the text when the word is said
    this.plot.add([{ x: -300, y: 40 }, { x: 300, y: 40 }], this.tA, this.tA + 0.4, 'signal', { pen: true, width: 4, ez: ease.inOutCubic });
    // camera beats: open close on the left of the word, snap to the whole on the word
    this.focus(this.ctx.start, -200, 0, 1.4);
    this.focus(this.tA - 0.05, 0, 0, 1.0);
    // a frame punch when the line lands
    this.punchAt(this.tA + 0.4);
  }
  override draw(ctx: CanvasRenderingContext2D, t: number, c: Cam) {
    const k = this.ap(t, this.tA, 0.5); // 0 -> 1 eased, starting at the word
    this.text(ctx, c, 'EXAMPLE', 0, 0, 160, { fam: F.archivo(112.5, 900), align: 'center', a: k, col: this.hotCol(t, this.tA, this.FG) });
    this.label(ctx, c, 'a custom plate', 0, 110, 20, { align: 'center', a: k });
  }
}
