import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TEMPLATE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'figure');
const TEXT_FILE = /\.(html|css|js|json|md|txt|svg)$/i;

/** Copy the template into `dir`, filling {{title}} and {{size}} in text files. */
export function createFigure(dir, { title, sizeAttributes }) {
  fs.mkdirSync(dir, { recursive: true });

  for (const name of fs.readdirSync(TEMPLATE_DIR)) {
    const source = path.join(TEMPLATE_DIR, name);
    const target = path.join(dir, name);

    // Copy binary files as they are
    if (!TEXT_FILE.test(name)) {
      fs.copyFileSync(source, target);
      continue;
    }

    const text = fs.readFileSync(source, 'utf8');
    fs.writeFileSync(target, text.replaceAll('{{title}}', escapeHtml(title)).replaceAll('{{size}}', sizeAttributes));
  }
}

/** Escape text for use inside HTML. */
function escapeHtml(text) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
  return text.replace(/[&<>"]/g, (character) => entities[character]);
}
