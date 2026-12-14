import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {runningService} from '../codex/service-client.mjs';

const service = await runningService();
assert.ok(service?.state.host.connected, 'Open Codex with the Neri theme shortcut first');
const browser = await chromium.connectOverCDP(`http://127.0.0.1:${service.state.host.port}`);
const page = browser.contexts().flatMap(context => context.pages()).find(page => page.url() === 'app://-/index.html');
const sidebar = page.locator('#app-shell-sidebar');
const more = sidebar.locator('[data-sidebar-nav-list] > button[aria-haspopup="menu"]:not([data-sidebar-destination])').filter({visible: true});
const menus = page.locator('[role="menu"]');
const errors = [];
const onConsole = message => { if (message.type() === 'error') errors.push(message.text()); };
const onError = error => errors.push(error.message);
page.on('console', onConsole);
page.on('pageerror', onError);

async function verifyIcon(slot, filename, overlay) {
  const result = await slot.evaluate(async (node, overlay) => {
    const icon = node.querySelector(':scope > .neri-chat-menu-icon');
    const paint = overlay ? getComputedStyle(node, '::after') : icon && getComputedStyle(icon);
    const url = overlay ? paint.backgroundImage.match(/^url\("(.*)"\)$/)?.[1] : icon?.src;
    if (!url) return null;
    const image = new Image();
    image.src = url;
    await image.decode();
    const children = [...node.children].filter(child => child !== icon);
    return {
      filename: new URL(url).pathname.split('/').pop(),
      naturalSize: [image.naturalWidth, image.naturalHeight],
      size: overlay ? paint.backgroundSize : `${paint.width} ${paint.height}`,
      hitThrough: paint.pointerEvents === 'none',
      nativeHidden: children.length > 0 && children.every(child => {
        const style = getComputedStyle(child);
        return style.display === 'none' || style.visibility === 'hidden';
      }),
    };
  }, overlay);
  assert.deepEqual(result, {filename, naturalSize: [32, 32], size: '20px 20px', hitThrough: true, nativeHidden: true});
}

let opened = false;
try {
  await more.waitFor({timeout: 6000});
  assert.equal(await more.getAttribute('aria-expanded'), 'false', 'Start with the sidebar More menu closed');
  const space = sidebar.locator('button[data-sidebar-destination="builtin:space"] .icon-leading-slot:visible');
  const plugins = sidebar.locator('button[data-sidebar-destination="builtin:skills"] .icon-leading-slot:visible');
  await verifyIcon(space, '01_data_space.svg', true);
  await verifyIcon(plugins, '02_plugins.svg', true);
  await verifyIcon(more.locator('.icon-leading-slot'), '03_more.svg', true);
  const nav = more.locator('xpath=..');
  await nav.screenshot({path: 'artifacts/sidebar-more-icons.png', timeout: 5000});

  await more.press('Enter', {timeout: 5000});
  opened = true;
  const triggerId = await more.getAttribute('id');
  const menu = menus.and(page.locator(`[aria-labelledby=${JSON.stringify(triggerId)}][data-state="open"]`));
  await menu.waitFor({timeout: 5000});
  const entries = [
    ['builtin:sites', '04_sites.svg'],
    ['builtin:pull-requests', '05_code_review.svg'],
    ['builtin:automations', '06_scheduled_tasks.svg'],
    ['builtin:finance', '07_finance.svg'],
  ];
  for (const [destination, filename] of entries) {
    await verifyIcon(menu.locator(`[data-sidebar-destination="${destination}"] [data-leading-icon-slot]`), filename, false);
  }
  const customize = menu.getByRole('menuitem', {name: /^(?:自定义侧?边栏|Customize (?:the )?sidebar)$/i});
  await verifyIcon(customize.locator('[data-leading-icon-slot]'), '08_customize_sidebar.svg', false);
  assert.equal(await menu.locator('.neri-chat-menu-icon').count(), 5);
  await menu.screenshot({path: 'artifacts/sidebar-more-menu-icons.png', timeout: 5000});

  await page.keyboard.press('End');
  assert.ok(await customize.evaluate(node => node === document.activeElement), 'End focuses Customize sidebar');
  await page.keyboard.press('Escape');
  await menu.waitFor({state: 'hidden', timeout: 5000});
  await page.locator('[data-neri-menu-icon-slot="sidebar-more"]').first().waitFor({state: 'detached', timeout: 5000});
  opened = false;
  assert.equal(await more.getAttribute('aria-expanded'), 'false');
  assert.deepEqual(errors, []);
  console.log('Eight SVGs decoded. Native More keyboard navigation and close cleanup verified.');
} finally {
  if (opened && await more.getAttribute('aria-expanded') === 'true') await page.keyboard.press('Escape');
  page.off('console', onConsole);
  page.off('pageerror', onError);
  await browser.close();
}
