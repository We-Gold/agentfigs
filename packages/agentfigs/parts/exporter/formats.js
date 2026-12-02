import fs from 'node:fs';
import path from 'node:path';
import { messages } from 'agentfigs/core';
import { serializeSvg, svgShape } from './page-scripts.js';

export const EXTENSIONS = { png: 'png', jpeg: 'jpg', pdf: 'pdf', svg: 'svg', html: 'html' };

/** Write a format to `file`; return an error message when the figure can't be written in that format. */
export const WRITERS = {
  async png(page, file, { size, settings }) {
    await page.screenshot({ path: file, clip: clipFor(size), type: 'png', omitBackground: settings.transparent });
  },

  async jpeg(page, file, { size, settings }) {
    await page.screenshot({ path: file, clip: clipFor(size), type: 'jpeg', quality: settings.jpegQuality });
  },

  async pdf(page, file, { size }) {
    // Print with the screen stylesheet, on one page exactly the figure's size
    await page.emulateMedia({ media: 'screen' });
    await page.pdf({
      path: file,
      width: `${size.width}px`,
      height: `${size.height}px`,
      printBackground: true,
      pageRanges: '1',
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
    });
  },

  async svg(page, file, { figure }) {
    const error = await svgError(page, figure);
    if (error) return error;

    // Copy an external SVG as is, rather than re-serializing its wrapper page
    if (figure.kind === 'external') fs.copyFileSync(path.join(figure.dir, figure.source), file);
    else fs.writeFileSync(file, await page.evaluate(serializeSvg));
  },

  async html(page, file, { standalone }) {
    fs.writeFileSync(file, standalone);
  },
};

/** Explain why a loaded figure can't be exported as SVG, or return null when it can. */
export async function svgError(page, figure) {
  if (figure.kind === 'external') return /\.svg$/i.test(figure.source) ? null : messages.svgFromRaster(figure.source);

  const shape = await page.evaluate(svgShape);
  return shape.elements === 1 && shape.svgs === 1 ? null : messages.svgNotSingle(shape);
}

/** Describe the area to capture: the whole figure from the top-left corner. */
function clipFor(size) {
  return { x: 0, y: 0, width: size.width, height: size.height };
}
