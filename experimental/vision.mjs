import { RecognitionGate, readCandidate, imageDistance, enhanceContrast } from './vision-core.mjs?v=3.2';
import { BALL_OCR_SIZE, locateBalls, selectBall, viewTransform, ballPixels, ballFingerprint, sameBall } from './ball-locator.mjs?v=3.2';

import { chooseBall, confirmOcr } from './template-reader.mjs?v=3.2';
import { BALL_TEMPLATES } from './ball-templates.mjs?v=3.2';

const app = window.bingoVisionApp;
const status = document.querySelector('#visionStatus');
const toggle = document.querySelector('#visionToggle');
const next = document.querySelector('#visionNext');
const guide = document.querySelector('#visionGuide');
const guideLabel = document.querySelector('#visionGuideLabel');
const progress = document.querySelector('#visionProgress');
const gate = new RecognitionGate({ holdMs: 600, clearReads: 2, clearMs: 350, maxGapMs: 2500 });
const canvas = document.createElement('canvas');

const ctx = canvas.getContext('2d', { willReadFrequently: true });
const ocrCanvas = document.createElement('canvas');
ocrCanvas.width = ocrCanvas.height = BALL_OCR_SIZE;
const ocrCtx = ocrCanvas.getContext('2d');
let wanted = false, starting = false, running = false, worker = null, workerPromise = null;
let libraryPromise = null, generation = 0, timer = null, lastFingerprint = null;
let watchdog = null, inFlight = false, cancelRecognition = null, requestingCamera = false;
let workerSession = 0, lastBall = null, fallbackMisses = 0, fallbackRetryAfter = 0, lastReaderMethod = null;

