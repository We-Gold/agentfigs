import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { BAD_HEIGHT, NO_ROOT, NO_WIDTH, unknownPreset } from './messages.js';
import { VERSION } from './workspace.js';

const EXTERNAL_SOURCE = /^figure\.(svg|png|jpe?g|webp)$/i;
const ROOT_ELEMENT = /<([a-z][\w-]*)\b([^>]*\bdata-figure\b[^>]*)>/i;
const SIZE_ATTRIBUTE = /\bdata-(width|height|size)\s*=\s*["']([^"']*)["']/gi;

/** List every figure folder under src/, registered ones first in registry order. */
export function listFigures(workspace) {
  const { src } = workspace.paths;
  if (!fs.existsSync(src)) return [];

  // Skip hidden folders and ones starting with an underscore
  const folders = fs
    .readdirSync(src, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !/^[._]/.test(entry.name))
    .map((entry) => entry.name);

  // Order registered figures as the registry does, then the rest alphabetically
  const registered = Object.keys(workspace.config.figures).filter((slug) => folders.includes(slug));
  const unregistered = folders.filter((slug) => !registered.includes(slug)).sort();
  return [...registered, ...unregistered].map((slug) => describeFigure(workspace, slug));
}

/** Describe one figure folder, or return null when it doesn't exist. */
export function describeFigure(workspace, slug) {
  const dir = path.join(workspace.paths.src, slug);
  if (!fs.existsSync(dir)) return null;

  // Tell HTML figures from images made elsewhere
  const files = fs.readdirSync(dir);
  const image = files.find((name) => EXTERNAL_SOURCE.test(name)) ?? null;
  const kind = files.includes('index.html') ? 'html' : image ? 'external' : 'empty';

  return {
    slug,
    dir,
    kind,
    source: kind === 'html' ? 'index.html' : image,
    registered: slug in workspace.config.figures,
    meta: workspace.config.figures[slug] ?? {},
  };
}

/** Read the size attributes on a page's data-figure root, or null when there is no root. */
export function readRootAttributes(html) {
  const match = html.match(ROOT_ELEMENT);
  if (!match) return null;

  const attributes = { tag: match[1].toLowerCase() };
  for (const [, name, value] of match[2].matchAll(SIZE_ATTRIBUTE)) {
    attributes[name.toLowerCase()] = value;
  }
  return attributes;
}

/** Work out a root's width, height and font scale from its attributes; a null height fits the content. */
export function resolveSize(workspace, attributes) {
  if (!attributes) return { error: NO_ROOT };
  let size = { width: null, height: null, fontScale: 1 };

  // Start from the named preset, if any
  if (attributes.size) {
    const preset = workspace.config.sizes[attributes.size];
    if (!preset) return { error: unknownPreset(attributes.size, Object.keys(workspace.config.sizes)) };
    size = { ...size, ...preset, preset: attributes.size };
  }

  // Let explicit attributes override the preset
  if (attributes.width) size.width = Number(attributes.width);
  if (attributes.height) size.height = attributes.height === 'auto' ? null : Number(attributes.height);

  // Reject sizes the renderer can't use
  if (!size.width || Number.isNaN(size.width)) return { error: NO_WIDTH };
  if (Number.isNaN(size.height)) return { error: BAD_HEIGHT };
  return size;
}

/** Get a figure's declared size; external figures take the size of their image. */
export function figureSize(workspace, figure) {
  if (figure.kind !== 'html') return { width: null, height: null, fontScale: 1 };

  const html = fs.readFileSync(path.join(figure.dir, 'index.html'), 'utf8');
  return resolveSize(workspace, readRootAttributes(html));
}

/** Pick a figure's display title: its registry title, then its <title>, then its slug. */
export function figureTitle(figure) {
  if (figure.meta.title) return figure.meta.title;

  if (figure.kind === 'html') {
    const html = fs.readFileSync(path.join(figure.dir, 'index.html'), 'utf8');
    const title = html.match(/<title>([^<]*)<\/title>/i)?.[1].trim();
    if (title) return title;
  }
  return figure.slug;
}

/** Combine the workspace export settings with a figure's own overrides. */
export function exportSettings(workspace, figure) {
  return { ...workspace.config.export, ...(figure.meta.export ?? {}) };
}

/** Fingerprint everything that affects a figure's output, to tell whether an export is current. */
export function figureHash(workspace, figure, settings = {}) {
  const hash = crypto.createHash('sha256');

  // Hash the figure folder and shared assets, file names included
  for (const dir of [figure.dir, path.join(workspace.root, 'shared')]) {
    if (!fs.existsSync(dir)) continue;
    for (const file of listFiles(dir)) {
      hash.update(path.relative(workspace.root, file));
      hash.update(fs.readFileSync(file));
    }
  }

  // Hash the theme, size presets, render settings and tool version
  if (fs.existsSync(workspace.paths.theme)) hash.update(fs.readFileSync(workspace.paths.theme));
  hash.update(JSON.stringify({ sizes: workspace.config.sizes, settings, version: VERSION }));
  return hash.digest('hex').slice(0, 16);
}

/** List the files under a folder recursively in a stable order, skipping hidden ones. */
export function listFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((first, second) => first.name.localeCompare(second.name));
  const files = [];

  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...listFiles(full));
    else files.push(full);
  }
  return files;
}
