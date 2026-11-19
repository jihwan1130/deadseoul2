import {MOTION,clamp,mix,smooth} from './character-motion.mjs';
import {
  BLOCKS,BLOCK_TIME,COVERS,ELECTRIC,FINAL,LOWER,POINTS,PUSH_TIME,SPARK_TIME,
  TRACK_Z,UPPER,WAVE,floorAt,inMap,positionOnStairs,stairProgress,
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

export function createStationRoute(){
  let player,state,time,events,zombies,death,checkpoint,respawns,missing,ending;

  function emit(type,extra){events.push({type,...extra});}
  function start(stage){
    state.stage=stage;state.stageAt=time;
  }
  function reset(){
    player=actor(POINTS.spawn);
    state={stage:'train',stageAt:0,phase:'light',phaseAt:0,crateOpen:false,hasCrowbar:false,trainDoor:false,trainDoorAt:null,
      hasUmbrella:false,umbrella:false,hasCard:false,gateOpen:false,pushStarted:null,pushAt:null,
      ironOpen:false,debrisAt:null,waterSpark:false,blockAge:0,sparkAge:0,wetAge:0,
      stairProgress:0,chasers:0,exposure:0};
    time=0;events=[];zombies=[];missing=new Set();death=checkpoint=ending=null;respawns=0;
    player.surface='carriage';
  }
  function save(id){
    if(checkpoint?.id===id)return;
    checkpoint={id,time,player:structuredClone(player),state:structuredClone(state),missing:[...missing]};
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
  function phase(next){
    state.phase=next;state.phaseAt=time;
  }
  function fail(reason,killer){
    if(death)return;
    player.hp=0;player.moving=player.running=false;player.prying=false;
    death={reason,age:0,killerId:killer?.id,x:player.x,y:player.y,z:player.z};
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
    if(player.surface==='block-4'&&!state.waterSpark)return false;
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
      if(state.hasCard&&near(POINTS.gate))return ['gate','교통카드 태그'];
    }
    if(state.stage==='flood'&&state.waterSpark&&near(POINTS.iron))return ['iron','철문 열기'];
    if(state.stage==='chase'&&state.debrisAt===null&&near(FINAL))return ['debris','잔해 무너뜨리기'];
    return null;
  }
  function interact(){
    const [id]=action()??[];
    switch(id){
      case 'light':
        player.hasFlashlight=player.flashlightOn=true;
        phase('investigate');
        save('train');emit('pickup');
        break;
      case 'crate':
        state.crateOpen=true;emit('door-open');
        break;
      case 'crowbar':
        state.hasCrowbar=true;phase('door');emit('pickup');
        break;
      case 'train':
        state.trainDoorAt=time;player.prying=true;player.crouching=false;emit('pry-start');
        break;
      case 'umbrella':
        state.hasUmbrella=true;emit('pickup');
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
        start('cover');emit('route-gate');
        break;
      case 'iron':
        state.ironOpen=true;
        Object.assign(player,{x:98.48,y:UPPER,z:TRACK_Z,surface:'iron-landing',angle:Math.PI/2,flashlightOn:false,crouching:false});
        start('rain');
        save('rain');emit('door-open');
        break;
      case 'debris':
        state.debrisAt=time;player.prying=true;player.crouching=false;emit('route-debris');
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
      if(beat!==player.beat){player.beat=beat;emit(player.crouching?'quiet-step':'step',{running:player.running});}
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
          phase('retreat');
          emit('route-encounter');
        }
        break;
      case 'retreat': {
        const enemy=state.trainEnemy,dx=player.x-enemy.x,dz=player.z-enemy.z,d=Math.hypot(dx,dz);
        if(d>0){enemy.x+=dx/d*2.65*dt;enemy.z+=dz/d*2.65*dt;}
        zombies=[makeEnemy(0,'student',enemy.x,LOWER,enemy.z,Math.atan2(dx,dz),false)];
        if(player.x<-13.85&&!player.flashlightOn){phase('blackout');emit('route-blackout');}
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
          if(time-state.phaseAt>=3)phase('sneak');
          break;
        }
        if(player.flashlightOn||player.moving&&!player.crouching)state.exposure+=dt;
        else state.exposure=Math.max(0,state.exposure-dt*3);
        if(state.exposure>.34)fail('train',zombies[0]);
        else if(player.x>7.14){
          zombies=[];phase('crate');
        }
        break;
      }
      case 'door':
        if(state.trainDoorAt!==null&&!state.trainDoor&&time-state.trainDoorAt>=.73){
          state.trainDoor=true;player.prying=false;emit('door-open');
        }
        if(player.surface==='platform'){player.crouching=false;start('platform');}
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
      start('stairs');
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
      start('lobby');
      player.prying=false;zombies=[];
    }
  }
  function updateCover(dt){
    const elapsed=time-state.stageAt-WAVE.delay;
    const wave=Math.floor(elapsed/WAVE.period),pass=elapsed-wave*WAVE.period;
    zombies=wave<0?[]:Array.from({length:WAVE.count},(_,i)=>{
      const x=WAVE.start+i*WAVE.spacing-pass*WAVE.speed;
      return x>WAVE.start+.12||x<WAVE.end?null:makeEnemy(i,['commuter','office','worker'][i],x,UPPER,TRACK_Z+(i-1)*.39,-Math.PI/2);
    }).filter(Boolean);
    const safe=hidden();
    const watched=zombies.find(z=>z.x>player.x-2&&Math.abs(z.x-player.x)<(player.flashlightOn?7.0:3.9));
    if(!safe&&watched)state.exposure+=dt*(player.flashlightOn?3:1);
    else state.exposure=Math.max(0,state.exposure-dt*3.8);
    if(state.exposure>.32||!safe&&zombies.some(z=>horizontal(z,player)<.63)){fail('cover',watched??zombies[0]);return;}
    if(player.x>77.05&&player.x<77.85&&Math.abs(player.z-TRACK_Z)<1.2&&player.grounded){
      start('flood');
      zombies=[];player.crouching=false;save('flood');
    }
  }
  function updateFlood(dt,prevSurface){
    const onBlock=player.grounded&&player.surface?.startsWith('block-');
    if(!onBlock){state.blockAge=0;return;}
    if(player.surface!==prevSurface)state.blockAge=0;
    state.blockAge+=dt;
    if(player.surface==='block-4'&&!state.waterSpark){
      if(state.blockAge<=dt+.001)emit('route-sparks');
      if(state.umbrella)state.sparkAge+=dt;
      else{
        state.sparkAge=0;
        if(state.blockAge>1.05){fail('spark');return;}
      }
      if(state.sparkAge>=SPARK_TIME)state.waterSpark=true;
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
        start('chase');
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
  function endingFrame(){
    if(!ending)return null;
    const t=ending.elapsed;
    return {...ending,subtitle:t>1.2&&t<5.8?'빗소리 사이로, 역 밖의 공기가 밀려왔다.':'',
      cutOpacity:smooth(6.4,8.0,t)*.88,showTitle:t>=6.7,fade:smooth(6.7,8.55,t),complete:t>=8.7};
  }
  reset();
  return {
    reset,respawn,update,interact,jump,toggleCrouch,toggleFlashlight,toggleUmbrella,advanceDeath,
    drainEvents:()=>events.splice(0),hidden,electricPhase,
    support:(x,z,maxY)=>floorAt(x,z,maxY,maxY-1.72,missing),
    get opening(){
      const started=state.debrisAt??state.pushAt??state.trainDoorAt;
      return player.prying?{progress:clamp((time-started)/(state.stage==='train'?.73:.63))}:null;
    },
    get player(){return player;},get state(){return state;},get time(){return time;},get zombies(){return zombies;},
    get missing(){return missing;},get death(){return death;},get ending(){return endingFrame();},
    get checkpoint(){return {active:!!checkpoint,id:checkpoint?.id??null,respawns,position:checkpoint?{x:checkpoint.player.x,y:checkpoint.player.y,z:checkpoint.player.z}:null};},
    get interactionHint(){const a=action();return a?'E · '+a[1]:'';},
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
