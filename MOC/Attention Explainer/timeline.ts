// Attention Explainer — Query, Key, Value. One running example (the cat sat on the mat because
// it was tired) carried through every shot; three chapter slams (Q, K, V); a labeled Q·K attention
// matrix (custom scene); one paper contrast. Lines are short (<=6 words) for fast kinetic cuts.
import { timeline } from '@kit/timeline';

export const makeTimeline = timeline(import.meta.glob('./scenes/*.ts'), [
  // ── hook: the sentence, the twist, the name of the trick (one staccato statement shot)
  { from: 'Read this sentence.', plate: 'statement', params: { emphasis: ['attention.'] } },
  // ── name the topic
  { from: 'This is attention.', plate: 'title', trans: 'flash', params: { title: 'ATTENTION', kicker: 'INSIDE EVERY LANGUAGE MODEL', sub: 'query · key · value', at: 'attention.' } },
  { from: 'Three ideas', plate: 'flow', params: { title: 'THREE IDEAS', items: [
      { text: 'Query', at: 'Query,' }, { text: 'Key', at: 'key,' }, { text: 'Value', at: 'value.' } ] } },
  // ── reframe the running example
  { from: 'Here is our sentence again.', plate: 'statement', params: { emphasis: ['question.'] } },
  // ── step one: query
  { from: 'Step one', plate: 'slam', params: { label: 'STEP 1 / 3', tag: 'Q' } },
  { from: 'The word it sends', plate: 'statement', params: { emphasis: ['query:'] } },
  // ── step two: key
  { from: 'Step two', plate: 'slam', params: { label: 'STEP 2 / 3', tag: 'K' } },
  { from: 'Every other word holds a key', plate: 'compare', params: { vs: 'KEY VS KEY', leftAt: 'Cat\'s', rightAt: 'Mat\'s', emphasis: ['noun,'],
      left: { title: 'CAT', items: [{ text: 'Noun, animal, subject', at: 'noun,' }] },
      right: { title: 'MAT', items: [{ text: 'Flat object, a place', at: 'flat' }] } } },
  // ── matching: the labeled Q·K attention matrix, then softmax weights
  { from: 'Step three', scene: 'qk_matrix', params: { title: 'Q · K ATTENTION MATRIX', revealAt: 'product.', emphasis: ['product.'],
      words: ['IT', 'CAT', 'SAT', 'MAT', 'TIRED'], highlightRow: 0, highlightCol: 1,
      values: [
        [0.05, 0.65, 0.05, 0.08, 0.17],
        [0.10, 0.40, 0.20, 0.10, 0.20],
        [0.15, 0.30, 0.35, 0.10, 0.10],
        [0.10, 0.15, 0.15, 0.50, 0.10],
        [0.45, 0.15, 0.10, 0.10, 0.20],
      ] } },
  { from: 'A closer match', plate: 'chart', params: { title: 'SOFTMAX WEIGHTS', unit: '%', max: 100, highlight: 0, emphasis: ['softmax'], items: [
      { label: 'Cat', value: 60 }, { label: 'Tired', value: 20 }, { label: 'Sat', value: 12 }, { label: 'Mat', value: 8, at: 'one.' } ] } },
  // ── step three (named): value
  { from: 'Step four', plate: 'slam', params: { label: 'STEP 3 / 3', tag: 'V' } },
  { from: 'Each word also carries a value', plate: 'chart', params: { paper: true, title: 'VALUE BLEND', unit: '%', max: 100, highlight: 0, emphasis: ['dominates,'],
      items: [ { label: 'Cat', value: 60, at: 'dominates,' }, { label: 'Tired', value: 20 }, { label: 'Sat', value: 12 }, { label: 'Mat', value: 8 } ] } },
  // ── payoff
  { from: 'Attention.', plate: 'slam', params: { label: 'RESULT', tag: 'IT = CAT' } },
  { from: 'That blend becomes', plate: 'flow', params: { title: 'RESOLVED', emphasis: ['cat.'], items: [
      { text: 'IT', at: 'it,' }, { text: 'CAT', at: 'cat.' } ] } },
  // ── why it matters
  { from: 'Every word does this', plate: 'statement', params: { emphasis: ['once.'] } },
  { from: 'This is the exact mechanism', plate: 'flow', params: { title: 'SAME MECHANISM', emphasis: ['GPT,'], items: [
      { text: 'Words In', at: 'mechanism' }, { text: 'GPT', at: 'GPT,' }, { text: 'Meaning Out', at: 'context' } ] } },
  { from: 'No lookup table', plate: 'statement', params: { emphasis: ['math'] } },
  // ── recap + close
  { from: 'So remember three names', plate: 'bullets', params: { title: 'ONE TRICK', items: [
      { text: 'Query asks', at: 'Query' }, { text: 'Key answers', at: 'Key' }, { text: 'Value delivers', at: 'Value' } ] } },
  { from: 'That is how', plate: 'end', params: { title: 'ATTENTION', sub: 'query asks · key answers · value delivers', emphasis: ['pointing'] } },
]);
