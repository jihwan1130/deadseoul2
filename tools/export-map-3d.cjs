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
  const expose=`  window.__mapInternals={scene,renderer,actors:[student,...zombieModels],supplyModels,
    helpers:[pickupRing,pickupLabel,pryCrowbar,spark,...drinkModels.flatMap(d=>[d.root,d.label])]};\n`;
  const exportSource=source.replace(marker,expose+marker);
  const mime={'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.svg':'image/svg+xml','.json':'application/json'};
  const server=http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://localhost');
      if(url.pathname==='/__map-export'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(page);return;}
      if(url.pathname==='/__map-source.mjs'){res.setHeader('Content-Type','text/javascript');res.end(exportSource);return;}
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
    for(const [view,name] of process.argv.includes('--menu-only')?[]:[['top','현재_맵_3D_탑뷰.png'],['angled','현재_맵_3D_조감도.png']]){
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
    assert.ok(meanPixelError<.5,'Title must match full.png: mean channel difference '+meanPixelError);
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
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});await delay(150);
    const bounds=await evaluate("['start','title-controls','title-settings'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return{x:r.x,y:r.y,right:r.right,bottom:r.bottom};})");
    assert.ok(bounds.every(r=>r.x>=0&&r.y>=0&&r.right<=390&&r.bottom<=844));
    await click('title-controls');assert.equal(await evaluate('window.DeadSeoulPresentation.snapshot().dialog'),'controls');await press('Escape');
    await send('Emulation.setDeviceMetricsOverride',{width:1672,height:941,deviceScaleFactor:1,mobile:false});await delay(150);
    await click('start');
    assert.equal(await evaluate('window.DEAD_SEOUL.snapshot().mode'),'intro');
    await evaluate("document.getElementById('skip').click()");
    let state;
    for(let i=0;i<100;i++){state=await evaluate('window.DEAD_SEOUL?.snapshot?.()');if(state?.mode==='game'&&state.time>1)break;await delay(250);}
    assert.equal(state.mode,'game');assert.equal(state.renderer,'3d');
    assert.ok(state.rendering.triangles>1000,'Ordinary game must render real meshes');
    assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
    const verification={source:'game-3d.mjs (original scene)',results,menu:{meanPixelError,reference:'full.png',preview:'current-screen.png',mouseClicks:true,keyboardDialogs:true,audioToggle:true,motionToggle:true,mobileButtons:true},gameSmoke:{mode:state.mode,renderer:state.renderer,rendering:state.rendering},errors,failed};
    const report=process.argv.includes('--menu-only')?path.join(menuDir,'verification.json'):path.join(output,'3d-export-results.json');
    await fs.writeFile(report,JSON.stringify(verification,null,2)+'\n');
    console.log('PASS: full.png visual match (mean channel error '+meanPixelError+'), mouse/keyboard menu, settings, mobile buttons and 3D game startup; no browser errors or missing resources.');
  }finally{
    if(ws)ws.close();chrome.kill();await new Promise(resolve=>server.close(resolve));
    // Delete only the unique profile created by this process, inside OS temp.
    await delay(1000);
    const absolute=path.resolve(profile),tempRoot=path.resolve(os.tmpdir())+path.sep;
    if(absolute.startsWith(tempRoot)&&path.basename(absolute).startsWith('deadseoul-map-'))await fs.rm(absolute,{recursive:true,force:true,maxRetries:3}).catch(()=>{});
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
