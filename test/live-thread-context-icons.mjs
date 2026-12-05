import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9340');
const page = browser.contexts()[0].pages().find(page => page.url().startsWith('app://-/index.html'));
const root = page.locator('[role="menu"][data-overlay-owner="slate-sidebar"][data-state="open"]:not([aria-labelledby])');
const submenu = page.locator('[role="menu"][data-overlay-owner="slate-sidebar"][data-state="open"][aria-labelledby]');
const icons = root.locator('.neri-chat-menu-icon');
const errors = [];
page.on('pageerror', error => errors.push(error.message));

const projects = [
  {
    label: 'Chatgpt',
    expected: ['rename', 'pin', 'unread', 'move_project', 'section', 'fork', 'share', 'copy', 'open_window', 'archive'],
    submenus: ['项目', '分区', '继续', '复制'],
    screenshot: 'artifacts/72-thread-context-icons.png',
  },
  {
    label: '音理绘画',
    expected: ['pin', 'rename', 'share', 'move_project', 'remove_project', 'archive'],
    submenus: ['移至项目'],
    native: ['锁定', '删除'],
    screenshot: 'artifacts/72-thread-context-icons-other-project.png',
  },
];

try {
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-codex-prism') && window.__neriChatMenuIcons);
  for (const {label, expected, submenus, native = [], screenshot} of projects) {
    const project = page.locator('[data-app-action-sidebar-project-row][data-app-action-sidebar-project-label=' + JSON.stringify(label) + ' i]');
    const thread = page.locator('#app-shell-sidebar [data-sidebar-project-container-id]')
      .filter({has: project}).locator('[data-thread-title]').first();
    const wasCollapsed = await project.getAttribute('aria-expanded') === 'false';
    try {
      if (wasCollapsed) await project.press('Enter');
      await thread.click({button: 'right'});
      await root.waitFor();
      await icons.last().waitFor({timeout: 4000});
      assert.deepEqual(await icons.evaluateAll(items => items.map(icon => icon.dataset.icon)), expected, label);

      const rendered = await icons.evaluateAll(items => Promise.all(items.map(async icon => {
        await icon.decode();
        const style = getComputedStyle(icon);
        return icon.naturalWidth === 32 && Math.abs(parseFloat(style.width) - 18) < 0.1 && Math.abs(parseFloat(style.height) - 18) < 0.1 &&
          style.pointerEvents === 'none' && getComputedStyle(icon.previousElementSibling).display === 'none';
      })));
      assert.ok(rendered.every(Boolean), label);

      for (const name of native) {
        const slot = root.getByRole('menuitem', {name, exact: true}).locator('[data-leading-icon-slot="menu"]');
        assert.equal(await slot.locator('.neri-chat-menu-icon').count(), 0, name);
        assert.ok(await slot.locator(':scope > :first-child').isVisible(), name);
      }

      await root.screenshot({path: screenshot});
      for (const name of submenus) {
        if (!await root.count()) await thread.click({button: 'right'});
        const item = root.getByRole('menuitem', {name, exact: true});
        await item.hover();
        await submenu.waitFor({timeout: 4000});
        assert.equal(await item.getAttribute('aria-expanded'), 'true');
        assert.equal(await submenu.locator('.neri-chat-menu-icon').count(), 0);
        // The theme treats four consecutive Escape presses as a request to disable it.
        await page.waitForTimeout(1650);
        await page.keyboard.press('Escape');
        await root.waitFor({state: 'hidden', timeout: 4000});
      }

      assert.equal(await page.locator('.neri-chat-menu-icon').count(), 0, label);
      console.log(`${label}: ${expected.length} decoded replacements, ${submenus.length} native submenus, and close cleanup verified.`);
    } finally {
      if (await root.count()) await page.keyboard.press('Escape');
      if (wasCollapsed && await project.getAttribute('aria-expanded') === 'true') await project.press('Enter');
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
