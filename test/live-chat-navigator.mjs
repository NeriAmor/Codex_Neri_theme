import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {runningService} from '../codex/service-client.mjs';

const service=await runningService();
assert.ok(service?.state.host.connected, 'Open the Neri-themed desktop shortcut first');
const browser=await chromium.connectOverCDP('http://127.0.0.1:'+service.state.host.port);
const page=browser.contexts().flatMap(context=>context.pages()).find(page=>page.url().startsWith('app://-/index.html'));
const nav=page.locator('nav:has(> [data-thread-user-message-navigation-rail-list]):visible').first();
const list=nav.locator('[data-thread-user-message-navigation-rail-list]');
const ticks=list.locator('button[data-thread-user-message-navigation-item-id]');
const transcript=page.locator('[data-app-action-timeline-scroll]:visible').first();
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
let saved, focus;

async function readArt(locator) {
  return locator.evaluate(async node=>{
    const style=getComputedStyle(node,'::before');
    const files=await Promise.all([...style.backgroundImage.matchAll(/url\("([^"]+)"\)/g)].map(async ([,url])=>{
      const image=new Image();
      image.src=url;
      await image.decode();
      return new URL(url).pathname.split('/').pop();
    }));
    return {files,pointer:style.pointerEvents};
  });
}

try {
  await nav.waitFor({timeout:8000});
  saved=[await transcript.evaluate(node=>node.scrollTop),await list.evaluate(node=>node.scrollTop)];
  focus=await page.evaluateHandle(()=>document.activeElement);
  assert.deepEqual(await list.evaluate(node=>{
    const {scrollbarWidth,overflowY}=getComputedStyle(node);
    return {scrollbarWidth,overflowY};
  }),{scrollbarWidth:'none',overflowY:'auto'},'The turn rail scrolls with no native scrollbar');
  assert.equal(await transcript.evaluate(node=>getComputedStyle(node).scrollbarWidth),'thin');
  await page.mouse.move(0,0);
  assert.deepEqual(await readArt(nav),{files:['astrolabe_top.svg','astrolabe_bottom.svg'],pointer:'none'});
  const active=ticks.and(page.locator('[aria-current="true"]'));
  await active.last().waitFor({timeout:5000});
  assert.deepEqual(await readArt(active.last()),{files:['tick_active_prism.svg'],pointer:'none'});
  assert.equal(await active.last().evaluate(node=>getComputedStyle(node,'::before').backgroundSize),'46px 24px');
  const marks=await active.evaluateAll(nodes=>nodes.map(node=>getComputedStyle(node,'::before').backgroundImage));
  assert.ok(marks.slice(0,-1).every(background=>background==='none'),'Earlier current turns remain short blades');
  const index=await ticks.evaluateAll(nodes=>{
    const list=nodes[0].closest('[data-thread-user-message-navigation-rail-list]').getBoundingClientRect();
    const visible=nodes.flatMap((node,index)=>{
      const box=node.getBoundingClientRect();
      const nearby=nodes.slice(Math.max(0,index-8),index+9);
      const safe=index>=4&&index<nodes.length-4&&box.top>=list.top+45&&box.bottom<=list.bottom-45&&
        nearby.every(tick=>!tick.matches('[aria-current="true"],:focus-visible'));
      return safe?[index]:[];
    });
    return visible.find(index=>nodes[index-4].parentElement!==nodes[index+4].parentElement) ?? visible[Math.floor(visible.length/2)] ?? -1;
  });
  assert.ok(index>=0,'A turn outside the current wave is visible');
  const tick=ticks.nth(index);
  const readBar=locator=>locator.evaluate(node=>{
    const bar=getComputedStyle(node,'::after');
    return {width:parseFloat(bar.width),scale:parseFloat(bar.scale),transition:bar.transitionDuration};
  });
  assert.deepEqual(await readBar(tick),{width:28,scale:.2143,transition:'0s'});
  const before=await tick.boundingBox();
  await tick.hover();
  assert.deepEqual(await readArt(tick),{files:['tick_hover_prism.svg'],pointer:'none'});
  assert.equal(await tick.evaluate(node=>getComputedStyle(node,'::before').backgroundSize),'38px 16px');
  const neighbors=await Promise.all([-4,-3,-2,-1,1,2,3,4].map(offset=>ticks.nth(index+offset).elementHandle()));
  await page.waitForFunction(nodes=>nodes.every((node,i)=>
    Math.abs(28*parseFloat(getComputedStyle(node,'::after').scale)-[10,15,21,28,28,21,15,10][i])<.05),neighbors);
  const neighborBars=await Promise.all(neighbors.map(readBar));
  assert.ok(neighborBars.every(({width,scale,transition},i)=>
    width===28&&transition==='0s'&&Math.abs(width*scale-[10,15,21,28,28,21,15,10][i])<.05),
    'All five lengths respond immediately using a fixed paint box');
  assert.deepEqual(await tick.boundingBox(),before,'Hover keeps the native hit area fixed');
  assert.equal(await tick.locator(':scope > span').evaluate(node=>getComputedStyle(node).visibility),'hidden');
  const r=await nav.boundingBox();
  const viewportHeight=await page.evaluate(()=>innerHeight);
  const y=Math.max(0,r.y-70);
  await page.screenshot({path:'artifacts/neri-chat-astrolabe-live.png',clip:{x:r.x-7,y,width:r.width+14,height:Math.min(viewportHeight,r.y+r.height+74)-y}});
  await tick.click();
  await page.waitForFunction(([node,top])=>Math.abs(node.scrollTop-top)>5,[await transcript.elementHandle(),saved[0]],{timeout:5000});
  assert.deepEqual(errors,[]);
  console.log('Verified one primary prism, the five bar widths, the hover prism, stable hit areas, and native message jumping.');
} finally {
  if(saved) {
    await transcript.evaluate((node,top)=>{node.scrollTop=top;},saved[0]);
    await list.evaluate((node,top)=>{node.scrollTop=top;},saved[1]);
  }
  if(focus) await focus.evaluate(node=>node?.focus({preventScroll:true}));
  await browser.close();
}
