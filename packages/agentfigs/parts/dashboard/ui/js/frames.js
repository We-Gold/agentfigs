import { state } from './store.js';

const CARD_MARGIN = 0.92;
const STAGE_PADDING = 48;
const MAX_STAGE_ZOOM = 3;

/** Measure a loaded figure's root, or return null while it isn't ready. */
export function measureFigure(frame) {
  const root = frame.contentDocument?.querySelector('[data-figure]');
  if (!root || !root.offsetWidth || !root.offsetHeight) return null;
  return { width: root.offsetWidth, height: root.offsetHeight };
}

/** Scale a card preview to fit and center it in its container. */
export function fitCard(frame, container) {
  const size = sizeFrame(frame);
  if (!size) return;

  const scale = Math.min(container.clientWidth / size.width, container.clientHeight / size.height) * CARD_MARGIN;
  const left = (container.clientWidth - size.width * scale) / 2;
  const top = (container.clientHeight - size.height * scale) / 2;
  frame.style.transform = `translate(${left}px, ${top}px) scale(${scale})`;
}

/** Scale the detail view's figure to fit the stage, or show it at 100%; return the size and scale used. */
export function fitStage(frame, wrapper, stage, zoom) {
  const size = sizeFrame(frame);
  if (!size) return null;

  const fitScale = Math.min((stage.clientWidth - STAGE_PADDING) / size.width, (stage.clientHeight - STAGE_PADDING) / size.height, MAX_STAGE_ZOOM);
  const scale = zoom === 'fit' ? fitScale : 1;
  wrapper.style.width = `${size.width * scale}px`;
  wrapper.style.height = `${size.height * scale}px`;
  frame.style.transform = `scale(${scale})`;
  return { ...size, scale };
}

/** Apply the unsaved theme edits to one preview, clearing any edits that were reverted. */
export function applyThemeDraft(frame) {
  const root = frame.contentDocument?.documentElement;
  if (!root) return;

  for (const { name } of state.theme) root.style.removeProperty(name);
  for (const [name, value] of Object.entries(state.themeDraft)) root.style.setProperty(name, value);
}

/** List every figure preview on the page. */
export function allFrames() {
  return [...document.querySelectorAll('.preview iframe, .stage iframe')];
}

/** Size an iframe to its figure's natural size; return that size. */
function sizeFrame(frame) {
  const size = measureFigure(frame);
  if (!size) return null;

  frame.style.width = `${size.width}px`;
  frame.style.height = `${size.height}px`;
  return size;
}
