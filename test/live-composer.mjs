import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {runningService} from '../codex/service-client.mjs';

const service=await runningService();
assert.ok(service?.state.host.connected,'Open Codex with the Neri theme shortcut first');
const browser=await chromium.connectOverCDP('http://127.0.0.1:'+service.state.host.port);
const page=browser.contexts().flatMap(context=>context.pages()).find(page=>page.url().startsWith('app://-/index.html'));
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
const initialUrl=page.url();
const original=await page.locator('#app-shell-sidebar [data-sidebar-cycle-item][aria-current="page"] [data-thread-title]:visible').first().getAttribute('id',{timeout:1200}).catch(()=>null);
const home=page.locator('[data-codex-composer-root][data-composer-placement="home"]:visible').first();
let opened=false;
async function verify(surface) {
  await surface.waitFor({timeout:8000});
  const paint=await surface.evaluate(async node=>{
    const css=getComputedStyle(node), overlay=getComputedStyle(node,'::before');
    const urls=[...(css.backgroundImage+' '+overlay.backgroundImage).matchAll(/url\("([^"]+\/composer-v4\/[^"]+)"\)/g)];
    await Promise.all(urls.map(async entry=>{const image=new Image();image.src=entry[1];await image.decode();}));
    const action=node.querySelector('button:has(> .icon-primary-action)');
    const trailing=[...node.querySelectorAll('[data-composer-trailing-controls]')].map(el=>getComputedStyle(el).backgroundColor);
    const body=getComputedStyle(node.querySelector(':scope > [data-composer-body]'));
    return {art:urls.length,blur:css.backdropFilter,body:[body.backgroundColor,body.backdropFilter],inset:Math.round(parseFloat(overlay.top)),pointer:overlay.pointerEvents,filter:overlay.filter,
      animation:overlay.animationName,gem:action&&getComputedStyle(action).backgroundImage,trailing};
  });
  assert.deepEqual([paint.art,paint.blur,paint.inset,paint.pointer,paint.filter,paint.animation],[7,'none',-12,'none','none','none']);
  assert.deepEqual(paint.body,['rgba(0, 0, 0, 0)','none']);
  assert.match(paint.gem,/linear-gradient/);
  assert.ok(paint.trailing.every(color=>color==='rgba(0, 0, 0, 0)'));
  await surface.locator('button[data-composer-navigation-target="add-context"]:visible').first().click({trial:true,timeout:5000});
  await surface.locator('[contenteditable="true"]:visible').first().click({trial:true,timeout:5000});
}
try {
  const current=page.locator('[data-composer-surface-variant]:visible').first();
  await verify(current);
  if(!await home.count()){
    await page.locator('#app-shell-sidebar [data-neri-new-chat]:visible').first().click();
    opened=true;
  }
  const lower=home.locator('[data-composer-surface-variant]:visible');
  const upper=home.locator('[data-composer-rail][data-composer-rail-placement="above"]:visible').first();
  await verify(lower);
  await upper.waitFor({timeout:8000});
  const a=await upper.boundingBox(),b=await lower.boundingBox();
  const zoom=await upper.evaluate(el=>el.getBoundingClientRect().width/el.offsetWidth);
  assert.ok(Math.abs((b.width-a.width)/zoom-44)<2,'Upper shelf is 44 CSS pixels narrower');
  assert.ok(Math.abs((a.x+a.width/2)-(b.x+b.width/2))<1,'The two decks share a center');
  assert.ok(a.y < b.y && a.y+a.height>=b.y,'No gap between decks');
  assert.equal(await upper.evaluate(el=>getComputedStyle(el).backdropFilter),'none');
  await upper.getByRole('button',{name:/位置|Location/}).click({trial:true,timeout:5000});
  await upper.locator('[data-composer-navigation-target="workspace-project"]').click({trial:true,timeout:5000});
  const first=await upper.boundingBox(),last=await lower.boundingBox();
  const bounds=await page.evaluate(()=>({width:innerWidth,height:innerHeight}));
  const x=Math.max(0,last.x-18), y=Math.max(0,first.y-12);
  await page.screenshot({path:'artifacts/composer-v4-live.png',clip:{x,y,width:Math.min(bounds.width-x,last.width+36),height:Math.min(bounds.height-y,last.y+last.height+18-y)}});
  assert.deepEqual(errors,[]);
  console.log('Real editor and workspace controls hit-tested. Both decks align, seven SVGs decode, and composer backdrop blur is off.');
} finally {
  try {
    if(opened&&original) await page.locator('[id='+JSON.stringify(original)+']:visible').first().click({timeout:5000});
    else if(opened&&page.url()!==initialUrl) await page.goBack({timeout:5000});
  } finally { await browser.close(); }
}
