import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const PACKAGES = ['agentfigs', 'create-agentfigs'];
const SHARED_FILES = ['README.md', 'LICENSE'];

/** Copy the root README and LICENSE into each package, so npm shows and ships the same ones. */
function syncFiles() {
  for (const name of PACKAGES) {
    for (const file of SHARED_FILES) fs.copyFileSync(path.join(ROOT, file), path.join(ROOT, 'packages', name, file));
  }
}

syncFiles();
