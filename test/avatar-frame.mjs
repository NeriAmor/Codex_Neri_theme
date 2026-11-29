import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
const browser=await chromium.launch({channel:'msedge',headless:true});
let checks=0;
const check=(v,m)=>{assert.ok(v,m);checks++;};
try{
 const page=await browser.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 const svg=readFileSync(new URL('../assets/neri-chatgpt-ui-assets/avatar/neri_avatar_frame.svg',import.meta.url));
 const asset='data:image/svg+xml;base64,'+svg.toString('base64');
 const markup='<button aria-label="Open profile menu"><span><span><img class="rounded-full" style="width:24px;height:24px;border-radius:50%" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2224%22 height=%2224%22/%3E"></span></span></button>';
 await page.setContent(markup);await page.addStyleTag({content:readFileSync(new URL('../codex/neri-theme.css',import.meta.url),'utf8')});
 await page.evaluate(url=>document.documentElement.style.setProperty('--neri-avatar-frame',`url("${url}")`),asset);
 for(const width of [390,1360])for(const mode of ['light','dark']){
  await page.setViewportSize({width,height:700});
  await page.evaluate(mode=>{document.documentElement.setAttribute('data-codex-prism','');document.documentElement.dataset.neriAppearance=mode;},mode);
  check(await page.locator('img').evaluate(i=>{const c=getComputedStyle(i.parentElement,'::after');return c.pointerEvents==='none'&&Math.abs(parseFloat(c.width)/24-1.38)<.01;}),'frame scales in narrow/wide light/dark');
 }
 await page.evaluate(()=>document.documentElement.removeAttribute('data-codex-prism'));
 check(await page.locator('img').evaluate(i=>getComputedStyle(i.parentElement,'::after').content==='none'),'disabled removes decoration');
 await page.evaluate(markup=>{document.body.innerHTML=markup;document.documentElement.setAttribute('data-codex-prism','');},markup);
 check(await page.locator('img').evaluate(i=>getComputedStyle(i.parentElement,'::after').content==='""'),'native remount restores decoration');
 check(errors.length===0,'no browser errors');console.log(JSON.stringify({checks,failures:0}));
}finally{await browser.close();}
