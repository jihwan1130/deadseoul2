import {TUNE as T, DIFFICULTIES, TOOLS, NOISE_SOURCES} from './escape-tuning.mjs';
import {ALT_RELEASES,APPLIANCES,BARRICADES,BUS,CHECKPOINTS,EXIT_RELEASES,IN_ZONE,INSIDE_STORE,JOURNALS,OFFICE_SWITCH,PICKUPS,PLAZA,PLAZA_ALARM,RESCUE,STAGES,STREET,STREET_ALARM,UNDER_SHOP} from './escape-level.mjs';
import {ZONES,ZONE_BY_ID,zoneAt,noisyFloorAt,spread} from './escape-zones.mjs';

const MESSAGES=[null,
  'OO역 일대 감염 확산. 시민은 지하 이동을 멈추고 구청 앞 대피 버스로 이동 바랍니다.',
  '지하철 전 노선 운행 중단. 역사 내 방화 셔터가 자동으로 내려갈 수 있습니다.',
  '2·3번 출구 방향 대량 감염 확인. 1번 출구를 이용하십시오.',
  '구청 앞 대피 버스 곧 출발. 큰 소리를 내지 마십시오.',
  '마지막 대피 버스입니다.',
];
const DIST=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const POINT=p=>({x:p.x,y:p.y,z:p.z});
// 4-2 per-archetype cone. A listener is blind; the walker numbers are the baseline.
const CONE={
  walker:{fov:T.VISION_FOV_DEG,lit:T.VISION_RANGE_LIT,dark:T.VISION_RANGE_DARK},
  listener:{fov:0,lit:0,dark:0},
  runner:{fov:T.RUNNER_ANGLE,lit:T.RUNNER_SIGHT,dark:T.RUNNER_SIGHT},
  horde:{fov:T.HORDE_FOV_DEG,lit:T.HORDE_VISION,dark:T.HORDE_VISION},
  firesuit:{fov:T.VISION_FOV_DEG,lit:T.FIRESUIT_SIGHT,dark:T.FIRESUIT_SIGHT},
};
const RANK={idle:0,return:1,search:2,alert:3,investigate:4,lured:4,chase:5};
const sameLevel=(a,b)=>Math.abs(a.y-b.y)<T.USE_HEIGHT;
const inAngle=(a,b,degrees)=>((b.x-a.x)*Math.sin(a.angle)+(b.z-a.z)*Math.cos(a.angle))/Math.max(DIST(a,b),.001)>=Math.cos(degrees*Math.PI/360);
const copy=state=>JSON.parse(JSON.stringify(state));
const forStage=(p,stage)=>stage===1?p.y<1&&p.z>=-3.5&&p.x<18:stage===2?p.y<4.1&&p.x<55&&p.z< -3.5:stage===3?p.y>=4.1&&p.x<55:stage===4?p.x>=79&&p.x<178:p.x>=178;
const AUDIO={
  platform:'거기 누구 있어요? CCTV에 보여요. 상행 셔터가 내려갔어요. 승강장 끝 관리실에서 올려야 해요.',
  tunnel:'통로에 있는 놈들은 눈이 안 보여요. 대신 귀가 밝아요. 뛰지 마세요.',
  open:'됐어요, 올라가세요. 개찰구는 교통카드로 열려요.',
  gate:'1번 출구는 비상 잠금이에요. 복도 해제함이나 약국 안쪽 레버로 풀 수 있어요.',
  release:'나가세요, 빨리. 저도 곧 따라… 잠깐, 문이…',
};
const DEATH={
  listener:'발걸음 소리가 청각형을 불렀다. 거리를 두고 천천히 지나가자.',
  runner:'러너는 나보다 빠르다. 도로 위 높은 발판으로 피하자.',
  horde:'군중과 마주치면 벗어날 수 없다. 경보 차량으로 길을 비우자.',
  firesuit:'방화복은 소화기를 버틴다. 소리로 다른 곳에 유인하자.',
  injured:'부상 중에 다시 붙잡혔다. 숨을 돌리거나 붕대를 써 보자.',
  grabbed:'A와 D를 번갈아 눌러 붙잡은 손을 떼어 내자.',
  office:'관리실 문이 버티지 못했다. E를 유지하고 문틈의 팔을 클릭하자.',
  defense:'세 바리케이드가 모두 무너졌다. 약해진 곳에서 E를 눌러 화물을 밀자.',
  'early-hide-exit':'너무 일찍 나왔다. 옷장에서 좀비가 돌아서는 모습을 보고 나오자.',
  'fake-exit':'봉쇄된 출구에서 좀비에게 붙잡혔다. 경보가 울리면 계단에서 빠져나오자.',
  contact:'좀비에게 붙잡혔다. 소리와 이동 경로를 먼저 살피자.',
};

// 4-4 ledger: one row per zone. Staging (기척/출현/몰려옴) lands in Phase 2;
// Phase 1 only accumulates, propagates and decays the level.
const blankZones=()=>Object.fromEntries(ZONES.map(z=>[z.id,{level:0,quiet:0,visited:0,last:null}]));

