import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {script} from '../codex/bridge.mjs';

const browser = await chromium.launch({channel:'msedge', headless:true});
const page = await browser.newPage({viewport:{width:1100,height:850},colorScheme:'dark'});
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const payload = {enabled:true,neriAssetBase:'https://neri-assets.test/',config:{glassOpacity:.62,glassBlur:18}};
const surface = page.locator('[data-composer-surface-variant]');
const rail = page.locator('[data-composer-rail]');
const art = () => surface.evaluate(async node => {
  const panel = getComputedStyle(node);
  const ornament = getComputedStyle(node,'::before');
  const urls = [...(ornament.backgroundImage+' '+panel.backgroundImage).matchAll(/url\("([^"]+\/composer-v4\/[^"]+)"\)/g)].map(match=>match[1]);
  const files = await Promise.all(urls.map(async url => {
    const img = new Image();
    img.src = url;
    await img.decode();
    assertImage(img.naturalWidth);
    return new URL(url).pathname.split('/').pop();
  }));
  function assertImage(width) { if (!width) throw Error('Composer artwork did not decode'); }
  return {files,blur:panel.backdropFilter,background:panel.backgroundColor,border:panel.borderTopColor,radius:panel.borderTopLeftRadius,
    animation:ornament.animationName,filter:ornament.filter,inset:ornament.top,pointer:ornament.pointerEvents,legacy:node.querySelectorAll('.neri-composer-decor').length};
});
try {
  await page.route('https://neri-assets.test/**', route => {
    const path=new URL(route.request().url()).pathname;
    if (/^\/(composer-v4|composer-actions)\//.test(path)) {
      return route.fulfill({path:fileURLToPath(new URL('../assets/neri-chatgpt-ui-assets'+path,import.meta.url)),contentType:'image/svg+xml'});
    }
    return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'});
  });
  await page.setContent(`
    <style>
      main{width:calc(100% - 48px);max-width:860px;margin:70px auto}
      [data-composer-rail]{padding:6px 0 16px;margin-bottom:-16px}
      [data-composer-surface-variant]{box-sizing:border-box;padding:12px;display:flex;align-items:center;gap:8px}
      textarea{flex:1;min-width:0;background:transparent;color:inherit}
      button{width:32px;height:32px}
    </style>
    <main data-app-shell-frame data-codex-composer-root>
      <div data-composer-rail data-composer-rail-placement="above"><div data-composer-utility-rail><button id="context">⌂</button></div></div>
      <div data-composer-surface-variant>
        <button id="add">+</button><textarea aria-label="Draft"></textarea>
        <div data-composer-trailing-controls style="background:#292d33">
          <button data-dictation-button="idle" aria-label="听写"><svg viewBox="0 0 16 16" width="16" height="16"><circle cx="8" cy="8" r="5"/></svg></button>
          <button id="primary" data-testid="send-button"><svg viewBox="0 0 16 16" width="16" height="16"><path d="M2 8h12" stroke="currentColor"/></svg></button>
        </div>
      </div>
    </main>`);
  await page.evaluate(script);
  await page.evaluate(payload=>window.__codexPrism.apply(payload),payload);
  const dark = await art();
  assert.deepEqual(dark.files, ['top_crown.svg','bottom_lace_rail.svg','corner_tl.svg','corner_tr.svg','corner_bl.svg','corner_br.svg','inner_stardust.svg']);
  assert.deepEqual([dark.blur,dark.radius,dark.animation,dark.filter,dark.inset,dark.pointer,dark.legacy],['none','20px','none','none','-12px','none',0]);
  const spacing = async () => {
    const r=await rail.boundingBox(), c=await surface.boundingBox();
    assert.equal(c.width-r.width,44);
    assert.equal(r.x-c.x,22);
    assert.ok(r.y+r.height>=c.y);
  };
  await spacing();
  await page.getByRole('textbox').fill('First line\nSecond line\nThird line');
  assert.notEqual((await art()).border,dark.border);
  await page.evaluate(()=>document.documentElement.dataset.theme='light');
  await page.waitForFunction(()=>document.documentElement.dataset.neriAppearance==='light');
  assert.equal((await art()).background,'rgba(255, 250, 254, 0.62)');
  assert.equal((await art()).blur,'none');
  await page.setViewportSize({width:390,height:780});
  await surface.evaluate(node=>node.style.minHeight='220px');
  await spacing();
  for(const selector of ['#context','#add','[data-testid="send-button"]']) await page.locator(selector).click({trial:true});
  const primary=page.locator('#primary');
  const size=await primary.boundingBox();
  const states = [
    {label:'发送',asset:'send_chrono_wing.svg'},
    {label:'发送附件',type:'submit',asset:'send_chrono_wing.svg'},
    {label:'引导',asset:'send_chrono_wing.svg'},
    {label:'停止',asset:'stop_chrono_seal.svg'},
    {label:'开始新的语音聊天',asset:'voice_chrono_wave.svg'},
    {label:'启动语音',voice:true,asset:'voice_chrono_wave.svg'},
  ];
  for(const {label,type,voice,asset} of states) {
    await primary.evaluate((node,{label,type,voice})=>{
      node.removeAttribute('data-testid');
      node.type=type??'button';
      node.className='size-token-button-composer bg-composer-primary';
      node.setAttribute('aria-label',label);
      node.toggleAttribute('data-composer-voice-start',Boolean(voice));
      node.querySelector('svg').classList.add('icon-primary-action');
    },{label,type,voice});
    const paint=await primary.evaluate(async node=>{
      const button=getComputedStyle(node), ornament=getComputedStyle(node,'::before');
      const source=ornament.backgroundImage.match(/^url\("(.*)"\)$/)?.[1];
      assertSource(source);
      const image=new Image();image.src=source;await image.decode();
      return {asset:new URL(source).pathname.split('/').pop(),imageSize:image.naturalWidth,iconSize:[ornament.width,ornament.height],pointer:ornament.pointerEvents,background:button.backgroundColor,backgroundImage:button.backgroundImage,border:button.borderTopWidth,shadow:button.boxShadow,nativeOpacity:getComputedStyle(node.querySelector('svg')).opacity};
      function assertSource(source) { if(!source) throw Error('No composer action icon'); }
    });
    assert.deepEqual(paint,{asset,imageSize:44,iconSize:['38px','38px'],pointer:'none',background:'rgba(0, 0, 0, 0)',backgroundImage:'none',border:'0px',shadow:'none',nativeOpacity:'0'});
    assert.deepEqual(await primary.boundingBox(),size);
    await primary.click({trial:true});
  }
  await primary.evaluate(node=>node.setAttribute('aria-busy','true'));
  assert.equal(await primary.evaluate(node=>getComputedStyle(node,'::before').backgroundImage),'none');
  assert.equal(await primary.locator('svg').evaluate(node=>getComputedStyle(node).opacity),'1');
  assert.equal(await page.locator('[data-dictation-button] svg').evaluate(node=>getComputedStyle(node).opacity),'1');
  assert.equal(await page.locator('[data-composer-trailing-controls]').evaluate(node=>getComputedStyle(node).backgroundColor),'rgba(0, 0, 0, 0)');
  await page.evaluate(payload=>window.__codexPrism.apply({...payload,enabled:false}),payload);
  assert.deepEqual((await art()).files,[]);
  assert.equal(await page.locator('[data-composer-trailing-controls]').evaluate(node=>getComputedStyle(node).backgroundColor),'rgb(41, 45, 51)');
  assert.deepEqual(errors,[]);
  console.log('Composer ornaments and three action SVGs decoded. Native hit areas, dictation, light mode and cleanup passed.');
} finally {
  await browser.close();
}
