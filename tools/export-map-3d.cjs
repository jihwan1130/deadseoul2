/* Export the real game's Three.js scene. The server exposes its closure only
 * in memory for this export session; the gameplay source is never rewritten.
 * node tools/export-map-3d.cjs
 */
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const {spawn} = require('node:child_process');
const os = require('node:os');
const assert = require('node:assert/strict');
const readPNG = require('./png-read.cjs');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'output/maps');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

const page = `<!doctype html><html lang="ko"><meta charset="utf-8"><title>DEAD:SEOUL actual 3D map export</title>
<style>body{margin:0;background:#101b22;color:#eee;font:16px sans-serif}canvas{display:block}#screen{display:none}</style>
<canvas id="screen"></canvas><canvas id="map"></canvas><div id="error" hidden></div>
<script type="module">
import {createGame3D} from '/__map-source.mjs';
import * as THREE from '/vendor/three.module.min.js';
const game = createGame3D({canvas:document.getElementById('map')});
game.render();
const {scene,renderer,actors,helpers,supplyModels} = window.__mapInternals;
// Remove gameplay sight limits by cloning materials without their gameplay
// shader hooks. All meshes, instance transforms, textures and colors survive.
const clones=new Map();
scene.traverse(node=>{
  if(!node.isMesh)return;
  const copy=mat=>{
    if(!clones.has(mat)){
      const clone=mat.clone();clone.onBeforeCompile=()=>{};
      clone.customProgramCacheKey=()=> 'map-export-original-material';
      clone.needsUpdate=true;clones.set(mat,clone);
    }
    return clones.get(mat);
  };
  node.material=Array.isArray(node.material)?node.material.map(copy):copy(node.material);
});
// Architectural exports omit characters, transient pickups and HUD markers.
for(const actor of actors){actor.root.visible=false;actor.shadow.visible=false;}
for(const node of helpers)node.visible=false;
for(const item of supplyModels){item.marker.visible=false;if(item.stock)item.stock.visible=true;}
scene.traverse(node=>{if(node.isLight)node.visible=false;});
scene.add(new THREE.HemisphereLight('#e2eef0','#657078',2.35));
const key=new THREE.DirectionalLight('#fff0d7',3.2);
key.position.set(-34,80,-6);key.target.position.set(0,0,-22);key.castShadow=true;
key.shadow.mapSize.set(4096,4096);Object.assign(key.shadow.camera,{left:-62,right:62,top:50,bottom:-50,near:.1,far:180});
key.shadow.normalBias=.035;key.shadow.bias=-.00012;key.shadow.radius=3;key.shadow.intensity=.65;
scene.add(key,key.target);
const fill=new THREE.DirectionalLight('#bdd8e4',1.1);fill.position.set(30,45,-55);scene.add(fill);
scene.background=new THREE.Color('#101b22');renderer.toneMappingExposure=1.05;
renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=true;
const width=3840,height=2160;
window.renderMap = async function(view){
  const aspect=width/height,halfWidth=57.5;
  const camera=new THREE.OrthographicCamera(-halfWidth,halfWidth,halfWidth/aspect,-halfWidth/aspect,.1,300);
  const target=new THREE.Vector3(0,1,-20.95);
  camera.up.set(0,0,-1);
  camera.position.copy(target).add(view==='top'?new THREE.Vector3(0,130,0):new THREE.Vector3(0,115,62));
  camera.lookAt(target);camera.updateMatrixWorld();
  const renderTarget=new THREE.WebGLRenderTarget(width,height,{samples:4});
  renderTarget.texture.colorSpace=THREE.SRGBColorSpace;
  renderer.setRenderTarget(renderTarget);renderer.render(scene,camera);
  const rgba=new Uint8Array(width*height*4);renderer.readRenderTargetPixels(renderTarget,0,0,width,height,rgba);
  const surface=document.createElement('canvas');surface.width=width;surface.height=height;
  const ctx=surface.getContext('2d'),image=ctx.createImageData(width,height);
  for(let row=0;row<height;row++)image.data.set(rgba.subarray((height-1-row)*width*4,(height-row)*width*4),row*width*4);
  ctx.putImageData(image,0,0);
  // Small captions outside the model footprint, for self-contained exports.
  ctx.fillStyle='#e8eeed';ctx.font='600 45px "Malgun Gothic",sans-serif';
  ctx.fillText('DEAD:SEOUL  실제 3D 맵 '+(view==='top'?'수직 탑뷰':'사선 조감도'),110,95);
  ctx.fillStyle='#a6b7bc';ctx.font='25px "Malgun Gothic",sans-serif';
  ctx.fillText('v0.9.0 · 게임의 원본 3D 모델 / 재질 / 텍스처 · 전체 구조 확인용 조명 · 2026.11.05',110,143);
  ctx.fillText('상단: 대합실 / 편의점 / 물품 보관소 / 정비 창고     하단: 중앙 계단 / 승강장 / 전동차',110,height-75);
  ctx.fillText('게임 중 시야 제한과 인물·상호작용 표시는 숨겼습니다.',110,height-35);
  const stats={...renderer.info.render};
  renderer.setRenderTarget(null);renderTarget.dispose();
  return {image:surface.toDataURL('image/png'),width,height,view,triangles:stats.triangles,drawCalls:stats.calls};
};
window.__mapReady=true;
</script></html>`;

