/* Real WebGL shots and keyboard checks. Simulation access is injected only by
 * this disposable local QA server, never exposed by the production game. */
const fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http');
const {spawn}=require('node:child_process'),assert=require('node:assert/strict'),os=require('node:os');
const root=path.resolve(__dirname,'..'),out=path.join(root,'output/camera');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function main(){
  await fs.mkdir(out,{recursive:true});
  const source=(await fs.readFile(path.join(root,'game-3d.mjs'),'utf8')).replace('  return{reset,update,render,events,snapshot,',
    '  window.__cameraQA={simulation,renderer,scene,camera,student,reset,render,updateCamera};\n  return{reset,update,render,events,snapshot,');
  const mime={'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.svg':'image/svg+xml'};
  const server=http.createServer(async(req,res)=>{try{
    const url=new URL(req.url,'http://localhost');
    const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
    if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
    res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
    res.end(url.pathname==='/game-3d.mjs'?source:await fs.readFile(file));
  }catch{res.writeHead(404);res.end();}});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),'deadseoul-camera-'));
  const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',[
    '--headless=new','--no-sandbox','--disable-gpu-sandbox','--disable-background-networking','--disable-extensions','--no-first-run',
    '--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'--use-angle=swiftshader','--enable-unsafe-swiftshader','about:blank'
  ],{windowsHide:true,stdio:'ignore'});
  let ws;
  try{
    let port;
    for(let i=0;i<100;i++){try{port=Number((await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);break;}catch{await delay(100);}}
    assert.ok(port,'Chrome starts');
    const target=await(await fetch('http://127.0.0.1:'+port+'/json/new?'+encodeURIComponent('http://127.0.0.1:'+server.address().port+'/'),{method:'PUT'})).json();
    ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
    const pending=new Map(),errors=[],failed=[];let id=0;
    ws.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}}
      if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);
      if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errors.push(m.params.args.map(a=>a.value||a.description));
      if(m.method==='Network.responseReceived'&&m.params.response.status>=400&&!m.params.response.url.endsWith('/favicon.ico'))failed.push(m.params.response.url);
    };
    const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;const timer=setTimeout(()=>{pending.delete(n);reject(new Error('Timed out '+method));},30000);pending.set(n,{resolve:v=>{clearTimeout(timer);resolve(v);},reject:e=>{clearTimeout(timer);reject(e);}});ws.send(JSON.stringify({id:n,method,params}));});
    const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
    const state=()=>evaluate('window.DEAD_SEOUL.snapshot()');
    const until=async(test)=>{for(let i=0;i<240;i++){const s=await evaluate('window.DEAD_SEOUL?.snapshot()');if(test(s))return s;await delay(100);}throw new Error('Game condition timed out: '+JSON.stringify(await state()));};
    const key=async(code,type='keydown')=>evaluate(`dispatchEvent(new KeyboardEvent('${type}',{code:'${code}',bubbles:true}))`);
    const press=async(code)=>{await key(code);await key(code,'keyup');};
    const shot=async(name)=>{const r=await send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(out,name+'.png'),Buffer.from(r.data,'base64'));};
    await send('Runtime.enable');await send('Network.enable');await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride',{width:1600,height:900,deviceScaleFactor:1,mobile:false});
    await until(s=>s?.ready);await evaluate("document.getElementById('start').click();dispatchEvent(new KeyboardEvent('keydown',{code:'Escape',bubbles:true}));dispatchEvent(new KeyboardEvent('keyup',{code:'Escape',bubbles:true}))");
    await until(s=>s?.mode==='game'&&s.time>2.4);
    const initial=await state();assert.equal(initial.rendering.camera,'perspective');assert.equal(initial.camera.shot,'side');
    await shot('01-train-side');
    // Walk in the real input loop; preserve the original world controls.
    await key('KeyS');await until(s=>s.player.z>-.9);await key('KeyS','keyup');
    await key('KeyD');await until(s=>s.player.x>initial.player.x+1);await key('KeyD','keyup');
    const moved=await state();assert.ok(moved.camera.target.x>initial.camera.target.x+.8);
    await press('KeyV');await until(s=>s.camera.depth>.98);await shot('02-train-depth');
    assert.equal((await state()).camera.mode,'depth');
    await press('Tab');await press('KeyV');assert.equal((await state()).camera.mode,'depth','bag blocks camera input');await press('Tab');
    await press('KeyV');await until(s=>s.camera.depth<.02);await press('KeyV');await until(s=>s.camera.mode==='auto');
    await press('Escape');await evaluate("document.getElementById('pause').style.visibility='hidden'");
    const samples=[];
    for(const [name,x,z,y,surface] of [
      ['03-platform-side',-10,-8,.3,'platform'],['04-stairs-depth',0,-12.5,1.075,'stairs'],
      ['05-landing',0,-17.5,2.8,'concourse'],['06-concourse-side',-8,-23,2.8,'concourse'],['07-shop',-23,-29,2.8,'concourse']
    ]){
      const result=await evaluate(`(()=>{const q=window.__cameraQA,s=q.simulation;s.setDoorsLocked(false);Object.assign(s.player,{x:${x},z:${z},y:${y},surface:'${surface}',grounded:true,moving:false,angle:Math.PI});
        for(const z of s.zombies){z.hp=0;z.corpseRemoved=true;}
        for(let i=0;i<100;i++){s.update(1/60,new Set(),true);q.updateCamera();}q.render();return window.DEAD_SEOUL.snapshot();})()`);
      samples.push({name,camera:result.camera,player:result.player});await shot(name);
      if(name==='04-stairs-depth')assert.ok(result.camera.depth>.98,'stair approach automatically changes the real lens');
      if(name==='06-concourse-side')assert.ok(result.camera.depth<.02,'hall returns to side lens');
    }
    // A point on the player's torso must remain visible after depth testing.
    const visibility=await evaluate(`(()=>{const q=window.__cameraQA;q.scene.updateMatrixWorld(true);const torso=q.student.root.position.clone();torso.y+=1;
      const p=torso.clone().project(q.camera);return {x:p.x,y:p.y,z:p.z};})()`);
    assert.ok(Math.abs(visibility.x)<.9&&Math.abs(visibility.y)<.9&&visibility.z<1,'player stays in frame');
    await evaluate("document.getElementById('pause').style.visibility=''");
    await evaluate("document.getElementById('retry').click()");await until(s=>s.camera.mode==='auto'&&s.camera.depth<.01);
    await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:false});await delay(250);await shot('08-small-screen');
    assert.deepEqual(errors,[],'browser errors');assert.deepEqual(failed,[],'missing assets');
    await fs.writeFile(path.join(out,'verification.json'),JSON.stringify({passed:true,initial:initial.camera,moved:moved.camera,samples,errors,failed},null,2));
    console.log('PASS: real WebGL side/depth shots, keyboard follow, V cycle, bag input blocking, automatic stairs/hall blend, reset and small viewport.');
  }finally{if(ws)ws.close();chrome.kill();await new Promise(r=>server.close(r));}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
