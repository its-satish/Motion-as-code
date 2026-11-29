// The edit, as a list of shots. Each shot starts at a script line (`from`: any words of that line)
// and runs until the next shot starts; the last runs to the end of the voiceover. Every cut sits in
// the pause just before its line (0.18 s before the first word, less if the pause is short).
// Transitions (`trans`, how a shot comes in), defaults as in the kit:
//   'dive'  (default) match cut: the old shot dives into its last revealed thing, hard cut at full
//           zoom, the new shot pulls out from its first thing.
//   'fill'  (default INTO a slam) an accent disc grows from the last revealed thing to fill the frame.
//   'cut'   (default OUT of a slam, and where the surface changes dark <-> paper) a hard cut.
//   'whip'  both pan fast sideways (the next step of the same idea).
//   'zoom'  zoom-blur dissolve.   'flash'  zoom + a white flash (once: the title).
//
//   import { timeline } from '@kit/timeline';
//   export const makeTimeline = timeline(import.meta.glob('./scenes/*.ts'), [
//     { from: 'START', plate: 'title', params: { title: 'CNN', kicker: 'EXPLAINER' } },
//     { from: 'A computer sees', plate: 'grid', params: { image: 'digit', numbersAt: 'numbers' } },
//     { from: 'Here is my own', scene: 'myscene' },          // a custom plate: scenes/myscene.ts
//   ]);
import type { TimelineEntry } from '../engine/engine';
import type { SceneClass } from '../engine/scene';
import type { Lyrics } from '../engine/lyrics';
import type { AudioData } from '../engine/audio';
import type { PostOverrides } from '../engine/scene';

const PLATES = import.meta.glob<{ default: SceneClass }>('./plates/*.ts');
export const PLATE_NAMES = ['title', 'statement', 'bullets', 'flow', 'stack', 'grid', 'chart', 'compare', 'image', 'number', 'end', 'slam',
  'kinetic', 'write', 'typed', 'diagram', 'form', 'define'] as const;
type TransName = 'zoom' | 'whip' | 'flash' | 'cut' | 'dive' | 'fill';
export type PlateName = (typeof PLATE_NAMES)[number];

export interface Shot {
  /** 'START' for the first shot, otherwise words from the line this shot starts on. */
  from: string;
  /** Which occurrence of `from` if several lines contain it (0 = first). */
  nth?: number;
  /** A ready-made plate … */
  plate?: PlateName;
  /** … or a custom scene file in the project's scenes/ folder (name without .ts). */
  scene?: string;
  /** Settings handed to the plate / scene as ctx.params. */
  params?: Record<string, any>;
  /** Post-processing overrides for this shot. */
  post?: PostOverrides;
  /** How this shot comes in: 'dive' (default), 'fill' (default into a slam), 'cut', 'whip', 'zoom', 'flash'. */
  trans?: TransName;
  /** Optional id (defaults to plate/scene name + index). */
  id?: string;
}

export function timeline(scenes: Record<string, () => Promise<{ default: SceneClass }>>, shots: Shot[]) {
  return (ly: Lyrics, au: AudioData): TimelineEntry[] => {
    if (!shots.length) throw new Error('timeline: no shots');
    // a shot's line = the nth line AFTER the previous shot's line that contains `from`
    let after = -1;
    const lineOf = (q: string, nth: number, i: number) => {
      const hits = ly.find(q).filter((l) => l.i > after);
      const l = hits[nth];
      if (!l) throw new Error(`timeline: shot ${i + 1}: no line after the previous shot contains "${q}"${nth ? ` (nth ${nth})` : ''}. Copy words exactly from the line in script.txt (display form, e.g. CNN not C N N).`);
      after = l.i;
      return l;
    };
    const cut = (l: ReturnType<typeof ly.get>) => {
      const prev = ly.lines[l.i - 1];
      const gap = prev ? l.start - prev.end : 1;
      return Math.max(0, l.start - Math.min(0.18, Math.max(0.04, gap * 0.45)));
    };
    const starts = shots.map((s, i) => {
      if (i === 0) return 0;
      if (!s.from || s.from === 'START') throw new Error(`timeline: shot ${i + 1} needs "from" (words of the line it starts on)`);
      return cut(lineOf(s.from, s.nth ?? 0, i));
    });
    starts.forEach((s, i) => {
      if (i > 0 && s <= starts[i - 1]! + 0.4)
        throw new Error(`timeline: shot ${i + 1} ("${shots[i]!.from}") starts at ${s.toFixed(2)}s, not after shot ${i} (${starts[i - 1]!.toFixed(2)}s). Shots must follow the script order, one line or more apart.`);
    });
    const isSlam = (i: number) => shots[i]?.plate === 'slam';
    const onPaper = (i: number) => shots[i]?.plate === 'form' || !!shots[i]?.params?.paper;
    const trans: TransName[] = shots.map((s, i) => {
      if (i === 0) return 'cut';
      if (isSlam(i)) return s.trans === 'cut' ? 'cut' : 'fill';
      if (s.trans) return s.trans === 'fill' ? 'dive' : s.trans;
      if (isSlam(i - 1) || onPaper(i) !== onPaper(i - 1)) return 'cut';
      return 'dive';
    });
    const ends = shots.map((_, i) => (i + 1 < shots.length ? starts[i + 1]! : au.duration));
    // overlap: the new shot starts `pre` s before its cut, the old one runs `post` s past it
    // (match cuts and hard cuts do not overlap: the cut happens at full zoom / full colour)
    const ov = (i: number) => {
      if (i === 0 || trans[i] === 'cut' || trans[i] === 'dive' || trans[i] === 'fill') return { pre: 0, post: 0 };
      const room = Math.min(starts[i]! - starts[i - 1]!, ends[i]! - starts[i]!);
      const k = Math.min(1, room / 2.5);
      return { pre: 0.12 * k, post: 0.24 * k };
    };
    return shots.map((s, i) => {
      let load: () => Promise<{ default: SceneClass }>;
      if (s.plate) {
        const m = PLATES[`./plates/${s.plate}.ts`];
        if (!m) throw new Error(`timeline: unknown plate "${s.plate}". Plates: ${PLATE_NAMES.join(', ')}`);
        load = m;
      } else if (s.scene) {
        const key = Object.keys(scenes).find((k) => k.endsWith(`/scenes/${s.scene}.ts`));
        if (!key) throw new Error(`timeline: scene file scenes/${s.scene}.ts not found`);
        load = scenes[key]!;
      } else throw new Error(`timeline: shot ${i + 1} needs "plate" or "scene"`);
      const id = s.id ?? `${String(i + 1).padStart(2, '0')}-${s.plate ?? s.scene}`;
      const a = ov(i), b = i + 1 < shots.length ? ov(i + 1) : { pre: 0, post: 0 };
      const params = { ...(s.params ?? {}), _win: [starts[i]!, ends[i]!], _enter: trans[i], _exit: i + 1 < shots.length ? trans[i + 1] : 'none' };
      return { id, load, start: Math.max(0, starts[i]! - a.pre), end: Math.min(au.duration, ends[i]! + b.post), params, post: s.post };
    });
  };
}
