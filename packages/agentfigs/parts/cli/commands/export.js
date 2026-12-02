import path from 'node:path';
import { part } from 'agentfigs/core';
import { listFlag } from '../args.js';
import { printError, printWarnings } from '../report.js';

/** Export the named figures (or all of them) and print each file written, format skipped, error and warning. */
export async function exportCommand(workspace, slugs, flags) {
  const { exportFigures } = await part(workspace, 'exporter');
  const results = await exportFigures(workspace, { slugs, formats: listFlag(flags.formats), force: Boolean(flags.force) });
  let failed = false;

  for (const result of results) {
    for (const file of Object.values(result.files)) console.log(path.relative(process.cwd(), file));
    if (result.skipped.length) console.log(`current  ${result.slug} (${result.skipped.join(', ')})`);

    // Print errors, then warnings about the files that were written
    for (const [format, error] of Object.entries(result.errors)) printError(result.slug, format, error);
    printWarnings(result.slug, result.warnings);
    if (Object.keys(result.errors).length) failed = true;
  }

  if (!results.length) console.log('no figures to export');
  return failed ? 1 : 0;
}
