/* Execute real game.js in a minimal DOM/Canvas harness. No browser dependency. */
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const assert = require('node:assert/strict');
const readPNG = require('./png-read.cjs');
const root = path.resolve(__dirname, '..');
const handlers = new Map(), nodes = new Map();
let raf, now = 0;
const preparedTextures=[];
const atlasDraws=[];
const bakedAtlases=new Map(),bakedPatches=[];
const mapLayers=new Map(),drawTrace=[],enemyBars=[];
function gradient(){return {addColorStop(){}};}
function context(owner){let pixels;return new Proxy({
  createImageData(w,h){return{width:w,height:h,data:new Uint8ClampedArray(w*h*4)};},
  drawImage(image,x,y,...rest){
    if(!rest.length&&image.data)pixels=new Uint8ClampedArray(image.data);
    if(rest.length===6)atlasDraws.push([rest[0],rest[1],rest[4],rest[5]]);
    if(owner.id==='screen'){
      if(image.dataset?.worldLayer)drawTrace.push({time:now,layer:image.dataset.worldLayer});
      else if(rest.length===6)drawTrace.push({time:now,layer:'actor'});
    }
  },
  fillRect(x,y,w,h){if(owner.id==='screen'&&this.fillStyle==='#a75046')enemyBars.push({x,y,w,h});},
  getImageData(x,y,w,h){return {data:pixels?new Uint8ClampedArray(pixels):new Uint8ClampedArray(w*h*4)};},
  putImageData(texture,x=0,y=0){
    preparedTextures.push(texture.data);pixels=texture.data;
    if(owner.dataset?.worldLayer)mapLayers.set(owner.dataset.worldLayer,{width:texture.width,height:texture.height,data:texture.data});
    if(texture.width<=128&&texture.height<=96){
      bakedPatches.push(texture);
      if(!bakedAtlases.has(owner))bakedAtlases.set(owner,{width:owner.width,height:owner.height,data:new Uint8ClampedArray(owner.width*owner.height*4)});
      const atlas=bakedAtlases.get(owner);
      for(let row=0;row<texture.height;row++)atlas.data.set(texture.data.subarray(row*texture.width*4,(row+1)*texture.width*4),((y+row)*atlas.width+x)*4);
    }
  },
  createRadialGradient:gradient,createLinearGradient:gradient,
}, {get(target,key){return key in target?target[key]:(()=>{});},set(target,key,value){target[key]=value;return true;}});}
class Element {
  constructor(id=''){this.id=id;this.style={};this.dataset={};this.textContent='';this.disabled=false;this.listeners={};this.classes=new Set();this.classList={toggle:(k,on)=>on?this.classes.add(k):this.classes.delete(k),remove:k=>this.classes.delete(k),add:k=>this.classes.add(k)};}
  addEventListener(name,fn){this.listeners[name]=fn;}
  setAttribute(){}
  getContext(){return this.context||(this.context=context(this));}
}
class Button extends Element{}
const buttons=new Set(['start','skip','audio-toggle','fullscreen','close-bag','resume','restart','back-title','over-title','retry']);
function node(id){if(!nodes.has(id))nodes.set(id,buttons.has(id)?new Button(id):new Element(id));return nodes.get(id);}
const imageRequests=[];
class LocalImage{
  set src(src){
    src=src.split('?')[0];
    const file=path.join(root,src);imageRequests.push(src);
    const decoded=readPNG(file);Object.assign(this,decoded);
    queueMicrotask(()=>this.onload());
  }
}
const sandbox={console,Math,Promise,Uint8ClampedArray,Image:LocalImage,HTMLButtonElement:Button,
  document:{getElementById:node,createElement:()=>new Element(),addEventListener(){},hidden:false},
  performance:{now:()=>now},matchMedia:()=>({matches:false}),
  localStorage:{getItem:()=>null,setItem(){}},
  addEventListener:(name,fn)=>handlers.set(name,fn),
  requestAnimationFrame:fn=>{raf=fn;},
};
sandbox.window=sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root,'pixel-grid.js'),'utf8'),sandbox,{filename:'pixel-grid.js'});
vm.runInContext(fs.readFileSync(path.join(root,'world-physics.js'),'utf8'),sandbox,{filename:'world-physics.js'});
vm.runInContext(fs.readFileSync(path.join(root,'game.js'),'utf8'),sandbox,{filename:'game.js'});
const state=()=>sandbox.DEAD_SEOUL.snapshot();
let peakLight=0;const litDirections=[];
function step(seconds){
  for(let t=0;t<seconds-.00001;t+=.05){
    now+=50;raf(now);
    const lit=sandbox.DEAD_SEOUL.snapshot().player?.lightDir;
    if(!lit)continue;
    peakLight=Math.max(peakLight,lit.intensity);
    if(lit.intensity>.03)litDirections.push(lit);
  }
}
function key(code,type='keydown',repeat=false){handlers.get(type)({code,repeat,target:node('screen'),preventDefault(){}});}
function click(id){nodes.get(id).listeners.click();}
(async()=>{
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(state().ready,true);assert.equal(imageRequests.length,9);
  assert.equal(state().mode,'title');assert.equal(node('start').disabled,false);
  assert.equal([...mapLayers.keys()].filter(id=>id.startsWith('pole-')).length,8,'map has actual foreground rod layers');
  for(const [id,layer] of mapLayers)if(id.startsWith('seat-south')){
    let clear=0,opaque=0;for(let i=3;i<layer.data.length;i+=4){if(layer.data[i])opaque++;else clear++;}
    assert.ok(clear>layer.width*layer.height*.15&&opaque>100,'bench foreground masks keep floor transparent instead of erasing rectangular areas');
  }
  const atlasNames=['studentIdle','zombieIdle','studentMotion','zombieMotion','studentAction','zombieAction','zombieCorpse'];
  const atlases=Object.fromEntries([...bakedAtlases.values()].map((atlas,i)=>[atlasNames[i],atlas]));
  function renderedHeight(name,row,col){
    const a=atlases[name];let top=96,bottom=-1;
    for(let y=0;y<96;y++)for(let x=0;x<128;x++)if(a.data[((row*96+y)*a.width+col*128+x)*4+3]>200){top=Math.min(top,y);bottom=Math.max(bottom,y);}
    return bottom-top+1;
  }
  for(const [prefix,target] of [['student',46],['zombie',44]]){
    for(let row=0;row<4;row++)assert.ok(Math.abs(renderedHeight(prefix+'Idle',row,0)-target)<=1,'actual standing pixels match configured height in every direction');
    for(let row=0;row<3;row++){
      for(const frame of [0,4])assert.ok(Math.abs(renderedHeight(prefix+'Motion',row,frame)-target)<=3,`${prefix} walking cannot shrink when leaving idle`);
      assert.ok(Math.abs(renderedHeight(prefix+'Action',row,0)-target)<=3,`${prefix} upright attack keeps full character scale`);
    }
  }
  assert.ok(renderedHeight('zombieCorpse',0,0)<30,'corpse is a prone silhouette, not an upright character');
  if(process.env.DS_QA_PROOF){
    const width=6*128,height=4*96,data=new Uint8ClampedArray(width*height*4);
    for(let i=0;i<data.length;i+=4){data[i]=48;data[i+1]=64;data[i+2]=69;data[i+3]=255;}
    for(let facing=0;facing<4;facing++){
      const row=facing===0?0:facing===3?2:1,mirror=facing===2;
      const poses=[['studentIdle',facing,0],['studentMotion',row,0],['studentMotion',row+3,2],['studentAction',row,2],['studentAction',row+6,5],['studentAction',row+6,2]];
      poses.forEach(([name,r,c],col)=>{
        const a=atlases[name];
        for(let y=0;y<96;y++)for(let x=0;x<128;x++){
          const sx=mirror&&col!==0?127-x:x,src=((r*96+y)*a.width+c*128+sx)*4,dst=((facing*96+y)*width+col*128+x)*4;
          if(a.data[src+3])data.set(a.data.subarray(src,src+4),dst);
        }
      });
    }
    fs.mkdirSync(path.join(root,'tmp'),{recursive:true});require('./png-write.cjs')(path.join(root,'tmp/character-scale.png'),{width,height,data});
    console.log('QA proof: tmp/character-scale.png (idle / walk / run / punch / jump recovery / tucked jump; four facings)');
    const layerWidth=320,layerHeight=260,layerData=new Uint8ClampedArray(layerWidth*layerHeight*4);
    for(let i=0;i<layerData.length;i+=4)layerData.set([61,72,76,255],i);
    function pasteLayer(id,left,top){
      const a=mapLayers.get(id);
      for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++){
        const source=(y*a.width+x)*4;if(a.data[source+3])layerData.set(a.data.subarray(source,source+4),((top+y)*layerWidth+left+x)*4);
      }
    }
    for(let i=0;i<8;i++)pasteLayer('pole-north-'+i,5+i*19,5);
    pasteLayer('connector-ramp',195,5);pasteLayer('seat-south-0',5,145);pasteLayer('seat-south-1',5,205);
    require('./png-write.cjs')(path.join(root,'tmp/map-layers.png'),{width:layerWidth,height:layerHeight,data:layerData});
    const corpse=atlases.zombieCorpse,large=require('../pixel-grid.js').resample(corpse.data,corpse.width,{x:0,y:0,w:128,h:96},512,384,1);
    require('./png-write.cjs')(path.join(root,'tmp/zombie-corpse-ready.png'),large);
  }
  // The load-time bake only removes warm daylight saturation. Darkening and
  // tinting moved to the runtime grade, where lamps can modulate them.
  const chroma=(d,i)=>Math.max(d[i],d[i+1],d[i+2])-Math.min(d[i],d[i+1],d[i+2]);
  const sourceTextures=preparedTextures.filter(d=>d.length>1000000);
  for(let sheet=0;sheet<6;sheet++){
    const original=readPNG(path.join(root,imageRequests[sheet+2])).data;
    const shaded=sourceTextures[sheet];
    let sourceChroma=0,shadedChroma=0,sourceLight=0,shadedLight=0,opaque=0;
    for(let i=0;i<original.length;i+=4){
      assert.equal(shaded[i+3],original[i+3],'desaturation preserves alpha');
      if(original[i+3]>200){
        sourceChroma+=chroma(original,i);shadedChroma+=chroma(shaded,i);
        sourceLight+=original[i]+original[i+1]+original[i+2];shadedLight+=shaded[i]+shaded[i+1]+shaded[i+2];opaque++;
      }
    }
    assert.ok(opaque>1000);
    assert.ok(shadedChroma/sourceChroma<.7,'all character atlases lose their warm daylight saturation');
    const retained=shadedLight/sourceLight;
    assert.ok(retained>.88&&retained<1.12,`the bake leaves value to the runtime grade (kept ${retained.toFixed(3)})`);
  }
  const rig=state().lights;
  assert.ok(rig.count>=8,`the map's own warm practicals become light sources (found ${rig.count})`);
  assert.ok(rig.reachingFloor>=4,`several practicals reach the walkable platforms (${rig.reachingFloor})`);
  click('start');assert.equal(state().mode,'intro');
  step(3);assert.equal(node('speaker').textContent,'도윤 · 혼잣말');assert.match(node('line').textContent,/오늘도/);
  step(9.3);assert.ok(parseFloat(node('eyelid-top').style.height)>20,'drowsy eyelid closes');
  step(7);assert.match(node('location').textContent,/지하/,'tunnel precedes emergency');
  step(4);assert.equal(node('speaker').textContent,'차내 비상 방송');
  step(9);assert.equal(Number(node('blackout').style.opacity),1,'collision goes black');
  step(4);assert.equal(state().mode,'game','full cinematic transitions into gameplay');
  assert.equal(state().rendering.width,640,'gameplay uses shared low-resolution framebuffer');
  assert.equal(state().rendering.height,360);
  assert.equal(state().rendering.atlasScale,1,'all pre-baked poses draw 1:1 into the logical grid');
  for(const [name,h] of Object.entries(state().rendering.atlasHeights))assert.equal(h,name.startsWith('student')?46:44,'idle, walk and action share logical character height');
  sandbox.innerWidth=1920;sandbox.innerHeight=1080;sandbox.devicePixelRatio=1;handlers.get('resize')();
  assert.equal(node('screen').style.width,'1920px');assert.equal(node('screen').style.height,'1080px');assert.equal(state().rendering.integerZoom,3);
  sandbox.innerWidth=1366;sandbox.innerHeight=768;handlers.get('resize')();
  assert.equal(node('screen').style.width,'1280px');assert.equal(node('screen').style.left,'43px');assert.equal(state().rendering.integerZoom,2,'resizing keeps whole display pixels');
  const spawn=state().player.x;
  assert.equal(state().camera.x,state().player.x,'centered from spawn without map clamp');
  assert.equal(state().camera.y,state().player.y-54,'body is vertically centered');
  const zombieIdleFrames=new Set();
  for(const [direction,code] of [[0,'KeyS'],[1,'KeyA'],[2,'KeyD'],[3,'KeyW']]){
    key(code);step(.05);key(code,'keyup');step(.1);
    assert.equal(state().player.pose.sheet,'studentIdle','standing uses dedicated idle, not a walking stride');
    assert.equal(state().player.pose.row,direction);
    const feet=JSON.stringify(state().player.pose.contacts),breathingFrames=new Set();
    assert.ok(state().player.pose.contacts.length>0,'standing has sole contact');
    for(let i=0;i<10;i++){
      step(.45);breathingFrames.add(state().player.pose.frame);zombieIdleFrames.add(state().zombie.pose.frame);
      assert.equal(JSON.stringify(state().player.pose.contacts),feet,'breathing must not move planted feet');
    }
    assert.equal(breathingFrames.size,4,'four breathing poses play in every direction');
  }
  assert.equal(zombieIdleFrames.size,4,'zombie also breathes at rest');
  const beforeWalk=state().player.x;
  key('KeyD');step(1);key('KeyD','keyup');assert.ok(state().player.x>beforeWalk+120,'walking moves');
  assert.equal(state().player.pose.sheet,'studentMotion','movement uses the idle-matched eight-frame atlas');
  assert.equal(state().player.pose.mirrored,true,'right walk mirrors left with matching foot mechanics');
  step(.1);assert.equal(state().player.pose.sheet,'studentIdle','releasing movement returns to planted stance');
  assert.equal(state().camera.x,state().player.x,'camera follows horizontal movement');
  const walkEnd=state().player.x;
  const runningFrames=new Set();
  key('KeyD');key('ShiftLeft');for(let i=0;i<20;i++){step(.05);runningFrames.add(state().player.pose.frame);assert.equal(state().player.pose.row,4,'side run has its own eight-frame row');}key('KeyD','keyup');key('ShiftLeft','keyup');assert.ok(state().player.x>walkEnd+250,'running is faster');
  assert.equal(runningFrames.size,8,'running plays all eight poses, including both passing frames');
  // Space is a complete, movable jump with preparation, ascent and landing.
  for(const [face,code] of [[0,'KeyS'],[1,'KeyA'],[2,'KeyD'],[3,'KeyW']]){
    key(code);step(.05);key(code,'keyup');key('Space');step(.05);
    assert.equal(state().player.attack,0,'Space never punches');
    assert.equal(state().player.pose.sheet,'studentAction');
    assert.equal(state().player.pose.row,6+(face===0?0:face===3?2:1),'jump art follows facing');
    assert.equal(state().player.pose.mirrored,face===2);
    const jumpBefore=state().player.jump;key('Space','keydown',true);key('KeyQ');key('Tab');
    assert.equal(state().player.jump,jumpBefore,'repeat does not restart jump');
    assert.equal(state().player.attack,0,'attack cannot overwrite jump');assert.equal(state().bagOpen,false);
    step(.30);assert.ok(state().player.jumpHeight>85,'jump reaches its apex');
    assert.equal(state().player.pose.contacts.length,0,'airborne feet never cast sole contact marks');
    key('Escape');const frozenHeight=state().player.jumpHeight;step(.2);assert.equal(state().player.jumpHeight,frozenHeight,'pause freezes jump physics');key('Space');assert.equal(state().player.jumpHeight,frozenHeight);key('Escape');
    step(.45);key('Space','keyup');assert.equal(state().player.jump,0);assert.equal(state().player.jumpHeight,0);
    assert.equal(state().player.pose.sheet,'studentIdle','landing returns to idle');
  }
  key('KeyQ');step(.05);assert.ok(state().player.attack>0);assert.equal(state().player.pose.sheet,'studentAction','Q punches');
  key('Space');assert.equal(state().player.jump,0,'jump cannot cancel an attack');step(.65);
  const jumpX=state().player.x;key('KeyD');key('Space');step(.3);assert.ok(state().player.x>jumpX+30,'jump retains planar movement');key('KeyD','keyup');step(.5);
  key('Tab');assert.equal(state().bagOpen,true);const bagX=state().player.x;
  key('Space');key('KeyQ');assert.equal(state().player.jump,0);assert.equal(state().player.attack,0,'bag blocks jump and attack');
  key('KeyD');step(.5);key('KeyD','keyup');assert.equal(state().player.x,bagX,'bag prevents movement');
  key('Tab');assert.equal(state().bagOpen,false);
  key('Escape');assert.equal(state().paused,true);const pausedX=state().player.x;
  key('KeyD');step(.5);key('KeyD','keyup');assert.equal(state().player.x,pausedX);key('Escape');assert.equal(state().paused,false);
  key('KeyW');step(5);key('KeyW','keyup');assert.ok(state().player.y>=555,'seat collision boundary');
  assert.equal(state().player.moving,false,'blocked movement stops walking');
  assert.equal(state().camera.y,state().player.y-54,'camera follows vertical movement');
  key('KeyS');step(.7);key('KeyS','keyup');
  let rampPeak=0;
  key('KeyD');key('ShiftLeft');
  for(let i=0;i<48;i++){step(.05);rampPeak=Math.max(rampPeak,state().player.z);assert.equal(state().player.grounded,true);assert.equal(state().player.jump,0,'ramp needs no jump');}
  key('KeyD','keyup');key('ShiftLeft','keyup');
  assert.ok(rampPeak>25,'movement visibly climbs then descends the connector');
  assert.ok(state().player.x>1605,'walking through the gangway reaches other car');assert.equal(state().player.z,0);
  const zombieBefore=state().zombie.x;step(1);assert.ok(state().zombie.x<zombieBefore,'zombie tracks nearby player');
  key('KeyD');step(1);key('KeyD','keyup');
  for(let n=0;n<12&&state().zombie.hp>0&&state().mode==='game';n++){key('KeyQ');step(.65);}
  assert.ok(state().punchHits>0,'fist attack hits and staggers zombie');
  assert.ok(state().zombie.hp<100,'zombie loses health');
  assert.equal(state().zombie.hp,0,'combat kills the zombie');
  assert.equal(state().zombie.pose.sheet,'zombieCorpse','death renders an actual corpse sprite');
  const death={x:state().zombie.x,y:state().zombie.y,z:state().zombie.z};
  step(5);
  assert.equal(state().zombie.corpseRemoved,false,'corpse never expires while still visible');
  assert.deepEqual({x:state().zombie.x,y:state().zombie.y,z:state().zombie.z},death,'corpse stays at its death location');
  key('KeyA');key('ShiftLeft');
  for(let i=0;i<150&&death.x-state().player.x<810;i++)step(.05);
  assert.equal(state().zombie.corpseRemoved,false,'partly visible corpse at viewport edge stays present');
  step(.35);key('KeyA','keyup');key('ShiftLeft','keyup');
  assert.equal(state().zombie.corpseRemoved,true,'corpse is removed after its whole silhouette leaves camera view');
  assert.equal(state().zombie.pose,null,'removed corpse no longer renders');
  key('KeyD');key('ShiftLeft');
  for(let i=0;i<150&&death.x-state().player.x>100;i++)step(.05);
  key('KeyD','keyup');key('ShiftLeft','keyup');
  assert.equal(state().zombie.corpseRemoved,true,'corpse stays removed when returning');
  assert.equal(enemyBars.length,0,'damaged zombies never draw an overhead health bar');
  click('retry');
  assert.equal(state().zombie.hp,100);assert.equal(state().zombie.corpseRemoved,false,'new game resets corpse lifecycle');
  key('KeyA');key('ShiftLeft');step(1.3);key('ShiftLeft','keyup');step(.1);key('KeyA','keyup');
  key('KeyW');step(.9);key('KeyW','keyup');key('Space');key('KeyW');step(.4);key('KeyW','keyup');step(.5);
  assert.equal(state().player.z,54,'keyboard jump reaches the upper seat');
  assert.ok(state().player.occluders.includes('pole-north-0'),'upper seat character is occluded by foreground pole');
  const frameLayers=drawTrace.filter(d=>d.time===now).map(d=>d.layer),poleIndex=frameLayers.indexOf('pole-north-0');
  assert.ok(poleIndex>frameLayers.indexOf('actor'),'real canvas draw order places rod AFTER character');
  click('back-title');assert.equal(state().mode,'title');click('start');step(.2);click('skip');assert.equal(state().mode,'game','skip transitions cleanly');assert.equal(state().player.hp,100,'restarting resets health');
  click('back-title');key('KeyA');assert.equal(state().mode,'intro','any key starts');
  assert.ok(peakLight>.05,`walking past the platform practicals lights the character (peak ${peakLight})`);
  assert.ok(peakLight<=1,'character light stays normalised');
  for(const d of litDirections)assert.ok(Math.abs(Math.hypot(d.dirX,d.dirY)-1)<.001,'the rim light aim is a unit vector');
  assert.ok(litDirections.some(d=>d.dirX>.2)&&litDirections.some(d=>d.dirX<-.2),'the rim turns to follow a lamp as the character walks past it');
  for(const [sourceW,sourceH,targetW,targetH] of atlasDraws){
    assert.equal(sourceW,128);assert.equal(sourceH,96);
    assert.ok((targetW===128&&targetH===96)||(targetW===320&&targetH===240),'draws use canonical 1:1 logical tiles or world-unit conversion, never source-dependent resizing');
  }
  assert.ok(atlasDraws.length>100,'real animation render path exercised');
  const canonicalPatches=bakedPatches.map(p=>p.data);
  assert.equal(canonicalPatches.length,219,'all source poses, including corpse, baked once');
  for(const patch of canonicalPatches)for(let i=3;i<patch.length;i+=4)assert.ok(patch[i]===0||patch[i]===255,'canonical silhouettes contain no antialiased alpha fringe');
  console.log(`PASS: 9 PNGs, 219 poses, stationary corpse persistence, partial visibility, offscreen removal and no reappearance, size consistency, pole order, ramp walking, no enemy health bars, ${rig.count} map lights, jump, combat, inventory and reset.`);
  console.log('Visual/audio playback not validated: no connected browser in this session.');
})().catch(e=>{console.error(e);process.exitCode=1;});
