// Flags that never take a value, so the next argument stays positional
const BOOLEAN_FLAGS = new Set(['force', 'json', 'render', 'open', 'install', 'prune', 'help', 'finish', 'pointer']);

/** Split arguments into positionals and flags; `--name value`, `--name=value`, `--flag` and `--no-flag` all work. */
export function parseArgs(argv) {
  const positional = [];
  const flags = {};

  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];

    // Skip the separator npm passes through
    if (arg === '--') continue;

    if (arg.startsWith('--no-')) {
      flags[arg.slice(5)] = false;
    } else if (arg.startsWith('--')) {
      // Take the value after "=", or the next argument when this flag expects one
      let [name, value] = arg.slice(2).split(/=(.*)/s);
      const takesNext = value === undefined && !BOOLEAN_FLAGS.has(name) && index + 1 < argv.length && !argv[index + 1].startsWith('--');
      if (takesNext) value = argv[++index];
      flags[name] = value ?? true;
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

/** Split a comma-separated flag value into a list, or return undefined when the flag wasn't given. */
export function listFlag(value) {
  if (typeof value !== 'string') return undefined;
  return value.split(',').map((item) => item.trim()).filter(Boolean);
}
