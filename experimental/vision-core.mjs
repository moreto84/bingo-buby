// Pure recognition checks shared by the camera controller and the tests.
export const FRAME_SIZE = 480;
export const OCR_SIZE = 180;
export const GUIDE_RATIO = 0.62;
export const MIN_CONFIDENCE = 78;

export function parseNumber(text) {
  const value = String(text ?? '').trim();
  return /^(?:[1-9]|[1-8][0-9]|90)$/.test(value) ? Number(value) : null;
}

export function readCandidate(data, size = OCR_SIZE, expectedDigits = null) {
  const text = String(data?.text ?? '').trim();
  const number = parseNumber(text);
  if (number === null) return { number: null, blank: text === '', reason: 'Muestra un solo número del 1 al 90.' };
  if (expectedDigits !== null && String(number).length !== expectedDigits) {
    return { number: null, blank: false, reason: 'Muestra el número completo: falta una cifra o sobra otra.' };
  }
  const words = (data.blocks || []).flatMap(block => (block.paragraphs || [])
    .flatMap(paragraph => (paragraph.lines || []).flatMap(line => line.words || [])))
    .filter(word => String(word.text || '').trim());
  // Never join separate words: two balls or a cropped second digit are unsafe.
  if (words.length !== 1 || parseNumber(words[0].text) !== number) {
    return { number: null, blank: false, reason: 'Muestra un solo número, completo.' };
  }
  const word = words[0], box = word.bbox;
  const confidence = Math.min(Number(data.confidence), Number(word.confidence));
  if (!Number.isFinite(confidence) || confidence < MIN_CONFIDENCE) {
    return { number: null, blank: false, reason: 'Lectura dudosa. Ajusta la luz o el enfoque.' };
  }
  if (!box || box.x0 < size * .035 || box.y0 < size * .035 || box.x1 > size * .965 || box.y1 > size * .965) {
    return { number: null, blank: false, reason: 'Aleja un poco la bola: el número debe verse entero.' };
  }
  const height = box.y1 - box.y0, cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
  if (height < size * .22 || Math.abs(cx - size / 2) > size * .24 || Math.abs(cy - size / 2) > size * .24) {
    return { number: null, blank: false, reason: 'Mantén el número completo y enfocado.' };
  }
  return { number, confidence, blank: false, reason: '' };
}

export function imageDistance(a, b) {
  if (!a || !b || a.length !== b.length || !a.length) return 1;
  let total = 0;
  for (let i = 0; i < a.length; i++) total += Math.abs(a[i] - b[i]);
  return total / (a.length * 255);
}

export class RecognitionGate {
  constructor({ reads = 3, holdMs = 1400, maxGapMs = 3500, clearReads = 3, clearMs = 1200 } = {}) {
    Object.assign(this, { reads, holdMs, maxGapMs, clearReads, clearMs });
    this.reset();
  }
  reset() {
    this.number = null; this.count = 0; this.firstAt = 0; this.lastAt = 0;
    this.locked = null; this.acceptedImage = null; this.emptyCount = 0; this.emptyAt = 0;
  }
  interrupt() { this.number = null; this.count = 0; this.lastAt = 0; this.emptyCount = 0; }
  lock(number, fingerprint) {
    this.locked = number; this.acceptedImage = fingerprint?.slice();
    this.interrupt();
  }
  observe(sample, fingerprint, now) {
    if (this.locked !== null) {
      if (sample.blank && imageDistance(fingerprint, this.acceptedImage) >= .09) {
        if (!this.emptyCount || now - this.lastAt > this.maxGapMs) { this.emptyCount = 0; this.emptyAt = now; }
        this.emptyCount++; this.lastAt = now;
        if (this.emptyCount >= this.clearReads && now - this.emptyAt >= this.clearMs) {
          this.reset(); return { state: 'ready' };
        }
      } else this.emptyCount = 0;
      return { state: 'locked', number: this.locked };
    }
    if (sample.number === null) { this.interrupt(); return { state: 'searching', reason: sample.reason }; }
    if (sample.number !== this.number || now - this.lastAt > this.maxGapMs) {
      this.number = sample.number; this.count = 0; this.firstAt = now;
    }
    this.count++; this.lastAt = now;
    if (this.count >= this.reads && now - this.firstAt >= this.holdMs) {
      this.lock(sample.number, fingerprint);
      return { state: 'accepted', number: sample.number };
    }
    return { state: 'candidate', number: sample.number,
      progress: Math.min(this.count / this.reads, (now - this.firstAt) / this.holdMs, 1) };
  }
}

