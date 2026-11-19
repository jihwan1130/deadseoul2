/* Data-driven survival interface. Art and state remain independent. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id),cache=new Map();
  function icon(id){
    if(cache.has(id))return cache.get(id);
    const c=document.createElement('canvas');c.width=c.height=24;const x=c.getContext('2d');
    const r=(a,b,w,h,color)=>{x.fillStyle=color;x.fillRect(a,b,w,h);};
    const ink='#171d18',ivory='#e5dcc0',metal='#9a9f8a',olive='#555c3d',gold='#c49b4a',teal='#6fb3b4';
    if(id==='hp'){
      [[4,5,6,3],[14,5,6,3],[2,8,20,6],[4,14,16,3],[7,17,10,3],[10,20,4,2]].forEach(a=>r(...a,ink));
      [[4,7,6,3],[14,7,6,3],[4,10,16,5],[7,15,10,3],[10,18,4,2]].forEach(a=>r(...a,'#b65743'));r(5,8,4,3,'#e38466');
    }else if(id==='transitCard'){r(2,5,20,14,ink);r(3,6,18,12,teal);r(3,8,18,3,olive);r(5,13,5,3,gold);r(13,14,5,1,ivory);
    }else if(id==='audio'){
      r(3,9,4,7,ivory);r(7,7,3,11,ivory);r(10,5,2,15,ivory);r(15,8,2,9,gold);r(18,5,2,15,gold);
    }else if(id==='fullscreen'){
      for(const [a,b] of [[3,3],[15,3],[3,15],[15,15]]){r(a,b,6,2,ivory);r(a,b,2,6,ivory);}
    }else if(id==='water'||id==='cola'){
      if(id==='water'){r(9,2,6,3,'#367d9c');r(8,5,8,3,metal);r(6,8,12,13,ink);r(8,8,8,13,teal);r(6,11,12,5,'#adcdd0');r(9,11,6,5,'#4d8ca8');r(9,8,2,3,'#d5eeee');}
      else {r(7,3,10,18,ink);r(8,4,8,2,metal);r(8,6,8,12,'#a44636');r(8,11,8,4,ivory);r(8,19,8,2,metal);}
    }else if(id==='hunger'){
      for(const a of [4,7,10])r(a,3,2,7,gold);r(4,9,8,3,gold);r(7,11,2,11,gold);r(16,3,3,19,gold);r(19,3,2,10,gold);
    }else if(id==='bag'){
      r(9,1,7,4,gold);r(5,4,15,18,ink);r(6,5,13,16,olive);r(5,12,15,8,'#746347');r(8,14,9,6,'#4c4934');r(9,15,7,1,gold);r(11,15,2,3,gold);r(7,6,2,5,'#a69569');
    }else if(id==='crowbar'){
      for(let i=0;i<14;i++)r(4+i,20-i,3,3,ink);
      for(let i=0;i<13;i++)r(5+i,20-i,2,2,'#a74e3a');r(17,4,5,3,metal);r(20,6,2,4,metal);r(16,5,3,2,ivory);
    }else if(id==='leatherJacket'||id==='uniform'){
      r(7,3,10,18,ink);r(3,5,4,12,ink);r(17,5,4,12,ink);const color=id==='uniform'?ivory:'#665444';r(8,4,8,16,color);r(4,6,4,10,color);r(16,6,4,10,color);r(11,5,2,15,ink);r(8,4,3,3,metal);r(14,4,3,3,metal);if(id==='leatherJacket')r(16,14,4,2,ink);
    }else if(id==='tape'){r(4,6,16,14,'#8f8d78');r(6,4,12,15,ivory);r(9,7,6,4,ink);r(10,8,4,2,metal);r(18,15,4,5,ivory);
    }else if(id==='cloth'||id==='bandage'){r(4,6,16,14,'#aaa78d');for(let i=0;i<3;i++)r(4+i*5,6,2,14,ivory);r(5,14,14,1,'#777a65');if(id==='bandage'){r(10,8,4,10,'#985446');r(7,11,10,4,'#985446');}
    }else if(id==='iron'||id==='knife'){r(4,8,15,7,metal);r(7,10,2,3,ink);r(13,10,2,3,ink);if(id==='knife')r(16,14,5,4,'#655039');
    }else if(id==='wood'||id==='woodSpear'||id==='scrapSpear'){for(let i=0;i<16;i++)r(3+i,20-i,3,2,'#907049');if(id!=='wood'){r(17,2,4,5,metal);r(20,1,2,3,ivory);}
    }else if(['chocolate','ramen','crackers','canned'].includes(id)){
      const colors={chocolate:'#6e4638',ramen:'#b15a3c',crackers:'#a57d38',canned:'#8a9985'};r(4,5,16,16,ink);r(5,6,14,14,colors[id]);r(7,9,10,6,ivory);r(8,11,8,2,colors[id]);
    }else {r(5,8,6,10,ivory);r(13,8,6,10,ivory);r(7,5,3,5,ivory);r(15,5,3,5,ivory);}
    const url=c.toDataURL();cache.set(id,url);return url;
  }
  const img=(id,cls='')=>`<img class="${cls}" src="${icon(id)}" alt="">`;
  function create({getGame,canOpen,onPanelChange,notify}){
    let panel=null,returnFocus=null;
    document.querySelectorAll('[data-pixel-icon]').forEach(el=>{el.src=icon(el.dataset.pixelIcon);});
    $('audio-toggle').style.setProperty('--button-icon',`url("${icon('audio')}")`);
    $('fullscreen').style.setProperty('--button-icon',`url("${icon('fullscreen')}")`);
    const active=()=>panel==='profile'?$('profile'):$('notice-view');
    function close(){
      if(!panel)return;const origin=returnFocus;
      for(const id of ['profile','notice-view','survivor-backdrop'])$(id).classList.add('hidden');
      panel=null;onPanelChange(null);if(origin?.isConnected)origin.focus();
    }
    function open(next){
      if(!canOpen())return;
      if(panel===next){close();return;}
      returnFocus=document.activeElement;
      for(const id of ['profile','notice-view'])$(id).classList.add('hidden');
      panel=next;$('survivor-backdrop').classList.remove('hidden');active().classList.remove('hidden');onPanelChange(next);
      update();$(next==='profile'?'close-profile':'close-notice').focus();
    }
    function update(){
      const g=getGame();if(!g)return;const p=g.player,items=g.items;
      $('search-corpse').classList.toggle('hidden',!g.corpseSearchable||!!panel);
      if(g.corpseSearchable&&!panel){const q=g.corpseScreen,c=document.getElementById('screen3d').getBoundingClientRect();$('search-corpse').style.left=Math.max(60,Math.min(innerWidth-60,c.x+q.x*c.width))+'px';$('search-corpse').style.top=Math.max(10,Math.min(innerHeight-35,c.y+q.y*c.height+18))+'px';}
      if(panel==='profile'){
        $('profile-vitals').innerHTML=[['hp','체력','hp'],['thirst','수분','water'],['hunger','포만감','hunger']].map(([stat,label,image])=>`<div class="profile-vital">${img(image)}<span>${label}</span><span class="health-track ${stat==='thirst'?'water-track':stat==='hunger'?'hunger-track':''}"><i style="width:${p[stat]}%"></i></span><strong>${Math.ceil(p[stat])} / 100</strong></div>`).join('');
        $('profile-equipment').innerHTML=[[p.weapon??'hands',items[p.weapon]?.name??'맨손',p.weapon?'손 · 장착 중':'손'],[p.armor??'uniform',items[p.armor]?.name??'교복',p.armor?`방어력 +${p.defense}`:'의복'],['bag','학생 가방','가방']].map(([id,name,state])=>`<div class="equipment-row">${img(id)}<strong>${name}</strong><span>${state}</span></div>`).join('');
      }
    }
    for(const id of ['close-profile','close-notice'])$(id).addEventListener('click',close);
    $('search-corpse').addEventListener('click',()=>{if(getGame()?.searchCorpse())notify('찢어진 가죽자켓을 획득했다. 가방에서 착용하자.');});
    for(const id of ['profile','notice-view'])$(id).addEventListener('pointerdown',e=>e.stopPropagation());
    addEventListener('keydown',e=>{
      if(!panel||e.code==='Escape')return;e.stopImmediatePropagation();
      if(e.code==='KeyB'||panel==='notice'&&e.code==='Space'){e.preventDefault();if(!e.repeat)close();return;}
      if(panel==='notice'&&e.code==='Enter'){e.preventDefault();return;}
      if(['KeyW','KeyA','KeyS','KeyD','KeyE','KeyC','ShiftLeft','ShiftRight','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
    },true);
    return{open,close,update,get panel(){return panel;}};
  }
  window.DeadSeoulUI={create,icon};
})();
