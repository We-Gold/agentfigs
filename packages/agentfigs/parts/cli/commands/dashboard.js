import { part } from 'agentfigs/core';

/** Start the dashboard server and wait forever; Ctrl+C stops it. */
export async function dashboard(workspace, _args, flags) {
  const { startDashboard } = await part(workspace, 'dashboard');
  await startDashboard(workspace, { port: Number(flags.port ?? 4321), open: flags.open !== false });
  return new Promise(() => {});
}
