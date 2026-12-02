import { byId, element, setPressed } from './dom.js';
import { api, refresh, state } from './store.js';
import { showError, toast } from './toasts.js';

let chosenFormats = new Set();

/** Open the dialog filled with the current settings. */
export function openSettings() {
  const settings = state.data.export;
  chosenFormats = new Set(settings.formats);

  byId('settings-formats').replaceChildren(...state.data.formats.map(formatChip));
  byId('settings-scale').value = settings.pngScale;
  byId('settings-quality').value = settings.jpegQuality;
  byId('settings-transparent').checked = settings.transparent;
  byId('settings-sizes').replaceChildren(...Object.entries(state.data.sizes).map(presetRow));

  byId('settings').hidden = false;
}

/** Wire up the dialog's save and close controls. */
export function bindSettings() {
  byId('settings').addEventListener('click', (event) => event.target === byId('settings') && closeSettings());
  byId('settings-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    await saveSettings();
  });
}

/** Close the dialog without saving. */
export function closeSettings() {
  byId('settings').hidden = true;
}

/** Save the dialog's values to the config. */
async function saveSettings() {
  try {
    await api('PATCH', '/api/settings', {
      formats: state.data.formats.filter((format) => chosenFormats.has(format)),
      pngScale: Number(byId('settings-scale').value),
      jpegQuality: Number(byId('settings-quality').value),
      transparent: byId('settings-transparent').checked,
    });
    closeSettings();
    toast('Export settings saved.');
    await refresh();
  } catch (error) {
    showError(error);
  }
}

/** Build a toggle for one default format. */
function formatChip(format) {
  const chip = element('button', { type: 'button', className: 'chip', textContent: format });
  setPressed(chip, chosenFormats.has(format));
  chip.addEventListener('click', () => {
    if (chosenFormats.has(format)) chosenFormats.delete(format);
    else chosenFormats.add(format);
    setPressed(chip, chosenFormats.has(format));
  });
  return chip;
}

/** Build a read-only row describing a size preset. */
function presetRow([name, size]) {
  return element('tr', {}, [
    element('td', { textContent: name }),
    element('td', { textContent: `${size.width} × ${size.height ?? 'auto'}` }),
    element('td', { textContent: `font ×${size.fontScale ?? 1}` }),
  ]);
}
