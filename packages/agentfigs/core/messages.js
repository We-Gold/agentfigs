const SIDES = { left: 'on the left', right: 'on the right', top: 'at the top', bottom: 'at the bottom' };

// Figure folders and sizes

export const EMPTY_FOLDER = 'The folder has no index.html or figure.svg/.png/.jpg/.webp. Add one, or delete the folder.';

export const NO_ROOT = 'index.html has no element with data-figure. Wrap the figure in <main data-figure data-size="slide-16x9">.';

export const NO_WIDTH = 'The data-figure element needs a size. Add data-size="<preset>" or data-width="<pixels>".';

export const BAD_HEIGHT = 'data-height must be a number of pixels or "auto".';

/** Explain that a figure names a size preset that isn't defined. */
export function unknownPreset(name, known) {
  return `There is no size preset "${name}". Use one of ${known.join(', ')}, or add it under "sizes" in figures.config.json.`;
}

// Loading the figure in the browser

/** Explain why a figure never finished loading, adding the first thing that went wrong on the page, if any. */
export function notReady(reason, seconds, firstWarning) {
  const explanation = reason === 'no-root'
    ? NO_ROOT
    : `The figure still had data-pending after ${seconds} s. Remove data-pending once it has finished drawing.`;
  return firstWarning ? `${explanation} First problem on the page: ${firstWarning}` : explanation;
}

export const LOAD_FAILED = 'The figure failed to load in the browser. Run npm run snapshot -- <slug> to see why.';

// Warnings found while rendering

export const NESTED_ROOT = 'The data-figure element is inside another element, whose styles can shift or clip exports. Make it a direct child of <body>.';

/** Explain that content reaches past the figure's edges, given pixels per side. */
export function overflow(sides) {
  const where = Object.entries(sides).map(([side, pixels]) => `${pixels} px ${SIDES[side]}`).join(', ');
  return `Content spills past the figure's edge (${where}), so exports cut it off. Make the figure bigger or the content smaller.`;
}

/** Explain that a file the figure uses returned an HTTP error. */
export function httpError(status, pathname) {
  return `${pathname} failed to load (HTTP ${status}). Check that the file exists and the path is right.`;
}

/** Explain that a request failed outright, for example an unreachable address. */
export function requestFailed(url) {
  return `${url} failed to load. Check the address, or copy the file into the figure folder.`;
}

/** Explain an uncaught script error on the page. */
export function scriptError(message) {
  return `A script failed: ${message}. Open the figure from the dashboard and check the browser console.`;
}

/** Explain an error the page logged to the console. */
export function consoleError(text) {
  return `The page logged an error: ${text}`;
}

/** Explain that the figure's size changed between measuring and rendering. */
export function sizeChanged(measured, rendered) {
  return `The figure measured ${measured.width}×${measured.height} but rendered at ${rendered.width}×${rendered.height}, so exports may be cropped. Avoid sizes based on the window (vw, vh or %).`;
}

/** Explain that raster output was rendered at a lower scale than asked for. */
export function scaleLowered(requested, used, limit) {
  return `Exported at ${used}x instead of ${requested}x to stay under the browser's ${limit} px limit. To keep ${requested}x, make the figure smaller.`;
}

/** Explain that the standalone HTML still links to files it couldn't embed. */
export function notInlined(urls) {
  return `The HTML export couldn't embed ${urls.join(', ')}, so it still links to them. Check that the paths exist.`;
}

// Format-specific errors

/** Explain why an HTML figure can't be exported as SVG, given its top-level elements and how many are <svg>. */
export function svgNotSingle({ elements, svgs }) {
  const found = svgs === 0 ? 'this figure is HTML' : `this figure has ${elements} top-level elements (${svgs} of them <svg>)`;
  return `SVG export needs a figure drawn as one <svg> element, and ${found}. Draw it as a single <svg>, or export PDF for a scalable file.`;
}

/** Explain that an image made elsewhere can't become an SVG. */
export function svgFromRaster(source) {
  return `SVG export can't turn ${source} into vector art. Export PDF instead, or replace it with a figure.svg.`;
}
