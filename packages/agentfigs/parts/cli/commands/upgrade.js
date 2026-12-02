import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { PACKAGE_DIR } from 'agentfigs/core';

/** Install the latest agentfigs and write an UPSTREAM.diff for each ejected part that changed upstream. */
export function upgrade(workspace, _args, flags) {
  if (flags.finish) return finishUpgrade(workspace);

  // Install the latest release unless told not to
  if (flags.install !== false) {
    const install = spawnSync('npm', ['install', 'agentfigs@latest'], {
      cwd: workspace.root,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    if (install.status !== 0) return 1;
  }

  const installed = installedPackage(workspace);
  console.log(`agentfigs ${installed.version}`);

  // Stage each ejected part's upstream changes next to the local copy
  let pending = 0;
  for (const name of Object.keys(workspace.config.ejected)) {
    if (stagePart(workspace, installed, name)) pending++;
  }
  workspace.save();

  if (pending) {
    console.log('merge each diff into its part, keeping local changes (try `patch -p1 < UPSTREAM.diff` inside system/<part>/,');
    console.log('then resolve any rejected hunks by hand), and run: npm run upgrade -- --finish');
  }
  return 0;
}

/** Copy a part's new upstream version to system/.upstream and diff it against the base; return true if it changed. */
function stagePart(workspace, installed, name) {
  const { system } = workspace.paths;
  const upstream = path.join(system, '.upstream', name);
  fs.rmSync(upstream, { recursive: true, force: true });
  fs.cpSync(path.join(installed.dir, 'parts', name), upstream, { recursive: true });

  // Finish right away when upstream didn't change this part
  const diff = partDiff(system, name);
  if (!diff.trim()) {
    fs.rmSync(upstream, { recursive: true, force: true });
    workspace.raw.ejected[name] = installed.version;
    console.log(`${name}: no upstream changes`);
    return false;
  }

  fs.writeFileSync(path.join(system, name, 'UPSTREAM.diff'), diff);
  console.log(`${name}: upstream changes written to system/${name}/UPSTREAM.diff`);
  return true;
}

/** Make each staged upstream copy the new base, remove the diffs, and record the new version. */
function finishUpgrade(workspace) {
  const { system } = workspace.paths;
  const installed = installedPackage(workspace);

  for (const name of Object.keys(workspace.config.ejected)) {
    const upstream = path.join(system, '.upstream', name);
    if (!fs.existsSync(upstream)) continue;

    // Replace the base with the merged-in upstream copy
    const base = path.join(system, '.base', name);
    fs.rmSync(base, { recursive: true, force: true });
    fs.renameSync(upstream, base);
    fs.rmSync(path.join(system, name, 'UPSTREAM.diff'), { force: true });

    workspace.raw.ejected[name] = installed.version;
    console.log(`${name}: upgrade finished (${installed.version})`);
  }

  fs.rmSync(path.join(system, '.upstream'), { recursive: true, force: true });
  workspace.save();
  return 0;
}

/** Find the agentfigs the workspace has installed now, which may be newer than the code running. */
function installedPackage(workspace) {
  const link = path.join(workspace.root, 'node_modules', 'agentfigs');
  const dir = fs.existsSync(link) ? fs.realpathSync(link) : PACKAGE_DIR;
  const version = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version;
  return { dir, version };
}

/** Diff a part's base against its upstream copy, with paths relative to the part so `patch -p1` applies inside it. */
function partDiff(system, name) {
  const diff = diffFolders(system, path.join('.base', name), path.join('.upstream', name));
  return diff
    .replaceAll(`a/.base/${name}/`, 'a/')
    .replaceAll(`b/.upstream/${name}/`, 'b/')
    .replaceAll(`.base/${name}/`, '')
    .replaceAll(`.upstream/${name}/`, '');
}

/** Produce a unified diff between two folders with git, or with diff when git isn't available. */
function diffFolders(cwd, from, to) {
  const git = spawnSync('git', ['diff', '--no-index', '--no-color', from, to], { cwd, encoding: 'utf8' });
  if (!git.error && git.status <= 1) return git.stdout;

  const plain = spawnSync('diff', ['-ruN', from, to], { cwd, encoding: 'utf8' });
  if (!plain.error && plain.status <= 1) return plain.stdout;

  throw new Error('upgrade needs git or diff on PATH to compare ejected parts');
}
