import {MOTION,clamp,mix,smooth} from './character-motion.mjs';
import {
  BLOCKS,BLOCK_TIME,COVERS,ELECTRIC,FINAL,LOWER,POINTS,PUSH_TIME,SPARK_TIME,
  STAIR_LANDINGS,TRACK_Z,UPPER,WAVE,floorAt,inMap,inside,positionOnStairs,stairProgress,
} from './station-route-layout.mjs';

const WALK=2.45, RUN=4.65, CROUCH=1.63, UMBRELLA=2.28, AIR=4.12;
const GRAVITY=14, JUMP=6.15;
const ACTION_RANGE=1.48;
const horizontal=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const actor=(p,angle=Math.PI/2)=>({
  x:p.x,y:p.y,z:p.z,angle,hp:100,grounded:true,surface:null,vy:0,landing:0,jumpPrep:0,
  moving:false,running:false,speed:0,gait:0,beat:0,hitAge:10,hitDirX:0,hitDirZ:0,deadAge:0,
  prying:false,attack:0,crouching:false,hasFlashlight:false,flashlightOn:false,
});
const CHAPTER_NAMES={
  train:'비상 정차 객차', platform:'B2 승강장', stairs:'정비 계단', lobby:'개찰구',
  cover:'폐쇄 통로', flood:'침수 구간', rain:'비상계단 · 첫 바퀴',
  chase:'비상계단 · 두 번째 바퀴', street:'역사 앞',
};
const DEATH_HINTS={
  train:'객차 끝으로 달려가 손전등을 끄세요. 암전이 지난 뒤 C로 몸을 낮추고 반대편으로 이동하세요.',
  electric:'파란 불꽃이 꺼진 직후 달리거나 R로 우산을 펴고 건너세요.',
  push:'구조물 가까이에서 E를 누르면 빠루로 밀어낼 수 있습니다.',
  cover:'주황색 구조물 뒤에 몸을 낮추고 손전등을 끈 채 무리가 지나가길 기다리세요.',
  flood:'발판 가운데로 점프하세요. 네 번째 발판의 방전은 우산으로 버텨야 합니다.',
  spark:'네 번째 발판에서는 R로 우산을 펴고 방전이 끝날 때까지 2초 버티세요.',
  rain:'비바람이 들어오는 첫 바퀴에서는 R로 우산을 펴고, 빈 계단은 SPACE로 뛰어넘으세요.',
  chase:'두 번째 바퀴에서는 R로 우산을 접고 달리세요. 출구의 잔해는 E로 무너뜨릴 수 있습니다.',
};

