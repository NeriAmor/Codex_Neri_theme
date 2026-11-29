import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
const browser=await chromium.connectOverCDP('http://127.0.0.1:9340');
const page=browser.contexts()[0].pages().find(p=>p.url().startsWith('app://-/index.html'));
const button=page.locator('button:is([aria-label="打开个人资料菜单"],[aria-label="Open profile menu"])').first();
let checks=0,opened=false;
const check=(v,m)=>{assert.ok(v,m);checks++;};
const errors=[];
const onError=e=>errors.push(e.message);
page.on('pageerror',onError);
mkdirSync('artifacts',{recursive:true});
try{
  await page.waitForFunction(()=>{const i=document.querySelector('button:is([aria-label="打开个人资料菜单"],[aria-label="Open profile menu"]) img.rounded-full');return i&&getComputedStyle(i.parentElement,'::after').backgroundImage.includes('neri_avatar_frame.svg');});
  check(await button.getAttribute('aria-expanded')==='false','profile menu initially closed');
  const data=await button.evaluate(async b=>{
    const img=b.querySelector('img.rounded-full'),wrap=img.parentElement;
    const css=getComputedStyle(wrap,'::after'),r=img.getBoundingClientRect();
    const url=css.backgroundImage.match(/^url\("?(.*?)"?\)$/)?.[1];
    const resource=new Image();resource.src=url;await resource.decode();
    const clipping=[];
    for(let e=wrap;e;e=e.parentElement){const c=getComputedStyle(e),a=e.getBoundingClientRect();if(/hidden|clip|auto|scroll/.test(c.overflowX+' '+c.overflowY)&&(a.left>r.left-r.width*.19||a.right<r.right+r.width*.19||a.top>r.top-r.height*.19||a.bottom<r.bottom+r.height*.19))clipping.push(e.tagName);}
    return {width:parseFloat(css.width),avatarWidth:parseFloat(getComputedStyle(img).width),pointer:css.pointerEvents,loaded:resource.naturalWidth>0,path:url.split('/').pop(),clipping,hit:b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),rect:{x:r.x,y:r.y,width:r.width,height:r.height}};
  });
  check(data.loaded&&data.path==='neri_avatar_frame.svg','original primary SVG decodes');
  check(Math.abs(data.width/data.avatarWidth-1.38)<.01,'frame aligns at 138%');
  check(data.pointer==='none'&&data.hit,'native avatar receives clicks');
  check(data.clipping.length===0,'ancestor bounds preserve decoration');
  const r=data.rect;
  await page.screenshot({path:'artifacts/60-avatar-frame.png',clip:{x:Math.max(0,r.x-30),y:Math.max(0,r.y-30),width:r.width+60,height:r.height+60}});
  await button.click();opened=true;
  check(await button.getAttribute('aria-expanded')==='true','native profile menu opens');
  check(await page.locator('[role="menu"]').count()>0,'profile menu rendered');
  await page.screenshot({path:'artifacts/61-avatar-menu.png'});
  await page.keyboard.press('Escape');opened=false;
  check(await button.getAttribute('aria-expanded')==='false','profile menu closes');
  check(errors.length===0,'no page errors');
  const report={checks,failures:0,...data};writeFileSync('artifacts/live-avatar-report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{
  if(opened)await page.keyboard.press('Escape');
  page.off('pageerror',onError);await browser.close();
}
