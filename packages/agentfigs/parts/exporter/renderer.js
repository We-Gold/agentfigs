import fs from 'node:fs';
import path from 'node:path';
import { figureSize, messages, part } from 'agentfigs/core';
import { launchBrowser } from './browser.js';
import { EXTENSIONS, WRITERS, svgError } from './formats.js';

// Page scripts run inside the browser through page.evaluate, so each must be self-contained
import { isolate, standaloneHtml, waitUntilReady } from './page-scripts.js';

const READY_TIMEOUT_MS = 15000;
const MEASURE_VIEWPORT = { width: 1600, height: 1200 };
const RASTER_FORMATS = ['png', 'jpeg'];

// Chromium repeats tiles instead of drawing past about 16k pixels on a side
const MAX_PIXELS = 16000;

/** A browser and local server kept open across renders. */
export class Renderer {
  /** Start a renderer for a workspace; call close() when done. */
  static async open(workspace) {
    const server = await (await part(workspace, 'server')).startServer(workspace);
    const browser = await launchBrowser();
    return new Renderer(workspace, server, browser);
  }

  constructor(workspace, server, browser) {
    this.workspace = workspace;
    this.server = server;
    this.browser = browser;
  }

  /**
   * Render a figure in the given formats into `outDir`.
   * Return the files written, an error per format that failed (or `all` when the figure didn't load),
   * and the warnings that apply to each file written.
   */
  async render(figure, formats, settings, outDir) {
    const opened = await this.openSized(figure, isRaster(figure) ? 1 : settings.pngScale, settings.transparent);
    const result = { files: {}, errors: {}, warnings: {} };
    if (!opened.ready) return { ...result, errors: { all: opened.error } };
    const { page, context, size } = opened;

    try {
      fs.mkdirSync(outDir, { recursive: true });

      // Rebuild standalone HTML from the page source, before anything else touches the page
      let standalone = null;
      const htmlWarnings = [];
      if (formats.includes('html')) {
        const built = await page.evaluate(standaloneHtml, this.server.figureUrl(figure.slug));
        standalone = built.html;
        if (built.failed.length) htmlWarnings.push(messages.notInlined(built.failed));
      }

      // Write each format, keeping going when one of them can't be produced
      for (const format of formats) {
        const file = path.join(outDir, `${figure.slug}.${EXTENSIONS[format]}`);
        const error = await WRITERS[format](page, file, { figure, size, settings, standalone });
        if (error) result.errors[format] = error;
        else result.files[format] = file;
      }

      // Attach warnings once every format is written, so late script errors count too
      for (const format of Object.keys(result.files)) {
        result.warnings[format] = [
          ...opened.warnings,
          ...(RASTER_FORMATS.includes(format) ? opened.rasterWarnings : []),
          ...(format === 'html' ? htmlWarnings : []),
        ];
      }

      return { ...result, width: size.width, height: size.height };
    } finally {
      await context.close();
    }
  }

