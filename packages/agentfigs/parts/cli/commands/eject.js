import fs from 'node:fs';
import path from 'node:path';
import { PARTS, VERSION, packagedPartDir } from 'agentfigs/core';

/** Copy a part to system/<part>, keep a pristine copy in system/.base/<part>, and record the version. */
export function eject(workspace, [name]) {
  if (!PARTS.includes(name)) {
    console.error(`usage: npm run eject -- <part>   (parts: ${PARTS.join(', ')})`);
    return 1;
  }

  const target = path.join(workspace.paths.system, name);
  if (workspace.config.ejected[name] || fs.existsSync(target)) {
    console.error(`${name} is already ejected (system/${name}/)`);
    return 1;
  }

  // Copy the part twice: one copy to edit, one to diff against during upgrades
  const source = packagedPartDir(name);
  fs.cpSync(source, target, { recursive: true });
  fs.cpSync(source, path.join(workspace.paths.system, '.base', name), { recursive: true });

  // Record the eject so the workspace runs the local copy
  workspace.raw.ejected = { ...workspace.raw.ejected, [name]: VERSION };
  workspace.save();

  console.log(`ejected ${name} to ${target}`);
  console.log(`edit it freely; it now runs instead of the packaged copy. system/.base/${name}/ is the pristine copy used by upgrades.`);
  return 0;
}
