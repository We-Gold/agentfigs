import { api, refresh, state } from './store.js';
import { showError, toast } from './toasts.js';

const EXPORT_BUTTONS = '#export-visible, #detail-export, #detail-force';
const MAX_FAILURE_TOASTS = 3;

/** Export figures by slug, then report files written, ones already current, failures and warnings. */
export async function runExport(slugs, { force = false } = {}) {
  if (state.exporting || !slugs.length) return;
  setExporting(true);
  toast(`Exporting ${slugs.length === 1 ? slugs[0] : `${slugs.length} figures`}…`);

  try {
    const { results } = await api('POST', '/api/export', { slugs, force });

    // Summarize what was written and what was already up to date
    const written = results.reduce((total, result) => total + Object.keys(result.files).length, 0);
    const current = results.reduce((total, result) => total + result.skipped.length, 0);
    toast(`Wrote ${written} file${written === 1 ? '' : 's'}${current ? `, ${current} already up to date` : ''}.`);

    // Show the first few failures; the cards and detail view keep the full reasons
    const failures = results.flatMap((result) =>
      Object.entries(result.errors).map(([format, error]) => `${result.slug}${format === 'all' ? '' : ` (${format})`}: ${error}`)
    );
    for (const failure of failures.slice(0, MAX_FAILURE_TOASTS)) toast(failure, true);

    // Point to figures whose new files have warnings
    const warned = results.filter((result) => Object.keys(result.files).some((format) => result.warnings[format]?.length));
    if (warned.length) {
      const which = warned.length === 1 ? warned[0].slug : `${warned.length} figures`;
      toast(`${which} exported with warnings. Open ${warned.length === 1 ? 'it' : 'them'} to see why.`);
    }

    await refresh();
  } catch (error) {
    showError(error);
  } finally {
    setExporting(false);
  }
}

/** Disable the export buttons while an export runs. */
function setExporting(exporting) {
  state.exporting = exporting;
  for (const button of document.querySelectorAll(EXPORT_BUTTONS)) button.disabled = exporting;
}
