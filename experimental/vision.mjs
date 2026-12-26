import { FRAME_SIZE, OCR_SIZE, GUIDE_RATIO, RecognitionGate, readCandidate, imageDistance, cropTransform, enhanceContrast, inkCrop, remapCropResult } from './vision-core.mjs?v=1';

const app = window.bingoVisionApp;
const status = document.querySelector('#visionStatus');
const toggle = document.querySelector('#visionToggle');
const next = document.querySelector('#visionNext');
const guide = document.querySelector('#visionGuide');
const guideLabel = document.querySelector('#visionGuideLabel');
const progress = document.querySelector('#visionProgress');
const gate = new RecognitionGate();
const canvas = document.createElement('canvas');
canvas.width = canvas.height = FRAME_SIZE;
const ctx = canvas.getContext('2d', { willReadFrequently: true });
const thumb = document.createElement('canvas');
thumb.width = thumb.height = 24;
const thumbCtx = thumb.getContext('2d', { willReadFrequently: true });
const ocrCanvas = document.createElement('canvas');
ocrCanvas.width = ocrCanvas.height = OCR_SIZE;
const ocrCtx = ocrCanvas.getContext('2d');
const croppedCanvas = document.createElement('canvas');
const croppedCtx = croppedCanvas.getContext('2d');
let wanted = false, starting = false, running = false, worker = null, workerPromise = null;
let libraryPromise = null, generation = 0, timer = null, lastFingerprint = null;
let watchdog = null, inFlight = false, cancelRecognition = null, requestingCamera = false;
let workerSession = 0;

