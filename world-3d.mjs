/* Three-dimensional gameplay coordinates: x along train, y up, z towards camera.
 * Shared by collision, navigation and the actual meshes in game-3d.mjs. */
import {MOTION} from './character-motion.mjs';
import {atExitSummit,endingFrame,ENDING_REVEAL_AT,ENDING_ZOMBIES} from './station-ending.mjs';
import {insideTrain,updateTrainOccupancy,TRAIN_CHASE_MULTIPLIER} from './train-zombie.mjs';
import {ZOMBIE_TYPES} from './zombie-types.mjs';
import {ITEMS,RECIPES} from './survival-items.mjs';
import {CONCOURSE,HALL_SOLIDS,INTERACTABLES,STATION_FURNITURE,stationAreaAt} from './station-content.mjs';
import {sectionAt,SECTIONS,SECTION_ZOMBIES,ESSENTIAL_ITEMS,HIDE_SECONDS,HIDE_ENTRY_SECONDS,deadlineAt,shopAt} from './station-rules.mjs';
import {FLASHLIGHT,ESCAPE_TOOL,TRAIN_SWITCH,EMERGENCY_NOTICE,createTrainTutorial} from './train-tutorial.mjs';
import {PLATFORM,LOWER_LANDING,UPPER_LANDING,ESCALATORS,PLATFORM_BENCHES,EXIT_DEBRIS,escalatorVelocity,escalatorAllowsStep} from './station-layout.mjs';
import {EXPANSION_FLOORS,EXPANSION_SOLIDS,TICKET_GATE,EXIT_ONE,stairProgress} from './station-expansion.mjs';
import {createEscapeChapter} from './escape-chapter.mjs';
import {CHECKPOINTS,EXTRA_FLOORS,EXTRA_SOLIDS,EXTRA_ZOMBIES,STATION_WALL_GAPS,exteriorSection} from './escape-level.mjs';
import {TUNE} from './escape-tuning.mjs';
export {FLASHLIGHT,ESCAPE_TOOL,TRAIN_SWITCH} from './train-tutorial.mjs';
export {ITEMS,RECIPES} from './survival-items.mjs';
export {CONCOURSE,INTERACTABLES} from './station-content.mjs';
export {PLATFORM,LOWER_LANDING,UPPER_LANDING,ESCALATORS,EXIT_DEBRIS} from './station-layout.mjs';
export const TRAIN = Object.freeze({width:36,lengthMeters:25,depth:6.6,halfWidth:18,halfDepth:3.3,rear:-3.35,front:3.35,floor:.3});
export const STATION_SHIFT=0;
export const stationZ=z=>z+STATION_SHIFT;
export const CROWBAR=Object.freeze({x:-6,z:-2.76,reach:2.4,damage:25,duration:.64,cooldown:.78,lengthScale:1.12,gripFromEnd:.1});
export const COMBAT=Object.freeze({unarmedDamage:5,unarmedKnockback:.05,crowbarKnockback:.2,knockbackScale:10.5,zombieDamage:100,zombieSpeedMultiplier:.75});
export const NOTICE=Object.freeze({x:-17,z:.2,title:'[지하철 비상 하차 안내문]',text:EMERGENCY_NOTICE});
export const PRY_DURATION=2.8;
export const VENDING=Object.freeze({x:-23,z:-10.8,reach:1.65,cooldown:.9,maxDrops:8});
export const DRINKS=Object.freeze({cola:{name:'콜라',restore:10},water:{name:'물',restore:15}});
// 4-5: crouching moves at exactly half the walk speed.
export const SURVIVAL=Object.freeze({maxThirst:100,drain:.12,runDrain:.22,crouchSpeed:MOTION.walkSpeed*TUNE.CROUCH_SPEED_MULT,crouchCycle:.65,sightDot:Math.cos(Math.PI/3),searchTime:4});
const doorLocked=(locks,x)=>locks instanceof Set?locks.has(x):locks;
const wallIntervals=[[-18,-12.95],[-11.05,-.95],[.95,11.05],[12.95,18]];
export const LEVEL = {
  doors: [-12, 0, 12],
  floors: [
    {id:'train',x:-18,z:-3.3,w:36,d:6.6,y:.3},
    {id:'platform',...PLATFORM},
    {id:'door',x:11.05,z:-3.8,w:1.9,d:.5,y:.3},
    {id:'lower-landing',...LOWER_LANDING},
    ...ESCALATORS.lanes.map(l=>({id:l.id,x:l.x,z:ESCALATORS.z,w:l.w,d:ESCALATORS.d,y:ESCALATORS.y,rise:ESCALATORS.rise})),
    {id:'landing',...UPPER_LANDING},...EXPANSION_FLOORS
  ],
  solids: [],
  seats: [],
  columns: [],
  poles: [-15,-9,-3,3,9,15].flatMap(x=>[-1.75,1.75].map(z=>({x,z}))),
};
const rect=(id,x,z,w,d,top,bottom=.3)=>({id,x,z,w,d,top,bottom});
// Each door keeps its collider until the crowbar opening animation completes.
for(const [a,b] of wallIntervals)LEVEL.solids.push(rect('train-wall',(a+b)/2,TRAIN.rear,b-a,.16,3.35));
for(const x of LEVEL.doors)LEVEL.solids.push(rect('locked-door',x,TRAIN.rear,1.9,.19,3.35));
for(const x of [-12,0])LEVEL.solids.push(rect('blocked-exit',x,TRAIN.rear,1.9,.19,Infinity));
LEVEL.solids.push(rect('train-front',0,TRAIN.front,36,.15,Infinity),rect('train-end',-18,0,.15,6.7,3.35),rect('train-end',18,0,.15,6.7,3.35));
for(const [a,b] of wallIntervals)for(const side of [-1,1]){
  const x=(a+b)/2,seat={id:side<0?'train-seat':'blocked-seat',x,z:side*2.76,w:b-a-.7,d:.7,top:.86,bottom:.3};
  LEVEL.seats.push(seat);LEVEL.solids.push({...seat,top:side>0?Infinity:.86});
  if(side<0)LEVEL.solids.push(rect('seat-back',x,seat.z-.27,seat.w,.13,1.45));
}
for(const c of LEVEL.columns)LEVEL.solids.push(rect('column',c.x,c.z,c.w,c.d,3.8));
for(const p of LEVEL.poles)LEVEL.solids.push(rect('pole',p.x,p.z,.07,.07,3.15));
for(const x of PLATFORM_BENCHES){
  const seat=rect('station-seat',x,-5.4,2.6,.65,.87);LEVEL.seats.push(seat);LEVEL.solids.push(seat);
  LEVEL.solids.push(rect('seat-back',x,seat.z+.27,seat.w,.13,1.45));
}
LEVEL.solids.push(rect('vending',VENDING.x,VENDING.z,1.1,.85,2.3));
LEVEL.solids.push(...HALL_SOLIDS);
LEVEL.solids.push(...EXPANSION_SOLIDS);
for(const p of STATION_FURNITURE)LEVEL.solids.push(rect('supply-'+p.id,p.x,p.z,p.w,p.d,p.y+(p.kind==='luggage'?.42:p.kind==='crate'?.8:p.kind==='counter'||p.kind==='card'?.95:1.9),p.y));

const chapterFloors=[...LEVEL.floors,...EXTRA_FLOORS];
const chapterSolids=[...LEVEL.solids.filter(s=>!(s.id==='platform-wall'&&s.x===6.2)),...EXTRA_SOLIDS];
const chapterWallRuns=[-24,...STATION_WALL_GAPS.flatMap(gap=>[gap.x-gap.w/2,gap.x+gap.w/2]),36.4];
for(let i=0;i<chapterWallRuns.length;i+=2){const [a,b]=chapterWallRuns.slice(i,i+2);chapterSolids.push(rect('platform-wall',(a+b)/2,-12.1,b-a,.22,4));}
const inChapter=locks=>locks instanceof Set&&locks.has('chapter');
const floorsFor=locks=>inChapter(locks)?chapterFloors:LEVEL.floors;
const solidsFor=locks=>inChapter(locks)?chapterSolids:LEVEL.solids;
const passableSolid=(s,locks)=>(s.id==='locked-door'&&!doorLocked(locks,s.x))||((s.lock||['ticket-gate','exit-one'].includes(s.id))&&!doorLocked(locks,s.id));

const within=(r,x,z,pad=0)=>x>=r.x-pad&&x<=r.x+r.w+pad&&z>=r.z-pad&&z<=r.z+r.d+pad;
const inSolid=(r,x,z,radius)=>x>r.x-r.w/2-radius&&x<r.x+r.w/2+radius&&z>r.z-r.d/2-radius&&z<r.z+r.d/2+radius;
export function floorAt(x,z,maxY=Infinity,locks=true){
  let best=null;
  for(const f of floorsFor(locks))if(within(f,x,z)){
    const y=f.y+(f.rise?stairProgress(f,x,z)*f.rise:0);
    if(y<=maxY+.0001&&(!best||y>best.y))best={id:f.id,y,...(f.runnerSafe?{runnerSafe:true}:{})};
  }
  for(const s of LEVEL.seats)if(s.id!=='blocked-seat'&&inSolid(s,x,z,0)&&s.top<=maxY+.0001&&(!best||s.top>best.y))best={id:s.id,y:s.top};
  return best;
}
export function canOccupy(a,x,z,doorsLocked=true){
  const r=a.radius??.23;
  for(const [px,pz] of [[x,z],[x-r,z],[x+r,z],[x,z-r],[x,z+r]])
    if(!floorsFor(doorsLocked).some(f=>within(f,px,pz)))return false;
  const layered=inChapter(doorsLocked)&&!!exteriorSection({x});
  const floor=floorAt(x,z,layered?a.y+.15:Infinity,doorsLocked);
  if(layered&&a.grounded&&(!floor||floor.y<a.y-.24||a.behavior==='runner'&&floor.runnerSafe&&floor.y>.47))return false;
  for(const s of solidsFor(doorsLocked)){
    if(passableSolid(s,doorsLocked)||s.car&&[`${s.id}-roof`,`${s.id}-ramp`].includes(floor?.id)&&a.y>=s.top-.18)continue;
    if(inSolid(s,x,z,r)&&a.y<s.top-.075&&a.y+(a.bodyHeight??1.8)>s.bottom+.05)return false;
  }
  return !a.grounded||!floor||floor.y<=a.y+.15;
}
export function moveActor(a,dx,dz,doorsLocked=true){
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.055));
  for(let i=0;i<steps;i++){
    if(canOccupy(a,a.x+dx/steps,a.z,doorsLocked))a.x+=dx/steps;
    if(canOccupy(a,a.x,a.z+dz/steps,doorsLocked))a.z+=dz/steps;
    if(a.grounded){
      const floor=floorAt(a.x,a.z,a.y+.15,doorsLocked);
      if(floor&&a.y-floor.y<(inChapter(doorsLocked)&&exteriorSection(a)?.24:.16)){a.y=floor.y;a.surface=floor.id;}
      else a.grounded=false;
    }
  }
}
function body(x,z,angle){return{x,z,y:.3,vy:0,angle,hp:100,grounded:true,surface:'train',radius:.23,attack:0,cooldown:0,hurt:0,distance:0,gait:0,speed:0,moving:false,running:false,hit:false,deadAge:0,corpseRemoved:false,alerted:false,jumpPrep:0,landing:0,hitAge:10,hitDirX:0,hitDirZ:0,knockX:0,knockZ:0};}
function vertical(a,dt,locks){
  if(a.grounded)return;
  const previous=a.y;a.y+=a.vy*dt-7.75*dt*dt;a.vy-=15.5*dt;
  const ground=floorAt(a.x,a.z,previous+.025,locks);
  if(a.vy<=0&&ground&&a.y<=ground.y){a.y=ground.y;a.vy=0;a.grounded=true;a.surface=ground.id;a.landing=MOTION.landing;}
}

