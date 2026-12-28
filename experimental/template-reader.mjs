import { selectBall } from './ball-locator.mjs?v=3.2';
// A small nearest-template classifier learned from this physical set's glyphs.
// Similarity is a shape score, not a probability. Ambiguous shapes are withheld.
export const GLYPH_SIZE = 32;
const popcount = v => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
export function describeGlyph(glyph, sourceWidth, angle = 0) {
  const w = glyph.x1 - glyph.x0 + 1, h = glyph.y1 - glyph.y0 + 1;
  const mask = new Uint8Array(w * h);
  for (const point of glyph.points) { const x = point % sourceWidth - glyph.x0, y = Math.floor(point / sourceWidth) - glyph.y0; if (x >= 0 && y >= 0 && x < w && y < h) mask[y * w + x] = 1; }
  const rows = new Uint32Array(GLYPH_SIZE), scale = 26 / Math.max(h, w * 1.05), cos = Math.cos(angle), sin = Math.sin(angle);
  let count = 0;
  for (let y = 0; y < GLYPH_SIZE; y++) for (let x = 0; x < GLYPH_SIZE; x++) {
    const dx = (x - 15.5) / scale, dy = (y - 15.5) / scale;
    const sx = Math.round(dx * cos + dy * sin + (w - 1) / 2), sy = Math.round(-dx * sin + dy * cos + (h - 1) / 2);
    if (sx >= 0 && sy >= 0 && sx < w && sy < h && mask[sy * w + sx]) { rows[y] |= 1 << x; count++; }
  }
  return { rows, count };
}
export function glyphSimilarity(a, b) {
  let overlap = 0;
  for (let y = 0; y < GLYPH_SIZE; y++) overlap += popcount(a.rows[y] & b.rows[y]);
  return a.count + b.count ? 2 * overlap / (a.count + b.count) : 0;
}
export function classifyGlyph(glyph, sourceWidth, templates, excludeSource = null) {
  const scores = new Float32Array(10);
  for (const degrees of [-10, 0, 10]) {
    const descriptor = describeGlyph(glyph, sourceWidth, degrees * Math.PI / 180);
    for (const template of templates) {
      if (template.source === excludeSource) continue;
      const score = glyphSimilarity(descriptor, template);
      if (score > scores[template.digit]) scores[template.digit] = score;
    }
  }
  const ranked = Array.from(scores, (score, digit) => ({ score, digit })).sort((a, b) => b.score - a.score);
  return { digit: ranked[0].digit, score: ranked[0].score, margin: ranked[0].score - ranked[1].score, runnerUp: ranked[1].digit };
}
export function recognizeTemplates(ball, sourceWidth, templates) {
  const glyphs = ball?.glyphs;
  if (!glyphs || glyphs.length < 1 || glyphs.length > 2 || glyphs.length !== ball.expectedDigits) return null;
  const results = [...glyphs].sort((a, b) => a.x0 - b.x0).map(glyph => classifyGlyph(glyph, sourceWidth, templates));
  if (results.some(r => r.score < .84 || r.margin < .055) || results[0].digit === 0) return null;
  const number = Number(results.map(r => r.digit).join(''));
  if (number < 1 || number > 90) return null;
  return { number, blank: false, method: 'template', score: Math.min(...results.map(r => r.score)), margin: Math.min(...results.map(r => r.margin)) };
}

// Rank clear learned shapes before noisy background regions, while still refusing
// two similarly sized, comparably plausible foreground balls.
export function chooseBall(candidates, sourceWidth, templates) {
  const known = candidates.map(ball => ({ ball, fast: recognizeTemplates(ball, sourceWidth, templates) })).filter(item => item.fast);
  const selected = selectBall(known.map(item => item.ball));
  if (selected.ambiguous) return selected;
  if (selected.ball) {
    const ball = selected.ball;
    const rivals = candidates.filter(other => other !== ball && other.score >= ball.score * .75);
    if (rivals.some(other => other.height >= ball.height * .75 && selectBall([other]).ball)) return { ball: null, ambiguous: true };
    return { ...selected, fast: known.find(item => item.ball === ball).fast };
  }
  return selectBall(candidates);
}

export function confirmOcr(sample, ball, sourceWidth, templates) {
  if (sample.number === null) return sample;
  if (!ball?.glyphs || ball.glyphs.length !== String(sample.number).length) return { number: null, blank: false, reason: 'Muestra las cifras completas y separadas.' };
  const digits = String(sample.number).split('').map(Number);
  const glyphs = [...ball.glyphs].sort((a, b) => a.x0 - b.x0);
  for (let i = 0; i < glyphs.length; i++) {
    const learned = classifyGlyph(glyphs[i], sourceWidth, templates);
    if (learned.score < .75 || learned.digit !== digits[i]) {
      return { number: null, blank: false, reason: 'Las lecturas no coinciden. Gira un poco la bola o ajusta el enfoque.' };
    }
  }
  return sample;
}
