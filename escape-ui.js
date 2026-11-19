(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const visible=(id,show)=>$(id).classList.toggle('hidden',!show);
  const label=(id,text)=>{const el=$(id);if(el.textContent!==text)el.textContent=text;};
  const names={bottle:'유리병',extinguisher:'소화기',bandage:'붕대',remote:'리모컨 키'};
  const stages=['','지하철 객차','B2 승강장','B1 로비·상가','지상 사거리','대피 집결지'];
  const timeText=t=>`${Math.floor(t/60)}분 ${Math.floor(t%60)}초`;
  const append=(parent,tag,text)=>{const element=document.createElement(tag);element.textContent=text;parent.append(element);return element;};
  let radioLeft=0,bagStamp='',toolsStamp='',resultStamp=null,smoothed=0;
  const debugRoot=$('chapter-debug'),debugTop=append(debugRoot,'strong',''),debugTags=[];
  const eventRoot=$('chapter-event-bars'),bars=Array.from({length:3},()=>{
    const row=append(eventRoot,'label',''),name=append(row,'span',''),progress=append(row,'progress',''),value=append(row,'span','');return {row,name,progress,value};
  });

  function reset(){radioLeft=0;bagStamp='';toolsStamp='';resultStamp=null;visible('chapter-result',false);visible('chapter-hud',false);}
  function radio(message){label('chapter-radio',message??'');radioLeft=4.5;}
  function event(s){
    const office=s.office&&!s.office.complete?s.office:null,defense=s.defense;
    visible('chapter-event',!!office||!!defense);
    if(!office&&!defense)return;
    label('chapter-event-name',office?`상행 셔터 · ${Math.max(0,Math.ceil(office.duration-office.elapsed))}초`:defense.ready?'버스 문 열림':`버스 문 개방까지 ${Math.max(0,Math.ceil(defense.duration-defense.elapsed))}초`);
    const gauges=office?[office.gauge]:defense.gauges;
    bars.forEach(({row,name,progress,value},i)=>{
      row.hidden=i>=gauges.length;if(row.hidden)return;
      const arm=(office?office.arm:defense.arms[i])>0;
      name.textContent=office?(arm?'좌클릭 · 팔 쳐내기':'관리실 문'):arm?`${['왼쪽','가운데','오른쪽'][i]} · 팔`:`${['왼쪽','가운데','오른쪽'][i]}`;
      row.dataset.critical=String(arm||gauges[i]<22);progress.max=100;progress.value=Math.max(0,gauges[i]);value.textContent=`${Math.max(0,Math.ceil(gauges[i]))}%`;
    });
  }
  function tools(s,game){
    const root=$('chapter-tools'),stamp=JSON.stringify([s.bag,s.selected,s.durability,!!game.inventory.crowbar,s.difficulty]);
    visible('chapter-tools',!!game.inventory.crowbar||s.stage>1);
    if(stamp===toolsStamp)return;toolsStamp=stamp;root.replaceChildren();
    if(game.inventory.crowbar){const el=append(root,'span','');append(el,'strong','빠루');append(el,'small','■'.repeat(s.durability)+'□'.repeat(s.durabilityMax-s.durability)).className='durability-cells';}
    for(let i=0;i<s.bag.length;i++){
      const slot=s.bag[i],el=append(root,'span','');el.classList.toggle('chapter-selected',i===s.selected);
      append(el,'kbd',String(i+1));append(el,'small',slot?`${names[slot.tool]} ×${slot.uses}`:'—');
    }
    append(root,'small','Q 사용 · G 내려놓기');
  }
  function result(value){
    if(resultStamp===value)return;resultStamp=value;visible('chapter-result',true);
    label('chapter-result-kind',`EXIT 01 · 엔딩 ${value.ending}`);label('chapter-result-name',value.title);
    label('chapter-result-caption',value.caption+(value.ending==='C'?'  /  EXIT 02':'')+(value.ending==='C'&&value.companion?' 정아도 옆자리에서 방송을 듣는다.':''));
    const stats=$('chapter-result-stats');stats.replaceChildren();
    for(const [name,count] of [['총 시간',timeText(value.total)],['발각',value.noticed],['처치',value.kills],['부상',value.injuries],['사망',value.deaths]]){append(stats,'dt',name);append(stats,'dd',String(count));}
    label('chapter-result-badges',value.badges.join(' · '));
    $('chapter-result-title').focus();
  }
  function debug(game,dt){
    visible('chapter-debug',game.chapterDebug);if(!game.chapterDebug)return;
    smoothed=smoothed*.88+Math.min(150,1/Math.max(.005,dt))*.12;
    const zones=game.zoneDebug??[];
    const here=zones.find(z=>z.here);
    const loud=zones.filter(z=>z.level>0).sort((a,b)=>b.level-a.level).slice(0,3)
      .map(z=>`${z.id} ${Math.round(z.level)}`).join(' / ');
    debugTop.textContent=`${Math.round(smoothed)} FPS · S${game.chapter.stage} · CP${game.checkpoint.id??'–'}`
      +` · ${here?`${here.id}[${here.type}${here.lit?'·조명':''}] ${Math.round(here.level)}`:'zone –'}`
      +` · 심장 ${Math.round((game.threat??0)*100)}%`+(loud?` · 소음 ${loud}`:'');
    const tags=game.enemyDebug();
    while(debugTags.length<tags.length)debugTags.push(append(debugRoot,'span',''));
    debugTags.forEach((el,i)=>{const t=tags[i];el.hidden=!t;if(t){el.textContent=t.label;el.style.left=`${t.x}%`;el.style.top=`${t.y}%`;}});
  }
  function update(game,dt,visibleGame){
    const s=game?.chapter;visible('chapter-hud',!!s&&visibleGame&&!s.runEnded);
    if(!s||!visibleGame)return;
    if(s.runEnded){if(s.runEnded.elapsed>=s.runEnded.duration)result(s.runEnded);return;}
    visible('chapter-objective',s.stage>1);label('chapter-stage',stages[s.stage]);label('chapter-task',game.objective??'');
    const alert=s.notices.at(-1);visible('chapter-message',!!alert);label('chapter-message-text',alert?.text??'');
    radioLeft-=dt;visible('chapter-radio',radioLeft>0);
    visible('chapter-grab',!!s.grab);visible('chapter-injury',s.injury>0);
    if(s.grab){$('chapter-grab-presses').max=s.grab.required;$('chapter-grab-presses').value=s.grab.presses;label('chapter-grab-time',s.grab.practice?'잡기 탈출 연습':`${Math.max(0,s.grab.left).toFixed(1)}초`);}
    event(s);tools(s,game);debug(game,dt);
  }
  function bag(game){
    const s=game.chapter,root=$('chapter-bag');visible('chapter-bag',!!s);
    const legacy=$('inventory').querySelector('.inventory-body');legacy.classList.toggle('hidden',!!s);
    $('bag-sort').classList.toggle('hidden',!!s);
    if(!s)return false;
    const stamp=JSON.stringify([s.bag,game.inventory,s.texts,s.logs,s.durability]);if(stamp===bagStamp)return true;bagStamp=stamp;
    root.replaceChildren();append(root,'h3','휴대 도구');
    const inventory=append(root,'ol','');
    for(const p of s.bag)append(inventory,'li',p?`${names[p.tool]} · ${p.uses}회`:'비어 있음');
    if(game.inventory.crowbar)append(root,'p',`빠루 내구도 ${s.durability} · 문 개방에는 내구도를 쓰지 않습니다.`);
    if(game.inventory.transitCard)append(root,'p','교통카드 · 개찰구 인증용');
    $('bag-equipped').textContent='1·2·3 선택 / Q 사용 / G 내려놓기';
    const texts=append(root,'details','');texts.open=true;append(texts,'summary','최근 재난문자');
    if(!s.texts.length)append(texts,'p','받은 문자가 없습니다.');
    for(const entry of [...s.texts].reverse())append(texts,'p',entry.text);
    const logs=append(root,'details','');append(logs,'summary',`박 주임 근무일지 ${s.logs.length} / 6`);
    for(const entry of game.journals){append(logs,'h4',entry.name);append(logs,'p',entry.text);}
    return true;
  }
  window.EscapeUI={update,reset,radio,bag};
})();
