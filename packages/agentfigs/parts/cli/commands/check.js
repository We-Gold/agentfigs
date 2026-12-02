import fs from 'node:fs';
import path from 'node:path';
import {
  FORMATS, PARTS, SLUG_PATTERN, STATUSES, describeFigure, exportSettings, figureSize, figureTitle, listFigures, messages, part,
} from 'agentfigs/core';

/** Report errors, warnings and changes made; with --render, also render every figure. */
export async function check(workspace, _args, flags) {
  const report = { notes: [], warnings: [], errors: [] };

  checkConfig(workspace, report);
  reconcileRegistry(workspace, report, { prune: Boolean(flags.prune) });
  for (const figure of listFigures(workspace)) checkFigure(workspace, figure, report, { render: Boolean(flags.render) });
  if (flags.render) await renderAll(workspace, report);

  // Print notes, then warnings, then errors, then a summary line
  for (const note of report.notes) console.log(`note   ${note}`);
  for (const warning of report.warnings) console.log(`warn   ${warning}`);
  for (const error of report.errors) console.log(`error  ${error}`);
  const counts = `${listFigures(workspace).length} figure(s), ${report.errors.length} error(s), ${report.warnings.length} warning(s)`;
  console.log(`${report.errors.length ? 'failed' : 'ok'}: ${counts}`);

  return report.errors.length ? 1 : 0;
}

/** Check workspace-level settings: formats, theme, size presets and ejected parts. */
function checkConfig(workspace, report) {
  const { config } = workspace;

  const badFormats = config.export.formats.filter((format) => !FORMATS.includes(format));
  if (badFormats.length) report.errors.push(`config: unknown export format(s) ${badFormats.join(', ')} (known: ${FORMATS.join(', ')})`);

  if (!fs.existsSync(workspace.paths.theme)) report.errors.push(`config: theme file ${config.theme} not found`);

  for (const [name, preset] of Object.entries(config.sizes)) {
    if (!(preset?.width > 0)) report.errors.push(`config: size preset "${name}" needs a positive width`);
  }

  for (const name of Object.keys(config.ejected)) {
    if (!PARTS.includes(name)) {
      report.errors.push(`config: unknown ejected part "${name}"`);
    } else if (!fs.existsSync(path.join(workspace.paths.system, name, 'index.js'))) {
      report.warnings.push(`config: part "${name}" is marked ejected but system/${name}/index.js is missing; the packaged copy is used`);
    }
  }
}

/** Register figure folders missing from the registry, and flag (or prune) entries whose folder is gone. */
function reconcileRegistry(workspace, report, { prune }) {
  let changed = false;

  // Add unregistered folders as drafts
  for (const figure of listFigures(workspace)) {
    if (figure.registered || figure.kind === 'empty') continue;
    Object.assign(workspace.entry(figure.slug), { title: figureTitle(figure) });
    report.notes.push(`registered src/${figure.slug}/`);
    changed = true;
  }

  // Handle entries whose folder no longer exists
  for (const slug of Object.keys(workspace.raw.figures ?? {})) {
    if (describeFigure(workspace, slug)) continue;
    if (prune) {
      delete workspace.raw.figures[slug];
      report.notes.push(`removed registry entry "${slug}" (no folder)`);
      changed = true;
    } else {
      report.warnings.push(`registry: "${slug}" has no folder src/${slug}/ (npm run check -- --prune removes it)`);
    }
  }

  if (changed) workspace.save();
}

/** Check one figure's folder name, contents, size, status and export formats; rendering checks SVG more reliably. */
function checkFigure(workspace, figure, report, { render }) {
  const where = `src/${figure.slug}`;

  if (!SLUG_PATTERN.test(figure.slug)) report.warnings.push(`${where}: folder names should be lowercase letters, digits and dashes`);
  if (figure.kind === 'empty') {
    report.errors.push(`${where}: ${messages.EMPTY_FOLDER}`);
    return;
  }

  const size = figureSize(workspace, figure);
  if (size.error) report.errors.push(`${where}: ${size.error}`);

  if (figure.meta.status && !STATUSES.includes(figure.meta.status)) {
    report.warnings.push(`${where}: status should be one of ${STATUSES.join(', ')}`);
  }

  const unknown = (figure.meta.export?.formats ?? []).filter((format) => !FORMATS.includes(format));
  if (unknown.length) report.errors.push(`${where}: unknown export format(s) ${unknown.join(', ')}`);

  const svgProblem = !render && exportSettings(workspace, figure).formats.includes('svg') && staticSvgProblem(figure);
  if (svgProblem) report.warnings.push(`${where}: ${svgProblem}`);
}

/**
 * Explain why a figure surely can't be exported as SVG, judging from its files alone.
 * Figures with scripts may draw their <svg> at runtime, so those are left to check --render.
 */
function staticSvgProblem(figure) {
  if (figure.kind === 'external') return /\.svg$/i.test(figure.source) ? null : messages.svgFromRaster(figure.source);

  const html = fs.readFileSync(path.join(figure.dir, 'index.html'), 'utf8');
  if (/<svg\b/i.test(html) || /<script\b/i.test(html)) return null;
  return messages.svgNotSingle({ elements: 0, svgs: 0 });
}

/** Render every figure once and report what the browser saw, including formats that would fail. */
async function renderAll(workspace, report) {
  const { Renderer } = await part(workspace, 'exporter');
  const renderer = await Renderer.open(workspace);

  try {
    for (const figure of listFigures(workspace)) {
      // Skip figures whose folder or size is already reported as an error
      if (figure.kind === 'empty' || figureSize(workspace, figure).error) continue;

      const file = path.join(workspace.paths.exports, '.snapshots', `${figure.slug}.png`);
      const result = await renderer.snapshot(figure, 1, file, { formats: exportSettings(workspace, figure).formats });

      if (result.error) report.errors.push(`src/${figure.slug}: ${result.error}`);
      for (const warning of result.warnings) report.warnings.push(`src/${figure.slug}: ${warning}`);
    }
  } finally {
    await renderer.close();
  }
}