export function createEscapeChapter(ctx,{random,difficulty='normal',debug=false}={}){
  let state,stats,settings;
  const player=()=>ctx.player();
  const enemies=()=>ctx.zombies();
  const text=message=>ctx.emit('message',message);
  const near=(target,range=T.USE_REACH)=>sameLevel(player(),target)&&DIST(player(),target)<=range&&ctx.sight(player(),target);
  const radio=key=>{
    if(!state.radio.includes(key)){state.radio.push(key);ctx.emit('chapter-radio',AUDIO[key]);}
  };
  function reset(value=difficulty,alternate=false){
    settings=DIFFICULTIES[value]??DIFFICULTIES.normal;
    state={stage:1,difficulty:DIFFICULTIES[value]?value:'normal',clock:0,durability:settings.durability,durabilityMax:settings.durability,bag:Array(T.BAG_SLOTS).fill(null),selected:0,taken:[],loose:[],used:[],logs:[],texts:[],radio:[],
      notices:[],noises:[],grab:null,injury:0,charges:settings.charges,hold:null,footClock:0,office:null,rescue:0,rescueNoise:0,choice:null,companion:null,companionWarning:0,
      zones:blankZones(),zone:null,threat:0,lastFloor:null,
      release:null,releasePoints:EXIT_RELEASES.map((p,i)=>alternate&&random()<.5?ALT_RELEASES[i]:p),alarm:null,exitAlarm:null,vehicleUsed:false,flight:null,spray:null,smoke:null,effect:null,defense:null,arrival:0,runEnded:null,streetIntro:0,trainBang:0,route:null};
    stats={stages:[0,0,0,0,0],deaths:[0,0,0,0,0],reasons:{},kills:[],noticed:0,injuries:0,plazaAttempts:0,plazaDurability:null};
  }
  reset();
  const snapshot=()=>copy(state);
  const totals=()=>copy(stats);
  function restore(saved,runStats){
    if(saved){state=copy(saved);settings=DIFFICULTIES[state.difficulty];}
    if(runStats)stats=copy(runStats);
    state.grab=null;state.hold=null;state.flight=null;state.spray=null;state.effect=null;state.noises=[];
    if(state.stage===5){stats.plazaAttempts++;}
  }
  function notifyStage(n){
    if(state.texts.some(entry=>entry.stage===n))return;
    const entry={stage:n,text:MESSAGES[n]};state.texts.push(entry);state.notices.push({...entry,left:T.NOTIFICATION_SECONDS});ctx.emit('chapter-text',entry.text);
  }
  function enterStage(n){
    state.stage=n;state.footClock=0;state.hold=null;notifyStage(n);
    if(n===2)radio('platform');
    if(n===4){state.streetIntro=1.8;ctx.emit('street-intro','정류장 쪽에서 유리창이 깨졌다. 도로를 살피자.');}
  }
  function start(){notifyStage(state.stage);}
  function seed(id){
    const p=CHECKPOINTS[id];if(!p)return false;
    enterStage(p.stage);
    if(p.stage>1){ctx.own('crowbar');player().hasFlashlight=true;player().flashlightOn=true;}
    if(id>=3){ctx.unlock('s2-shutter');ctx.unlock('s2-return');state.office={elapsed:T.S2_DOOR_HOLD_DURATION,complete:true,gauge:T.S2_DOOR_GAUGE};}
    if(id>=4){ctx.own('transitCard');state.taken.push('b1-transit-card');ctx.unlock('ticket-gate');}
    if(id>=5)state.choice='skip';
    if(id>=6){state.release='A';ctx.unlock('exit-one');}
    if(id>=8)beginDefense(false);
    return true;
  }
  function targetNoise(z,pos,duration,source,loudness,delay=0){
    if(z.hp<=0||z.hideSearch?.phase==='return'||z.state==='grabbing'||z.state==='dead')return;
    if(z.state==='chase'&&z.behavior!=='horde'&&z.behavior!=='firesuit'&&!['exit-lure','exit-horde'].includes(source))return;
    if(z.investigation?.loudness>loudness&&z.investigation.source!==source)return;
    z.withdrawn=false;z.shopTriggered=true;z.alerted=false;z.hasSeenPlayer=false;z.retreating=false;z.path=[];z.pathTimer=0;
    z.exposure=0;z.search=null;
    z.investigation={target:POINT(pos),duration,left:duration,source,loudness,delay,age:0,arrived:false};
    z.state=['alarm','bottle','exit-lure','phone'].includes(source)?'lured':'investigate';
  }
  // 4-1: a plain walker only escalates to `alert` on footsteps; a listener walks over.
  function hearStep(z,position,loudness){
    if(z.hp<=0||z.hideSearch||z.state==='grabbing'||RANK[z.state]>=RANK.alert)return;
    z.exposure=Math.max(z.exposure??0,T.EXPOSURE_TO_ALERT);
    z.lastHeard=POINT(position);z.heardLoudness=loudness;
    changeState(z,'alert');
  }
  /* 4-3 single entry point for every sound in the chapter. `zoneAdd` feeds the
   * quiet-zone ledger, `radius` decides who can hear it at all, and the zone
   * graph scales both by 100% / 50% (open door) / 25% (closed door). */
  function emitNoise({position,source,radius,zoneAdd,delay=0}){
    const preset=NOISE_SOURCES[source]??{radius:radius??0,zoneAdd:0,reach:'investigate'};
    const range=radius??preset.radius,add=zoneAdd??preset.zoneAdd;
    if(debug)state.noises.push({position:POINT(position),radius:range,source,left:T.DEBUG_NOISE_SECONDS});
    const origin=zoneAt(position),reached=origin?spread(origin.id,ctx.locked):new Map();
    if(origin)state.zones[origin.id].last={...POINT(position),source};
    for(const [id,{factor}] of reached)if(add>0)state.zones[id].level=Math.min(T.QUIET_STAGE_SWARM,state.zones[id].level+add*factor);
    const section=ctx.section(position);
    for(const z of enemies()){
      if(z.section!==section||z.region==='train'||!enabled(z)||z.safeZone)continue;
      const behavior=z.behavior??'walker';
      if(behavior==='runner'&&source!=='sprint')continue;
      if(behavior==='firesuit'&&!['alarm','bottle'].includes(source))continue;
      if(behavior==='horde'&&!['alarm','bottle','sprint','kill','phone','emergency'].includes(source))continue;
      if(z.shopId&&!z.shopTriggered&&source==='sprint')continue;
      const here=zoneAt(z),hop=origin&&here?reached.get(here.id):here===origin?{factor:1,at:null}:null;
      const factor=origin&&here?hop?.factor??0:1;
      if(!factor)continue;
      // Closed doors only ever reveal the doorway, never the real source.
      const target=hop?.at??position;
      if(DIST(z,target)>range*factor||Math.abs(z.y-target.y)>2.4)continue;
      const reach=preset.reach==='alert'&&behavior!=='listener'?'alert':'investigate';
      if(reach==='alert'){hearStep(z,target,range*factor);continue;}
      const time=source==='bottle'?T.BOTTLE_INVESTIGATE:source==='alarm'?T.CAR_ALARM_DURATION+(behavior==='horde'?T.HORDE_RETURN_DELAY:0):
        behavior==='listener'?T.LISTENER_SEARCH:T.WALKER_SEARCH;
      targetNoise(z,target,time,source,range*factor,delay);
    }
  }
  function enabled(z){
    if(z.hp<=0||z.corpseRemoved)return false;
    if(z.practice)return ctx.owns('crowbar');
    if(z.teaser)return !!(state.office&&!state.office.complete&&state.office.elapsed>=T.S2_FIRESUIT_AT&&state.office.elapsed<T.S2_FIRESUIT_AT+3.1);
    if(z.section===PLAZA)return !!state.defense&&(z.at??0)<=state.defense.elapsed;
    return true;
  }
  const isSafe=p=>ctx.section(p)===STREET&&IN_ZONE(p,INSIDE_STORE);
  const manages=z=>z.region!=='train'||z.practice;
  /* 4-2. Dark zones halve the useful range, crouching shrinks it further, and a
   * lit torch makes the player read as if standing in the light. Inside 2 m the
   * cone still applies but distance no longer matters. Eye-level occluders are
   * handled by ctx.sight; clear glass is deliberately see-through. */
  function visible(z,p){
    const behavior=z.behavior??'walker';
    const cone=CONE[behavior]??CONE.walker;
    if(!cone.fov||p.hidden||isSafe(p)||z.practice||z.hideSearch||!z.shopTriggered&&z.shopId)return false;
    if(state.smoke&&ctx.section(z)===state.smoke.section&&state.smoke.y-p.y<T.USE_HEIGHT&&behavior!=='firesuit'&&
       (DIST(z,state.smoke)<T.EXTINGUISHER_RANGE||DIST(p,state.smoke)<T.EXTINGUISHER_RANGE))return false;
    const distance=DIST(z,p);
    if(Math.abs(z.y-p.y)>T.VISION_HEIGHT_TOLERANCE||!ctx.sight(z,p))return false;
    if(!inAngle(z,p,cone.fov))return false;
    if(distance<=T.CLOSE_RANGE_ALWAYS_SEEN)return true;
    const bright=playerLit(p);
    let range=(bright?cone.lit:cone.dark)*settings.sight;
    if(p.crouching)range*=T.CROUCH_VISION_MULT;
    return distance<=range;
  }
  // A torch, or a lit zone, puts the player in the "bright" sight bracket.
  const playerLit=p=>!!p.flashlightOn||(zoneAt(p)?.lit??true);
  function changeState(z,next){
    if(next==='chase'&&z.state!==next)stats.noticed++;
    if(next!=='search')z.search=null;
    if(next==='alert')z.alertLeft=T.ALERT_FORGET;
    z.state=next;z.hasSeenPlayer=next==='chase';z.retreating=next==='return';z.alerted=RANK[next]>=RANK.alert;
  }
  // 4-1: lose sight -> walk to the last known point -> search 4~6 s -> return.
  function startSearch(z){
    z.investigation=null;z.path=[];z.pathTimer=0;
    z.search={left:T.SEARCH_MIN+random()*(T.SEARCH_MAX-T.SEARCH_MIN),sweep:0,base:z.angle};
    changeState(z,'search');
  }
  function observeOriginal(z,chasing){
    if(chasing&&z.state!=='chase')stats.noticed++;
    z.state=chasing?'chase':z.retreating?'return':'idle';
  }
  function startReturn(z){
    z.investigation=null;z.path=[];z.pathTimer=0;z.lastKnown=null;
    changeState(z,'return');
  }
  function updateThreat(z,dt){
    if(!enabled(z))return;
    if(z.teaser){z.z=z.home.z+(state.office.elapsed-T.S2_FIRESUIT_AT)*.79;z.angle=0;z.moving=true;z.gait+=dt;return;}
    if(z.behavior==='runner'&&z.section===PLAZA&&!z.jumped){
      z.airborneIntro=true;z.jumpClock=(z.jumpClock??0)+dt;
      const t=Math.min(1,z.jumpClock/T.S5_RUNNER_JUMP);
      z.z=z.home.z-3.0*t;z.y=z.home.y+2.65*Math.sin(Math.PI*t);z.moving=true;z.running=true;z.angle=Math.PI;z.gait+=dt*3;
      if(t>=1){z.jumped=true;z.airborneIntro=false;z.y=z.home.y;z.home=POINT(z);}
      return;
    }
    if(z.hideSearch){ctx.advanceHide(z,dt);return;}
    if(z.withdrawn)return;
    if(z.stunLeft>0){z.stunLeft=Math.max(0,z.stunLeft-dt);z.moving=false;changeState(z,'stunned');return;}
    if(z.state==='grabbing')return;
    if(z.state==='stunned')changeState(z,'idle');
    if(z.practice&&!z.hasSeenPlayer)return;
    const p=player(), behavior=z.behavior??'walker',inv=z.investigation;
    const distract=inv&&(['exit-lure','panel'].includes(inv.source)&&inv.delay>0||['horde','firesuit'].includes(behavior)&&['bottle','alarm'].includes(inv.source)||inv.source==='exit-lure');
    const runnerBlocked=behavior==='runner'&&ctx.runnerSafe(p);
    if(runnerBlocked&&z.state==='chase'){
      z.highWait=(z.highWait??0)+dt;
      if(z.highWait>=T.RUNNER_WAIT){z.highWait=0;startReturn(z);}
      else if(z.lastKnown)ctx.steer(z,z.lastKnown,T.RUNNER_SPEED*ctx.runSpeed,dt);
      return;
    }
    if(!runnerBlocked)z.highWait=0;
    // 4-2 exposure: 0.5 s in the cone raises an alert, 1.2 s starts a chase,
    // and leaving the cone bleeds the meter back down at half a second per second.
    const seen=!distract&&!runnerBlocked&&visible(z,p);
    z.exposure=seen?(z.exposure??0)+dt:Math.max(0,(z.exposure??0)-dt*T.EXPOSURE_DECAY);
    // Scripted reactivation (doorway crossings, shop entries) still forces a chase.
    const forced=z.hasSeenPlayer&&z.state!=='chase'&&!isSafe(p)&&!distract&&!runnerBlocked;
    if(forced||seen&&z.exposure>=T.EXPOSURE_TO_CHASE){
      z.investigation=null;z.search=null;z.lastHeard=null;
      changeState(z,'chase');z.lastKnown=POINT(p);z.forget=T.CHASE_FORGET;
      z.exposure=Math.max(z.exposure,T.EXPOSURE_TO_CHASE);z.hunt=0;
    }else if(z.state==='chase'){
      if(seen){z.lastKnown=POINT(p);z.forget=T.CHASE_FORGET;z.hunt=0;}
      else{
        z.forget=(z.forget??T.CHASE_FORGET)-dt;z.hunt=(z.hunt??0)+dt;
        // 4-1: the enemy never knows where the player went, only where it last
        // looked. Give up once it gets there, or once the walk takes too long.
        if(z.forget<=0&&(!z.lastKnown||DIST(z,z.lastKnown)<.6||z.hunt>=T.CHASE_HUNT_MAX))startSearch(z);
      }
    }else if(seen&&z.exposure>=T.EXPOSURE_TO_ALERT&&RANK[z.state]<RANK.alert){
      z.lastHeard=POINT(p);changeState(z,'alert');
    }
    // 0.4 s wind-up gesture, so a lunge is never the first thing the player sees.
    const reaching=RANK[z.state]>=RANK.chase&&!p.hidden&&Math.abs(z.y-p.y)<1.2&&DIST(z,p)<=T.ATTACK_TELL_RANGE;
    z.tell=reaching?Math.min(T.ATTACK_TELL,(z.tell??0)+dt):0;
    if(z.state==='alert'){
      z.alertLeft=(z.alertLeft??T.ALERT_FORGET)-dt;
      const look=z.lastHeard??(seen?POINT(p):null);
      if(look)z.angle=Math.atan2(look.x-z.x,look.z-z.z);
      z.moving=false;z.speed=0;
      if(z.exposure<T.EXPOSURE_TO_ALERT&&z.alertLeft<=0){z.lastHeard=null;startReturn(z);}
      return;
    }
    if(z.state==='search'){
      const s=z.search??(z.search={left:T.SEARCH_MAX,sweep:0,base:z.angle});
      s.left-=dt;s.sweep+=dt;
      // Head sweep in place. Searching a wardrobe the enemy actually watched the
      // player enter is handled by ctx.advanceHide above, not here.
      z.angle=s.base+Math.sin(s.sweep*1.7)*.9;
      z.moving=false;z.speed=0;
      if(s.left<=0)startReturn(z);
      return;
    }
    const speed=inv?.source==='exit-lure'?T.S3_ALARM_RUSH:inv?.source==='exit-horde'?T.S3_HORDE_SPEED:behavior==='runner'?T.RUNNER_SPEED*ctx.runSpeed:behavior==='horde'?T.HORDE_SPEED_MULT*ctx.walkerSpeed:
      behavior==='firesuit'?T.FIRESUIT_SPEED*ctx.walkSpeed:behavior==='listener'?(z.investigation?T.LISTENER_RUSH:T.LISTENER_SPEED)*ctx.walkerSpeed:ctx.walkerSpeed;
    if(z.investigation){
      const i=z.investigation;i.age+=dt;
      if(i.delay>0){i.delay-=dt;z.angle=Math.atan2(i.target.x-z.x,i.target.z-z.z);return;}
      const fixed=['alarm','exit-lure'].includes(i.source);
      if(DIST(z,i.target)<.85&&Math.abs(z.y-i.target.y)<.8){i.arrived=true;}
      if(i.arrived||fixed)i.left-=dt;
      if(i.left<=0||i.age>Math.max(i.duration+20,34)){startReturn(z);return;}
      if(!i.arrived)ctx.steer(z,i.target,speed,dt);
      return;
    }
    if(z.state==='chase'&&z.lastKnown){ctx.steer(z,z.lastKnown,speed,dt);return;}
    if(z.state==='return'){
      if(DIST(z,z.home)<.42){changeState(z,'idle');return;}
      ctx.steer(z,z.home,speed,dt);return;
    }
    if(behavior==='runner'&&z.section===PLAZA){
      const target={...z.home,x:z.home.x+(z.home.x<195?-3:3),z:z.home.z-4.7};
      if(DIST(z,target)>.4)ctx.steer(z,target,speed*.58,dt);
      return;
    }
    if(z.barricade!==undefined&&state.defense){
      const index=behavior==='firesuit'?BARRICADES.reduce((a,b,i)=>DIST(z,b)<DIST(z,BARRICADES[a])?i:a,0):z.barricade;
      const b=BARRICADES[index];
      if(state.defense.gauges[index]<=0){
        if(!p.hidden){changeState(z,'chase');z.lastKnown=POINT(p);z.forget=T.WALKER_SEARCH;ctx.steer(z,p,speed,dt);}
      }else{
        ctx.steer(z,{x:b.xWall+(index===0?-1.15:index===2?1.15:0),z:b.zWall+(index===1?.9:0),y:b.y},speed,dt);
      }
    }
    if(z.state!=='idle'||z.moving)return;
    /* 4-1 idle is "배회". Authored posts are the readable part of a stealth
     * layout, so the default is an in-place sway; only enemies flagged
     * wander:true in level data drift around their anchor. */
    if(z.homeAngle===undefined)z.homeAngle=z.angle;
    if(z.wander){
      z.wanderClock=(z.wanderClock??0)-dt;
      if(z.wanderClock<=0){
        const heading=random()*Math.PI*2,reach=random()*T.IDLE_WANDER_RADIUS;
        z.wanderTarget={x:z.home.x+Math.sin(heading)*reach,z:z.home.z+Math.cos(heading)*reach,y:z.home.y};
        z.wanderClock=T.IDLE_WANDER_INTERVAL[0]+random()*(T.IDLE_WANDER_INTERVAL[1]-T.IDLE_WANDER_INTERVAL[0]);
      }
      if(z.wanderTarget&&DIST(z,z.wanderTarget)>.3)return ctx.steer(z,z.wanderTarget,speed*.45,dt);
    }
    z.angle=z.homeAngle+Math.sin(state.clock*.5+z.id)*.35;
  }
  function killTarget(){
    if(!ctx.owns('crowbar')||state.durability<=0||state.grab||player().hidden)return null;
    const p=player();
    return enemies().filter(z=>z!==ctx.originalZombie()&&enabled(z)&&z.section===ctx.section(p)&&sameLevel(p,z)&&
      ['walker','listener'].includes(z.behavior??'walker')&&z.state!=='chase'&&!z.hasSeenPlayer&&!z.hideSearch&&
      DIST(p,z)<=T.STEALTH_KILL_RANGE&&!inAngle(z,p,360-T.STEALTH_KILL_BACK_DEG)&&ctx.sight(p,z)&&inAngle(p,z,125)).sort((a,b)=>DIST(a,p)-DIST(b,p))[0]??null;
  }
  function killed(z,method){
    z.hp=0;z.state='dead';z.moving=z.alerted=z.hasSeenPlayer=false;z.investigation=null;z.deadAge=0;z.path=[];
    stats.kills.push({stage:state.stage,method,...POINT(z)});
  }
  function stealth(z){
    killed(z,'stealth');if(!z.practice)state.durability--;
    emitNoise({position:z,source:'kill'});ctx.emit('chapter-stealth','기습으로 쓰러뜨렸다. 소리를 들은 적이 다가올 수 있다.');
    if(z.practice){state.trainBang=T.TRAIN_BANG_SECONDS;ctx.emit('chapter-bang','다음 칸 연결문이 세차게 흔들린다.');}
  }
  function onContact(z){
    if(z.stunLeft>0||z.teaser||z.airborneIntro||!enabled(z)||isSafe(player()))return true;
    if(state.grab){
      if(state.grab.zombie===z.id||!['horde','firesuit'].includes(z.behavior))return true;
      return false;
    }
    if(['horde','firesuit'].includes(z.behavior)||state.charges<=0)return false;
    if(state.injury>0&&state.difficulty!=='easy')return false;
    state.grab={zombie:z.id,left:T.GRAB_WINDOW_REAL,presses:0,last:null,required:state.durability>0?settings.mash:state.difficulty==='easy'?6:T.GRAB_MASH_COUNT_NO_CROWBAR,practice:false};
    z.state='grabbing';z.moving=false;player().moving=false;state.hold=null;
    ctx.emit('chapter-grab');return true;
  }
  function grabKey(code){
    const g=state.grab;if(!g||!['KeyA','KeyD'].includes(code))return false;
    if(g.last!==code){g.last=code;g.presses++;}
    if(g.presses>=g.required){
      state.grab=null;
      if(g.practice){state.office.practiceDone=true;ctx.emit('chapter-repair','잡기에서 벗어났다.');return true;}
      const z=enemies().find(actor=>actor.id===g.zombie),p=player();
      if(z){const angle=Math.atan2(z.x-p.x,z.z-p.z)||p.angle;ctx.move(z,Math.sin(angle)*T.GRAB_KNOCKBACK,Math.cos(angle)*T.GRAB_KNOCKBACK);z.stunLeft=T.GRAB_STUN;z.state='stunned';z.hasSeenPlayer=false;z.alerted=false;}
      if(state.durability>0&&ctx.owns('crowbar'))state.durability--;
      state.injury=T.INJURY_DURATION;state.charges--;stats.injuries++;ctx.emit('chapter-injury','팔을 다쳤다. 잠시 달릴 수 없다.');
    }
    return true;
  }
  function clockGrab(realDt){
    const g=state.grab;if(!g)return;
    g.left-=realDt;
    if(g.left>0)return;
    if(g.practice){g.left=T.GRAB_WINDOW_REAL;return;}
    ctx.fail('grabbed',enemies().find(z=>z.id===g.zombie));state.grab=null;
  }
  function contactReason(z){
    if(['horde','firesuit'].includes(z.behavior))return z.behavior;
    if(state.injury>0)return 'injured';
    if(z.behavior==='runner'||z.behavior==='listener')return z.behavior;
    return state.exitAlarm?'fake-exit':'contact';
  }
  function recordDeath(reason){
    stats.deaths[state.stage-1]++;stats.reasons[reason]=(stats.reasons[reason]??0)+1;
    state.grab=null;state.hold=null;state.spray=null;
  }
  const deathHint=reason=>DEATH[reason]??DEATH.contact;

  function release(route){
    if(state.release)return true;
    state.release=route==='A'&&state.exitAlarm?.left>0?'C':route;
    ctx.emit('chapter-switch','1번 출구 잠금 해제. 서쪽 계단을 올라가자.');radio('release');
    if(route==='A')for(const z of enemies()){
      if(!['cafe','convenience'].includes(z.shopId)||z.investigation?.source==='exit-lure')continue;
      targetNoise(z,state.releasePoints[0],T.PANEL_SEARCH,'panel',T.NOISE_RADIUS_SHUTTER,T.PANEL_TELL);
    }
    return true;
  }
  function exitAlarm(number){
    if(state.exitAlarm?.exits.includes(number))return;
    state.exitAlarm={number,exits:[...(state.exitAlarm?.exits??[]),number],left:T.S3_ALARM_LURE_DURATION,pulse:0};
    const target=POINT(player());
    ctx.emit('exit-alarm-start',`${number}번 출구 봉쇄. 비상벨이 울린다. 계단에서 물러나자!`);
    for(const z of enemies())if(z.shopId&&enabled(z)){
      const attract=['cafe','convenience'].includes(z.shopId);
      const destination=attract?number===2?{x:-19.25,y:4.3,z:-45.8}:{x:40.5,y:4.3,z:-49.4}:target;
      targetNoise(z,destination,T.S3_ALARM_LURE_DURATION,attract?'exit-lure':'exit-horde',T.NOISE_RADIUS_SHUTTER);
    }
  }
  const chooseCompanion=save=>{
    if(state.choice)return;
    state.choice=save?'rescue':'skip';
    if(save){ctx.unlock('s3-rescue');state.companion={x:26.5,z:-45.7,y:4.3,angle:0,hp:100,moving:false,speed:0,gait:0,scale:1,bodyHeight:1.8,section:'after-gate',surface:'b1-public'};}
    ctx.save(5,{x:25.5,z:-42.35,y:4.3});
    ctx.emit('chapter-radio',save?'정아: 같이 가요. 편의점에 소화기가 있었어요.':'서점 쪽에서 멀어졌다. 1번 출구를 열자.');
  };
  function companionUpdate(dt){
    const s=state.companion,p=player();if(!s)return;
    if(state.stage===5){Object.assign(s,{x:200.2,z:-36.9,y:.3,angle:Math.PI/2,moving:false});return;}
    const d=DIST(s,p),back={x:p.x-Math.sin(p.angle)*T.COMPANION_DISTANCE[0],z:p.z-Math.cos(p.angle)*T.COMPANION_DISTANCE[0],y:p.y};
    if(d>T.COMPANION_RECOVER&&!inAngle(p,s,115)&&ctx.canStand(s,back)){Object.assign(s,back);}
    s.moving=false;
    if(d>T.COMPANION_DISTANCE[0])ctx.follow(s,d>T.COMPANION_DISTANCE[1]?p:back,dt);
    state.companionWarning-=dt;
    if(state.companionWarning<=0&&enemies().some(z=>z.section===ctx.section(p)&&enabled(z)&&['chase','investigate','lured'].includes(z.state)&&DIST(p,z)<=T.COMPANION_WARNING_RANGE&&!inAngle(p,z,120))){
      state.companionWarning=T.COMPANION_WARNING_COOLDOWN;ctx.emit('chapter-radio','정아: 뒤에 와요!');
    }
  }
  function startOffice(){
    if(state.office||!ctx.isCheckpoint(2))return false;
    state.office={elapsed:0,duration:T.S2_DOOR_HOLD_DURATION,gauge:T.S2_DOOR_GAUGE,arm:0,nextArm:nextArm(),practiceStarted:false,practiceDone:false};
    ctx.emit('chapter-switch','셔터가 열릴 때까지 E로 문을 밀고, 문틈의 팔은 클릭하자.');return true;
  }
  const nextArm=()=>T.S2_ARM_INTERVAL[0]+random()*(T.S2_ARM_INTERVAL[1]-T.S2_ARM_INTERVAL[0]);
  function officeTick(dt,keys){
    const o=state.office;if(!o||o.complete||state.grab?.practice)return;
    o.elapsed+=dt;o.gauge-=dt*(keys.has('KeyE')?T.S2_DOOR_HOLD_DRAIN:T.S2_DOOR_IDLE_DRAIN);
    if(o.arm>0){o.arm-=dt;if(o.arm<=0){o.gauge-=T.S2_ARM_PENALTY;o.nextArm=o.elapsed+nextArm();}}
    else if(o.elapsed>=o.nextArm&&o.elapsed<T.S2_GRAB_AT){o.arm=T.S2_ARM_REACT;ctx.emit('chapter-arm','문틈의 팔을 클릭해 쳐내자.');}
    if(o.gauge<=0){ctx.fail('office');return;}
    if(o.elapsed>=T.S2_FIRESUIT_AT&&!o.teased){o.teased=true;ctx.emit('chapter-bang','유리 너머로 방화복 차림이 지나간다.');}
    if(o.elapsed>=T.S2_GRAB_AT&&!o.practiceStarted){
      o.practiceStarted=true;
      if(settings.charges===0)o.practiceDone=true;
      else{state.grab={zombie:null,left:T.GRAB_WINDOW_REAL,presses:0,last:null,required:T.GRAB_MASH_COUNT,practice:true};return;}
    }
    if(o.elapsed>=T.S2_DOOR_HOLD_DURATION&&o.practiceDone){
      o.complete=true;ctx.unlock('s2-shutter');ctx.unlock('s2-return');radio('open');ctx.save(3,CHECKPOINTS[3]);
    }
  }
  function beginDefense(save=true){
    state.defense={elapsed:0,duration:T.S5_HOLD_DURATION,gauges:BARRICADES.map(()=>T.S5_BARRICADE_GAUGE),arms:[0,0,0],nextArm:T.S5_ARM_FIRST,armIndex:0,crisis:0,ready:false,flags:[]};
    stats.plazaAttempts++;stats.plazaDurability=state.durability;
    if(save){ctx.emit('chapter-radio','기사: 문이 고장 났어요. 수동으로 열게요. 90초만 버텨요!');ctx.save(8);}
  }
  function defenseTick(dt){
    const d=state.defense;if(!d||d.ready)return;
    d.elapsed+=dt;
    for(const [name,at,message] of [
      ['left',T.S5_EVENT_LEFT,'왼쪽 정류장에 좀비가 몰린다.'],['fire',T.S5_EVENT_FIRE,'방화복이 다가온다. 큰 소리로 다른 곳에 유인하자.'],
      ['runners',T.S5_EVENT_RUNNERS,'러너가 가운데 바리케이드를 뛰어넘었다.'],
    ])if(d.elapsed>=at&&!d.flags.includes(name)){d.flags.push(name);ctx.emit('chapter-radio',message);}
    if(state.companion&&d.elapsed>=T.S5_EVENT_COMPANION&&!d.flags.includes('crisis')){
      d.flags.push('crisis');d.crisis=T.S5_COMPANION_WINDOW;d.gauges[2]=Math.min(d.gauges[2],T.S5_COMPANION_CRISIS);d.arms[2]=0;
      ctx.emit('chapter-radio','정아: 골목 쪽이 무너져요! 오른쪽 화물을 같이 밀어요!');
    }
    if(d.crisis>0){d.crisis-=dt;if(d.crisis<=0){state.companion=null;ctx.emit('chapter-radio','정아가 골목으로 물러났다. 버스 쪽을 지키자.');}}
    if(d.elapsed>=d.nextArm){
      const rotation=[d.armIndex,(d.armIndex+1)%3,(d.armIndex+2)%3];
      const index=rotation.find(i=>d.gauges[i]>0&&!(i===2&&d.crisis>0));
      if(index!==undefined){d.arms[index]=T.S2_ARM_REACT;d.armIndex=(index+1)%3;}
      d.nextArm=d.elapsed+T.S5_ARM_INTERVAL;
    }
    const fire=enemies().find(z=>z.behavior==='firesuit'&&z.section===PLAZA&&enabled(z));
    for(const [i,b] of BARRICADES.entries()){
      if(d.gauges[i]<=0)continue;
      const firePressure=fire&&DIST(fire,b)<2.7&&!fire.investigation?T.S5_FIRESUIT_DRAIN:0;
      const pressure=(T.S5_DRAIN[i]+(i===0&&d.flags.includes('left')?T.S5_LEFT_SURGE:0)+firePressure)*(i===2&&state.companion?T.S5_COMPANION_DRAIN:1);
      if(d.arms[i]>0){d.arms[i]-=dt;if(d.arms[i]<=0)d.gauges[i]-=T.S2_ARM_PENALTY;}
      d.gauges[i]=Math.max(0,d.gauges[i]-dt*pressure);
      if(d.gauges[i]===0){ctx.unlock(b.id);ctx.emit('chapter-bang',`${b.name} 바리케이드가 무너졌다.`);}
    }
    if(d.gauges.every(value=>value<=0)){ctx.fail('defense');return;}
    if(d.elapsed>=T.S5_HOLD_DURATION){d.ready=true;ctx.emit('chapter-switch','버스 문이 열렸다. 탑승하자.');}
  }
  function swipe(){
    const o=state.office;
    if(o&&!o.complete){if(o.arm>0){o.arm=0;o.nextArm=o.elapsed+nextArm();ctx.emit('chapter-repair');}return true;}
    const d=state.defense,p=player();if(!d||d.ready)return false;
    const index=BARRICADES.findIndex((b,i)=>d.arms[i]>0&&DIST(p,b)<2.65&&inAngle(p,b,125));
    if(index>=0){d.arms[index]=0;ctx.emit('chapter-repair');}
    return true;
  }
  function finish(){
    const ending=state.logs.length===JOURNALS.length?'C':state.companion?'B':'A';
    const labels={A:'혼자 탄 버스',B:'둘이서',C:'마지막 방송'};
    const caption={A:'빈자리 너머로 역이 멀어진다. 휴대전화에 다음 대피 지점이 뜬다.',B:'정아가 가족에게 전화를 건다. “나 괜찮아. 지금 대피 버스 안이야.”',C:'무전기에서 박 주임의 목소리가 들린다. “한강 쪽으로 가고 있다면, 다리 위에서 내리지 마십시오.”'};
    const total=stats.stages.reduce((sum,t)=>sum+t,0);
    const badges=[!stats.kills.length?'그림자':null,!stats.noticed?'유령':null,total<=T.FIRST_TRAIN_TITLE_SECONDS?'첫차':null].filter(Boolean);
    state.runEnded={ending,title:labels[ending],caption:caption[ending],companion:!!state.companion,total,noticed:stats.noticed,kills:stats.kills.length,injuries:stats.injuries,deaths:stats.deaths.reduce((a,b)=>a+b,0),badges,elapsed:0,duration:T.ENDING_BOARD_DURATION};
    ctx.emit('chapter-end');
    return true;
  }
  function activateAlarm(remote=false){
    const sign=state.stage===4?STREET_ALARM:state.stage===5?PLAZA_ALARM:null;
    if(!sign||state.alarm||(state.stage===4&&state.vehicleUsed))return false;
    if(state.stage===5&&!remote)return false;
    if(state.stage===4)state.vehicleUsed=true;
    state.alarm={...sign,left:T.CAR_ALARM_DURATION,pulse:0};emitNoise({position:sign,source:'alarm'});ctx.emit('chapter-car-alarm','차량 경보가 울린다.');return true;
  }
  function toolKey(index){if(index>=0&&index<T.BAG_SLOTS)state.selected=index;}
  function consume(slot){slot.uses--;if(!slot.uses)state.bag[state.selected]=null;}
  function trajectory(max=T.BOTTLE_THROW_RANGE){
    const p=player(),pitch=p.firstPersonPitch??0,range=Math.max(4,Math.min(max,12+Math.sin(pitch)*10));
    const dx=Math.sin(p.angle),dz=Math.cos(p.angle);
    let land=POINT(p);
    for(let d=.4;d<=range;d+=.4){
      const to={x:p.x+dx*d,z:p.z+dz*d,y:p.y};
      if(!ctx.sight(p,to)||!ctx.hasFloor(to))break;
      land=to;
    }
    return {origin:POINT(p),land};
  }
  function toolUse(phase){
    if(phase==='up'&&state.spray){state.spray=null;return true;}
    const slot=state.bag[state.selected];if(!slot||state.grab||state.runEnded||player().hidden||state.office&&!state.office.complete)return false;
    if(slot.tool==='bottle'){
      if(phase==='down'){state.flight={...trajectory(),aim:true};return true;}
      if(!state.flight?.aim)return false;
      state.flight={...trajectory(),aim:false,left:T.BOTTLE_FLIGHT};consume(slot);ctx.emit('chapter-throw');return true;
    }
    if(phase!=='down')return false;
    if(slot.tool==='bandage'){
      if(state.injury<=0){text('다친 곳이 없다. 붕대를 아껴 두자.');return false;}
      heal();consume(slot);text('붕대로 부상을 처리했다.');return true;
    }
    if(slot.tool==='remote'){if(!activateAlarm(true))return false;consume(slot);return true;}
    if(state.spray)return false;
    const p=player();state.spray={left:T.EXTINGUISHER_PULSE,seen:[]};sprayTick(0);
    state.smoke={x:p.x+Math.sin(p.angle)*1.4,z:p.z+Math.cos(p.angle)*1.4,y:p.y,section:ctx.section(p),left:T.EXTINGUISHER_SMOKE};
    consume(slot);ctx.emit('chapter-spray');return true;
  }
  function sprayTick(dt){
    const spray=state.spray,p=player();if(!spray)return;
    for(const z of enemies())if(z.section===ctx.section(p)&&enabled(z)&&z.behavior!=='firesuit'&&!spray.seen.includes(z.id)&&DIST(z,p)<=T.EXTINGUISHER_RANGE&&sameLevel(p,z)&&inAngle(p,z,T.EXTINGUISHER_ANGLE)&&ctx.sight(p,z)){
      z.stunLeft=T.EXTINGUISHER_STUN;z.investigation=null;changeState(z,'stunned');spray.seen.push(z.id);
    }
    spray.left-=dt;if(spray.left<=0)state.spray=null;
  }
  function drop(){
    const slot=state.bag[state.selected],p=player();if(!slot||state.grab||p.hidden)return false;
    state.loose.push({...POINT(p),id:`drop-${state.clock}-${state.selected}`,name:TOOLS[slot.tool].name,...slot});state.bag[state.selected]=null;return true;
  }
  function heal(){state.injury=0;state.charges=settings.charges;}
  function appliance(point){
    state.used.push(point.id);
    state.effect={id:point.id,left:T.ENV_MOTION_SECONDS};
    ctx.emit('chapter-bang',`${point.name} 장치를 작동했다.`);
    const target={x:point.target[0],z:point.target[1],y:point.y};
    for(const z of enemies())if(z.section===ctx.section(target)&&enabled(z)&&z!==ctx.originalZombie()&&DIST(z,target)<=point.range&&sameLevel(z,target)&&!['horde','firesuit'].includes(z.behavior)){
      if(point.stun){z.stunLeft=T.CAR_DOOR_STUN;changeState(z,'stunned');}else killed(z,'environment');
    }
    emitNoise({position:target,source:'door'});return true;
  }
  function actions(){
    const p=player(),list=[];
    if(state.stage===3&&ctx.gateOpen()&&ctx.section(p)==='after-gate'){
      for(const point of state.releasePoints)if(!point.shop||ctx.shop(p)===point.shop)list.push({point,kind:'release',label:state.release?'이미 해제됨':point.name});
      if(!state.choice)list.push({point:RESCUE,kind:'rescue',label:'서점 셔터 열기',hold:T.S3_SHUTTER_DURATION});
    }
    if(state.stage===2&&!state.office)list.push({point:OFFICE_SWITCH,kind:'office',label:OFFICE_SWITCH.name});
    if(state.stage===4){
      if(!state.vehicleUsed)list.push({point:STREET_ALARM,kind:'alarm',label:'차량 문 열기 · 경보'});
      if(IN_ZONE(p,INSIDE_STORE))list.push({point:{...POINT(p)},kind:'tv',label:'계산대 TV 확인',priority:2});
    }
    if(state.stage===5){
      if(state.defense?.ready)list.push({point:BUS,kind:'bus',label:BUS.name});
      else if(state.defense)for(const [index,b] of BARRICADES.entries())if(state.defense.gauges[index]>0)list.push({point:b,kind:'repair',index,label:`${b.name} 화물 밀기`,hold:T.S5_BARRICADE_REPAIR_HOLD});
    }
    for(const point of APPLIANCES)if(point.stage===state.stage&&!state.used.includes(point.id)&&(!point.id.startsWith('train')||ctx.owns('crowbar')))list.push({point,kind:'appliance',label:point.name});
    for(const point of JOURNALS)if(forStage(point,state.stage)&&!state.logs.includes(point.id))list.push({point,kind:'log',label:point.name});
    for(const point of [...PICKUPS,...state.loose])if(forStage(point,state.stage)&&!state.taken.includes(point.id))list.push({point,kind:'pickup',label:`${point.name} 줍기`});
    if(state.stage===4&&!state.companion)list.push({point:UNDER_SHOP,kind:'hide',label:'매점 셔터 안에 숨기'});
    const target=killTarget();if(target)list.push({point:target,kind:'stealth',label:'빠루 기습',hold:T.STEALTH_KILL_HOLD});
    return list.filter(a=>near(a.point,a.kind==='stealth'?T.STEALTH_KILL_RANGE:undefined)).sort((a,b)=>(a.priority??0)-(b.priority??0)||DIST(p,a.point)-DIST(p,b.point));
  }
  function press(){
    const a=actions()[0];if(!a)return false;
    if(a.hold){state.hold={kind:a.kind,id:a.point.id,index:a.index,elapsed:a.kind==='rescue'?state.rescue:0,total:a.hold};return true;}
    const point=a.point;
    if(a.kind==='release')return release(point.route);
    if(a.kind==='office')return startOffice();
    if(a.kind==='alarm')return activateAlarm();
    if(a.kind==='bus')return finish();
    if(a.kind==='hide')return ctx.hide(point);
    if(a.kind==='appliance')return appliance(point);
    if(a.kind==='tv'){ctx.emit('chapter-radio','속보: 주민은 구청 쪽 대피 차량으로 이동 바랍니다.');return true;}
    if(a.kind==='log'){state.logs.push(point.id);ctx.emit('chapter-log',point.text,{title:point.name});return true;}
    const slot=Array.from({length:T.BAG_SLOTS},(_,i)=>i).find(i=>!state.bag[i]);
    if(slot===undefined){text('가방이 가득 찼다. G로 선택한 도구를 내려놓자.');return true;}
    state.bag[slot]={tool:point.tool,uses:point.uses??TOOLS[point.tool].uses};state.taken.push(point.id);ctx.emit('pickup',`${point.name}을 챙겼다.`);return true;
  }
  /* 4-5 three postures. Crouching is quiet but not silent, and a noisy floor
   * (glass, water, scattered leaflets) overrides the posture entirely. */
  function footsteps(dt,p){
    if(!p.moving||p.hidden||!p.grounded){state.footClock=0;return;}
    state.footClock-=dt;
    if(state.footClock>0)return;
    const floor=noisyFloorAt(p);
    const posture=p.crouching?'crouch':p.running?'sprint':'walk';
    state.footClock=p.crouching?T.FOOTSTEP_INTERVAL_CROUCH:p.running?T.FOOTSTEP_INTERVAL_SPRINT:T.FOOTSTEP_INTERVAL_WALK;
    if(floor&&!p.crouching){emitNoise({position:p,source:'floor'});state.lastFloor=floor.kind;return;}
    emitNoise({position:p,source:posture});
  }
  /* 4-4 ledger upkeep: decay after a two-second grace, difficulty-scaled, plus
   * the per-zone visit clock the quiet staging in Phase 2 reads. */
  function zoneTick(dt,p){
    const here=zoneAt(p);
    state.zone=here?.id??null;
    for(const zone of ZONES){
      const row=state.zones[zone.id];if(!row)continue;
      if(zone.id===state.zone)row.visited+=dt;
      if(row.level<=0){row.quiet=0;continue;}
      row.quiet+=dt;
      if(row.quiet>=T.QUIET_DECAY_DELAY)row.level=Math.max(0,row.level-dt*settings.quietDecay);
    }
    state.threat=threatLevel(p);
  }
  /* 4-1 heartbeat. The only warning channel the player gets: it rises with how
   * close an alerted enemy is and whether it is actually facing this way. */
  function threatLevel(p){
    if(p.hidden||isSafe(p))return 0;
    let worst=0;
    for(const z of enemies()){
      if(!enabled(z)||z.section!==ctx.section(p)||RANK[z.state]<RANK.alert)continue;
      const distance=DIST(z,p);
      if(distance>T.HEARTBEAT_RANGE||Math.abs(z.y-p.y)>2.4)continue;
      if(!inAngle(z,p,T.HORDE_FOV_DEG))continue;
      const closeness=1-distance/T.HEARTBEAT_RANGE;
      const weight=z.state==='chase'?1:z.state==='investigate'||z.state==='lured'?.7:.45;
      worst=Math.max(worst,closeness*weight);
    }
    return Math.min(1,worst);
  }
  function holdTick(dt,keys){
    const h=state.hold;if(!h)return;
    if(!keys.has('KeyE')){state.hold=null;return;}
    const a=actions().find(item=>item.kind===h.kind&&item.point.id===h.id);
    if(!a){state.hold=null;return;}
    h.elapsed+=dt;
    if(h.kind==='rescue'){
      state.rescue=h.elapsed;state.rescueNoise+=dt;
      if(state.rescueNoise>=T.S3_SHUTTER_INTERVAL){
        state.rescueNoise-=T.S3_SHUTTER_INTERVAL;emitNoise({position:RESCUE,source:'shutter'});
        for(const z of enemies())if(['cafe','convenience'].includes(z.shopId))targetNoise(z,RESCUE,T.WALKER_SEARCH,'shutter',T.NOISE_RADIUS_SHUTTER);
        ctx.emit('chapter-crank');
      }
    }
    if(h.elapsed<h.total)return;
    state.hold=null;
    if(h.kind==='rescue'){chooseCompanion(true);return;}
    if(h.kind==='stealth'){stealth(a.point);return;}
    const d=state.defense;
    if(d.gauges[h.index]>0){d.gauges[h.index]=Math.min(T.S5_BARRICADE_GAUGE,d.gauges[h.index]+T.S5_BARRICADE_REPAIR);if(h.index===2&&d.crisis>0)d.crisis=-1;ctx.emit('chapter-repair');}
  }

  function tick(dt,keys){
    if(state.runEnded)return;
    const p=player();state.clock+=dt;stats.stages[state.stage-1]+=dt;
    if(state.injury>0){state.injury-=dt;if(state.injury<=0)heal();}
    state.notices=state.notices.filter(n=>(n.left-=dt)>0);
    state.noises=state.noises.filter(n=>(n.left-=dt)>0);
    state.streetIntro=Math.max(0,state.streetIntro-dt);state.trainBang=Math.max(0,state.trainBang-dt);
    if(state.effect&&(state.effect.left-=dt)<=0)state.effect=null;
    if(state.alarm){const a=state.alarm;a.left-=dt;a.pulse-=dt;if(a.left<=0)state.alarm=null;else if(a.pulse<=0){a.pulse=T.ALARM_PULSE;ctx.emit('chapter-car-pulse');}}
    if(state.exitAlarm?.left>0){const a=state.exitAlarm;a.left-=dt;a.pulse-=dt;if(a.pulse<=0){a.pulse=T.ALARM_PULSE;ctx.emit('exit-alarm-pulse');}}
    if(state.flight){
      if(state.flight.aim)Object.assign(state.flight,trajectory());
      else if((state.flight.left-=dt)<=0){emitNoise({position:state.flight.land,source:'bottle'});ctx.emit('chapter-bottle');state.flight=null;}
    }
    sprayTick(dt);if(state.smoke&&(state.smoke.left-=dt)<=0)state.smoke=null;
    footsteps(dt,p);
    zoneTick(dt,p);
    if(state.stage===2){
      if(p.x<12&&p.z< -12.15)radio('tunnel');
      if(!state.office&&!ctx.isCheckpoint(2)&&p.x>=31.3&&p.x<36&&p.z< -13.7&&p.z> -17.5)ctx.save(2);
      officeTick(dt,keys);
    }
    if(state.stage===3&&ctx.gateOpen()&&ctx.section(p)==='after-gate'){
      radio('gate');
      if(!state.choice&&DIST(p,RESCUE)<5&&!state.radio.includes('rescue')){state.radio.push('rescue');ctx.emit('chapter-radio','정아: 여기예요! 서점 셔터 안에 있어요.');}
      if(!state.choice&&(p.x<T.S3_SKIP_X||p.z<T.S3_SKIP_Z))chooseCompanion(false);
    }
    if(state.stage===4){
      if(!state.route&&p.surface?.startsWith('under-')&&p.y< -1)state.route='underpass';
      if(!state.route&&p.surface==='walkway-top')state.route='overpass';
      if(isSafe(p)&&!ctx.isCheckpoint(7))ctx.save(7);
      if(p.x>157.4&&p.z< -52.2&&p.z> -54.6&&ctx.isCheckpoint(7)){
        ctx.transition(5,CHECKPOINTS[8]);state.arrival=T.S5_BUS_ARRIVAL;ctx.emit('chapter-bus-arrival','도로 쪽에서 대피 버스가 들어온다.');
      }
    }
    if(state.stage===5){
      if(state.arrival>0){state.arrival=Math.max(0,state.arrival-dt);if(!state.arrival)beginDefense();}
      else defenseTick(dt);
    }
    if(player().hp<=0)return;
    if(!state.grab)holdTick(dt,keys);
    if(state.defense?.ready&&sameLevel(p,BUS)&&DIST(p,BUS)<.78)finish();
    companionUpdate(dt);
  }
  function objective(){
    if(state.stage===1)return '';
    if(state.stage===2)return state.office?.complete?'상행 에스컬레이터를 타고 B1로 올라가자.':state.office?'관리실 문을 지키자.':'선로 대피통로를 지나 관리실에서 상행 셔터를 열자.';
    if(state.stage===3)return !ctx.gateOpen()?'동쪽 교통카드를 주워 개찰구에 태그하자.':state.release?'1번 출구 계단 정상으로 가자.':'복도 해제함이나 약국 레버로 1번 출구를 열자.';
    if(state.stage===4)return ctx.isCheckpoint(7)?'편의점 동쪽 통로로 대피 집결지에 들어가자.':'육교나 지하보도로 건너편 편의점까지 가자.';
    return state.defense?.ready?'열린 버스 문으로 올라타자.':state.arrival>0?'들어오는 대피 버스를 확인하자.':'버스 문이 열릴 때까지 세 바리케이드를 지키자.';
  }
  function hint(){
    if(state.grab||state.runEnded)return '';
    if(state.office&&!state.office.complete)return state.office.arm>0?'좌클릭 · 문틈의 팔 쳐내기':'E 길게 · 관리실 문 밀기';
    if(state.hold)return `${Math.floor(state.hold.elapsed/state.hold.total*100)}% · E 길게`;
    const a=actions()[0];return a?`E${a.hold?' 길게':''} · ${a.label}`:'';
  }
  const record=()=>({stages:stats.stages,deaths:stats.deaths,deathReasons:stats.reasons,kills:stats.kills,noticed:stats.noticed,injuries:stats.injuries,
    s5Durability:stats.plazaDurability,exitChoice:state.release,streetRoute:state.route,rescued:state.choice==='rescue',s5Attempts:stats.plazaAttempts,ending:state.runEnded?.ending??null});
  // 4-1 wardrobe search reuses the same 4~6 s window as every other search.
  const searchWindow=()=>T.SEARCH_MIN+random()*(T.SEARCH_MAX-T.SEARCH_MIN);
  const zoneDebug=()=>ZONES.map(zone=>({id:zone.id,type:zone.type,level:state.zones[zone.id]?.level??0,
    here:state.zone===zone.id,lit:zone.lit,cap:zone.cap,bounds:zone.bounds}));
  return{reset,restore,snapshot,totals,record,start,seed,enterStage,enabled,manages,updateThreat,onContact,contactReason,recordDeath,deathHint,emitNoise,exitAlarm,grabKey,clockGrab,tick,press,hint,objective,swipe,toolKey,toolUse,drop,safeAt:isSafe,observeOriginal,searchWindow,zoneDebug,visible,
    cancelTool:()=>{if(state.flight?.aim)state.flight=null;state.spray=null;},
    get state(){return state;},get debug(){return debug;},get journals(){return JOURNALS.filter(j=>state.logs.includes(j.id));},get title(){return STAGES[state.stage];}};
}
