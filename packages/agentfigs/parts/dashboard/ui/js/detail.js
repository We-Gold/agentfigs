import { byId, element, setPressed, setValueUnlessFocused } from './dom.js';
import { runExport } from './exports.js';
import { applyThemeDraft, fitStage } from './frames.js';
import { api, figureBySlug, onRender, refresh, state } from './store.js';
import { showError } from './toasts.js';

const EXPORT_STATES = { current: 'up to date', warnings: 'warnings', stale: 'outdated', failed: 'failed', missing: 'not exported' };

/** Open the detail view for a figure. */
export function openDetail(slug) {
  state.detail = slug;
  state.zoom = 'fit';

  // Load the figure into a fresh frame on the stage
  const frame = element('iframe', { src: `/src/${encodeURIComponent(slug)}/?view=embed` });
  const wrapper = element('div', { className: 'stage-frame' }, [frame]);
  frame.addEventListener('load', () => {
    applyThemeDraft(frame);
    refitStage();
  });
  byId('detail-stage').replaceChildren(wrapper);

  byId('detail').hidden = false;
  renderDetail();
}

/** Close the detail view. */
export function closeDetail() {
  state.detail = null;
  byId('detail').hidden = true;
  byId('detail-stage').replaceChildren();
}

/** Reload the detail view's figure when it's the one that changed, or for '*'. */
export function reloadStage(slug) {
  if (state.detail && (slug === '*' || slug === state.detail)) stageFrame()?.contentWindow?.location.reload();
}

/** Fit the detail view's figure to the stage again. */
export function refitStage() {
  const frame = stageFrame();
  if (!frame) return;

  const fitted = fitStage(frame, frame.parentElement, byId('detail-stage'), state.zoom);
  if (fitted) byId('detail-size').textContent = `${fitted.width} × ${fitted.height} px · ${Math.round(fitted.scale * 100)}%`;
}

/** Fill the detail panel from the current state. */
export function renderDetail() {
  if (!state.detail) return;
  const figure = figureBySlug(state.detail);
  if (!figure) return closeDetail();

  // Fill the header and metadata fields
  byId('detail-slug').textContent = figure.slug;
  byId('detail-open').href = `/src/${encodeURIComponent(figure.slug)}/?view=live`;
  setValueUnlessFocused(byId('detail-title'), figure.title);
  setValueUnlessFocused(byId('detail-collection'), figure.collection ?? '');
  setValueUnlessFocused(byId('detail-tags'), figure.tags.join(', '));
  for (const button of byId('detail-status').querySelectorAll('button')) setPressed(button, button.dataset.status === figure.status);
  for (const button of document.querySelectorAll('[data-zoom]')) setPressed(button, button.dataset.zoom === state.zoom);

  renderFormats(figure);
  renderExports(figure);

  const sizeError = figure.size.error ? ` · ${figure.size.error}` : '';
  byId('detail-source').textContent = `src/${figure.slug}/${figure.kind === 'html' ? 'index.html' : ''}${sizeError}`;
}

/** Save changes to the open figure's metadata, then refresh. */
export async function saveFigure(changes) {
  try {
    await api('PATCH', `/api/figures/${encodeURIComponent(state.detail)}`, changes);
    await refresh();
  } catch (error) {
    showError(error);
  }
}

/** Show the figure's export formats as toggles: its own override, or the workspace defaults. */
function renderFormats(figure) {
  const active = figure.formats ?? state.data.export.formats;

  const chips = state.data.formats.map((format) => {
    const chip = element('button', {
      type: 'button',
      className: 'chip',
      textContent: format,
      onClick: () => {
        const next = active.includes(format) ? active.filter((item) => item !== format) : [...active, format];
        saveFigure({ formats: state.data.formats.filter((item) => next.includes(item)) });
      },
    });
    setPressed(chip, active.includes(format));
    return chip;
  });
  byId('detail-formats').replaceChildren(...chips);

  // Explain where the formats come from, with a way back to the defaults
  const hint = byId('detail-formats-hint');
  if (figure.formats) {
    const reset = element('button', { className: 'link', type: 'button', textContent: 'Use defaults', onClick: () => saveFigure({ formats: null }) });
    hint.replaceChildren('Set for this figure. ', reset);
  } else {
    hint.replaceChildren('Using the workspace defaults.');
  }
}

/** List the figure's exports with links and how each last went, then the reasons for failures and warnings. */
function renderExports(figure) {
  const rows = figure.exports.map((item) => {
    const label = item.file
      ? element('a', { className: 'link', href: `/${item.file}?t=${Date.now()}`, target: '_blank', textContent: item.file })
      : element('span', { textContent: item.format });
    return element('li', {}, [label, element('span', { className: `state ${item.state}`, textContent: EXPORT_STATES[item.state] })]);
  });

  // Explain each distinct reason once, naming its formats unless it applies to every listed export
  const notes = exportReasons(figure.exports).map(({ reason, state, formats }) => {
    const prefix = formats.length < figure.exports.length ? `${formats.join(', ')}: ` : '';
    return element('li', { className: `note ${state}`, textContent: prefix + reason });
  });

  byId('detail-exports').replaceChildren(...rows, ...notes);
}

/** Collect the distinct reasons behind failed exports and exports with warnings, failures first. */
function exportReasons(exports) {
  const reasons = new Map();

  for (const item of exports) {
    const itemReasons = item.state === 'failed' ? [item.error] : item.warnings;
    for (const reason of itemReasons) {
      if (!reasons.has(reason)) reasons.set(reason, { reason, state: item.state, formats: [] });
      reasons.get(reason).formats.push(item.format);
    }
  }
  const all = [...reasons.values()];
  return [...all.filter((entry) => entry.state === 'failed'), ...all.filter((entry) => entry.state !== 'failed')];
}

/** Find the iframe on the detail stage. */
function stageFrame() {
  return byId('detail-stage').querySelector('iframe');
}

/** Wire up the detail view's controls. */
export function bindDetail() {
  byId('detail-close').addEventListener('click', closeDetail);
  byId('detail').addEventListener('click', (event) => event.target === byId('detail') && closeDetail());

  // Save metadata when a field changes
  byId('detail-title').addEventListener('change', (event) => saveFigure({ title: event.target.value }));
  byId('detail-collection').addEventListener('change', (event) => saveFigure({ collection: event.target.value }));
  byId('detail-tags').addEventListener('change', (event) => saveFigure({ tags: event.target.value.split(',') }));
  byId('detail-status').addEventListener('click', (event) => {
    if (event.target.dataset?.status) saveFigure({ status: event.target.dataset.status });
  });

  // Export this figure
  byId('detail-export').addEventListener('click', () => runExport([state.detail]));
  byId('detail-force').addEventListener('click', () => runExport([state.detail], { force: true }));

  // Switch between fitting the stage and 100%
  for (const button of document.querySelectorAll('[data-zoom]')) {
    button.addEventListener('click', () => {
      state.zoom = button.dataset.zoom;
      renderDetail();
      refitStage();
    });
  }
}

onRender(renderDetail);
