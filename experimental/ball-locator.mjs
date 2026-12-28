// Locate dark printed digits on a light, approximately round foreground surface.
// All thresholds are relative to the visible camera image, not a particular photo.
export const MIN_DIGIT_RATIO = .032;
export const MAX_DIGIT_RATIO = .26;
export const BALL_OCR_SIZE = 256;

const median = values => values.slice().sort((a, b) => a - b)[Math.floor(values.length / 2)];
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const luminance = rgb => rgb[0] * .299 + rgb[1] * .587 + rgb[2] * .114;

function pixelPatch(data, width, height, x, y) {
  const rgb = [0, 0, 0]; let count = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const px = Math.round(x) + dx, py = Math.round(y) + dy;
    if (px < 0 || px >= width || py < 0 || py >= height) continue;
    const i = (py * width + px) * 4;
    for (let channel = 0; channel < 3; channel++) rgb[channel] += data[i + channel];
    count++;
  }
  return count ? rgb.map(value => value / count) : null;
}

function surfaceScore(group, data, width, height) {
  const glyphX = (group.x0 + group.x1) / 2, glyphY = (group.y0 + group.y1) / 2;
  const innerRadius = Math.max(group.height * .95, group.width * .67);
  let best = null;
  // The number may be printed below the centre or on a curved side of the ball.
  for (const ox of [0, -.55, .55]) for (const oy of [0, -.55, .55]) {
    const cx = glyphX + ox * group.height, cy = glyphY + oy * group.height;
    const inner = [], outer = [];
    for (let i = 0; i < 16; i++) {
      const angle = i * Math.PI / 8, dx = Math.cos(angle), dy = Math.sin(angle);
      const a = pixelPatch(data, width, height, cx + innerRadius * dx, cy + innerRadius * dy);
      const b = pixelPatch(data, width, height, cx + innerRadius * 1.65 * dx, cy + innerRadius * 1.65 * dy);
      if (a && b) { inner.push(a); outer.push(b); }
    }
    if (inner.length < 14) continue;
    const color = [0, 1, 2].map(channel => median(inner.map(rgb => rgb[channel])));
    const light = luminance(color), contrast = light - group.ink;
    const chroma = color.map(value => value - light);
    const uniformity = inner.filter(rgb => {
      const level = luminance(rgb);
      return distance(rgb, color) < 52 || (Math.max(...color) - Math.min(...color) < 55 && Math.abs(level - light) < 65 && distance(rgb.map(value => value - level), chroma) < 30);
    }).length / inner.length;
    const boundary = outer.filter(rgb => distance(rgb, color) > 40).length / outer.length;
    if (light < 108 || contrast < 60 || uniformity < .62 || boundary < .5) continue;
    const score = contrast * uniformity * (.5 + boundary);
    if (!best || score > best.score) best = { color, light, contrast, uniformity, boundary, radius: innerRadius * 1.35, score };
  }
  return best;
}

export function locateBalls(imageData, width, height) {
  const { data } = imageData, short = Math.min(width, height), stride = width + 1;
  if (!width || !height || data.length !== width * height * 4) return [];
  const gray = new Uint8Array(width * height), integral = new Uint32Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      gray[i] = Math.round(data[i * 4] * .299 + data[i * 4 + 1] * .587 + data[i * 4 + 2] * .114);
      row += gray[i]; integral[(y + 1) * stride + x + 1] = integral[y * stride + x + 1] + row;
    }
  }
  const radius = Math.max(4, Math.round(short * .025)), mask = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius), y1 = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius), x1 = Math.min(width, x + radius + 1), i = y * width + x;
      const mean = (integral[y1 * stride + x1] - integral[y0 * stride + x1] - integral[y1 * stride + x0] + integral[y0 * stride + x0]) / ((x1 - x0) * (y1 - y0));
      mask[i] = gray[i] < Math.min(115, mean - 32) ? 1 : 0;
    }
  }
  const components = [], queue = new Int32Array(width * height);
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] !== 1) continue;
    let head = 0, tail = 0, x0 = width, y0 = height, x1 = -1, y1 = -1, ink = 0;
    queue[tail++] = i; mask[i] = 2;
    while (head < tail) {
      const at = queue[head++], x = at % width, y = Math.floor(at / width);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); ink += gray[at];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const px = x + dx, py = y + dy;
        if (px < 0 || py < 0 || px >= width || py >= height) continue;
        const next = py * width + px;
        if (mask[next] === 1) { mask[next] = 2; queue[tail++] = next; }
      }
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, density = tail / (w * h);
    if (h < short * MIN_DIGIT_RATIO * .55 || h > short * MAX_DIGIT_RATIO || w < h * .18 || w > h * 2.15 || density < .25 || density > .86) continue;
    if (x0 < 2 || y0 < 2 || x1 > width - 3 || y1 > height - 3) continue;
    components.push({ x0, y0, x1, y1, width: w, height: h, ink: ink / tail, pixels: tail, points: queue.slice(0, tail) });
  }
  // Group adjacent glyphs before OCR so a dropped digit cannot become another ball.
  const parent = components.map((_, i) => i);
  function root(i) { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; }
  for (let i = 0; i < components.length; i++) for (let j = i + 1; j < components.length; j++) {
    const a = components[i], b = components[j], h = Math.max(a.height, b.height);
    const gap = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1) - 1;
    if (Math.min(a.height, b.height) / h < .55 || gap < -h * .35 || gap > h * .60 || Math.abs((a.y0 + a.y1) - (b.y0 + b.y1)) > h * 1.1) continue;
    parent[root(j)] = root(i);
  }
  const groups = new Map();
  components.forEach((value, i) => { const key = root(i); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(value); });
  const candidates = [];
  for (const members of groups.values()) {
    if (members.length > 2) continue;
    const x0 = Math.min(...members.map(c => c.x0)), x1 = Math.max(...members.map(c => c.x1));
    const y0 = Math.min(...members.map(c => c.y0)), y1 = Math.max(...members.map(c => c.y1));
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    if (h < short * MIN_DIGIT_RATIO || w > h * 2.1) continue;
    const pixels = members.reduce((n, c) => n + c.pixels, 0);
    const group = { x0, y0, x1, y1, width: w, height: h, ink: members.reduce((n, c) => n + c.ink * c.pixels, 0) / pixels,
      glyphs: members.map(c => ({ x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1, points: c.points })),
      expectedDigits: members.length === 2 || w > h * 1.05 ? 2 : 1 };
    const surface = surfaceScore(group, data, width, height);
    if (surface) candidates.push({ ...group, ...surface, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 });
  }
  return candidates.sort((a, b) => b.score - a.score).slice(0, 4);
}

