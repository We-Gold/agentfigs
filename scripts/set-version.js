import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const VERSION_PATTERN = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

/** Set both packages to one version, point create-agentfigs at it, and refresh the lockfile. */
function setVersion(version) {
  if (!VERSION_PATTERN.test(version ?? '')) {
    console.error('usage: npm run version:set -- <version>   (for example 0.2.0 or 0.2.0-beta.1)');
    process.exit(1);
  }

  updatePackage('agentfigs', (pkg) => {
    pkg.version = version;
  });
  updatePackage('create-agentfigs', (pkg) => {
    pkg.version = version;
    pkg.dependencies.agentfigs = `^${version}`;
  });

  // Record the new versions in the lockfile without installing anything
  const lock = spawnSync('npm', ['install', '--package-lock-only', '--no-audit', '--no-fund'], { cwd: ROOT, stdio: 'inherit' });
  if (lock.status !== 0) process.exit(lock.status ?? 1);

  console.log(`set agentfigs and create-agentfigs to ${version}`);
  console.log(`next: commit, push, then publish a GitHub release tagged v${version}`);
}

/** Read a package's package.json, apply a change, and write it back. */
function updatePackage(name, change) {
  const file = path.join(ROOT, 'packages', name, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(file, 'utf8'));
  change(pkg);
  fs.writeFileSync(file, JSON.stringify(pkg, null, 2) + '\n');
}

setVersion(process.argv[2]);
