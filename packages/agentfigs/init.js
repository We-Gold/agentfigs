import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { PACKAGE_DIR, VERSION } from './core/index.js';
import { parseArgs } from './parts/cli/args.js';

const SCRIPTS = Object.fromEntries(
  ['dashboard', 'new', 'snapshot', 'export', 'check', 'list', 'eject', 'upgrade', 'setup'].map((name) => [name, `agentfigs ${name}`])
);

/** Create a workspace: `agentfigs init [dir] [--local <path>] [--no-install] [--pointer|--no-pointer] [--force]`. */
export async function init(argv) {
  const { positional, flags } = parseArgs(argv);
  const target = path.resolve(positional[0] ?? 'figures');
  const folder = path.relative(process.cwd(), target) || '.';

  if (fs.existsSync(target) && fs.readdirSync(target).length && !flags.force) {
    throw new Error(`${folder}/ already exists and isn't empty (use --force to add the scaffold anyway)`);
  }

  // Copy the scaffold and write the workspace's package.json
  copyScaffold(target);
  writePackageJson(target, flags.local ? `file:${path.resolve(flags.local)}` : `^${VERSION}`);
  console.log(`created ${folder}/`);

  if (flags.install !== false) installDependencies(target, folder);
  await addPointer(target, flags.pointer);

  console.log(`
next:
  cd ${folder}
  npm run dashboard           browse and export figures
  npm run snapshot -- example render the example figure
Agents: point them at ${folder}/AGENTS.md.`);
}

/** Copy the scaffold into `target` and link the agent skills for Claude Code. */
function copyScaffold(target) {
  fs.cpSync(path.join(PACKAGE_DIR, 'scaffold'), target, { recursive: true });

  // Restore .gitignore, which npm drops from published packages
  fs.renameSync(path.join(target, 'gitignore'), path.join(target, '.gitignore'));

  // Link .claude/skills to the canonical .agents/skills, copying where links aren't allowed
  const link = path.join(target, '.claude', 'skills');
  fs.mkdirSync(path.dirname(link), { recursive: true });
  try {
    fs.symlinkSync(path.join('..', '.agents', 'skills'), link, 'dir');
  } catch {
    fs.cpSync(path.join(target, '.agents', 'skills'), link, { recursive: true });
  }
}

/** Write a package.json with the npm scripts and the agentfigs dependency. */
function writePackageJson(target, dependency) {
  const manifest = {
    name: 'figures',
    private: true,
    type: 'module',
    scripts: SCRIPTS,
    dependencies: { agentfigs: dependency },
  };
  fs.writeFileSync(path.join(target, 'package.json'), JSON.stringify(manifest, null, 2) + '\n');
}

/** Run npm install, then make sure a browser can render figures. */
function installDependencies(target, folder) {
  const options = { cwd: target, stdio: 'inherit', shell: process.platform === 'win32' };

  console.log('installing dependencies…');
  const install = spawnSync('npm', ['install', '--no-fund', '--no-audit'], options);
  if (install.status !== 0) throw new Error(`npm install failed in ${folder}/`);

  const setup = spawnSync('npm', ['run', '--silent', 'setup'], options);
  if (setup.status !== 0) console.log('warning: no browser available yet; run "npm run setup" in the figures folder');
}

/** Add a short pointer to the workspace in the parent project's AGENTS.md or CLAUDE.md, asking first if unsure. */
async function addPointer(target, choice) {
  const parent = path.dirname(target);
  const folder = path.basename(target);

  // Skip when declined, or when a pointer is already there
  const existing = ['AGENTS.md', 'CLAUDE.md'].map((name) => path.join(parent, name)).filter((file) => fs.existsSync(file));
  if (choice === false || existing.some((file) => fs.readFileSync(file, 'utf8').includes(`${folder}/AGENTS.md`))) return;

  // Add to the existing files, or create AGENTS.md when there are none
  const files = existing.length ? existing : [path.join(parent, 'AGENTS.md')];
  if (choice === undefined && !(await confirm(`Add a pointer to ${folder}/AGENTS.md in ${files.map(displayPath).join(' and ')}${existing.length ? '' : ' (new file)'}?`))) {
    return;
  }

  const pointer = `\n## Figures\n\nFigures live in \`${folder}/\` (agentfigs). Before creating or editing a figure, read \`${folder}/AGENTS.md\` and run its commands from inside \`${folder}/\`.\n`;
  for (const file of files) {
    fs.appendFileSync(file, pointer);
    console.log(`added a figures pointer to ${displayPath(file)}`);
  }
}

/** Ask a yes/no question on the terminal, answering no when there is no terminal. */
async function confirm(question) {
  if (!process.stdin.isTTY) return false;

  const prompt = readline.createInterface({ input: process.stdin, output: process.stdout });
  const reply = await prompt.question(`${question} [Y/n] `);
  prompt.close();
  return !/^n/i.test(reply.trim());
}

/** Show a path relative to where the command was run. */
function displayPath(file) {
  return path.relative(process.cwd(), file) || path.basename(file);
}
