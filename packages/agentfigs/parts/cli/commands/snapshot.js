import path from 'node:path';
import { describeFigure, exportSettings, listFigures, messages, part } from 'agentfigs/core';
import { printError } from '../report.js';

/** Render each named figure (or every figure) and print its PNG path, or why it failed, and any warnings. */
export async function snapshot(workspace, slugs, flags) {
  const { Renderer } = await part(workspace, 'exporter');
  const scale = Number(flags.scale ?? workspace.config.snapshot.scale);
  const figures = slugs.length ? slugs.map((slug) => describeFigure(workspace, slug) ?? { slug, kind: 'missing' }) : listFigures(workspace);
  const renderer = await Renderer.open(workspace);
  let failed = false;

  try {
    for (const figure of figures) {
      // Report missing or empty folders without rendering
      if (figure.kind === 'missing' || figure.kind === 'empty') {
        printError(figure.slug, null, figure.kind === 'empty' ? messages.EMPTY_FOLDER : `there is no folder src/${figure.slug}/.`);
        failed = true;
        continue;
      }

      // Render, then print the path first so agents can open it
      const file = path.join(workspace.paths.exports, '.snapshots', `${figure.slug}.png`);
      const result = await renderer.snapshot(figure, scale, file, { formats: exportSettings(workspace, figure).formats });
      if (result.file) {
        console.log(`${result.file}  (${result.width}x${result.height} at ${result.scale}x)`);
      } else {
        printError(figure.slug, null, result.error);
        failed = true;
      }
      for (const warning of result.warnings) console.log(`warn   ${figure.slug}: ${warning}`);
    }
  } finally {
    await renderer.close();
  }
  return failed ? 1 : 0;
}
