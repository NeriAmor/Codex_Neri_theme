import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const source = process.argv[2]
  ? pathToFileURL(resolve(process.argv[2], 'codex') + '/')
  : new URL('../codex/', import.meta.url);
const { script, panelScript } = await import(new URL('bridge.mjs', source));
const { effortSliderScript } = await import(new URL('effort-slider/bundle.mjs', source));
const effects = await readFile(new URL('typing-effects/effects.js', source), 'utf8');
const version = JSON.parse(await readFile(new URL('../package.json', source), 'utf8')).version;
const browser = await chromium.launch({ channel: 'msedge' });
const errors = [];

async function sample(turns) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  try {
    const turn = '<section data-talvt-turn-state="complete"><div data-user-message-bubble>Prompt</div>' +
      '<div data-markdown-text-style="assistant-message">' +
      '<p>Response with <code>source</code> and <strong>formatted text</strong>.</p>'.repeat(40) + '</div></section>';
    await page.setContent(`<main data-app-shell-frame><div data-app-shell-main-surface>
      <article data-chatgpt-conversation-selection-target style="height:560px;overflow:auto">
        ${turn.repeat(turns)}
        <section data-talvt-turn-state="in_progress"><div data-markdown-text-style="assistant-message" id="reply"><p>Streaming</p></div></section>
      </article>
      <div data-composer-surface-variant><input aria-label="Draft"></div></div></main>`);
    for (const code of [script, panelScript, effortSliderScript, effects]) await page.evaluate(code);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>';
    await page.route('https://theme.test/**', route => route.fulfill({ contentType: 'image/svg+xml', body: svg }));
    const url = 'data:image/svg+xml,' + encodeURIComponent(svg);
    await page.evaluate(url => window.__codexPrism.apply({
      enabled: true, url, kind: 'image', neriAssetBase: 'https://theme.test',
    }), url);
    await page.waitForFunction(() => document.documentElement.hasAttribute('data-codex-prism'));

    const backdropFilterCount = await page.locator('[data-user-message-bubble],[data-markdown-text-style="assistant-message"]')
      .evaluateAll(nodes => nodes.filter(node => getComputedStyle(node).backdropFilter !== 'none').length);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
    const before = await metrics();
    const workload = await page.evaluate(async () => {
      const reply = document.getElementById('reply');
      const query = document.querySelectorAll;
      const scans = { composer: 0, provider: 0, quota: 0, effort: 0, replies: 0 };
      const selectors = {
        composer: 'data-composer-surface-variant',
        provider: 'text-codex-description',
        quota: '[aria-label="Usage"]',
        effort: 'data-model-picker-power-slider',
        replies: 'data-talvt-turn-state="in_progress"',
      };
      document.querySelectorAll = function (selector) {
        for (const [key, value] of Object.entries(selectors)) if (selector.includes(value)) scans[key]++;
        return query.call(this, selector);
      };
      const mutations = 180;
      try {
        for (let tick = 0; tick < mutations; tick++) {
          const text = reply.lastElementChild.firstChild;
          text.appendData(' new text');
          if (tick % 3 === 0) {
            const paragraph = document.createElement('p');
            paragraph.innerHTML = 'Next <code>block</code>';
            reply.append(paragraph);
          }
          await new Promise(resolve => setTimeout(resolve, 0));
        }
        return { mutations, nodes: document.getElementsByTagName('*').length, scans };
      } finally {
        delete document.querySelectorAll;
      }
    });
    const after = await metrics();
    const draft = page.getByRole('textbox', { name: 'Draft' });
    await draft.fill('Long chat draft');
    assert.equal(await draft.inputValue(), 'Long chat draft');
    assert.equal(await page.locator('#reply code').count(), workload.mutations / 3);
    return {
      turns,
      backdropFilterCount,
      ...workload,
      scriptMs: +(1000 * (after.ScriptDuration - before.ScriptDuration)).toFixed(1),
      mainThreadMs: +(1000 * (after.TaskDuration - before.TaskDuration)).toFixed(1),
    };
  } finally {
    await page.close();
  }
}

try {
  const samples = [];
  for (const turns of [12, 240, 240, 240]) samples.push(await sample(turns));
  const report = { version, samples, consoleErrors: errors };
  await writeFile(new URL(`../artifacts/long-chat-${version}.json`, import.meta.url), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  assert.deepEqual(errors, []);
  if (!process.argv[2]) {
    for (const { scans, backdropFilterCount } of samples) {
      assert.equal(backdropFilterCount, 0, 'Chat messages must share the backdrop without per-message filters');
      const { replies, ...controls } = scans;
      assert.deepEqual(controls, { composer: 0, provider: 0, quota: 0, effort: 0 });
      assert.ok(replies < 10, 'Reply discovery must not rescan the entire document per update');
    }
  }
} finally {
  await browser.close();
}
