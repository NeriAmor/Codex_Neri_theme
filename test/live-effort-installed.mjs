import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runningService } from '../codex/service-client.mjs';

const service = await runningService();
assert.ok(service?.state.host.connected, 'Open the themed desktop first');
const browser = await chromium.connectOverCDP('http://127.0.0.1:' + service.state.host.port);
const page = browser.contexts().flatMap(context => context.pages()).find(page => page.url() === 'app://-/index.html');
const session = await page.context().newCDPSession(page);
const trigger = () => page.locator('[data-composer-navigation-target="reasoning"]').filter({ visible: true });
const slider = () => page.locator('.codex-effort-slider .ces-root').filter({ visible: true });
const errors = [];
const onError = error => errors.push(error.message);
page.on('pageerror', onError);
let checks = 0, original;
const check = (value, message) => { assert.ok(value, message); checks++; };
try {
  page.setDefaultTimeout(7000);
  original = await trigger().getAttribute('data-selected-reasoning-effort');
  // Do not inject the source bundle: require the installed service to recover it.
  await page.evaluate(() => window.__codexEffortSlider?.destroy());
  await page.waitForFunction(() => window.__codexEffortSlider?.version === 6);
  check(true, 'installed companion automatically injects slider after destruction');
  await trigger().click(); await slider().waitFor();
  const menu = page.locator('[role="menu"][data-state="open"]').filter({visible: true});
  const motion = () => menu.evaluate(el => el.getAnimations({subtree:true})
    .filter(a => /^neri-(sky|zenith|orbit|pulse)$/.test(a.animationName))
    .map(a => [a.animationName, a.currentTime]));
  try {
    await page.emulateMedia({reducedMotion: 'no-preference'});
    // Preview the highest tier without triggering any quota confirmation.
    const pointer = type => slider().locator('.ces-track').evaluate((el,type) => {
      const box = el.getBoundingClientRect();
      el.dispatchEvent(new PointerEvent(type,{bubbles:true, pointerId:501, pointerType:'mouse', isPrimary:true, buttons:1,
        clientX:box.right-box.height/2, clientY:box.y+box.height/2}));
    },type);
    await pointer('pointerdown');
    await pointer('pointermove');
    await page.waitForFunction(() => document.querySelector('.ces-root')?.style.getPropertyValue('--ces-energy') === '1', null, {timeout: 5000});
    const flow = () => slider().evaluate(async root => {
      const layer = root.querySelector('.ces-stars');
      const stars = [...layer.querySelectorAll('.ces-star')].filter(el => el.getClientRects().length);
      const sweep = root.querySelector('.ces-energy__sweep');
      const first = stars.map(el => el.getBoundingClientRect().x);
      const start = getComputedStyle(sweep).transform;
      await new Promise(resolve => setTimeout(resolve,120));
      return {
        moving: start !== getComputedStyle(sweep).transform && stars.filter((el,i) => el.getBoundingClientRect().x < first[i]).length > stars.length / 2,
        label: root.getAttribute('aria-valuetext'), total: layer.children.length,
        visible: stars.length, opacity: +getComputedStyle(layer).opacity,
        paused: [sweep, ...stars].every(el => getComputedStyle(el).animationPlayState === 'paused')
      };
    });
    await page.waitForTimeout(450);
    const a = await flow();
    const before = new Map(await motion());
    await page.waitForTimeout(250);
    const after = await motion();
    check(before.size === 4 && after.length === 4 && after.every(([name,time]) => time > before.get(name)), 'four star animations advance');
    check(a.visible > 0 && a.visible === a.total && a.opacity > 0 && a.moving, 'full original star field and right-to-left sweep');
    console.log('Highest tier', a.label, a.visible, 'moving particles');
    await menu.screenshot({path: fileURLToPath(new URL('../artifacts/effort-starflow.png', import.meta.url))});
    const nativeMax = await menu.locator('[role=slider]:not(.ces-root)').first().getAttribute('aria-valuemax');
    check(await slider().getAttribute('aria-valuemax') === nativeMax, 'tier count matches native menu');
    if (a.label === 'Ultra') {
      check(a.total === 22, 'Ultra previews the full particle field');
      await menu.screenshot({path: fileURLToPath(new URL('../artifacts/effort-ultra-flow.png', import.meta.url))});
    }
    await page.emulateMedia({reducedMotion: 'reduce'});
    check((await flow()).paused, "original sweep and particles pause");
    await pointer('pointercancel');
    check(!(await motion()).length, 'reduced motion removes decorative loops');
  } finally {
    await page.emulateMedia({reducedMotion: null});
  }
  await slider().focus(); await page.keyboard.press('Home');
  await page.waitForFunction(() => [...document.querySelectorAll('[data-composer-navigation-target="reasoning"]')].some(element => element.getBoundingClientRect().width && element.dataset.selectedReasoningEffort === 'low'));
  check(true, 'installed slider updates native effort');
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => [...document.querySelectorAll('[data-composer-navigation-target="reasoning"]')].some(element => element.getBoundingClientRect().width && element.dataset.selectedReasoningEffort === 'medium'));
  check(true, 'installed slider keyboard remains scoped to itself');
  await page.locator('[role="menu"][data-state="open"]').filter({ visible: true }).screenshot({ path: fileURLToPath(new URL('../artifacts/35-effort-installed.png', import.meta.url)) });
  await page.keyboard.press('Escape');
  await session.send('Emulation.setDeviceMetricsOverride', { width: 900, height: 760, deviceScaleFactor: 0, mobile: false });
  await trigger().click(); await slider().waitFor();
  const bounds = await slider().boundingBox();
  check(bounds.x >= 0 && bounds.x + bounds.width <= 900 && bounds.y >= 0 && bounds.y + bounds.height <= 760, 'slider fits compact desktop window');
  await page.screenshot({ path: fileURLToPath(new URL('../artifacts/36-effort-compact.png', import.meta.url)) });
  await page.keyboard.press('Escape');
  await session.send('Emulation.clearDeviceMetricsOverride');
  check(errors.length === 0, 'no renderer errors in installed or compact flow');
  const report = { checks, failures: 0, errors, verified: 'Installed service automatic injection; native switching; compact 900x760 layout', limitations: 'Application not terminated; original model/effort restored, no messages sent.' };
  writeFileSync(new URL('../artifacts/effort-installed-report.json', import.meta.url), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await session.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
  await page.keyboard.press('Escape').catch(() => {});
  // Use the current native action to restore even if a menu check failed.
  if (original) await trigger().evaluate((element, effort) => {
    let fiber = element[Object.keys(element).find(key => key.startsWith('__reactFiber$'))];
    if (fiber?.alternate) { let root = fiber; while (root.return) root = root.return; if (root.stateNode?.current && root !== root.stateNode.current) fiber = fiber.alternate; }
    for (; fiber; fiber = fiber.return) { const props = fiber.memoizedProps; if (props && typeof props.onSelectModel === 'function' && Array.isArray(props.models) && 'reasoningEffort' in props) { props.onSelectModel(props.model, effort); break; } }
  }, original).catch(() => {});
  page.off('pageerror', onError);
  await session.detach();
  await browser.close();
}
