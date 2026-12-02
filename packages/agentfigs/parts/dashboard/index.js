import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { part } from 'agentfigs/core';
import { apiRoutes, matchRoute } from './api.js';

const UI_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ui');
const UI_PREFIX = '/__agentfigs/ui/';

/** Start the dashboard server and open it in the default browser. */
export async function startDashboard(workspace, { port = 4321, open = true } = {}) {
  const exporter = await part(workspace, 'exporter');
  const { startServer, contentType, readJson, sendJson } = await part(workspace, 'server');
  const exports = new ExportQueue(workspace, exporter);
  const routes = apiRoutes(workspace, exporter, (options) => exports.run(options));

  /** Serve the dashboard page and its assets. */
  const serveUi = (req, res, url) => {
    if (req.method !== 'GET') return false;
    const name = url.pathname === '/' ? 'index.html' : url.pathname.startsWith(UI_PREFIX) ? url.pathname.slice(UI_PREFIX.length) : null;
    if (!name) return false;

    const file = path.join(UI_DIR, path.normalize(name));
    if (!file.startsWith(UI_DIR + path.sep) || !fs.existsSync(file)) return false;

    res.writeHead(200, { 'content-type': contentType(file), 'cache-control': 'no-store' });
    fs.createReadStream(file).pipe(res);
    return true;
  };

  /** Answer API requests, reloading the config first to pick up edits made elsewhere. */
  const serveApi = async (req, res, url) => {
    if (!url.pathname.startsWith('/api/')) return false;
    workspace.reload();

    const route = matchRoute(routes, req.method, url.pathname);
    if (!route) {
      sendJson(res, 404, { error: `no route ${req.method} ${url.pathname}` });
      return true;
    }

    try {
      const body = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readJson(req) : {};
      sendJson(res, 200, await route.handler(body, ...route.params));
    } catch (error) {
      sendJson(res, 500, { error: error.message });
    }
    return true;
  };

  // Start serving, with file watching for live updates
  const server = await startServer(workspace, { port, handlers: [serveUi, serveApi], watch: true });
  exports.onProgress = (event) => server.broadcast({ type: 'export', ...event });
  console.log(`agentfigs dashboard: ${server.url}  (Ctrl+C to stop)`);
  if (open) openInBrowser(server.url);

  // Close the browser and server on Ctrl+C
  const shutdown = async () => {
    await exports.close();
    await server.close();
    process.exit(0);
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  return server;
}

/** Runs exports one at a time on a browser that stays open between requests. */
class ExportQueue {
  renderer = null;
  tail = Promise.resolve();
  onProgress = null;

  constructor(workspace, exporter) {
    this.workspace = workspace;
    this.exporter = exporter;
  }

  /** Queue an export and resolve with its results once it has run. */
  run(options) {
    const job = this.tail.then(async () => {
      this.renderer ??= await this.exporter.Renderer.open(this.workspace);
      return this.exporter.exportFigures(this.workspace, { ...options, renderer: this.renderer, onProgress: this.onProgress });
    });

    // Keep the queue going after a failed job
    this.tail = job.catch(() => {});
    return job;
  }

  /** Close the shared browser, if one was started. */
  async close() {
    await this.renderer?.close().catch(() => {});
  }
}

/** Open a URL in the default browser, ignoring failures. */
function openInBrowser(url) {
  const [command, args] =
    process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  spawn(command, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}
