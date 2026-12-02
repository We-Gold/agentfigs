import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST = path.join(ROOT, 'dist');
const EXPORTS = ['example.png', 'example.jpg', 'example.pdf', 'example.html'];

/**
 * Check that a user can create a workspace and export from it, exactly as with `npm create agentfigs`,
 * using freshly packed tarballs in place of the npm registry.
 */
function smokeTest() {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'agentfigs-smoke-'));

  try {
    const tarballs = packBoth();

    // Create the workspace through create-agentfigs, as `npm create agentfigs` does
    step('create', 'npm', [
      'exec', '--yes', `--package=${tarballs['create-agentfigs']}`, `--package=${tarballs.agentfigs}`, '--',
      'create-agentfigs', '--local', tarballs.agentfigs, '--no-pointer',
    ], project);

    // Render and export the example figure
    const figures = path.join(project, 'figures');
    step('check', 'npm', ['run', 'check', '--', '--render'], figures);
    step('snapshot', 'npm', ['run', 'snapshot', '--', 'example'], figures);
    step('export', 'npm', ['run', 'export', '--', '--formats', 'png,jpeg,pdf,html'], figures);

    const missing = EXPORTS.filter((file) => !fs.existsSync(path.join(figures, 'exports', file)));
    if (missing.length) fail(`export didn't write ${missing.join(', ')}`);

    console.log('\nsmoke test passed');
  } finally {
    if (process.env.KEEP_SMOKE_TEST) console.log(`kept ${project}`);
    else fs.rmSync(project, { recursive: true, force: true });
  }
}

/** Pack both packages into dist/ and return each tarball's path by package name. */
function packBoth() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST);
  step('sync files', 'node', ['scripts/sync-files.js'], ROOT);

  const tarballs = {};
  for (const name of ['agentfigs', 'create-agentfigs']) {
    step(`pack ${name}`, 'npm', ['pack', '--workspace', name, '--pack-destination', DIST], ROOT);
    const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'packages', name, 'package.json'), 'utf8'));
    tarballs[name] = path.join(DIST, `${name}-${version}.tgz`);
  }
  return tarballs;
}

/** Run one step of the test, stopping the test if it fails. */
function step(label, command, args, cwd) {
  console.log(`\n--- ${label}`);
  const result = spawnSync(command, args, { cwd, stdio: 'inherit' });
  if (result.status !== 0) fail(`${label} failed (exit ${result.status})`);
}

/** Report a failure and exit. */
function fail(message) {
  console.error(`\nsmoke test failed: ${message}`);
  process.exit(1);
}

smokeTest();
