import { PARTS, VERSION } from 'agentfigs/core';
import { parseArgs } from './args.js';
import { check } from './commands/check.js';
import { dashboard } from './commands/dashboard.js';
import { eject } from './commands/eject.js';
import { exportCommand } from './commands/export.js';
import { list } from './commands/list.js';
import { newFigure } from './commands/new.js';
import { setup } from './commands/setup.js';
import { snapshot } from './commands/snapshot.js';
import { upgrade } from './commands/upgrade.js';

const COMMANDS = {
  new: newFigure,
  list,
  check,
  snapshot,
  export: exportCommand,
  dashboard,
  eject,
  upgrade,
  setup,
};

const HELP = `agentfigs ${VERSION}

  npm run dashboard [-- --port 4321 --no-open]   Browse, organize and export figures
  npm run new -- <slug> [--size <preset> | --width N [--height N|auto]] [--title "..."]
  npm run snapshot -- [slug...] [--scale N]       PNG to look at while working; prints its path
  npm run export -- [slug...] [--formats png,pdf] [--force]
  npm run check [-- --render] [-- --prune]        Validate config and figures; register new folders
  npm run list [-- --json]
  npm run eject -- <part>                         Copy a part (${PARTS.join(', ')}) into system/ to customize it
  npm run upgrade [-- --no-install] [-- --finish] Update agentfigs and merge upstream changes into ejected parts
  npm run setup                                   Make sure a browser is available for rendering`;

/** Run a command in the workspace and return the process exit code. */
export async function run(workspace, argv) {
  const { positional, flags } = parseArgs(argv);
  const [name, ...args] = positional;

  // Print help when asked, or when no command is given
  if (!name || name === 'help' || flags.help) {
    console.log(HELP);
    return 0;
  }

  const command = COMMANDS[name];
  if (!command) {
    console.error(`unknown command "${name}"\n\n${HELP}`);
    return 1;
  }
  return (await command(workspace, args, flags)) ?? 0;
}
