import path from 'node:path';
import { FORMATS, describeFigure, exportSettings, listFigures, messages } from 'agentfigs/core';
import { Manifest, renderHash } from './manifest.js';
import { Renderer } from './renderer.js';

export { launchBrowser } from './browser.js';
export { Renderer } from './renderer.js';

/** Render one figure to exports/.snapshots/<slug>.png for an agent or person to look at. */
export async function snapshotFigure(workspace, slug, { scale } = {}) {
  const figure = requireFigure(workspace, slug);
  const renderer = await Renderer.open(workspace);

  try {
    const file = path.join(workspace.paths.exports, '.snapshots', `${slug}.png`);
    return await renderer.snapshot(figure, scale ?? workspace.config.snapshot.scale, file);
  } finally {
    await renderer.close();
  }
}

/**
 * Export figures (all of them, or `slugs`) in their configured formats, skipping exports that are already current.
 * Pass a `renderer` to reuse an open browser, and `onProgress` to hear about each figure.
 */
export async function exportFigures(workspace, { slugs, formats, force = false, renderer: shared, onProgress } = {}) {
  const figures = slugs?.length ? slugs.map((slug) => requireFigure(workspace, slug)) : listFigures(workspace);
  const manifest = Manifest.load(workspace);
  let renderer = shared ?? null;
  const results = [];

  // Start the browser only once something actually needs rendering; a browser that won't start stops the export
  const getRenderer = async () => (renderer ??= await Renderer.open(workspace));

  try {
    for (const figure of figures) {
      const result = await exportFigure(workspace, figure, { formats, force, manifest, getRenderer, onProgress });
      results.push(result);
      onProgress?.({ slug: figure.slug, state: 'done', result });
    }
  } finally {
    if (renderer && !shared) await renderer.close();
  }
  return results;
}

/**
 * Export one figure's outdated formats and record each outcome in the manifest.
 * Return the files written, formats skipped as current, an error per failed format (or `all`),
 * and the warnings for each export that exists, whether just written or skipped.
 */
async function exportFigure(workspace, figure, { formats, force, manifest, getRenderer, onProgress }) {
  const result = { slug: figure.slug, skipped: [], files: {}, errors: {}, warnings: {} };
  if (figure.kind === 'empty') {
    result.errors.all = messages.EMPTY_FOLDER;
    return result;
  }

  // Choose the formats: requested ones, else the figure's, else the workspace defaults
  const settings = exportSettings(workspace, figure);
  const wanted = formats?.length ? formats : settings.formats;
  const unknown = wanted.filter((format) => !FORMATS.includes(format));
  if (unknown.length) throw new Error(`unknown format(s) ${unknown.join(', ')} (known: ${FORMATS.join(', ')})`);

  // Skip formats whose export is already current
  const hash = renderHash(workspace, figure, settings);
  const outdated = wanted.filter((format) => force || !manifest.isCurrent(workspace, figure.slug, format, hash));
  result.skipped = wanted.filter((format) => !outdated.includes(format));

  // Carry over the warnings saved with skipped exports, since they still apply
  for (const format of result.skipped) result.warnings[format] = manifest.status(workspace, figure.slug, format, hash).warnings;

  onProgress?.({ slug: figure.slug, formats: outdated, state: outdated.length ? 'rendering' : 'current' });
  if (!outdated.length) return result;

  // Render the rest, counting a crash as a failure of every format
  const renderer = await getRenderer();
  try {
    const rendered = await renderer.render(figure, outdated, settings, workspace.paths.exports);
    Object.assign(result.files, rendered.files);
    Object.assign(result.errors, rendered.errors);
    Object.assign(result.warnings, rendered.warnings);
  } catch (error) {
    result.errors.all = `${messages.LOAD_FAILED} (${error.message.split('\n')[0]})`;
  }

  // Record what was written and why the rest failed
  for (const format of outdated) {
    const error = result.errors[format] ?? result.errors.all;
    if (error) manifest.recordFailed(figure.slug, format, hash, error);
    else manifest.recordWritten(figure.slug, format, hash, result.warnings[format]);
  }
  manifest.save();
  return result;
}

/**
 * List a figure's exports and how each last went: current, warnings, stale, failed or missing.
 * Covers the configured formats, plus any other format that has a file or a recorded failure.
 */
export function exportStatus(workspace, figure) {
  const settings = exportSettings(workspace, figure);
  const manifest = Manifest.load(workspace);
  const hash = figure.kind === 'empty' ? null : renderHash(workspace, figure, settings);
  const statuses = [];

  // List configured formats first, then the others
  for (const format of new Set([...settings.formats, ...FORMATS])) {
    const status = manifest.status(workspace, figure.slug, format, hash);
    if (status.state === 'missing' && !settings.formats.includes(format)) continue;
    statuses.push({ format, ...status, file: status.file && path.relative(workspace.root, status.file) });
  }
  return statuses;
}

/** Look up a figure, failing with a clear message when it's missing or empty. */
function requireFigure(workspace, slug) {
  const figure = describeFigure(workspace, slug);
  if (!figure) throw new Error(`there is no figure "${slug}". Check the name with npm run list.`);
  if (figure.kind === 'empty') throw new Error(`src/${slug}/: ${messages.EMPTY_FOLDER}`);
  return figure;
}
