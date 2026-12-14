import {verifyPicker} from './model-picker-check.mjs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {runningService} from '../codex/service-client.mjs';

const service = await runningService();
assert.ok(service?.state.host.connected, 'Open the themed desktop first');
const browser = await chromium.connectOverCDP(`http://127.0.0.1:${service.state.host.port}`);
const page = browser.contexts().flatMap(context => context.pages()).find(page => page.url() === 'app://-/index.html');
page.setDefaultTimeout(5000);
const mode = page.locator('[data-neri-mode]:visible');
const trigger = page.locator('[data-composer-navigation-target="reasoning"]:visible');
const host = page.locator('[role="menu"][data-state="open"] [data-model-picker-power-slider]:visible');
const nativeSlider = host.locator('[role="slider"]:not(.ces-root)');
const slider = host.locator('.ces-root');
const track = slider.locator('.ces-track');
const openMenus = page.locator('[role="menu"][data-state="open"]:visible');
const errors = [];
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
page.on('pageerror', error => errors.push(error.message));
const originalMode = await mode.getAttribute('data-neri-mode');
const previous = await page.locator('#app-shell-sidebar button[aria-current="page"][data-interactive-row-button]:visible').first().evaluate(button => ({
  title: button.getAttribute('aria-label'),
  list: button.closest('[role="list"][aria-label]')?.getAttribute('aria-label'),
})).catch(() => null);
let originalIndex;
let originalNative;
let changed = false;

async function switchMode(name) {
  if (await mode.getAttribute('data-neri-mode') === name.toLowerCase()) return;
  await mode.press('Enter');
  await page.getByRole('menuitem', {name: new RegExp('^' + name, 'i')}).click();
  await page.locator(`[data-neri-mode="${name.toLowerCase()}"]:visible`).waitFor();
}

async function open() {
  if (await trigger.getAttribute('aria-expanded') !== 'true') await trigger.press('Enter');
  await slider.waitFor();
}

async function close() {
  if (await openMenus.count()) await page.keyboard.press('Escape');
  await openMenus.first().waitFor({state: 'hidden'});
}

async function waitNative(value) {
  await page.waitForFunction(value => [...document.querySelectorAll('[data-model-picker-power-slider]')]
    .some(host => host.getBoundingClientRect().width && host.querySelector('[role="slider"]:not(.ces-root)')?.getAttribute('aria-valuenow') === value), value);
}

async function shot(name) {
  await openMenus.screenshot({path: fileURLToPath(new URL('../artifacts/' + name, import.meta.url))});
}

