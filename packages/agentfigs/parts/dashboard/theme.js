import fs from 'node:fs';

const TOKEN = /(--fig-[\w-]+)\s*:\s*([^;]+);/g;
const TOKEN_NAME = /^--fig-[\w-]+$/;

/** List the theme's tokens in file order. */
export function readTokens(workspace) {
  if (!fs.existsSync(workspace.paths.theme)) return [];

  const css = fs.readFileSync(workspace.paths.theme, 'utf8');
  return [...css.matchAll(TOKEN)].map(([, name, value]) => ({ name, value: value.trim() }));
}

/** Replace token values in place, leaving comments and other rules untouched. */
export function writeTokens(workspace, tokens) {
  let css = fs.readFileSync(workspace.paths.theme, 'utf8');

  for (const [name, value] of Object.entries(tokens)) {
    // Ignore names that aren't tokens and values that could break out of the declaration
    if (!TOKEN_NAME.test(name) || /[;{}]/.test(String(value))) continue;

    const declaration = new RegExp(`(${name.replace(/-/g, '\\-')}\\s*:\\s*)([^;]+)(;)`);
    css = css.replace(declaration, `$1${String(value).trim()}$3`);
  }

  fs.writeFileSync(workspace.paths.theme, css);
}
