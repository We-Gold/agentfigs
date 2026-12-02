import { refitStage } from './detail.js';
import { byId, element } from './dom.js';
import { allFrames, applyThemeDraft } from './frames.js';
import { refitCards } from './grid.js';
import { api, state } from './store.js';
import { showError, toast } from './toasts.js';

const HEX_COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Open the drawer with the tokens as currently saved. */
export async function openTheme() {
  const { file, tokens } = await api('GET', '/api/theme');
  state.theme = tokens;
  state.themeDraft = {};

  byId('theme-file').textContent = file;
  renderTokens();
  byId('theme').hidden = false;
}

/** Wire up the drawer's revert and save buttons. */
export function bindTheme() {
  byId('theme-revert').addEventListener('click', () => {
    state.themeDraft = {};
    renderTokens();
    previewTheme();
  });
  byId('theme-save').addEventListener('click', saveTheme);
}

/** Write the edited tokens to the theme file; the file watcher then reloads every preview. */
async function saveTheme() {
  try {
    const { tokens } = await api('PUT', '/api/theme', { tokens: state.themeDraft });
    state.theme = tokens;
    state.themeDraft = {};
    renderTokens();
    toast('Theme saved.');
  } catch (error) {
    showError(error);
  }
}

/** Show one editor row per token. */
function renderTokens() {
  byId('theme-tokens').replaceChildren(...state.theme.map(tokenRow));
}

/** Build an editor row for a token: a color swatch for hex colors, and a text field for any value. */
function tokenRow({ name, value: saved }) {
  const current = state.themeDraft[name] ?? saved;
  const id = `token-${name}`;
  const text = element('input', { type: 'text', id, value: current });
  const swatch = element('input', { type: 'color', className: 'swatch' });
  const row = element('div', { className: 'token' }, [swatch, element('label', { textContent: name, htmlFor: id }), text]);
  row.classList.toggle('changed', name in state.themeDraft);

  // Offer the swatch only for hex colors
  if (HEX_COLOR.test(current.trim())) swatch.value = expandHex(current.trim());
  else swatch.style.visibility = 'hidden';

  /** Record an edit, marking the row when it differs from the saved value. */
  const update = (next) => {
    if (next === saved) delete state.themeDraft[name];
    else state.themeDraft[name] = next;
    row.classList.toggle('changed', name in state.themeDraft);
    previewTheme();
  };

  // Keep the swatch and the text field in step
  swatch.addEventListener('input', () => {
    text.value = swatch.value;
    update(swatch.value);
  });
  text.addEventListener('input', () => {
    if (HEX_COLOR.test(text.value.trim())) swatch.value = expandHex(text.value.trim());
    update(text.value);
  });

  return row;
}

/** Apply the unsaved edits to every preview and refit them, since sizes can change with fonts. */
function previewTheme() {
  for (const frame of allFrames()) applyThemeDraft(frame);
  refitCards();
  refitStage();
}

/** Expand "#abc" to "#aabbcc", which color inputs require. */
function expandHex(hex) {
  if (hex.length !== 4) return hex.toLowerCase();
  return '#' + [...hex.slice(1)].map((digit) => digit + digit).join('').toLowerCase();
}
