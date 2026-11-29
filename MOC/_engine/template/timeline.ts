// The edit: one shot per idea. Each shot starts at a script line ("from": words of that line) and runs
// until the next shot. Plates: write kinetic typed diagram form define slam statement title bullets flow
// stack grid chart compare image number end.
// Custom plate: { from: '…', scene: 'name' } loads scenes/name.ts.  See the MOC skill for every plate's params.
import { timeline } from '@kit/timeline';

export const makeTimeline = timeline(import.meta.glob('./scenes/*.ts'), [
  { from: 'START', plate: 'statement' },
]);
