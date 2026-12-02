import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

// create-agentfigs depends on agentfigs, so agentfigs goes first
const PACKAGES = ['agentfigs', 'create-agentfigs'];

/** Publish both packages for a release tag like v0.2.0, skipping any version already on npm; or just rehearse it. */
function publish(tag, { dryRun }) {
  const version = checkVersions(tag);

  // Keep prereleases like 0.2.0-beta.1 off the default "latest" tag
  const distTag = version.includes('-') ? 'next' : 'latest';

  // Ship the current README and LICENSE in both packages
  run('node', ['scripts/sync-files.js']);

  for (const name of PACKAGES) {
    if (isPublished(name, version)) {
      console.log(`${name}@${version} is already on npm; skipping`);
      continue;
    }

    const args = ['publish', '--workspace', name, '--access', 'public', '--tag', distTag];
    const result = run('npm', dryRun ? [...args, '--dry-run'] : args);
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
}

/** Make sure the tag and both packages agree on one version; return it. */
function checkVersions(tag) {
  const read = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'packages', name, 'package.json'), 'utf8'));
  const runtime = read('agentfigs');
  const create = read('create-agentfigs');
  const problems = [];

  if (tag !== `v${runtime.version}`) problems.push(`tag ${tag} doesn't match agentfigs ${runtime.version} (expected v${runtime.version})`);
  if (create.version !== runtime.version) problems.push(`create-agentfigs is ${create.version} but agentfigs is ${runtime.version}`);
  if (create.dependencies.agentfigs !== `^${runtime.version}`) {
    problems.push(`create-agentfigs depends on agentfigs ${create.dependencies.agentfigs}, expected ^${runtime.version}`);
  }

  if (problems.length) {
    for (const problem of problems) console.error(`error: ${problem}`);
    console.error('fix with: npm run version:set -- <version>, then tag the release to match');
    process.exit(1);
  }
  return runtime.version;
}

/** Tell whether this exact version of a package is already on npm. */
function isPublished(name, version) {
  const result = spawnSync('npm', ['view', `${name}@${version}`, 'version'], { cwd: ROOT, encoding: 'utf8' });
  return result.status === 0 && result.stdout.trim() === version;
}

/** Run a command from the repo root, showing its output. */
function run(command, args) {
  return spawnSync(command, args, { cwd: ROOT, stdio: 'inherit' });
}

const [tag = process.env.GITHUB_REF_NAME, ...flags] = process.argv.slice(2);
publish(tag, { dryRun: flags.includes('--dry-run') });
