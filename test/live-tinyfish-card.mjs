import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { CdpSession, listCdpTargets } from '../sidecars/prism_studio/cdp-bridge.mjs';

// Run with an expanded TinyFish test card from a successful search in view.
const port = Number(process.argv[2] || 19340);
const artifacts = new URL('../artifacts/tinyfish-card/', import.meta.url);
await mkdir(artifacts, { recursive: true });
const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
const errors = [];
let guest, contextId;
try {
  const page = browser.contexts().flatMap(context => context.pages())
    .find(candidate => /^app:\/\/-\/(?:index\.html)?(?:[?#]|$)/.test(candidate.url()));
  assert.ok(page, 'Codex main window must be open');
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', event => {
    if (event.type() === 'error') errors.push(event.text());
  });
  const frame = page.locator('[data-mcp-app-frame][data-neri-empty-tinyfish-card]').last();
  await frame.waitFor({ state: 'attached' });
  const { url, anchor } = await frame.evaluate(node => ({
    url: node.querySelector('webview').getAttribute('src'),
    anchor: node.style.positionAnchor,
  }));
  const readLayout = ({ url, anchor }) => {
    const frame = [...document.querySelectorAll('[data-mcp-app-frame]')].find(node =>
      node.style.positionAnchor === anchor && node.querySelector('webview')?.getAttribute('src') === url);
    const slot = [...document.querySelectorAll('[data-mcp-app-frame-anchor]')].find(node =>
      node.style.getPropertyValue('--mcp-app-frame-anchor').trim() === anchor);
    const card = slot?.closest('[data-mcp-app-card]');
    if (!frame || !card) return null;
    return { frameHeight: frame.getBoundingClientRect().height, cardHeight: card.getBoundingClientRect().height };
  };
  const snapshot = name => page.screenshot({ path: fileURLToPath(new URL(name, artifacts)) });
  const identity = { url, anchor };
  const waitForLayout = async hidden => {
    const deadline = Date.now() + 7000;
    do {
      const layout = await page.evaluate(readLayout, identity);
      if (layout && (hidden
        ? layout.frameHeight === 0 && layout.cardHeight === 0
        : layout.frameHeight > 0 && layout.cardHeight > 0)) return layout;
      await new Promise(resolve => setTimeout(resolve, 150));
    } while (Date.now() < deadline);
    assert.fail(`Expected the TinyFish card to be ${hidden ? 'hidden' : 'visible'}`);
  };
  assert.deepEqual(await page.evaluate(readLayout, identity), { frameHeight: 0, cardHeight: 0 });
  await snapshot('01-empty-hidden.png');

  const target = (await listCdpTargets(port)).find(candidate => candidate.type === 'webview' && candidate.url === url);
  assert.ok(target, 'The hidden guest must remain mounted');
  guest = await CdpSession.connect(target.webSocketDebuggerUrl);
  const { frameTree } = await guest.send('Page.getFrameTree');
  const { executionContextId } = await guest.send('Page.createIsolatedWorld', {
    frameId: frameTree.childFrames[0].frame.id,
    worldName: 'neri-tinyfish-live-test',
  });
  contextId = executionContextId;
  const evaluateGuest = expression => guest.send('Runtime.evaluate', { contextId, expression, returnByValue: true });
  const simulatedNotice = await evaluateGuest(`(() => {
    const root = document.getElementById('root');
    if (!root?.querySelector(':scope > div[aria-hidden="true"]')) return false;
    const notice = document.createElement('section');
    notice.id = 'neri-test-quota-notice';
    notice.textContent = 'TinyFish quota notice (test only)';
    root.append(notice);
    return true;
  })()`);
  assert.equal(simulatedNotice.result.value, true);
  await waitForLayout(false);
  await snapshot('02-notice-visible.png');

  await evaluateGuest(`document.getElementById('neri-test-quota-notice')?.remove()`);
  await waitForLayout(true);
  await snapshot('03-empty-hidden-again.png');
  assert.deepEqual(errors, []);
  console.log('TinyFish live card: empty hidden, simulated notice visible, empty hidden again.');
} finally {
  if (guest) {
    if (contextId) await guest.send('Runtime.evaluate', {
      contextId,
      expression: `document.getElementById('neri-test-quota-notice')?.remove()`,
    }).catch(() => {});
    guest.close();
  }
  await browser.close();
}
