import { figureSize, figureTitle, listFigures, part } from 'agentfigs/core';

/** Print every figure with its kind, status, size, labels, and any exports that failed or have warnings. */
export async function list(workspace, _args, flags) {
  const { exportStatus } = await part(workspace, 'exporter');
  const rows = listFigures(workspace).map((figure) => describeRow(workspace, figure, exportStatus));

  if (flags.json) {
    console.log(JSON.stringify(rows, null, 2));
    return 0;
  }

  if (!rows.length) console.log('no figures yet: npm run new -- <slug>');
  for (const row of rows) console.log(formatRow(row));
  return 0;
}

/** Collect what the listing shows about one figure. */
function describeRow(workspace, figure, exportStatus) {
  const size = figureSize(workspace, figure);
  return {
    slug: figure.slug,
    kind: figure.kind,
    title: figureTitle(figure),
    status: figure.meta.status ?? 'draft',
    collection: figure.meta.collection ?? null,
    tags: figure.meta.tags ?? [],
    size: size.error ? null : { width: size.width, height: size.height, preset: size.preset ?? null },
    registered: figure.registered,
    exports: figure.kind === 'empty' ? [] : exportStatus(workspace, figure),
  };
}

/** Format one figure as "slug  [kind, status, size]  title  collection:… #tag  failed: svg  warnings: png". */
function formatRow(row) {
  const size = sizeLabel(row.size);
  const labels = [row.collection && `collection:${row.collection}`, ...row.tags.map((tag) => `#${tag}`)].filter(Boolean);

  // Flag exports that need attention; npm run export and the dashboard say why
  const formatsIn = (state) => row.exports.filter((item) => item.state === state).map((item) => item.format);
  const failed = formatsIn('failed');
  const warned = formatsIn('warnings');
  if (failed.length) labels.push(`failed: ${failed.join(', ')}`);
  if (warned.length) labels.push(`warnings: ${warned.join(', ')}`);

  const suffix = labels.length ? `  ${labels.join('  ')}` : '';
  return `${row.slug}  [${row.kind}, ${row.status}, ${size}]  ${row.title}${suffix}`;
}

/** Describe a size as its preset name, its dimensions, or "natural" for external figures shown at their own size. */
function sizeLabel(size) {
  if (!size) return '?';
  if (size.preset) return size.preset;
  if (!size.width) return 'natural';
  return `${size.width}x${size.height ?? 'auto'}`;
}
