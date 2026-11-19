const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const os=require('node:os');
const path=require('node:path');
const {spawn,execFileSync}=require('node:child_process');

const root=path.join(__dirname,'..'),out=path.join(root,'tmp','station-route-qa');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'};
const browser=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';

async function main(){
  const trace=JSON.parse(execFileSync(process.execPath,[path.join(__dirname,'check-station-route.mjs'),'--trace'],{encoding:'utf8'}));
  await fs.mkdir(out,{recursive:true});
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),'deadseoul-route-'));
  // Use production key handlers, collision, HUD and renderer. Only the clock is
  // controlled by the local QA server so shader speed cannot change the trace.
  const raw=await fs.readFile(path.join(root,'game.js'),'utf8');
  const marker="  $('start').disabled=true;";
  const tick="if(mode==='game')updateGame(dt);";
  assert.equal(raw.split(marker).length,2);
  assert.equal(raw.split(tick).length,2);
  const gameJs=raw.replace(tick,"if(mode==='game'){if(!game3D?.stationRoute)updateGame(dt);}")
    .replace(/^        renderGame\(\);$/m,'        if(!game3D?.stationRoute)renderGame();')
    .replace(marker,`  window.__stationRouteSteps=(count,paint)=>{
    for(let i=0;i<count&&mode==='game';i++)updateGame(1/120);
    if(paint){syncFirstPersonUI();renderGame();syncTutorialUI();}
  };
${marker}`);
  const server=http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://127.0.0.1');
      const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
      if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
      res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');
      res.end(url.pathname==='/game.js'?gameJs:await fs.readFile(file));
    }catch{res.writeHead(404).end();}
  });
  await new Promise((resolve,reject)=>server.on('error',reject).listen(0,'127.0.0.1',resolve));
  const chrome=spawn(browser,['--headless=new','--no-first-run','--no-default-browser-check','--disable-extensions',
    '--remote-debugging-port=0','--user-data-dir='+profile,'--use-angle=swiftshader','--enable-unsafe-swiftshader','about:blank'],
  {windowsHide:true,stdio:'ignore'});
  let ws;
  try{
    let debugPort;
    for(let i=0;i<120&&!debugPort;i++){
      try{debugPort=Number((await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);}
      catch{await delay(100);}
    }
    assert.ok(debugPort,'Chrome DevTools started');
    const origin='http://127.0.0.1:'+server.address().port;
    const response=await fetch('http://127.0.0.1:'+debugPort+'/json/new?'+encodeURIComponent(origin+'/'),{method:'PUT'});
    const page=await response.json();
    const pending=new Map(),errors=[],failed=[];let id=0;
    ws=new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
    ws.onmessage=({data})=>{
      const message=JSON.parse(data),request=pending.get(message.id);
      if(request){
        pending.delete(message.id);clearTimeout(request.timeout);
        if(message.error)request.reject(new Error(JSON.stringify(message.error)));
        else request.resolve(message.result);
      }
      if(message.method==='Runtime.exceptionThrown')errors.push(message.params.exceptionDetails);
      if(message.method==='Runtime.consoleAPICalled'&&message.params.type==='error')errors.push(message.params.args.map(a=>a.value||a.description));
      if(message.method==='Network.responseReceived'&&message.params.response.status>=400&&!message.params.response.url.endsWith('/favicon.ico'))failed.push(message.params.response.url);
    };
    const send=(method,params={})=>new Promise((resolve,reject)=>{
      const requestId=++id,timeout=setTimeout(()=>{pending.delete(requestId);reject(new Error('CDP timeout '+method));},45000);
      pending.set(requestId,{resolve,reject,timeout});ws.send(JSON.stringify({id:requestId,method,params}));
    });
    const evaluate=async expression=>{
      const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
      if(result.exceptionDetails)throw new Error(JSON.stringify(result.exceptionDetails));
      return result.result.value;
    };
    const snapshot=()=>evaluate('window.DEAD_SEOUL?.snapshot()');
    const dispatch=(code,down=true)=>`dispatchEvent(new KeyboardEvent('${down?'keydown':'keyup'}',{code:${JSON.stringify(code)},bubbles:true}))`;
    const press=code=>dispatch(code)+';'+dispatch(code,false)+';';
    const click=id=>`document.getElementById(${JSON.stringify(id)}).click();`;
    const shot=async name=>{
      const result=await send('Page.captureScreenshot',{format:'png'});
      await fs.writeFile(path.join(out,name+'.png'),Buffer.from(result.data,'base64'));
    };
    await send('Runtime.enable');await send('Network.enable');await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
    for(let i=0;i<160&&!(await snapshot())?.ready;i++)await delay(100);
    assert.ok((await snapshot())?.ready,'game is ready');
    await shot('00-title');
    await evaluate(click('start')+press('KeyB')+'__stationRouteSteps(250,true)');
    const initial=await snapshot();
    assert.equal(initial.perspective,'third');
    assert.equal(initial.camera.mode,'third-person');
    assert.equal(initial.camera.fov,38);
    assert.equal(initial.camera.x,initial.camera.target.x,'carriage viewed directly from the side');
    assert.equal(initial.camera.y,initial.camera.target.y,'the camera is level with its target');
    assert.ok(initial.camera.target.y-initial.player.y>2,'player framed below the middle of the viewport');
    await evaluate(dispatch('KeyD')+';'+press('KeyV')+'__stationRouteSteps(48,true)');
    const turned=await snapshot();
    assert.equal(turned.camera.degrees,90);
    assert.ok(Math.abs(turned.camera.z-turned.camera.target.z)<1e-8,'the next view is on its cardinal axis');
    assert.equal(turned.camera.y,turned.camera.target.y);
    assert.equal(turned.camera.inputQuarter,0);
    assert.ok(turned.player.x>initial.player.x+.6);
    assert.equal(turned.player.z,initial.player.z);
    await shot('00b-camera-turn');
    await evaluate(dispatch('KeyD',false)+';__stationRouteSteps(1,false);'+dispatch('KeyD')+';__stationRouteSteps(20,true);'+dispatch('KeyD',false));
    const moved=await snapshot();
    assert.equal(moved.camera.inputQuarter,1);
    assert.equal(moved.player.x,turned.player.x);
    assert.ok(moved.player.z<turned.player.z-.24);
    assert.equal(await evaluate("document.getElementById('toast').textContent"),'');
    await evaluate(press('KeyB')+click('back-title')+click('start')+press('KeyB')+'__stationRouteSteps(250,true)');
    assert.equal((await snapshot()).camera.degrees,0);
    await evaluate(press('Tab')+press('Digit1')+press('KeyQ')+press('KeyG'));
    assert.equal((await snapshot()).uiPanel,null);
    assert.equal(await evaluate(click('audio-toggle')+"document.getElementById('inventory').classList.contains('hidden')"),true);
    for(const item of trace){
      if(item.code){await evaluate(press(item.code));continue;}
      if(item.retry){await evaluate(click('retry'));continue;}
      if(item.count){
        const down=item.keys.map(key=>dispatch(key)).join(';'),up=item.keys.map(key=>dispatch(key,false)).join(';');
        await evaluate(down+';__stationRouteSteps('+item.count+',false);'+up);
        continue;
      }
      await evaluate('__stationRouteSteps(0,true)');
      const s=await snapshot();
      assert.equal(s.route.stage,item.stage,item.name);
      assert.equal(s.route.phase,item.phase,item.name);
      assert.equal(s.checkpoint.id,item.checkpoint,item.name);
      assert.equal(s.death?.reason??null,item.death,item.name);
      assert.equal(s.route.umbrella,item.umbrella,item.name);
      if(item.umbrella){
        assert.equal(s.umbrellaPose.visible,true,item.name+' umbrella is raised');
        assert.ok(s.umbrellaPose.gripError<1e-6,item.name+' the shaft follows the hand');
      }
      assert.equal(s.route.concealed,item.concealed,item.name);
      assert.equal(!!s.ending?.complete,item.ending,item.name);
      assert.ok(s.rendering.drawCalls>10,item.name);
      assert.equal(await evaluate(`document.querySelector('#route-hud')===null &&
        ['.hud-controls','#toast','#switch-waypoint','#play-dialogue','#death-return'].every(selector =>
          getComputedStyle(document.querySelector(selector)).display==='none')`),true,item.name+' advisory UI is hidden');
      if(item.name==='01b-flashlight-prompt'){
        assert.equal(await evaluate("document.getElementById('interact-prompt').classList.contains('hidden')"),false);
        assert.equal(await evaluate("document.getElementById('interact-prompt').textContent"),'E · 손전등 줍기');
      }
      if(item.stage==='rain'||item.stage==='chase'){
        assert.equal(s.camera.mode,'top-down',item.name);
      }
      if(item.stage==='cover'||item.stage==='flood'){
        assert.equal(s.camera.mode,'third-person',item.name);
        assert.equal(s.camera.shot,'quarter',item.name);
        assert.equal(s.camera.fov,38,item.name);
        assert.ok(Math.abs(s.camera.target.x-s.player.x)<1,item.name+' camera follows the player');
      }
      if(item.stage==='street')assert.equal(s.camera.mode,'cinematic',item.name);
      await shot(item.name);
      console.log('PASS: '+item.name);
    }
    assert.match(await evaluate("document.getElementById('ending-finish').textContent"),/탈출 완료/);
    await evaluate(click('ending-title')+click('start-first-person')+press('KeyB')+'__stationRouteSteps(0,true)');
    const first=await snapshot();
    assert.equal(first.perspective,'first');
    assert.equal(first.mode,'game');
    assert.ok(first.tutorial);
    assert.equal(first.route,undefined);
    assert.notEqual(await evaluate("getComputedStyle(document.querySelector('.hud-controls')).display"),'none');
    assert.deepEqual(errors,[]);
    assert.deepEqual(failed,[]);
    console.log('PASS: title to rainy ending in WebGL, interaction prompts, no route advisory UI and separate first-person entry.');
  }finally{
    ws?.close();
    chrome.kill();
    server.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
