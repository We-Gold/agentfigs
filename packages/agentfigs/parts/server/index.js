import http from 'node:http';
import { serveFigure } from './figure-page.js';
import { EventHub, LIVE_CLIENT, watchWorkspace } from './events.js';
import { CONTENT_TYPES, listen, send, serveFile } from './http.js';

export { readJson, send, sendJson, contentType } from './http.js';

const FIGURE_PATH = /^\/src\/([^/]+)\/(index\.html)?$/;

/**
 * Start the server for a workspace.
 * `handlers` get first look at each request and return true once they have answered it.
 */
export async function startServer(workspace, { port = 0, host = '127.0.0.1', handlers = [], watch = false } = {}) {
  const hub = new EventHub();

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      // Let callers such as the dashboard answer first
      for (const handler of handlers) {
        if (await handler(req, res, url)) return;
      }

      // Answer the built-in routes, then figure pages, then plain files
      if (url.pathname === '/favicon.ico') return send(res, 204, CONTENT_TYPES['.txt'], '');
      if (url.pathname === '/__agentfigs/events') return hub.connect(req, res);
      if (url.pathname === '/__agentfigs/live.js') return send(res, 200, CONTENT_TYPES['.js'], LIVE_CLIENT);

      const figure = url.pathname.match(FIGURE_PATH);
      if (figure) return serveFigure(workspace, res, decodeURIComponent(figure[1]), url.searchParams.get('view'));
      return serveFile(workspace.root, res, url.pathname);
    } catch (error) {
      send(res, 500, CONTENT_TYPES['.txt'], String(error.stack ?? error));
    }
  });

  await listen(server, port, host);
  const origin = `http://${host}:${server.address().port}`;
  const watcher = watch ? watchWorkspace(workspace, hub) : null;

  return {
    url: origin,
    broadcast: (event) => hub.broadcast(event),
    figureUrl: (slug, view) => `${origin}/src/${encodeURIComponent(slug)}/${view ? `?view=${view}` : ''}`,
    close: () => {
      watcher?.close();
      hub.close();
      server.closeAllConnections();
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
