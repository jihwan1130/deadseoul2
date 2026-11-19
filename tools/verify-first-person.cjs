/* Actual game UI, WebGL signage, automatic exit film and title return.
 * Test-only simulation seeding is injected by the temporary local server. */
const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const http=require('node:http');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const out=path.resolve(__dirname,'../tmp/first-person-qa');
const escape=process.argv.includes('--escape');
async function main(){
  await fs.mkdir(out,{recursive:true});
  let previewServer,gamePort=8081;
  if(process.argv.includes('--tutorial')){
    const root=path.resolve(__dirname,'..'),mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'};
    previewServer=http.createServer(async(req,res)=>{
      try{
        const url=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
        if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
        res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
        if((process.argv.includes('--tutorial')||process.argv.includes('--survival-rules')||process.argv.includes('--horror')||process.argv.includes('--impact-fix'))&&url.pathname==='/game-3d.mjs'){
          const source=await fs.readFile(file,'utf8');res.end(source.replace('  const escapeTool=simulation.crowbarLocation;','  const escapeTool=simulation.crowbarLocation; window.__fpsSim=simulation;'));return;
        }
        if(url.pathname==='/game.js'){const source=await fs.readFile(file,'utf8');res.end(source.replace("legacy3D=createGame3D({canvas:$('screen3d')});",`legacy3D=createGame3D({canvas:$('screen3d'),expanded:${escape}});window.__fpsGame=legacy3D;`));return;}
        res.end(await fs.readFile(file));
      }catch{res.writeHead(404);res.end();}
    });
    await new Promise(resolve=>previewServer.listen(0,'127.0.0.1',resolve));gamePort=previewServer.address().port;
  }
  const port=process.argv.includes('--launch')?9246:9245;
  let chrome;
  if(process.argv.includes('--launch')){
    chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',[
      '--headless=new','--no-sandbox','--disable-gpu-sandbox','--disable-background-networking','--disable-extensions','--no-first-run',
      '--no-default-browser-check','--remote-debugging-port='+port,'--user-data-dir='+path.join(out,'chrome-clean'),
      '--use-angle=swiftshader','--enable-unsafe-swiftshader','about:blank'
    ],{windowsHide:true,stdio:'ignore'});
    for(let i=0;i<100;i++){try{await fetch('http://127.0.0.1:'+port+'/json/version',{signal:AbortSignal.timeout(500)});break;}catch{await delay(100);}}
  }
  const target=await(await fetch('http://127.0.0.1:'+port+'/json/new?http://127.0.0.1:'+gamePort+'/',{method:'PUT',signal:AbortSignal.timeout(10000)})).json();
  const ws=new WebSocket(target.webSocketDebuggerUrl),pending=new Map(),errors=[],failed=[],audioRequests=[];let seq=0;
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
  ws.onmessage=({data})=>{
    const msg=JSON.parse(data);
    if(msg.method==='Network.requestWillBeSent'&&/\.(mp3|wav|ogg)(\?|$)/i.test(msg.params.request.url))audioRequests.push(msg.params.request.url);
    if(msg.id){const p=pending.get(msg.id);pending.delete(msg.id);if(p){if(msg.error)p.reject(new Error(JSON.stringify(msg.error)));else p.resolve(msg.result);}}
    if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails);
    if(msg.method==='Runtime.consoleAPICalled'&&msg.params.type==='error')errors.push(msg.params.args.map(a=>a.value||a.description));
    if(msg.method==='Network.loadingFailed')failed.push(msg.params);
    if(msg.method==='Network.responseReceived'&&msg.params.response.status>=400&&!msg.params.response.url.endsWith('/favicon.ico'))failed.push(msg.params.response);
  };
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(new Error('CDP timeout: '+method));},method==='Page.captureScreenshot'?60000:15000);pending.set(id,{resolve:r=>{clearTimeout(timer);resolve(r);},reject:e=>{clearTimeout(timer);reject(e);}});ws.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
  const state=()=>evaluate('window.DEAD_SEOUL?.snapshot()');
  async function until(test,label,timeout=30000){const start=Date.now();while(Date.now()-start<timeout){const s=await state();if(test(s))return s;await delay(100);}throw new Error('Timed out: '+label+' '+JSON.stringify(await state()));}
  const screenshot=async name=>{const r=await send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(out,name+'.png'),Buffer.from(r.data,'base64'));};
  const key=(code,type='keyDown')=>send('Input.dispatchKeyEvent',{type,code,key:({KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d',KeyE:'e',KeyB:'b',KeyV:'v',KeyC:'c',KeyF:'f',Space:' ',Tab:'Tab',Enter:'Enter',ShiftLeft:'Shift'})[code]||code,windowsVirtualKeyCode:({KeyW:87,KeyA:65,KeyS:83,KeyD:68,KeyE:69,KeyB:66,KeyV:86,KeyC:67,KeyF:70,Space:32,Tab:9,Enter:13,ShiftLeft:16})[code]||0});
  const press=async code=>{await key(code);await key(code,'keyUp');};
  async function hold(code,test,label,timeout=90000){await key(code);try{return await until(test,label,timeout);}finally{await key(code,'keyUp');}}
  const aim=(yaw,pitch=0)=>evaluate(`(()=>{const f=DEAD_SEOUL.snapshot().firstPerson;__fpsGame.look((f.yaw-(${yaw}))/.0024,(f.pitch-(${pitch}))/.0024)})()`);
  try{
    await send('Runtime.enable');await send('Network.enable');await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
    await until(s=>s?.ready,'ready',60000);await screenshot('01-title-first-person-button');
    const boxes=await evaluate("['start','start-first-person','title-controls','title-settings'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return {id,y:r.y,bottom:r.bottom}})");
    for(let i=1;i<boxes.length;i++)assert.ok(boxes[i].y>boxes[i-1].bottom,'four menu buttons do not overlap');
    await evaluate("document.getElementById('start-first-person').click()");await until(s=>s.mode==='intro','first-person opening cinematic');await screenshot('update-opening-cinematic');await press('KeyB');
    if(escape){
      let v=await until(s=>s.mode==='game'&&s.chapter?.stage===1,'expanded first-person start');
      assert.equal(v.perspective,'first');assert.equal(v.chapter.durability,6);
      assert.equal(await evaluate('__fpsSim.chapter.difficulty'),'easy');
      assert.match(await evaluate("document.getElementById('chapter-message-text').textContent"),/대피 버스/);
      await press('Tab');
      assert.equal((await state()).uiPanel,null);
      assert.equal(await evaluate("document.querySelector('#inventory,#chapter-bag,#chapter-grab')"),null);

      await evaluate("__fpsGame.reset(3)");
      await until(s=>s.chapter.stage===2&&s.time>.22,'B2 ready');
      assert.match(await evaluate("document.getElementById('chapter-message-text').textContent"),/열린 셔터/);
      await evaluate("Object.assign(__fpsSim.player,{x:42.5,z:-11.62,y:.3,surface:'platform'})");
      await aim(Math.PI);
      await hold('KeyW',s=>s.player.z< -15.3,'walk under the raised shutter');
      assert.equal((await state()).player.hp,100);
      await screenshot('escape-00-open-shutter');

      await evaluate("(()=>{__fpsGame.reset(4);const s=__fpsSim;const guard=s.zombies.find(z=>!z.key&&z.section==='before-gate');Object.assign(guard,{x:s.player.x+.25,z:s.player.z,y:4.3});})()");
      await until(s=>s.mode==='over'&&s.player.hp===0&&s.death?.reason==='contact','fatal first contact');
      await until(s=>s.mode==='game'&&s.player.hp===100,'respawn from checkpoint');
      await evaluate("__fpsGame.reset(4)");
      await until(s=>s.checkpoint.id===4&&s.time>.22,'gate controls initialized');
      await aim(Math.PI);
      const begin=(await state()).player.z;
      await hold('KeyW',s=>s.player.z<begin-2,'walk through the open gate');
      await evaluate("Object.assign(__fpsSim.player,{x:16.5,z:-40.12,y:4.3,surface:'b1-public'})");
      await until(s=>s.interactionHint.includes('비상 해제함'),'A prompt');await press('KeyE');
      await until(s=>s.chapter.release==='A','unlock A');await screenshot('escape-01-b1-release');
      await evaluate("Object.assign(__fpsSim.player,{x:-15.5,z:-18.04,y:8.3,surface:'exit-one-landing'})");
      await until(s=>s.ending,'station film');
      await evaluate("(()=>{for(let i=0;i<650&&!(__fpsSim.chapter.stage===4);i++)__fpsSim.update(.05,new Set());})()");
      v=await until(s=>s.chapter.stage===4&&s.checkpoint.id===6&&!s.ending,'S4 with controls restored');
      const entry=v.player.z;await aim(Math.PI);await hold('KeyW',s=>s.player.z<entry-.9,'movement resumes on street');await aim(2.04);await screenshot('escape-02-street');
      await evaluate("__fpsGame.reset(8)");
      await until(s=>s.chapter.defense&&s.checkpoint.id===8&&s.time>1.15,'S5 event, checkpoint and transition fade');
      assert.match(await evaluate("document.getElementById('chapter-event-name').textContent"),/버스 문 개방까지/);
      await screenshot('escape-03-defense');
      await evaluate("(()=>{const s=__fpsSim;s.chapter.defense.ready=true;Object.assign(s.player,{x:195,z:-41.02,y:.3,surface:'evac-plaza'});})()");
      v=await until(s=>s.chapter.result?.ending==='A'&&s.chapter.result.elapsed>=s.chapter.result.duration,'ending evaluation and title',60000);
      assert.match(await evaluate("document.getElementById('chapter-result-name').textContent"),/혼자 탄 버스/);
      assert.equal(await evaluate("JSON.parse(localStorage.getItem('deadseoul.playtest')).at(-1).ending"),'A');
      await screenshot('escape-04-ending');
      assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
      console.log('PASS: expanded title and WebGL, easy default without an inventory, raised shutter traversal, fatal contact and respawn, keyboard gate and release, station film to S4 controls, S5 UI and bus result, local record.');return;
    }
    if(process.argv.includes('--aggro-only')){
      await until(s=>s.mode==='game'&&s.time>.3,'game ready');assert.equal((await state()).aggroEffect,false);
      // Recognition is real simulation state; hurt holds the actor still for visual checks.
      await evaluate(`(()=>{const s=__fpsSim;s.reset();const p=s.player;Object.assign(p,{x:-17,z:.2});s.interact();Object.assign(p,{x:-6,z:-1.3});s.interact();Object.assign(p,{x:6.1,z:0});s.update(.05,new Set());s.advanceDialogue();Object.assign(s.zombie,{x:9.5,z:0,hurt:100});s.drainEvents();})()`);
      await until(s=>s.chasing&&s.aggroEffect,'recognition cue');
      const settled=async target=>{for(let i=0;i<60;i++){const opacity=await evaluate("+getComputedStyle(document.getElementById('aggro-effect')).opacity");if(Math.abs(opacity-target)<.001)return;await delay(100);}throw new Error('Aggro transition did not settle at '+target);};
      await settled(1);
      const appearance=await evaluate(`(()=>{const e=document.getElementById('aggro-effect'),s=getComputedStyle(e),p=getComputedStyle(e,'::before');return {opacity:+s.opacity,pointerEvents:s.pointerEvents,background:p.backgroundImage,animation:p.animationName}})()`);
      assert.equal(appearance.opacity,1);assert.equal(appearance.pointerEvents,'none');assert.match(appearance.background,/radial-gradient/);assert.equal(appearance.animation,'aggro-pulse');
      await screenshot('aggro-01-first-person');
      await evaluate("__fpsGame.setPerspective('third')");await until(s=>s.perspective==='third'&&s.aggroEffect,'third-person cue');await screenshot('aggro-02-third-person');
      await press('KeyB');await until(s=>s.paused&&!s.aggroEffect,'pause clears cue');await press('KeyB');await until(s=>!s.paused&&s.aggroEffect,'resume cue');
      await press('Tab');await until(s=>s.uiPanel==='bag'&&!s.aggroEffect,'bag clears cue');await press('KeyB');await until(s=>!s.uiPanel&&s.aggroEffect,'close bag restores cue');
      await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
      assert.deepEqual(await evaluate("['::before','::after'].map(p=>getComputedStyle(document.getElementById('aggro-effect'),p).animationName)"),['none','none']);
      assert.equal((await state()).aggroEffect,true);await screenshot('aggro-03-reduced-motion');
      await send('Emulation.setEmulatedMedia',{features:[]});
      // Blacking out the carriage loses recognition without moving the zombie away.
      await evaluate("(()=>{const s=__fpsSim,k=new Set();Object.assign(s.player,{x:-8.6,z:0});s.zombie.hurt=0;for(let t=0;t<6;t+=.05)s.update(.05,k);Object.assign(s.player,{x:17.15,z:-1.3});s.zombie.hurt=100;s.interact();s.toggleFlashlight()})()");
      await until(s=>!s.chasing&&!s.aggroEffect,'lost recognition clears cue');
      await settled(0);
      // The last living pursuer dying clears the cue, and a new encounter retriggers it.
      await evaluate("__fpsSim.interact();__fpsSim.advanceDialogue()");await until(s=>s.chasing&&s.aggroEffect,'reacquired recognition');
      await evaluate("__fpsSim.zombie.hp=0");await until(s=>!s.chasing&&!s.aggroEffect,'dead zombie clears cue');
      await evaluate("Object.assign(__fpsSim.zombie,{hp:100,x:17.45,z:-1.3,stunLeft:0,leap:null,hurt:0,tutorialActive:true})");
      await until(s=>s.mode==='over'&&!s.aggroEffect,'silent fatal contact');
      assert.equal((await state()).audio.voice,undefined);assert.equal((await state()).audio.bite,undefined);
      await until(s=>s.mode==='game'&&s.tutorial.phase==='notice'&&!s.aggroEffect,'respawn clears cue');
      await press('KeyB');await evaluate("document.getElementById('back-title').click()");await until(s=>s.mode==='title'&&!s.aggroEffect,'title clears cue');
      assert.deepEqual(audioRequests,[],'no zombie or bite audio is requested');assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
      await fs.writeFile(path.join(out,'aggro-results.json'),JSON.stringify({passed:true,appearance,audioRequests,errors,failed},null,2));
      console.log('PASS: silent zombies and contact, recognition cue in both perspectives, pause/bag/blackout/death/respawn/title cleanup, reacquisition and reduced motion.');return;
    }
    if(process.argv.includes('--encounter-update')){
      await until(s=>s.mode==='game'&&s.time>.3,'FPS after opening');
      await evaluate(`(async()=>{const s=__fpsSim,k=new Set();const {NOTICE,FLASHLIGHT}=await import('/world-3d.mjs');Object.assign(s.player,NOTICE);s.interact();Object.assign(s.player,{x:FLASHLIGHT.x,z:-1.3});s.interact();Object.assign(s.player,{x:6.1,z:0});s.update(.02,k);s.advanceDialogue();s.player.x=-8.6;s.update(.02,k);s.drainEvents();})()`);
      let v=await state();assert.equal(v.switchWaypoint.kind,'switch');assert.ok(v.zombie.leaping);assert.ok(v.switchWaypoint.meters>0);await screenshot('update-light-arrow-after-leap');
      await evaluate(`(async()=>{const s=__fpsSim,k=new Set();const {TRAIN_SWITCH,PRY_DURATION}=await import('/world-3d.mjs');const {BLACKOUT_SEARCH}=await import('/train-tutorial.mjs');for(let t=0;t<6;t+=.05)s.update(.05,k);Object.assign(s.player,{x:TRAIN_SWITCH.x,z:-1.3});s.interact();s.toggleFlashlight();for(let t=0;t<BLACKOUT_SEARCH.duration+.2;t+=.05)s.update(.05,k);Object.assign(s.player,{x:s.crowbarLocation.x,z:-1.3});s.interact();Object.assign(s.player,{x:12,z:-2.63});s.interact();for(let t=0;t<PRY_DURATION+.1;t+=.05)s.update(.05,k);Object.assign(s.player,{x:43.6,z:-30.25,y:4.3,surface:'b1-paid'});})()`);
      await press('KeyE');await until(s=>s.inventory.transitCard===1,'separate card pickup');assert.equal((await state()).player.hidden,null);await aim(Math.PI,-.3);await screenshot('update-card-opposite-locker');
      await evaluate("Object.assign(__fpsSim.player,{x:41.2,z:-33,y:4.3})");await press('KeyE');await until(s=>s.stationProgress.ticketGate.open,'gate');
      await evaluate("Object.assign(__fpsSim.player,{x:32.4,z:-26.95,y:4.3});const z=__fpsSim.zombies.find(z=>z.type==='teen'&&z.section==='before-gate');Object.assign(z,{x:33,z:-26.95,hurt:0,hasSeenPlayer:true,alerted:true})");
      await press('KeyE');await until(s=>s.player.hiding?.progress===1,'wardrobe interior');assert.ok(!/\d/.test((await state()).interactionHint));await screenshot('update-wardrobe-patrol');
      await until(s=>s.player.hiding?.safe,'3.5 second concealment');await press('KeyE');await until(s=>!s.player.hidden,'safe exit');assert.equal((await state()).player.hp,100);
      await evaluate("Object.assign(__fpsSim.player,{x:9.5,z:-44.6,y:4.3})");await aim(Math.PI);await screenshot('update-shop-guards');
      v=await state();assert.ok(v.zombies.filter(z=>z.shopId).every(z=>!z.shopTriggered));
      await evaluate("Object.assign(__fpsSim.player,{x:9.5,z:-46.2,y:4.3})");await until(s=>s.zombies.some(z=>z.shopId==='bakery'&&z.shopTriggered),'shop entry wakes guard');
      await evaluate("Object.assign(__fpsSim.player,{x:40.4,z:-57.8,y:7.3,surface:'exit-three-landing'})");await until(s=>s.alarm?.elapsed>.5,'audible alarm before attack');assert.equal((await state()).player.hp,100);await screenshot('update-exit-alarm');
      await until(s=>s.alarm?.elapsed>3.5&&s.player.hp>0,'horde climbs stairs');await screenshot('update-alarm-horde');
      await until(s=>s.death?.reason==='fake-exit','horde attack',30000);assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
      console.log('PASS: FPS opening, immediate light arrow, separate card, wardrobe patrol with no timer, shop guards and alarm horde attack.');return;
    }
    let s=await until(s=>s.mode==='game'&&s.time>1.8,'first-person wake-up');
    assert.equal(s.perspective,'first');assert.equal(s.camera.mode,'first-person');assert.equal(s.firstPerson.avatarVisible,false);
    assert.equal(s.switchWaypoint,null,'no initial location arrow');assert.equal(s.itemMarkers,0);
    assert.ok(Math.hypot(s.camera.x-s.player.x,s.camera.z-s.player.z)<.001);await screenshot('02-first-person-wakeup');
    const initialX=s.player.x;await hold('KeyW',s=>s.player.x>initialX+.6,'look-relative WASD');
    const yaw=s.firstPerson.yaw;
    if(await evaluate("document.pointerLockElement===document.getElementById('screen3d')")){
      await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:630,y:350});await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:700,y:320});
    }else{
      await send('Input.dispatchMouseEvent',{type:'mousePressed',x:630,y:350,button:'left',buttons:1,clickCount:1});
      await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:700,y:320,button:'left',buttons:1});
      await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:700,y:320,button:'left',buttons:0,clickCount:1});
    }
    await until(s=>Math.abs(s.firstPerson.yaw-yaw)>.05,'mouse look');
    await press('KeyV');assert.equal((await state()).camera.mode,'first-person','V never switches to a side camera');
    await press('Tab');assert.equal((await state()).uiPanel,null);assert.equal(await evaluate("document.getElementById('inventory')"),null);
    await press('KeyB');assert.equal((await state()).paused,true);assert.equal(await evaluate('document.pointerLockElement===null'),true);
    const menuYaw=(await state()).firstPerson.yaw;await evaluate("dispatchEvent(new MouseEvent('mousemove',{movementX:120,movementY:30}))");assert.equal((await state()).firstPerson.yaw,menuYaw);
    await press('KeyB');assert.equal((await state()).paused,false);
    await aim(Math.PI/2);
    await evaluate("Object.assign(__fpsSim.player,{x:-9.31,z:0})");await hold('KeyW',s=>s.switchWaypoint?.kind==='notice','notice hint only at exit boundary');
    await evaluate("Object.assign(__fpsSim.player,{x:-17,z:.2})");await press('KeyE');await until(s=>s.uiPanel==='notice','first-person notice');await press('Space');
    await until(s=>s.switchWaypoint===null,'no automatic flashlight arrow');
    await evaluate("Object.assign(__fpsSim.player,{x:4.29,z:0})");await hold('KeyW',s=>s.switchWaypoint?.kind==='flashlight','flashlight hint only at exit boundary');
    await evaluate("Object.assign(__fpsSim.player,{x:-6,z:-1.3})");await press('KeyE');await until(s=>s.player.hasFlashlight,'first-person flashlight');
    await screenshot('03-first-person-flashlight');s=await state();assert.equal(s.firstPerson.equipment.flashlight,false);assert.equal(s.firstPerson.equipment.hands,0);assert.ok(s.flashlight.intensity>0,'beam remains on without hands or torch');
    await press('KeyC');await until(s=>s.camera.y-s.player.y<1.13,'crouch eye height');await press('KeyC');
    // Advance authored encounter and blackout beats; keep the real tutorial.
    await evaluate(`(async()=>{const s=__fpsSim,p=s.player,k=new Set();const {TRAIN_SWITCH,PRY_DURATION}=await import('/world-3d.mjs');const {BLACKOUT_SEARCH}=await import('/train-tutorial.mjs');
      Object.assign(p,{x:6.1,z:0});s.update(.02,k);s.advanceDialogue();p.x=-8.6;s.update(.02,k);
      Object.assign(p,{x:TRAIN_SWITCH.x,z:-1.3});s.interact();s.toggleFlashlight();for(let t=0;t<BLACKOUT_SEARCH.duration+.2;t+=.05)s.update(.05,k);
      s.toggleFlashlight();Object.assign(p,{x:6.1,z:0});s.update(.02,k);Object.assign(p,{x:14,z:-1.3});
    })()`);
    await press('KeyC');await until(s=>s.camera.y-s.player.y<1.1,'crouch to inspect under bench');await aim(Math.PI,-.65);
    assert.equal((await state()).crowbar.pickupVisible,true);await screenshot('update-01-crowbar-under-seat');
    await press('KeyE');await until(s=>s.inventory.crowbar===1&&!s.crowbar.pickupVisible,'real crowbar disappears on pickup');await press('KeyC');
    await press('Space');s=await state();assert.equal(s.player.jumpPrep,0);
    await evaluate("Object.assign(__fpsSim.player,{x:12,z:-2.63})");await aim(Math.PI);await press('KeyE');await until(s=>s.player.prying,'first-person door prying');
    await screenshot('04-first-person-door-tools');assert.equal((await state()).firstPerson.equipment.crowbar,true);
    assert.equal((await state()).crowbar.pryVisible,false,'only the first-person tool is drawn at the door');
    if(process.argv.includes('--hiding-update')){
      await until(s=>s.progress.escaped,'door opens');
      await evaluate("__fpsSim.zombies.forEach(z=>Object.assign(z,{hurt:100,hasSeenPlayer:false,alerted:false,angle:-Math.PI/2}));Object.assign(__fpsSim.player,{x:0,z:-10.35,y:.3,surface:'platform',crouchHeld:true,noiseTime:0})");
      await until(s=>s.tutorial.dialogue?.text.includes('분위기'),'station arrival thought');await press('Space');
      await press('KeyE');await until(s=>s.player.hiding?.progress===1,'unnoticed cabinet entry');s=await state();assert.equal(s.player.hiding.wasChased,false);
      await press('KeyE');s=await until(s=>!s.player.hidden,'quick unnoticed exit');assert.equal(s.player.hp,100);
      await evaluate("Object.assign(__fpsSim.zombies.find(z=>z.section==='before-gate'),{x:0,z:-8,hurt:100,hasSeenPlayer:true,alerted:true})");
      await press('KeyE');await until(s=>s.player.hiding?.progress===1&&s.camera.shot==='wardrobe-interior','wardrobe interior view');
      s=await state();assert.equal(s.player.z,-11.45);assert.equal(s.player.hiding.wasChased,true);assert.ok(s.camera.y-s.player.y>1.45&&s.camera.y-s.player.y<1.52);await screenshot('update-02-hiding-slit');
      await until(s=>s.player.hiding?.safe,'3.5 seconds hidden');s=await state();assert.ok(s.zombies.some(z=>z.hideSearch==='return'||z.withdrawn));
      await press('KeyE');s=await until(s=>!s.player.hidden,'safe exit');assert.equal(s.player.hp,100);
      await evaluate("Object.assign(__fpsSim.player,{x:43.6,z:-30.25,y:4.3,surface:'b1-paid'})");await press('KeyE');await until(s=>s.inventory.transitCard===1,'card pickup');
      await evaluate("Object.assign(__fpsSim.zombies.find(z=>z.section==='before-gate'),{x:34,y:4.3,z:-29,hurt:100,withdrawn:false,hasSeenPlayer:true,alerted:true})");
      await evaluate("Object.assign(__fpsSim.player,{x:32.4,z:-26.95,y:4.3})");await press('KeyE');await until(s=>s.player.hiding?.progress===1,'card locker entry');assert.equal((await state()).player.hiding.wasChased,true);
      await evaluate("Object.assign(__fpsSim.zombies.find(z=>z.section==='before-gate'),{x:32.4,y:4.3,z:-26.95,hurt:100})");await screenshot('update-03-card-locker-slit');
      await until(s=>s.player.hiding?.safe,'card locker 3.5 seconds');await press('KeyE');await until(s=>!s.player.hidden,'card locker safe exit');
      await evaluate("Object.assign(__fpsSim.player,{x:41.2,z:-33,y:4.3})");await press('KeyE');await until(s=>s.stationProgress.ticketGate.open,'gate opens');await aim(Math.PI);await hold('KeyW',s=>s.player.z< -34.5,'pass gate');await until(s=>s.tutorial.dialogue?.text==='이제 역사 밖으로 나가보자.','exit station thought');
      assert.equal(await evaluate("document.getElementById('hud').textContent.includes('경계선')"),false);
      await evaluate("Object.assign(__fpsSim.player,{x:41.2,z:-32,y:4.3})");await until(s=>s.player.x===41.2,'leave lobby trigger');
      await evaluate("Object.assign(__fpsSim.player,{x:32.4,z:-26.95,y:4.3})");await until(s=>s.zombies.some(z=>z.section==='before-gate'&&!z.withdrawn),'cross dead line again');
      await press('KeyE');await until(s=>!!s.player.hidden,'hide again');await press('KeyE');
      await until(s=>s.mode==='over'&&s.death?.reason==='early-hide-exit','leaving early is fatal');await screenshot('update-04-too-early');
      assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
      await fs.writeFile(path.join(out,'hiding-update-results.json'),JSON.stringify({passed:true,checks:['no initial arrows','boundary-triggered hints','real under-seat crowbar','Space without jump','wardrobe interior','unnoticed exit safe','arrival and gate thoughts','3.5s enemy retreat','card locker','deadline reactivation','early exit death'],errors,failed},null,2));
      console.log('PASS: real under-seat crowbar, conditional arrows, no jump, physical cabinet entry/slit, 3.5s retreat, card locker and fatal early exit.');return;
    }
    if(process.argv.includes('--station-rules')){
      await until(s=>s.progress.escaped,'door opens');
      await evaluate("__fpsSim.zombies.forEach(z=>{z.hp=0;z.corpseRemoved=true});Object.assign(__fpsSim.player,{x:0,z:-10.35,y:.3,surface:'platform'})");
      await until(s=>s.section==='before-gate','B2 section');await press('KeyE');await until(s=>!!s.player.hidden,'hide in box');
      await screenshot('rules-01-hiding');await press('KeyE');await until(s=>!s.player.hidden,'leave box');
      await evaluate("Object.assign(__fpsSim.player,{x:43.6,z:-30.25,y:4.3,surface:'b1-paid'})");await press('KeyE');await until(s=>s.inventory.transitCard===1,'unique card');
      await evaluate("Object.assign(__fpsSim.player,{x:41.2,z:-33,y:4.3})");await press('KeyE');await until(s=>s.stationProgress.ticketGate.open,'tag card');
      assert.equal((await state()).itemMarkers,0);assert.deepEqual((await state()).recipes,[]);
      await evaluate("Object.assign(__fpsSim.player,{x:-27.7,z:-46.2,y:7.3,surface:'exit-two-landing'})");
      await until(s=>s.mode==='over'&&s.death?.reason==='fake-exit','fatal fake exit');
      assert.equal(await evaluate("document.getElementById('death-return').textContent.includes('개찰구 앞')"),true);
      await screenshot('rules-02-fake-exit');await evaluate("document.getElementById('retry').click()");
      s=await until(s=>s.mode==='game'&&s.checkpoint.respawns>0,'gate-front respawn');assert.equal(s.player.x,41.2);assert.ok(Math.abs(s.player.z+32.7)<.01);
      await screenshot('rules-03-gate-respawn');assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
      await press('KeyB');await evaluate("document.getElementById('back-title').click()");await until(s=>s.mode==='title','return to title');
      assert.equal(await evaluate("document.getElementById('start-first-person').textContent"),'1인칭 모드');
      await evaluate("document.getElementById('start').click()");await until(s=>s.mode==='intro','default third-person intro');await press('KeyB');
      s=await until(s=>s.mode==='game'&&s.time>1,'third-person mode');assert.equal(s.perspective,'third');assert.equal(s.camera.mode,'third-person');await screenshot('rules-04-third-person-mode');
      await press('KeyB');await evaluate("document.getElementById('back-title').click()");await until(s=>s.mode==='title','return from third-person');
      await evaluate("document.getElementById('start-first-person').click()");await until(s=>s.mode==='intro','first-person opening cinematic');await screenshot('update-opening-cinematic');await press('KeyB');s=await until(s=>s.mode==='game'&&s.time>1,'first-person menu remains available');assert.equal(s.perspective,'first');
      await fs.writeFile(path.join(out,'station-rules-results.json'),JSON.stringify({passed:true,checks:['notice arrow','flashlight arrow','zero item rings','no FPS hands or torch','working flashlight beam','hiding toggle','card gate','fake-exit UI death','gate-front respawn'],errors,failed},null,2));
      console.log('PASS: actual WebGL arrows, no hands/torch or item rings, beam, hiding, card, fake-exit death UI and gate-front respawn.');return;
    }
    if(process.argv.includes('--tools-only')){assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);console.log('PASS: first-person controls, panels, flashlight and single door tool.');return;}
    await until(s=>s.progress.escaped,'door opens',30000);
    await key('ShiftLeft');await hold('KeyW',s=>s.player.z<=-7.8,'leave train');
    assert.equal((await state()).zombie.dormant,true);assert.equal((await state()).zombies[0].visible,false);
    await hold('KeyD',s=>s.player.x>=42.5,'B2 corridor');await screenshot('05-first-person-station');
    await hold('KeyW',s=>s.player.z<=-27,'escalator ascent');
    s=await state();assert.ok(s.player.y>4.2);assert.ok(s.camera.y>s.player.y+1.5);await screenshot('06-first-person-B1');
    await hold('KeyD',s=>s.player.x>=43.5,'card on opposite side');await hold('KeyW',s=>s.player.z<=-30.25,'approach card');await press('KeyE');await until(s=>s.stationProgress.hasCard,'card');
    await hold('KeyA',s=>s.player.x<=41.2,'card reader');await hold('KeyW',s=>s.player.z<=-33.3,'approach gate');await press('KeyE');
    await until(s=>s.stationProgress.ticketGate.open,'card gate');await hold('KeyW',s=>s.player.z<=-42.1,'B1 public aisle');
    await hold('KeyA',s=>s.player.x<=-15.5,'find exit one');await aim(0);await hold('KeyW',s=>!!s.ending,'walk up final stairs');await key('ShiftLeft','keyUp');
    s=await until(s=>s.ending?.elapsed>=1.4,'same ending camera',60000);assert.equal(s.camera.mode,'cinematic');assert.equal(s.firstPerson.viewModel,false);assert.equal(s.firstPerson.avatarVisible,true);
    assert.ok(Math.abs(s.camera.x-s.ending.camera.position.x)<.001);assert.equal(await evaluate('document.pointerLockElement===null'),true);await screenshot('07-shared-ending');
    await until(s=>s.ending?.elapsed>=24,'shared zombie gather',90000);await screenshot('08-shared-ending-gather');
    await until(s=>s.ending?.complete,'ending complete',60000);assert.match(await evaluate("document.getElementById('ending-finish').textContent"),/EARLY ACCESS 종료/);
    await evaluate("document.getElementById('ending-title').click()");await until(s=>s.mode==='title','title');
    await evaluate("document.getElementById('start-first-person').click()");await until(s=>s.mode==='intro','first-person opening cinematic');await screenshot('update-opening-cinematic');await press('KeyB');await until(s=>s.mode==='game'&&s.time>1,'FPS restart');
    await evaluate("Object.assign(__fpsSim.zombie,{x:__fpsSim.player.x+.3,z:__fpsSim.player.z,tutorialActive:true,hp:100,leap:null,stunLeft:0,wakeDelay:0})");
    await until(s=>s.mode==='over','FPS death');assert.equal((await state()).camera.mode,'first-person');
    await until(s=>s.mode==='game'&&s.player.hp===100,'FPS automatic respawn',30000);assert.equal((await state()).perspective,'first');
    await press('KeyB');await evaluate("document.getElementById('back-title').click()");await until(s=>s.mode==='title','back to title');
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});await delay(200);await screenshot('09-mobile-title');
    assert.equal(await evaluate("document.getElementById('title-settings').getBoundingClientRect().bottom<innerHeight"),true);
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
    await evaluate("document.getElementById('start').click()");await until(s=>s.mode==='intro','ordinary start retains intro');await press('KeyB');
    await until(s=>s.mode==='game'&&s.time>1,'ordinary game');assert.equal((await state()).perspective,'third');assert.equal((await state()).camera.mode,'third-person');
    assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
    await fs.writeFile(path.join(out,'results.json'),JSON.stringify({passed:true,checks:['title menu','mouse look','WASD','pointer lock and panels','flashlight','crouch','door tools','complete B2-B1-exit route','same ending','FPS respawn','ordinary mode'],errors,failed},null,2));
    console.log(JSON.stringify({passed:true,screenshots:out,errors,failed}));
  }catch(error){await screenshot('failure').catch(()=>{});await fs.writeFile(path.join(out,'failure.json'),JSON.stringify({message:error.message,state:await state().catch(()=>null),errors,failed},null,2));throw error;}
  finally{ws.close();await fetch('http://127.0.0.1:'+port+'/json/close/'+target.id,{signal:AbortSignal.timeout(5000)}).catch(()=>{});if(chrome)chrome.kill();if(previewServer)await new Promise(resolve=>previewServer.close(resolve));}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
