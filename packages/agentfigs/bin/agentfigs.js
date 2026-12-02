#!/usr/bin/env node

import { CONFIG_FILE, findRoot, loadWorkspace, part } from '../core/index.js';

const argv = process.argv.slice(2);

try {
  // Create a workspace before one exists
  if (argv[0] === 'init') {
    const { init } = await import('../init.js');
    await init(argv.slice(1));
    process.exit(0);
  }

  // Find the workspace this command runs in
  const root = findRoot();
  if (!root) {
    console.error(`agentfigs: no ${CONFIG_FILE} found here or in any parent folder. Run this inside a figures workspace.`);
    process.exit(1);
  }

  // Hand the command to the cli part, which may be ejected
  const workspace = loadWorkspace(root);
  const cli = await part(workspace, 'cli');
  process.exitCode = await cli.run(workspace, argv);
} catch (error) {
  console.error(`agentfigs: ${error.message}`);
  if (process.env.AGENTFIGS_DEBUG) console.error(error.stack);
  process.exit(1);
}
