import path from 'node:path';
import { FORMATS, STATUSES, VERSION, figureSize, figureTitle, listFigures } from 'agentfigs/core';
import { readTokens, writeTokens } from './theme.js';

/**
 * Build the API routes as "METHOD /path/:param" → handler(body, ...params).
 * `runExport` queues an export on the dashboard's shared renderer.
 */
export function apiRoutes(workspace, exporter, runExport) {
  return {
    'GET /api/state': () => dashboardState(workspace, exporter),
    'PATCH /api/figures/:slug': (body, slug) => updateFigure(workspace, slug, body),
    'POST /api/order': (body) => reorderFigures(workspace, body.slugs),
    'PATCH /api/settings': (body) => updateExportSettings(workspace, body),
    'POST /api/export': (body) => exportForDashboard(workspace, runExport, body),
    'GET /api/theme': () => ({ file: workspace.config.theme, tokens: readTokens(workspace) }),
    'PUT /api/theme': (body) => {
      writeTokens(workspace, body.tokens ?? {});
      return { tokens: readTokens(workspace) };
    },
  };
}

/** Match a request to a route; return its handler and URL parameters, or null. */
export function matchRoute(routes, method, pathname) {
  for (const [key, handler] of Object.entries(routes)) {
    const [routeMethod, pattern] = key.split(' ');
    if (routeMethod !== method) continue;

    const match = pathname.match(new RegExp('^' + pattern.replace(/:[a-z]+/g, '([^/]+)') + '$'));
    if (match) return { handler, params: match.slice(1).map(decodeURIComponent) };
  }
  return null;
}

/** Collect everything the dashboard shows, read fresh from disk. */
function dashboardState(workspace, exporter) {
  const figures = listFigures(workspace).map((figure) => {
    const size = figureSize(workspace, figure);
    return {
      slug: figure.slug,
      kind: figure.kind,
      registered: figure.registered,
      title: figureTitle(figure),
      status: figure.meta.status ?? 'draft',
      collection: figure.meta.collection ?? null,
      tags: figure.meta.tags ?? [],
      formats: figure.meta.export?.formats ?? null,
      size: size.error ? { error: size.error } : size,
      exports: figure.kind === 'empty' ? [] : exporter.exportStatus(workspace, figure),
    };
  });

  return {
    version: VERSION,
    workspace: path.join(path.basename(path.dirname(workspace.root)), path.basename(workspace.root)),
    formats: FORMATS,
    export: workspace.config.export,
    sizes: workspace.config.sizes,
    ejected: workspace.config.ejected,
    figures,
  };
}

/** Apply the fields the dashboard edits on one figure: title, tags, collection, status and formats. */
function updateFigure(workspace, slug, body) {
  const entry = workspace.entry(slug);

  if (typeof body.title === 'string') entry.title = body.title.trim();
  if (Array.isArray(body.tags)) entry.tags = [...new Set(body.tags.map((tag) => String(tag).trim()).filter(Boolean))];
  if (STATUSES.includes(body.status)) entry.status = body.status;

  // Clear the collection when it's emptied
  if ('collection' in body) {
    const collection = String(body.collection ?? '').trim();
    if (collection) entry.collection = collection;
    else delete entry.collection;
  }

  // Set per-figure formats, or drop the override when formats is null
  if ('formats' in body) {
    entry.export = { ...entry.export };
    if (body.formats === null) delete entry.export.formats;
    else entry.export.formats = body.formats.filter((format) => FORMATS.includes(format));
    if (!Object.keys(entry.export).length) delete entry.export;
  }

  workspace.save();
  return { ok: true };
}

/** Rewrite the registry in the given order, keeping figures the order leaves out at the end. */
function reorderFigures(workspace, slugs = []) {
  const figures = workspace.raw.figures ?? {};
  const reordered = {};

  for (const slug of [...slugs, ...Object.keys(figures)]) {
    if (slug in reordered) continue;
    reordered[slug] = figures[slug] ?? { title: slug, tags: [], status: 'draft' };
  }

  workspace.raw.figures = reordered;
  workspace.save();
  return { ok: true };
}

/** Update the workspace's default export settings, ignoring values that don't make sense. */
function updateExportSettings(workspace, body) {
  const settings = { ...workspace.raw.export };

  if (Array.isArray(body.formats)) settings.formats = body.formats.filter((format) => FORMATS.includes(format));
  if (Number(body.pngScale) > 0) settings.pngScale = Number(body.pngScale);
  if (Number(body.jpegQuality) > 0) settings.jpegQuality = Math.min(100, Math.round(Number(body.jpegQuality)));
  if (typeof body.transparent === 'boolean') settings.transparent = body.transparent;

  workspace.raw.export = settings;
  workspace.save();
  return { ok: true };
}

/** Export figures and return results with paths relative to the workspace. */
async function exportForDashboard(workspace, runExport, body) {
  const results = await runExport({ slugs: body.slugs, formats: body.formats, force: Boolean(body.force) });

  return {
    results: results.map((result) => ({
      ...result,
      files: Object.fromEntries(Object.entries(result.files).map(([format, file]) => [format, path.relative(workspace.root, file)])),
    })),
  };
}
