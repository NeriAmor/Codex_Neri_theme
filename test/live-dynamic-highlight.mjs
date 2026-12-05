import {runningService} from '../codex/service-client.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:'+(await runningService()).state.host.port);
const page = browser.contexts()[0].pages().find(page => page.url().startsWith('app://-/index.html'));
const rows = page.locator('#app-shell-sidebar [data-sidebar-cycle-item]:has([data-thread-title])');
const selected = rows.and(page.locator('[aria-current="page"]'));
const composer = page.locator('[data-composer-surface-variant]:visible').last();
const editor = composer.locator('[contenteditable="true"]').first();
const toolbar = page.locator('[data-app-shell-titlebar] [data-neri-top-icon="more"]').first();
const style = (locator, pseudo) => locator.evaluate((el, pseudo) => {
  const s = getComputedStyle(el, pseudo);
  return {name: s.animationName, duration: s.animationDuration, iterations: s.animationIterationCount, image: s.backgroundImage,
    pointer: s.pointerEvents, shadow: s.boxShadow, opacity: Number(s.opacity)};
}, pseudo);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
let previousFocus, fixtureBrowser;
let checks = 0;
const equal = (actual, expected) => { assert.equal(actual, expected); checks++; };

try {
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-codex-prism'));
  previousFocus = await page.evaluateHandle(() => document.activeElement);
  await page.emulateMedia({reducedMotion: 'no-preference'});
  await page.waitForFunction(() => {
    const row = document.querySelector('#app-shell-sidebar [data-sidebar-cycle-item][aria-current="page"]:has([data-thread-title])');
    return row && getComputedStyle(row, '::before').animationName === 'neriSheenSweep';
  });
  const working = await selected.getAttribute('data-sidebar-indicator') === 'working';
  equal((await style(selected,'::before')).duration, working ? '2.2s' : '4.8s');
  equal((await style(selected,'::before')).iterations, '1');
  equal((await style(selected,'::before')).pointer, 'none');
  equal((await style(selected,'::after')).name, 'neriFeatherTwinkle');
  equal((await style(selected,'::after')).iterations, '1');
  equal((await style(selected.locator(':scope > :first-child'),'::before')).name, 'neriRibbonBreath');
  equal((await style(selected.locator(':scope > :first-child'),'::before')).iterations, '1');
  await selected.screenshot({path:'artifacts/73-dynamic-thread.png'});

  const other = rows.and(page.locator(':not([aria-current="page"], [data-app-action-sidebar-thread-selected="true"], [data-sidebar-indicator="working"]):visible')).first();
  await other.hover();
  assert.match((await style(other)).image, /linear-gradient/);
  await editor.focus();

  const generating = await composer.locator('button:is([aria-label="停止"],[aria-label="Stop"],[data-testid="stop-button"])').count() > 0;
  equal((await style(composer, '::before')).name, 'none');
  equal((await style(composer, '::before')).pointer, 'none');
  await composer.screenshot({path:'artifacts/74-dynamic-composer.png'});

  // Exercise both durations in a fixture without touching the live send/stop controls.
  fixtureBrowser = await chromium.launch({channel:'msedge', headless:true});
  const fixture = await fixtureBrowser.newPage({reducedMotion:'no-preference'});
  await fixture.setContent('<html data-codex-prism><div data-thread-composer-backdrop><div data-composer-surface-variant><input></div></div><div id="app-shell-sidebar"><div data-sidebar-cycle-item aria-current="page"><span data-thread-title>Thread</span></div></div></html>');
  await fixture.addStyleTag({content:readFileSync(new URL('../codex/neri-theme.css',import.meta.url),'utf8')});
  await fixture.locator('input').focus();
  const fixtureRow = fixture.locator('[data-sidebar-cycle-item]');
  equal((await style(fixtureRow,'::before')).duration, '4.8s');
  await fixture.evaluate(() => {
    document.querySelector('[data-sidebar-cycle-item]').removeAttribute('aria-current');
    document.querySelector('[data-sidebar-cycle-item]').dataset.sidebarIndicator = 'working';
    const stop = document.createElement('button');
    stop.setAttribute('aria-label','Stop');
    document.querySelector('[data-composer-surface-variant]').append(stop);
  });
  equal((await style(fixtureRow,'::before')).duration, '2.2s');
  equal((await style(fixture.locator('[data-thread-composer-backdrop]'),'::before')).iterations, '1');
  await fixture.waitForFunction(() => document.getAnimations().every(a => !a.animationName?.startsWith('neri')));
  assert.notEqual((await style(fixtureRow)).shadow, 'none');
  checks += 2;

  await page.emulateMedia({reducedMotion:'reduce'});
  equal((await style(selected,'::before')).opacity, 0);
  equal((await style(selected,'::after')).name, 'none');
  equal((await style(selected.locator(':scope > :first-child'),'::before')).name, 'none');
  await editor.focus();
  equal((await style(composer,'::before')).name, 'none');
  assert.ok((await style(composer,'::before')).opacity > 0);
  await toolbar.hover();
  assert.match((await style(toolbar)).image, /linear-gradient/);
  await toolbar.click();
  const item = page.getByRole('menuitem',{name:/重命名|Rename/}).first();
  await item.hover();
  assert.match((await style(item)).image, /linear-gradient/);
  await page.keyboard.press('Escape');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({checks, failures:0, liveWorkingRow:working, liveStopButton:generating}));
} finally {
  if (await toolbar.getAttribute('aria-expanded') === 'true') await page.keyboard.press('Escape');
  await page.emulateMedia({reducedMotion:null});
  await previousFocus?.evaluate(el => el?.isConnected && el.focus({preventScroll:true}));
  await fixtureBrowser?.close();
  await browser.close();
}
