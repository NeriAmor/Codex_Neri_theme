import {chromium} from 'playwright';
import {execFileSync} from 'node:child_process';
const browser=await chromium.connectOverCDP('http://127.0.0.1:9340');
const page=browser.contexts()[0].pages().find(p=>p.url().startsWith('app://-/index.html'));
let saved;
try{
 saved=await page.evaluate(()=>{const frame=document.querySelector('#codex-prism-frame'),video=document.querySelector('#codex-prism-stage video');const state={style:frame.getAttribute('style'),paused:video?.paused};video?.pause();return state;});
 const r=await page.locator('button:is([aria-label="打开个人资料菜单"],[aria-label="Open profile menu"])').boundingBox();
 const clip={x:Math.max(0,r.x-8),y:r.y-8,width:r.width+16,height:r.height+16};
 await page.screenshot({path:'artifacts/avatar-background-current.png',clip});
 await page.evaluate(()=>document.querySelector('#codex-prism-frame').style.setProperty('mask-image','none','important'));
 await page.screenshot({path:'artifacts/avatar-background-reference.png',clip});
 // Reintroduce the old cutout: pixel comparison must detect the dark patch.
 await page.evaluate(r=>{const image=`<svg xmlns="http://www.w3.org/2000/svg" width="${innerWidth}" height="${innerHeight}"><mask id="cut"><rect width="100%" height="100%" fill="white"/><ellipse cx="${r.x+r.width/2}" cy="${r.y+r.height/2}" rx="${r.width/2}" ry="${r.height/2}" fill="black"/></mask><rect width="100%" height="100%" fill="white" mask="url(#cut)"/></svg>`;document.querySelector('#codex-prism-frame').style.setProperty('mask-image',`url("data:image/svg+xml,${encodeURIComponent(image)}")`,'important');},r);
 await page.screenshot({path:'artifacts/avatar-background-rejected.png',clip});
 console.log(execFileSync('python',['-c',`from PIL import Image, ImageChops, ImageStat
def diff(a,b):
 return sum(ImageStat.Stat(ImageChops.difference(Image.open(a).convert('RGB'),Image.open(b).convert('RGB'))).mean)
current=diff('artifacts/avatar-background-current.png','artifacts/avatar-background-reference.png')
old=diff('artifacts/avatar-background-rejected.png','artifacts/avatar-background-reference.png')
assert current < .1, f'Avatar background has a cutout: {current}'
assert old > 1, f'Regression control did not detect the dark patch: {old}'
print({'checks':2,'failures':0,'currentPixelDifference':current,'rejectedCutoutDifference':old})`],{encoding:'utf8'}));
}finally{
 if(saved)await page.evaluate(saved=>{const frame=document.querySelector('#codex-prism-frame');if(saved.style===null)frame.removeAttribute('style');else frame.setAttribute('style',saved.style);if(saved.paused===false)document.querySelector('#codex-prism-stage video')?.play();},saved);
 await browser.close();
}