function message(text, tone = '') { status.textContent = text; status.dataset.tone = tone; }
function controls() {
  toggle.textContent = wanted ? (starting ? 'Cancelar carga' : 'Pausar lectura') : 'Activar lectura';
  toggle.setAttribute('aria-pressed', String(wanted));
  guide.hidden = true;
  next.hidden = !running || gate.locked === null;
  progress.style.width = '0%';
  if (!running) guide.dataset.state = '';
}
function loadLibrary() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (libraryPromise) return libraryPromise;
  libraryPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const timeout = setTimeout(() => { script.remove(); reject(new Error('Carga agotada')); }, 30000);
    script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js';
    script.crossOrigin = 'anonymous';
    script.onload = () => { clearTimeout(timeout); window.Tesseract ? resolve(window.Tesseract) : reject(new Error('Motor no disponible')); };
    script.onerror = () => { clearTimeout(timeout); script.remove(); reject(new Error('No se pudo descargar el lector')); };
    document.head.appendChild(script);
  }).catch(error => { libraryPromise = null; throw error; });
  return libraryPromise;
}
async function getWorker() {
  if (worker) return worker;
  if (!workerPromise) {
    const session = ++workerSession;
    workerPromise = (async () => {
      const Tesseract = await loadLibrary();
      const creation = Tesseract.createWorker('eng', 1, {
        workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/worker.min.js',
        corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0',
        langPath: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng/4.0.0_best_int',
        logger(event) {
          if (starting && wanted && event.status === 'loading language traineddata') {
            message(`Preparando lector… ${Math.round((event.progress || 0) * 100)} %`);
          }
        },
        errorHandler() { if (session === workerSession) { fallbackRetryAfter = performance.now() + 30000; if (cancelRecognition) cancelRecognition(new Error('OCR no disponible')); } }
      }, { load_system_dawg: '0', load_freq_dawg: '0', load_number_dawg: '0', load_punc_dawg: '0' });
      let startupTimeout;
      const result = await Promise.race([creation, new Promise((resolve, reject) => {
        startupTimeout = setTimeout(() => reject(new Error('Se agotó el tiempo de carga del lector')), 45000);
      })]).catch(error => { creation.then(late => late.terminate(), () => {}); throw error; })
        .finally(() => clearTimeout(startupTimeout));
      try {
        await result.setParameters({
          tessedit_char_whitelist: '0123456789',
          tessedit_pageseg_mode: Tesseract.PSM.SINGLE_LINE,
          user_defined_dpi: '150'
        });
      } catch (error) { await result.terminate(); throw error; }
      worker = result;
      return result;
    })().catch(error => { workerPromise = null; throw error; });
  }
  return workerPromise;
}
function stop(text = 'Lectura pausada. Puedes seguir marcando a mano.', release = false) {
  if (inFlight) release = true;
  wanted = running = starting = false;
  generation++;
  clearTimeout(timer); clearTimeout(watchdog); timer = watchdog = null;
  if (cancelRecognition) { cancelRecognition(new Error('Lectura cancelada')); cancelRecognition = null; }
  gate.reset(); lastFingerprint = null; lastBall = null; fallbackMisses = 0; lastReaderMethod = null;
  controls(); message(text);
  if (release && worker) { workerSession++; const old = worker; worker = null; workerPromise = null; old.terminate().catch(() => {}); }
}
function invalidateView() {
  // Ignore a result captured before zoom, rotation, mirror or camera changes.
  guide.hidden = true;
  if (!running) return;
  generation++; gate.interrupt(); lastFingerprint = null;
  if (running) { message('Ajustando encuadre…'); schedule(); }
}
function schedule(delay = 150) {
  clearTimeout(timer);
  if (running) timer = setTimeout(scan, delay);
}
function showBall(ball) {
  guide.hidden = !running || !ball;
  if (!ball) return;
  // Recognition uses normal digits; only the guide follows the mirrored preview.
  const horizontal = ball.cx / canvas.width;
  guide.style.left = `${(app.mirrored ? 1 - horizontal : horizontal) * 100}%`;
  guide.style.top = `${ball.cy / canvas.height * 100}%`;
  guide.style.width = `${ball.radius * 2 / canvas.width * 100}%`;
  guide.style.height = `${ball.radius * 2 / canvas.height * 100}%`;
}
function capture() {
  const video = app.video, track = video.srcObject?.getVideoTracks?.()[0];
  if (video.readyState < 2 || !video.videoWidth || !track || track.readyState !== 'live' || track.muted) return null;
  const transform = viewTransform({ frameWidth: app.frame.clientWidth, frameHeight: app.frame.clientHeight,
    videoWidth: video.videoWidth, videoHeight: video.videoHeight, zoom: app.zoom, rotation: app.rotation });
  if (!transform) return null;
  if (canvas.width !== transform.width) canvas.width = transform.width;
  if (canvas.height !== transform.height) canvas.height = transform.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  // CSS mirrors the preview after rotation. drawImage reads the original video
  // pixels, so both template recognition and OCR retain normal digit order.
  ctx.rotate(transform.angle); ctx.scale(transform.scale, transform.scale);
  ctx.drawImage(video, -video.videoWidth / 2, -video.videoHeight / 2);
  ctx.restore();
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { ball, ambiguous, fast } = chooseBall(locateBalls(pixels, canvas.width, canvas.height), canvas.width, BALL_TEMPLATES);
  const image = ballFingerprint(pixels, canvas.width, canvas.height, ball || lastBall);
  return { image, ball, ambiguous, fast, pixels, width: canvas.width, height: canvas.height, stream: video.srcObject, rotation: app.rotation, zoom: app.zoom, mirrored: app.mirrored, context: app.context };
}
async function recognizeFrame(frame) {
  const fast = frame.fast;
  if (fast) { fallbackMisses = 0; return fast; }
  fallbackMisses++;
  if (!worker) {
    if (fallbackMisses >= 2 && !workerPromise && performance.now() >= fallbackRetryAfter) {
      getWorker().catch(() => {
        fallbackRetryAfter = performance.now() + 30000;
        if (running) message('OCR no disponible. Sigue activa la lectura rápida; ajusta la bola.');
      });
    }
    return { number: null, blank: false, reason: workerPromise ? 'Lectura rápida dudosa. Preparando comprobación OCR…' : 'Gira un poco la bola o ajusta el enfoque.' };
  }
  const activeWorker = worker;
  const pixels = ballPixels(frame.pixels, frame.width, frame.height, frame.ball);
  const draw = () => {
    const image = ocrCtx.createImageData(BALL_OCR_SIZE, BALL_OCR_SIZE);
    image.data.set(pixels.data); ocrCtx.putImageData(image, 0, 0);
  };
  draw();
  const primary = await activeWorker.recognize(ocrCanvas, {}, { text: true, blocks: true });
  const first = confirmOcr(readCandidate(primary.data, BALL_OCR_SIZE, frame.ball.expectedDigits), frame.ball, frame.width, BALL_TEMPLATES);
  if (first.number !== null) return { ...first, method: 'ocr' };
  // The same localized number, with color and ball shading removed.
  enhanceContrast(pixels); draw();
  const secondary = await activeWorker.recognize(ocrCanvas, {}, { text: true, blocks: true });
  return { ...confirmOcr(readCandidate(secondary.data, BALL_OCR_SIZE, frame.ball.expectedDigits), frame.ball, frame.width, BALL_TEMPLATES), method: 'ocr' };
}
async function scan() {
  if (!running) return;
  // One worker, one image at a time; no growing queue on slower phones.
  if (inFlight) { schedule(); return; }
  const current = generation;
  if (document.hidden) { stop('Lectura pausada. Pulsa Activar lectura en Configuración para continuar.'); return; }
  if (app.settingsOpen) {
    gate.interrupt(); lastFingerprint = null; guide.hidden = true;
    message('Lectura en espera mientras Configuración está abierta. Cierra el menú para continuar.');
    schedule(); return;
  }
  if (!app.ready) { gate.interrupt(); message('Esperando conexión con la partida…'); schedule(); return; }
  let frame;
  try { frame = capture(); }
  catch { stop('No se puede leer la cámara. Actívala de nuevo en Configuración.'); return; }
  if (!frame) { gate.interrupt(); message('Esperando imagen de la cámara…'); schedule(); return; }
  showBall(frame.ball);
  if (gate.locked !== null) {
    // OCR failure alone never rearms the reader. Require sustained disappearance
    // AND a changed image at the old ball location, not motion in the background.
    const decision = gate.observe({ number: null, blank: !frame.ball && !frame.ambiguous }, frame.image, performance.now());
    if (decision.state === 'ready') {
      lastFingerprint = lastBall = null; next.hidden = true;
      guideLabel.textContent = 'Buscando bola'; message('Muestra la siguiente bola.');
    } else {
      guide.dataset.state = 'locked'; guideLabel.textContent = String(gate.locked);
      message(`Bola ${gate.locked} leída. Retírala para continuar.`, 'success');
    }
    schedule(); return;
  }
  if (!frame.ball) {
    gate.interrupt(); lastFingerprint = null; fallbackMisses = 0; progress.style.width = '0%';
    message(frame.ambiguous ? 'Veo varias bolas parecidas. Muestra solo una en primer plano.' : 'Muestra una bola clara, con el número completo y enfocado.');
    schedule(); return;
  }
  const moving = lastFingerprint && (!sameBall(frame.ball, lastBall) || imageDistance(frame.image, lastFingerprint) > .12);
  lastFingerprint = frame.image; lastBall = frame.ball;
  if (moving) { gate.interrupt(); fallbackMisses = 0; message('Mantén la bola quieta y enfocada.'); schedule(); return; }
  inFlight = true;
  try {
    const result = await new Promise((resolve, reject) => {
      cancelRecognition = reject;
      watchdog = setTimeout(() => reject(new Error('La lectura tardó demasiado')), 15000);
      recognizeFrame(frame).then(resolve, reject);
    });
    clearTimeout(watchdog); watchdog = null;
    if (!running || current !== generation || document.hidden || app.settingsOpen ||
      app.context !== frame.context || app.video.srcObject !== frame.stream || app.rotation !== frame.rotation || app.zoom !== frame.zoom || app.mirrored !== frame.mirrored) return;
    const sample = result;
    if (sample.method !== lastReaderMethod) { gate.interrupt(); lastReaderMethod = sample.method; }
    gate.holdMs = sample.method === 'template' ? 600 : 1100;
    const decision = gate.observe(sample, frame.image, performance.now());
    guide.dataset.state = decision.state;
    progress.style.width = `${Math.round((decision.progress || 0) * 100)}%`;
    if (decision.state === 'candidate') {
      guideLabel.textContent = `¿${decision.number}?`; message(`Leyendo ${decision.number}… mantenlo quieto.`);
    } else if (decision.state === 'accepted') {
      // Idempotent mark, never a toggle. A repeated camera frame cannot unmark a ball.
      const outcome = await app.markNumber(decision.number, frame.context);
      if (!running || current !== generation) return;
      if (outcome === 'paused') { stop('No se ha confirmado la marca. Comprueba el tablero y vuelve a activar la lectura.'); return; }
      guideLabel.textContent = String(decision.number);
      message(outcome === 'already' ? `El ${decision.number} ya estaba marcado. Retira la bola.` : `Bola ${decision.number} marcada. Retírala para continuar.`, 'success');
      next.hidden = false;
    } else if (decision.state === 'locked') {
      message(`Retira la bola ${decision.number} o pulsa Siguiente bola.`, 'success');
    } else {
      guideLabel.textContent = 'Buscando bola'; next.hidden = true;
      message(decision.reason || 'Acerca una bola con el número recto y completo.');
    }
  } catch (error) {
    if (current === generation) { console.warn('Bingo Buby: lector', error.message); gate.interrupt(); workerSession++; const old = worker; worker = null; workerPromise = null; old?.terminate().catch(() => {}); fallbackRetryAfter = performance.now() + 30000; message('OCR no disponible. Sigue activa la lectura rápida; ajusta la bola.'); }
  } finally {
    cancelRecognition = null;
    clearTimeout(watchdog); watchdog = null;
    inFlight = false;
    if (running) schedule();
  }
}
async function start() {
  if (wanted) { stop(); return; }
  app.closeSettings();
  wanted = starting = true; const current = ++generation;
  gate.reset(); lastFingerprint = null; lastBall = null; fallbackMisses = 0; lastReaderMethod = null; controls(); message('Iniciando lectura rápida…');
  try {
    if (!app.video.srcObject?.getVideoTracks?.().some(track => track.readyState === 'live')) {
      requestingCamera = true;
      try { await app.activateCamera(); } finally { requestingCamera = false; }
    }
    if (!wanted || current !== generation) return;
    if (!app.video.srcObject?.getVideoTracks?.().some(track => track.readyState === 'live')) {
      stop('Permite el acceso a la cámara y pulsa Activar lectura.'); return;
    }
    // The bundled glyph model starts immediately; OCR downloads only if needed.
    await Promise.resolve();
    if (!wanted || current !== generation) return;
    running = true; starting = false; controls(); message('Muestra una bola con el número recto y completo.'); schedule(0);
  } catch (error) {
    if (current === generation) { console.warn('Bingo Buby: iniciar lector', error.message); stop('No se pudo cargar el lector. Comprueba Internet y pulsa Activar lectura.', true); }
  }
}
function resizeGuide() {
  guide.hidden = true;
  invalidateView();
}
toggle.addEventListener('click', start);
next.addEventListener('click', () => {
  generation++; gate.reset(); lastFingerprint = null; lastBall = null; fallbackMisses = 0; lastReaderMethod = null; next.hidden = true;
  guideLabel.textContent = 'Buscando bola'; message('Muestra la siguiente bola.'); schedule();
});
window.addEventListener('bingo-round-change', () => stop('Partida cambiada. Retira la bola anterior y vuelve a activar la lectura.'));
window.addEventListener('bingo-camera-changing', () => { if (wanted && !requestingCamera) stop('Cámara cambiada. Pulsa Activar lectura cuando esté enfocada.'); });
window.addEventListener('bingo-view-change', invalidateView);
window.addEventListener('bingo-settings-opening', () => {
  if (starting) { stop('Inicio de lectura cancelado. Puedes activarla desde este menú.'); return; }
  // Discard pre-dialog results even if the dialog closes before OCR completes.
  // Keep the active switch so Pause remains usable in Settings.
  generation++; gate.interrupt(); lastFingerprint = null; guide.hidden = true;
  if (wanted) message('Lectura en espera mientras Configuración está abierta.');
});
document.addEventListener('visibilitychange', () => { if (document.hidden && wanted) stop('Lectura pausada al salir de la aplicación. Pulsa Activar lectura para continuar.'); });
window.addEventListener('pagehide', () => stop('Lectura pausada.', true));
new ResizeObserver(resizeGuide).observe(app.frame);
resizeGuide(); controls();
