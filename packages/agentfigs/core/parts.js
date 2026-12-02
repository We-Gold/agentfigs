import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PACKAGE_DIR } from './workspace.js';

export const PARTS = ['server', 'exporter', 'dashboard', 'cli', 'template'];

/** Find the folder a part runs from in this workspace. */
export function partDir(workspace, name) {
  if (!PARTS.includes(name)) throw new Error(`unknown part "${name}" (parts: ${PARTS.join(', ')})`);

  const ejected = path.join(workspace.paths.system, name);
  if (workspace.config.ejected[name] && fs.existsSync(ejected)) return ejected;
  return packagedPartDir(name);
}

/** Find a part's folder inside the installed package. */
export function packagedPartDir(name) {
  return path.join(PACKAGE_DIR, 'parts', name);
}

/** Import a part's entry module, ejected or packaged. */
export async function part(workspace, name) {
  return import(pathToFileURL(path.join(partDir(workspace, name), 'index.js')).href);
}
