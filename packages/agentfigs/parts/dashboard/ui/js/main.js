import { bindDetail, closeDetail, refitStage, reloadStage } from './detail.js';
import { byId, element } from './dom.js';
import { runExport } from './exports.js';
import { clearSelection, refitCards, reloadCards } from './grid.js';
import { bindSettings, closeSettings, openSettings } from './settings.js';
import { countBy, onRender, refresh, refreshSoon, render, state, visibleFigures } from './store.js';
import { bindTheme, openTheme } from './theme.js';
import { showError } from './toasts.js';
import './sidebar.js';

/** Wire up the top bar, dialogs and keyboard shortcuts. */
function bindControls() {
  // Filter as the person types
  byId('search').addEventListener('input', (event) => {
    state.search = event.target.value;
    render();
  });

  // Export the selection, or every visible figure when nothing is selected
  byId('export-visible').addEventListener('click', () => {
    const slugs = state.selected.size ? [...state.selected] : visibleFigures().map((figure) => figure.slug);
    runExport(slugs);
  });
  byId('clear-selection').addEventListener('click', clearSelection);

  // Open the dialogs
  byId('open-settings').addEventListener('click', openSettings);
  byId('open-theme').addEventListener('click', () => openTheme().catch(showError));
  for (const button of document.querySelectorAll('[data-close]')) {
    button.addEventListener('click', () => (button.closest('.overlay, .drawer').hidden = true));
  }

  // Close the topmost open panel with Escape
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!byId('settings').hidden) closeSettings();
    else if (!byId('detail').hidden) closeDetail();
    else if (!byId('theme').hidden) byId('theme').hidden = true;
  });

  // Refit previews when the window resizes
  window.addEventListener('resize', () => {
    refitCards();
    refitStage();
  });
}

/** Reload previews when files change, and refresh when the config changes. */
function followChanges() {
  const events = new EventSource('/__agentfigs/events');

  events.onmessage = (message) => {
    const event = JSON.parse(message.data);
    if (event.type === 'change') {
      reloadCards(event.slug);
      reloadStage(event.slug);
      refreshSoon(showError);
    } else if (event.type === 'config') {
      refreshSoon(showError);
    }
  };
}

/** Show the workspace name and offer existing collections as suggestions. */
function renderHeader() {
  byId('workspace').textContent = state.data.workspace;

  const collections = countBy((figure) => (figure.collection ? [figure.collection] : []));
  byId('collections').replaceChildren(...collections.map(([name]) => element('option', { value: name })));
}

bindControls();
bindDetail();
bindSettings();
bindTheme();
onRender(renderHeader);

// Load the state, then follow live changes
refresh().then(followChanges).catch(showError);
