import fs from 'node:fs';
import path from 'node:path';
import { describeFigure, readRootAttributes, resolveSize } from 'agentfigs/core';
import { CONTENT_TYPES, send } from './http.js';

// Extra page styles per view: embed for dashboard previews, live for a figure in its own tab
const VIEW_STYLES = {
  embed: `
    html, body { margin: 0 !important; padding: 0 !important; background: transparent !important; overflow: hidden !important; }
    body > *:not([data-figure]):not(:has([data-figure])) { display: none !important; }
    [data-figure] { margin: 0 !important; }`,
  live: `
    html { background: #e6e9ed; }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 32px; box-sizing: border-box; }
    [data-figure] { box-shadow: 0 0 0 1px rgba(31, 35, 40, 0.15), 0 8px 24px rgba(31, 35, 40, 0.08); }`,
};

/** Serve a figure page with its size, font scale and view styles injected. */
export function serveFigure(workspace, res, slug, view) {
  workspace.reload();
  const figure = describeFigure(workspace, slug);
  if (!figure || figure.kind === 'empty') return send(res, 404, CONTENT_TYPES['.txt'], `No figure "${slug}" in src/`);

  // Read the author's page, or build one around an external image
  const html = figure.kind === 'html' ? fs.readFileSync(path.join(figure.dir, 'index.html'), 'utf8') : externalPage(figure);

  // Inject the root's size and the view styles before </head>
  const additions = [`<style data-agentfigs>${sizeStyle(workspace, figure, html)}${VIEW_STYLES[view] ?? ''}</style>`];
  if (view === 'live') additions.push(`<script src="/__agentfigs/live.js" data-slug="${slug}"></script>`);
  const page = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `${additions.join('')}</head>`) : additions.join('') + html;

  send(res, 200, CONTENT_TYPES['.html'], page);
}

/** Build the CSS that gives an HTML figure's root its declared size and font scale. */
function sizeStyle(workspace, figure, html) {
  if (figure.kind !== 'html') return '';

  const size = resolveSize(workspace, readRootAttributes(html));
  if (size.error) return '';

  const height = size.height ? `height: ${size.height}px;` : '';
  return `[data-figure] { width: ${size.width}px; ${height} --fig-font-scale: ${size.fontScale}; }`;
}

/** Build a page showing an image made elsewhere at its natural size. */
function externalPage(figure) {
  const raster = !/\.svg$/i.test(figure.source);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${figure.meta.title ?? figure.slug}</title>
<link rel="stylesheet" href="../../theme.css">
<style>[data-figure] img { display: block; width: 100%; height: 100%; }</style>
</head>
<body>
<main data-figure data-external="${raster ? 'raster' : 'vector'}" data-pending><img src="${figure.source}" alt=""></main>
<script>
  // Size the root to the image once it has loaded, then mark the figure ready
  const root = document.querySelector('[data-figure]');
  const image = root.querySelector('img');
  const fit = () => {
    root.style.width = image.naturalWidth + 'px';
    root.style.height = image.naturalHeight + 'px';
    root.removeAttribute('data-pending');
  };
  image.complete ? fit() : image.addEventListener('load', fit);
</script>
</body>
</html>`;
}
