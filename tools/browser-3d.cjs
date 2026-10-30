/* Real Chrome/WebGL verification through the local DevTools protocol.
 * Start a local server and a dedicated headless Chrome with port 9225 first. */
const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const out=path.resolve(__dirname,'../tmp/3d-qa-v04');
const readPNG=require('./png-read.cjs');
async function main(){
  await fs.mkdir(out,{recursive:true});
  const port=process.argv.includes('--launch')?9226:9225;
  let chrome;
  if(process.argv.includes('--launch')){
    chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',[
      '--headless=new','--no-sandbox','--disable-gpu-sandbox','--disable-background-networking','--disable-extensions','--no-first-run',
      '--no-default-browser-check','--remote-debugging-port='+port,'--user-data-dir='+path.join(out,'chrome-clean'),
      '--use-angle=swiftshader','--enable-unsafe-swiftshader','about:blank'
    ],{windowsHide:true,stdio:'ignore'});
    for(let i=0;i<100;i++){try{await fetch('http://127.0.0.1:'+port+'/json/version',{signal:AbortSignal.timeout(500)});break;}catch{await delay(100);}}
  }
  const target=await(await fetch('http://127.0.0.1:'+port+'/json/new?http://127.0.0.1:8081/',{method:'PUT',signal:AbortSignal.timeout(10000)})).json();
  const ws=new WebSocket(target.webSocketDebuggerUrl),pending=new Map(),errors=[],failed=[];let seq=0;
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
  ws.onmessage=({data})=>{
    const msg=JSON.parse(data);
    if(msg.id){const p=pending.get(msg.id);pending.delete(msg.id);if(p){if(msg.error)p.reject(new Error(JSON.stringify(msg.error)));else p.resolve(msg.result);}}
    if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails);
    if(msg.method==='Runtime.consoleAPICalled'&&msg.params.type==='error')errors.push(msg.params.args.map(a=>a.value||a.description));
    if(msg.method==='Network.loadingFailed')failed.push(msg.params);
  };
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(new Error('CDP timeout: '+method));},15000);pending.set(id,{resolve:r=>{clearTimeout(timer);resolve(r);},reject:e=>{clearTimeout(timer);reject(e);}});ws.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
  const state=()=>evaluate('window.DEAD_SEOUL?.snapshot()');
  async function until(test,label,timeout=30000){const start=Date.now();while(Date.now()-start<timeout){const s=await state();if(test(s))return s;await delay(100);}throw new Error('Timed out: '+label+' '+JSON.stringify(await state()));}
  const screenshot=async name=>{const r=await send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(out,name+'.png'),Buffer.from(r.data,'base64'));};
  const key=(code,type='keyDown')=>send('Input.dispatchKeyEvent',{type,code,key:({KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d',KeyE:'e',Space:' ',KeyQ:'q',Tab:'Tab',Escape:'Escape',ShiftLeft:'Shift'})[code]||code,windowsVirtualKeyCode:({KeyW:87,KeyA:65,KeyS:83,KeyD:68,KeyE:69,Space:32,KeyQ:81,Tab:9,Escape:27,ShiftLeft:16})[code]||0});
  const hold=async(code,test,label)=>{await key(code);try{return await until(test,label);}finally{await key(code,'keyUp');}};
  try{
    await send('Runtime.enable');await send('Network.enable');await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
    await until(s=>s?.ready,'game loading');
    const initial=await state();assert.equal(initial.mode,'title');assert.equal(initial.renderer,'3d');
    await screenshot('00-title');const titleBefore=await state();await delay(1400);const titleAfter=await state();
    assert.ok(titleAfter.presentation.frames>titleBefore.presentation.frames+5,'title actually advances sprite animation frames');
    await screenshot('00-title-motion');
    const still=readPNG(path.join(out,'00-title.png')),motion=readPNG(path.join(out,'00-title-motion.png'));let changed=0;
    for(let i=0;i<still.data.length;i+=4)if(Math.abs(still.data[i]-motion.data[i])+Math.abs(still.data[i+1]-motion.data[i+1])+Math.abs(still.data[i+2]-motion.data[i+2])>6)changed++;
    assert.ok(changed>150,'smoke and birds alter visible title pixels');
    await evaluate("document.getElementById('title-settings').click()");assert.equal((await state()).presentation.dialog,'settings');
    await screenshot('00-settings');await evaluate("document.getElementById('setting-motion').click()");
    const frozen=(await state()).presentation.frames;await delay(500);assert.equal((await state()).presentation.frames,frozen,'motion setting freezes the cinemagraph');
    await evaluate("document.getElementById('setting-motion').click()");
    await key('Escape');await key('Escape','keyUp');assert.equal((await state()).mode,'title');
    await evaluate("document.getElementById('title-controls').click()");await screenshot('00-controls');
    await key('Escape');await key('Escape','keyUp');assert.equal((await state()).presentation.dialog,null);
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});await delay(150);await screenshot('00-title-mobile');
    assert.equal(await evaluate("(()=>{const b=document.getElementById('title-settings').getBoundingClientRect();return b.bottom<innerHeight-20&&b.right<innerWidth;})()"),true,'mobile title menu fits in the viewport');
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});await delay(100);
    if(process.argv.includes('--ui-only')){assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);await fs.writeFile(path.join(out,'ui-results.json'),JSON.stringify({passed:true,changedPixels:changed,titleBefore:titleBefore.presentation,titleAfter:titleAfter.presentation,errors,failed},null,2));console.log('PASS: illustrated title, sprite motion, motion setting, dialogs, keyboard handling and mobile layout.');return;}
    await evaluate("document.getElementById('start').click()");
    await until(s=>s.mode==='intro'&&s.introTime>.3,'original cinematic');
    assert.equal(await evaluate("document.getElementById('screen3d').classList.contains('hidden')"),true);
    await screenshot('01-original-intro');
    await evaluate("document.getElementById('skip').click()");
    await until(s=>s.mode==='game'&&s.time>2.2,'3D fade in');
    assert.equal(await evaluate("document.getElementById('screen').classList.contains('hidden')"),true);
    assert.equal(await evaluate("document.getElementById('screen3d').classList.contains('hidden')"),false);
    await screenshot('02-train');
    const train=await state();assert.ok(train.rendering.triangles>1000);assert.equal(train.rendering.camera,'orthographic');
    if(process.argv.includes('--expansion')){
      const evidence={};
      const travel=async(code,predicate,label)=>hold(code,predicate,label);
      const press=async code=>{await key(code);await key(code,'keyUp');};
      const interact=()=>press('KeyE');
      const sprint=async(code,predicate,label)=>{await key('ShiftLeft');try{return await travel(code,predicate,label);}finally{await key('ShiftLeft','keyUp');}};
      const bagClick=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
      await press('Tab');await screenshot('expansion-00-empty-bag');
      if(process.argv.includes('--inventory-ui')){
        assert.equal(await evaluate("document.getElementById('bag-heading').textContent"),'짙은 갈색 가방');
        assert.equal(await evaluate("document.getElementById('inventory').textContent.includes('??')"),false);
        await bagClick('#bag-craft-tab');await screenshot('expansion-ui-recipes');
        await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});await delay(200);
        assert.equal(await evaluate("(()=>{const r=document.getElementById('inventory').getBoundingClientRect();return r.x>=0&&r.right<=innerWidth&&r.y>=0&&r.bottom<=innerHeight;})()"),true);
        await screenshot('expansion-ui-mobile');assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
        console.log('PASS: corrected Korean bag labels, recipe layout and mobile containment; no browser errors.');return;
      }
      await bagClick('#bag-craft-tab');
      assert.equal(await evaluate("[...document.querySelectorAll('[data-craft-item]')].every(b=>b.disabled)"),true);
      assert.equal(await evaluate("document.querySelectorAll('[data-craft-item]').length"),3);
      await press('Tab');await interact();assert.equal((await state()).inventory.crowbar,1);
      await sprint('KeyD',s=>s.player.x>=-.08,'walk to central door');
      await travel('KeyW',s=>s.player.z< -2.1,'approach central door');await interact();
      await until(s=>s.doors.find(d=>d.x===0).locked===false,'open central door');
      await sprint('KeyW',s=>s.player.z< -20.3,'climb stairs into new hall');
      assert.ok((await state()).player.y>2.7);await screenshot('expansion-01-concourse');
      await sprint('KeyA',s=>s.player.x< -7.9,'reach first abandoned bag');await interact();
      assert.ok((await state()).inventory.wood>=1);
      await sprint('KeyA',s=>s.player.x< -22.9,'find store entrance');
      await travel('KeyW',s=>s.player.z< -26.04,'enter store through doorway');
      await sprint('KeyD',s=>s.player.x> -16.1,'approach checkout from front');await interact();
      assert.ok((await state()).inventory.tape>=2);assert.ok((await state()).inventory.knife>=1);
      await travel('KeyA',s=>s.player.x< -18.1,'walk around the checkout counter');
      await travel('KeyW',s=>s.player.z< -29.7,'approach store aisle');
      await travel('KeyA',s=>s.player.x< -17.95,'reach chocolate shelf');await interact();
      assert.ok((await state()).inventory.chocolate>=3);await screenshot('expansion-02-store');
      const stock=(await state()).inventory.chocolate;await interact();assert.equal((await state()).inventory.chocolate,stock);
      await travel('KeyD',s=>s.player.x> -15.9,'walk around aisle');
      await travel('KeyW',s=>s.player.z< -34.65,'approach rear aisle');
      await sprint('KeyA',s=>s.player.x< -25.9,'reach ramen shelf');await interact();assert.ok((await state()).inventory.ramen>=3);
      await sprint('KeyD',s=>s.player.x> -15.9,'return to shop side aisle');
      await sprint('KeyS',s=>s.player.z> -29.8,'return to front aisle');
      await sprint('KeyA',s=>s.player.x< -22.9,'align with shop doorway');
      await travel('KeyS',s=>s.player.z> -23.9,'leave store');
      await travel('KeyS',s=>s.player.z> -22.2,'follow hall tactile route');
      await sprint('KeyD',s=>s.player.x>6.95,'reach bag with iron');await interact();assert.ok((await state()).inventory.iron>=1);
      await press('Tab');await bagClick('#bag-items-tab');
      await screenshot('expansion-03-inventory');
      assert.ok(await evaluate("document.querySelector('[data-use-item=chocolate]')!==null"));
      const foodBefore=(await state()).inventory.chocolate;
      await bagClick('[data-use-item=chocolate]');assert.equal((await state()).inventory.chocolate,foodBefore-1);
      const before=(await state()).inventory;
      await bagClick('#bag-craft-tab');assert.equal(await evaluate("document.querySelector('[data-craft-item=scrapSpear]').disabled"),false);
      await screenshot('expansion-04-recipe-ready');await bagClick('[data-craft-item=scrapSpear]');
      const crafted=await state();assert.equal(crafted.inventory.scrapSpear,1);assert.equal(crafted.inventory.tape,before.tape-2);assert.equal(crafted.inventory.wood,before.wood-1);
      await screenshot('expansion-05-crafted');await bagClick('#bag-items-tab');await bagClick('[data-use-item=scrapSpear]');
      assert.equal((await state()).player.weapon,'scrapSpear');
      await press('Tab');await press('KeyQ');await delay(350);await screenshot('expansion-06-spear');
      await delay(800);await press('Tab');
      await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});await delay(200);
      assert.equal(await evaluate("(()=>{const r=document.getElementById('inventory').getBoundingClientRect();return r.x>=0&&r.right<=innerWidth&&r.y>=0&&r.bottom<=innerHeight;})()"),true,'mobile bag fits');
      await screenshot('expansion-07-mobile-bag');
      await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
      await press('Tab');await press('Escape');await evaluate("document.getElementById('retry').click()");
      assert.deepEqual((await state()).inventory,{});assert.equal((await state()).player.weapon,null);
      assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
      Object.assign(evidence,{passed:true,crafted:crafted.inventory,station:crafted.station,rendering:crafted.rendering,errors,failed});
      await fs.writeFile(path.join(out,'expansion-results.json'),JSON.stringify(evidence,null,2));
      console.log('PASS: actual keyboard route train → stairs → hall → shop, loot/food, bag recipe controls/material deduction, spear equip/attack, mobile bag and reset; no browser errors.');return;
    }
    if(process.argv.includes('--art')){
      await key('KeyE');await key('KeyE','keyUp');await until(s=>s.crowbar.heldVisible,'equip for motion check');
      const poses=[];
      const freezeAt=async(threshold,start=false)=>evaluate(`new Promise((resolve,reject)=>{
        const press=code=>{dispatchEvent(new KeyboardEvent('keydown',{code}));dispatchEvent(new KeyboardEvent('keyup',{code}));};
        if(window.DEAD_SEOUL.snapshot().paused)press('Escape');if(${start})press('KeyQ');
        function sample(){const s=window.DEAD_SEOUL.snapshot();if(s.player.attack>0&&s.player.attack<=${threshold}){press('Escape');resolve(true);}else if(s.player.attack===0)reject(new Error('Attack ended before sample'));else requestAnimationFrame(sample);}requestAnimationFrame(sample);
      })`);
      const capturePose=async(name)=>{
        if(!(await state()).paused){await key('Escape');await key('Escape','keyUp');}
        await evaluate("document.getElementById('pause').style.visibility='hidden'");
        const s=await state();await screenshot(name);poses.push(s);
        assert.ok(s.crowbar.handErrors.every(e=>e<.025),'both wrists reach the handle');
        const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
        assert.ok(distance(s.crowbar.hands[1],s.crowbar.grip)<.07,'right hand holds the end grip');
        assert.ok(distance(s.crowbar.hands[0],s.crowbar.grip)<.15,'supporting hand stays next to the primary hand');
        await evaluate("document.getElementById('pause').style.visibility=''");
        return s;
      };
      await capturePose('art-01-ready');
      await freezeAt(.51,true);
      const wind=await capturePose('art-02-right-windup');
      await freezeAt(.32);
      const contact=await capturePose('art-03-horizontal-contact');
      await freezeAt(.18);
      const follow=await capturePose('art-04-left-followthrough');
      assert.ok(wind.crowbar.pose.axis.x>.6&&follow.crowbar.pose.axis.x<-.6,'actual weapon crosses the body laterally');
      assert.ok(contact.crowbar.pose.axis.y<.12,'actual contact is horizontal');
      await key('Escape');await key('Escape','keyUp');await until(s=>s.player.attack===0,'finish first swing');const finishTime=(await state()).time;await until(s=>s.time>finishTime+.3,'recovery');
      await freezeAt(.51,true);
      const reverse=await capturePose('art-05-left-windup');assert.ok(reverse.crowbar.pose.axis.x<-.6,'next swing starts from the other side');
      await key('Escape');await key('Escape','keyUp');await until(s=>s.player.attack===0,'finish reverse swing');
      const samples=await evaluate("new Promise(resolve=>{const samples=[];function sample(){const s=window.DEAD_SEOUL.snapshot();samples.push({time:s.time,sources:s.lighting.sources});if(samples.length>=55)resolve(samples);else requestAnimationFrame(sample);}requestAnimationFrame(sample);})");
      assert.equal(train.lighting.shadowType,'PCFSoft');assert.equal(train.lighting.shadowLights,3);
      assert.ok(train.lighting.sources.filter(l=>l.kind==='faulty').some(l=>{const values=samples.map(s=>s.sources.find(x=>x.id===l.id).power);return Math.max(...values)-Math.min(...values)>.5;}),'local failed lights genuinely fluctuate during rendering');
      const freezeLamp=async(bright)=>evaluate(`new Promise(resolve=>{
        const toggle=()=>{dispatchEvent(new KeyboardEvent('keydown',{code:'Escape'}));dispatchEvent(new KeyboardEvent('keyup',{code:'Escape'}));};
        if(window.DEAD_SEOUL.snapshot().paused)toggle();
        function sample(){const s=window.DEAD_SEOUL.snapshot(),power=s.lighting.sources.find(l=>l.id==='t-west').power;
          if(${bright} ? power>.85 : power<.03){toggle();resolve(true);}else requestAnimationFrame(sample);
        }requestAnimationFrame(sample);
      })`);
      await freezeLamp(true);const bright=await capturePose('art-06-faulty-light-on');
      await freezeLamp(false);const dim=await capturePose('art-07-faulty-light-off');
      const pixels=(file,s,name)=>{const p=s.lighting.probes.find(p=>p.name===name).screen,png=readPNG(path.join(out,file+'.png'));let sum=0,n=0;
        for(let y=p.y*2-3;y<=p.y*2+3;y++)for(let x=p.x*2-3;x<=p.x*2+3;x++){const i=(Math.round(y)*png.width+Math.round(x))*4;sum+=png.data[i]+png.data[i+1]+png.data[i+2];n+=3;}return sum/n;};
      const lightingPixels={on:pixels('art-06-faulty-light-on',bright,'faulty-floor'),off:pixels('art-07-faulty-light-off',dim,'faulty-floor'),steadyOn:pixels('art-06-faulty-light-on',bright,'steady-floor'),steadyOff:pixels('art-07-faulty-light-off',dim,'steady-floor')};
      assert.ok(lightingPixels.on>lightingPixels.off+12,'a failed lamp changes actual GPU floor illumination');
      assert.ok(lightingPixels.steadyOn>15&&lightingPixels.steadyOff>15,'the adjacent healthy fixture stays bright');
      assert.ok(Math.abs(lightingPixels.steadyOn-lightingPixels.steadyOff)<10,'flicker remains local to the failed fixture');
      await key('Escape');await key('Escape','keyUp');
      await fs.writeFile(path.join(out,'art-motion-lighting.json'),JSON.stringify({poses,samples,lightingPixels},null,2));
    }
    if(process.argv.includes('--world')){
      assert.equal(train.zombies.length,9);assert.equal(new Set(train.zombies.map(z=>z.type)).size,6);
      assert.ok(train.zombies.filter(z=>z.region==='station').every(z=>!z.visible),'station enemies remain hidden from the train');
      assert.ok(train.lighting.failedLamps>=5);
      await key('KeyE');await key('KeyE','keyUp');
      await key('ShiftLeft');await hold('KeyA',s=>s.player.x< -12,'enter western train blackout');await key('ShiftLeft','keyUp');
      const west=await until(s=>s.lighting.inBlackout&&Math.sin(s.lighting.facing)<-.99,'face west in darkness');
      await screenshot('world-01-dark-west');
      const mean=(file,p)=>{const png=readPNG(path.join(out,file+'.png'));let sum=0,n=0;for(let y=p.y*2-3;y<=p.y*2+3;y++)for(let x=p.x*2-3;x<=p.x*2+3;x++){const i=(Math.round(y)*png.width+Math.round(x))*4;sum+=png.data[i]+png.data[i+1]+png.data[i+2];n+=3;}return sum/n;};
      const probe=(s,name)=>s.lighting.probes.find(p=>p.name===name);
      const westPixels={front:mean('world-01-dark-west',probe(west,'west').screen),back:mean('world-01-dark-west',probe(west,'east').screen),lit:mean('world-01-dark-west',probe(west,'lit-safe').screen)};
      assert.ok(westPixels.front>15,'GPU lights the facing direction');
      if(probe(west,'east').sight<.15)assert.ok(westPixels.back<westPixels.front*.85,'unlit rear stays dim');
      assert.ok(westPixels.lit>15,'GPU keeps a lit section bright behind an observer standing in darkness');
      await key('KeyD');await until(s=>s.player.angle>1,'turn east');await key('KeyD','keyUp');
      const east=await until(s=>Math.sin(s.lighting.facing)>.99,'facing interpolation');
      await screenshot('world-02-dark-east');
      const eastPixels={front:mean('world-02-dark-east',probe(east,'east').screen),back:mean('world-02-dark-east',probe(east,'west').screen),lit:mean('world-02-dark-east',probe(east,'lit-safe').screen)};
      assert.ok(eastPixels.front>15,'turning moves the actual visible cone');assert.ok(eastPixels.lit>15);
      if(probe(east,'west').sight<.15)assert.ok(eastPixels.back<eastPixels.front*.85,'unlit rear stays dim after turning');
      await fs.writeFile(path.join(out,'world-lighting.json'),JSON.stringify({west,east,westPixels,eastPixels},null,2));
      if(process.argv.includes('--lighting-only')){assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);console.log('PASS: directional light, connected near-field visibility and lit areas in real WebGL.');return;}
      await key('ShiftLeft');await hold('KeyD',s=>s.player.x> -6,'return to lit starting section');await key('ShiftLeft','keyUp');
    }
    if(process.argv.includes('--crowbar')||process.argv.includes('--world')||process.argv.includes('--art')){
      assert.match(train.interactionHint,/빠루 줍기/);
      await key('KeyE');await key('KeyE','keyUp');
      await until(s=>s.player.weapon==='crowbar'&&s.crowbar.heldVisible,'equip crowbar');
      await screenshot('crowbar-01-equipped');
      await key('Tab');await key('Tab','keyUp');
      assert.equal(await evaluate("!document.getElementById('inventory-crowbar').classList.contains('hidden')"),true);
      await screenshot('crowbar-02-inventory');await key('Tab');await key('Tab','keyUp');
      await key('ShiftLeft');await hold('KeyD',s=>s.player.x>5,'approach infected');await key('ShiftLeft','keyUp');
      await until(s=>Math.hypot(s.zombie.x-s.player.x,s.zombie.z-s.player.z)<1.7,'infected in weapon range');
      await key('KeyQ');await key('KeyQ','keyUp');await screenshot('crowbar-03-swing');
      await until(s=>s.zombie.hp===50,'first armed hit');
      await delay(850);
      await until(s=>Math.hypot(s.zombie.x-s.player.x,s.zombie.z-s.player.z)<1.7,'second strike range');
      await key('KeyQ');await key('KeyQ','keyUp');await until(s=>s.zombie.hp===0,'two-hit armed kill');
      await delay(800);await screenshot('crowbar-04-kill');
      await key('ShiftLeft');await hold('KeyA',s=>s.player.x<.06,'central door');await key('ShiftLeft','keyUp');
      await hold('KeyW',s=>s.player.z< -2.65,'door interaction range');
      await key('KeyE');await key('KeyE','keyUp');await until(s=>s.opening?.progress>.22,'door opening animation');
      assert.ok((await state()).crowbar.handErrors.every(e=>e<.025),'hands also reach the crowbar during door prying');
      await screenshot('crowbar-05-prying');
      await key('Escape');await key('Escape','keyUp');
      const paused=await state();await delay(350);assert.equal((await state()).opening.progress,paused.opening.progress,'pause freezes the door animation');
      await key('Escape');await key('Escape','keyUp');
      await until(s=>s.doors.find(d=>d.x===0).locked===false,'door released');
      assert.ok((await state()).doors.filter(d=>d.x!==0).every(d=>d.locked),'other doors remain locked');
      await screenshot('crowbar-06-open');
      await hold('KeyW',s=>s.room==='station'&&s.player.z< -5,'exit to station');
      await screenshot('crowbar-07-platform');
      if(process.argv.includes('--world')){
        const crowd=await state();
        assert.ok(crowd.zombies.filter(z=>z.region==='station'&&z.visible).length===8,'all platform actors render in the current room');
        assert.ok(crowd.zombies.filter(z=>z.region==='station'&&z.alerted).length>=2,'multiple enemies react to arrival');
        assert.ok(crowd.zombies.find(z=>z.type==='child').height<crowd.zombies.find(z=>z.type==='office').height*.85,'rendered child has a smaller silhouette');
        await screenshot('world-03-station-crowd');
        await fs.writeFile(path.join(out,'world-crowd.json'),JSON.stringify(crowd,null,2));
      }
      await key('ShiftLeft');
      await hold('KeyW',s=>s.reachedExit,'climb station stairs');
      await key('ShiftLeft','keyUp');
      assert.ok(Math.abs((await state()).player.y-2.8)<.02);await screenshot('crowbar-08-stairs');
      await key('ShiftLeft');await hold('KeyS',s=>s.room==='train'&&s.player.z>-.6,'return through opened door');await key('ShiftLeft','keyUp');
      assert.equal((await state()).player.weapon,'crowbar');
      await key('Escape');await key('Escape','keyUp');await evaluate("document.getElementById('restart').click()");
      await until(s=>s.mode==='intro','restart intro');await evaluate("document.getElementById('skip').click()");
      await until(s=>s.mode==='game','restart game');
      const reset=await state();assert.equal(reset.player.weapon,null);assert.ok(reset.doors.every(d=>d.locked));
      assert.equal(reset.zombies.length,9);assert.ok(reset.zombies.every(z=>z.hp===100&&!z.alerted));
      assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
      await fs.writeFile(path.join(out,'crowbar-results.json'),JSON.stringify({passed:true,reset,errors,failed},null,2));
      console.log('PASS: rendered crowbar pickup, inventory, two-hit kill, prying, pause, individual door opening, platform/stairs, return and reset. Screenshots: '+out);
      return;
    }
    assert.equal(train.doorsLocked,true);assert.equal(train.room,'train');
    assert.ok(Math.abs(train.train.area/train.train.previousArea-3)<1e-10);
    assert.equal(train.visibility.outside,0);
    const image=readPNG(path.join(out,'02-train.png')),probe=train.visibility.farProbe;
    const pi=((probe.y*2)*image.width+probe.x*2)*4;
    assert.ok(Math.max(image.data[pi],image.data[pi+1],image.data[pi+2])<=10,'exterior is black beneath the existing HUD tint');
    await key('KeyD');
    const walkSamples=await evaluate("new Promise(resolve=>{const samples=[];function sample(){samples.push(window.DEAD_SEOUL.snapshot());if(samples.length===40)resolve(samples);else requestAnimationFrame(sample);}requestAnimationFrame(sample);})");
    await key('KeyD','keyUp');await screenshot('02a-walking');
    let maxSlide=0,contactSamples=0;
    for(let i=1;i<walkSamples.length;i++)for(let foot=0;foot<2;foot++){
      const a=walkSamples[i-1],b=walkSamples[i],fa=a.rig.feet[foot],fb=b.rig.feet[foot];
      assert.ok(b.rig.studentKneeAngles.every(v=>v>=0),'rendered knees flex in the correct direction');
      if(a.rig.walkBlend>.98&&b.rig.walkBlend>.98&&fa.contact&&fb.contact){maxSlide=Math.max(maxSlide,Math.hypot(fb.x-fa.x,fb.z-fa.z));contactSamples++;assert.ok(fb.y-b.player.y>-.03,'rendered sole remains above the floor');}
    }
    assert.ok(contactSamples>4&&maxSlide<.045,'actual rendered stance soles remain planted');
    await key('ShiftLeft');await key('KeyD');await delay(350);await screenshot('02b-running');await key('KeyD','keyUp');await key('ShiftLeft','keyUp');
    await hold('KeyD',s=>s.player.x>-.1,'approach center doorway');
    const near=await hold('KeyW',s=>s.player.z< -2.88,'approach locked doorway');
    assert.equal(near.room,'train');assert.ok(near.visibility.outside>0);
    assert.ok(near.visibility.peekPixel?.slice(0,3).some(v=>v>0),'actual GPU exterior-only pass contains a visible local hint');
    await screenshot('03-near-wall-peek');
    await key('KeyE');await key('KeyE','keyUp');await delay(150);
    assert.match(await evaluate("document.getElementById('toast').textContent"),/잠겨/);
    await key('KeyW');await delay(450);await key('KeyW','keyUp');assert.ok((await state()).player.z> -3.1,'locked door stops movement');
    await hold('KeyS',s=>s.player.z>-.3,'move away from wall');
    const away=await state();assert.equal(away.visibility.outside,0);await screenshot('04-exterior-hidden-again');
    await key('Space');await key('Space','keyUp');
    const jumping=await until(s=>!s.player.grounded&&s.player.y>.9,'jump');
    assert.deepEqual(jumping.rig.studentScale,[1,1,1]);await screenshot('05-jump');
    await until(s=>s.player.grounded,'land');
    await screenshot('05b-landing');await until(s=>s.player.landing===0,'landing recovery');
    await key('KeyQ');await key('KeyQ','keyUp');await until(s=>s.player.attack>0,'punch animation');
    await screenshot('06-punch');await until(s=>s.player.attack===0,'finish punch');
    await key('Escape');await key('Escape','keyUp');
    assert.equal((await state()).paused,true);const pausedTime=(await state()).time;await delay(200);assert.equal((await state()).time,pausedTime);
    await evaluate("document.getElementById('resume').click()");assert.equal((await state()).paused,false);
    await key('Tab');await key('Tab','keyUp');assert.equal((await state()).bagOpen,true);
    await screenshot('06-inventory');
    await evaluate("document.getElementById('close-bag').click()");assert.equal((await state()).bagOpen,false);
    const moving=await hold('KeyD',s=>s.player.x>4,'explore the extended interior');
    assert.ok(Math.abs(moving.rig.studentLegAngles[0]-moving.rig.studentLegAngles[1])>.08,'walking legs use distinct contact and swing poses on one rig');
    await until(s=>Math.hypot(s.zombie.x-s.player.x,s.zombie.z-s.player.z)<1.3,'zombie approaches inside train',20000);
    await screenshot('07-new-characters');
    let hitReaction;
    for(let i=0;i<4;i++){
      await key('KeyQ');await key('KeyQ','keyUp');
      const hit=await until(s=>s.zombie.hp<100-i*25,'punch hits enemy');
      if(i===0){hitReaction=hit;assert.ok(Number.isFinite(hit.rig.zombieHip)&&hit.rig.zombieFeet.flat().every(Number.isFinite),'enemy rig remains finite and visible throughout impact');await screenshot('07a-hit-reaction');}
      await delay(650);
    }
    await until(s=>s.zombie.hp===0,'enemy dies');
    await screenshot('08-corpse');
    const dead=await state();await delay(900);
    assert.equal((await state()).zombie.corpseRemoved,false,'visible corpse persists');
    assert.equal((await state()).zombie.x,dead.zombie.x);
    await key('ShiftLeft');await hold('KeyA',s=>s.zombie.corpseRemoved,'move corpse completely offscreen');await key('ShiftLeft','keyUp');
    assert.equal((await state()).zombie.corpseRemoved,true);
    await key('Escape');await key('Escape','keyUp');await evaluate("document.getElementById('restart').click()");
    await until(s=>s.mode==='intro','replay cinematic');await evaluate("document.getElementById('skip').click()");
    await until(s=>s.mode==='game','reset 3D game');assert.equal((await state()).doorsLocked,true);assert.equal((await state()).zombie.hp,100);
    const result={initial,train,near,away,jumping,motion:{contactSamples,maxSlide,walkStart:walkSamples[0],walkEnd:walkSamples.at(-1),hitReaction},final:await state(),errors,failed};
    await fs.writeFile(path.join(out,'browser-results.json'),JSON.stringify(result,null,2));
    assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
    console.log(JSON.stringify({passed:true,renderer:train.engine,drawCalls:train.rendering.drawCalls,triangles:train.rendering.triangles,screenshots:out}));
  }catch(error){await screenshot('failure').catch(()=>{});await fs.writeFile(path.join(out,'failure.json'),JSON.stringify({message:error.message,state:await state().catch(()=>null),errors,failed},null,2));throw error;}
  finally{ws.close();await fetch('http://127.0.0.1:'+port+'/json/close/'+target.id,{signal:AbortSignal.timeout(5000)});if(chrome)chrome.kill();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
