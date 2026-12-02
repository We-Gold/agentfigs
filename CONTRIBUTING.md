# Contributing to agentfigs

- `packages/agentfigs`: the runtime (CLI, server, exporter, dashboard, template, scaffold, schema).
- `packages/create-agentfigs`: `npm create agentfigs`, which runs `agentfigs init`.

## Development

```
npm install                                   # links the workspaces, installs Playwright
mkdir -p dist && npm run pack:local           # dist/agentfigs-<version>.tgz

# Try it in any project exactly as users get it (installs from the tarball):
node packages/agentfigs/bin/agentfigs.js init /path/to/project/figures --local dist/agentfigs-0.1.0.tgz
```

The lockfile pins the tarball's hash, so after repacking the same version, delete `node_modules/agentfigs` and
`package-lock.json` in the test project before `npm install`, or it keeps the old build.

`sandbox/` (gitignored) is a scratch workspace inside the repo that resolves `agentfigs` through the workspace link:
`cd sandbox && node ../packages/agentfigs/bin/agentfigs.js snapshot <slug>`.

All code is plain ESM JavaScript with no build step, so ejected parts are directly editable.

`README.md` at the repo root is the user guide. `npm run sync:readme` copies it into both packages (it also runs
before `pack:local`), so the npm pages match. Edit only the root copy.
