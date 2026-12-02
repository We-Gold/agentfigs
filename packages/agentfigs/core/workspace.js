import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PACKAGE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const VERSION = JSON.parse(fs.readFileSync(path.join(PACKAGE_DIR, 'package.json'), 'utf8')).version;
export const CONFIG_FILE = 'figures.config.json';
export const FORMATS = ['png', 'jpeg', 'pdf', 'svg', 'html'];
export const STATUSES = ['draft', 'final'];
export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

export const DEFAULTS = {
  export: { formats: ['png', 'pdf'], pngScale: 6, jpegQuality: 92, transparent: false, outDir: 'exports' },
  snapshot: { scale: 2 },
  new: { size: 'slide-16x9' },
  sizes: {
    'slide-16x9': { width: 1280, height: 720, fontScale: 1.25 },
    'slide-half': { width: 620, height: 620, fontScale: 1.25 },
    'paper-column': { width: 520, fontScale: 1 },
    'paper-full': { width: 1080, fontScale: 1 },
  },
  theme: 'theme.css',
  figures: {},
  ejected: {},
};

/** A figures workspace, holding the config as written on disk and as merged with defaults. */
export class Workspace {
  constructor(root) {
    this.root = root;
    this.reload();
  }

  /** Read the config again, picking up edits made by hand, agents or the dashboard. */
  reload() {
    this.raw = JSON.parse(fs.readFileSync(path.join(this.root, CONFIG_FILE), 'utf8'));
    this.config = withDefaults(this.raw);
    this.paths = {
      src: path.join(this.root, 'src'),
      exports: path.join(this.root, this.config.export.outDir),
      system: path.join(this.root, 'system'),
      theme: path.join(this.root, this.config.theme),
    };
    return this;
  }

  /** Write the raw config back to disk and refresh the merged view. */
  save() {
    fs.writeFileSync(path.join(this.root, CONFIG_FILE), JSON.stringify(this.raw, null, 2) + '\n');
    this.config = withDefaults(this.raw);
  }

  /** The registry entry for a figure, created on first use. */
  entry(slug) {
    this.raw.figures ??= {};
    this.raw.figures[slug] ??= { title: slug, tags: [], status: 'draft' };
    return this.raw.figures[slug];
  }
}

/** Find the workspace containing `start` by walking up to the nearest figures.config.json. */
export function findRoot(start = process.cwd()) {
  let dir = path.resolve(start);

  while (true) {
    if (fs.existsSync(path.join(dir, CONFIG_FILE))) return dir;

    // Stop at the filesystem root
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/** Open the workspace at `root`. */
export function loadWorkspace(root) {
  return new Workspace(root);
}

/** Fill in every setting the raw config leaves out. */
function withDefaults(raw) {
  return {
    ...DEFAULTS,
    ...raw,
    export: { ...DEFAULTS.export, ...raw.export },
    snapshot: { ...DEFAULTS.snapshot, ...raw.snapshot },
    new: { ...DEFAULTS.new, ...raw.new },
    sizes: { ...DEFAULTS.sizes, ...raw.sizes },
    figures: raw.figures ?? {},
    ejected: raw.ejected ?? {},
  };
}
