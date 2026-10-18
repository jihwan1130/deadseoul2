/* Real Chrome/WebGL verification through the local DevTools protocol.
 * Start a local server and a dedicated headless Chrome with port 9225 first. */
const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const out=path.resolve(__dirname,'../tmp/3d-qa-v03');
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
    assert.equal(train.doorsLocked,true);assert.equal(train.room,'train');
    assert.ok(Math.abs(train.train.area/train.train.previousArea-3)<1e-10);
    assert.equal(train.visibility.outside,0);
    const image=readPNG(path.join(out,'02-train.png')),probe=train.visibility.farProbe;
    const pi=((probe.y*2)*image.width+probe.x*2)*4;
    assert.ok(Math.max(image.data[pi],image.data[pi+1],image.data[pi+2])<=10,'exterior is black beneath the existing HUD tint');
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
    await key('KeyQ');await key('KeyQ','keyUp');await until(s=>s.player.attack>0,'punch animation');
    await screenshot('06-punch');await until(s=>s.player.attack===0,'finish punch');
    await key('Escape');await key('Escape','keyUp');
    assert.equal((await state()).paused,true);const pausedTime=(await state()).time;await delay(200);assert.equal((await state()).time,pausedTime);
    await evaluate("document.getElementById('resume').click()");assert.equal((await state()).paused,false);
    await key('Tab');await key('Tab','keyUp');assert.equal((await state()).bagOpen,true);
    await evaluate("document.getElementById('close-bag').click()");assert.equal((await state()).bagOpen,false);
    const moving=await hold('KeyD',s=>s.player.x>4,'explore the extended interior');
    assert.ok(moving.rig.studentLegAngles[0]*moving.rig.studentLegAngles[1]<0,'walking legs alternate on one rig');
    await until(s=>Math.hypot(s.zombie.x-s.player.x,s.zombie.z-s.player.z)<1.3,'zombie approaches inside train',20000);
    await screenshot('07-new-characters');
    for(let i=0;i<4;i++){
      await key('KeyQ');await key('KeyQ','keyUp');
      await until(s=>s.zombie.hp<100-i*25,'punch hits enemy');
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
    const result={initial,train,near,away,jumping,final:await state(),errors,failed};
    await fs.writeFile(path.join(out,'browser-results.json'),JSON.stringify(result,null,2));
    assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
    console.log(JSON.stringify({passed:true,renderer:train.engine,drawCalls:train.rendering.drawCalls,triangles:train.rendering.triangles,screenshots:out}));
  }catch(error){await screenshot('failure').catch(()=>{});await fs.writeFile(path.join(out,'failure.json'),JSON.stringify({message:error.message,state:await state().catch(()=>null),errors,failed},null,2));throw error;}
  finally{ws.close();await fetch('http://127.0.0.1:'+port+'/json/close/'+target.id,{signal:AbortSignal.timeout(5000)});if(chrome)chrome.kill();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
