/* DEAD:SEOUL — original Canvas cinematic plus a local Three.js gameplay prototype. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const canvas = $('screen'), ctx = canvas.getContext('2d');
  const W = 1600, H = 900;
  const { CONFIG: PIXELS, snap: pixelSnap, resample: areaResample, displaySize } = window.DeadSeoulPixels;
  const terrain=window.DeadSeoulWorld;
  // Preserve the original 2D game at ?renderer=2d. The cinematic is unchanged.
  const use3D=!!window.location&&new URLSearchParams(window.location.search).get('renderer')!=='2d';
  let game3D=null;
  const presentation=window.DeadSeoulPresentation;
  let displayZoom = 1, preparedMap;
  const rampArt=[],foregroundArt=[];
  canvas.width = W; canvas.height = H;
  ctx.imageSmoothingEnabled = false;
  function fitGameCanvas() {
    if (canvas.width !== PIXELS.width) {
      Object.assign(canvas.style,{width:'100%',height:'100%',left:'0px',top:'0px'});return;
    }
    const size=displaySize(window.innerWidth||W,window.innerHeight||H,window.devicePixelRatio||1);
    displayZoom=size.zoom;
    Object.assign(canvas.style,{width:size.width+'px',height:size.height+'px',left:size.left+'px',top:size.top+'px'});
  }
  function sceneCanvas(game) {
    $('app').style.backgroundColor=game?'#000':'';
    const width=game?PIXELS.width:W,height=game?PIXELS.height:H;
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;fitGameCanvas();}
    ctx.setTransform(game?1/PIXELS.worldPerPixel:1,0,0,game?1/PIXELS.worldPerPixel:1,0,0);
    ctx.imageSmoothingEnabled=false;
  }
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const keys = new Set();
  const images = {}, sheets = {};
  const JUMP = { height: terrain.IMPULSE*terrain.IMPULSE/(2*terrain.GRAVITY) };
  // Offscreen surfaces for the per-sprite colour grade: the pose is painted
  // into the silhouette, graded on the stage, then masked back by it.
  const stage = document.createElement('canvas'), sctx = stage.getContext('2d');
  const silhouette = document.createElement('canvas'), qctx = silhouette.getContext('2d');
  let lights = [];
  let ready = false, mode = 'title', elapsed = 0, last = performance.now();
  let paused = false, bagOpen = false, bagTime = 0, toastUntil = 0,deathTime=0;
  let playPerspective='third',fpsDragging=false,fpsPointerX=0,fpsPointerY=0,fpsLockWarned=false,lastControlsPerspective=null;
  let player, zombie, cameraX = 660, cameraY = 620, impact = 0, punchHits = 0;
  let introEvents = new Set(), currentLine = '', lineSince = 0;
  const introDialogue = [
    {start:1.7,end:6.8,speaker:'도윤 · 혼잣말',text:'아… 오늘도 똑같은 등교길. 너무 힘들다…'},
    {start:6.8,end:11.3,speaker:'도윤 · 혼잣말',text:'어제 조금만 일찍 잘 걸… 너무 피곤해…'},
    {start:11.3,end:15.5,speaker:'도윤',text:'한 정거장만… 눈 좀 붙이자…'},
    {start:15.5,end:19.6,speaker:'도윤',text:'…꾸벅.  …꾸벅.'},
    {start:22,end:25.1,speaker:'차내 비상 방송',text:'승객 여러분께 안내 말씀드립니다.',emergency:true},
    {start:25.1,end:29,speaker:'차내 비상 방송',text:'열차 내에 문제가 발생하여 급정거합니다. 손잡이를 꼭 잡아 주십시오!',emergency:true},
    {start:29,end:30.7,speaker:'도윤',text:'어…? 잠깐, 뭐야—!',emergency:true}
  ];
  let introTexture, gameSeconds = 0, gameFade = 0;
  let muted = false;
  try { muted = localStorage.getItem('deadseoul-muted') === '1'; } catch (_) {}

  class Sound {
    constructor() { this.context = null; this.master = null; this.rail = null; this.nextClack = 0; this.nextAlarm = 0; this.counts={steps:0,zombieSteps:0,zombieGroans:0,bites:0};this.voices=new Map();this.voiceState='idle';this.biteState='idle'; }
    async unlock() {
      try {
        if (!this.context) {
          const Audio = window.AudioContext || window.webkitAudioContext;
          if (!Audio) return;
          this.context = new Audio();
          this.master = this.context.createGain();
          this.master.gain.value = muted ? 0 : window.DeadSeoulHorrorAudio.MASTER;
          const limiter=this.context.createDynamicsCompressor();limiter.threshold.value=-6;limiter.knee.value=10;limiter.ratio.value=12;limiter.attack.value=.004;limiter.release.value=.2;
          this.master.connect(limiter).connect(this.context.destination);
          this.horror=window.DeadSeoulHorrorAudio.create(this.context,this.master);
          this.voiceState='loading';
          fetch('assets/audio/zombie_1.mp3?v=0.14.0').then(r=>{if(!r.ok)throw new Error('Zombie audio '+r.status);return r.arrayBuffer();}).then(b=>this.context.decodeAudioData(b)).then(buffer=>{
            this.zombieClip=buffer;let peak=0;for(let ch=0;ch<buffer.numberOfChannels;ch++){const samples=buffer.getChannelData(ch);for(let i=0;i<samples.length;i++)peak=Math.max(peak,Math.abs(samples[i]));}
            this.voiceNormalize=Math.min(2,.85/Math.max(.01,peak));this.voiceState='ready';
          }).catch(error=>{this.voiceState='error';console.warn(error);});
          this.biteState='loading';
          fetch('assets/audio/bite.mp3?v=0.14.0').then(r=>{if(!r.ok)throw new Error('Bite audio '+r.status);return r.arrayBuffer();}).then(b=>this.context.decodeAudioData(b)).then(buffer=>{
            this.biteClip=buffer;let peak=0;for(let ch=0;ch<buffer.numberOfChannels;ch++){for(const sample of buffer.getChannelData(ch))peak=Math.max(peak,Math.abs(sample));}
            this.biteNormalize=Math.min(2,.9/Math.max(.01,peak));this.biteState='ready';if(this.pendingBite&&mode==='over')this.playBite();
          }).catch(error=>{this.biteState='error';console.warn(error);});
          const buffer = this.context.createBuffer(1, this.context.sampleRate * 3, this.context.sampleRate);
          const data = buffer.getChannelData(0); let brown = 0;
          for (let i = 0; i < data.length; i++) { brown = (brown + (Math.random() * 2 - 1) * .025) / 1.025; data[i] = brown * 5; }
          const source = this.context.createBufferSource(); source.buffer = buffer; source.loop = true;
          const filter = this.context.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 750;
          this.rail = this.context.createGain(); this.rail.gain.value = 0;
          source.connect(filter).connect(this.rail).connect(this.master); source.start();
        }
        await this.context.resume();
      } catch (_) { /* A silent prototype remains playable if audio is unavailable. */ }
    }
    setMuted(value) {
      muted = value;
      if (this.master) this.master.gain.setTargetAtTime(value ? 0 : window.DeadSeoulHorrorAudio.MASTER, this.context.currentTime, .04);
      try { localStorage.setItem('deadseoul-muted', value ? '1' : '0'); } catch (_) {}
      updateAudioLabel();
    }
    tone(hz, duration = .15, volume = .07, type = 'sine', endHz = hz) {
      if (!this.context) return;
      const c = this.context, t = c.currentTime;
      const oscillator = c.createOscillator(), gain = c.createGain();
      oscillator.type = type; oscillator.frequency.setValueAtTime(hz, t);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(15, endHz), t + duration);
      gain.gain.setValueAtTime(.0001, t); gain.gain.exponentialRampToValueAtTime(volume, t + .012);
      gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
      oscillator.connect(gain).connect(this.master); oscillator.start(t); oscillator.stop(t + duration + .02);
    }
    noise(duration, volume, frequency, pan=0) {
      if (!this.context) return;
      const c = this.context, t = c.currentTime, buffer = c.createBuffer(1, Math.ceil(c.sampleRate * duration), c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2);
      const source = c.createBufferSource(), gain = c.createGain(), filter = c.createBiquadFilter();
      source.buffer = buffer; filter.type = 'lowpass'; filter.frequency.value = frequency; gain.gain.value = volume;
      source.connect(filter).connect(gain);
      if(c.createStereoPanner){const panner=c.createStereoPanner();panner.pan.value=clamp(pan,-1,1);gain.connect(panner).connect(this.master);}else gain.connect(this.master);
      source.start(t);
    }
    footstep(running=false,quiet=false){
      this.counts.steps++;
      const volume=quiet?.015:running?.13:.085;
      this.noise(.11,volume,quiet?440:1100);this.tone(running?145:120,.09,volume*.5,'sine',55);
    }
    endingShout(){
      if(!this.context)return;
      this.counts.endingShouts=(this.counts.endingShouts??0)+1;
      const c=this.context,t=c.currentTime,duration=1.45,buffer=c.createBuffer(1,Math.ceil(c.sampleRate*duration),c.sampleRate),data=buffer.getChannelData(0);
      // A voiced open-vowel call, with breath, vocal formants and street echo.
      let phase=0,seed=731;
      for(let i=0;i<data.length;i++){
        const age=i/c.sampleRate,u=age/duration,f0=205+36*Math.sin(u*Math.PI)-48*u;
        phase+=2*Math.PI*f0/c.sampleRate;let voice=0;for(let k=1;k<=16;k++)voice+=Math.sin(phase*k)/k;
        seed=(seed*16807)%2147483647;
        const envelope=Math.min(1,age/.065)*Math.min(1,(duration-age)/.36);
        data[i]=(voice*.28+(seed/2147483647-.5)*.1)*envelope;
      }
      const source=c.createBufferSource(),bus=c.createGain(),echo=c.createDelay(.8),wet=c.createGain();source.buffer=buffer;bus.gain.value=.48;
      const filters=[750,1200,2600].map((frequency,i)=>{const f=c.createBiquadFilter();f.type='bandpass';f.frequency.value=frequency;f.Q.value=[5,7,10][i];source.connect(f).connect(bus);return f;});
      echo.delayTime.value=.27;wet.gain.value=.2;bus.connect(this.master);bus.connect(echo).connect(wet).connect(this.master);
      source.onended=()=>{setTimeout(()=>{source.disconnect();filters.forEach(f=>f.disconnect());bus.disconnect();echo.disconnect();wet.disconnect();},700);};source.start(t);
    }
    zombieSound(event,listener){
      if(!this.context)return;
      const distance=Math.hypot(event.x-listener.x,event.z-listener.z),volume=Math.max(0,1-distance/28)**2,pan=(event.x-listener.x)/9;
      if(event.type==='zombie-step'){this.counts.zombieSteps++;this.noise(.19,.13*volume,480,pan);return;}
      if(!this.zombieClip)return;
      const id=event.id??0,old=this.voices.get(id),aggressive=event.type==='zombie-roar';
      if(old){if(!aggressive||old.aggressive)return;old.gain.gain.setTargetAtTime(0,this.context.currentTime,.02);old.source.stop(this.context.currentTime+.08);}
      const source=this.context.createBufferSource(),gain=this.context.createGain(),panner=this.context.createStereoPanner();source.buffer=this.zombieClip;
      const voice={source,gain,panner,aggressive,x:event.x,z:event.z};
      source.connect(gain).connect(panner).connect(this.master);gain.gain.value=(aggressive?.65:.4)*Math.max(0,1-distance/38)**1.35*this.voiceNormalize;panner.pan.value=clamp(pan,-1,1);
      source.onended=()=>{if(this.voices.get(id)===voice)this.voices.delete(id);source.disconnect();gain.disconnect();panner.disconnect();};
      this.voices.set(id,voice);this.counts.zombieGroans++;source.start();

    }
    updateZombieVoices(actors,listener){
      if(!this.context||!this.voices.size)return;const t=this.context.currentTime;
      for(const [id,voice] of this.voices){
        const actor=actors?.find(a=>a.id===id&&a.active);
        if(!actor||!listener){voice.gain.gain.setTargetAtTime(0,t,.04);try{voice.source.stop(t+.15);}catch(_){}this.voices.delete(id);continue;}
        const d=Math.hypot(actor.x-listener.x,actor.z-listener.z);
        voice.gain.gain.setTargetAtTime((voice.aggressive?.65:.4)*Math.max(0,1-d/38)**1.35*this.voiceNormalize,t,.08);
        voice.panner.pan.setTargetAtTime(clamp((actor.x-listener.x)/9,-1,1),t,.08);
      }
    }
    playBite(){
      if(!this.context)return;
      if(!this.biteClip){this.pendingBite=true;return;}
      this.stopBite();const source=this.context.createBufferSource(),gain=this.context.createGain();source.buffer=this.biteClip;gain.gain.value=.75*this.biteNormalize;
      source.connect(gain).connect(this.master);source.onended=()=>{if(this.activeBite===source)this.activeBite=null;source.disconnect();gain.disconnect();};
      this.activeBite=source;this.counts.bites++;source.start();
    }
    stopBite(){this.pendingBite=false;if(this.activeBite){try{this.activeBite.stop();}catch(_){}this.activeBite=null;}}
    stopRail() { if (this.rail) this.rail.gain.setTargetAtTime(0, this.context.currentTime, .1); }
    tick(t, speed, alarm) {
      if (!this.context) return;
      if (this.rail) this.rail.gain.setTargetAtTime(.22 * speed, this.context.currentTime, .15);
      if (speed > .1 && t > this.nextClack) { this.noise(.08, .085 * speed, 380); this.nextClack = t + .43 / Math.max(.4, speed); }
      if (alarm && t > this.nextAlarm) { this.tone(650, .65, .09, 'triangle', 930); this.nextAlarm = t + 1.3; }
    }
  }
  const sound = new Sound();
  function updateAudioLabel() {
    $('audio-toggle').textContent = muted ? '소리 꺼짐' : '소리 켜짐';
    $('audio-toggle').setAttribute('aria-pressed', String(muted));
    if(presentation)presentation.setMuted(muted);
  }
  updateAudioLabel();

  function loadImage(name, src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => { images[name] = image; resolve(); };
      image.onerror = () => reject(new Error(`이미지를 불러오지 못했습니다: ${src}`));
      image.src = `${src}?v=0.1.7`;
    });
  }

  function footContacts(pixels, imageWidth, bounds) {
    const startY = bounds.y + Math.floor(bounds.h * .79), visited = new Set(), parts = [];
    const opaque = (x,y) => x >= bounds.x && x < bounds.x + bounds.w && y >= startY && y < bounds.y + bounds.h && pixels[(y*imageWidth+x)*4+3]>200;
    for(let y=startY;y<bounds.y+bounds.h;y++)for(let x=bounds.x;x<bounds.x+bounds.w;x++){
      const key=y*imageWidth+x;if(visited.has(key)||!opaque(x,y))continue;
      const pending=[[x,y]],points=[];visited.add(key);let bottom=y;
      for(let i=0;i<pending.length;i++){
        const [px,py]=pending[i];points.push([px,py]);bottom=Math.max(bottom,py);
        for(const [nx,ny] of [[px-1,py],[px+1,py],[px,py-1],[px,py+1]]){
          const nk=ny*imageWidth+nx;if(!visited.has(nk)&&opaque(nx,ny)){visited.add(nk);pending.push([nx,ny]);}
        }
      }
      if(points.length<12)continue;
      const sole=points.filter(p=>p[1]>=bottom-Math.max(1,Math.round(bounds.h*.012)));
      const left=Math.min(...sole.map(p=>p[0])),right=Math.max(...sole.map(p=>p[0]));
      parts.push({x:(left+right+1)/2-bounds.x,y:bottom+1-bounds.y,width:right-left+1,count:points.length});
    }
    parts.sort((a,b)=>b.count-a.count);
    const shoes=parts.slice(0,2).filter(p=>p.count>=parts[0].count*.12);
    const ground=shoes.length?Math.max(...shoes.map(p=>p.y)):bounds.h;
    return {groundY:ground,feet:shoes.filter(p=>ground-p.y<bounds.h*.055)};
  }

  // Common atlas rig: hip pivot, a sole-based ground line, and planted foot
  // contacts. Breathing uses 4 columns, motion 8, actions 6.
  function prepareSheet(name, columns = 8, rows = 4) {
    const image = images[name], off = document.createElement('canvas');
    off.width = image.width; off.height = image.height;
    const c = off.getContext('2d', { willReadFrequently: true }); c.drawImage(image, 0, 0);
    const texture = c.getImageData(0, 0, off.width, off.height), pixels = texture.data, frames = [];
    // Strip the warm daylight saturation the sprites were generated with, but
    // keep their value: tinting and darkening belong to the runtime grade in
    // sprite(), where nearby lamps can modulate them. Alpha stays intact.
    for (let i = 0; i < pixels.length; i += 4) {
      if (!pixels[i + 3]) continue;
      const luminance = pixels[i] * .2126 + pixels[i + 1] * .7152 + pixels[i + 2] * .0722;
      for (let k = 0; k < 3; k++) pixels[i + k] = Math.round(luminance + (pixels[i + k] - luminance) * .62);
    }
    c.putImageData(texture, 0, 0);
    for (let row = 0; row < rows; row++) {
      frames[row] = [];
      for (let col = 0; col < columns; col++) {
        const x0 = Math.round(col * image.width / columns), x1 = Math.round((col + 1) * image.width / columns);
        const y0 = Math.round(row * image.height / rows), y1 = Math.round((row + 1) * image.height / rows);
        let left = x1, top = y1, right = x0, bottom = y0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
          if (pixels[(y * image.width + x) * 4 + 3] > 200) {
            left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
          }
        }
        const hipColumns = [];
        if (right >= left) {
          const hipTop=top+Math.round((bottom-top+1)*.57),hipBottom=top+Math.round((bottom-top+1)*.68);
          for (let y = hipTop; y < hipBottom; y++) for (let x = left; x <= right; x++) {
            if (pixels[(y * image.width + x) * 4 + 3] > 200) hipColumns.push(x+.5);
          }
        }
        hipColumns.sort((a,b)=>a-b);
        const f=right>=left?{x:left,y:top,w:right-left+1,h:bottom-top+1}:{x:x0,y:y0,w:x1-x0,h:y1-y0};
        f.anchorX=hipColumns.length?hipColumns[Math.floor(hipColumns.length/2)]-f.x:f.w/2;
        Object.assign(f,footContacts(pixels,image.width,f));
        frames[row][col]=f;
      }
    }
    const logicalHeight=name.startsWith('student')?PIXELS.studentHeight:PIXELS.zombieHeight;
    // All poses become SAME-DENSITY logical atlases once at load time. The
    // different source-to-logical factors never survive into animation draws.
    const packed=document.createElement('canvas');
    packed.width=columns*PIXELS.cellWidth;packed.height=rows*PIXELS.cellHeight;
    const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
    // Calibrate a full, upright body, NEVER the top quarter of an action:
    // raised fists, different hair widths and backpacks made that estimate
    // shrink the entire actor to 33-40px instead of the idle's 46px.
    const referenceHeight=row=>{
      if(name.endsWith('Motion'))return median(frames[row%3].map(f=>f.h));
      if(name.endsWith('Action'))return median([0,4,5].map(col=>frames[row>=3&&row<6?row:row%3][col].h));
      return median(frames[row].map(f=>f.h));
    };
    const pc=packed.getContext('2d');
    const normalized=frames.map((row,r)=>row.map((f,col)=>{
      const corpse=name==='zombieCorpse';
      const neutral=referenceHeight(r),factor=logicalHeight/(corpse?f.w:name.endsWith('Idle')?f.h:neutral);
      const patch=areaResample(pixels,image.width,f,Math.max(1,Math.round(f.w*factor)),Math.max(1,Math.round(f.h*factor)));
      const left=PIXELS.rootX-Math.round(corpse?patch.width/2:f.anchorX*factor),top=PIXELS.groundY-Math.round(corpse?patch.height/2:f.groundY*factor);
      if(left<0||top<0||left+patch.width>PIXELS.cellWidth||top+patch.height>PIXELS.cellHeight)throw new Error(`${name}: sprite exceeds canonical cell`);
      const tile=pc.createImageData(patch.width,patch.height);tile.data.set(patch.data);
      pc.putImageData(tile,col*PIXELS.cellWidth+left,r*PIXELS.cellHeight+top);
      return{x:col*PIXELS.cellWidth,y:r*PIXELS.cellHeight,w:PIXELS.cellWidth,h:PIXELS.cellHeight,
        anchorX:PIXELS.rootX,groundY:PIXELS.groundY,
        pixelHeight:patch.height,pixelWidth:patch.width,
        contentX:left-PIXELS.rootX,contentY:top-PIXELS.groundY,
        feet:corpse?[]:f.feet.map(p=>({x:left+Math.round(p.x*factor),y:top+Math.round(p.y*factor),width:Math.max(1,Math.round(p.width*factor))}))};
    }));
    sheets[name] = { image:packed,frames:normalized,standardHeight:logicalHeight,columns };
  }

  function prepareMap(){
    const image=images.map,source=document.createElement('canvas');source.width=image.width;source.height=image.height;
    const c=source.getContext('2d',{willReadFrequently:true});c.drawImage(image,0,0);
    const pixels=c.getImageData(0,0,image.width,image.height).data;
    const patch=areaResample(pixels,image.width,{x:0,y:0,w:image.width,h:image.height},Math.round(world.w/PIXELS.worldPerPixel),Math.round(world.h/PIXELS.worldPerPixel));
    preparedMap=document.createElement('canvas');preparedMap.width=patch.width;preparedMap.height=patch.height;
    const p=preparedMap.getContext('2d'),tile=p.createImageData(patch.width,patch.height);tile.data.set(patch.data);p.putImageData(tile,0,0);
    prepareMapLayers(patch);
  }

  function prepareMapLayers(map){
    const scale=PIXELS.worldPerPixel;
    const pixel=(x,y)=>map.data.subarray((y*map.width+x)*4,(y*map.width+x)*4+4);
    function layer(id,kind,x,y,width,height,data,depth){
      const image=document.createElement('canvas');image.width=width;image.height=height;
      image.dataset.worldLayer=id;
      const c=image.getContext('2d'),tile=c.createImageData(width,height);tile.data.set(data);c.putImageData(tile,0,0);
      return{id,kind,image,x,y,w:width*scale,h:height*scale,depth};
    }
    for(const s of terrain.surfaces.filter(s=>s.kind==='ramp')){
      const width=Math.round(s.w/scale),baseHeight=Math.round(s.h/scale),peak=Math.ceil(s.z/scale),height=baseHeight+peak;
      const data=new Uint8ClampedArray(width*height*4),sx=Math.round(s.x/scale),sy=Math.round(s.y/scale);
      for(let x=0;x<width;x++){
        const offset=Math.round(peak-terrain.heightAt(s,s.x+(x+.5)*scale)/scale);
        for(let y=0;y<baseHeight;y++)data.set(pixel(sx+x,sy+y),((y+offset)*width+x)*4);
        for(let y=baseHeight+offset;y<height;y++)data.set([29,44,51,255],(y*width+x)*4);
      }
      rampArt.push(layer(s.id,'ramp',s.x,s.y-peak*scale,width,height,data));
    }
    for(const s of terrain.lowerSeats){
      const sx=Math.round(s.x/scale),sy=320,width=Math.round(s.w/scale),height=48;
      const mask=new Uint8Array(width*height),data=new Uint8ClampedArray(width*height*4);
      for(let y=0;y<height;y++)for(let x=0;x<width;x++){
        const [r,g,b]=pixel(sx+x,sy+y);mask[y*width+x]=b>28&&b>r*1.25&&b>g*1.1?1:0;
      }
      for(let y=0;y<height;y++)for(let x=0;x<width;x++){
        const near=mask[y*width+x]||[-1,0,1].some(dy=>[-1,0,1].some(dx=>x+dx>=0&&x+dx<width&&y+dy>=0&&y+dy<height&&mask[(y+dy)*width+x+dx]));
        if(near)data.set(pixel(sx+x,sy+y),(y*width+x)*4);
      }
      foregroundArt.push(layer(s.id,'seat',sx*scale,sy*scale,width,height,data,s.y));
    }
    const posts=[290,597,980,1285,1710,2050,2410,2705];
    posts.forEach((worldX,index)=>{
      const rough=Math.round(worldX/scale);let centre=rough,best=-1;
      // Align the narrow rod to its actual metal pixels in the map.
      for(let x=rough-8;x<=rough+8;x++){
        let score=0;
        for(let y=110;y<193;y++){
          const [r,g,b]=pixel(x,y),lo=Math.min(r,g,b),hi=Math.max(r,g,b);
          if(lo>48&&hi-lo<65)score+=lo;
        }
        if(score>best){best=score;centre=x;}
      }
      const width=7,height=110,sx=centre-3,sy=100,data=new Uint8ClampedArray(width*height*4);
      for(let y=0;y<height;y++)for(let x=0;x<width;x++){
        const half=y<6?2:y>height-9?3:1;
        if(Math.abs(x-3)<=half)data.set(pixel(sx+x,sy+y),(y*width+x)*4);
      }
      foregroundArt.push(layer('pole-north-'+index,'pole',sx*scale,sy*scale,width,height,data,560));
    });
  }

  function prepareIntro() {
    const image = images.intro;
    introTexture = document.createElement('canvas'); introTexture.width = image.width; introTexture.height = image.height;
    const c = introTexture.getContext('2d', { willReadFrequently: true }); c.drawImage(image, 0, 0);
    const data = c.getImageData(0, 0, image.width, image.height), p = data.data;
    // Window glass is a translucent generated material. Treat its pale veil as
    // a transparent window in the runtime compositor; retain opaque passengers.
    for (let y = Math.floor(image.height * .35); y < image.height * .55; y++) {
      for (let x = Math.floor(image.width * .095); x < image.width * .91; x++) {
        const i = (y * image.width + x) * 4;
        if (p[i+3] < 225 && p[i] > 180 && p[i+1] > 180 && p[i+2] > 180) p[i+3] = 0;
      }
    }
    c.putImageData(data, 0, 0);
  }

  function show(id, value) { $(id).classList.toggle('hidden', !value); }
  function healthUI(hp){$('hud').classList.toggle('low-health',hp<=25);}
  function layers(active) {
    for (const id of ['title', 'cinema', 'hud', 'inventory', 'pause', 'gameover']) show(id, active.includes(id));
    $('app').dataset.mode = mode;
    if(game3D)game3D.setVisible(mode==='game'||mode==='over');
    if(presentation)presentation.setMode(mode);
  }
  function isFirstPerson(){return playPerspective==='first'&&!!game3D;}
  function canLookFirstPerson(){return isFirstPerson()&&mode==='game'&&!paused&&!bagOpen&&!game3D.ending&&game3D.player.hp>0;}
  function releaseFirstPerson(){fpsDragging=false;if(document.pointerLockElement===$('screen3d'))document.exitPointerLock();}
  function requestFirstPerson(){
    if(!canLookFirstPerson()||document.pointerLockElement===$('screen3d'))return;
    const fallback=()=>{if(!fpsLockWarned){fpsLockWarned=true;toast('마우스 시점: 화면을 누른 채 드래그해도 둘러볼 수 있습니다.',4);}};
    if(!$('screen3d').requestPointerLock){fallback();return;}
    try{const pending=$('screen3d').requestPointerLock();pending?.catch(fallback);}catch{fallback();}
  }
  function syncFirstPersonUI(){
    const first=isFirstPerson(),active=canLookFirstPerson();$('app').dataset.perspective=first?'first':'third';
    show('fps-sight',active&&!game3D.tutorial?.dialogue?.blocking);
    show('fps-lock-hint',active&&document.pointerLockElement!==$('screen3d')&&!fpsDragging&&!game3D.tutorial?.dialogue?.blocking);
    if(lastControlsPerspective!==first){
      lastControlsPerspective=first;$('movement-control').innerHTML=first?'<kbd>W A S D</kbd> 이동':'<kbd>↑ ← ↓ →</kbd> 이동';
      $('camera-control').innerHTML=first?'<kbd>마우스</kbd> 시점':'<kbd>V</kbd> 90° 회전';
    }
  }
  function startWithPerspective(view){if(!ready||view==='first'&&!game3D)return;playPerspective=view;game3D?.setPerspective(view);startIntro();}
  function resetCinemaUI() {
    $('eyelid-top').style.height = $('eyelid-bottom').style.height = '0%';
    $('impact-flash').style.opacity = $('blackout').style.opacity = 0;
    $('dialog').classList.remove('emergency');
    currentLine = ''; show('dialog', false);
  }
  function startIntro() {
    sound.stopBite();
    survivorUI?.close();
    if (!ready) return;
    releaseFirstPerson();
    if(isFirstPerson()){resetCinemaUI();sound.unlock();startGame();requestFirstPerson();return;}
    keys.clear(); mode = 'intro'; elapsed = 0; paused = false; bagOpen = false;
    introEvents = new Set(); sound.nextAlarm = 0; sound.nextClack = 0;
    resetCinemaUI(); layers(['cinema']); sound.unlock();
  }
  function toTitle() {
    releaseFirstPerson();playPerspective='third';game3D?.setPerspective('third');show('station-ending',false);
    sound.stopBite();
    survivorUI?.close();
    keys.clear(); mode = 'title'; paused = false; bagOpen = false;
    sound.stopRail(); resetCinemaUI(); layers(['title']);
  }
  function startGame(restore=false) {
    sound.stopBite();
    survivorUI?.close();
    if (!ready) return;
    mode = 'game'; gameSeconds = 0; gameFade = 1; paused = false; bagOpen = false;deathTime=0;
    $('hud').classList.remove('death-scene');
    sound.stopRail(); keys.clear(); layers(['hud']);
    player = { x: 660, y: 674, face: 0, hp: 100, moving: false, running: false, distance: 0, idleTime: 0, stepBeat: 0, attack: 0, attackId: 0, hurt: 0, cooldown: 0, jump: 0, jumpHeight: 0 };
    zombie = { x: 2450, y: 674, face: 1, hp: 100, moving: false, rushing: false, distance: 0, idleTime: 0, attack: 0, cooldown: 0, hurt: 0, hitId: -1, attackHit: false, corpseRemoved: false };
    terrain.init(player);terrain.init(zombie);
    if(game3D){if(restore===true)game3D.respawn();else game3D.reset();}
    cameraX = player.x; cameraY = player.y - 54; impact = 0; punchHits = 0;
    healthUI(100);
    $('stealth-status').textContent='';
    $('toast').textContent='';toastUntil=0;$('toast').style.opacity=0;
    if(!game3D)toast('Space로 위쪽 좌석에 올라갈 수 있다. 아래 좌석 앞은 막혀 있다.',6);
    syncTutorialUI();
  }
  function once(name, fn) { if (!introEvents.has(name)) { introEvents.add(name); fn(); } }
  function dialog(speaker, text, t, emergency = false) {
    show('dialog', !!text);
    if (!text) { currentLine = ''; return; }
    if (currentLine !== text) { currentLine = text; lineSince = t; $('speaker').textContent = speaker; }
    $('dialog').classList.toggle('emergency', emergency);
    $('line').textContent = text.slice(0, Math.floor((t - lineSince) * (emergency ? 25 : 17)) + 1);
  }
  function advanceIntroDialogue() {
    const active=introDialogue.find(line=>elapsed>=line.start&&elapsed<line.end);
    if(active&&$('line').textContent!==active.text){
      lineSince=elapsed-active.text.length/(active.emergency?25:17);
    }else{
      const next=introDialogue.find(line=>line.start>elapsed);
      if(!next&&!active)return;
      elapsed=next?next.start:30.7;
      currentLine='';
    }
    renderIntro(elapsed);
  }

  function outside(t, tunnel, speed) {
    const brakeTime = clamp((t - 29) / 2, 0, 1);
    const travel = t < 29 ? t : 29 + 2 * (brakeTime - brakeTime ** 3 + .5 * brakeTime ** 4);
    ctx.fillStyle = '#9aafb1'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#a9bbba'; ctx.fillRect(0, 230, W, 175);
    ctx.fillStyle = '#748e9b'; ctx.fillRect(0, 405, W, 250);
    const far = (travel * 14) % 70;
    for (let i = -1; i < 27; i++) {
      const x = i * 68 - far, h = 38 + ((i + 29) * 37 % 87);
      ctx.fillStyle = i % 2 ? '#71888d' : '#80969a'; ctx.fillRect(x, 405-h, 47, h);
      ctx.fillStyle = '#adc0bf';
      for (let k=0;k<4;k++) ctx.fillRect(x+7+k*9, 414-h, 3, Math.max(2,h-18));
    }
    ctx.fillStyle = '#adbfbc';
    for (let i=0;i<50;i++) { const x=(i*107+travel*25)%W; ctx.fillRect(x,440+(i*37)%125,25+(i%4)*9,2); }
    // Parallax bridge beams move faster than the far shore and the water.
    const offset = (travel * 310) % 390;
    ctx.fillStyle='#344b53'; ctx.fillRect(0,425,W,13);ctx.fillRect(0,566,W,16);
    for(let i=-1;i<6;i++) {
      const x=i*390-offset;
      ctx.fillRect(x,262,19,330);
      ctx.beginPath();ctx.moveTo(x+8,282);ctx.lineTo(x+385,568);ctx.lineTo(x+368,578);ctx.lineTo(x-5,295);ctx.fill();
    }
    if (tunnel > 0) {
      ctx.save(); ctx.globalAlpha=tunnel;
      ctx.fillStyle='#080e14';ctx.fillRect(0,0,W,H);
      const wallShift=(travel*500)%200;
      ctx.fillStyle='#152027';for(let i=-1;i<10;i++)ctx.fillRect(i*200-wallShift,270,6,330);
      ctx.fillStyle='#4d5d58';for(let i=-1;i<4;i++)ctx.fillRect(i*680-(travel*500)%680,350,53,7);
      ctx.restore();
    }
  }

  function renderIntro(t) {
    sceneCanvas(false);
    const tunnel = smooth((t-17.3)/2.7), braking=smooth((t-29)/2), speed=1-braking;
    sound.tick(t, speed, t>=22 && t<30.9);
    const smallShake = reducedMotion ? 0 : 1;
    let sx = Math.sin(t*30)*.9*speed, sy = Math.sin(t*22)*1.3*speed;
    if(t>10.5&&t<21.5)sy+=Math.pow(Math.max(0,Math.sin((t-10.5)*1.8)),3)*10;
    if(t>=29 && t<31.4) { const strength=(1-clamp((t-29)/2.4,0,1))*22; sx+=Math.sin(t*71)*strength;sy+=Math.sin(t*93)*strength*.5; }
    ctx.save();ctx.translate(sx*smallShake,sy*smallShake);
    outside(t,tunnel,speed);
    const zoom=1+smooth(t/20)*.075;
    ctx.save();ctx.translate(W/2,H/2);ctx.scale(zoom,zoom);ctx.translate(-W/2,-H/2);
    ctx.drawImage(introTexture,0,0,W,H);ctx.restore();
    ctx.fillStyle=`rgba(3,10,17,${.08+tunnel*.33})`;ctx.fillRect(0,0,W,H);
    if(t>=22 && t<31.4) {ctx.fillStyle=`rgba(139,27,22,${.10+.08*(.5+.5*Math.sin(t*4))})`;ctx.fillRect(0,0,W,H);}
    ctx.restore();
    const activeLine=introDialogue.find(line=>t>=line.start&&t<line.end);
    dialog(activeLine?.speaker??'',activeLine?.text??'',t,!!activeLine?.emergency);
    let closure=0;
    for(const [start,duration,amount] of [[11.3,1.7,.64],[14.8,2.4,.93],[18.2,3.0,1]]) {
      const f=(t-start)/duration;if(f>=0&&f<=1)closure=Math.max(closure,Math.pow(Math.sin(f*Math.PI),.65)*amount);
    }
    $('eyelid-top').style.height = `${closure*53}%`;
    $('eyelid-bottom').style.height = `${closure*51}%`;
    if(t>=22)once('announcement',()=>sound.tone(990,.15,.065));
    if(t>=29)once('brakes',()=>{sound.noise(2.3,.22,2800);sound.tone(1000,2,.05,'sawtooth',140);});
    if(t>=30.7)once('collision',()=>{sound.noise(1.7,.7,550);sound.tone(95,1.5,.32,'triangle',25);});
    $('impact-flash').style.opacity=reducedMotion?0:(t>=30.7&&t<30.9?(30.9-t)*3.5:0);
    $('blackout').style.opacity=smooth((t-30.9)/.5);
    if(t>=36)startGame();
  }

  const world = { w: 3000, h: 1200 };
  const zones=terrain.floors;
  function moveActor(a,dx,dy) {terrain.move(a,dx,dy);}
  function faceFrom(dx,dy,fallback=0) {if(Math.abs(dx)+Math.abs(dy)<.01)return fallback;return Math.abs(dx)>Math.abs(dy)?(dx<0?1:2):(dy<0?3:0);}
  function direction(face) {return [[0,1],[-1,0],[1,0],[0,-1]][face];}
  function toast(text,seconds=3) {$('toast').textContent=text;toastUntil=gameSeconds+seconds;$('toast').style.opacity=1;}
  const survivorUI=window.DeadSeoulUI?.create({
    getGame:()=>game3D,
    canOpen:()=>mode==='game'&&!paused&&!!game3D&&!game3D.ending&&game3D.player.hp>0&&!game3D.player.prying&&!game3D.tutorial?.dialogue?.blocking,
    onPanelChange:panel=>{bagOpen=!!panel;keys.clear();if(panel)releaseFirstPerson();else requestFirstPerson();},
    notify:toast
  });
  function renderBag(){survivorUI?.update();}
  function toggleBag(){
    if(game3D){survivorUI?.open('bag');return;}
    if(mode!=='game'||paused||!player.grounded||player.jump>0||player.attack>0)return;
    bagOpen=!bagOpen;bagTime=0;keys.clear();show('inventory',bagOpen);
  }
  function jump() {
    if(game3D){if(mode==='game'&&!paused&&!bagOpen)game3D.jump();return;}
    if(mode!=='game'||paused||bagOpen||player.jump>0||player.attack>0)return;
    if(!terrain.jump(player))return;
    sound.noise(.07,.035,800);
  }
  function setPause(value) {
    if(mode!=='game')return;
    paused=value;keys.clear();show('pause',value);sound.stopRail();
    if(value)releaseFirstPerson();else requestFirstPerson();
  }
  function syncTutorialUI(){
    if(!game3D)return;
    const speech=game3D.tutorial?.dialogue;
    show('flashlight-control',!!game3D.player.hasFlashlight);
    show('play-dialogue',!!speech);
    $('play-line').textContent=speech?.text??'';
    show('play-dialogue-next',!!speech?.blocking);
    const waypoint=game3D.switchWaypoint,marker=$('switch-waypoint');show('switch-waypoint',!!waypoint);
    if(waypoint){
      marker.style.left=waypoint.x+'px';marker.style.top=waypoint.y+'px';marker.style.setProperty('--waypoint-angle',waypoint.angle+'deg');
      marker.classList.toggle('at-edge',waypoint.edge);
      const distance=Math.round(waypoint.meters)+' M';if($('switch-distance').textContent!==distance)$('switch-distance').textContent=distance;
    }
  }
  function gameOver(){
    mode='over';deathTime=0;keys.clear();
    releaseFirstPerson();
    const saved=!!game3D?.checkpoint.active;
    $('death-return').textContent=saved?'문을 열기 직전의 저장 지점으로 돌아갑니다.':'지하철에는 저장 지점이 없습니다. 처음부터 다시 시작합니다.';
    $('retry').textContent=saved?'저장 지점에서 계속':'지하철 다시 시작';
    layers(['hud']);show('play-dialogue',false);$('hud').classList.add('death-scene');
  }
  function updateGame(dt) {
    if(paused)return;
    if(survivorUI?.panel){survivorUI.update();return;}
    gameSeconds+=dt;bagTime+=dt;gameFade=Math.max(0,gameFade-dt*.55);
    if(game3D){
      game3D.update(dt,keys,bagOpen);
      const ending=game3D.ending;
      show('station-ending',!!ending);$('hud').classList.toggle('hidden',!!ending);
      if(ending){keys.clear();releaseFirstPerson();$('ending-subtitle').textContent=ending.subtitle;$('ending-cut').style.opacity=ending.cutOpacity;show('ending-finish',ending.showTitle);$('ending-finish').style.opacity=ending.fade;$('ending-title').disabled=!ending.complete;}
      for(const e of game3D.events()){
        if(e.type==='ending-shout')sound.endingShout();
        if(e.type==='ending-reveal')sound.tone(48,.85,.035,'sine',32);
        if(e.type==='ending-heard')sound.zombieSound({...e,type:'zombie-groan'},game3D.player);
        if(e.type==='notice')survivorUI?.open('notice');
        else if(e.text&&(!game3D.tutorial||game3D.player.z< -3.5))toast(e.text,e.type==='station-escape'?12:4);
        if(e.type==='step'||e.type==='quiet-step')sound.footstep(e.running,e.type==='quiet-step');
        if(e.type==='zombie-step'||e.type==='zombie-groan'||e.type==='zombie-roar')sound.zombieSound(e,game3D.player);
        if(e.type==='switch'||e.type==='flashlight-toggle')sound.noise(.055,.04,1600);
        if(e.type==='zombie-leap')sound.noise(.3,.12,1300);
        if(e.type==='zombie-wall-impact'){sound.noise(.45,.25,550);sound.tone(75,.3,.1,'sine',32);}
        if(e.type==='vend'){sound.tone(150,.25,.035,'sawtooth',90);sound.noise(.16,.04,750);}
        if(e.type==='drink-land')sound.noise(.07,.045,950);
        if(e.type==='drink')sound.tone(420,.16,.03,'sine',650);
        if(e.type==='jump')sound.noise(.07,.035,800);
        if(e.type==='land')sound.noise(.08,.045,420);
        if(e.type==='swing')sound.noise(.14,.09,1400);
        if(e.type==='crowbar-swing')sound.noise(.22,.12,1900);
        if(e.type==='crowbar-hit'){sound.noise(.18,.24,580);sound.tone(210,.16,.08,'triangle',65);}
        if(e.type==='pickup'){sound.tone(650,.12,.045);sound.noise(.12,.04,2300);}
        if(e.type==='pry-start'||e.type==='pry-creak'){sound.noise(.3,.075,1200);sound.tone(330,.38,.045,'sawtooth',130);}
        if(e.type==='card-accepted'){sound.tone(880,.12,.05);sound.tone(1175,.18,.04);}
        if(e.type==='card-denied')sound.tone(180,.25,.06,'square',140);
        if(e.type==='door-open'||e.type==='exit-open'){sound.noise(.65,.15,650);sound.tone(170,.45,.065,'sawtooth',48);}
        if(e.type==='hit'||e.type==='hurt')sound.noise(.2,.18,430);
        if(e.type==='death')sound.playBite();
      }
      healthUI(game3D.player.hp);
      syncTutorialUI();
      $('stealth-status').textContent=game3D.player.crouching?'은신 자세 · 정면 시야 주의':'';
      survivorUI?.update();
      $('sight-status').textContent='';
      $('toast').style.opacity=gameSeconds<toastUntil?1:0;
      $('interact-prompt').textContent=game3D.interactionHint;show('interact-prompt',!!game3D.interactionHint);
      if(game3D.player.hp<=0)gameOver();
      return;
    }
    impact=Math.max(0,impact-dt*2);player.hurt=Math.max(0,player.hurt-dt);
    player.cooldown=Math.max(0,player.cooldown-dt);player.attack=Math.max(0,player.attack-dt);
    const landing=terrain.tick(player,dt);
    if(zombie.hp>0)terrain.tick(zombie,dt);
    if(landing==='land'){sound.noise(.07,.045,420);if(player.surface!=='floor')toast('발판 위에 착지했다. 여기서 다시 점프하거나 내려갈 수 있다.',3);}
    if(landing==='recover'){keys.clear();toast('발을 헛디뎠다. 마지막으로 딛고 있던 곳으로 돌아왔다.',3);}
    let dx=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0);
    let dy=(keys.has('KeyS')||keys.has('ArrowDown')?1:0)-(keys.has('KeyW')||keys.has('ArrowUp')?1:0);
    if(bagOpen||player.attack>0){dx=0;dy=0;}
    player.moving=!!(dx||dy);player.running=keys.has('ShiftLeft')||keys.has('ShiftRight');
    if(player.moving){
      const n=Math.hypot(dx,dy);dx/=n;dy/=n;player.face=faceFrom(dx,dy,player.face);
      const oldX=player.x,oldY=player.y;
      moveActor(player,dx*(player.running?270:135)*dt,dy*(player.running?270:135)*dt);
      const traveled=Math.hypot(player.x-oldX,player.y-oldY);player.moving=traveled>.01;player.distance+=traveled;
      if(player.moving){
        player.idleTime=0;
        const stride=player.running?134:94;
        const beat=Math.floor(player.distance/(stride/2));
        if(beat!==player.stepBeat){if(player.jump===0)sound.noise(.055,player.running?.055:.03,620);player.stepBeat=beat;}
      }
    }
    if(!player.moving){player.idleTime+=dt;player.distance=0;player.stepBeat=0;}
    if(zombie.hp>0){
      zombie.hurt=Math.max(0,zombie.hurt-dt);zombie.cooldown=Math.max(0,zombie.cooldown-dt);
      const zx=player.x-zombie.x,zy=player.y-zombie.y,d=Math.hypot(zx,zy);
      zombie.face=faceFrom(zx,zy,zombie.face);zombie.moving=false;zombie.rushing=d<220;
      if(zombie.attack>0){
        zombie.attack-=dt;
        if(zombie.attack<.50&&zombie.attack>.30&&!zombie.attackHit){zombie.attackHit=true;if(d<100&&player.hurt<=0&&Math.abs(player.z-zombie.z)<36){player.hp=Math.max(0,player.hp-18);player.hurt=1;impact=.4;moveActor(player,zx/Math.max(d,1)*27,zy/Math.max(d,1)*27);sound.noise(.25,.17,400);healthUI(player.hp);toast('물렸다! 거리를 벌려야 한다.');}}
      }else if(d<760&&zombie.hurt<=0){
        if(d>77){const oldX=zombie.x,oldY=zombie.y;moveActor(zombie,zx/d*(d<220?139:86)*dt,zy/d*(d<220?139:86)*dt);const traveled=Math.hypot(zombie.x-oldX,zombie.y-oldY);zombie.moving=traveled>.01;zombie.distance+=traveled;}
        else if(zombie.cooldown<=0){zombie.attack=.85;zombie.attackHit=false;zombie.cooldown=1.8;sound.tone(85,.3,.05,'sawtooth',48);}
      }
      if(zombie.moving)zombie.idleTime=0;else{zombie.idleTime+=dt;zombie.distance=0;}
      if(player.attack>.16&&player.attack<.32&&zombie.hitId!==player.attackId){
        const [fx,fy]=direction(player.face),alignment=(zx*fx+zy*fy)/Math.max(d,1);
        if(d<145&&alignment<-.4&&Math.abs(player.z-zombie.z)<36){
          zombie.hitId=player.attackId;zombie.hp=Math.max(0,zombie.hp-25);zombie.hurt=.55;zombie.attack=0;zombie.cooldown=.9;punchHits++;
          if(zombie.hp>0)moveActor(zombie,-zx/Math.max(d,1)*55,-zy/Math.max(d,1)*55);
          else{zombie.moving=false;zombie.rushing=false;zombie.hurt=0;zombie.vz=0;}
          sound.noise(.2,.25,430);impact=.16;
          toast(zombie.hp>0?'주먹이 닿았다. 잠깐의 틈이 생겼다.':'감염자가 쓰러졌다. 객실은 잠시 조용해졌다.');
        }
      }
    }
    if(player.hp<=0){mode='over';keys.clear();layers(['hud','gameover']);}
    // Keep the protagonist's body center at screen center in BOTH axes. Never
    // clamp to the map rectangle: outside the supplied map is simply black.
    cameraX=player.x;cameraY=player.y-player.supportZ-54;
    if(zombie.hp<=0&&!zombie.corpseRemoved){
      const f=sheets.zombieCorpse.frames[0][0],scale=PIXELS.worldPerPixel;
      const x=pixelSnap(zombie.x),y=pixelSnap(zombie.y-zombie.z);
      const left=x+f.contentX*scale,top=y+f.contentY*scale;
      // Remove only once the entire corpse has left the actual camera view.
      if(left+f.pixelWidth*scale<cameraX-W/2||left>cameraX+W/2||top+f.pixelHeight*scale<cameraY-H/2||top>cameraY+H/2){
        zombie.corpseRemoved=true;zombie.renderPose=null;
      }
    }
    $('toast').style.opacity=gameSeconds<toastUntil?1:0;
  }

  // The map art already paints its own emergency practicals. Find those warm
  // emissive blobs once at load time and reuse them as the scene's light rig,
  // so character lighting can never drift away from the painted fixtures.
  function prepareLights(){
    const image=images.map,off=document.createElement('canvas');
    off.width=image.width;off.height=image.height;
    const c=off.getContext('2d',{willReadFrequently:true});c.drawImage(image,0,0);
    const p=c.getImageData(0,0,off.width,off.height).data;
    const scaleX=world.w/off.width,scaleY=world.h/off.height;
    const seen=new Uint8Array(off.width*off.height),found=[];
    const warm=(x,y)=>{
      if(x<0||y<0||x>=off.width||y>=off.height)return false;
      const i=(y*off.width+x)*4;return p[i]>95&&p[i]-p[i+2]>45&&p[i]-p[i+1]>40;
    };
    for(let y=0;y<off.height;y++)for(let x=0;x<off.width;x++){
      const key=y*off.width+x;
      if(seen[key]||!warm(x,y))continue;
      const pending=[[x,y]];seen[key]=1;
      let sumX=0,sumY=0,weight=0;
      for(let i=0;i<pending.length;i++){
        const [px,py]=pending[i],red=p[(py*off.width+px)*4];
        sumX+=px*red;sumY+=py*red;weight+=red;
        for(const [nx,ny] of [[px-1,py],[px+1,py],[px,py-1],[px,py+1]]){
          const nk=ny*off.width+nx;
          if(!seen[nk]&&warm(nx,ny)){seen[nk]=1;pending.push([nx,ny]);}
        }
      }
      if(pending.length<60)continue;
      // A bigger fixture throws further, but every lamp here is a small
      // battery practical — never a floodlight. Radii are deliberately tight:
      // most of the platform must stay in tunnel ambient so the lit pockets
      // read as pockets.
      found.push({x:sumX/weight*scaleX,y:sumY/weight*scaleY,radius:clamp(Math.sqrt(pending.length)*11,150,300),pixels:pending.length});
    }
    found.sort((a,b)=>b.pixels-a.pixels);
    lights=found.slice(0,24);
  }
  // Summed inverse-square-ish falloff plus a direction vector, so the rim
  // light lands on the side of the body that actually faces the lamps.
  function lightAt(x,y){
    let intensity=0,dirX=0,dirY=0;
    for(const l of lights){
      const dx=l.x-x,dy=l.y-y,d=Math.hypot(dx,dy);
      if(d>l.radius)continue;
      // .5 keeps overlapping lamps from ever summing to a clipped white body;
      // measured peak across the whole walkable area is ~0.86.
      const falloff=(1-d/l.radius)**2;
      intensity+=falloff*.5;
      if(d>1){dirX+=dx/d*falloff;dirY+=dy/d*falloff;}
    }
    const length=Math.hypot(dirX,dirY);
    return{intensity:clamp(intensity,0,1),dirX:length?dirX/length:0,dirY:length?dirY/length:-1};
  }
  // A soft contact shadow. Radial gradients are circular, so squash the
  // transform rather than feathering an ellipse by hand.
  function groundShadow(x,y,radiusX,radiusY,alpha){
    ctx.save();ctx.translate(x,y);ctx.scale(1,radiusY/radiusX);
    const g=ctx.createRadialGradient(0,0,0,0,0,radiusX);
    // Hold the core nearly solid so the contact reads, then feather hard. A
    // plain linear falloff disappears against this already-dark floor.
    g.addColorStop(0,`rgba(1,6,9,${alpha})`);
    g.addColorStop(.45,`rgba(1,6,9,${alpha*.84})`);
    g.addColorStop(.78,`rgba(1,6,9,${alpha*.34})`);
    g.addColorStop(1,'rgba(1,6,9,0)');
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,radiusX,0,Math.PI*2);ctx.fill();ctx.restore();
  }
  function actorPose(a,isStudent){
    const prefix=isStudent?'student':'zombie';
    const facing=a.face===0?0:a.face===3?2:1,mirror=a.face===2;
    if(isStudent&&bagOpen)return{name:'studentAction',row:3+facing,col:Math.min(a.face===3?3:5,Math.floor(bagTime*8)),mirror};
    if(isStudent&&a.jump>0){
      const col=a.preparation>0?0:a.landing>0?4:a.grounded?5:a.vz>300?1:a.vz>-100?2:3;
      return{name:'studentAction',row:6+facing,col,mirror};
    }
    if(isStudent&&a.attack>0)return{name:'studentAction',row:facing,col:Math.min(5,Math.floor((.48-a.attack)/.08)),mirror};
    if(!isStudent&&a.hurt>0)return{name:'zombieAction',row:3+facing,col:Math.min(5,Math.floor((.55-a.hurt)*6/.55)),mirror};
    if(!isStudent&&a.attack>0)return{name:'zombieAction',row:facing,col:Math.min(5,Math.floor((.85-a.attack)*6/.85)),mirror};
    if(!a.moving)return{name:prefix+'Idle',row:a.face,col:Math.floor(a.idleTime/(isStudent?.9:1.15))%4,idle:true};
    const running=isStudent?a.running:a.rushing,stride=running?(isStudent?134:112):(isStudent?94:96);
    return{name:prefix+'Motion',row:facing+(running?3:0),col:Math.floor(a.distance/stride*8)%8,mirror};
  }
  function sprite(pose,x,y,alpha=1,light={intensity:0,dirX:0,dirY:-1}) {
    const s=sheets[pose.name],f=s.frames[pose.row][pose.col],base=s.frames[pose.row][0];
    const logicalHeight=s.standardHeight;
    // Stage a canonical logical tile at 1:1, then mask the lamp grade back to
    // its silhouette. There is deliberately no per-sheet resize argument.
    const w=PIXELS.cellWidth,h=PIXELS.cellHeight,ox=PIXELS.rootX,oy=PIXELS.groundY;
    if(stage.width!==w||stage.height!==h){stage.width=silhouette.width=w;stage.height=silhouette.height=h;}
    qctx.setTransform(1,0,0,1,0,0);qctx.globalCompositeOperation='source-over';
    qctx.clearRect(0,0,w,h);qctx.imageSmoothingEnabled=false;
    qctx.save();qctx.translate(ox,oy);
    if(pose.mirror)qctx.scale(-1,1);
    const draw=frame=>qctx.drawImage(s.image,frame.x,frame.y,frame.w,frame.h,-PIXELS.rootX,-PIXELS.groundY,PIXELS.cellWidth,PIXELS.cellHeight);
    if(pose.idle&&pose.col!==0){
      // A breathing upper body over an invariant lower-body layer. Generated
      // sole differences can never lift, slide, or squash the planted feet.
      const waist=Math.round(-logicalHeight*.41);
      qctx.save();qctx.beginPath();qctx.rect(-ox,waist,w,h);qctx.clip();draw(base);qctx.restore();
      qctx.save();qctx.beginPath();qctx.rect(-ox,-oy,w,oy+waist);qctx.clip();draw(f);qctx.restore();
    }else draw(f);
    qctx.restore();
    // Copy the finished pose onto the stage as one unclipped image. Masking
    // later with 'destination-in' only clears what the last draw covers, so
    // the mask has to be this full-surface copy, never a clipped repaint.
    sctx.setTransform(1,0,0,1,0,0);sctx.globalCompositeOperation='source-over';
    sctx.clearRect(0,0,w,h);sctx.imageSmoothingEnabled=false;
    sctx.drawImage(silhouette,0,0);
    // Ambient: a dark teal multiply matched to the platform's own rgb(64,81,85).
    // Under a lamp the body keeps more of its value, so the tint eases off.
    const lit=light.intensity,mix=(cool,warm)=>Math.round(cool+(warm-cool)*lit);
    sctx.globalCompositeOperation='multiply';
    sctx.fillStyle=`rgb(${mix(136,196)},${mix(174,168)},${mix(187,164)})`;
    sctx.fillRect(0,0,w,h);
    if(lit>.01){
      // Rim light: additive red, aimed down the lamp direction so the far side
      // stays in tunnel ambient and only the lit edge picks up the practical.
      const reach=logicalHeight*.62,cx=ox,cy=oy-logicalHeight*.5;
      const rim=sctx.createLinearGradient(cx-light.dirX*reach,cy-light.dirY*reach,cx+light.dirX*reach,cy+light.dirY*reach);
      rim.addColorStop(0,'rgba(0,0,0,0)');
      rim.addColorStop(.5,`rgb(${Math.round(42*lit)},${Math.round(10*lit)},${Math.round(8*lit)})`);
      rim.addColorStop(1,`rgb(${Math.round(174*lit)},${Math.round(52*lit)},${Math.round(36*lit)})`);
      sctx.globalCompositeOperation='lighter';
      sctx.fillStyle=rim;sctx.fillRect(0,0,w,h);
    }
    sctx.globalCompositeOperation='destination-in';sctx.drawImage(silhouette,0,0);
    sctx.globalCompositeOperation='source-over';
    ctx.save();ctx.globalAlpha=alpha;
    ctx.drawImage(stage,0,0,w,h,pixelSnap(x)-ox*PIXELS.worldPerPixel,pixelSnap(y)-oy*PIXELS.worldPerPixel,w*PIXELS.worldPerPixel,h*PIXELS.worldPerPixel);
    ctx.restore();
  }
  function contactPositions(pose,x,y){
    const s=sheets[pose.name],f=s.frames[pose.row][pose.idle?0:pose.col],scale=PIXELS.worldPerPixel,sign=pose.mirror?-1:1;
    return f.feet.map(p=>({x:x+sign*(p.x-f.anchorX)*scale,y:y+(p.y-f.groundY)*scale,width:clamp(p.width*scale*.44,4,10)}));
  }
  function drawActor(a,isStudent){
    const corpse=!isStudent&&a.hp<=0;
    const corpseFrame=corpse?sheets.zombieCorpse.frames[0][0]:null;
    const height=(corpse?corpseFrame.pixelHeight:isStudent?PIXELS.studentHeight:PIXELS.zombieHeight)*PIXELS.worldPerPixel;
    const drawX=pixelSnap(a.x),drawY=pixelSnap(a.y-a.z);
    const light=lightAt(a.x,a.y-a.z-height*.45);
    const round=n=>Math.round(n*1000)/1000;
    a.renderLight={intensity:round(light.intensity),dirX:round(light.dirX),dirY:round(light.dirY)};
    const pose=corpse?{name:'zombieCorpse',row:0,col:0,mirror:a.face===2}:actorPose(a,isStudent),below=terrain.at(a.x,a.y,a.z+.01);
    const supportZ=below?below.z:0,elevation=Math.max(0,a.z-supportZ);
    const contacts=!a.grounded?[]:contactPositions(pose,drawX,drawY);
    // One soft ellipse seats the body on the floor and the nearest lamp pushes
    // it away; the crisp sole marks stay on top so the feet still read planted.
    const push=light.intensity*10;
    const shadowScale=clamp(1-elevation/JUMP.height*.3,.5,1);
    if(below)groundShadow(drawX-light.dirX*push,pixelSnap(a.y-supportZ)-1-light.dirY*push*.4,(corpse?corpseFrame.pixelWidth*PIXELS.worldPerPixel*.38:height*.25)*shadowScale,height*(corpse?.25:.078)*shadowScale,(.66-light.intensity*.14)*clamp(1-elevation/JUMP.height*.35,.25,1));
    ctx.fillStyle='#010405a8';
    for(const p of contacts){ctx.beginPath();ctx.ellipse(p.x,p.y-.8,p.width,1.8,0,0,Math.PI*2);ctx.fill();}
    const alpha=isStudent&&a.hurt>0?.65+.35*Math.sin(gameSeconds*27):1;
    sprite(pose,drawX,drawY,alpha,light);
    a.renderPose={sheet:pose.name,row:pose.row,frame:pose.phase??pose.col,idle:!!pose.idle,corpse,mirrored:!!pose.mirror,bodyHeight:sheets[pose.name].frames[pose.row][pose.col].pixelHeight,drawY,contacts:contacts.map(p=>({x:Math.round(p.x*100)/100,y:Math.round(p.y*100)/100}))};
  }
  function drawTerrain(){
    for(const r of rampArt)ctx.drawImage(r.image,r.x,r.y,r.w,r.h);
  }
  function drawMapForeground(a){
    a.renderOccluders=[];
    for(const s of foregroundArt){
      if(a.y>s.depth||a.x<s.x-32||a.x>s.x+s.w+32)continue;
      if(s.kind==='seat'&&(a.z>=54||a.y<s.y))continue;
      const bottom=a.y-a.z,top=bottom-120;
      if(bottom<s.y||top>s.y+s.h)continue;
      ctx.drawImage(s.image,s.x,s.y,s.w,s.h);a.renderOccluders.push(s.id);
    }
  }
  function renderGame() {
    if(game3D){game3D.render(gameFade);return;}
    sceneCanvas(true);
    ctx.fillStyle='#000000';ctx.fillRect(0,0,W,H);
    ctx.save();ctx.translate(W/2-pixelSnap(cameraX),H/2-pixelSnap(cameraY));
    if(impact>0&&!reducedMotion)ctx.translate(pixelSnap(Math.sin(gameSeconds*91)*impact*13),pixelSnap(Math.cos(gameSeconds*71)*impact*7));
    ctx.drawImage(preparedMap,0,0,world.w,world.h);
    drawTerrain();
    [player,zombie].filter(a=>a!==zombie||!zombie.corpseRemoved).sort((a,b)=>a.y-b.y).forEach(a=>{drawActor(a,a===player);drawMapForeground(a);});
    ctx.fillStyle='rgba(4,13,20,.17)';ctx.fillRect(0,0,world.w,world.h);
    ctx.restore();
    const vignette=ctx.createRadialGradient(W*.5,H*.5,H*.2,W*.5,H*.5,W*.65);vignette.addColorStop(0,'#0000');vignette.addColorStop(1,'#000b');ctx.fillStyle=vignette;ctx.fillRect(0,0,W,H);
    if(gameFade>0){ctx.fillStyle=`rgba(0,0,0,${gameFade})`;ctx.fillRect(0,0,W,H);}
  }

  function frame(now){
    const dt=Math.min((now-last)/1000,.05);last=now;
    if(ready){
      if(mode==='intro'){elapsed+=dt;renderIntro(elapsed);}
      else if(mode==='game'||mode==='over'){
        if(mode==='game')updateGame(dt);
        else if(game3D){
          deathTime+=dt;game3D.advanceDeath(dt);
          if(deathTime>=1.75)show('gameover',true);
          if(deathTime>=3.4)startGame(true);
        }
        renderGame();
      }
      else{ctx.fillStyle='#050b10';ctx.fillRect(0,0,W,H);}
    }
    syncFirstPersonUI();
    sound.horror?.update({dt,active:ready&&mode==='game'&&!paused&&!document.hidden&&!game3D?.ending,chasing:!bagOpen&&!!game3D?.chasing,running:!bagOpen&&!!game3D?.player.running&&!!game3D?.player.moving});
    sound.updateZombieVoices(mode==='game'&&!paused&&!document.hidden?game3D?.audioActors:[],game3D?.player);
    requestAnimationFrame(frame);
  }
  $('start').disabled=true;
  $('start').addEventListener('click',()=>startWithPerspective('third'));
  $('start-first-person').addEventListener('click',()=>startWithPerspective('first'));
  $('audio-toggle').addEventListener('click',async()=>{await sound.unlock();sound.setMuted(!muted);});
  $('fullscreen').addEventListener('click',async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await $('app').requestFullscreen();}catch(_){toast('이 브라우저에서는 전체 화면을 사용할 수 없습니다.');}
  });
  $('resume').addEventListener('click',()=>setPause(false));
  $('restart').addEventListener('click',startIntro);
  $('back-title').addEventListener('click',toTitle);
  $('over-title').addEventListener('click',toTitle);
  $('retry').addEventListener('click',()=>startGame(true));
  $('ending-title').addEventListener('click',()=>{show('station-ending',false);toTitle();});
  addEventListener('keydown',e=>{
    if(e.code==='Escape'){if(canLookFirstPerson())setPause(true);return;}
    if(mode==='title'&&presentation&&presentation.handleTitleKey(e))return;
    if(['Space','Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
    if(mode==='game'&&game3D?.ending){keys.clear();return;}
    if(mode==='intro'&&e.code==='Enter'){e.preventDefault();if(!e.repeat)advanceIntroDialogue();return;}
    if(mode==='intro'&&e.code==='Space')return;
    if(mode==='game'&&game3D?.tutorial?.dialogue?.blocking&&e.code==='Enter'){
      e.preventDefault();
      if(!paused&&!e.repeat){game3D.advanceDialogue();keys.clear();syncTutorialUI();}return;
    }
    if(e.target instanceof HTMLButtonElement&&(e.code==='Enter'||e.code==='Space'))return;
    if(mode==='title'&&ready&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!['Tab','ShiftLeft','ShiftRight','Escape','KeyB'].includes(e.code)){startIntro();return;}
    if(e.code==='KeyB'){e.preventDefault();if(e.repeat)return;if(mode==='intro')startGame();else if(mode==='game'){if(bagOpen)toggleBag();else setPause(!paused);}return;}
    if(mode!=='game')return;
    if(e.code==='Tab'&&!e.repeat){toggleBag();return;}
    if(e.code==='Space'&&!e.repeat){jump();return;}
    if(e.code==='KeyO'&&!e.repeat&&game3D){if(!paused&&!bagOpen)game3D.toggleFlashlight();return;}
    if(e.code==='KeyV'&&!e.repeat&&game3D){if(!paused&&!bagOpen){const view=game3D.cycleCamera();if(view!==null)toast(`시야 ${view}° · 이동키를 놓으면 새 방향으로 이동합니다`,2);}return;}
    if(e.code==='KeyE'&&!e.repeat&&game3D){if(!paused&&!bagOpen)game3D.interact();return;}
    if(!paused)keys.add(e.code);
  });
  addEventListener('keyup',e=>keys.delete(e.code));
  $('screen3d').addEventListener('mousedown',e=>{
    if(e.button!==0||!canLookFirstPerson())return;
    if(document.pointerLockElement===$('screen3d')){game3D.attack();return;}
    fpsDragging=true;fpsPointerX=e.clientX;fpsPointerY=e.clientY;requestFirstPerson();
  });
  addEventListener('mouseup',()=>fpsDragging=false);
  addEventListener('mousemove',e=>{
    if(!canLookFirstPerson())return;const locked=document.pointerLockElement===$('screen3d');if(!locked&&!fpsDragging)return;
    const dx=locked?e.movementX:e.clientX-fpsPointerX,dy=locked?e.movementY:e.clientY-fpsPointerY;
    game3D.look(dx,dy);fpsPointerX=e.clientX;fpsPointerY=e.clientY;
  });
  document.addEventListener('pointerlockchange',()=>{
    if(document.pointerLockElement===$('screen3d')){fpsLockWarned=false;fpsDragging=false;return;}
    if(canLookFirstPerson()&&!fpsDragging)setPause(true);
  });
  addEventListener('resize',fitGameCanvas);
  addEventListener('blur',()=>{keys.clear();if(mode==='game'&&!paused&&!bagOpen&&!game3D?.ending)setPause(true);});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){keys.clear();sound.stopRail();sound.horror?.update({active:false,chasing:false,running:false,dt:.1});sound.updateZombieVoices([],null);}
    else last=performance.now();
  });
  // Read-only state makes visual QA reproducible without exposing game mutation.
  window.DEAD_SEOUL={
    atlasMetrics:()=>Object.fromEntries(Object.entries(sheets).map(([name,s])=>[name,s.frames.map(row=>row.map(f=>({width:f.pixelWidth,height:f.pixelHeight})))])),
    terrain:()=>({surfaces:terrain.surfaces.map(s=>({...s})),walls:terrain.walls.map(s=>({...s})),gaps:terrain.gaps.map(s=>({...s}))}),
    foreground:()=>foregroundArt.map(({id,kind,x,y,w,h,depth})=>({id,kind,x,y,w,h,depth})),
    snapshot:()=>game3D?({ready,mode,uiPanel:survivorUI?.panel,selectedItem:survivorUI?.selected,introTime:Math.round(elapsed*10)/10,paused,bagOpen,audio:{...sound.counts,state:sound.context?.state??'unavailable',muted,master:sound.master?.gain.value??0,voice:{status:sound.voiceState,source:'assets/audio/zombie_1.mp3',duration:sound.zombieClip?.duration,active:sound.voices.size},bite:{status:sound.biteState,source:'assets/audio/bite.mp3',duration:sound.biteClip?.duration,playing:!!sound.activeBite},horror:sound.horror?.snapshot()},presentation:presentation&&presentation.snapshot(),...game3D.snapshot()}):({ready,mode,introTime:Math.round(elapsed*10)/10,paused,bagOpen,
      player:player&&{x:Math.round(player.x),y:Math.round(player.y),z:player.z,vz:player.vz,grounded:player.grounded,surface:player.surface,supportZ:player.supportZ,hp:player.hp,face:player.face,moving:player.moving,jump:player.jump,jumpHeight:player.jumpHeight,attack:player.attack,pose:player.renderPose,occluders:player.renderOccluders,light:player.renderLight&&player.renderLight.intensity,lightDir:player.renderLight},
      camera:{x:Math.round(cameraX),y:Math.round(cameraY)},zombie:zombie&&{x:Math.round(zombie.x),y:Math.round(zombie.y),z:zombie.z,hp:zombie.hp,corpseRemoved:zombie.corpseRemoved,pose:zombie.renderPose,light:zombie.renderLight&&zombie.renderLight.intensity},punchHits,assets:Object.keys(images),
      rendering:{width:canvas.width,height:canvas.height,integerZoom:displayZoom,logicalWidth:PIXELS.width,logicalHeight:PIXELS.height,worldPerPixel:PIXELS.worldPerPixel,atlasScale:1,atlasHeights:Object.fromEntries(Object.entries(sheets).map(([name,s])=>[name,s.standardHeight]))},
      lights:{count:lights.length,reachingFloor:lights.filter(l=>zones.some(r=>Math.hypot(clamp(l.x,r.x,r.x+r.w)-l.x,clamp(l.y,r.y,r.y+r.h)-l.y)<l.radius)).length}})
  };
  Promise.all([
    presentation?presentation.ready:Promise.resolve(),
    use3D?import('./game-3d.mjs?v=0.14.0').then(({createGame3D})=>{game3D=createGame3D({canvas:$('screen3d')});}):Promise.resolve(),
    loadImage('intro','assets/intro-commute-v02.png'),loadImage('map','assets/subway-map.png'),
    loadImage('studentIdle','assets/student-idle-breathe.png'),loadImage('zombieIdle','assets/zombie-idle-breathe.png'),
    loadImage('studentMotion','assets/student-motion.png'),loadImage('zombieMotion','assets/zombie-motion.png'),
    loadImage('studentAction','assets/student-actions.png'),loadImage('zombieAction','assets/zombie-actions.png'),
    loadImage('zombieCorpse','assets/zombie-corpse.png')
  ]).then(()=>{
    for(const name of ['studentIdle','zombieIdle'])prepareSheet(name,4);
    for(const name of ['studentMotion','zombieMotion'])prepareSheet(name,8,6);
    prepareSheet('studentAction',6,9);prepareSheet('zombieAction',6,6);
    prepareSheet('zombieCorpse',1,1);
    prepareIntro();prepareLights();prepareMap();ready=true;$('start').disabled=false;$('start-first-person').disabled=!game3D;
  }).catch(error=>{$('error').textContent=`${error.message}\n로컬 서버로 실행해 주세요: python -m http.server 8080`;show('error',true);console.error(error);});
  requestAnimationFrame(frame);
})();
