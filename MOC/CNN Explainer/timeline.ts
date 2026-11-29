// CNN Explainer v2 — the edit. One shot per idea; shots overlap with zoom-through transitions, the
// three chapter cards are full-frame slams (hard cuts), the running example is one handwritten 7.
import { timeline } from '@kit/timeline';

export const makeTimeline = timeline(import.meta.glob('./scenes/*.ts'), [
  // ── hook: the 7, then the same 7 as numbers, then the question
  { from: 'START', plate: 'image', params: { src: 'builtin:digit', title: 'YOU SEE THIS', emphasis: ['split'] } },
  { from: 'A computer cannot', plate: 'grid', params: { image: 'digit', numbersAt: 'numbers', title: 'THE COMPUTER SEES THIS', labelIn: 'BRIGHTNESS 0-255', emphasis: ['numbers.'] } },
  { from: 'So how does a machine', plate: 'statement', params: { emphasis: ['see?'], size: 120 } },
  { from: 'This is a CNN', plate: 'title', trans: 'flash', params: { title: 'CNN', kicker: 'EXPLAINER', sub: 'convolutional neural network', at: 'CNN', subAt: 'convolutional' } },
  // ── the running example falls apart into pixels, and pixels are numbers
  { from: 'Here is our handwritten seven', plate: 'image', params: { src: 'builtin:digit', pixelateAt: 'pixels', pixels: 28, emphasis: ['pixels.'],
      callouts: [{ text: 'our seven', x: 0.45, y: 0.72, at: 'seven' }] } },
  { from: 'Each pixel is one number', plate: 'grid', params: { image: 'digit', numbersAt: 'number', title: 'PIXELS ARE NUMBERS', labelIn: 'BRIGHTNESS 0-255', emphasis: ['brightness.'] } },
  // ── step one: convolution
  { from: 'Step one', plate: 'slam', params: { label: 'STEP 01 / 03', tag: '01' } },
  { from: 'A tiny 3×3 filter', plate: 'grid', params: { title: 'CONVOLUTION · 3×3 FILTER', kernel: [[1, 1, 1], [0, 0, 0], [-1, -1, -1]], slideAt: 'slides', slideEnd: 'map', labelOut: 'FEATURE MAP', emphasis: ['edges'] } },
  // ── step two: pooling
  { from: 'Step two', plate: 'slam', params: { label: 'STEP 02 / 03', tag: '02' } },
  { from: 'A small window keeps', plate: 'grid', params: { title: 'MAX POOLING · 2×2', mode: 'pool', slideAt: 'keeps', slideEnd: 'patch', labelOut: 'POOLED 4×4', emphasis: ['survives.'] } },
  // ── stacking
  { from: 'Now stack it', plate: 'stack', params: { title: 'CNN ARCHITECTURE', emphasis: ['abstract.'], items: [
      { text: 'Input', at: 'stack', h: 1, d: 0.05, note: '28×28' },
      { text: 'Conv', at: 'Again,', h: 0.92, d: 0.35, note: '32 maps' },
      { text: 'Pool', at: { at: 'again,', nth: 1 }, h: 0.55, d: 0.35, note: '14×14' },
      { text: 'Conv', at: { at: 'again.', nth: 2 }, h: 0.5, d: 0.75, note: '64 maps' },
      { text: 'Pool', at: 'deeper,', h: 0.28, d: 0.75, note: '7×7' } ] } },
  { from: 'Early layers see edges', plate: 'flow', params: { title: 'WHAT EACH LAYER SEES', items: [
      { text: 'Edges', at: 'edges.', note: 'early' }, { text: 'Curves', at: 'curves.', note: 'middle' }, { text: 'Shapes', at: 'shapes.', note: 'deep' } ] } },
  // ── step three: the decision
  { from: 'Step three', plate: 'slam', params: { label: 'STEP 03 / 03', tag: '03', skip: ['The'] } },
  { from: 'A dense layer turns', plate: 'chart', params: { title: 'TEN SCORES · ONE PER DIGIT', unit: '%', max: 100, highlight: 7, items: [
      { label: '0', value: 1, at: 'ten' }, { label: '1', value: 2, at: 'scores,' }, { label: '2', value: 1, at: 'one' }, { label: '3', value: 3, at: 'each' },
      { label: '4', value: 1, at: 'digit.' }, { label: '5', value: 1, at: 'highest' }, { label: '6', value: 0, at: 'score' }, { label: '7', value: 94, at: 'wins.' },
      { label: '8', value: 2, at: 'dense' }, { label: '9', value: 3, at: 'feature' } ] } },
  { from: 'Seven.', plate: 'slam', params: { label: 'PREDICTION', tag: '94%' } },
  // ── why a CNN: a paper plate for contrast
  { from: 'But why not just use', plate: 'compare', params: { paper: true, winner: 'right', leftAt: 'normal', rightAt: 'reuses', emphasis: ['millions'],
      left: { title: 'Normal network', items: [{ text: 'Every pixel to every neuron', at: 'wires' }, { text: 'Millions of weights', at: 'millions' }] },
      right: { title: 'CNN', items: [{ text: 'Same tiny filters everywhere', at: 'filters' }, { text: 'Far fewer weights', at: 'Far' }, { text: 'Learns much faster', at: 'faster' }] } } },
  { from: 'And it reads handwritten digits', plate: 'number', params: { value: 99, suffix: '%', at: '99%', label: 'accuracy on handwritten digits' } },
  // ── recap + close
  { from: 'So remember three steps', plate: 'bullets', params: { title: 'Three steps', items: [
      { text: 'Convolution', at: 'Convolution', note: 'finds patterns' }, { text: 'Pooling', at: 'Pooling', note: 'keeps what matters' }, { text: 'Dense', at: 'Dense', note: 'decides' } ] } },
  { from: 'That is how a machine', plate: 'end', params: { title: 'CNN', sub: 'how a machine learns to see', emphasis: ['see.'] } },
]);