export function createStationRoute(){
  let player,state,time,events,zombies,death,checkpoint,respawns,missing,ending;

  function emit(type,text,extra){events.push({type,text,...extra});}
  function start(stage,message){
    state.stage=stage;state.stageAt=time;
    if(message)emit('route-message',message);
  }
  function reset(){
    player=actor(POINTS.spawn);
    state={stage:'train',stageAt:0,phase:'light',phaseAt:0,crateOpen:false,hasCrowbar:false,trainDoor:false,trainDoorAt:null,
      hasUmbrella:false,umbrella:false,hasCard:false,gateOpen:false,pushStarted:null,pushAt:null,
      ironOpen:false,debrisAt:null,waterSpark:false,blockAge:0,sparkAge:0,wetAge:0,
      stairProgress:0,chasers:0,wave:-1,waveActive:false,waveNext:0,exposure:0};
    time=0;events=[];zombies=[];missing=new Set();death=checkpoint=ending=null;respawns=0;
    player.surface='carriage';
  }
  function save(id){
    if(checkpoint?.id===id)return;
    checkpoint={id,time,player:structuredClone(player),state:structuredClone(state),missing:[...missing]};
    emit('route-checkpoint','저장 지점에 도달했다.');
  }
  function respawn(){
    if(!checkpoint){reset();return false;}
    ({time}=checkpoint);
    player=structuredClone(checkpoint.player);
    state=structuredClone(checkpoint.state);
    Object.assign(player,{moving:false,running:false,speed:0});
    missing=new Set(checkpoint.missing);zombies=[];events=[];death=ending=null;respawns++;
    return true;
  }
  function phase(next,message){
    state.phase=next;state.phaseAt=time;
    if(message)emit('route-message',message);
  }
  function fail(reason,killer){
    if(death)return;
    player.hp=0;player.moving=player.running=false;player.prying=false;
    death={reason,age:0,killerId:killer?.id,x:player.x,y:player.y,z:player.z,hint:DEATH_HINTS[reason]};
    emit('hit');
  }
  function advanceDeath(dt){if(death){time+=dt;death.age+=dt;player.deadAge=death.age;}}
  function near(p){return player.grounded&&horizontal(player,p)<ACTION_RANGE&&Math.abs(player.y-p.y)<.95;}
  function coverAt(){
    return COVERS.find(c=>player.x>c.x-c.w/2&&player.x<c.x+c.w/2-c.opening&&player.z>c.z-c.d/2&&player.z<c.z+.19);
  }
  function hidden(){return !!(state.stage==='cover'&&player.crouching&&!player.flashlightOn&&coverAt());}
  function ramping(){return state.stage==='rain'||state.stage==='chase';}
  function canPlay(){return player.hp>0&&!ending&&!player.prying;}
  function toggleFlashlight(){
    if(!canPlay()||!player.hasFlashlight||state.umbrella||state.phase==='blackout')return false;
    player.flashlightOn=!player.flashlightOn;
    emit('flashlight-toggle');
    return true;
  }
  function toggleUmbrella(){
    if(!canPlay()||!state.hasUmbrella)return false;
    state.umbrella=!state.umbrella;
    if(state.umbrella){player.flashlightOn=false;player.running=false;}
    emit('route-umbrella');
    return true;
  }
  function toggleCrouch(){
    if(!canPlay()||!player.grounded)return false;
    player.crouching=!player.crouching;
    return true;
  }
  function jump(){
    if(!canPlay()||!player.grounded||player.crouching||!ramping()&&state.stage!=='flood')return false;
    if(player.surface==='block-4'&&!state.waterSpark){
      emit('route-message','방전이 끝날 때까지 이 발판에서 버텨야 한다.');
      return false;
    }
    player.grounded=false;player.vy=JUMP;player.airFrom=player.y;player.landing=0;
    emit('jump');
    return true;
  }
  function action(){
    if(!canPlay())return null;
    if(state.stage==='train'){
      if(state.phase==='light'&&near(POINTS.flashlight))return ['light','손전등 줍기'];
      if(state.phase==='crate'&&near(POINTS.crate))return state.crateOpen?['crowbar','빠루 집기']:['crate','공구함 열기'];
      if(state.phase==='door'&&near(POINTS.trainDoor)&&!state.trainDoor)return ['train','빠루로 출입문 열기'];
    }
    if(state.stage==='platform'&&!state.hasUmbrella&&near(POINTS.umbrella))return ['umbrella','우산 줍기'];
    if(state.stage==='stairs'&&state.pushAt===null&&near(POINTS.push))return ['push','빠루로 구조물 밀기'];
    if(state.stage==='lobby'){
      if(!state.hasCard&&near(POINTS.card))return ['card','교통카드 줍기'];
      if(near(POINTS.gate))return [state.hasCard?'gate':null,state.hasCard?'교통카드 태그':'교통카드 필요'];
    }
    if(state.stage==='flood'&&near(POINTS.iron))return [state.waterSpark?'iron':null,state.waterSpark?'철문 열기':'4번 발판의 방전이 남아 있다'];
    if(state.stage==='chase'&&state.debrisAt===null&&near(FINAL))return ['debris','잔해 무너뜨리기'];
    return null;
  }
  function interact(){
    const [id]=action()??[];
    switch(id){
      case 'light':
        player.hasFlashlight=player.flashlightOn=true;
        phase('investigate','손전등으로 객차 안을 살펴보자.');
        save('train');emit('pickup');
        break;
      case 'crate':
        state.crateOpen=true;emit('door-open');
        break;
      case 'crowbar':
        state.hasCrowbar=true;phase('door','가까운 비상 출입문을 빠루로 열 수 있다.');emit('pickup');
        break;
      case 'train':
        state.trainDoorAt=time;player.prying=true;player.crouching=false;emit('pry-start');
        break;
      case 'umbrella':
        state.hasUmbrella=true;emit('pickup');
        emit('route-message','R로 우산을 펴면 불꽃을 막을 수 있다. 우산을 펴면 손전등이 꺼지고 달릴 수 없다.');
        save('electric');
        break;
      case 'push':
        state.pushAt=time;player.prying=true;player.crouching=false;emit('pry-start');
        break;
      case 'card':
        state.hasCard=true;emit('pickup');
        break;
      case 'gate':
        save('gate');state.gateOpen=true;
        start('cover');emit('route-gate','삐익! 소리에 반응한 좀비가 3초 뒤 철문 쪽에서 몰려온다. 손전등을 꺼야 한다.');
        break;
      case 'iron':
        state.ironOpen=true;
        Object.assign(player,{x:98.48,y:UPPER,z:TRACK_Z,surface:'iron-landing',angle:Math.PI/2,flashlightOn:false,crouching:false});
        start('rain','R로 우산을 펴고 한 바퀴 올라가자. 빈 계단은 SPACE로 뛰어넘어야 한다.');
        save('rain');emit('door-open');
        break;
      case 'debris':
        state.debrisAt=time;player.prying=true;player.crouching=false;emit('route-debris','잔해로 뒤따라오는 길을 막았다. 출구로!');
        break;
      default:return false;
    }
    return true;
  }
  function barrier(x,z){
    if(!state.trainDoor&&state.stage==='train'&&z<-3.12)return true;
    if(state.stage==='platform'&&!state.hasUmbrella&&x>21.2)return true;
    if(state.stage==='stairs'&&(state.pushAt===null||time-state.pushAt<.63)&&z<-13.58)return true;
    if(state.stage==='lobby'&&!state.gateOpen&&x>46.8)return true;
    if(state.stage==='cover'){
      if(x>77.05&&Math.abs(z-TRACK_Z)>=1.2)return true;
      if(COVERS.some(c=>Math.abs(z-(c.z+c.d/2-.075))<.135&&x>c.x-c.w/2&&x<c.x+c.w/2-c.opening))return true;
    }
    if(state.stage==='flood'&&!state.ironOpen&&x>97.82)return true;
    if(state.stage==='chase'&&player.y>FINAL.y-.3&&(state.debrisAt===null||time-state.debrisAt<.62)&&x<96.28)return true;
    return false;
  }
  function move(dx,dz,dt,run){
    const norm=Math.hypot(dx,dz),beforeX=player.x,beforeZ=player.z;
    player.landing=Math.max(0,player.landing-dt);
    player.running=!!(norm&&run&&!player.crouching&&!state.umbrella&&player.grounded);
    const inPower=state.phase==='blackout'&&state.stage==='train';
    if(norm&&!inPower){
      const speed=!player.grounded?AIR:player.crouching?CROUCH:player.running?RUN:state.umbrella?UMBRELLA:WALK;
      const stride=speed*dt/norm;
      const reference=player.grounded?player.y:player.airFrom??player.y;
      const tryMove=(x,z)=>{
        if(inMap(x,z,reference)&&!barrier(x,z)){player.x=x;player.z=z;}
      };
      // Use the same accessible rectangles for physics and the modelled floors.
      tryMove(player.x+dx*stride,player.z+dz*stride);
      if(player.x===beforeX&&player.z===beforeZ){tryMove(player.x+dx*stride,player.z);tryMove(player.x,player.z+dz*stride);}
      player.angle=Math.atan2(dx,dz);
    }
    const distance=Math.hypot(player.x-beforeX,player.z-beforeZ);
    player.moving=distance>.0001;
    player.speed=distance/dt;
    if(player.moving&&player.grounded){
      const cycle=player.running?MOTION.runCycle:player.crouching?.70:MOTION.walkCycle;
      player.gait+=distance/cycle;
      const beat=Math.floor(player.gait*2);
      if(beat!==player.beat){player.beat=beat;emit(player.crouching?'quiet-step':'step',undefined,{running:player.running});}
    }
    const {x,y,z}=player;
    if(player.grounded){
      const support=floorAt(x,z,y+.27,y-.34,missing);
      if(support){player.y=support.y;player.surface=support.id;return support;}
      player.grounded=false;player.airFrom=y;player.vy=0;
    }
    player.vy-=GRAVITY*dt;
    player.y+=player.vy*dt;
    const minimum=(player.airFrom??y)-.52;
    const support=player.vy<=0?floorAt(x,z,y+.04,Math.max(minimum,player.y-.015),missing):null;
    if(support){
      Object.assign(player,{y:support.y,surface:support.id,grounded:true,vy:0,landing:.15});
      emit('land');return support;
    }
    if(player.y<minimum){
      player.y=minimum;
      fail(state.stage==='flood'?'flood':state.stage==='chase'?'chase':'rain');
    }
    return null;
  }
  const makeEnemy=(id,type,x,y,z,angle,running=true)=>{
    const stride=running?1.5:1.1;
    return {...actor({x,y,z},angle),id,type,running:running&&time>0,moving:true,hasSeenPlayer:true,gait:(time+id*.29)*stride};
  };
  function updateTrain(dt){
    switch(state.phase){
      case 'investigate':
        if(player.x>-6.6){
          state.trainEnemy={x:11.85,z:.14};
          phase('retreat','좀비가 다가온다. 객차 끝으로 돌아가 손전등을 꺼!');
          emit('route-encounter');
        }
        break;
      case 'retreat': {
        const enemy=state.trainEnemy,dx=player.x-enemy.x,dz=player.z-enemy.z,d=Math.hypot(dx,dz);
        if(d>0){enemy.x+=dx/d*2.65*dt;enemy.z+=dz/d*2.65*dt;}
        zombies=[makeEnemy(0,'student',enemy.x,LOWER,enemy.z,Math.atan2(dx,dz),false)];
        if(player.x<-13.85&&!player.flashlightOn){phase('blackout','전기가 끊겼다. C로 몸을 낮추고 불이 꺼진 틈에 공구함까지 가자.');emit('route-blackout');}
        else if(d<.8)fail('train',zombies[0]);
        break;
      }
      case 'blackout':
      case 'sneak': {
        const enemy=state.trainEnemy;
        enemy.x=Math.max(-17,enemy.x-dt*2.26);
        enemy.z=mix(enemy.z,1.05,Math.min(1,dt*3));
        zombies=[makeEnemy(0,'student',enemy.x,LOWER,enemy.z,-Math.PI/2,false)];
        if(state.phase==='blackout'){
          if(time-state.phaseAt>=3)phase('sneak','몸을 낮춘 채 공구함으로 이동하자.');
          break;
        }
        if(player.flashlightOn||player.moving&&!player.crouching)state.exposure+=dt;
        else state.exposure=Math.max(0,state.exposure-dt*3);
        if(state.exposure>.34)fail('train',zombies[0]);
        else if(player.x>7.14){
          zombies=[];phase('crate','객실 조명이 돌아왔다. 녹색 공구함을 열어 빠루를 챙기자.');
          emit('route-relight');
        }
        break;
      }
      case 'door':
        if(state.trainDoorAt!==null&&!state.trainDoor&&time-state.trainDoorAt>=.73){
          state.trainDoor=true;player.prying=false;emit('door-open');
        }
        if(player.surface==='platform'){player.crouching=false;start('platform','승강장 비상장비함에서 우산을 챙기자.');}
        break;
    }
  }
  const electricPhase=()=>{
    const clock=(time-state.stageAt)%ELECTRIC.cycle;
    return clock>=ELECTRIC.on?'active':clock>=ELECTRIC.warn?'warning':'quiet';
  };
  function updatePlatform(){
    const electric=electricPhase();
    if(electric==='active'&&state.lastElectric!==electric)emit('route-sparks');
    state.lastElectric=electric;
    if(player.x>ELECTRIC.x&&player.x<ELECTRIC.end&&electric==='active'&&!state.umbrella){fail('electric');return;}
    if(player.x>40.7&&player.x<44.1&&player.z<-10.8){
      start('stairs','계단을 막은 구조물을 치워야 한다. 좀비가 뒤따라온다.');
      save('push');
    }
  }
  function updateLowerStairs(){
    if(state.pushStarted===null&&player.z<-11.6)state.pushStarted=time;
    if(state.pushAt!==null&&time-state.pushAt>=.63){
      player.prying=false;
      if(state.pushStarted!==null)state.pushStarted=null;
    }
    if(state.pushAt===null&&state.pushStarted!==null){
      const elapsed=time-state.pushStarted;
      if(elapsed>4)zombies=Array.from({length:3},(_,i)=>makeEnemy(i,['worker','commuter','teen'][i],
        Math.min(42.4-i*.4,25+(elapsed-4)*(3.1-i*.25)),LOWER,-9.8+i*.67,Math.PI/2));
      if(elapsed>=PUSH_TIME)fail('push',zombies[0]);
    }else zombies=[];
    if(player.surface==='gate-lobby'){
      start('lobby','개찰구 바로 옆에서 교통카드를 찾자.');
      player.prying=false;zombies=[];
    }
  }
  function updateCover(dt){
    const elapsed=time-state.stageAt-WAVE.delay;
    const wave=Math.floor(elapsed/WAVE.period),pass=elapsed-wave*WAVE.period;
    state.wave=wave;
    zombies=wave<0?[]:Array.from({length:WAVE.count},(_,i)=>{
      const x=WAVE.start+i*WAVE.spacing-pass*WAVE.speed;
      return x>WAVE.start+.12||x<WAVE.end?null:makeEnemy(i,['commuter','office','worker'][i],x,UPPER,TRACK_Z+(i-1)*.39,-Math.PI/2);
    }).filter(Boolean);
    state.waveActive=!!zombies.length;state.waveNext=elapsed<0?-elapsed:WAVE.period-pass;
    const safe=hidden();
    const watched=zombies.find(z=>z.x>player.x-2&&Math.abs(z.x-player.x)<(player.flashlightOn?7.0:3.9));
    if(!safe&&watched)state.exposure+=dt*(player.flashlightOn?3:1);
    else state.exposure=Math.max(0,state.exposure-dt*3.8);
    if(state.exposure>.32||!safe&&zombies.some(z=>horizontal(z,player)<.63)){fail('cover',watched??zombies[0]);return;}
    if(player.x>77.05&&player.x<77.85&&Math.abs(player.z-TRACK_Z)<1.2&&player.grounded){
      start('flood','SPACE로 콘크리트 발판을 건너자. 두 번째 발판부터는 오래 버티지 못한다.');
      zombies=[];player.crouching=false;save('flood');
    }
  }
  function updateFlood(dt,prevSurface){
    const onBlock=player.grounded&&player.surface?.startsWith('block-');
    if(!onBlock){state.blockAge=0;return;}
    if(player.surface!==prevSurface)state.blockAge=0;
    state.blockAge+=dt;
    if(player.surface==='block-4'&&!state.waterSpark){
      if(state.blockAge<=dt+.001){emit('route-sparks','4번 발판에 불꽃이 튄다. R로 우산을 펼쳐 2초 버티자.');}
      if(state.umbrella)state.sparkAge+=dt;
      else{
        state.sparkAge=0;
        if(state.blockAge>1.05){fail('spark');return;}
      }
      if(state.sparkAge>=SPARK_TIME){state.waterSpark=true;emit('route-message','방전이 멎었다. 마지막 발판으로 건너가자.');}
    }
    if(player.surface!=='block-1'&&state.blockAge>=BLOCK_TIME){
      missing.add(player.surface);state.collapsedAt=time;emit('route-debris');fail('flood');
    }
  }
  function updateStairs(dt,support){
    const p=stairProgress(support,player.x,player.z);
    if(p!==null)state.stairProgress=p;
    if(state.stage==='rain'){
      const roofed=state.stairProgress<.20;
      state.wetAge=roofed||state.umbrella?Math.max(0,state.wetAge-dt*2.5):state.wetAge+dt;
      if(state.wetAge>1.6){fail('rain');return;}
      if(player.surface==='landing-4'){
        start('chase','아래에서 좀비가 올라온다. 우산을 접고 SHIFT로 달려!');
        state.chasers=state.stairProgress-1.06;
        save('chase');emit('route-encounter');
      }
      return;
    }
    if(state.debrisAt!==null){
      if(time-state.debrisAt>.62)player.prying=false;
      if(player.x<93.5&&player.surface==='street'){
        player.crouching=state.umbrella=false;
        ending={elapsed:0,startX:player.x,startZ:player.z};
        start('street');emit('route-end');return;
      }
    }
    state.chasers=Math.min(state.debrisAt!==null?7.78:8,state.chasers+dt*.41);
    zombies=Array.from({length:3},(_,i)=>{
      const pos=positionOnStairs(state.chasers-i*.21);
      return makeEnemy(i,['worker','teen','commuter'][i],pos.x,pos.y,pos.z,pos.angle);
    });
    if(state.debrisAt===null&&player.y>8.5&&zombies.some(z=>Math.abs(player.y-z.y)<.55&&horizontal(player,z)<.74))fail('chase',zombies[0]);
  }
  function updateEnding(dt){
    ending.elapsed=Math.min(8.8,ending.elapsed+dt);
    const t=ending.elapsed,old=player.x;
    player.x=mix(ending.startX,89.1,smooth(0,3.8,t));
    player.z=mix(ending.startZ,TRACK_Z+.55,smooth(0,3.8,t));
    player.angle=-Math.PI/2;player.running=player.moving=player.x<old-.0001;
    player.gait+=Math.abs(player.x-old)/MOTION.runCycle;
  }
  function update(dt,keys,movement){
    if(death||dt<=0)return;
    dt=Math.min(dt,.05);time+=dt;
    if(ending){updateEnding(dt);return;}
    const dx=movement?.x??(Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft')));
    const dz=movement?.z??(Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp')));
    const run=keys.has('ShiftLeft')||keys.has('ShiftRight');
    const previous=player.grounded?player.surface:null;
    const support=move(player.prying?0:dx,player.prying?0:dz,dt,run);
    if(death)return;
    switch(state.stage){
      case 'train':updateTrain(dt);break;
      case 'platform':updatePlatform();break;
      case 'stairs':updateLowerStairs();break;
      case 'cover':updateCover(dt);break;
      case 'flood':updateFlood(dt,previous);break;
      case 'rain':
      case 'chase':updateStairs(dt,support);break;
    }
  }
  function objective(){
    switch(state.stage){
      case 'train':return ({
        light:'좌석 아래의 손전등 찾기',investigate:'손전등을 들고 객차 안쪽으로 이동',retreat:player.x<-13.85?'F · 손전등 끄기':'객차 끝으로 돌아가기',
        blackout:'암전이 지나갈 때까지 기다리기',sneak:'C로 몸을 낮춰 공구함까지 이동',crate:state.crateOpen?'공구함에서 빠루 줍기':'녹색 비상 공구함 열기',door:'빠루로 객차 문을 열고 승강장으로 이동',
      })[state.phase];
      case 'platform':return !state.hasUmbrella?'비상장비함에서 우산 줍기':player.x<ELECTRIC.end?'불꽃이 잦아들 때 달리거나 우산을 펴고 통과':'복도 끝 계단으로 이동';
      case 'stairs':return state.pushAt===null?'계단을 막는 구조물 밀기':'계단을 올라 개찰구로 이동';
      case 'lobby':return state.hasCard?'개찰구에 교통카드 태그':'개찰구 근처에서 교통카드 줍기';
      case 'cover':return '손전등을 끄고 주황색 엄폐물 뒤에서 C · 무리가 지나가면 통로를 따라 이동';
      case 'flood':return player.surface==='iron-landing'?'철문 열기':player.surface==='block-4'&&!state.waterSpark?
        state.umbrella?'우산을 유지하고 방전이 끝날 때까지 버티기':'R · 우산을 펴서 방전 막기':'SPACE · 콘크리트 발판을 건너 철문으로 이동';
      case 'rain':return state.umbrella?'우산을 쓴 채 빈 계단을 뛰어넘기':'R로 우산을 펼치고 빈 계단을 뛰어넘기';
      case 'chase':return state.debrisAt!==null?'열린 출구로 이동':state.stairProgress>7.78?'E · 잔해를 무너뜨려 추격로 막기':'우산을 접고 달려 두 번째 바퀴 오르기';
      default:return '지상 탈출 완료';
    }
  }
  function waypoint(){
    switch(state.stage){
      case 'train':return ({light:POINTS.flashlight,retreat:POINTS.return,sneak:POINTS.crate,crate:POINTS.crate,door:POINTS.trainDoor})[state.phase]??null;
      case 'platform':return !state.hasUmbrella?POINTS.umbrella:{x:42.4,z:-11.5,y:LOWER,label:'상행 계단'};
      case 'stairs':return state.pushAt===null?POINTS.push:null;
      case 'lobby':return state.hasCard?POINTS.gate:POINTS.card;
      case 'cover': {
        const target=COVERS.find(c=>c.x>player.x+.7)??POINTS.flood;
        return {...target,y:UPPER,label:target.label??'다음 엄폐물'};
      }
      case 'rain':
      case 'chase': {
        if(state.stairProgress>=8)return FINAL;
        const next=STAIR_LANDINGS[Math.floor(state.stairProgress)+1];
        return {x:next.cx,z:next.cz,y:next.y,label:'다음 계단'};
      }
      default:return null;
    }
  }
  function timer(){
    if(state.stage==='train'&&state.phase==='blackout')return {label:'암전',left:Math.max(0,3-(time-state.phaseAt)),total:3};
    if(state.stage==='platform'&&player.x>20&&player.x<ELECTRIC.end){
      const electric=electricPhase(),clock=(time-state.stageAt)%ELECTRIC.cycle;
      return {label:electric==='active'?'⚡ 방전 중':electric==='warning'?'⚡ 방전 임박':'다음 방전',left:(electric==='active'?ELECTRIC.cycle:ELECTRIC.on)-clock,total:electric==='active'?ELECTRIC.cycle-ELECTRIC.on:ELECTRIC.on,danger:electric!=='quiet'};
    }
    if(state.stage==='stairs'&&state.pushStarted!==null&&state.pushAt===null)return {label:'좀비 접근',left:Math.max(0,PUSH_TIME-(time-state.pushStarted)),total:PUSH_TIME,danger:true};
    if(state.stage==='cover')return state.waveActive?{label:hidden()?'엄폐 중':'좀비가 지나가는 중',danger:!hidden()}:{label:'다음 무리',left:state.waveNext||WAVE.delay,total:state.wave<0?WAVE.delay:WAVE.period};
    if(state.stage==='flood'&&player.grounded&&player.surface?.startsWith('block-')&&player.surface!=='block-1'){
      if(player.surface==='block-4'&&!state.waterSpark)return {label:state.umbrella?'방전 차단':'⚡ 우산 필요',left:Math.max(0,SPARK_TIME-state.sparkAge),total:SPARK_TIME,danger:!state.umbrella};
      return {label:'발판 붕괴',left:Math.max(0,BLOCK_TIME-state.blockAge),total:BLOCK_TIME,danger:state.blockAge>3.4};
    }
    if(state.stage==='rain'&&state.wetAge>.05)return {label:'비바람 노출',left:Math.max(0,1.6-state.wetAge),total:1.6,danger:true};
    return null;
  }
  function endingFrame(){
    if(!ending)return null;
    const t=ending.elapsed;
    return {...ending,subtitle:t>1.2&&t<5.8?'빗소리 사이로, 역 밖의 공기가 밀려왔다.':'',
      cutOpacity:smooth(6.4,8.0,t)*.88,showTitle:t>=6.7,fade:smooth(6.7,8.55,t),complete:t>=8.7};
  }
  reset();
  return {
    reset,respawn,update,interact,jump,toggleCrouch,toggleFlashlight,toggleUmbrella,advanceDeath,
    drainEvents:()=>events.splice(0),waypoint,hidden,electricPhase,
    support:(x,z,maxY)=>floorAt(x,z,maxY,maxY-1.72,missing),
    get opening(){
      const started=state.debrisAt??state.pushAt??state.trainDoorAt;
      return player.prying?{progress:clamp((time-started)/(state.stage==='train'?.73:.63))}:null;
    },
    get player(){return player;},get state(){return state;},get time(){return time;},get zombies(){return zombies;},
    get missing(){return missing;},get death(){return death;},get ending(){return endingFrame();},
    get checkpoint(){return {active:!!checkpoint,id:checkpoint?.id??null,respawns,position:checkpoint?{x:checkpoint.player.x,y:checkpoint.player.y,z:checkpoint.player.z}:null};},
    get objective(){return objective();},get timer(){return timer();},get area(){return CHAPTER_NAMES[state.stage];},
    get interactionHint(){const a=action();return a?a[0]?'E · '+a[1]:a[1]:'';},
    get threat(){return state.stage==='train'?state.phase==='retreat'?.9:state.exposure:state.stage==='cover'?
      Math.max(hidden()?.16:0,state.exposure*1.8):state.stage==='chase'&&state.debrisAt===null?.82:state.pushStarted!==null&&state.pushAt===null?.72:0;},
    get blackout(){
      if(state.stage!=='train')return 0;
      if(state.phase==='blackout')return smooth(0,.28,time-state.phaseAt);
      if(state.phase==='sneak')return .94;
      return state.phase==='crate'?1-smooth(0,.75,time-state.phaseAt):0;
    },
  };
}
