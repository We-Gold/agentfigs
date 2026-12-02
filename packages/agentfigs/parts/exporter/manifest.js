import fs from 'node:fs';
import path from 'node:path';
import { exportSettings, figureHash } from 'agentfigs/core';
import { EXTENSIONS } from './formats.js';

const MANIFEST_FILE = '.manifest.json';

/** Record of how each figure's export in each format last went. */
export class Manifest {
  /** Load the manifest from a workspace's exports folder, starting empty when there is none. */
  static load(workspace) {
    const file = path.join(workspace.paths.exports, MANIFEST_FILE);
    const entries = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};

    // Read older manifests, which stored only the hash
    for (const [key, entry] of Object.entries(entries)) {
      if (typeof entry === 'string') entries[key] = { hash: entry };
    }
    return new Manifest(file, entries);
  }

  constructor(file, entries) {
    this.file = file;
    this.entries = entries;
  }

  /**
   * Describe a figure's export in one format against the figure's current `hash`, as one of:
   * current, warnings (written, with warnings), stale (written from an older version), failed, or missing.
   */
  status(workspace, slug, format, hash) {
    const entry = this.entries[`${slug}.${format}`];
    const file = exportPath(workspace, slug, format);
    const exists = fs.existsSync(file);
    const fromThisVersion = entry?.hash === hash;

    // Report a failure until the figure changes, keeping any older file it left behind
    if (entry?.error && fromThisVersion) return { state: 'failed', file: exists ? file : null, error: entry.error, warnings: [] };

    if (!exists) return { state: 'missing', file: null, warnings: [] };
    if (!fromThisVersion) return { state: 'stale', file, warnings: [] };

    const warnings = entry.warnings ?? [];
    return { state: warnings.length ? 'warnings' : 'current', file, warnings };
  }

  /** Tell whether an export was written from `hash` and still exists, so it can be skipped. */
  isCurrent(workspace, slug, format, hash) {
    return ['current', 'warnings'].includes(this.status(workspace, slug, format, hash).state);
  }

  /** Note that an export was written from `hash`, with any warnings about it. */
  recordWritten(slug, format, hash, warnings = []) {
    this.entries[`${slug}.${format}`] = warnings.length ? { hash, warnings } : { hash };
  }

  /** Note that an export from `hash` failed, and why. */
  recordFailed(slug, format, hash, error) {
    this.entries[`${slug}.${format}`] = { hash, error };
  }

  /** Write the manifest to disk. */
  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.entries, null, 2) + '\n');
  }
}

/** Build the path a figure's export goes to. */
export function exportPath(workspace, slug, format) {
  return path.join(workspace.paths.exports, `${slug}.${EXTENSIONS[format]}`);
}

/** Fingerprint a figure together with the settings that change its rendered output. */
export function renderHash(workspace, figure, settings = exportSettings(workspace, figure)) {
  const { pngScale, jpegQuality, transparent } = settings;
  return figureHash(workspace, figure, { pngScale, jpegQuality, transparent });
}
