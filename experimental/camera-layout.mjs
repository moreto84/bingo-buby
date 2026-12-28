const main = document.querySelector('#mainPanel');
const panel = document.querySelector('#cameraPanel');
const divider = document.querySelector('#panelDivider');
const fullscreen = document.querySelector('#fullscreenBtn');
const hide = document.querySelector('#hideCameraBtn');
const restore = document.querySelector('#restoreCameraBtn');
const visibility = document.querySelector('#cameraVisibilityBtn');
const settings = document.querySelector('#settingsDialog');
const portrait = matchMedia('(max-width: 900px) and (orientation: portrait)');
let cameraHidden = false, pointer = null;
let horizontalShare = .54, verticalShare = .54;

function viewChanged() { window.dispatchEvent(new Event('bingo-view-change')); }
function setMaximized(value) {
  panel.classList.toggle('maximized', value);
  fullscreen.textContent = value ? '⤡' : '⤢';
  fullscreen.title = value ? 'Volver a vista dividida' : 'Ampliar cámara';
  fullscreen.setAttribute('aria-label', fullscreen.title);
  fullscreen.setAttribute('aria-pressed', String(value));
}
function stopDrag() {
  const previous = pointer; pointer = null;
  if (previous !== null && divider.hasPointerCapture(previous)) divider.releasePointerCapture(previous);
  document.body.style.cursor = '';
}
function showCamera(show) {
  stopDrag();
  if (!show && !cameraHidden) {
    // Keep the video rendered at the same size behind the board, preserving
    // the capture crop and stream while the preview is concealed.
    panel.style.setProperty('--hidden-camera-width', `${panel.clientWidth}px`);
    panel.style.setProperty('--hidden-camera-height', `${panel.clientHeight}px`);
    panel.style.setProperty('--hidden-camera-padding', getComputedStyle(panel).padding);
  }
  setMaximized(false);
  cameraHidden = !show;
  main.classList.toggle('camera-hidden', cameraHidden);
  panel.inert = cameraHidden;
  panel.setAttribute('aria-hidden', String(cameraHidden));
  divider.hidden = cameraHidden;
  restore.hidden = show;
  visibility.textContent = show ? 'Ocultar cámara' : 'Mostrar cámara';
  visibility.setAttribute('aria-expanded', String(show));
  if (show) {
    panel.style.removeProperty('--hidden-camera-width');
    panel.style.removeProperty('--hidden-camera-height');
    panel.style.removeProperty('--hidden-camera-padding');
  }
  if (settings.open) visibility.focus();
  else (show ? hide : restore).focus();
  viewChanged();
}
function updateSplit(share = portrait.matches ? verticalShare : horizontalShare) {
  share = Math.max(.2, Math.min(.8, share));
  if (portrait.matches) verticalShare = share; else horizontalShare = share;
  main.style.setProperty('--board-share', `${share}fr`);
  main.style.setProperty('--camera-share', `${1 - share}fr`);
  divider.setAttribute('aria-orientation', portrait.matches ? 'horizontal' : 'vertical');
  divider.setAttribute('aria-valuenow', String(Math.round(share * 100)));
  divider.setAttribute('aria-valuetext', `Tablero ${Math.round(share * 100)} %`);
}

hide.addEventListener('click', () => showCamera(false));
restore.addEventListener('click', () => showCamera(true));
visibility.addEventListener('click', () => showCamera(cameraHidden));
fullscreen.addEventListener('click', () => {
  stopDrag(); setMaximized(!panel.classList.contains('maximized')); viewChanged();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !settings.open && panel.classList.contains('maximized')) {
    setMaximized(false); fullscreen.focus(); viewChanged();
  }
});
divider.tabIndex = 0;
divider.setAttribute('aria-valuemin', '20');
divider.setAttribute('aria-valuemax', '80');
divider.addEventListener('pointerdown', event => {
  if (cameraHidden || panel.classList.contains('maximized') || event.button !== 0) return;
  event.preventDefault(); pointer = event.pointerId;
  divider.setPointerCapture(pointer);
  document.body.style.cursor = portrait.matches ? 'row-resize' : 'col-resize';
});
divider.addEventListener('pointermove', event => {
  if (pointer !== event.pointerId) return;
  const box = main.getBoundingClientRect();
  updateSplit(portrait.matches ? (event.clientY - box.top) / box.height : (event.clientX - box.left) / box.width);
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) divider.addEventListener(name, stopDrag);
divider.addEventListener('keydown', event => {
  const keys = portrait.matches ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
  if (![...keys, 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const current = portrait.matches ? verticalShare : horizontalShare;
  updateSplit(event.key === 'Home' ? .2 : event.key === 'End' ? .8 : current + (event.key === keys[0] ? -.05 : .05));
});
portrait.addEventListener('change', () => { stopDrag(); updateSplit(); viewChanged(); });
updateSplit();
