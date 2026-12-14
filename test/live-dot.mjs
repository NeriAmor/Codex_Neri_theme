import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {runningService} from '../codex/service-client.mjs';

const service = await runningService();
assert.ok(service?.state.host.connected, 'Open Codex with the Neri theme shortcut first');
const browser = await chromium.connectOverCDP(`http://127.0.0.1:${service.state.host.port}`);
const page = browser.contexts()[0].pages().find(page => page.url().startsWith('app://-/index.html'));
const entry = page.locator('#app-shell-sidebar button[data-sidebar-destination^="builtin:orbit:"]').first();
const avatar = page.locator('[data-orbit-profile-trigger] + div > div > [role="presentation"]:visible');
const iconsOnly = process.argv.includes('--icons-only');
const errors = [];
page.on('pageerror', error => errors.push(error.message));

async function verifyIcon(slot, asset, size) {
  const image = await slot.evaluate(async node => {
    const ornament = getComputedStyle(node, '::after');
    const url = ornament.backgroundImage.match(/^url\("(.*)"\)$/)?.[1];
    if (!url) throw Error('Dot icon is missing');
    const image = new Image();
    image.src = url;
    await image.decode();
    return {
      file: new URL(url).pathname.split('/').pop(),
      nativeHidden: node.children.length > 0 && [...node.children].every(child => getComputedStyle(child).opacity === '0'),
      hitThrough: ornament.pointerEvents === 'none',
      size: parseFloat(ornament.backgroundSize),
      decodedWidth: image.naturalWidth,
    };
  });
  assert.deepEqual(image, {file: asset, nativeHidden: true, hitThrough: true, size, decodedWidth: 32});
}

let openedDot = false;
let scroller;
let scrollTop;
async function verifyConversation() {
  scroller = page.locator('main.thread-pane:visible [data-mcp-app-scroll-host][data-role="messages-scroll"]');
  scrollTop = await scroller.evaluate(node => node.scrollTop);
  const own = scroller.locator('.message-row.self [data-fitted-message-text][data-markdown-text-style="assistant-message"]:visible');
  for (const position of [1, .66, .33, 0]) {
    if (await own.count()) break;
    await scroller.evaluate((node, fraction) => { node.scrollTop = fraction * (node.scrollHeight - node.clientHeight); }, position);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  }
  await own.first().scrollIntoViewIfNeeded({timeout: 5000});

  const replies = scroller.locator('.message-row [data-fitted-message-text][data-markdown-text-style="assistant-message"]:visible');
  await replies.first().waitFor({timeout: 8000});
  const rendered = await replies.evaluateAll(nodes => nodes.map(node => {
    const outer = node.parentElement;
    const style = getComputedStyle(node);
    const surface = node.closest('main.thread-pane');
    const top = getComputedStyle(outer, '::before');
    const bottom = getComputedStyle(outer, '::after');
    const pixels = values => values.map(value => Math.round(parseFloat(value)));
    return {
      inner: [style.padding, style.backgroundColor, getComputedStyle(node, '::before').content, getComputedStyle(node, '::after').content],
      corners: [top.backgroundImage, bottom.backgroundImage],
      cornerBoxes: [pixels([top.width, top.height, top.top, top.right]), pixels([bottom.width, bottom.height, bottom.bottom, bottom.left])],
      radius: Math.round(parseFloat(getComputedStyle(outer).borderTopRightRadius)),
      glass: getComputedStyle(outer).backgroundColor,
      bubble: getComputedStyle(node.closest('.message-bubble')).backgroundColor,
      self: node.closest('.message-row').classList.contains('self'),
      surfaces: [surface.parentElement.closest('.messaging-root'), surface, surface.querySelector(':scope > .messaging-root'), surface.querySelector(':scope > .messaging-root > .thread-pane')]
        .map(element => getComputedStyle(element).backgroundColor),
    };
  }));
  for (const reply of rendered) {
    assert.deepEqual(reply.inner, ['0px', 'rgba(0, 0, 0, 0)', 'none', 'none']);
    assert.match(reply.corners[0], reply.self ? /user_bubble_tr\.svg/ : /gpt_alt_tr\.svg/);
    assert.match(reply.corners[1], reply.self ? /user_bubble_bl\.svg/ : /gpt_alt_bl\.svg/);
    const width = reply.self ? 44 : 68;
    const height = reply.self ? 34 : 44;
    assert.deepEqual(reply.cornerBoxes, [[width, height, -8, -8], [width, height, -8, -8]], 'Dot corner placement');
    assert.equal(reply.radius, reply.self ? 18 : 16);
    assert.notEqual(reply.glass, 'rgba(0, 0, 0, 0)');
    assert.equal(reply.bubble, 'rgba(0, 0, 0, 0)');
    assert.deepEqual(reply.surfaces, Array(4).fill('rgba(0, 0, 0, 0)'));
  }
  assert.ok(rendered.some(reply => reply.self) && rendered.some(reply => !reply.self), 'Verify both sides of the conversation');

  await page.locator('main.thread-pane:visible').screenshot({path: 'artifacts/dot-conversation.png'});
  console.log(`${rendered.length} single-frame messages with aligned corners and transparent Dot surfaces verified.`);
}

const previous = page.locator('#app-shell-sidebar [data-sidebar-cycle-item][aria-current="page"]:visible').first();
const previousLabel = await previous.getAttribute('aria-label', {timeout: 1500}).catch(() => null);
const previousUrl = page.url();
try {
  await entry.waitFor({timeout: 8000});
  await verifyIcon(entry.locator('.icon-leading-slot'), 'neri_dot_orbit.svg', 18);
  await entry.screenshot({path: 'artifacts/dot-sidebar-icon.png'});

  if (!await avatar.count()) {
    await entry.click();
    openedDot = true;
  }
  await avatar.waitFor({timeout: 8000});
  await verifyIcon(avatar, 'neri_dot_icon.svg', 44);
  await avatar.screenshot({path: 'artifacts/dot-profile-icon.png'});
  if (!iconsOnly) await verifyConversation();
  assert.deepEqual(errors, []);
  console.log('Two decoded Dot icons verified.');
} finally {
  try {
    if (scrollTop !== undefined) await scroller.evaluate((node, position) => { node.scrollTop = position; }, scrollTop);
    if (openedDot && previousLabel) {
      await page.locator(`#app-shell-sidebar [data-sidebar-cycle-item][aria-label=${JSON.stringify(previousLabel)}]:visible`).first().click({timeout: 5000});
    } else if (openedDot && page.url() !== previousUrl) {
      await page.goBack({timeout: 5000});
    }
  } finally {
    await browser.close();
  }
}
