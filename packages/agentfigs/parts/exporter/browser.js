import { chromium } from 'playwright';

// Playwright's own Chromium first, then browsers people usually have installed
const CANDIDATES = [{}, { channel: 'chrome' }, { channel: 'msedge' }];

/** Start the first browser that launches. */
export async function launchBrowser() {
  let lastError;

  for (const options of CANDIDATES) {
    try {
      return await chromium.launch(options);
    } catch (error) {
      lastError = error;
    }
  }

  const reason = lastError.message.split('\n')[0];
  throw new Error(`couldn't start a browser. Run "npx playwright install chromium" in the figures folder.\n  ${reason}`);
}
