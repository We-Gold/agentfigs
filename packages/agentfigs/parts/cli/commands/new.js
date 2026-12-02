import fs from 'node:fs';
import path from 'node:path';
import { SLUG_PATTERN, messages, part } from 'agentfigs/core';

/** Create src/<slug>/ from the template, sized by flags or the default preset. */
export async function newFigure(workspace, [slug], flags) {
  if (!slug || !SLUG_PATTERN.test(slug)) {
    console.error('usage: npm run new -- <slug>   (lowercase letters, digits and dashes)');
    return 1;
  }

  const dir = path.join(workspace.paths.src, slug);
  if (fs.existsSync(dir)) {
    console.error(`src/${slug}/ already exists`);
    return 1;
  }

  const sizeAttributes = sizeAttributesFor(workspace, flags);
  if (sizeAttributes.error) {
    console.error(sizeAttributes.error);
    return 1;
  }

  // Copy the template, which may be ejected
  const title = flags.title ?? titleFromSlug(slug);
  const template = await part(workspace, 'template');
  template.createFigure(dir, { title, sizeAttributes });

  // Register the figure as a draft
  Object.assign(workspace.entry(slug), { title, tags: [], status: 'draft' });
  workspace.save();

  console.log(path.join(dir, 'index.html'));
  return 0;
}

/** Build the root's size attributes from --width/--height, --size, or the configured default preset. */
function sizeAttributesFor(workspace, flags) {
  if (flags.width) {
    const height = flags.height === 'auto' ? 'auto' : Number(flags.height);
    return `data-width="${Number(flags.width)}"` + (flags.height ? ` data-height="${height}"` : '');
  }

  const preset = flags.size ?? workspace.config.new.size;
  if (!workspace.config.sizes[preset]) {
    return { error: messages.unknownPreset(preset, Object.keys(workspace.config.sizes)) };
  }
  return `data-size="${preset}"`;
}

/** Turn "data-pipeline" into "Data pipeline". */
function titleFromSlug(slug) {
  const words = slug.replace(/-/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
