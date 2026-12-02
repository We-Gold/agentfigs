import { spawnSync } from 'node:child_process';
import { part } from 'agentfigs/core';

/** Report the browser that will render figures, installing Playwright's Chromium when none starts. */
export async function setup(workspace) {
  const { launchBrowser } = await part(workspace, 'exporter');

  try {
    const browser = await launchBrowser();
    console.log(`browser ready: ${browser.browserType().name()} ${browser.version()}`);
    await browser.close();
    return 0;
  } catch {
    console.log('no usable browser found; installing Playwright Chromium');
    const install = spawnSync('npx', ['playwright', 'install', 'chromium'], {
      cwd: workspace.root,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    return install.status ?? 1;
  }
}