export function sameBall(a, b) {
  return Boolean(a && b && Math.hypot(a.cx - b.cx, a.cy - b.cy) <= Math.max(a.height, b.height) * .5 && Math.min(a.height, b.height) / Math.max(a.height, b.height) > .72);
}

export function selectBall(candidates) {
  // Favor the largest clear foreground number. Similar-sized balls are ambiguous.
  const clear = candidates.filter(ball => ball.score >= 95 && ball.uniformity >= .75 && ball.boundary >= .625)
    .sort((a, b) => b.height - a.height);
  if (!clear.length) return { ball: null, ambiguous: false };
  if (clear.length > 1 && clear[1].height >= clear[0].height * .75) return { ball: null, ambiguous: true };
  return { ball: clear[0], ambiguous: false };
}

export function viewTransform({ frameWidth, frameHeight, videoWidth, videoHeight, zoom = 1, rotation = 0 }) {
  if (![frameWidth, frameHeight, videoWidth, videoHeight, zoom].every(value => Number.isFinite(value) && value > 0)) return null;
  const longest = Math.min(720, Math.max(videoWidth, videoHeight));
  const ratio = longest / Math.max(frameWidth, frameHeight);
  return { width: Math.round(frameWidth * ratio), height: Math.round(frameHeight * ratio),
    scale: ratio * Math.max(frameWidth / videoWidth, frameHeight / videoHeight) * zoom, angle: rotation * Math.PI / 180 };
}

// Normalize only the detected glyphs, retaining a small margin around both digits.
// Pure pixels keep the real-photo regression test on exactly the browser's path.
export function ballPixels(imageData, width, height, ball) {
  const size = BALL_OCR_SIZE, data = new Uint8ClampedArray(size * size * 4).fill(255);
  const scale = 100 / ball.height, margin = Math.ceil(ball.height * .12);
  const left = Math.max(0, ball.x0 - margin), top = Math.max(0, ball.y0 - margin);
  const right = Math.min(width - 1, ball.x1 + margin), bottom = Math.min(height - 1, ball.y1 + margin);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const sx = (x - (size - 1) / 2) / scale + ball.cx, sy = (y - (size - 1) / 2) / scale + ball.cy;
    if (sx < left || sx > right || sy < top || sy > bottom) continue;
    const x0 = Math.floor(sx), y0 = Math.floor(sy), x1 = Math.min(width - 1, x0 + 1), y1 = Math.min(height - 1, y0 + 1);
    const fx = sx - x0, fy = sy - y0, dest = (y * size + x) * 4;
    for (let c = 0; c < 3; c++) data[dest + c] =
      (imageData.data[(y0 * width + x0) * 4 + c] * (1 - fx) + imageData.data[(y0 * width + x1) * 4 + c] * fx) * (1 - fy) +
      (imageData.data[(y1 * width + x0) * 4 + c] * (1 - fx) + imageData.data[(y1 * width + x1) * 4 + c] * fx) * fy;
  }
  return { data, width: size, height: size };
}

export function ballFingerprint(imageData, width, height, ball) {
  if (!ball) return null;
  const result = new Uint8Array(24 * 24), side = Math.max(ball.height * 1.5, ball.width * 1.25);
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
    const px = Math.max(0, Math.min(width - 1, Math.round(ball.cx + (x / 23 - .5) * side)));
    const py = Math.max(0, Math.min(height - 1, Math.round(ball.cy + (y / 23 - .5) * side)));
    const i = (py * width + px) * 4;
    result[y * 24 + x] = Math.round(luminance(imageData.data.subarray(i, i + 3)));
  }
  return result;
}
