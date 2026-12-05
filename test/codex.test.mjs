import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCodexServer } from '../codex/server.mjs';
import { appFileUrl, selectCodexTargets } from '../codex/bridge.mjs';

test('only Codex main windows are eligible for theme injection',()=>{
  const urls=['app://-/index.html','app://-/index.html?windowId=1','app://-/','app://-/detached-window.html','app://-/application-network','https://chatgpt.com','http://127.0.0.1:1234/','devtools://devtools/'];
  const targets=urls.map(url=>({type:'page',url,webSocketDebuggerUrl:'ws://127.0.0.1:9340/devtools/page/1'}));
  assert.deepEqual(selectCodexTargets(targets).map(t=>t.url),urls.slice(0,3));
  assert.equal(selectCodexTargets([{type:'page',url:'app://-/index.html?initialRoute=%2Favatar-overlay',webSocketDebuggerUrl:'ws://127.0.0.1:9340/overlay'}]).length,0);
  assert.equal(appFileUrl('E:\\壁纸\\a #%.mp4'),'app://fs/@fs/E%3A/%E5%A3%81%E7%BA%B8/a%20%23%25.mp4');
});
test('theme settings survive restart and removed media endpoints cannot write legacy data',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'codex-prism-test-'));
  let app;
  try {
    await mkdir(join(dir,"uploads"));
    await writeFile(join(dir,"uploads","existing-wallpaper.mp4"),"fixture");
    await writeFile(join(dir,"config.json"),JSON.stringify({activeWallpaperId:"legacy",glassOpacity:.62,glassBlur:18}));
    app=await createCodexServer({dataDir:dir,connect:false});
    const base=app.baseUrl;
    const call=async(path,body,headers={})=>fetch(base+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{'X-Prism-Token':app.token,'Content-Type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body)});
    assert.equal((await fetch(base+'/api/state')).status,401);
    assert.equal((await call('config',{glassOpacity:.53},{Origin:'https://attacker.invalid'})).status,403);
    for (const route of ['upload','apply','next','scan']) assert.equal((await call(route,{})).status,404);
    assert.equal((await call('library')).status,404);
    assert.equal((await call('state').then(r=>r.json())).config.glassOpacity,.62);
    assert.equal((await call('config',{glassOpacity:.2,glassBlur:0})).status,200);
    assert.equal(app.settings.getConfig().glassOpacity,.2);assert.equal(app.settings.getConfig().glassBlur,0);
    assert.equal((await call('config',{glassOpacity:.25,glassBlur:40})).status,200);
    await call('restore',{});assert.equal(app.settings.getConfig().skinEnabled,false);
    await app.close();app=await createCodexServer({dataDir:dir,connect:false});
    assert.equal(app.settings.getConfig().glassOpacity,.25);assert.equal(app.settings.getConfig().glassBlur,40);assert.equal(app.settings.getConfig().skinEnabled,false);
    assert.equal(JSON.parse(await readFile(join(dir,"config.json"),"utf8")).activeWallpaperId,"legacy");
    assert.equal(await readFile(join(dir,"uploads","existing-wallpaper.mp4"),"utf8"),"fixture");
  } finally {await app?.close();await rm(dir,{recursive:true,force:true});}
});
