import fs from 'node:fs';
import path from 'node:path';
import { CONFIG_FILE } from 'agentfigs/core';

const IGNORED = /(^|[\\/])(node_modules|\.git)([\\/]|$)/;
const SETTLE_MS = 120;

/** Script for figures opened in their own tab: reload when the figure or the theme changes. */
export const LIVE_CLIENT = `(() => {
  const slug = document.currentScript.dataset.slug;
  const events = new EventSource('/__agentfigs/events');
  events.onmessage = (message) => {
    const event = JSON.parse(message.data);
    if (event.type === 'change' && (event.slug === slug || event.slug === '*')) location.reload();
  };
})();`;

/** Keep track of connected event-stream clients and send events to all of them. */
export class EventHub {
  clients = new Set();

  /** Open an event stream on this response and keep it until the client disconnects. */
  connect(req, res) {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
    res.write(': connected\n\n');
    this.clients.add(res);
    req.on('close', () => this.clients.delete(res));
  }

  /** Send an event to every connected client. */
  broadcast(event) {
    const message = `data: ${JSON.stringify(event)}\n\n`;
    for (const client of this.clients) client.write(message);
  }

  /** End every open stream. */
  close() {
    for (const client of this.clients) client.end();
    this.clients.clear();
  }
}

/** Watch the workspace and broadcast changes: a figure slug, '*' for theme or shared files, or a config event. */
export function watchWorkspace(workspace, hub) {
  const pending = new Map();
  const exportsFolder = path.relative(workspace.root, workspace.paths.exports).split(path.sep)[0];

  return fs.watch(workspace.root, { recursive: true }, (_event, filename) => {
    if (!filename || IGNORED.test(filename)) return;
    const target = changeTarget(workspace, filename, exportsFolder);
    if (!target) return;

    // Collapse bursts of writes into one event per target
    clearTimeout(pending.get(target));
    pending.set(target, setTimeout(() => {
      pending.delete(target);
      hub.broadcast(target === 'config' ? { type: 'config' } : { type: 'change', slug: target });
    }, SETTLE_MS));
  });
}

/** Decide what a changed file affects, or return null when nothing visible depends on it. */
function changeTarget(workspace, filename, exportsFolder) {
  const parts = filename.split(/[\\/]/);
  if (parts[0] === exportsFolder) return null;

  if (parts[0] === 'src' && parts[1]) return parts[1];
  if (filename === workspace.config.theme || parts[0] === 'shared') return '*';
  if (filename === CONFIG_FILE) return 'config';
  return null;
}