async function main(){
  await fs.mkdir(output,{recursive:true});
  const source=await fs.readFile(path.join(root,'game-3d.mjs'),'utf8');
  const marker='  return{reset,update,render,events,snapshot,';
  assert.equal(source.split(marker).length,2,'Scene-export insertion point must be unique');
  const expose=`  window.__mapInternals={scene,renderer,simulation,actors:[student,...zombieModels],supplyModels,
    helpers:[pickupRing,pickupLabel,pryCrowbar,spark,...drinkModels.flatMap(d=>[d.root,d.label])]};\n`;
  const exportSource=source.replace(marker,expose+marker);
  const mime={'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.svg':'image/svg+xml','.json':'application/json'};
  const server=http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://localhost');
      if(url.pathname==='/__map-export'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(page);return;}
      if(url.pathname==='/__map-source.mjs'||(process.argv.includes('--survival-ui')&&url.pathname==='/game-3d.mjs')){res.setHeader('Content-Type','text/javascript');res.end(exportSource);return;}
      const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
      if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
      res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
      res.end(await fs.readFile(file));
    }catch{res.writeHead(404);res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const port=server.address().port;
  // Keep Chrome's disposable profile outside the project cleanup area.
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),'deadseoul-map-'));
  const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',[
    '--headless=new','--no-sandbox','--disable-gpu-sandbox','--disable-background-networking','--disable-extensions',
    '--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,
    '--use-angle=swiftshader','--enable-unsafe-swiftshader','about:blank'
  ],{windowsHide:true,stdio:'ignore'});
  let ws;
  try{
    let debugPort;
    for(let i=0;i<120;i++){
      try{debugPort=Number((await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);break;}catch{await delay(250);}
    }
    assert.ok(debugPort,'Chrome did not start');
    const browserURL='http://127.0.0.1:'+debugPort;
    const target=await(await fetch(browserURL+'/json/new?'+encodeURIComponent('http://127.0.0.1:'+port+'/__map-export'),{method:'PUT'})).json();
    ws=new WebSocket(target.webSocketDebuggerUrl);const pending=new Map(),errors=[],failed=[];let sequence=0;
    await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
    ws.onmessage=({data})=>{
      const msg=JSON.parse(data);
      if(msg.id){const item=pending.get(msg.id);if(item){pending.delete(msg.id);msg.error?item.reject(new Error(JSON.stringify(msg.error))):item.resolve(msg.result);}}
      if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails);
      if(msg.method==='Runtime.consoleAPICalled'&&msg.params.type==='error')errors.push(msg.params.args.map(a=>a.value||a.description));
      if(msg.method==='Network.loadingFailed')failed.push(msg.params);
      if(msg.method==='Network.responseReceived'&&msg.params.response.status>=400&&!msg.params.response.url.endsWith('/favicon.ico'))failed.push(msg.params.response);
    };
    const send=(method,params={})=>new Promise((resolve,reject)=>{
      const id=++sequence;
      const timeout=setTimeout(()=>{pending.delete(id);reject(new Error('CDP timeout: '+method));},90000);
      pending.set(id,{resolve:value=>{clearTimeout(timeout);resolve(value);},reject:error=>{clearTimeout(timeout);reject(error);}});
      ws.send(JSON.stringify({id,method,params}));
    });
    const evaluate=async expression=>{
      const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
      if(result.exceptionDetails)throw new Error(JSON.stringify(result.exceptionDetails));
      return result.result.value;
    };
    await send('Runtime.enable');await send('Network.enable');await send('Page.enable');
    await send('Page.reload',{ignoreCache:true});
    let ready=false;
    for(let i=0;i<120;i++){if(await evaluate('!!window.__mapReady')){ready=true;break;}if(errors.length)break;await delay(500);}
    assert.ok(ready,'Map scene failed to initialize: '+JSON.stringify(errors));
    const results=[];
    for(const [view,name] of (process.argv.includes('--menu-only')||process.argv.includes('--survival-ui'))?[]:[['top','현재_맵_3D_탑뷰.png'],['angled','현재_맵_3D_조감도.png']]){
      const result=await evaluate('window.renderMap('+JSON.stringify(view)+')');
      assert.ok(result.triangles>10000,'Actual 3D geometry must be present');
      await fs.writeFile(path.join(output,name),Buffer.from(result.image.split(',')[1],'base64'));
      delete result.image;results.push({...result,file:name});console.log('Saved '+name+' '+result.width+'x'+result.height+' ('+result.triangles+' triangles)');
    }
    assert.deepEqual(errors,[],'Browser errors');assert.deepEqual(failed,[],'Failed requests');
    // The ordinary game must also start after cleanup, with every asset present.
    await evaluate("localStorage.setItem('deadseoul-title-motion','0')");
    await send('Emulation.setDeviceMetricsOverride',{width:1672,height:941,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:'http://127.0.0.1:'+port+'/'});
    let gameReady=false;
    for(let i=0;i<120;i++){const state=await evaluate('window.DEAD_SEOUL?.snapshot?.()');if(state?.ready){gameReady=true;break;}if(errors.length)break;await delay(250);}
    assert.ok(gameReady,'Ordinary game did not load after cleanup');
    const menuDir=path.join(root,'output/dead-seoul-menu-v1');
    await evaluate('document.fonts.ready');await delay(300);
    const capture=await send('Page.captureScreenshot',{format:'png'});
    const preview=path.join(menuDir,'current-screen.png');await fs.writeFile(preview,Buffer.from(capture.data,'base64'));
    const expected=readPNG(path.join(menuDir,'full.png')),actual=readPNG(preview);
    assert.equal(actual.width,expected.width);assert.equal(actual.height,expected.height);
    let diff=0;
    for(let i=0;i<actual.data.length;i++)diff+=Math.abs(actual.data[i]-expected.data[i]);
    const meanPixelError=diff/actual.data.length;
    const titleBounds=await evaluate("(()=>{const r=document.getElementById('title-motion').getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height};})()");
    assert.deepEqual(titleBounds,{x:0,y:0,w:1672,h:941},'Regenerated title must fill the viewport');
    const click=async id=>{
      const p=await evaluate("(()=>{const r=document.getElementById("+JSON.stringify(id)+").getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()");
      await send('Input.dispatchMouseEvent',{type:'mouseMoved',...p});
      await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...p});
      await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...p});
    };
    const press=async(code,key=code,keyCode=code==='Escape'?27:13)=>{
      await send('Input.dispatchKeyEvent',{type:'keyDown',code,key,windowsVirtualKeyCode:keyCode});
      await send('Input.dispatchKeyEvent',{type:'keyUp',code,key,windowsVirtualKeyCode:keyCode});
    };
    await click('title-controls');
    assert.equal(await evaluate('window.DeadSeoulPresentation.snapshot().dialog'),'controls');
    await press('Escape');
    await click('title-settings');
    assert.equal(await evaluate('window.DeadSeoulPresentation.snapshot().dialog'),'settings');
    const audioBefore=await evaluate("document.getElementById('setting-audio').getAttribute('aria-pressed')");
    await click('setting-audio');
    assert.notEqual(await evaluate("document.getElementById('setting-audio').getAttribute('aria-pressed')"),audioBefore);
    await click('setting-audio');
    await click('setting-motion');
    const before=await evaluate('window.DeadSeoulPresentation.snapshot().frames');await delay(900);
    assert.ok(await evaluate('window.DeadSeoulPresentation.snapshot().frames')>before+5);
    await click('setting-motion');
    const frozen=await evaluate('window.DeadSeoulPresentation.snapshot().frames');await delay(300);
    assert.equal(await evaluate('window.DeadSeoulPresentation.snapshot().frames'),frozen);
    await press('Escape');
    await evaluate("document.getElementById('title-controls').focus()");await press('Enter');
    assert.equal(await evaluate('window.DeadSeoulPresentation.snapshot().dialog'),'controls');
    assert.equal(await evaluate('window.DEAD_SEOUL.snapshot().mode'),'title','Enter on controls must not start the game');
    await press('Escape');
    await press('ArrowDown','ArrowDown',40);await press('Enter');
    assert.equal(await evaluate('window.DeadSeoulPresentation.snapshot().dialog'),'settings');
    await press('Escape');
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
    await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');await delay(250);
    const bounds=await evaluate("['start','title-controls','title-settings'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return{x:r.x,y:r.y,right:r.right,bottom:r.bottom};})");
    assert.ok(bounds.every(r=>r.x>=-.5&&r.y>=-.5&&r.right<=390.5&&r.bottom<=844.5),'Mobile menu bounds: '+JSON.stringify(bounds));
    await click('title-controls');assert.equal(await evaluate('window.DeadSeoulPresentation.snapshot().dialog'),'controls');await press('Escape');
    await send('Emulation.setDeviceMetricsOverride',{width:1672,height:941,deviceScaleFactor:1,mobile:false});await delay(150);
    await click('start');
    assert.equal(await evaluate('window.DEAD_SEOUL.snapshot().mode'),'intro');
    await evaluate("document.getElementById('skip').click()");
    let state;
    for(let i=0;i<100;i++){state=await evaluate('window.DEAD_SEOUL?.snapshot?.()');if(state?.mode==='game'&&state.time>1)break;await delay(250);}
    assert.equal(state.mode,'game');assert.equal(state.renderer,'3d');
    assert.ok(state.rendering.triangles>1000,'Ordinary game must render real meshes');
    if(process.argv.includes('--survival-ui')){
      const qaDir=path.join(root,'output/ui/current');await fs.mkdir(qaDir,{recursive:true});
      const snap=()=>evaluate('window.DEAD_SEOUL.snapshot()');
      const until=async(test,label)=>{for(let i=0;i<120;i++){const s=await snap();if(test(s))return s;await delay(150);}throw new Error('Timed out: '+label);};
      const shot=async name=>{await delay(150);const p=await send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(qaDir,name+'.png'),Buffer.from(p.data,'base64'));};
      await until(s=>s.time>2.1,'game fade');
      await shot('hud');
      assert.equal((await snap()).player.x,-15.475);
      assert.equal(await evaluate("document.querySelector('.objective-note').textContent.includes('Q')"),false);
      assert.equal(await evaluate("document.querySelector('.objective-note').textContent.includes('E')"),false);
      // Only this local verification server exposes the original scene closure.
      // Arrange positions, then drive real keyboard/mouse/UI -> simulation paths.
      await evaluate("Object.assign(window.__mapInternals.simulation.player,{x:-17,z:.2})");
      await press('KeyE','e',69);await until(s=>s.uiPanel==='notice','notice overlay');
      assert.equal(await evaluate("document.querySelector('.notice-copy').textContent"),'지하철이 비상정거하여 문이 열리지 않을 시, 의자 아래의 쇠지렛대를 이용하여 지하철의 문을 열어야 합니다.');
      await shot('notice');await press('Escape');
      await evaluate("Object.assign(window.__mapInternals.simulation.player,{x:-6,z:-1.4})");await press('KeyE','e',69);
      await until(s=>s.inventory.crowbar===1,'seat search');
      for(let i=0;i<4;i++){
        await evaluate("(()=>{const s=window.__mapInternals.simulation;Object.assign(s.player,{x:0,z:0,angle:Math.PI/2,attack:0,cooldown:0});Object.assign(s.zombie,{x:1.7,z:0,hurt:100,attack:0});})()");
        await press('KeyQ','q',81);await until(s=>s.zombie.hp===100-25*(i+1),'four-hit combat');
        await until(s=>s.player.attack===0,'attack recovery');
      }
      await evaluate("(()=>{const s=window.__mapInternals.simulation;Object.assign(s.player,{x:s.zombie.x-1,z:s.zombie.z,attack:0,cooldown:0});})()");
      await delay(200);await click('search-corpse');
      await until(s=>s.inventory.leatherJacket===1,'corpse loot');
      // Gather real supplies to inspect populated slots and actual consumables.
      await evaluate("(async()=>{const s=window.__mapInternals.simulation;const {INTERACTABLES}=await import('/station-content.mjs');for(const id of ['store-fridge-water','store-shelf-0-0','store-counter','maintenance-0']){const p=INTERACTABLES.find(p=>p.id===id);Object.assign(s.player,{x:p.x,z:p.z+p.d/2+.9,y:p.y,surface:'concourse'});s.interact();}Object.assign(s.player,{x:-6,z:-1.4,y:.3,surface:'train',hp:72,thirst:60,hunger:68});})()");
      await press('Tab','Tab',9);await until(s=>s.uiPanel==='bag','bag');
      assert.equal(await evaluate("document.querySelectorAll('.item-slot').length"),24);
      await shot('inventory');
      const frozen=await snap();await press('KeyQ','q',81);await press('KeyD','d',68);await press('KeyE','e',69);await delay(250);
      const after=await snap();assert.equal(after.player.x,frozen.player.x);assert.equal(after.player.attack,0);assert.deepEqual(after.inventory,frozen.inventory);
      await evaluate("document.querySelector('[data-slot-item=water]').click()");
      const waterBefore=(await snap()).inventory.water;await evaluate("document.querySelector('[data-use-item=water]').click()");
      assert.equal((await snap()).inventory.water,waterBefore-1);assert.equal((await snap()).player.thirst,frozen.player.thirst+25);
      await evaluate("document.querySelector('[data-slot-item=leatherJacket]').click();document.querySelector('[data-use-item=leatherJacket]').click()");
      assert.equal((await snap()).player.defense,20);
      await evaluate("document.querySelector('[data-category=material]').click()");assert.ok(await evaluate("[...document.querySelectorAll('[data-slot-item]')].every(n=>['wood','iron','knife','tape','cloth'].includes(n.dataset.slotItem))"));
      await evaluate("document.querySelector('[data-category=all]').click()");
      await click('bag-sort');await press('Tab','Tab',9);assert.equal((await snap()).uiPanel,null);
      await click('profile-trigger');await until(s=>s.uiPanel==='profile','profile');
      const portrait=await evaluate("document.getElementById('profile-body-image').src");
      assert.ok(await evaluate("document.getElementById('profile-equipment').textContent.includes('찢어진 가죽자켓')"));
      assert.equal(await evaluate("getComputedStyle(document.getElementById('inventory')).display"),'none');await shot('profile');
      await press('Escape');await press('Tab','Tab',9);
      await evaluate("document.querySelector('[data-slot-item=crowbar]').click();document.querySelector('[data-discard-item=crowbar]').click()");
      assert.equal((await snap()).player.weapon,null);await press('Escape');await click('profile-trigger');
      assert.equal(await evaluate("document.getElementById('profile-body-image').src"),portrait,'portrait stays unarmed and fixed after equipment changes');
      assert.ok(await evaluate("document.getElementById('profile-equipment').textContent.includes('맨손')"));await press('Escape');
      for(const [w,h] of [[390,844],[844,390],[1280,720]]){
        await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});await delay(200);
        await click('hud-bag');await until(s=>s.uiPanel==='bag','responsive bag');
        const bounds=await evaluate("(()=>{const p=document.getElementById('inventory').getBoundingClientRect();return{x:p.x,y:p.y,r:p.right,b:p.bottom};})()");
        assert.ok(bounds.x>=-1&&bounds.y>=-1&&bounds.r<=w+1&&bounds.b<=h+1,'dialog remains inside '+w+'x'+h);
        await shot('inventory-'+w+'x'+h);await press('Escape');
        await click('profile-trigger');await until(s=>s.uiPanel==='profile','responsive profile');await shot('profile-'+w+'x'+h);await press('Escape');
      }
      await fs.writeFile(path.join(qaDir,'verification.json'),JSON.stringify({passed:true,checks:['HUD real stats','compact goal','notice input/close','seat search','four hit kill','corpse loot','24 slots','consume','equip armor','filter','sort','discard','exclusive modals','input isolation','fixed portrait','responsive 390/844/1280'],errors,failed},null,2));
      console.log('PASS: survival HUD, bag, profile, note, four-hit combat, armor, actual item operations, modal input isolation and responsive screenshots.');
    }
    assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
    const verification={source:'game-3d.mjs (original scene)',results,menu:{source:'assets/ui/title-seoul-regenerated.png',viewportFilled:true,preview:'current-screen.png',mouseClicks:true,keyboardDialogs:true,audioToggle:true,motionToggle:true,mobileButtons:true},gameSmoke:{mode:state.mode,renderer:state.renderer,rendering:state.rendering},errors,failed};
    const report=(process.argv.includes('--menu-only')||process.argv.includes('--survival-ui'))?path.join(menuDir,'verification.json'):path.join(output,'3d-export-results.json');
    await fs.writeFile(report,JSON.stringify(verification,null,2)+'\n');
    console.log('PASS: regenerated edge-to-edge title, mouse/keyboard menu, settings, mobile buttons and 3D game startup; no browser errors or missing resources.');
  }finally{
    if(ws)ws.close();chrome.kill();await new Promise(resolve=>server.close(resolve));
    // Delete only the unique profile created by this process, inside OS temp.
    await delay(1000);
    const absolute=path.resolve(profile),tempRoot=path.resolve(os.tmpdir())+path.sep;
    if(absolute.startsWith(tempRoot)&&path.basename(absolute).startsWith('deadseoul-map-'))await fs.rm(absolute,{recursive:true,force:true,maxRetries:3}).catch(()=>{});
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
