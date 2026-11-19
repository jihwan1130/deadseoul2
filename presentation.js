/* Illustrated title menu and layered 12 fps cinemagraph. Local images only. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id),canvas=$('title-motion'),ctx=canvas.getContext('2d');
  const title=$('title'),menu=[$('start'),$('start-first-person'),$('title-controls'),$('title-settings')];
  let mode='title',dialog=null,returnFocus=null,ready=false,time=1.7,last=performance.now(),since=0,frames=0,drawnBirds=0,enabled=!matchMedia('(prefers-reduced-motion: reduce)').matches;
  try{const pref=localStorage.getItem('deadseoul-title-motion');if(pref!==null)enabled=pref==='1';}catch{}
  const art={};
  function load(name,src){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>{art[name]=img;resolve();};img.onerror=()=>reject(new Error('시작 화면 이미지를 불러오지 못했습니다: '+src));img.src=src;});}
  function frame(sheet,index,x,y,w,h,alpha=1){
    ctx.globalAlpha=alpha;ctx.drawImage(sheet,(index%4)*320,Math.floor(index/4)*320,320,320,x,y,w,h);ctx.globalAlpha=1;
  }
  const W=1672,H=941;
  function logoBounds(image){
    const c=document.createElement('canvas');c.width=image.width;c.height=image.height;
    const p=c.getContext('2d',{willReadFrequently:true});p.drawImage(image,0,0);
    const pixels=p.getImageData(0,0,c.width,c.height).data;let left=c.width,top=c.height,right=0,bottom=0;
    for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(pixels[(y*c.width+x)*4+3]>64){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
    return{x:left,y:top,w:right-left+1,h:bottom-top+1};
  }
  function drawLogo(){
    const b=art.logoCrop,cw=canvas.width,ch=canvas.height,width=Math.min(cw*(innerWidth<700?.9:.62),1320*(devicePixelRatio||1));
    const height=width*b.h/b.w;ctx.setTransform(1,0,0,1,0,0);ctx.imageSmoothingEnabled=false;
    ctx.drawImage(art.logo,b.x,b.y,b.w,b.h,(cw-width)/2,ch*(innerWidth<700?.13:.095),width,height);
  }
  function fitTitle(){
    const scale=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(innerWidth*scale);canvas.height=Math.round(innerHeight*scale);
    Object.assign(title.querySelector('.title-stage').style,{width:innerWidth+'px',height:innerHeight+'px',left:'0px',top:'0px',transform:'none'});
    draw();
  }
  addEventListener('resize',fitTitle);fitTitle();
  const sources=[{x:.164,y:.369,w:65,h:125,phase:.1},{x:.599,y:.401,w:68,h:132,phase:.6},{x:.643,y:.449,w:53,h:100,phase:.25}];
  function draw(){
    if(!ready)return;const cw=canvas.width,ch=canvas.height;ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cw,ch);ctx.imageSmoothingEnabled=false;
    const scale=Math.max(cw/W,ch/H),ox=(cw-W*scale)/2,oy=(ch-H*scale)/2;
    ctx.setTransform(scale,0,0,scale,ox,oy);ctx.drawImage(art.background,0,0,W,H);
    // Regenerated background fills the viewport; menu panels are native UI.
    if(!enabled){drawLogo();frames++;canvas.dataset.frame=String(frames);return;}
    for(const s of sources)for(let puff=0;puff<2;puff++){
      const phase=(time/9+s.phase+puff*.5)%1,age=phase*7,index=Math.floor(age),blend=age-index,alpha=Math.sin(phase*Math.PI)*.32;
      const x=s.x*W-s.w/2+phase*8,y=s.y*H-s.h+9;
      frame(art.effects,index,x,y,s.w,s.h,alpha*(1-blend)*.35);frame(art.effects,Math.min(7,index+1),x,y,s.w,s.h,alpha*blend*.35);
    }
    drawnBirds=0;
    // Tiny ember/light changes at existing painted fires, and thin river glints.
    ctx.save();ctx.globalCompositeOperation='screen';
    for(let i=0;i<sources.length;i++){
      const s=sources[i];ctx.globalAlpha=.10+Math.sin(time*5+i)*.05;ctx.fillStyle='#a14926';ctx.fillRect(s.x*W-4,s.y*H-4,10,8);
      const p=(time*.09+i*.27)%1;ctx.globalAlpha=(1-p)*.3;ctx.fillStyle='#c88b50';ctx.fillRect(s.x*W+Math.sin(p*7)*4,s.y*H-p*32,1,2);
    }
    ctx.restore();drawLogo();frames++;canvas.dataset.frame=String(frames);
  }
  function tick(now){
    const dt=Math.min(.1,(now-last)/1000);last=now;
    if(ready&&mode==='title'&&!document.hidden&&enabled){time+=dt;since+=dt;if(since>=1/12){since%=1/12;draw();}}
    requestAnimationFrame(tick);
  }
  function closeDialog(restore=true){
    if(!dialog)return;$(dialog).classList.add('hidden');dialog=null;
    if(restore&&returnFocus&&!returnFocus.disabled)returnFocus.focus();
  }
  function openDialog(id,origin){
    closeDialog(false);dialog=id;returnFocus=origin;$(id).classList.remove('hidden');
    $(id==='controls'?'controls-close':'settings-close').focus();
  }
  $('title-controls').addEventListener('click',()=>openDialog('controls',$('title-controls')));
  $('title-settings').addEventListener('click',()=>openDialog('settings',$('title-settings')));
  for(const id of ['controls-close','controls-done','settings-close','settings-done'])$(id).addEventListener('click',()=>closeDialog());
  for(const id of ['controls','settings'])$(id).addEventListener('click',e=>{if(e.target===$(id))closeDialog();});
  $('setting-audio').addEventListener('click',()=>$('audio-toggle').click());
  $('setting-fullscreen').addEventListener('click',()=>$('fullscreen').click());
  function motionLabel(){$('setting-motion').textContent=enabled?'켜짐':'꺼짐';$('setting-motion').setAttribute('aria-pressed',String(enabled));}
  $('setting-motion').addEventListener('click',()=>{enabled=!enabled;try{localStorage.setItem('deadseoul-title-motion',enabled?'1':'0');}catch{}motionLabel();draw();});
  motionLabel();
  const promise=Promise.all([load('background','assets/ui/title-seoul-regenerated.png'),load('logo','assets/ui/title-logo-regenerated.png'),load('effects','assets/ui/title-effects.png')]).then(()=>{art.logoCrop=logoBounds(art.logo);ready=true;draw();});
  window.DeadSeoulPresentation={
    ready:promise,
    setMode(value){mode=value;if(mode!=='title'){closeDialog(false);if(title.contains(document.activeElement))document.activeElement.blur();}else draw();},
    setMuted(value){$('setting-audio').textContent=value?'꺼짐':'켜짐';$('setting-audio').setAttribute('aria-pressed',String(!value));},
    handleTitleKey(e){
      if(dialog){
        if(e.code==='KeyB'){e.preventDefault();closeDialog();}
        else if(e.code==='Tab'){
          const buttons=[...$(dialog).querySelectorAll('button:not([disabled])')],i=buttons.indexOf(document.activeElement),next=(i+(e.shiftKey?-1:1)+buttons.length)%buttons.length;
          e.preventDefault();buttons[next].focus();
        }
        return true;
      }
      if(e.code==='ArrowDown'||e.code==='ArrowUp'){
        const enabledMenu=menu.filter(button=>!button.disabled);
        if(!enabledMenu.length)return true;
        e.preventDefault();
        const i=enabledMenu.indexOf(document.activeElement),delta=e.code==='ArrowDown'?1:-1;
        enabledMenu[i<0?(delta>0?0:enabledMenu.length-1):(i+delta+enabledMenu.length)%enabledMenu.length].focus();return true;
      }
      if((e.code==='Enter'||e.code==='Space')&&menu.includes(document.activeElement)){
        e.preventDefault();document.activeElement.click();return true;
      }
      return false;
    },
    snapshot:()=>({ready,mode,dialog,enabled,time:Math.round(time*1000)/1000,frames,smokeFrame:Math.floor(((time/9+.1)%1)*7),birdFrame:Math.floor(time*9%8),birds:drawnBirds})
  };
  requestAnimationFrame(tick);
})();
