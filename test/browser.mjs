import {script as rendererScript, panelScript} from '../codex/bridge.mjs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdir,readFile,writeFile } from 'node:fs/promises';

const shots=new URL('../artifacts/',import.meta.url);await mkdir(shots,{recursive:true});
const browser=await chromium.launch({channel:'msedge',headless:true});
const errors=[];
let checks=0;
async function check(condition){assert.ok(condition);checks++;}
try {
  const fixture=await browser.newPage({viewport:{width:1280,height:850},colorScheme:'dark'});fixture.on('pageerror',e=>errors.push(e.message));fixture.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await fixture.setContent(`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src app: blob: data: https:; media-src app: blob: data: https:; style-src 'unsafe-inline'"><style>body{margin:0;font:16px system-ui;color:#eee;background:#111}#root{height:100vh;display:flex}aside{width:230px;padding:24px;background:#202124}main{flex:1;padding:48px}article{max-width:650px;margin:100px auto}pre{padding:20px;border-radius:8px}h1{font-size:30px}</style><div id="root" data-app-shell-frame><nav data-app-navigation-rail><div data-appearance="plain"><button data-slot="popover-trigger">探索</button></div></nav><aside data-app-shell-sidebar>Codex<br><br>项目<br><br>Neri</aside><main data-app-shell-page-surface><article><h1>主题背景适配预览</h1><p>此页面用于验证背景层、玻璃透明度和恢复操作。</p><pre>代码与弹窗保持可读</pre><input aria-label="test-input" value="输入框仍可点击"></article></main></div>`);
  const inject=rendererScript;
  await fixture.evaluate(panelScript);
  await fixture.evaluate(inject);
  await fixture.evaluate(()=>{
    const backing=document.createElement('div');backing.dataset.appShellSurfaceBacking='true';
    backing.style.cssText='position:absolute;inset:0;background:rgb(13,17,23);z-index:-1';
    document.querySelector('#root').prepend(backing);
    const main=document.querySelector('main');
    const pageHeader=document.createElement('div');pageHeader.dataset.sticky='true';pageHeader.dataset.expandSearch='true';pageHeader.className='page-header-test';pageHeader.textContent='资料空间与插件页的共用页头';main.prepend(pageHeader);
    const fade=document.createElement('div');fade.className='top-fade --app-shell-content-fade';main.append(fade);
    const footer=document.createElement('div');footer.className='pointer-events-none absolute footer-test';footer.innerHTML='<div data-thread-scroll-footer="true"></div>';main.append(footer);
    const style=document.createElement('style');style.textContent='.page-header-test::before{content:"";position:absolute;inset:0;background:rgb(13,17,23);pointer-events:none}.page-header-test{position:relative}.top-fade{background-image:linear-gradient(#111,transparent)}.footer-test::before{content:"";background:linear-gradient(transparent,#111)}.footer-test::after{content:"";position:absolute;bottom:0;height:16px;background:rgb(13,17,23)}';document.head.append(style);
  });
  const payload={enabled:true,config:{glassOpacity:.53,glassBlur:16}};
  await fixture.evaluate(p=>window.__codexPrism.apply(p),payload);await fixture.waitForFunction(()=>document.documentElement.hasAttribute('data-codex-prism'));
  // Current Codex paints a separate solid backing behind its main surface.
  // A visible wallpaper requires both a clear backing and a translucent main surface.
  await fixture.evaluate(()=>document.querySelector('main').setAttribute('data-app-shell-main-surface','default'));
  await check(await fixture.evaluate(()=>getComputedStyle(document.querySelector('[data-app-shell-surface-backing]')).backgroundColor==='rgba(0, 0, 0, 0)'));
  await check(await fixture.evaluate(()=>{const bg=getComputedStyle(document.querySelector('main')).backgroundColor;return bg==='rgba(21, 18, 38, 0.53)';}));
  await check(await fixture.evaluate(()=>getComputedStyle(document.querySelector('.top-fade')).backgroundImage==='none'));
  await check(await fixture.evaluate(()=>getComputedStyle(document.querySelector('.footer-test'),'::before').backgroundImage==='none'));
  await check(await fixture.evaluate(()=>getComputedStyle(document.querySelector('.footer-test'),'::after').backgroundColor==='rgba(0, 0, 0, 0)'));
  await check(await fixture.evaluate(()=>getComputedStyle(document.querySelector('.page-header-test'),'::before').backgroundColor==='rgba(0, 0, 0, 0)'));
  await fixture.getByRole('textbox').fill('still interactive');await check(await fixture.getByRole('textbox').inputValue()==='still interactive');
  await fixture.screenshot({path:fileURLToPath(new URL('04-host-fixture.png',shots)),fullPage:true});
  await fixture.evaluate(p=>window.__codexPrism.apply({...p,kind:'video',url:'data:video/webm,legacy'}),payload);
  await check(await fixture.locator('#codex-prism-stage,video').count()===0);
  const art = await readFile(new URL('../assets/neri-chatgpt-ui-assets/chat-backdrop/neri_backdrop_snow_stairs.webp',import.meta.url));
  await check(art.length >= 30000 && art.length <= 60000);
  const artwork = 'data:image/webp;base64,' + art.toString('base64');
  await fixture.evaluate(url => {
    document.documentElement.style.setProperty('--neri-chat-backdrop-art', `url("${url}")`);
  },artwork);
  await check(await fixture.evaluate(async () => {
    const root = getComputedStyle(document.documentElement);
    const image = new Image();
    image.src = root.backgroundImage.match(/url\("([^"]+)"\)/)[1];
    await image.decode();
    return image.naturalWidth === 1280 && image.naturalHeight === 720 &&
      root.backgroundImage.startsWith('radial-gradient') && root.backgroundSize.endsWith('cover') && root.backgroundAttachment.endsWith('fixed') && root.filter === 'none';
  }));
  await fixture.setViewportSize({width:900,height:850});
  await check(await fixture.evaluate(() => getComputedStyle(document.documentElement).backgroundSize.endsWith('cover')));
  await fixture.evaluate(() => document.documentElement.dataset.theme = 'light');
  await fixture.waitForFunction(() => document.documentElement.dataset.neriAppearance === 'light');
  await check(await fixture.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    return root.backgroundImage === 'none' && root.backgroundColor === 'rgb(243, 237, 247)';
  }));
  await fixture.evaluate(() => delete document.documentElement.dataset.theme);
  await fixture.setViewportSize({width:1280,height:850});
  await fixture.locator('#codex-prism-button').click();await check(await fixture.evaluate(()=>window.__codexPrismPanel.isOpen));
  await fixture.evaluate(()=>window.__codexPrismPanel.update({enabled:true,config:{glassOpacity:.53,glassBlur:16,fit:'cover',rotationInterval:15,rotationOrder:'random',rotationTrigger:'interval'},items:[],title:'测试壁纸'}));
  const panel=fixture.locator('#codex-prism-floating');
  await check(await panel.locator('input[type=file],#scan,#rotation,#grid,video').count()===0);
  await panel.locator('#opacity').fill('0.64');
  await panel.locator('#opacity').dispatchEvent('change');
  await check(await fixture.evaluate(()=>window.__codexPrismPanel.drain().some(a=>a.patch?.glassOpacity===.64)));
  const grip=fixture.locator('#codex-prism-floating').locator('#grip');
  const before=await grip.boundingBox();await fixture.mouse.move(before.x+40,before.y+20);await fixture.mouse.down();await fixture.mouse.move(before.x-80,before.y+60);await fixture.mouse.up();
  const after=await grip.boundingBox();await check(after.x<before.x&&after.y>before.y);
  await fixture.screenshot({path:fileURLToPath(new URL('08-floating-fixture.png',shots)),fullPage:true});
  await fixture.keyboard.press('Escape');await check(!(await fixture.evaluate(()=>window.__codexPrismPanel.isOpen)));
  await fixture.keyboard.press('Control+Alt+KeyW');await check(await fixture.evaluate(()=>window.__codexPrismPanel.isOpen));
  await fixture.getByRole('button',{name:'关闭主题设置',exact:true}).click();await check(!(await fixture.evaluate(()=>window.__codexPrismPanel.isOpen)));
  for(let i=0;i<4;i++)await fixture.keyboard.press('Escape');await check(!(await fixture.evaluate(()=>document.documentElement.hasAttribute('data-codex-prism'))));
  await check((await fixture.evaluate(()=>window.__codexPrism.drain())).includes('disable'));
  await fixture.evaluate(()=>window.__codexPrism.destroy());await check(await fixture.locator('#codex-prism-button').count()===0);
  await fixture.screenshot({path:fileURLToPath(new URL('05-host-restored.png',shots)),fullPage:true});
  console.log({errors}); await check(errors.length===0);
  const report={checks,failures:0,consoleErrors:errors,limitation:'Host DOM in this suite is a fixture; actual running Codex is checked separately by test/live-codex.mjs.'};
  await writeFile(new URL('browser-report.json',shots),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
} finally {await browser.close();}