  /**
   * Render a PNG for checking work; return its path, size, scale and warnings, or an error.
   * Pass `formats` to also warn about formats the figure can't be exported in.
   */
  async snapshot(figure, scale, file, { formats = [] } = {}) {
    const opened = await this.openSized(figure, isRaster(figure) ? 1 : scale, false);
    if (!opened.ready) return { file: null, error: opened.error, warnings: [] };
    const { page, context, size } = opened;

    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      await page.screenshot({ path: file, clip: { x: 0, y: 0, ...size } });

      // Warn now about an SVG export that would fail
      const warnings = [...opened.warnings, ...opened.rasterWarnings];
      if (formats.includes('svg')) {
        const error = await svgError(page, figure);
        if (error) warnings.push(error);
      }

      return { file, width: size.width, height: size.height, scale: opened.scale, warnings };
    } finally {
      await context.close();
    }
  }

  /** Shut down the browser and the server. */
  async close() {
    await this.browser.close();
    await this.server.close();
  }

  /**
   * Open a figure in a viewport exactly its size, lowering the scale if the output would be too large.
   * Warnings about the lowered scale are kept apart, since they only affect PNG and JPEG.
   */
  async openSized(figure, scale, transparent) {
    const size = await this.measure(figure);
    if (size.error) return { ready: false, error: size.error };

    // Keep each side of the output under the browser's limit
    const capped = Math.min(scale, Math.floor((MAX_PIXELS / Math.max(size.width, size.height)) * 100) / 100);
    const opened = await this.open(figure, size, capped, transparent);
    if (!opened.ready) {
      await opened.context.close();
      return { ready: false, error: opened.error };
    }
    const rasterWarnings = capped < scale ? [messages.scaleLowered(scale, capped, MAX_PIXELS)] : [];

    // Flag figures whose size depends on the viewport, since measuring and rendering then disagree
    const rendered = { width: Math.ceil(opened.box.width), height: Math.ceil(opened.box.height) };
    if (rendered.width !== size.width || rendered.height !== size.height) {
      opened.warnings.push(messages.sizeChanged(size, rendered));
    }

    return { ...opened, size, scale: capped, rasterWarnings };
  }

  /** Get a figure's pixel size: declared when fixed, otherwise measured in a quick 1x render; or an error. */
  async measure(figure) {
    const declared = figure.kind === 'html' ? figureSize(this.workspace, figure) : {};
    if (declared.error) return { error: declared.error };
    if (declared.width && declared.height) return { width: Math.ceil(declared.width), height: Math.ceil(declared.height) };

    // Measure in a viewport at least as wide as the declared width
    const viewport = { ...MEASURE_VIEWPORT, width: Math.max(MEASURE_VIEWPORT.width, Math.ceil(declared.width ?? 0)) };
    const probe = await this.open(figure, viewport, 1, false);
    try {
      if (!probe.ready) return { error: probe.error };
      return { width: Math.max(1, Math.ceil(probe.box.width)), height: Math.max(1, Math.ceil(probe.box.height)) };
    } finally {
      await probe.context.close();
    }
  }

  /**
   * Load a figure in a fresh context, wait until it's drawn, and pin it to the corner.
   * The viewport is set once and never resized: resizing at a high scale makes Chromium redraw its tiles,
   * and a capture taken meanwhile can come out blank or tiled.
   */
  async open(figure, viewport, scale, transparent) {
    const context = await this.browser.newContext({ viewport, deviceScaleFactor: scale });
    const page = await context.newPage();
    const log = watchPage(page);

    // Load the page and wait for the figure to finish drawing
    try {
      await page.goto(this.server.figureUrl(figure.slug), { waitUntil: 'load' });
    } catch (error) {
      return { page, context, ready: false, error: `${messages.LOAD_FAILED} (${error.message.split('\n')[0]})` };
    }
    const notReady = await page.evaluate(waitUntilReady, READY_TIMEOUT_MS);
    if (notReady) {
      const error = messages.notReady(notReady, READY_TIMEOUT_MS / 1000, log.warnings[0]);
      return { page, context, ready: false, error };
    }

    // Pin the root to the corner and note anything that would spoil the crop
    const box = await page.evaluate(isolate, transparent);
    if (box.nested) log.warnings.push(messages.NESTED_ROOT);
    if (Object.keys(box.overflow).length) log.warnings.push(messages.overflow(box.overflow));

    return { page, context, ready: true, box, warnings: log.warnings };
  }
}

/** Tell whether a figure is a raster image made elsewhere, which renders at its native size. */
function isRaster(figure) {
  return figure.kind === 'external' && !/\.svg$/i.test(figure.source);
}

/** Collect the page's script errors, failed requests and HTTP errors as warnings while it runs. */
function watchPage(page) {
  const log = { warnings: [] };

  page.on('pageerror', (error) => log.warnings.push(messages.scriptError(error.message)));

  // Report requests that failed outright, and ones the server answered with an error
  page.on('requestfailed', (request) => log.warnings.push(messages.requestFailed(request.url())));
  page.on('response', (response) => {
    if (response.status() >= 400) log.warnings.push(messages.httpError(response.status(), new URL(response.url()).pathname));
  });

  // Report console errors, except failed loads, which the response handler already reports
  page.on('console', (message) => {
    if (message.type() !== 'error' || message.text().startsWith('Failed to load resource')) return;
    log.warnings.push(messages.consoleError(message.text()));
  });

  return log;
}
