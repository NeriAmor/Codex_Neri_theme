import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
const browser=await chromium.connectOverCDP('http://127.0.0.1:9340');
const page=browser.contexts()[0].pages().find(p=>p.url().startsWith('app://-/index.html'));
const sidebar=page.locator('#app-shell-sidebar');
const rows=sidebar.locator('[data-sidebar-cycle-item]').filter({has:page.locator('[data-thread-title]')});
const row=rows.and(page.locator('[aria-current="page"]'));
const originalName=await row.getAttribute('aria-label');
const original=rows.and(page.locator(`[aria-label=${JSON.stringify(originalName)}]`));
const target=process.argv[2]
 ? rows.and(page.locator(`[aria-label=${JSON.stringify(process.argv[2])}]`))
 : rows.and(page.locator(':not([aria-current="page"])')).first();
let checks=0,fixtureBrowser;
const check=(v,m)=>{assert.ok(v,m);checks++;};
const inspect=row=>row.evaluate(e=>{const b=e.querySelector('[data-interactive-row-button], [data-thread-title]'),c=getComputedStyle(b);return{outer:getComputedStyle(e).backgroundImage,inner:c.backgroundImage,color:c.backgroundColor,indicator:getComputedStyle(b,'::after').content,hit:e.contains(document.elementFromPoint(b.getBoundingClientRect().x+8,b.getBoundingClientRect().y+8))};});
const inspectFeather = row => row.evaluate(async element => {
 const style = getComputedStyle(element, '::after');
 const url = style.backgroundImage.match(/^url\("(.*)"\)$/)?.[1];
 if (!url?.endsWith('/active_neri_feather.svg')) return false;
 const image = new Image();
 image.src = url;
 await image.decode();
 const title = element.querySelector('[data-thread-title]');
 const right = element.getBoundingClientRect().left +
   (parseFloat(style.left) + parseFloat(style.width)) * element.getBoundingClientRect().width / element.offsetWidth;
 return image.naturalWidth === 32 && style.width === '18px' && style.height === '18px' &&
   style.pointerEvents === 'none' && right <= title.getBoundingClientRect().left;
});
try{
 const targetName=await target.getAttribute('aria-label');
 await target.locator('[data-thread-title]').click();
 await row.and(page.locator(`[aria-label=${JSON.stringify(targetName)}]`)).waitFor();
 const actual=await inspect(row);
 check(actual.outer.includes('linear-gradient'),'outer selected capsule remains');
 check(actual.inner==='none'&&actual.color==='rgba(0, 0, 0, 0)','inner capsule removed');
 check(actual.indicator==='none','no duplicate selection indicator');
 check(actual.hit,'native conversation button remains clickable');
 check(await inspectFeather(row),'selected thread shows the original feather in the leading gutter');
 check(await original.evaluate(element=>!getComputedStyle(element,'::after').backgroundImage.includes('active_neri_feather.svg')),'previous thread loses its feather');
 await row.screenshot({path:'artifacts/71-active-thread-feather.png'});
 await original.locator('[data-thread-title]').click();
 await row.and(original).waitFor();
 check(await inspectFeather(row),'feather follows restored selection');
 await row.screenshot({path:'artifacts/64-thread-single-capsule.png'});
 // Exercise both host row shapes and both appearances without changing app settings.
 fixtureBrowser=await chromium.launch({channel:'msedge',headless:true});
 const fixture=await fixtureBrowser.newPage();
 const errors=[];fixture.on('pageerror',e=>errors.push(e.message));fixture.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await fixture.setContent('<div id="app-shell-sidebar"><div data-sidebar-cycle-item aria-current="page"><button data-interactive-row-button aria-current="page">Conversation</button></div></div>');
 await fixture.addStyleTag({content:readFileSync(new URL('../codex/neri-theme.css',import.meta.url),'utf8')});
 for(const mode of ['light','dark'])for(const local of [true,false]){
  await fixture.evaluate(({mode,local})=>{document.documentElement.setAttribute('data-codex-prism','');document.documentElement.dataset.neriAppearance=mode;const row=document.querySelector('[data-sidebar-cycle-item]');if(local)row.setAttribute('data-app-action-sidebar-thread-selected','true');else row.removeAttribute('data-app-action-sidebar-thread-selected');},{mode,local});
  const result=await inspect(fixture.locator('[data-sidebar-cycle-item]'));
  check(result.outer.includes('linear-gradient')&&result.inner==='none'&&result.indicator==='none',`${mode} ${local?'Codex':'ChatGPT'} has one capsule`);
 }
 check(errors.length===0,'no browser errors');
 console.log(JSON.stringify({checks,failures:0}));
}finally{
 if(fixtureBrowser)await fixtureBrowser.close();
 if (await original.getAttribute('aria-current')!=='page') await original.locator('[data-thread-title]').click();
 await browser.close();
}
