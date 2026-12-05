import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9340');
const page = browser.contexts()[0].pages().find(page => page.url().startsWith('app://-/index.html'));
const trigger = page.locator('[data-app-shell-titlebar] [data-neri-top-icon="more"]').first();
const icons = page.locator('.neri-chat-menu-icon');
const errors = [];
page.on('pageerror', error => errors.push(error.message));

try {
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-codex-prism') && window.__neriChatMenuIcons);
  await trigger.click();
  const id = await trigger.getAttribute('aria-controls');
  const menu = page.locator(`[role="menu"][id=${JSON.stringify(id)}]`);
  await menu.locator('.neri-chat-menu-icon').last().waitFor();
  const rendered = await icons.evaluateAll(nodes => Promise.all(nodes.map(async icon => {
    await icon.decode();
    const style = getComputedStyle(icon);
    return {
      name: icon.dataset.icon,
      displayed: icon.naturalWidth === 32 && Math.abs(parseFloat(style.width) - 18) < 0.1 &&
        Math.abs(parseFloat(style.height) - 18) < 0.1,
      nativeHidden: getComputedStyle(icon.previousElementSibling).display === 'none',
      clickThrough: style.pointerEvents === 'none',
    };
  })));
  assert.deepEqual(rendered.map(icon => icon.name), [
    'rename', 'pin', 'fork', 'copy', 'open_window', 'archive', 'move_project', 'remove_project',
  ]);
  assert.ok(rendered.every(icon => icon.displayed && icon.nativeHidden && icon.clickThrough), JSON.stringify(rendered));
  await menu.screenshot({path: 'artifacts/70-chat-menu-icons.png'});

  for (const name of ['复制', '移至项目']) {
    const item = menu.getByRole('menuitem', {name, exact: true});
    await item.hover();
    await page.waitForFunction(() => document.querySelectorAll('[role="menu"][data-state="open"]').length === 2);
    assert.ok(await item.evaluate(node => node.hasAttribute('data-highlighted')));
    assert.equal(await icons.count(), 8, 'submenu icons remain native');
    await page.keyboard.press('ArrowLeft');
  }

  await page.keyboard.press('r');
  await page.waitForFunction(() => document.querySelector('[role="dialog"] input'));
  await page.keyboard.press('Escape');
  assert.equal(await icons.count(), 0, 'closed menu clears its theme icons');
  assert.deepEqual(errors, []);
  console.log('8 decoded SVGs, Copy and Move to Project submenus, Rename shortcut and close cleanup verified.');
} finally {
  if (await page.locator('[role="dialog"]:visible').count() || await trigger.getAttribute('aria-expanded') === 'true') {
    await page.keyboard.press('Escape');
  }
  await browser.close();
}