// 4-2: clear glass is see-through for sight even though collision still blocks it.
const seeThrough=s=>s.glass||s.id==='shop-glass';
export function clearLine(a,b,doorsLocked=true,ignoreGlass=false){
  const dx=b.x-a.x,dz=b.z-a.z,chest=Math.min(a.y,b.y)+1.15;
  for(const s of solidsFor(doorsLocked)){
    if(passableSolid(s,doorsLocked)||chest>=s.top||chest<=s.bottom)continue;
    if(ignoreGlass&&seeThrough(s))continue;
    let lo=.02,hi=.98;
    for(const [origin,delta,min,max] of [[a.x,dx,s.x-s.w/2,s.x+s.w/2],[a.z,dz,s.z-s.d/2,s.z+s.d/2]]){
      if(Math.abs(delta)<1e-8){if(origin<min||origin>max){hi=-1;break;}}
      else{const t0=(min-origin)/delta,t1=(max-origin)/delta;lo=Math.max(lo,Math.min(t0,t1));hi=Math.min(hi,Math.max(t0,t1));}
    }
    if(lo<=hi)return false;
  }
  return true;
}

// Ground-level navigation uses the same collision geometry as player movement.
const GRID=.25,MIN_X=Math.min(...LEVEL.floors.map(f=>f.x)),MIN_Z=Math.min(...LEVEL.floors.map(f=>f.z));
const WIDTH=Math.ceil((Math.max(...LEVEL.floors.map(f=>f.x+f.w))-MIN_X)/GRID)+1;
const DEPTH=Math.ceil((Math.max(...LEVEL.floors.map(f=>f.z+f.d))-MIN_Z)/GRID)+1;
const navigation=new Map();
function navigationNodes(doorsLocked,section){
  const key=(doorsLocked instanceof Set?[...doorsLocked].sort().join(','):String(doorsLocked))+'|'+section;
  if(navigation.has(key))return navigation.get(key);
  const walkable=new Map();
  for(let iz=0;iz<DEPTH;iz++)for(let ix=0;ix<WIDTH;ix++){
    const x=MIN_X+ix*GRID,z=MIN_Z+iz*GRID,f=floorAt(x,z,Infinity,doorsLocked);
    if(f&&(!section||sectionAt({x,z,y:f.y})===section)&&canOccupy({y:f.y,radius:.25,grounded:true},x,z,doorsLocked))walkable.set(iz*WIDTH+ix,f.y);
  }
  navigation.set(key,walkable);return walkable;
}
function nearestNode(a,walkable){
  let best=-1,d=Infinity;
  for(const n of walkable.keys()){const x=MIN_X+(n%WIDTH)*GRID,z=MIN_Z+Math.floor(n/WIDTH)*GRID,s=(x-a.x)**2+(z-a.z)**2;if(s<d){d=s;best=n;}}
  return best;
}
function findPath(from,to,doorsLocked){
  const walkable=navigationNodes(doorsLocked,from.section);
  const start=nearestNode(from,walkable),end=nearestNode(to,walkable),queue=[start],parents=new Map([[start,-1]]);
  for(let i=0;i<queue.length;i++){
    const n=queue[i];if(n===end)break;
    for(const [dx,dz] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]]){
      const nx=n%WIDTH+dx;if(nx<0||nx>=WIDTH)continue;
      const next=n+dx+dz*WIDTH;
      if(!walkable.has(next)||parents.has(next))continue;
      if(dx&&dz&&(!walkable.has(n+dx)||!walkable.has(n+dz*WIDTH)))continue;
      if(Math.abs(walkable.get(n)-walkable.get(next))>.15)continue;
      if(!escalatorAllowsStep({x:MIN_X+(n%WIDTH)*GRID,z:MIN_Z+Math.floor(n/WIDTH)*GRID,y:walkable.get(n)},
        {x:MIN_X+(next%WIDTH)*GRID,z:MIN_Z+Math.floor(next/WIDTH)*GRID,y:walkable.get(next)}))continue;
      parents.set(next,n);queue.push(next);
    }
  }
  if(!parents.has(end))return[];
  const path=[];for(let n=end;n!==start;n=parents.get(n))path.push({x:MIN_X+(n%WIDTH)*GRID,z:MIN_Z+Math.floor(n/WIDTH)*GRID});
  return path.reverse();
}

const outdoorNavigation=new Map();
function outdoorPath(from,to,locks){
  const cell=TUNE.STREET_NAV_CELL,plaza=from.section==='plaza',lower=from.y< -2;
  const xmin=plaza?180:80,zmin=plaza?-45:-61,w=plaza?31:81,d=plaza?31:50;
  const key=[from.section,lower,...(plaza?[...locks].filter(id=>typeof id==='string'&&id.startsWith('defense')):[])].join('|');
  let grid=outdoorNavigation.get(key);
  if(!grid){
    grid=new Map();
    for(let j=0;j<d;j++)for(let i=0;i<w;i++){
      const x=xmin+i*cell,z=zmin+j*cell,f=floorAt(x,z,lower?-2.4:.32,locks);
      if(f&&canOccupy({x,z,y:f.y,grounded:true,radius:.28},x,z,locks))grid.set(j*w+i,{x,z,y:f.y});
    }
    outdoorNavigation.set(key,grid);
  }
  const nearest=p=>{
    const ix=Math.round((p.x-xmin)/cell),iz=Math.round((p.z-zmin)/cell);
    let best=-1,dist=Infinity;
    for(let j=Math.max(0,iz-3);j<=Math.min(d-1,iz+3);j++)for(let i=Math.max(0,ix-3);i<=Math.min(w-1,ix+3);i++){
      const n=j*w+i,f=grid.get(n);if(!f)continue;
      const length=Math.hypot(f.x-p.x,f.z-p.z);if(length<dist){dist=length;best=n;}
    }
    return best;
  };
  const start=nearest(from),end=nearest(to);
  if(start<0||end<0||start===end)return[];
  const queue=[start],parent=new Map([[start,-1]]);
  for(let head=0;head<queue.length&& !parent.has(end);head++){
    const n=queue[head],x=n%w,z=Math.floor(n/w);
    for(const [dx,dz] of [[-1,0],[1,0],[0,-1],[0,1],[-1,1],[1,1],[-1,-1],[1,-1]]){
      const i=x+dx,j=z+dz,k=j*w+i;if(i<0||i>=w||j<0||j>=d||parent.has(k)||!grid.has(k))continue;
      if(dx&&dz&&(!grid.has(z*w+i)||!grid.has(j*w+x)))continue;
      parent.set(k,n);queue.push(k);
    }
  }
  if(!parent.has(end))return[];
  const path=[];for(let n=end;n!==start;n=parent.get(n))path.push(grid.get(n));return path.reverse();
}