export function cropTransform({ frameWidth, frameHeight, videoWidth, videoHeight, zoom = 1, rotation = 0 }) {
  if (![frameWidth, frameHeight, videoWidth, videoHeight, zoom].every(value => Number.isFinite(value) && value > 0)) return null;
  const guideSide = Math.min(frameWidth, frameHeight) * GUIDE_RATIO;
  // Match object-fit: cover followed by the same CSS rotation and zoom as the preview.
  return { guideSide, scale: FRAME_SIZE / guideSide * Math.max(frameWidth / videoWidth, frameHeight / videoHeight) * zoom,
    angle: rotation * Math.PI / 180 };
}

export function enhanceContrast(imageData) {
  const data = imageData.data, histogram = new Uint32Array(256);
  const gray = new Uint8Array(data.length / 4);
  for (let i = 0; i < gray.length; i++) {
    gray[i] = Math.round(data[i * 4] * .299 + data[i * 4 + 1] * .587 + data[i * 4 + 2] * .114);
    histogram[gray[i]]++;
  }
  // Otsu threshold removes colored ball shading while preserving dark printed digits.
  let total = 0;
  for (let i = 0; i < 256; i++) total += i * histogram[i];
  let weight = 0, sum = 0, bestVariance = -1, threshold = 127;
  for (let i = 0; i < 255; i++) {
    weight += histogram[i]; sum += i * histogram[i];
    const remaining = gray.length - weight;
    if (!weight || !remaining) continue;
    const difference = sum / weight - (total - sum) / remaining;
    const variance = weight * remaining * difference * difference;
    if (variance > bestVariance) { bestVariance = variance; threshold = i; }
  }
  for (let i = 0; i < gray.length; i++) {
    const value = gray[i] > threshold ? 255 : 0;
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = value;
  }
  return imageData;
}

export function inkCrop(imageData, width, height) {
  let x0 = width, y0 = height, x1 = -1, y1 = -1, count = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (imageData.data[(y * width + x) * 4] < 128) {
      count++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  }
  if (count < width * height * .008 || count > width * height * .6 ||
      x0 < width * .035 || x1 > width * .965 || y0 < height * .035 || y1 > height * .965 || y1 - y0 < height * .22) return null;
  return { x0, y0, width: x1 - x0 + 1, height: y1 - y0 + 1, scale: 80 / (y1 - y0 + 1), padding: 20 };
}

export function remapCropResult(data, crop) {
  // Validate the position and size in the original guide, not in the padded crop.
  return { ...data, blocks: (data.blocks || []).map(block => ({ ...block,
    paragraphs: (block.paragraphs || []).map(paragraph => ({ ...paragraph,
      lines: (paragraph.lines || []).map(line => ({ ...line,
        words: (line.words || []).map(word => ({ ...word, bbox: word.bbox ? {
          x0: (word.bbox.x0 - crop.padding) / crop.scale + crop.x0,
          y0: (word.bbox.y0 - crop.padding) / crop.scale + crop.y0,
          x1: (word.bbox.x1 - crop.padding) / crop.scale + crop.x0,
          y1: (word.bbox.y1 - crop.padding) / crop.scale + crop.y0
        } : null }))
      }))
    }))
  })) };
}