try {
  await switchMode('ChatGPT');
  await page.locator('[data-composer-markdown][contenteditable="true"]:visible').waitFor();
  if (!await trigger.count()) {
    const {NERI_TEST_CHAT_LIST: list, NERI_TEST_CHAT_TITLE: title} = process.env;
    assert.ok(list && title, 'Open a chat with reasoning controls or set NERI_TEST_CHAT_LIST and NERI_TEST_CHAT_TITLE');
    const chat = page.getByRole('list', {name: list, exact: true}).getByText(title, {exact: true});
    await chat.click();
    await page.waitForFunction(expected => [...document.querySelectorAll('[data-app-shell-titlebar]')]
      .some(bar => bar.getClientRects().length && bar.textContent.includes(expected)), title);
  }
  await open();
  if (process.argv.includes('--picker')) {
    await openMenus.locator('[data-model-picker-view-toggle]:visible').press('Enter');
    await verifyPicker(openMenus,'chatgpt');
  } else {
    const nativeMax = Number(await nativeSlider.getAttribute('aria-valuemax'));
    const nativeMin = Number(await nativeSlider.getAttribute('aria-valuemin'));
    originalNative = await nativeSlider.getAttribute('aria-valuenow');
    originalIndex = Number(await slider.getAttribute('aria-valuenow'));
    assert.equal(await slider.count(), 1);
    assert.equal(await slider.getAttribute('aria-valuemax'), String(nativeMax - nativeMin));
    assert.equal(originalIndex, Number(originalNative) - nativeMin);
    assert.ok(await nativeSlider.isHidden());
    const paint = await openMenus.evaluate(async menu => {
      const fast = menu.querySelector('[data-fast-mode-enabled] svg');
      const reset = menu.querySelector('[aria-label="重置为默认"] svg,[aria-label="Reset to default" i] svg');
      const knob = menu.querySelector('.ces-knob');
      const fill = menu.querySelector('.ces-fill');
      const files = await Promise.all([fast, reset, knob, fill].map(async element => {
        if (!element) return null;
        const url = getComputedStyle(element).backgroundImage.match(/url\("([^"]+)"\)/)?.[1];
        if (!url) return null;
        const image = new Image();
        image.src = url;
        await image.decode();
        return new URL(url).pathname.split('/').pop();
      }));
      return {
        files, hasReset: !!reset, hasFast: !!fast,
        fill: getComputedStyle(fill).backgroundImage,
        backdrop: getComputedStyle(menu).backdropFilter,
        panel: getComputedStyle(menu).backgroundImage,
        ticks: [...menu.querySelectorAll('.ces-tick')].map(tick => [getComputedStyle(tick).width, getComputedStyle(tick).transform]),
        starLayer: getComputedStyle(menu.querySelector('.ces-stars')).display,
        beam: getComputedStyle(menu, '::before').pointerEvents,
      };
    });
    assert.deepEqual(paint.files, [paint.hasFast ? 'icon_fast_bolt.svg' : null, paint.hasReset ? 'icon_reset_orbit.svg' : null, 'thumb_star_core.svg', 'track_stardust.svg']);
    assert.match(paint.fill, /rgb\(78, 47, 150\).*rgb\(255, 196, 230\)/);
    assert.match(paint.panel, /rgb\(30, 22, 51\).*rgb\(18, 13, 33\)/);
    assert.equal(paint.backdrop, 'none');
    assert.notEqual(paint.starLayer, 'none');
    assert.equal(paint.beam, 'none');
    assert.equal(paint.ticks.length, nativeMax - nativeMin + 1);
    assert.ok(paint.ticks.every(([width, transform]) => width === '5px' && transform.startsWith('matrix(0.707')));
    await openMenus.locator('[data-model-picker-view-toggle]:visible').click({trial: true});
    if (paint.hasFast) await openMenus.getByRole('menuitemcheckbox', {name: /快速模式|Fast mode/i}).click({trial: true});
    if (paint.hasReset) await openMenus.getByRole('menuitem', {name: /重置为默认|Reset to default/i}).click({trial: true});
    await shot('effort-chatgpt-start.png');

    const dragIndex = originalIndex === 0 ? 1 : 0;
    const pointer = (type,index) => track.evaluate((el,{type,index,last}) => {
      const box = el.getBoundingClientRect();
      el.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:501,pointerType:'mouse',isPrimary:true,
        buttons:type === 'pointerup' ? 0 : 1, clientX:box.left+box.height/2+(box.width-box.height)*index/last,
        clientY:box.y+box.height/2}));
    },{type,index,last:nativeMax-nativeMin});
    await pointer('pointerdown',originalIndex);
    try {
      await pointer('pointermove',dragIndex);
      assert.equal(await nativeSlider.getAttribute('aria-valuenow'), originalNative);
      changed = true;
      await pointer('pointerup',dragIndex);
    } finally {
      if (!changed) await pointer('pointercancel',originalIndex);
    }
    await open();
    await waitNative(String(dragIndex + nativeMin));
    assert.equal(await slider.getAttribute('aria-valuenow'), String(dragIndex));
    await shot('effort-chatgpt-committed.png');

    await slider.press('Home');
    await open();
    await waitNative(String(nativeMin));
    await slider.press('ArrowRight');
    await open();
    await waitNative(String(nativeMin + 1));
    await close();
    await open();
    assert.equal(await slider.getAttribute('aria-valuenow'), '1');
    assert.deepEqual(errors, []);
    console.log(`ChatGPT: ${nativeMax - nativeMin + 1} native tiers, drag release, keyboard and reopen verified.`);
  }
} finally {
  try {
    if (changed && originalIndex !== undefined) {
      await open();
      await slider.press('Home');
      for (let index = 0; index < originalIndex; index++) {
        await open();
        await slider.press('ArrowRight');
      }
      await open();
      await waitNative(originalNative);
    }
  } finally {
    try {
      await close();
      await switchMode(originalMode === 'chatgpt' ? 'ChatGPT' : 'Codex');
      if (previous?.title && previous.list) {
        const row = page.getByRole('list', {name: previous.list, exact: true}).getByRole('button', {name: previous.title, exact: true});
        if (await row.getAttribute('aria-current') !== 'page') await row.click();
      }
    } finally {
      await browser.close();
    }
  }
}