export function createSimulation({doorsLocked:initialLocked=true,stationZombies=false,tutorial=false,random=Math.random,expanded=false,debug=false,difficulty='normal'}={}){
  let player,zombie,zombies,time,hits,events,visitedPlatform,reachedExit,doorsLocked,opening,drinks,dispensed,vendingCooldown,inventory,searched,tapUses,hallPower,noticeRead,corpseSearched,escaped;
  let tutorialFlow,checkpoint=null,pendingCheckpoint=null,respawns=0,death=null;
  let gateMotion,exitMotion,stationEscaped,visitedB1,ending=null,lastDeadline=null,lastShop=null,alarm=null;
  let runDifficulty=difficulty;
  let alternateRelease=false;
  const copy=value=>JSON.parse(JSON.stringify(value));
  const section=p=>expanded&&exteriorSection(p)||sectionAt(p);
  const support=(x,z,y=Infinity)=>floorAt(x,z,y,doorsLocked);
  const crowbarLocation=tutorial?ESCAPE_TOOL:CROWBAR;
  const move=(a,dx,dz)=>{
    if(a.region==='train'){dx=Math.max(-17.7,Math.min(17.7,a.x+dx))-a.x;dz=Math.max(-3.05,Math.min(3.05,a.z+dz))-a.z;}
    if(a!==player){
      const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.05));
      for(let i=0;i<steps;i++){
        const nx=a.x+dx/steps,nz=a.z+dz/steps,f=support(nx,nz,exteriorSection(a)?a.y+.15:Infinity);
        if(f&&section({x:nx,z:nz,y:f.y})===a.section&&(!chapter||!chapter.safeAt({x:nx,z:nz,y:f.y})))moveActor(a,dx/steps,dz/steps,doorsLocked);
      }
    }else moveActor(a,dx,dz,doorsLocked);
    if(a===player)tutorialFlow?.constrain();
  };
  const emit=(type,text,extra={})=>events.push({type,text,...extra});
  const narrate=text=>{if(tutorialFlow)tutorialFlow.speak(text);else emit('message',text);};
  const invalidatePaths=()=>{for(const z of zombies){z.path=[];z.pathTimer=0;}};
  function spawnZombie(type,x,z,id,region){
    const style=ZOMBIE_TYPES[type],a=body(x,z,Math.PI*(id%3)/2);
    return Object.assign(a,{id,type,region,section:region==='train'?SECTIONS.train:sectionAt(a),scale:style.scale,bodyHeight:1.8*style.scale,radius:.23*Math.min(1,style.scale),
      surface:region==='station'?'platform':'train',path:[],pathTimer:id*.07,gait:id*.17,hitBySwing:-1});
  }
  function saveProgress(id,location){
    const saved=captureCheckpoint(),anchor=location??player,f=support(anchor.x,anchor.z,anchor.y+.15);
    if(!f)return false;
    Object.assign(saved.player,{x:anchor.x,z:anchor.z,y:f.y,surface:f.id,grounded:true,hidden:null,hiding:null,vy:0,jumpPrep:0,landing:0,attack:0,moving:false,running:false,speed:0,knockX:0,knockZ:0});
    saved.id=id;checkpoint=saved;pendingCheckpoint=copy(saved);emit('checkpoint',`저장 지점 CP${id}`);return true;
  }
  function transition(stage,position){
    const f=support(position.x,position.z,position.y+.15);
    Object.assign(player,{x:position.x,z:position.z,y:f?.y??position.y,surface:f?.id,grounded:true,moving:false,running:false,hidden:null,hiding:null,vy:0,angle:Math.PI,firstPersonYaw:Math.PI,firstPersonPitch:0});
    ending=null;opening=null;alarm=null;lastDeadline=lastShop=null;
    tutorialFlow?.advance();
    if(chapter.state.companion)Object.assign(chapter.state.companion,{x:position.x,z:position.z+1.5,y:position.y});
    chapter.enterStage(stage);emit('chapter-transition',undefined,{stage});
  }
  const chapter=expanded?createEscapeChapter({
    player:()=>player,zombies:()=>zombies,originalZombie:()=>zombie,emit,section,shop:shopAt,
    sight:(a,b)=>clearLine(a,b,doorsLocked,true),hasFloor:p=>!!support(p.x,p.z,p.y+.25),
    locked:id=>doorsLocked.has(id),
    canStand:(a,b)=>canOccupy({...a,y:b.y},b.x,b.z,doorsLocked),
    owns:key=>!!inventory[key],own:key=>{inventory[key]=1;},unlock:id=>{doorsLocked.delete(id);invalidatePaths();},
    gateOpen:()=>!doorsLocked.has('ticket-gate'),save:saveProgress,isCheckpoint:id=>checkpoint?.id===id,
    transition,fail:failDeath,hide:enterHiding,move,steer,follow,advanceHide:stepHide,
    runnerSafe:p=>!!support(p.x,p.z,p.y+.05)?.runnerSafe&&p.y>.48,
    runSpeed:MOTION.runSpeed,walkSpeed:MOTION.walkSpeed,walkerSpeed:MOTION.walkSpeed*COMBAT.zombieSpeedMultiplier,
  },{random,difficulty,debug}):null;
  function reset(){
    checkpoint=pendingCheckpoint=null;respawns=0;death=null;
    player=body(-15.475,-1.65,Math.PI/2);player.cameraQuarterTurn=0;player.weapon=null;player.armor=null;player.defense=0;player.hasFlashlight=!tutorial;player.flashlightOn=!tutorial;player.prying=false;player.swingId=0;
    player.thirst=SURVIVAL.maxThirst;player.crouching=false;player.crouchHeld=false;player.noiseTime=0;
    player.hunger=100;player.hidden=null;player.hiding=null;player.alarmFocus=null;lastDeadline=lastShop=alarm=null;inventory={};searched=new Set();tapUses=0;hallPower=true;
    zombie=spawnZombie('student',12,-1.35,0,'train');zombie.angle=-Math.PI/2;
    zombies=[zombie,...(stationZombies?SECTION_ZOMBIES.map((s,i)=>Object.assign(spawnZombie(s.type,s.x,s.z,i+1,'station'),{y:s.y,section:s.section,shopId:s.shopId??null,shopTriggered:false,surface:floorAt(s.x,s.z)?.id??'platform'})):[])];
    doorsLocked=new Set([...(initialLocked?LEVEL.doors:[-12,0]),'ticket-gate','exit-one']);opening=null;
    if(chapter){
      doorsLocked.add('chapter');for(const id of ['s2-shutter','s2-return','s3-rescue','defense-left','defense-center','defense-right'])doorsLocked.add(id);
      chapter.reset(runDifficulty,alternateRelease);
      zombies.push(...EXTRA_ZOMBIES.map((s,i)=>Object.assign(spawnZombie(s.type,s.x,s.z,100+i,s.practice?'train':'station'),s,{surface:support(s.x,s.z,s.y+.08)?.id??'platform'})));
    }
    for(const z of zombies){z.home={x:z.x,y:z.y,z:z.z};z.withdrawn=false;z.hideSearch=null;z.state='idle';z.behavior=z.behavior??'walker';
      z.exposure=0;z.search=null;z.tell=0;z.lastHeard=null;z.alertLeft=0;z.homeAngle=z.angle;z.wanderTarget=null;z.wanderClock=0;}
    gateMotion=exitMotion=ending=null;stationEscaped=visitedB1=false;
    time=0;hits=0;events=[];visitedPlatform=false;reachedExit=false;drinks=[];dispensed=0;vendingCooldown=0;noticeRead=false;corpseSearched=false;escaped=false;
    tutorialFlow=tutorial?createTrainTutorial(player,zombie,emit):null;
  }
  reset();
  function captureCheckpoint(){
    return copy({player,zombies,time,hits,visitedPlatform,reachedExit,doorsLocked:[...doorsLocked],drinks,dispensed,vendingCooldown,inventory,searched:[...searched],tapUses,hallPower,noticeRead,corpseSearched,escaped,stationEscaped,visitedB1,lastDeadline,lastShop,tutorial:tutorialFlow?.save(),chapter:chapter?.snapshot()});
  }
  function respawn(){
    const runStats=chapter?.totals();
    if(!checkpoint){reset();chapter?.restore(undefined,runStats);chapter?.start();return false;}
    const saved=copy(checkpoint),count=respawns+1,failedExit=death?.exitNumber;
    reset();Object.assign(player,saved.player);
    saved.zombies.forEach((a,i)=>Object.assign(zombies[i],a));
    ({time,hits,visitedPlatform,reachedExit,drinks,dispensed,vendingCooldown,inventory,tapUses,hallPower,noticeRead,corpseSearched,escaped}=saved);
    stationEscaped=saved.stationEscaped??false;visitedB1=saved.visitedB1??false;gateMotion=exitMotion=ending=null;
    lastDeadline=saved.lastDeadline??null;lastShop=saved.lastShop??null;alarm=null;player.alarmFocus=null;
    doorsLocked=new Set(saved.doorsLocked);searched=new Set(saved.searched);opening=null;events=[];
    tutorialFlow?.restore(saved.tutorial);chapter?.restore(saved.chapter,runStats);checkpoint=copy(saved);pendingCheckpoint=copy(saved);respawns=count;
    player.hp=Math.max(1,saved.player.hp);player.moving=player.running=player.prying=false;player.attack=0;
    invalidatePaths();if(failedExit&&!chapter)emit('message',`${failedExit}번 출구는 위험하다. 개찰구 앞에서 부활했다. 다른 출구를 찾아보자.`);return true;
  }
  function startAt(id){
    if(!chapter||!CHECKPOINTS[id])return false;
    reset();const p=CHECKPOINTS[id];
    if(tutorialFlow){tutorialFlow.restore({...tutorialFlow.save(),phase:id===1?'open-door':'complete',trainPower:false,escapedThreat:true,dialogue:null});}
    zombie.tutorialActive=false;zombie.departed=true;noticeRead=true;
    player.hasFlashlight=true;player.flashlightOn=true;inventory.crowbar=1;
    if(id>=2){doorsLocked.delete(12);escaped=visitedPlatform=true;}
    if(id>=4)visitedB1=id>=5;
    transition(p.stage,p);chapter.seed(id);
    if(id===1){pendingCheckpoint=captureCheckpoint();pendingCheckpoint.id=1;}else saveProgress(id,p);
    return true;
  }
  function startStage(stage){
    if(!chapter)return false;
    if(stage===1){reset();chapter.start();return true;}
    if(stage===2){
      startAt(1);checkpoint=copy(pendingCheckpoint);doorsLocked.delete(12);escaped=visitedPlatform=true;tutorialFlow?.finish();
      transition(2,{x:12,z:-4.6,y:.3});return true;
    }
    if(stage===3){startAt(3);reachedExit=true;transition(3,{x:42.5,z:-24.55,y:4.3});return true;}
    return stage===4?startAt(6):stage===5&&startAt(8);
  }
  function nearDoor(){return LEVEL.doors.find(x=>Math.abs(player.x-x)<1.25&&Math.abs(player.z-TRAIN.rear)<1.5);}
  const nearCrowbar=()=>!inventory.crowbar&&(!tutorialFlow||tutorialFlow.canSearchTool)&&Math.hypot(player.x-crowbarLocation.x,player.z-crowbarLocation.z)<1.65&&Math.abs(player.y-TRAIN.floor)<.25;
  const nearFlashlight=()=>tutorialFlow&&noticeRead&&!player.hasFlashlight&&Math.hypot(player.x-FLASHLIGHT.x,player.z-FLASHLIGHT.z)<1.65&&Math.abs(player.y-TRAIN.floor)<.25;
  const nearTrainSwitch=()=>tutorialFlow&&Math.hypot(player.x-TRAIN_SWITCH.x,player.z-TRAIN_SWITCH.z)<TRAIN_SWITCH.reach&&Math.abs(player.y-TRAIN.floor)<.25;
  const nearNotice=()=>!noticeRead&&Math.hypot(player.x-NOTICE.x,player.z-NOTICE.z)<1.5&&Math.abs(player.y-TRAIN.floor)<.25;
  const nearCorpse=()=>!zombie.dormant&&(zombie.region!=='train'||insideTrain(player))&&zombie.hp<=0&&!corpseSearched&&Math.hypot(player.x-zombie.x,player.z-zombie.z)<2&&Math.abs(player.y-zombie.y)<.5;
  const nearSupply=()=>INTERACTABLES.filter(p=>Math.abs(player.y-p.y)<.3&&(player.z-p.z)*(p.front??1)>=p.d/2&&Math.hypot(player.x-p.x,player.z-p.z)<Math.max(1.7,p.w/2+.85)&&clearLine(player,{x:p.x,z:p.z+(p.front??1)*(p.d/2+.3),y:p.y},doorsLocked)).sort((a,b)=>Math.hypot(player.x-a.x,player.z-a.z)-Math.hypot(player.x-b.x,player.z-b.z))[0];
  const nearTicket=()=>Math.abs(player.y-4.3)<.3&&Math.hypot(player.x-TICKET_GATE.readerX,player.z-TICKET_GATE.readerZ)<1.8;
  const nearFinalExit=()=>Math.abs(player.y-8.3)<.3&&Math.abs(player.x-EXIT_ONE.x)<2&&Math.abs(player.z-EXIT_ONE.z)<1.55;
  const nearBlockedExit=()=>player.y>7&&((player.x< -27.2&&player.z< -43&&player.z> -49.3)?2:(player.z< -57.5&&player.x>36.2&&player.x<44.6)?3:0);
  function saveB1Checkpoint(){
    if(!tutorial)return;
    const saved=captureCheckpoint(),support=floorAt(player.x,player.z,player.y+.15);
    if(support)Object.assign(saved.player,{y:support.y,surface:support.id,grounded:true,vy:0,jumpPrep:0,landing:0,attack:0,moving:false,running:false,speed:0,knockX:0,knockZ:0});
    checkpoint=saved;pendingCheckpoint=copy(saved);emit('checkpoint','진행 상태를 저장했다.');
  }
  const addItems=loot=>{for(const [id,n] of Object.entries(loot))inventory[id]=(inventory[id]??0)+n;};
  function craft(){return false;}
  function useItem(id){
    if(id!=='crowbar'||tutorial||ending||!inventory.crowbar||player.hp<=0)return false;
    player.weapon='crowbar';return true;
  }
  function interact(){
    if(ending||alarm||chapter?.state.grab||chapter?.state.runEnded)return false;
    if(player.hp<=0||tutorialFlow?.blocking||!player.grounded||player.jumpPrep>0||player.attack>0||opening)return false;
    if(player.hidden)return leaveHiding();
    if(nearTicket()){
      if(!doorsLocked.has('ticket-gate')){emit('message','카드 인증이 완료된 개찰구다. 양방향으로 통과할 수 있다.');return true;}
      if(gateMotion)return false;
      if(!inventory.transitCard){emit('message','교통카드가 필요하다. 개찰구 남쪽 유실물함을 확인하자.');emit('card-denied');return true;}
      gateMotion={elapsed:0};emit('card-accepted','교통카드를 태그했다. 개찰구가 열리는 중이다.');return true;
    }
    if(nearFinalExit()){
      if(chapter){if(!chapter.state.release)emit('message','1번 출구 잠김. 복도 비상 해제함 A 또는 약국 수동 레버 B를 사용하자.');return true;}
      if(!doorsLocked.has('exit-one')){emit('message','열린 1번 출구로 걸어나가자.');return true;}
      if(exitMotion)return false;
      exitMotion={elapsed:0};emit('exit-opening','1번 출구 문을 열고 있다.');return true;
    }
    const blocked=nearBlockedExit();if(blocked){emit('message',`${blocked}번 출구는 계단 끝이 봉쇄되어 있다. 1번 출구로 돌아가자.`);return true;}
    if(nearNotice()){noticeRead=true;tutorialFlow?.readNotice();emit('notice',NOTICE.text,{title:NOTICE.title});return true;}
    if(nearFlashlight()&&tutorialFlow.takeFlashlight()){emit('flashlight-pickup');return true;}
    if(nearTrainSwitch()){const switched=tutorialFlow.switchLights();if(switched)emit('switch');return switched;}
    if(chapter?.press())return true;
    if(nearCorpse()&&nearDoor()===undefined)return searchCorpse();
    const supply=nearSupply();
    if(supply){
      if(supply.kind==='hide')return enterHiding(supply);
      if(searched.has(supply.id)){emit('message','교통카드는 이미 챙겼다.');return true;}
      searched.add(supply.id);addItems({transitCard:1});emit('loot','교통카드를 챙겼다. 개찰구에 태그해 보자.');return true;
    }
    if(nearCrowbar()){
      inventory.crowbar=1;player.weapon=tutorial?null:'crowbar';
      if(tutorialFlow){tutorialFlow.takeTool();emit('pickup');}
      else emit('pickup','의자 아래에서 쇠지렛대를 찾았다.');
      if(chapter)emit('chapter-radio','등을 돌린 감염자 가까이에서 E를 길게 누르면 기습할 수 있다. 옆 통로로 돌아가도 된다.');
      return true;
    }
    const x=nearDoor();if(x===undefined)return false;
    if(!doorsLocked.has(x)){emit('message','열린 문이다. 승강장으로 나갈 수 있다.');return true;}
    if(x!==12){emit('message','무너진 잔해 때문에 나갈 수 없을 것 같다');return true;}
    if(tutorialFlow&&!tutorialFlow.canEscape){tutorialFlow.requestExitHint();tutorialFlow.warn(!player.hasFlashlight?'우선 후레쉬를 찾아보자.':'우선 저것에게서 벗어나자.');return true;}
    if(!tutorialFlow&&zombie.hp>0){emit('message','근처에 좀비가 있어 사용할 수 없습니다.');return true;}
    if(!inventory.crowbar){if(tutorialFlow)tutorialFlow.warn('우선 의자 밑에서 비상탈출 용품을 찾아보자.');else emit('message','출입문이 잠겨 있다. 의자 아래의 쇠지렛대가 필요하다.');return true;}
    if(!tutorial)player.weapon='crowbar';
    const side=player.z>TRAIN.rear?1:-1,targetZ=TRAIN.rear+side*.72;
    if(Math.abs(player.y-TRAIN.floor)>.2||!canOccupy(player,x,targetZ,doorsLocked)){emit('message','문 중앙의 바닥으로 내려와 쇠지렛대를 끼우자.');return true;}
    player.x=x;player.z=targetZ;player.angle=side>0?Math.PI:0;player.knockX=player.knockZ=0;
    if(tutorial&&!checkpoint){pendingCheckpoint=captureCheckpoint();if(chapter)pendingCheckpoint.id=1;}
    player.prying=true;opening={x,elapsed:0,beat:0};player.noiseTime=PRY_DURATION;
    emit('pry-start',tutorial?undefined:'쇠지렛대를 문틈에 끼웠다. 힘을 주어 벌리는 중…');return true;
  }
  function searchCorpse(){return false;}
  function discardItem(id){
    if(ending)return false;
    if(ESSENTIAL_ITEMS.includes(id)||!inventory[id]||player.hp<=0)return false;
    if(ITEMS[id]?.kind==='key'){emit('message','통과에 필요한 교통카드는 가지고 있자.');return false;}
    if(tutorialFlow&&id==='crowbar'&&!escaped){tutorialFlow.warn('탈출에 필요한 도구다. 문을 열 때까지 가지고 있자.');return false;}
    inventory[id]--;if(player.weapon===id&&!inventory[id])player.weapon=null;
    if(player.armor===id&&!inventory[id]){player.armor=null;player.defense=0;}
    emit('discard',`${ITEMS[id].name} 1개를 버렸다.`);return true;
  }
  function toggleFlashlight(){
    if(ending)return false;
    if(player.hp<=0||player.hidden||!player.hasFlashlight||tutorialFlow?.blocking)return false;
    player.flashlightOn=!player.flashlightOn;emit('flashlight-toggle');return true;
  }
  function toggleCrouch(){
    if(ending)return false;
    if(player.hp<=0||player.hidden||tutorialFlow?.blocking)return false;
    if(player.crouchHeld){player.crouchHeld=false;return true;}
    if(!player.grounded||player.jumpPrep>0||player.prying||player.attack>0)return false;
    player.crouchHeld=true;return true;
  }
  function jump(){return false;}
  function attack(){if(chapter?.swipe())return true;if(ending||tutorial||player.hidden||player.prying||!player.grounded||player.jumpPrep>0||player.attack>0||player.cooldown>0||player.hp<=0)return false;const weapon=ITEMS[player.weapon];player.attack=weapon?.duration??.48;player.cooldown=weapon?.cooldown??.6;player.hit=false;player.swingId++;player.noiseTime=.9;emit(player.weapon?'crowbar-swing':'swing');return true;}
  function recoil(a,dx,dz,strength=.2){a.hitAge=0;a.hitDirX=dx;a.hitDirZ=dz;a.knockX=dx*COMBAT.knockbackScale*strength;a.knockZ=dz*COMBAT.knockbackScale*strength;}
  function contactDeath(z){
    if(z.hideSearch||z.section!==section(player)||player.hidden||z.hp<=0||z.corpseRemoved||player.hp<=0||z===zombie&&tutorialFlow?.darkSafe||chapter&&!chapter.enabled(z))return false;
    const overlap=Math.min(player.y+(player.bodyHeight??1.8),z.y+(z.bodyHeight??1.8))-Math.max(player.y,z.y);
    if(overlap<=.1||Math.hypot(player.x-z.x,player.z-z.z)>(player.radius??.23)+(z.radius??.23)+.035||!clearLine(player,z,doorsLocked))return false;
    if(chapter&&!(chapter.state.exitAlarm&&nearBlockedExit())&&chapter.onContact(z))return false;
    return failDeath(chapter?.contactReason(z)??(alarm?'fake-exit':undefined),z);
  }
  function failDeath(reason,z){
    if(player.hp<=0)return false;
    player.hp=0;player.moving=false;player.prying=false;player.deadAge=0;opening=null;
    if(z){player.angle=Math.atan2(z.x-player.x,z.z-player.z);z.angle=Math.atan2(player.x-z.x,player.z-z.z);}
    const exitNumber=(alarm??chapter?.state.exitAlarm)?.number;
    death={killerId:z?.id??-1,age:0,x:player.x,y:player.y,z:player.z,reason,...(reason==='fake-exit'?{exitNumber}:{})};
    if(chapter){chapter.recordDeath(reason??'contact');death.hint=chapter.deathHint(reason);}
    for(const other of zombies){other.moving=false;other.speed=0;other.attack=0;}
    emit('death',undefined,{checkpoint:!!checkpoint});return true;
  }
  function fakeExitDeath(number){
    player.hp=0;player.moving=false;player.prying=false;player.deadAge=0;opening=null;
    death={killerId:alarm?.lunge?.id??-1,reason:'fake-exit',exitNumber:number,age:0,x:player.x,y:player.y,z:player.z};
    for(const z of zombies){z.moving=false;z.speed=0;}
    emit('message','비상벨 소리를 듣고 몰려온 좀비들에게 붙잡혔다.');
    emit('death',undefined,{checkpoint:!!checkpoint,reason:'fake-exit'});
  }
  function enterHiding(spot){
    if(chapter?.state.companion){emit('message','둘이 숨을 수는 없다. 다른 길로 돌아가자.');return true;}
    const pursuers=zombies.filter(z=>z.section===section(player)&&z.hp>0&&!z.dormant&&!z.withdrawn&&!z.retreating&&!z.leap&&!(z.stunLeft>0)&&(z.hasSeenPlayer||!chapter&&z.alerted)).map(z=>z.id);
    player.hidden=spot.id;
    // 4-1: inside the chapter the wardrobe uses the same 4~6 s search window as
    // every other search. Legacy mode keeps its fixed timing.
    const searchFor=chapter?chapter.searchWindow():HIDE_SECONDS;
    player.hiding={spot,elapsed:0,searchFor,safe:pursuers.length===0,wasChased:pursuers.length>0,pursuers,progress:0,origin:{x:player.x,y:player.y,z:player.z,surface:player.surface},flashlightOn:player.flashlightOn};
    for(const z of zombies)if(pursuers.includes(z.id)){z.hideSearch={phase:'watch',spot};z.retreating=z.alerted=true;z.hasSeenPlayer=false;z.path=[];z.pathTimer=0;}
    player.moving=player.running=player.crouching=player.crouchHeld=false;player.speed=player.noiseTime=0;player.flashlightOn=false;
    player.knockX=player.knockZ=0;
    emit('message',pursuers.length?'문틈으로 밖을 보자. 놈이 돌아서서 멀어지면 나가자.':'안으로 들어왔다. 문 사이로 주위를 살펴보자.');return true;
  }
  function updateHiding(dt){
    const h=player.hiding;if(!player.hidden||!h)return;
    h.elapsed+=dt;const t=Math.min(1,h.elapsed/HIDE_ENTRY_SECONDS),blend=t*t*(3-2*t);
    h.progress=blend;player.x=h.origin.x+(h.spot.x-h.origin.x)*blend;player.z=h.origin.z+(h.spot.z-h.origin.z)*blend;
    player.y=h.spot.y;player.angle=(h.spot.front??1)>0?0:Math.PI;
    if(!h.safe&&h.elapsed+1e-7>=(h.searchFor??HIDE_SECONDS)){
      h.safe=true;
      returnPursuers(h);
    }
  }
  function returnPursuers(h){
    for(const z of zombies)if(h.pursuers.includes(z.id)&&z.hp>0&&!z.withdrawn){
      if(z.hideSearch?.phase!=='return'){z.path=[];z.pathTimer=0;}
      z.hideSearch={phase:'return'};z.retreating=z.alerted=true;z.hasSeenPlayer=false;z.lastKnown={...z.home};
    }
  }
  function leaveHiding(){
    const h=player.hiding;if(!h)return false;
    const threat=zombies.find(z=>h.pursuers.includes(z.id)&&z.section===section(player)&&z.hp>0&&!z.withdrawn);
    Object.assign(player,h.origin);player.flashlightOn=h.flashlightOn;player.hidden=null;player.hiding=null;
    if(h.wasChased&&!h.safe&&threat){
      if(chapter)return failDeath('early-hide-exit',threat);
      player.hp=0;player.deadAge=0;player.moving=player.running=false;
      death={killerId:threat.id,reason:'early-hide-exit',age:0,x:player.x,y:player.y,z:player.z};
      emit('message','너무 일찍 나왔다. 아직 좀비가 밖에 있었다.');emit('death',undefined,{checkpoint:!!checkpoint,reason:'early-hide-exit'});
    }else{
      returnPursuers(h);
      // Restoring the doorway position is not a fresh boundary crossing.
      lastDeadline=deadlineAt(player);lastShop=shopAt(player);
      emit('message','조심스럽게 밖으로 나왔다.');
    }
    return true;
  }
  function applyBelt(a,dt){
    a.carriedSpeed=0;if(a.hidden||a.hp<=0||a.grounded===false)return;
    const velocity=escalatorVelocity(a);if(!velocity)return;
    const oldZ=a.z;move(a,0,velocity*dt);a.carriedSpeed=(a.z-oldZ)/dt;
  }
  function updateHideSearch(z){
    const search=z.hideSearch;if(!search)return;
    let target=z.home;
    if(search.phase==='watch'){
      const h=player.hiding;
      if(!player.hidden||!h||h.safe)search.phase='return';
      else{
        const spot=search.spot,side=Math.floor(h.elapsed/.85)%2?1:-1;
        target={x:spot.x+side*.7,z:spot.z+(spot.front??1)*(spot.d/2+1.05)};
        if(!canOccupy(z,target.x,target.z,doorsLocked))target={x:spot.x,z:target.z};
      }
    }
    if(search.phase==='return'&&Math.hypot(z.x-target.x,z.z-target.z)<.35){
      z.withdrawn=true;z.hideSearch=null;z.retreating=z.alerted=z.hasSeenPlayer=false;z.lastKnown=null;z.path=[];return;
    }
    if(!z.lastKnown||Math.hypot(z.lastKnown.x-target.x,z.lastKnown.z-target.z)>.1){z.path=[];z.pathTimer=0;}
    z.lastKnown={...target};z.retreating=z.alerted=true;z.hasSeenPlayer=false;
  }
  function startExitAlarm(number){
    alarm={number,elapsed:0,pulse:0,anchor:{x:player.x,y:player.y,z:player.z},lunge:null};
    player.alarmFocus={yaw:number===2?Math.PI/2:0,pitch:-.22};
    player.flashlightOn=player.hasFlashlight;player.crouching=player.crouchHeld=false;
    for(const z of zombies)if(z.section===SECTIONS.after&&z.hp>0&&!z.corpseRemoved){
      z.withdrawn=false;z.hideSearch=null;z.shopTriggered=true;z.alarmResponder=true;z.retreating=false;z.hasSeenPlayer=z.alerted=true;
      z.lastKnown={x:player.x,z:player.z};z.path=[];z.pathTimer=0;
    }
    emit('exit-alarm-start',`${number}번 출구는 막혀 있다. 비상벨 소리에 좀비들이 몰려온다!`);
    emit('exit-alarm-pulse');
  }
  function updateExitAlarm(dt){
    alarm.elapsed+=dt;alarm.pulse+=dt;
    if(alarm.pulse>=.6){alarm.pulse-=.6;emit('exit-alarm-pulse');}
    const guards=zombies.filter(z=>z.alarmResponder&&z.hp>0);
    if(!alarm.lunge&&alarm.elapsed>3){
      const nearest=guards.reduce((a,z)=>!a||Math.hypot(z.x-player.x,z.z-player.z)<Math.hypot(a.x-player.x,a.z-player.z)?z:a,null);
      if(nearest&&Math.hypot(nearest.x-player.x,nearest.z-player.z)<2.2&&Math.abs(nearest.y-player.y)<1.2){
        alarm.lunge={id:nearest.id,age:0,from:{x:nearest.x,y:nearest.y,z:nearest.z}};nearest.alarmLunging=true;
        emit('zombie-roar',undefined,{id:nearest.id,x:nearest.x,z:nearest.z,time});
      }
    }
    if(alarm.lunge){
      const l=alarm.lunge,z=guards.find(z=>z.id===l.id);l.age+=dt;
      const t=Math.min(1,l.age/.65);if(z){z.x=l.from.x+(player.x-l.from.x)*t;z.z=l.from.z+(player.z-l.from.z)*t;z.y=l.from.y+(player.y-l.from.y)*t+Math.sin(t*Math.PI)*.3;z.angle=Math.atan2(player.x-z.x,player.z-z.z);}
      if(t>=1)fakeExitDeath(alarm.number);
    }else if(!guards.length&&alarm.elapsed>=8)fakeExitDeath(alarm.number);
  }
  const activeZombie=z=>z.section===section(player)&&!z.dormant&&!z.withdrawn;
  function canTravel(a,to){
    const distance=Math.hypot(to.x-a.x,to.z-a.z),steps=Math.max(1,Math.ceil(distance/.1));let height=a.y;
    for(let i=1;i<=steps;i++){
      const x=a.x+(to.x-a.x)*i/steps,z=a.z+(to.z-a.z)*i/steps,f=support(x,z,exteriorSection(a)?height+.15:Infinity);
      if(!escalatorAllowsStep({x:a.x+(to.x-a.x)*(i-1)/steps,z:a.z+(to.z-a.z)*(i-1)/steps,y:height},{x,z,y:f?.y??height}))return false;
      if(!f||Math.abs(f.y-height)>.15||section({x,z,y:f.y})!==a.section||!canOccupy({...a,y:f.y,grounded:true},x,z,doorsLocked)||chapter?.safeAt({x,z,y:f.y}))return false;
      height=f.y;
    }
    return true;
  }
  function steer(a,to,speed,dt){
    if(!to||Math.hypot(a.x-to.x,a.z-to.z)<.13)return;
    let target=to;
    if(!canTravel(a,to)){
      a.pathTimer=(a.pathTimer??0)-dt;
      if(a.pathTimer<=0){a.path=exteriorSection(a)?outdoorPath(a,to,doorsLocked):findPath(a,to,doorsLocked);a.pathTimer=TUNE.OUTDOOR_TARGET_REPATH+(a.id%5)*.06;}
      while(a.path?.length&&Math.hypot(a.x-a.path[0].x,a.z-a.path[0].z)<.28)a.path.shift();
      target=a.path?.[0]??to;
      for(let i=Math.min((a.path?.length??0)-1,5);i>0;i--)if(canTravel(a,a.path[i])){target=a.path[i];break;}
    }
    const fromX=a.x,fromZ=a.z,dx=target.x-fromX,dz=target.z-fromZ,n=Math.hypot(dx,dz);if(n<.001)return;
    let vx=dx/n,vz=dz/n;
    for(const other of zombies){
      if(other===a||other.section!==a.section||other.hp<=0||Math.abs(a.y-other.y)>.55)continue;
      const ox=a.x-other.x,oz=a.z-other.z,d=Math.hypot(ox,oz),gap=a.radius+other.radius+.16;
      if(d>0.001&&d<gap){vx+=ox/d*(1-d/gap)*.86;vz+=oz/d*(1-d/gap)*.86;}
    }
    const size=Math.max(.001,Math.hypot(vx,vz)),amount=Math.min(n,speed*dt);
    move(a,vx/size*amount,vz/size*amount);a.angle=Math.atan2(dx,dz);
    const moved=Math.hypot(a.x-fromX,a.z-fromZ);a.distance+=moved;a.speed=moved/dt;a.moving=moved>.0001;a.running=a.speed>2.2;
    a.gait+=moved/((a.running?MOTION.zombieRunCycle:MOTION.zombieCycle)*a.scale);
  }
  function follow(a,to,dt){
    const dx=to.x-a.x,dz=to.z-a.z,d=Math.hypot(dx,dz);if(d<.3)return;
    const prev={x:a.x,z:a.z};moveActor(a,dx/d*MOTION.runSpeed*dt,dz/d*MOTION.runSpeed*dt,doorsLocked);
    const moved=Math.hypot(a.x-prev.x,a.z-prev.z);a.angle=Math.atan2(dx,dz);a.moving=moved>.0001;a.speed=moved/dt;a.gait+=moved/MOTION.walkCycle;
  }
  function stepHide(z,dt){updateHideSearch(z);if(z.hideSearch&&z.lastKnown)steer(z,z.lastKnown,1.9,dt);}
  function advanceDeath(dt){if(!death)return;death.age+=Math.min(dt,.05);time+=Math.min(dt,.05);player.deadAge=death.age;}
  function zombieGroan(z){
    if(z.hp<=0)return;
    if(z.hasSeenPlayer&&!z.retreating&&!z.leap&&!(z.stunLeft>0))return;
    if(z.nextGroan===undefined)z.nextGroan=time+5+random()*5;
    if(time>=z.nextGroan){z.nextGroan=time+5+random()*5;if(Math.hypot(player.x-z.x,player.z-z.z)<28)emit('zombie-groan',undefined,{id:z.id,x:z.x,z:z.z,time,phase:z.searchSound??'chase'});}
  }
  function chaseRoar(z,chasing){
    if(chasing&&(!z.wasChasing||time>=(z.nextRoar??0))){z.nextRoar=time+2.4+random()*1.4;z.roarAge=0;emit('zombie-roar',undefined,{id:z.id,x:z.x,z:z.z,time});}
    z.wasChasing=chasing;
  }
  function update(dt,keys,bagOpen=false,movement=null){
    const realDt=movement?.realDt??dt;
    dt=Math.min(dt,.05);time+=dt;
    if(player.hp<=0)return;
    if(chapter?.state.runEnded){const result=chapter.state.runEnded;result.elapsed=Math.min(result.duration,result.elapsed+dt);return;}
    if(bagOpen)return;
    if(ending){
      if(ending.complete)return;
      const previous=ending.elapsed;
      ending.elapsed+=dt;
      const frame=endingFrame(ending.elapsed,ending.start),distance=Math.hypot(player.x-frame.x,player.z-frame.z);
      Object.assign(player,{x:frame.x,y:frame.y,z:frame.z,angle:frame.angle,grounded:true,surface:'outdoor-cinematic',running:frame.running,moving:frame.running,speed:frame.running?distance/dt:0});
      player.distance+=distance;player.gait+=distance/MOTION.runCycle;
      const beat=Math.floor(player.gait*2);if(frame.running&&beat!==player.beat){player.beat=beat;emit('step',undefined,{running:true});}
      if(previous<ENDING_REVEAL_AT&&ending.elapsed>=ENDING_REVEAL_AT)emit('ending-reveal');
      for(const c of ENDING_ZOMBIES)if(previous<c.reactAt&&ending.elapsed>=c.reactAt)emit('ending-heard',undefined,{id:c.id,x:c.x,z:c.z});
      ending.complete=frame.complete;
      if(frame.complete){stationEscaped=true;if(chapter){transition(4,CHECKPOINTS[6]);saveProgress(6);}else emit('station-escape','1번 출구 · 지상 탈출 완료');}
      return;
    }
    if(chapter?.state.grab){chapter.clockGrab(realDt);if(player.hp<=0)return;dt*=TUNE.GRAB_TIMESCALE;}
    if(alarm)updateExitAlarm(dt);
    if(player.hp<=0)return;
    updateHiding(dt);
    if(Number.isFinite(movement?.facing)&&!player.hidden&&!alarm)player.angle=movement.facing;
    if(zombie.region==='train')updateTrainOccupancy(zombie,player,random);
    if(tutorialFlow?.update(dt))return;
    if(gateMotion){gateMotion.elapsed+=dt;if(gateMotion.elapsed>=TICKET_GATE.duration){
      doorsLocked.delete('ticket-gate');gateMotion=null;invalidatePaths();
      if(chapter)saveProgress(4,CHECKPOINTS[4]);
      else{saveB1Checkpoint();if(checkpoint){Object.assign(checkpoint.player,{x:TICKET_GATE.x,z:TICKET_GATE.z+1.4,y:4.3,surface:'b1-paid',hidden:null});pendingCheckpoint=copy(checkpoint);}}
      emit('gate-open','개찰구가 열렸다.');
    }}
    if(exitMotion){exitMotion.elapsed+=dt;if(exitMotion.elapsed>=EXIT_ONE.duration){doorsLocked.delete('exit-one');exitMotion=null;invalidatePaths();saveB1Checkpoint();emit('exit-open','1번 출구가 열렸다. 밖으로 걸어나가자.');}}
    vendingCooldown=Math.max(0,vendingCooldown-dt);player.noiseTime=Math.max(0,player.noiseTime-dt);
    for(const drink of drinks){
      if(drink.settled)continue;
      drink.age+=dt;drink.vy-=9.8*dt;drink.y+=drink.vy*dt;drink.z+=drink.vz*dt;drink.rotation+=dt*5;
      if(drink.y<=TRAIN.floor+.09){
        drink.y=TRAIN.floor+.09;drink.bounces++;emit('drink-land',undefined,{drinkType:drink.type});
        if(drink.bounces>=2){drink.settled=true;drink.vy=drink.vz=0;drink.rotation=Math.PI/2;}
        else{drink.vy=Math.abs(drink.vy)*.28;drink.vz*=.35;}
      }
    }
    for(const a of [player,...zombies]){
      if(a!==player&&!activeZombie(a)){a.moving=false;a.speed=0;a.wasChasing=false;continue;}
      if(a!==player&&a.dormant)continue;
      if(a!==player&&tutorial&&(a.tutorialActive===false||(!escaped&&a.region==='station')))continue;
      if(a!==player)applyBelt(a,dt);
      if(a!==player&&(a.alarmLunging||a.leap||a.stunLeft>0))continue;
      a.hurt=Math.max(0,a.hurt-dt);a.cooldown=Math.max(0,a.cooldown-dt);a.attack=Math.max(0,a.attack-dt);
      a.moving=false;a.speed=0;a.hitAge+=dt;a.landing=Math.max(0,a.landing-dt);
      a.roarAge=(a.roarAge??10)+dt;
      if(a.hp>0){
        const wasGrounded=a.grounded;
        if(a.jumpPrep>0){a.jumpPrep=Math.max(0,a.jumpPrep-dt);if(a.jumpPrep<1e-7){a.jumpPrep=0;a.grounded=false;a.vy=5.8;}}
        vertical(a,dt,doorsLocked);
        if(!wasGrounded&&a.grounded&&a===player)emit('land');
        if(Math.hypot(a.knockX,a.knockZ)>.005){move(a,a.knockX*dt,a.knockZ*dt);const decay=Math.exp(-11*dt);a.knockX*=decay;a.knockZ*=decay;}
      }else a.deadAge+=dt;
    }
    if(player.hp<=0){opening=null;player.prying=false;return;}
    if(opening){
      opening.elapsed+=dt;
      const beat=Math.floor(opening.elapsed/.55);
      if(beat>opening.beat){opening.beat=beat;emit('pry-creak');}
      if(opening.elapsed>=PRY_DURATION){
        doorsLocked.delete(opening.x);escaped=true;opening=null;player.prying=false;invalidatePaths();
        chapter?.emitNoise({position:player,source:'pry'});
        if(tutorialFlow){player.weapon=null;tutorialFlow.finish();}
        emit('door-open',tutorial?undefined:'끼이익… 출입문이 열렸다. 승강장으로 나가자.');
      }
    }
    let dx=movement?.x??(Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft')));
    let dz=movement?.z??(Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp')));
    if(player.crouchHeld&&(!player.grounded||player.jumpPrep>0||player.prying||player.attack>0))player.crouchHeld=false;
    player.crouching=player.crouchHeld===true;
    player.bodyHeight=player.crouching?1.3:1.8;
    player.running=!player.crouching&&!(chapter?.state.injury>0)&&(keys.has('ShiftLeft')||keys.has('ShiftRight'));
    if(bagOpen||player.hidden||alarm||player.attack>0||player.prying||chapter?.state.grab||chapter?.state.arrival>0||chapter?.state.office&&!chapter.state.office.complete){dx=0;dz=0;}
    if(dx||dz){
      const n=Math.hypot(dx,dz),x=player.x,z=player.z,speed=(player.crouching?SURVIVAL.crouchSpeed:player.running?MOTION.runSpeed:MOTION.walkSpeed)*(player.jumpPrep>0?.35:1)*(player.landing>0?.65:1);
      player.angle=Number.isFinite(movement?.facing)?movement.facing:Math.atan2(dx,dz);move(player,dx/n*speed*dt,dz/n*speed*dt);
      const distance=Math.hypot(player.x-x,player.z-z);player.moving=distance>.0001;player.distance+=distance;
      player.speed=distance/dt;if(player.grounded)player.gait+=distance/(player.running?MOTION.runCycle:MOTION.walkCycle*(player.crouching?SURVIVAL.crouchCycle:1));
      const beat=Math.floor(player.gait*2);if(player.grounded&&beat!==player.beat){player.beat=beat;emit(player.crouching?'quiet-step':'step',undefined,{running:player.running});}
    }
    applyBelt(player,dt);
    const deadline=deadlineAt(player);
    if(!player.hidden&&deadline&&deadline!==lastDeadline&&!exteriorSection(player)){
      // 4-1/4-2: inside the chapter an enemy never learns the player's real
      // position from a boundary crossing. It only wakes up and hears a step,
      // so sight and the noise rules stay the only ways to be found.
      for(const z of zombies)if(!z.shopId&&(!chapter||z.behavior==='walker'&&!z.key)&&z.hideSearch?.phase!=='return'&&z.section===sectionAt(player)&&z.hp>0){
        z.withdrawn=false;z.hideSearch=null;z.retreating=false;
        if(chapter)continue;
        z.hasSeenPlayer=true;z.alerted=true;z.lastKnown={x:player.x,z:player.z};
      }
      if(chapter)chapter.emitNoise({position:player,source:player.crouching?'crouch':'walk'});
    }
    lastDeadline=deadline;
    const shop=shopAt(player);
    if(shop&&shop!==lastShop&&!player.hidden)for(const z of zombies)if(z.shopId===shop&&z.hideSearch?.phase!=='return'&&z.hp>0){z.shopTriggered=true;z.withdrawn=false;z.hideSearch=null;z.retreating=false;z.hasSeenPlayer=z.alerted=true;z.lastKnown={x:player.x,z:player.z};}
    lastShop=shop;
    const fake=!exteriorSection(player)&&nearBlockedExit();if(fake&&!alarm){if(chapter)chapter.exitAlarm(fake);else{startExitAlarm(fake);return;}}
    // No food/drink farming: survival meters do not force replenishment.
    if(player.z<-3.85&&!visitedPlatform){visitedPlatform=true;if(tutorial&&escaped&&pendingCheckpoint)checkpoint=copy(pendingCheckpoint);if(chapter)chapter.enterStage(2);narrate('지하철역 분위기가 뭔가 이상한데… 주위를 둘러보자.');}
    if(player.surface==='landing'&&player.y>4.2&&!reachedExit){reachedExit=true;emit('message','B1에 도착했다. 유실물함의 교통카드를 찾아 개찰구에 태그하자.');}
    if(chapter?.state.stage===2&&player.y>=4.24&&['landing','b1-paid'].includes(player.surface))chapter.enterStage(3);
    if(player.y>=4.2&&player.z< -34.4&&!visitedB1&&!exteriorSection(player)){visitedB1=true;narrate('이제 역사 밖으로 나가보자.');}
    if(atExitSummit(player)&&(!chapter||chapter.state.release)){
      // Save a replayable summit, never an unsupported background position.
      if(!chapter)saveB1Checkpoint();ending={elapsed:0,start:{x:player.x,z:player.z},complete:false};
      doorsLocked.delete('exit-one');exitMotion=null;
      Object.assign(player,{moving:false,running:false,crouching:false,crouchHeld:false,bodyHeight:1.8,attack:0,jumpPrep:0,landing:0,vy:0,knockX:0,knockZ:0,flashlightOn:false,weapon:null});
      emit('ending-start','드디어 탈출했다…');return;
    }
    // Reconcile the doorway crossing before any detection, contact or path work.
    chapter?.tick(dt,keys);
    if(player.hp<=0||chapter?.state.runEnded)return;
    if(zombie.region==='train')updateTrainOccupancy(zombie,player,random);
    for(const zombie of zombies){
    if(!activeZombie(zombie)){zombie.hasSeenPlayer=false;zombie.alerted=false;zombie.lastKnown=null;zombie.path=[];zombie.moving=false;zombie.speed=0;continue;}
    if(zombie.dormant||zombie.alarmLunging)continue;
    if(chapter?.manages(zombie)){
      if(zombie.hp>0){if(contactDeath(zombie))break;chapter.updateThreat(zombie,dt);if(contactDeath(zombie))break;}
      continue;
    }
    updateHideSearch(zombie);
    if(zombie.withdrawn)continue;
    if(zombie.wakeDelay>0){zombie.wakeDelay=Math.max(0,zombie.wakeDelay-dt);continue;}
    if(zombie.corpseRemoved||(tutorial&&(zombie.tutorialActive===false||(!escaped&&zombie.region==='station'))))continue;
    if(contactDeath(zombie))break;
    zombieGroan(zombie);
    if(zombie.leap||zombie.stunLeft>0){zombie.wasChasing=false;continue;}
    const zx=player.x-zombie.x,zz=player.z-zombie.z,d=Math.hypot(zx,zz),height=Math.abs(player.y-zombie.y);
    const unobstructed=d<11&&clearLine(player,zombie,doorsLocked);
    if(zombie.hp>0){
      const inFront=(zx*Math.sin(zombie.angle)+zz*Math.cos(zombie.angle))/Math.max(d,.001)>=SURVIVAL.sightDot;
      const trainZombie=!!tutorialFlow&&zombie.region==='train';
      const dark=trainZombie&&!tutorialFlow.trainPower&&!player.flashlightOn;
      const loud=trainZombie&&!tutorialFlow.darkSafe&&player.running&&player.moving;
      const visibleLight=trainZombie&&tutorialFlow.trainPower;
      const detected=!zombie.hideSearch&&(!zombie.shopId||zombie.shopTriggered||alarm)&&!player.hidden&&(loud||!dark&&(visibleLight||unobstructed&&(zombie.region==='train'||visitedPlatform)&&(!player.crouching||inFront||player.noiseTime>0)&&(!trainZombie||!zombie.retreating&&d<8||player.flashlightOn&&!player.crouching&&d<8)));
      if(detected){zombie.hasSeenPlayer=true;zombie.retreating=false;if(trainZombie)zombie.chaseSpeed=zombie.chaseSpeed??1.65;}
      if(dark&&!loud&&zombie.hasSeenPlayer){zombie.hasSeenPlayer=false;zombie.alerted=false;zombie.retreating=true;}
      if(player.hidden){zombie.hasSeenPlayer=false;if(!zombie.hideSearch){zombie.alerted=false;zombie.lastKnown=null;zombie.path=[];}}
      const pursuing=!zombie.hideSearch&&zombie.hasSeenPlayer&&!zombie.retreating&&!player.hidden&&!(trainZombie&&tutorialFlow.darkSafe);
      if(chapter&&zombie.region==='train')chapter.observeOriginal(zombie,pursuing);
      chaseRoar(zombie,pursuing);
      if(pursuing){zombie.alerted=true;zombie.lastKnown={x:player.x,z:player.z};}
      const pursuitTarget=pursuing?player:zombie.lastKnown;
      const weapon=ITEMS[player.weapon],armed=!!weapon,duration=weapon?.duration??.48,progress=1-player.attack/duration;
      if(player.attack>0&&progress>.3&&progress<.69&&(!player.hit||armed)&&zombie.hitBySwing!==player.swingId&&d<(weapon?.reach??1.65)&&height<.72&&unobstructed){
        const dot=(-zx*Math.sin(player.angle)-zz*Math.cos(player.angle))/Math.max(d,.001);
        if(dot>.25){
          player.hit=true;zombie.hitBySwing=player.swingId;hits++;zombie.hp=Math.max(0,zombie.hp-(weapon?.damage??COMBAT.unarmedDamage));zombie.hurt=armed?.6:.42;zombie.attack=0;zombie.cooldown=.85;
          zombie.alerted=true;zombie.lastKnown={x:player.x,z:player.z};zombie.searchLeft=SURVIVAL.searchTime;
          recoil(zombie,-zx/Math.max(d,.01),-zz/Math.max(d,.01),weapon?.knockback??(armed?COMBAT.crowbarKnockback:COMBAT.unarmedKnockback));
          if(zombie.hp<=0){zombie.knockX=zombie.knockZ=0;zombie.vy=0;zombie.grounded=true;zombie.y=floorAt(zombie.x,zombie.z)?.y??.3;zombie.deadAge=0;}
          emit(armed?'crowbar-hit':'hit',zombie.hp>0?(armed?`${weapon.name} 명중. 거리를 유지하자.`:'주먹이 닿았다. 거리를 유지하자.'):'감염자가 쓰러졌다.',{targetId:zombie.id,x:zombie.x,y:zombie.y+zombie.scale,z:zombie.z});
        }
      }
      if(zombie.hp>0){
        zombie.attack=0;
        if(zombie.attack===0&&zombie.hurt<=0&&(zombie.alerted||zombie.retreating||(tutorialFlow?.phase==='lights'&&zombie.region==='train'))){
          if(pursuitTarget&&Math.hypot(pursuitTarget.x-zombie.x,pursuitTarget.z-zombie.z)>.3){
            zombie.pathTimer-=dt;
            if(zombie.pathTimer<=0){zombie.path=findPath(zombie,pursuitTarget,doorsLocked);zombie.pathTimer=.65+zombie.id*.015;}
            while(zombie.path.length&&Math.hypot(zombie.path[0].x-zombie.x,zombie.path[0].z-zombie.z)<.18)zombie.path.shift();
            let target=canTravel(zombie,pursuitTarget)?pursuitTarget:zombie.path[0];
            if(target!==pursuitTarget)for(let i=Math.min(10,zombie.path.length-1);i>0;i--)if(canTravel(zombie,zombie.path[i])){target=zombie.path[i];break;}
            if(target){
              const x=zombie.x,z=zombie.z,tx=target.x-x,tz=target.z-z,n=Math.hypot(tx,tz);
              if(n>.01){
                // Personal space stops the crowd collapsing into one body.
                let sx=0,sz=0;
                for(const other of zombies){if(other===zombie||other.section!==zombie.section||other.hp<=0||Math.abs(other.y-zombie.y)>.5)continue;
                  const ox=x-other.x,oz=z-other.z,separation=Math.hypot(ox,oz),gap=zombie.radius+other.radius+.15;
                  if(separation<gap){const push=(gap-separation)/gap;sx+=(separation>.001?ox/separation:(zombie.id<other.id?-1:1))*push;sz+=separation>.001?oz/separation*push:0;}
                }
                let vx=tx/n+sx*1.7,vz=tz/n+sz*1.7;const length=Math.max(1,Math.hypot(vx,vz));
                const speed=alarm&&zombie.alarmResponder?4.5:zombie.hideSearch?1.9:zombie.retreating?1.05:(zombie.chaseSpeed??MOTION.walkSpeed*COMBAT.zombieSpeedMultiplier)*(zombie.region==='train'?TRAIN_CHASE_MULTIPLIER:1);
                move(zombie,vx/length*speed*dt,vz/length*speed*dt);zombie.angle=Math.atan2(tx,tz);
              }
              const distance=Math.hypot(zombie.x-x,zombie.z-z);zombie.distance+=distance;zombie.speed=distance/dt;zombie.running=zombie.speed>2.2;zombie.gait+=distance/((zombie.running?MOTION.zombieRunCycle:MOTION.zombieCycle)*zombie.scale);zombie.moving=distance>.0001;
              const beat=Math.floor(zombie.gait*2);if(zombie.moving&&zombie.grounded&&beat!==zombie.beat){zombie.beat=beat;emit('zombie-step',undefined,{id:zombie.id,x:zombie.x,z:zombie.z,phase:zombie.searchSound??'chase'});}
            }
          }
        }
      }
    }
    if(contactDeath(zombie))break;
    }
  }
  return{reset,respawn,startAt,startStage,startChapter:()=>chapter?.start(),setDifficulty:(value,alternate=false)=>{runDifficulty=value;alternateRelease=alternate;},
    get chapter(){return chapter?.state??null;},get chapterDebug(){return !!chapter?.debug;},
    get zoneDebug(){return chapter?.zoneDebug()??[];},get threat(){return chapter?.state.threat??0;},
    emitNoise:event=>chapter?.emitNoise(event),canSee:z=>!!chapter?.visible(z,player),get journals(){return chapter?.journals??[];},get record(){return chapter?.record()??null;},
    grabKey:code=>chapter?.grabKey(code),selectTool:index=>chapter?.toolKey(index),useTool:phase=>chapter?.toolUse(phase),dropTool:()=>chapter?.drop(),cancelTool:()=>chapter?.cancelTool(),support,
    canRenderZombie:z=>!chapter||z.hp<=0||chapter.enabled(z),get alarm(){return alarm?{number:alarm.number,elapsed:alarm.elapsed,stage:alarm.lunge?'overrun':alarm.elapsed<1?'bell':'horde'}:chapter?.state.exitAlarm??null;},isZombieActive:activeZombie,get section(){return section(player);},advanceDeath,get death(){return death&&{...death};},get checkpoint(){return{active:!!checkpoint,pending:!!pendingCheckpoint,respawns,id:checkpoint?.id??null,position:checkpoint?{x:checkpoint.player.x,y:checkpoint.player.y,z:checkpoint.player.z}:null};},jump,attack,interact,craft,useItem,discardItem,searchCorpse,toggleFlashlight,toggleCrouch,update,drainEvents:()=>events.splice(0),get noticeRead(){return noticeRead;},get corpseSearchable(){return false;},get corpseSearched(){return corpseSearched;},get escaped(){return escaped;},get inventory(){return {...inventory};},get searched(){return [...searched];},get hallPower(){return hallPower;},get tapUses(){return tapUses;},get area(){return chapter?.state.stage>=4?chapter.title:stationAreaAt(player.x,player.z);},get player(){return player;},get zombie(){return zombie;},get zombies(){return zombies;},get drinks(){return drinks;},get vendingCooldown(){return vendingCooldown;},
    get doorsLocked(){return doorsLocked.size>0;},isDoorLocked:x=>doorsLocked.has(x),
    get doorStates(){return LEVEL.doors.map(x=>({x,locked:doorsLocked.has(x),progress:opening?.x===x?Math.min(1,opening.elapsed/PRY_DURATION):doorsLocked.has(x)?0:1}));},
    get opening(){return opening&&{x:opening.x,progress:Math.min(1,opening.elapsed/PRY_DURATION)};},
    setDoorsLocked(value){doorsLocked=new Set([...(value?LEVEL.doors:[-12,0]),...[...doorsLocked].filter(id=>typeof id==='string')]);opening=null;player.prying=false;invalidatePaths();},
    get ending(){return ending?endingFrame(ending.elapsed,ending.start):null;},
    get stationProgress(){return{visitedB1,stationEscaped,hasCard:!!inventory.transitCard,ticketGate:{open:!doorsLocked.has('ticket-gate'),progress:gateMotion?Math.min(1,gateMotion.elapsed/TICKET_GATE.duration):doorsLocked.has('ticket-gate')?0:1},exitOne:{open:!doorsLocked.has('exit-one'),progress:ending?Math.min(1,ending.elapsed/EXIT_ONE.duration):exitMotion?Math.min(1,exitMotion.elapsed/EXIT_ONE.duration):doorsLocked.has('exit-one')?0:1}};},
    get chasing(){return !ending&&player.hp>0&&!tutorialFlow?.blocking&&zombies.some(z=>activeZombie(z)&&z.hp>0&&!z.corpseRemoved&&z.tutorialActive!==false&&z.hasSeenPlayer&&!z.retreating&&!z.leap&&!(z.stunLeft>0));},get tutorial(){return tutorialFlow?.snapshot??null;},get trainPower(){return tutorialFlow?.trainPower??true;},get crowbarLocation(){return crowbarLocation;},advanceDialogue:()=>tutorialFlow?.advance(),
    get interactionHint(){
      if(ending||alarm||chapter?.state.grab||chapter?.state.runEnded)return '';
      if(player.hidden)return 'E  밖으로 나오기';
      if(tutorialFlow){
        if(tutorialFlow.blocking)return '';
        if(opening)return '';
        if(nearNotice())return 'E  비상 안내문 읽기';
        if(nearFlashlight())return 'E  의자 밑 살펴보기';
        if(nearTrainSwitch())return `E  객실 조명 ${tutorialFlow.trainPower?'끄기':'켜기'}`;
        if(nearCrowbar())return 'E  의자 밑 살펴보기';
        const chapterHint=chapter?.hint();if(chapterHint)return chapterHint;
        const door=nearDoor();if(door===12&&inventory.crowbar&&doorsLocked.has(12))return 'E  열차 문 열기';
        if(player.z>TRAIN.rear&&!exteriorSection(player))return '';
      }
      if(opening)return `빠루로 문을 벌리는 중… ${Math.floor(opening.elapsed/PRY_DURATION*100)}%`;
      if(!player.grounded||player.jumpPrep>0||player.attack>0)return '';
      if(stationEscaped&&player.surface==='exit-outside')return '1번 출구 · 지상 탈출 완료';
      if(nearTicket())return gateMotion?'개찰구가 열리는 중…':doorsLocked.has('ticket-gate')?inventory.transitCard?'E  교통카드 태그':'E  개찰구 확인 · 교통카드 필요':'인증 완료 · 통과 가능';
      if(chapter&&!chapter.state.release&&(nearFinalExit()||atExitSummit(player)))return '1번 출구 잠김 · 복도 해제함 A / 약국 레버 B';
      if(nearFinalExit())return exitMotion?'1번 출구가 열리는 중…':doorsLocked.has('exit-one')?'E  1번 최종 출구 열기':stationEscaped?'지상 탈출 완료':'열린 1번 출구로 이동';
      const blocked=nearBlockedExit();if(blocked)return `E  ${blocked}번 출구 · 봉쇄 확인`;
      if(nearNotice())return 'E  비상 하차 안내문 줍기';
      if(nearCorpse()&&nearDoor()===undefined)return '';
      if(nearCrowbar())return 'E  좌측 상단 두 번째 의자 수색하기';
      const supply=nearSupply();if(supply)return supply.kind==='hide'?'E  보관함 안에 숨기':searched.has(supply.id)?'교통카드 확보 완료':'E  교통카드 챙기기';
      const x=nearDoor();return x===undefined?'':!doorsLocked.has(x)?'열린 출입문 · W / S로 통과':x!==12?'E  막힌 출입문 확인':'E  3번 출입문 열기';
    },
    get time(){return time;},get hits(){return hits;},get reachedExit(){return reachedExit;},
    get objective(){
      if(ending)return ending.complete?'1번 출구로 지상 탈출 완료':'드디어 탈출했다…';
      if(chapter?.state.stage>1)return chapter.objective();
      if(tutorialFlow&&!escaped)return ({notice:'비상 안내문을 확인하자',flashlight:'의자 아래에서 후레쉬를 찾자',explore:'다음 칸을 둘러보자',encounter:'일단 도망치자',flee:'첫 번째 칸으로 도망치자',lights:'객차 끝의 조명 스위치와 후레쉬를 끄자',hide:'불빛을 끄고 조용히 기다리자',relight:'후레쉬를 다시 켜 보자','return-third':'세 번째 칸으로 돌아가자','search-tool':'의자 아래를 잘 찾아보자.','open-door':'열차 문을 열어보자'})[tutorialFlow.phase];
      if(stationEscaped)return '1번 출구로 지상 탈출 완료';
      if(visitedB1||reachedExit&&!doorsLocked.has('ticket-gate'))return '상가 통로를 지나 서쪽의 1번 출구로 이동하세요';
      if(reachedExit)return inventory.transitCard?'교통카드를 개찰구에 태그하세요':'B1 유실물함에서 교통카드를 찾으세요';
      return !noticeRead?'비상 하차 안내문을 확인하세요':!inventory.crowbar?'의자 아래의 쇠지렛대를 찾으세요':!tutorial&&zombie.hp>0?'멈춰버린 등교길':!escaped?'3번 출입문으로 탈출하세요':visitedPlatform?'오른쪽 끝의 상행 에스컬레이터로 이동하세요':'열린 문으로 승강장에 내리세요';
    }};
}
