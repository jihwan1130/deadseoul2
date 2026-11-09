/* Actual game UI, WebGL signage, automatic exit film and title return.
 * Test-only simulation seeding is injected by the temporary local server. */
const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const http=require('node:http');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const out=path.resolve(__dirname,'../tmp/ending-qa');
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
          const source=await fs.readFile(file,'utf8');res.end(source.replace('tutorial:true,stationZombies:false','tutorial:false,stationZombies:false').replace('  const escapeTool=simulation.crowbarLocation;','  const escapeTool=simulation.crowbarLocation; window.__endingSim=simulation;'));return;
        }
        res.end(await fs.readFile(file));
      }catch{res.writeHead(404);res.end();}
    });
    await new Promise(resolve=>previewServer.listen(0,'127.0.0.1',resolve));gamePort=previewServer.address().port;
  }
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
  const target=await(await fetch('http://127.0.0.1:'+port+'/json/new?http://127.0.0.1:'+gamePort+'/',{method:'PUT',signal:AbortSignal.timeout(10000)})).json();
  const ws=new WebSocket(target.webSocketDebuggerUrl),pending=new Map(),errors=[],failed=[];let seq=0;
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
  ws.onmessage=({data})=>{
    const msg=JSON.parse(data);
    if(msg.id){const p=pending.get(msg.id);pending.delete(msg.id);if(p){if(msg.error)p.reject(new Error(JSON.stringify(msg.error)));else p.resolve(msg.result);}}
    if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails);
    if(msg.method==='Runtime.consoleAPICalled'&&msg.params.type==='error')errors.push(msg.params.args.map(a=>a.value||a.description));
    if(msg.method==='Network.loadingFailed')failed.push(msg.params);
    if(msg.method==='Network.responseReceived'&&msg.params.response.status>=400&&!msg.params.response.url.endsWith('/favicon.ico'))failed.push(msg.params.response);
  };
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(new Error('CDP timeout: '+method));},15000);pending.set(id,{resolve:r=>{clearTimeout(timer);resolve(r);},reject:e=>{clearTimeout(timer);reject(e);}});ws.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
  const state=()=>evaluate('window.DEAD_SEOUL?.snapshot()');
  async function until(test,label,timeout=30000){const start=Date.now();while(Date.now()-start<timeout){const s=await state();if(test(s))return s;await delay(100);}throw new Error('Timed out: '+label+' '+JSON.stringify(await state()));}
  const screenshot=async name=>{const r=await send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(out,name+'.png'),Buffer.from(r.data,'base64'));};
  try{
    await send('Runtime.enable');await send('Network.enable');await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride',{width:1600,height:900,deviceScaleFactor:1,mobile:false});
    await until(s=>s?.ready,'ready',60000);
    await evaluate("document.getElementById('start').click()");
    await evaluate("dispatchEvent(new KeyboardEvent('keydown',{code:'KeyB'}));dispatchEvent(new KeyboardEvent('keyup',{code:'KeyB'}))");
    await until(s=>s?.mode==='game'&&s.time>2,'game');
    await evaluate("Object.assign(__endingSim.player,{x:-10,y:.3,z:0});Object.assign(__endingSim.zombie,{x:10,y:.3,z:0})");
    await until(s=>s.zombie.visible!==false&&!s.zombie.dormant,'train active');
    await evaluate("Object.assign(__endingSim.player,{x:12,z:-5});");
    await until(s=>s.zombie.dormant&&s.zombies.every(z=>!z.visible),'train sleeps outside');
    await evaluate("window.__sleepSnapshot=JSON.stringify(__endingSim.zombie)");await delay(500);
    assert.equal(await evaluate("JSON.stringify(__endingSim.zombie)===window.__sleepSnapshot"),true,'no off-train actor work');
    await evaluate("Object.assign(__endingSim.player,{x:12,z:-2})");
    await until(s=>!s.zombie.dormant&&s.zombies[0].visible,'reenter carriage');
    await evaluate("Object.assign(__endingSim.zombie,{hp:0,corpseRemoved:true});Object.assign(__endingSim.player,{x:41.2,y:4.3,z:-30.5,grounded:true,cameraQuarterTurn:0})");
    await delay(700);await screenshot('01-station-sharp-signs');
    const indoor=await state();assert.ok(indoor.sharpSigns>0,'physical signs rendered at display resolution');assert.equal(indoor.outdoor.visible,false);
    await evaluate("Object.assign(__endingSim.player,{x:-15.5,y:8.3,z:-18.04,grounded:true})");
    await until(s=>s.ending&&s.ending.elapsed>=1.3,'summit cinematic',60000);await screenshot('02-exit-daylight');
    await evaluate("for(const code of ['KeyV','Tab','KeyE','Space','KeyA'])dispatchEvent(new KeyboardEvent('keydown',{code}));");
    const locked=await state();assert.equal(locked.uiPanel,null);assert.equal(locked.player.jumpPrep,0);assert.equal(locked.camera.degrees,0);
    await until(s=>s.ending.elapsed>=6.5,'running exterior',90000);await screenshot('03-running-city-background');
    const outdoors=await state();assert.equal(outdoors.outdoor.visible,true);assert.equal(outdoors.zombies.filter(z=>z.visible).length,0);assert.equal(outdoors.player.y,8.3);assert.equal(outdoors.player.running,true);
    await until(s=>s.ending.elapsed>=11.6&&s.ending.elapsed<14,'near alley reveal',90000);await screenshot('04-alley-near');
    const reveal=await state();assert.equal(reveal.ending.shot,'alley-near');assert.ok(reveal.endingCast.filter(z=>z.visible).length===5);assert.equal(reveal.audio.endingShouts,1);
    await until(s=>s.ending.elapsed>=15.5&&s.ending.elapsed<17.4,'east alley reaction',90000);await screenshot('05-alley-east');
    await until(s=>s.ending.elapsed>=24,'gathering zombies',90000);await screenshot('06-gather');
    const gather=await state();assert.equal(gather.ending.shot,'gather');assert.ok(gather.endingCast.every(z=>z.visible&&z.moving));assert.equal(gather.zombies.length,1,'cinematic cast stays separate from gameplay actors');
    await until(s=>s.ending.elapsed>=28.8,'crowd closes in',90000);await screenshot('07-closing-in');
    await until(s=>s.ending.complete,'ending completion',90000);await screenshot('04-complete');
    assert.match(await evaluate("document.getElementById('ending-finish').textContent"),/다음 시즌에서.*EARLY ACCESS 종료/);
    assert.equal(await evaluate("document.getElementById('ending-finish').classList.contains('hidden')"),false);
    assert.equal(await evaluate("document.getElementById('hud').classList.contains('hidden')"),true);
    await evaluate("document.getElementById('ending-title').click()");await until(s=>s.mode==='title','return to title');
    assert.equal(await evaluate("document.getElementById('world-signs').hidden"),true);
    assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
    await fs.writeFile(path.join(out,'results.json'),JSON.stringify({indoor,outdoors,reveal,gather,errors,failed},null,2));
    console.log(JSON.stringify({passed:true,screenshots:out,sharpSigns:indoor.sharpSigns,city:outdoors.outdoor}));
  }catch(error){await screenshot('failure').catch(()=>{});await fs.writeFile(path.join(out,'failure.json'),JSON.stringify({message:error.message,state:await state().catch(()=>null),errors,failed},null,2));throw error;}
  finally{ws.close();await fetch('http://127.0.0.1:'+port+'/json/close/'+target.id,{signal:AbortSignal.timeout(5000)}).catch(()=>{});if(chrome)chrome.kill();if(previewServer)await new Promise(resolve=>previewServer.close(resolve));}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
