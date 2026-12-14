import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {CdpSession,listCdpTargets} from '../sidecars/prism_studio/cdp-bridge.mjs';
import {runningService} from '../codex/service-client.mjs';

const service=await runningService();
assert.ok(service?.state.host.connected,'Open Codex with the Neri theme shortcut first');
const target=(await listCdpTargets(service.state.host.port)).find(t=>t.url==='app://-/index.html');
assert.ok(target,'No running application debug connection');
const session=await CdpSession.connect(target.webSocketDebuggerUrl);
let checks=0,backup;
const check=(a,b)=>{assert.deepEqual(a,b);checks++;};
const wait=()=>new Promise(r=>setTimeout(r,100));
const read=()=>session.evaluate(`(()=>{const b=document.querySelector('button[aria-label="用量"],button[aria-label="Usage"]'),s=b.querySelector('[data-neri-quota]'),r=s.getBoundingClientRect();return{state:s.dataset.quotaState,mark:!!s.querySelector('[data-quota-part="exhausted-mark"]'),native:b.querySelectorAll('svg:not([data-neri-quota])').length,rect:{x:r.x,y:r.y,width:r.width,height:r.height},pointer:getComputedStyle(s).pointerEvents}})()`);
async function shot(name){
 const clip=await session.evaluate(`(()=>{const r=document.querySelector('button[aria-label="用量"],button[aria-label="Usage"]').getBoundingClientRect();return{x:Math.max(0,r.x-10),y:Math.max(0,r.y-10),width:r.width+20,height:r.height+20,scale:2}})()`);
 const image=await session.send('Page.captureScreenshot',{format:'png',clip});writeFileSync(new URL('../artifacts/'+name,import.meta.url),Buffer.from(image.data,'base64'));
}
try{
 await session.send('Page.bringToFront');
 if(await session.evaluate(`document.querySelector('button[aria-label="用量"],button[aria-label="Usage"]').getAttribute('aria-expanded')==='true'`)){
  await session.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await session.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await wait();
 }
 backup=await session.evaluate(`(()=>{const b=document.querySelector('button[aria-label="用量"],button[aria-label="Usage"]');return{description:b.getAttribute('aria-description'),title:b.getAttribute('title')}})()`);
 const original=await read();check(original.state,'normal');await shot('44-live-quota-normal.png');
 await session.evaluate(`document.querySelector('button[aria-label="用量"],button[aria-label="Usage"]').setAttribute('aria-description','5 小时用量：剩余 0%；每周用量：剩余 70%')`);await wait();
 const exhausted=await read();check(exhausted.state,'exhausted');check(exhausted.mark,true);check(exhausted.native,original.native);check(exhausted.rect,original.rect);check(exhausted.pointer,'none');await shot('45-live-quota-exhausted.png');
 const point=await session.evaluate(`(()=>{const r=document.querySelector('button[aria-label="用量"],button[aria-label="Usage"]').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
 await session.send('Input.dispatchMouseEvent',{type:'mouseMoved',...point});await session.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});await session.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});
 for(let attempt=0;attempt<20;attempt++){await wait();if(await session.evaluate(`document.querySelector('button[aria-label="用量"],button[aria-label="Usage"]').getAttribute('aria-expanded')==='true'`))break;}
 check(await session.evaluate(`document.querySelector('button[aria-label="用量"],button[aria-label="Usage"]').getAttribute('aria-expanded')`),'true');
 await session.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await session.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await session.evaluate(`document.querySelector('button[aria-label="用量"],button[aria-label="Usage"]').setAttribute('aria-description','5 小时用量：剩余 80%；每周用量：剩余 0%')`);await wait();check((await read()).state,'exhausted');
 await session.evaluate(`(()=>{const b=document.querySelector('button[aria-label="用量"],button[aria-label="Usage"]');b.setAttribute('aria-description','5 小时用量：剩余 80%；每周用量：剩余 70%');b.setAttribute('title','已达到使用上限')})()`);await wait();check((await read()).state,'exhausted');
 await session.evaluate(`document.querySelector('button[aria-label="用量"],button[aria-label="Usage"]').removeAttribute('title')`);await wait();check((await read()).state,'normal');
 await session.evaluate(`document.querySelector('button[aria-label="用量"],button[aria-label="Usage"]').setAttribute('aria-description','Out of usage')`);await wait();check((await read()).state,'exhausted');
 const nativeWarning=await session.evaluate(`(async()=>{
   const button=document.querySelector('button[aria-label="用量"],button[aria-label="Usage"]');
   const native=button.querySelector('[data-neri-quota-slot] > svg:not([data-neri-quota])');
   const symbolSlot=[...native.parentElement.children].find(element=>
     element.tagName==='SPAN'&&element.querySelector(':scope > svg')&&getComputedStyle(element).position==='absolute');
   if(!symbolSlot)throw Error('Native quota symbol overlay not found');
   const slot=symbolSlot.cloneNode(false);
   const warning=document.createElementNS('http://www.w3.org/2000/svg','svg');
   warning.setAttribute('viewBox','0 0 28 28');
   warning.innerHTML='<g transform="translate(7 7) scale(.875)"><rect x="7" y="2.5" width="2" height="7" rx="1"/><circle cx="8" cy="12.25" r="1.25"/></g>';
   button.setAttribute('aria-description','5 小时用量：剩余 80%；每周用量：剩余 70%');
   slot.append(warning);
   const placeholder=document.createElementNS('http://www.w3.org/2000/svg','svg');
   placeholder.innerHTML='<circle cx="14" cy="14" r="13" stroke="gray"/>';
   native.replaceWith(placeholder);
   symbolSlot.replaceWith(slot);
   try {
     // Let the mutation observer and its queued icon update run before measuring.
     await Promise.resolve();
     await Promise.resolve();
     const icon=button.querySelector('[data-quota-state="exhausted"]');
     const r=icon?.getBoundingClientRect(),b=button.getBoundingClientRect();
     const center=new DOMPoint(32,29).matrixTransform(icon.getScreenCTM());
     const centered=!!r&&Math.abs(center.x-b.x-b.width/2)<.5&&Math.abs(center.y-b.y-b.height/2)<.5&&Math.abs(r.x+r.width/2-b.x-b.width/2)<1&&Math.abs(r.y+r.height/2-b.y-b.height/2)<1;
     return {centered,position:getComputedStyle(slot).position,mark:!!icon?.querySelector('[data-quota-part="exhausted-mark"]'),hidden:getComputedStyle(slot).opacity==='0'&&getComputedStyle(placeholder).opacity==='0',count:button.querySelectorAll('[data-neri-quota]').length};
   } finally {
     slot.replaceWith(symbolSlot);
     placeholder.replaceWith(native);
   }
 })()`,{awaitPromise:true});
 check(nativeWarning,{centered:true,position:'absolute',mark:true,hidden:true,count:1});await wait();check((await read()).state,'normal');
 const report={checks,failures:0,menuInExhaustedState:true,zeroLayoutShift:true,realQuotaUnchanged:true,note:'Temporary DOM display attributes only; original attributes restored in finally.'};
 writeFileSync(new URL('../artifacts/live-quota-exhausted-report.json',import.meta.url),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{
 if(backup)await session.evaluate(`(()=>{const b=document.querySelector('button[aria-label="用量"],button[aria-label="Usage"]');for(const [key,value] of Object.entries(${JSON.stringify({'aria-description':backup.description,title:backup.title})})){if(value===null)b.removeAttribute(key);else b.setAttribute(key,value)}window.__codexPrismQuota.sync()})()`);
 session.close();
}