function message(text, tone = '') { status.textContent = text; status.dataset.tone = tone; }
function controls() {
  toggle.textContent = wanted ? (starting ? 'Cancelar carga' : 'Pausar lectura') : 'Activar lectura';
  toggle.setAttribute('aria-pressed', String(wanted));
  guide.hidden = !running;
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
        errorHandler() { if (wanted && session === workerSession) stop('El lector se ha detenido. Pulsa Activar lectura para reintentarlo.', true); }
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
  gate.reset(); lastFingerprint = null;
  controls(); message(text);
  if (release && worker) { workerSession++; const old = worker; worker = null; workerPromise = null; old.terminate().catch(() => {}); }
}
function invalidateView() {
  // Ignore a result captured before zoom, rotation or camera changes.
  if (!running) return;
  generation++; gate.interrupt(); lastFingerprint = null;
  if (running) { message('Ajustando encuadre…'); schedule(); }
}
function schedule(delay = 450) {
  clearTimeout(timer);
  if (running) timer = setTimeout(scan, delay);
}
function fingerprint() {
  thumbCtx.drawImage(canvas, 0, 0, 24, 24);
  const rgba = thumbCtx.getImageData(0, 0, 24, 24).data;
  return Uint8Array.from({ length: 576 }, (_, i) => Math.round(rgba[i * 4] * .299 + rgba[i * 4 + 1] * .587 + rgba[i * 4 + 2] * .114));
}
function capture() {
  const video = app.video, track = video.srcObject?.getVideoTracks?.()[0];
  if (video.readyState < 2 || !video.videoWidth || !track || track.readyState !== 'live' || track.muted) return null;
  const transform = cropTransform({ frameWidth: app.frame.clientWidth, frameHeight: app.frame.clientHeight,
    videoWidth: video.videoWidth, videoHeight: video.videoHeight, zoom: app.zoom, rotation: app.rotation });
  if (!transform) return null;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, FRAME_SIZE, FRAME_SIZE);
  ctx.save();
  ctx.translate(FRAME_SIZE / 2, FRAME_SIZE / 2);
  ctx.rotate(transform.angle); ctx.scale(transform.scale, transform.scale);
  ctx.drawImage(video, -video.videoWidth / 2, -video.videoHeight / 2);
  ctx.restore();
  const image = fingerprint();
  const processed = enhanceContrast(ctx.getImageData(0, 0, FRAME_SIZE, FRAME_SIZE));
  ctx.putImageData(processed, 0, 0);
  ocrCtx.drawImage(canvas, 0, 0, OCR_SIZE, OCR_SIZE);
  return { image, crop: inkCrop(processed, FRAME_SIZE, FRAME_SIZE), stream: video.srcObject, rotation: app.rotation, zoom: app.zoom, context: app.context };
}
async function recognizeFrame(activeWorker, frame) {
  const primary = await activeWorker.recognize(ocrCanvas, {}, { text: true, blocks: true });
  const first = readCandidate(primary.data);
  if (first.number !== null || !frame.crop) return first;
  // A tighter padded crop helps short numbers without lowering the confidence threshold.
  const crop = frame.crop;
  croppedCanvas.width = Math.ceil(crop.width * crop.scale) + crop.padding * 2;
  croppedCanvas.height = 80 + crop.padding * 2;
  croppedCtx.fillStyle = '#fff'; croppedCtx.fillRect(0, 0, croppedCanvas.width, croppedCanvas.height);
  croppedCtx.drawImage(canvas, crop.x0, crop.y0, crop.width, crop.height, crop.padding, crop.padding, crop.width * crop.scale, 80);
  const secondary = await activeWorker.recognize(croppedCanvas, {}, { text: true, blocks: true });
  const second = readCandidate(remapCropResult(secondary.data, crop), FRAME_SIZE);
  return second.number !== null ? second : { ...first, blank: first.blank && second.blank };
}
async function scan() {
  if (!running) return;
  // One worker, one image at a time; no growing queue on slower phones.
  if (inFlight) { schedule(); return; }
  const current = generation;
  if (document.hidden || app.settingsOpen) { stop('Lectura pausada. Pulsa Activar lectura para continuar.'); return; }
  if (!app.ready) { gate.interrupt(); message('Esperando conexión con la partida…'); schedule(); return; }
  let frame;
  try { frame = capture(); }
  catch { stop('No se puede leer la cámara. Actívala de nuevo en Configuración.'); return; }
  if (!frame) { gate.interrupt(); message('Esperando imagen de la cámara…'); schedule(); return; }
  const moving = lastFingerprint && imageDistance(frame.image, lastFingerprint) > .065;
  lastFingerprint = frame.image;
  if (moving) { gate.interrupt(); message(gate.locked !== null ? 'Retira la bola para leer la siguiente.' : 'Mantén la bola quieta y enfocada.'); schedule(); return; }
  if (gate.locked !== null && imageDistance(frame.image, gate.acceptedImage) < .055) {
    message(`Bola ${gate.locked} leída. Retírala para continuar.`, 'success'); schedule(); return;
  }
  inFlight = true;
  try {
    const activeWorker = worker;
    const result = await new Promise((resolve, reject) => {
      cancelRecognition = reject;
      watchdog = setTimeout(() => reject(new Error('La lectura tardó demasiado')), 15000);
      recognizeFrame(activeWorker, frame).then(resolve, reject);
    });
    clearTimeout(watchdog); watchdog = null;
    if (!running || current !== generation || document.hidden || app.settingsOpen ||
      app.context !== frame.context || app.video.srcObject !== frame.stream || app.rotation !== frame.rotation || app.zoom !== frame.zoom) return;
    const sample = result;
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
      guideLabel.textContent = 'Centra el número'; next.hidden = true;
      message(decision.reason || 'Acerca una bola con el número recto y completo.');
    }
  } catch (error) {
    if (current === generation) { console.warn('Bingo Buby: lector', error.message); stop('No se pudo leer. Pulsa Activar lectura para reintentarlo.', true); }
  } finally {
    cancelRecognition = null;
    clearTimeout(watchdog); watchdog = null;
    inFlight = false;
    if (running) schedule();
  }
}
async function start() {
  if (wanted) { stop(); return; }
  wanted = starting = true; const current = ++generation;
  gate.reset(); lastFingerprint = null; controls(); message('Preparando lector. La primera vez puede tardar unos segundos…');
  try {
    if (!app.video.srcObject?.getVideoTracks?.().some(track => track.readyState === 'live')) {
      requestingCamera = true;
      try { await app.activateCamera(); } finally { requestingCamera = false; }
    }
    if (!wanted || current !== generation) return;
    if (!app.video.srcObject?.getVideoTracks?.().some(track => track.readyState === 'live')) {
      stop('Permite el acceso a la cámara y pulsa Activar lectura.'); return;
    }
    // The creation promise is reused if the user pauses during the download.
    await getWorker();
    if (!wanted || current !== generation) return;
    running = true; starting = false; controls(); message('Acerca una bola con el número recto y completo.'); schedule(0);
  } catch (error) {
    if (current === generation) { console.warn('Bingo Buby: iniciar lector', error.message); stop('No se pudo cargar el lector. Comprueba Internet y pulsa Activar lectura.', true); }
  }
}
function resizeGuide() {
  guide.style.setProperty('--guide-side', `${Math.min(app.frame.clientWidth, app.frame.clientHeight) * GUIDE_RATIO}px`);
  invalidateView();
}
toggle.addEventListener('click', start);
next.addEventListener('click', () => {
  generation++; gate.reset(); lastFingerprint = null; next.hidden = true;
  guideLabel.textContent = 'Centra el número'; message('Muestra la siguiente bola.'); schedule();
});
window.addEventListener('bingo-round-change', () => stop('Partida cambiada. Retira la bola anterior y vuelve a activar la lectura.'));
window.addEventListener('bingo-camera-changing', () => { if (wanted && !requestingCamera) stop('Cámara cambiada. Pulsa Activar lectura cuando esté enfocada.'); });
window.addEventListener('bingo-view-change', invalidateView);
document.querySelector('#settingsBtn').addEventListener('click', () => { if (wanted) stop('Lectura pausada mientras ajustas la configuración.'); });
document.addEventListener('visibilitychange', () => { if (document.hidden && wanted) stop('Lectura pausada al salir de la aplicación. Pulsa Activar lectura para continuar.'); });
window.addEventListener('pagehide', () => stop('Lectura pausada.', true));
new ResizeObserver(resizeGuide).observe(app.frame);
resizeGuide(); controls();
