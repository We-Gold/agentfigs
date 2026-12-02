import fs from 'node:fs';
import path from 'node:path';

export const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.tsv': 'text/tab-separated-values; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.pdf': 'application/pdf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
};

/** Look up the content type for a file name. */
export function contentType(file) {
  return CONTENT_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
}

/** Send a complete response that browsers won't cache. */
export function send(res, status, type, body) {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(body);
}

/** Send a JSON response. */
export function sendJson(res, status, body) {
  send(res, status, CONTENT_TYPES['.json'], JSON.stringify(body));
}

/** Stream a file from inside `root`, refusing paths that escape it. */
export function serveFile(root, res, pathname) {
  const file = path.normalize(path.join(root, decodeURIComponent(pathname)));
  if (file !== root && !file.startsWith(root + path.sep)) return send(res, 403, CONTENT_TYPES['.txt'], 'Forbidden');

  // Serve a folder's index.html
  const target = fs.existsSync(file) && fs.statSync(file).isDirectory() ? path.join(file, 'index.html') : file;
  if (!fs.existsSync(target)) return send(res, 404, CONTENT_TYPES['.txt'], `Not found: ${pathname}`);

  res.writeHead(200, { 'content-type': contentType(target), 'cache-control': 'no-store' });
  fs.createReadStream(target).pipe(res);
}

/** Read a request body as JSON. */
export function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('error', reject);
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('request body is not valid JSON'));
      }
    });
  });
}

/** Listen on `port`, moving to the next ports while it's taken (port 0 picks any free port). */
export async function listen(server, port, host, attempts = 20) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port + attempt, host, () => {
          server.off('error', reject);
          resolve();
        });
      });
      return;
    } catch (error) {
      if (error.code !== 'EADDRINUSE' || port === 0) throw error;
    }
  }
  throw new Error(`no free port between ${port} and ${port + attempts - 1}`);
}
