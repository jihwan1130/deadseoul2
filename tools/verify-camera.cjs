/* Real WebGL shots and keyboard checks. Simulation access is injected only by
 * this disposable local QA server, never exposed by the production game. */
const fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http');
const {spawn}=require('node:child_process'),assert=require('node:assert/strict'),os=require('node:os');
const root=path.resolve(__dirname,'..'),out=path.join(root,'tmp/expansion-v3');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function main(){
  await fs.mkdir(out,{recursive:true});
  const raw=await fs.readFile(path.join(root,'game-3d.mjs'),'utf8');
  const marker='  return{reset,respawn,';assert.equal(raw.split(marker).length,2,'unique QA injection point');
  const source=raw.replace(marker,'  window.__cameraQA={simulation,renderer,scene,camera,student,reset,render,updateCamera,cameraRig,update,cycleCamera,stationArchitecture,expansionArchitecture,respawn};\n'+marker);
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
    const target=await(await fetch('http://127.0.0.1:'+port+'/json/new?'+encodeURIComponent('http://127.0.0.1:'+server.address().port+'/?camera=classic'),{method:'PUT'})).json();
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
    const untilText=async(id,pattern)=>{for(let i=0;i<100;i++){if(pattern.test(await evaluate(`document.getElementById('${id}').textContent`)))return;await delay(100);}throw new Error('UI text timed out: '+id);};
    const key=async(code,type='keydown')=>evaluate(`dispatchEvent(new KeyboardEvent('${type}',{code:'${code}',bubbles:true}))`);
    const press=async(code)=>{await key(code);await key(code,'keyup');};
    const shot=async(name)=>{const r=await send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(out,name+'.png'),Buffer.from(r.data,'base64'));};
    await send('Runtime.enable');await send('Network.enable');await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride',{width:1600,height:900,deviceScaleFactor:1,mobile:false});
    await until(s=>s?.ready);await evaluate("document.getElementById('start').click();dispatchEvent(new KeyboardEvent('keydown',{code:'KeyB',bubbles:true}));dispatchEvent(new KeyboardEvent('keyup',{code:'KeyB',bubbles:true}))");
    await until(s=>s?.mode==='game'&&s.time>2.4);
    const initial=await state();assert.equal(initial.rendering.camera,'perspective');assert.equal(initial.camera.shot,'side');
    await shot('01-train-side');
    if(process.argv.includes('--profile')){
      await press('KeyB');const profile=await evaluate("Object.assign(__cameraQA.simulation.player,{x:12,z:-2.63});__cameraQA.render();window.DEAD_SEOUL.snapshot().rendering");
      console.log('Doorway rendering profile: '+JSON.stringify(profile));assert.ok(profile.drawCalls<700,'hidden B1 architecture must not consume full draw calls in the carriage');return;
    }
    // Walk in the real input loop; preserve the original world controls.
    await key('KeyS');await until(s=>s.player.z>-.9);await key('KeyS','keyup');
    await key('KeyD');await until(s=>s.player.x>initial.player.x+1);await key('KeyD','keyup');
    const moved=await state();assert.ok(moved.camera.target.x>initial.camera.target.x+.8);
    await press('KeyV');await until(s=>s.camera.degrees===90&&!s.camera.rotating);await shot('02-quarter-90');
    assert.equal((await state()).camera.mode,'quarter');
    await evaluate("dispatchEvent(new KeyboardEvent('keydown',{code:'KeyV',repeat:true,bubbles:true}))");
    assert.equal((await state()).camera.degrees,90,'key repeat does not rotate');
    await press('Tab');await press('KeyV');assert.equal((await state()).camera.degrees,90,'bag blocks rotation');await press('Tab');
    for(const degrees of [180,270,0]){await press('KeyV');await until(s=>s.camera.degrees===degrees&&!s.camera.rotating);}
    // Complete the existing tutorial through its real simulation gates, never by setting its phase.
    await press('KeyB');assert.equal((await state()).paused,true);await press('KeyV');assert.equal((await state()).camera.degrees,0,'pause blocks rotation');
    await evaluate(`(()=>{const q=window.__cameraQA,s=q.simulation;q.reset();const p=s.player,step=n=>{for(let i=0;i<n*60;i++)s.update(1/60,new Set());};
      Object.assign(p,{x:-17,z:.2});s.interact();Object.assign(p,{x:-6,z:-1.3});s.interact();
      Object.assign(p,{x:6.1,z:0});s.update(.05,new Set());s.advanceDialogue();Object.assign(p,{x:-8.6,z:0});s.update(.05,new Set());step(1);
      Object.assign(p,{x:17.15,z:-1.3});s.interact();s.toggleFlashlight();step(3);s.toggleFlashlight();s.update(.05,new Set());
      Object.assign(p,{x:6.1,z:0});s.update(.05,new Set());Object.assign(p,{x:14,z:-1.3});s.interact();
      Object.assign(p,{x:12,z:-2.6});s.interact();step(3);s.drainEvents();q.updateCamera();q.render();})()`);
    const completed=await state();assert.equal(completed.tutorial.phase,'complete');assert.equal(completed.doors.find(d=>d.x===12).locked,false);
    assert.ok(completed.rendering.drawCalls<700,'hidden upper-floor architecture is culled at the carriage doorway');
    assert.equal(completed.zombies.length,1,'no additional station zombies');
    const route=await evaluate(`(()=>{const q=window.__cameraQA,s=q.simulation,step=keys=>{q.update(1/60,keys,false);q.updateCamera();};
      const walk=(code,test)=>{for(let i=0;i<5000&&!test(s.player);i++)step(new Set([code]));if(!test(s.player))throw new Error('Unreachable '+code+' '+JSON.stringify(s.player));step(new Set());};
      const settle=()=>{for(let i=0;i<25;i++)step(new Set());};
      walk('KeyW',p=>p.z<=-7.8);walk('KeyD',p=>p.x>=42.5);const corner={...s.player};
      if(q.cycleCamera()!==90)throw new Error('turn request failed');settle();
      walk('KeyD',p=>p.z<=-24.5);const upper={...s.player};
      const atRest={x:s.player.x,z:s.player.z};settle();if(s.player.x!==atRest.x||s.player.z!==atRest.z)throw new Error('escalator carried player');
      walk('KeyD',p=>p.z<=-27.5);if(s.player.y!==4.3)throw new Error('B1 connection height');walk('KeyA',p=>p.z>=-24.5);step(new Set());
      walk('KeyW',p=>p.x<=38.3);walk('KeyA',p=>p.z>=-8);const returned={...s.player};settle();
      for(const expected of [180,270,0]){if(q.cycleCamera()!==expected)throw new Error('return turn');settle();}
      walk('KeyA',p=>p.x<=12.02);walk('KeyS',p=>p.z>=-2.6);q.render();
      return{corner,upper,returned,train:{...s.player},checkpoint:s.checkpoint};})()`);
    assert.equal(route.upper.surface,'landing');assert.ok(Math.abs(route.upper.y-4.3)<.01);assert.equal(route.returned.y,.3);assert.equal(route.train.surface,'train');assert.ok(route.checkpoint.active);
    // Exercise the new extension through production movement and real E/Tab handlers.
    await evaluate(`(()=>{const q=window.__cameraQA,s=q.simulation;
      const step=keys=>{q.update(1/60,keys,false);q.updateCamera();};
      const idle=()=>{for(let i=0;i<28;i++)step(new Set());};
      const turn=degrees=>{idle();while(q.cameraRig.quarterTurn*90!==degrees){if(q.cycleCamera()===null)throw new Error('rotation rejected');idle();}};
      const walk=(axis,value)=>{const p=s.player,dir=value>p[axis]?1:-1;
        const names=[{x:1,z:0},{x:0,z:-1},{x:-1,z:0},{x:0,z:1}],basis=names[q.cameraRig.quarterTurn];
        const codes=axis==='x'?(basis.x===dir?'KeyD':basis.x===-dir?'KeyA':-basis.z===dir?'KeyS':'KeyW'):(basis.z===dir?'KeyD':basis.z===-dir?'KeyA':basis.x===dir?'KeyS':'KeyW');
        for(let i=0;i<6500&&dir*(value-p[axis])>.015;i++)step(new Set([codes]));
        if(dir*(value-p[axis])>.04)throw new Error('Unreachable extension '+axis+' '+value+' '+JSON.stringify(p));step(new Set());};
      window.__expQA={step,idle,turn,walk};turn(0);walk('z',-7.8);walk('x',42.5);turn(90);walk('z',-28.5);walk('x',41.2);walk('z',-33.5);q.render();
      document.getElementById('toast').style.opacity='0';document.getElementById('pause').style.visibility='';})()`);
    await press('KeyB');await press('KeyE');assert.equal((await state()).stationProgress.ticketGate.open,false);await untilText('toast',/교통카드/);
    await press('KeyB');await evaluate("__expQA.walk('z',-26.85);__expQA.walk('x',32.4);__cameraQA.render()");
    await press('KeyB');await press('KeyE');await until(s=>s.stationProgress.hasCard);assert.equal((await state()).inventory.transitCard,1);
    await press('Tab');await evaluate("document.querySelector('[data-slot-item=transitCard]').click()");
    assert.match(await evaluate("document.getElementById('bag-detail').textContent"),/교통카드/);
    assert.equal(await evaluate("!!document.querySelector('[data-discard-item=transitCard]')"),false);await shot('09-transit-card-bag');await press('Tab');
    await press('KeyB');await evaluate("__expQA.walk('x',41.2);__expQA.walk('z',-33.5);__cameraQA.render()");
    await press('KeyB');await press('KeyE');await until(s=>s.stationProgress.ticketGate.open);assert.equal((await state()).inventory.transitCard,1);
    assert.equal(await evaluate("__cameraQA.expansionArchitecture.lampMaterial.color.getHexString()"),'71b38b');await shot('10-card-gate-open');
    await press('KeyB');const checkpoint=await evaluate("__cameraQA.respawn();__cameraQA.render();__cameraQA.simulation.stationProgress");assert.equal(checkpoint.ticketGate.open,true);assert.equal(checkpoint.hasCard,true);
    await evaluate("document.getElementById('pause').style.visibility='hidden';document.getElementById('toast').style.display='none';document.getElementById('play-dialogue').style.display='none';__expQA.walk('z',-42.1);__expQA.turn(0);__cameraQA.render()");await shot('11-b1-shopping-aisle');
    await evaluate("__expQA.walk('x',9.5);__expQA.walk('z',-47);__cameraQA.render()");await shot('12-bakery-interior');
    await evaluate("__expQA.walk('z',-42.1);__expQA.walk('x',-18);__expQA.turn(0);__expQA.walk('z',-46.1);__expQA.walk('x',-28.2);__cameraQA.render()");
    let branch=await evaluate("__cameraQA.simulation.interact();({p:__cameraQA.simulation.player,events:__cameraQA.simulation.drainEvents()})");assert.equal(branch.p.y,7.3);assert.match(branch.events.at(-1).text,/2번 출구.*봉쇄/);await shot('13-blocked-exit-two');
    await evaluate("__expQA.walk('x',-18);__expQA.walk('z',-42.1);__expQA.walk('x',40.4);__expQA.turn(90);__expQA.walk('z',-58.2);__cameraQA.render()");
    branch=await evaluate("__cameraQA.simulation.interact();({p:__cameraQA.simulation.player,events:__cameraQA.simulation.drainEvents()})");assert.equal(branch.p.y,7.3);assert.match(branch.events.at(-1).text,/3번 출구.*봉쇄/);await shot('14-blocked-exit-three');
    await evaluate("__expQA.walk('z',-42.1);__expQA.turn(0);__expQA.walk('x',-15.5);__expQA.turn(270);__expQA.walk('z',-16.1);__cameraQA.render();document.getElementById('pause').style.visibility='';document.getElementById('toast').style.display=''");
    assert.equal((await state()).player.y,8.3);assert.equal((await state()).stationProgress.stationEscaped,false);await shot('15-final-door-closed');
    await press('KeyB');await press('KeyE');await until(s=>s.stationProgress.exitOne.open);await press('KeyB');
    await evaluate("document.getElementById('pause').style.visibility='hidden';__expQA.walk('z',-13.7);__cameraQA.render()");
    const expansion=await state();assert.equal(expansion.stationProgress.stationEscaped,true);assert.equal(expansion.zombies.length,1);await shot('16-ground-escape');
    const restored=await evaluate("__cameraQA.respawn();__cameraQA.render();({progress:__cameraQA.simulation.stationProgress,y:__cameraQA.simulation.player.y,quarter:__cameraQA.cameraRig.quarterTurn})");
    assert.equal(restored.progress.stationEscaped,true);assert.equal(restored.progress.exitOne.open,true);assert.equal(restored.y,8.3);assert.equal(restored.quarter,3);
    const debris=await evaluate(`(()=>{const q=window.__cameraQA;q.scene.updateMatrixWorld(true);return q.stationArchitecture.rubbleNodes.map(n=>{n.geometry.computeBoundingBox();const b=n.geometry.boundingBox.clone().applyMatrix4(n.matrixWorld);return{minZ:b.min.z,maxZ:b.max.z};});})()`);
    assert.ok(debris.every(b=>b.maxZ< -3.47&&b.minZ> -3.8),'every rotated debris mesh stays outside both walkable rooms');
    await evaluate("document.getElementById('pause').style.visibility='hidden'");
    const samples=[];
    for(const [name,x,z,y,surface,quarter] of [
      ['03-platform-0',22,-8,.3,'platform',0],['03-train-180',0,0,.3,'train',2],['04-lower-90',42.5,-13.5,.3,'lower-landing',1],
      ['05-escalator-90',42.5,-19.1,2.3,'escalator-up',1],['06-upper-180',42.5,-24.5,4.3,'landing',2],
      ['07-down-270',38.3,-19.1,2.3,'escalator-down',3]
    ]){
      const result=await evaluate(`(()=>{const q=window.__cameraQA,s=q.simulation;Object.assign(s.player,{x:${x},z:${z},y:${y},surface:'${surface}',grounded:true,moving:false,angle:Math.PI,cameraQuarterTurn:${quarter}});q.cameraRig.reset(s.player);q.render();return window.DEAD_SEOUL.snapshot();})()`);
      samples.push({name,camera:result.camera,player:result.player});await shot(name);
      assert.equal(result.camera.degrees,quarter*90);assert.equal(result.camera.fov,38);
    }
    const visibility=await evaluate(`(()=>{const q=window.__cameraQA;q.scene.updateMatrixWorld(true);const torso=q.student.root.position.clone();torso.y+=1;const p=torso.clone().project(q.camera);return{x:p.x,y:p.y,z:p.z};})()`);
    assert.ok(Math.abs(visibility.x)<.9&&Math.abs(visibility.y)<.9&&visibility.z<1,'player stays inside the lens');
    await evaluate("document.getElementById('pause').style.visibility='';window.__cameraQA.reset()");
    assert.equal((await state()).camera.degrees,0);
    await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:false});await delay(250);await shot('08-small-screen');
    assert.deepEqual(errors,[],'browser errors');assert.deepEqual(failed,[],'missing assets');
    await fs.writeFile(path.join(out,'verification.json'),JSON.stringify({passed:true,initial:initial.camera,moved:moved.camera,samples,route,expansion:expansion.stationProgress,restored,debris,errors,failed},null,2));
    console.log('PASS: real WebGL, four V angles, repeat/bag/pause blocking, tutorial, full camera-relative escalator round trip, external debris, B1 card/gate/shops, blocked exits, ground escape, checkpoint restore, no added zombies, reset and small viewport.');
  }finally{if(ws)ws.close();chrome.kill();await new Promise(r=>server.close(r));}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
