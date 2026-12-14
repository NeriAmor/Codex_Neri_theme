import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { runningService } from '../codex/service-client.mjs';
const service = await runningService();
const browser = await chromium.connectOverCDP('http://127.0.0.1:' + service.state.host.port);
const page = browser.contexts().flatMap(c => c.pages()).find(p => p.url() === 'app://-/index.html');
page.setDefaultTimeout(4500);
const trigger = page.locator('[data-composer-navigation-target=reasoning]:visible');
const host = page.locator('[role=menu][data-state=open] [data-model-picker-power-slider]:visible');
const slider = host.locator('.ces-root');
const native = host.locator('[role=slider]:not(.ces-root)');
const keys = ['Home', null, 'End'];
const labels = ['即时','中','高'];
let prev, original, draft;
async function open() {
  if (await trigger.getAttribute('aria-expanded') !== 'true') await trigger.press('Enter');
  await slider.waitFor();
}
async function close() {
  if (await host.count()) await page.keyboard.press('Escape');
  await host.waitFor({state:'hidden'});
  await page.waitForTimeout(180);
}
async function verify(i) {
  await open();
  await page.waitForTimeout(650);
  console.log('expected', i, 'got',await native.getAttribute('aria-valuenow'),await slider.getAttribute('aria-valuetext'),await trigger.getAttribute('data-selected-reasoning-effort'));
  assert.equal(await slider.getAttribute('aria-valuemax'),'2');
  assert.equal(await slider.getAttribute('aria-valuetext'),labels[i]);
  assert.equal(await native.getAttribute('aria-valuenow'),String(i));
  assert.ok(await native.isHidden());
  assert.ok(await slider.locator('.ces-knob').isVisible());
  console.log(labels[i], 'native + theme OK');
}
async function choose(i) {
  await open();
  const before = Number(await native.getAttribute('aria-valuenow'));
  if (before !== i) await slider.press(i === 1 ? (before === 0 ? 'ArrowRight' : 'ArrowLeft') : keys[i]);
  await page.waitForTimeout(600);
  await verify(i);
}
try {
  await page.locator('[data-neri-mode=chatgpt]:visible').waitFor();
  prev = await page.locator('#app-shell-sidebar [aria-current=page]:visible').first().elementHandle();
  await page.locator('[data-neri-new-chat]:visible').click();
  await page.waitForTimeout(800);
  const editor = page.locator('[data-composer-markdown][contenteditable=true]:visible');
  draft = await editor.innerText();
  await open();
  assert.equal(await native.getAttribute('aria-valuemax'),'2');
  original = Number(await native.getAttribute('aria-valuenow'));
  await verify(original);
  for (const i of [0,1,2]) {
    await choose(i);
    await close();
    await verify(i);
  }
  assert.ok(await editor.innerText() === draft, 'draft preserved');
} finally {
  try {
    if (original !== undefined) await choose(original);
  } finally {
    await close().catch(()=>{});
    try { if (prev && await prev.isVisible()) await prev.click(); }
    finally { await browser.close(); }
  }
}
