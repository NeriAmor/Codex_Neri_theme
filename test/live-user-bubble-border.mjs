import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9340');
const page = browser.contexts()[0].pages().find(page => page.url().startsWith('app://-/index.html'));
let scrollState;
let fixtureBrowser;
let restoreConversation;
let checks = 0;
const check = (value, message) => { assert.ok(value, message); checks++; };

try {
  const chatgpt = process.argv.includes('--chatgpt');
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-codex-prism') &&
    getComputedStyle(document.documentElement).getPropertyValue('--neri-gpt-bubble-tr').includes('gpt_alt_tr.svg'));
  if (chatgpt && !await page.locator('[data-chatgpt-conversation-selection-target]:visible').count()) {
    const sidebar = page.locator('#app-shell-sidebar');
    const title = await sidebar.locator('[data-sidebar-cycle-item][aria-current="page"]').first().getAttribute('aria-label');
    const original = sidebar.locator(`[data-sidebar-cycle-item][aria-label=${JSON.stringify(title)}] [data-thread-title]`);
    const folder = sidebar.locator('[data-app-action-sidebar-project-row]').filter({has:page.getByText('日常',{exact:true})});
    const folderTitle = folder.getByText('日常',{exact:true});
    const expand = await folder.getAttribute('aria-expanded') === 'false';
    restoreConversation = async () => {
      try {
        if (await page.locator('[data-chatgpt-conversation-selection-target]:visible').count()) await original.click({timeout:8000});
      } finally {
        if (expand && await folder.getAttribute('aria-expanded') === 'true') await folderTitle.click({timeout:8000});
      }
    };
    if (expand) await folderTitle.click({timeout:8000});
    await sidebar.locator('[data-sidebar-archive-chatgpt-id] [data-thread-title]').first().click({timeout:8000});
  }
  const scope = chatgpt ? page.locator('[data-chatgpt-conversation-selection-target]:visible').first() : page;
  const assistants = scope.locator('[data-markdown-text-style="assistant-message"]:not(:empty):visible');
  const users = scope.locator('[data-user-message-bubble]:not(:empty):visible');
  await users.first().waitFor({timeout:8000});
  await assistants.first().waitFor({timeout:8000});
  const bubbles = users;
  const bubble = users.last();
  await bubble.waitFor({timeout:8000});
  scrollState = await bubble.evaluateHandle(el => {
    const state = [];
    for (let parent = el.parentElement; parent; parent = parent.parentElement) {
      if (parent.scrollHeight > parent.clientHeight) state.push([parent, parent.scrollTop]);
    }
    return state;
  });
  const rendered = await bubbles.evaluateAll(async elements => {
    const inspect = async (el, pseudo, x, y) => {
      const s = getComputedStyle(el, pseudo);
      const url = s.backgroundImage.match(/^url\("(.*)"\)$/)?.[1];
      if (!url) throw new Error(`${el.getAttribute('data-markdown-text-style') || 'user'} ${pseudo} has no corner image`);
      const image = new Image();
      image.src = url;
      await image.decode();
      return { path:url.split('/').pop(), geometry:[s.width,s.height,s[x],s[y]],
        pointer:s.pointerEvents, loaded:image.naturalWidth === 44 && image.naturalHeight === 34 };
    };
    return Promise.all(elements.map(async el => {
      const style = getComputedStyle(el);
      const [tr,bl] = await Promise.all([inspect(el,'::before','top','right'),inspect(el,'::after','bottom','left')]);
      return {tr,bl,radius:style.borderRadius,overflow:style.overflow,blur:style.backdropFilter,
        alpha:Number(style.backgroundColor.match(/,\s*([\d.]+)\)$/)?.[1]),
        opacity:Number(getComputedStyle(document.documentElement).getPropertyValue('--neri-opacity'))};
    }));
  });
  for (const item of rendered) {
    check(item.tr.path === 'user_bubble_tr.svg' && item.bl.path === 'user_bubble_bl.svg', 'original corner assets');
    for (const corner of [item.tr,item.bl]) {
      check(corner.loaded && corner.pointer === 'none', 'asset decodes and ignores pointer events');
      assert.deepEqual(corner.geometry,['44px','34px','-8px','-8px']);
    }
    check(item.radius === '18px' && item.overflow === 'visible','rounded bubble allows both corners to overflow');
    check(Math.abs(item.alpha - item.opacity) < .005 && item.blur === 'none', 'glass opacity applies without per-message blur');
  }
  await bubble.scrollIntoViewIfNeeded({timeout:8000});
  await bubble.hover({timeout:8000});
  const clip = await bubble.evaluate(el => {
    const r = el.getBoundingClientRect(), x = Math.max(0,r.x-14), y = Math.max(0,r.y-14);
    return {x,y,width:Math.min(innerWidth-x,r.width+28),height:Math.min(innerHeight-y,r.height+28)};
  });
  check(await bubble.evaluate(el => {
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  }), 'native bubble remains the pointer target');
  await page.screenshot({path:chatgpt ? 'artifacts/77-chatgpt-user-bubble-border.png' : 'artifacts/75-user-bubble-border.png',clip});
  check(await assistants.first().evaluate(el => !getComputedStyle(el,'::before').backgroundImage.includes('user_bubble_')), 'assistant is outside the decoration scope');
  const replies = await assistants.evaluateAll(nodes => Promise.all(nodes.map(async el => {
    const corners = await Promise.all(['::before','::after'].map(async pseudo => {
      const s = getComputedStyle(el,pseudo);
      const url = s.backgroundImage.match(/^url\("(.*)"\)$/)?.[1];
      if (!url) throw new Error(`GPT reply ${pseudo} has no corner SVG`);
      const img = new Image();
      img.src = url;
      await img.decode();
      return {name:url.split('/').pop(), width:s.width, height:s.height, events:s.pointerEvents,
        decoded:img.naturalWidth === 68 && img.naturalHeight === 44,
        offsets:pseudo === '::before' ? [s.top,s.right] : [s.bottom,s.left]};
    }));
    const s = getComputedStyle(el);
    return {corners,radius:s.borderRadius,shadow:s.boxShadow,overflow:s.overflow,
      alpha:Number(s.backgroundColor.match(/,\s*([\d.]+)\)$/)?.[1]),
      opacity:Number(getComputedStyle(document.documentElement).getPropertyValue('--neri-opacity'))};
  })));
  for (const {corners,radius,shadow,overflow,alpha,opacity} of replies) {
    assert.deepEqual(corners.map(c => c.name),['gpt_alt_tr.svg','gpt_alt_bl.svg']);
    check(corners.every(c => c.decoded && c.width === '68px' && c.height === '44px' &&
      c.events === 'none' && c.offsets.every(offset => offset === '-8px')), 'GPT reply renders both original corners');
    check(radius === '16px' && overflow === 'visible' && /3px 0px 0px 0px inset/.test(shadow),
      'GPT reply keeps its 16px radius and 3px book spine');
    check(Math.abs(alpha - opacity) < .005,'GPT reply opacity tracks glass settings');
  }
  if (!chatgpt) {
    const reply = assistants.nth(await assistants.evaluateAll(nodes =>
      nodes.reduce((best,node,i) => node.offsetHeight < nodes[best].offsetHeight ? i : best,0)));
    await reply.scrollIntoViewIfNeeded({timeout:8000});
    const rect = await reply.evaluate(el => {
      const r = el.getBoundingClientRect(), x = Math.max(0,r.x-14), y = Math.max(0,r.y-14);
      return {x,y,width:Math.min(innerWidth-x,r.width+28),height:Math.min(innerHeight-y,r.height+28)};
    });
    await page.screenshot({path:'artifacts/78-gpt-sketchbook-border.png',clip:rect});
  }

  fixtureBrowser = await chromium.launch({channel:'msedge',headless:true});
  const fixture = await fixtureBrowser.newPage({viewport:{width:360,height:520}});
  await fixture.setContent(`<html data-codex-prism data-neri-appearance="light">
    <div data-user-message-bubble style="width:220px;padding:12px;margin:30px">
      ${'这条测试消息验证长段落换行后两个角饰仍贴合气泡。'.repeat(6)}
    </div></html>`);
  await fixture.addStyleTag({content:readFileSync(new URL('../codex/neri-theme.css',import.meta.url),'utf8')});
  for (const corner of ['tr','bl']) {
    const svg = readFileSync(new URL(`../assets/neri-chatgpt-ui-assets/user-bubble/user_bubble_${corner}.svg`,import.meta.url));
    await fixture.evaluate(([corner,data]) => document.documentElement.style
      .setProperty(`--neri-user-bubble-${corner}`,`url("data:image/svg+xml;base64,${data}")`), [corner,svg.toString('base64')]);
  }
  const multiline = await fixture.locator('[data-user-message-bubble]').evaluate(el => {
    const before = getComputedStyle(el,'::before'), after = getComputedStyle(el,'::after');
    const text = document.createRange();
    text.selectNodeContents(el);
    const lines = [...text.getClientRects()];
    const bounds = el.getBoundingClientRect();
    return lines.length > 2 && lines.every(line => line.left >= bounds.left && line.right <= bounds.right) &&
      before.top === '-8px' && after.bottom === '-8px' &&
      before.backgroundImage.startsWith('url(') && after.backgroundImage.startsWith('url(');
  });
  check(multiline,'corners stay anchored to a wrapped bubble on a narrow light layout');
  await fixture.evaluate(() => document.documentElement.removeAttribute('data-codex-prism'));
  check(await fixture.locator('[data-user-message-bubble]').evaluate(el =>
    getComputedStyle(el,'::before').content === 'none' && getComputedStyle(el,'::after').content === 'none'),
  'disabling theme removes both decorations');
  console.log(JSON.stringify({checks,failures:0,visibleBubbles:rendered.length}));
} finally {
  await scrollState?.evaluate(state => { for (const [el, top] of state) el.scrollTop = top; });
  await restoreConversation?.();
  await fixtureBrowser?.close();
  await browser.close();
}
