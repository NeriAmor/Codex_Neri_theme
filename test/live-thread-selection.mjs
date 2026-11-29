import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
const browser=await chromium.connectOverCDP('http://127.0.0.1:9340');
const page=browser.contexts()[0].pages().find(p=>p.url().startsWith('app://-/index.html'));
const sidebar=page.locator('#app-shell-sidebar');
const original=await sidebar.locator('[data-sidebar-cycle-item][aria-current="page"] [data-interactive-row-button]').getAttribute('aria-label');
const target=process.argv[2]||await sidebar.locator('[data-sidebar-cycle-item]:not([data-app-action-sidebar-thread-row]) [data-interactive-row-button]').first().getAttribute('aria-label');
let checks=0,fixtureBrowser;
const check=(v,m)=>{assert.ok(v,m);checks++;};
const inspect=row=>row.evaluate(e=>{const b=e.querySelector('[data-interactive-row-button]'),c=getComputedStyle(b);return{outer:getComputedStyle(e).backgroundImage,inner:c.backgroundImage,color:c.backgroundColor,indicator:getComputedStyle(b,'::after').content,hit:b.contains(document.elementFromPoint(b.getBoundingClientRect().x+8,b.getBoundingClientRect().y+8))};});
try{
 await sidebar.getByRole('button',{name:target,exact:true}).click();
 const row=sidebar.locator('[data-sidebar-cycle-item][aria-current="page"]');
 await row.waitFor();
 const actual=await inspect(row);
 check(actual.outer.includes('linear-gradient'),'outer selected capsule remains');
 check(actual.inner==='none'&&actual.color==='rgba(0, 0, 0, 0)','inner capsule removed');
 check(actual.indicator==='none','no duplicate selection indicator');
 check(actual.hit,'native conversation button remains clickable');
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
 await sidebar.getByRole('button',{name:original,exact:true}).click();
 await browser.close();
}
