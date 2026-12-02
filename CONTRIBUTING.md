# Contributing to agentfigs

- `packages/agentfigs`: the runtime (CLI, server, exporter, dashboard, template, scaffold, schema).
- `packages/create-agentfigs`: `npm create agentfigs`, which runs `agentfigs init`.

## Development

```
npm install                                   # links the workspaces, installs Playwright
npm test                                      # pack, create a workspace with create-agentfigs, export
npm run pack:local                            # dist/agentfigs-<version>.tgz and dist/create-agentfigs-<version>.tgz

# Try it in any project exactly as users get it (installs from the tarball):
node packages/agentfigs/bin/agentfigs.js init /path/to/project/figures --local dist/agentfigs-0.1.0.tgz
```

The lockfile pins the tarball's hash, so after repacking the same version, delete `node_modules/agentfigs` and
`package-lock.json` in the test project before `npm install`, or it keeps the old build.

`sandbox/` (gitignored) is a scratch workspace inside the repo that resolves `agentfigs` through the workspace link:
`cd sandbox && node ../packages/agentfigs/bin/agentfigs.js snapshot <slug>`.

All code is plain ESM JavaScript with no build step, so ejected parts are directly editable.

`README.md` at the repo root is the user guide. `npm run sync:files` copies it and `LICENSE` into both packages
(it also runs before packing, testing and publishing), so the npm pages match. Edit only the root copies.

## Releasing

Releases publish from GitHub Actions (`.github/workflows/release.yml`) through npm trusted publishing, so no npm
token is stored anywhere.

1. `npm run version:set -- 0.2.0` sets both packages to the version and points create-agentfigs at it.
2. Commit and push, and wait for CI to pass.
3. Publish a GitHub release tagged `v0.2.0` (`gh release create v0.2.0 --generate-notes`). The workflow checks the tag
   matches the versions, runs `npm test`, then publishes agentfigs and create-agentfigs. A version with a suffix,
   like `0.2.0-beta.1`, goes to the `next` tag instead of `latest`.

Re-running a failed release is safe: versions already on npm are skipped. To rehearse without publishing, run
`node scripts/publish.js v0.2.0 --dry-run`.

### First release (once)

npm can only trust a workflow for a package that already exists, so 0.1.0 is published by hand:

1. `npm login`, then `npm run sync:files`, then
   `npm publish --workspace agentfigs --access public` and `npm publish --workspace create-agentfigs --access public`.
2. On npmjs.com, open each package's Settings → Trusted publishing, choose GitHub Actions, and enter owner `We-Gold`,
   repository `agentfigs`, workflow `release.yml`.
3. Optionally, in the same settings, require two-factor authentication and disallow tokens, so only the workflow
   can publish.
4. Create the `v0.1.0` GitHub release; the workflow skips both packages since they're already published.
