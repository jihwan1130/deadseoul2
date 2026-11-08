/* Three-dimensional gameplay coordinates: x along train, y up, z towards camera.
 * Shared by collision, navigation and the actual meshes in game-3d.mjs. */
import {MOTION} from './character-motion.mjs';
import {ZOMBIE_TYPES,STATION_ZOMBIES} from './zombie-types.mjs';
import {ITEMS,RECIPES,recipeReady} from './survival-items.mjs';
import {CONCOURSE,HALL_SOLIDS,INTERACTABLES,stationAreaAt} from './station-content.mjs';
export {ITEMS,RECIPES} from './survival-items.mjs';
export {CONCOURSE,INTERACTABLES} from './station-content.mjs';
export const TRAIN = Object.freeze({width:36,depth:6.6,halfWidth:18,halfDepth:3.3,rear:-3.35,front:3.35,floor:.3});
export const STATION_SHIFT=-1.65;
export const stationZ=z=>z+STATION_SHIFT;
export const CROWBAR=Object.freeze({x:-6,z:-2.76,reach:2.4,damage:25,duration:.64,cooldown:.78,lengthScale:1.12,gripFromEnd:.1});
export const COMBAT=Object.freeze({unarmedDamage:5,unarmedKnockback:.05,crowbarKnockback:.2,knockbackScale:10.5,zombieDamage:10,zombieSpeedMultiplier:1.5});
export const NOTICE=Object.freeze({x:-17,z:.2,title:'[지하철 비상 하차 안내문]',text:'지하철이 비상정거하여 문이 열리지 않을 시, 의자 아래의 쇠지렛대를 이용하여 지하철의 문을 열어야 합니다.'});
export const PRY_DURATION=2.8;
export const VENDING=Object.freeze({x:5,z:stationZ(-9.7),reach:1.65,cooldown:.9,maxDrops:8});
export const DRINKS=Object.freeze({cola:{name:'콜라',restore:10},water:{name:'물',restore:15}});
export const SURVIVAL=Object.freeze({maxThirst:100,drain:.12,runDrain:.22,crouchSpeed:.85,crouchCycle:.65,sightDot:Math.cos(Math.PI/3),searchTime:4});
const doorLocked=(locks,x)=>locks instanceof Set?locks.has(x):locks;
const wallIntervals=[[-18,-12.95],[-11.05,-.95],[.95,11.05],[12.95,18]];
export const LEVEL = {
  doors: [-12, 0, 12],
  floors: [
    {id:'train',x:-18,z:-3.3,w:36,d:6.6,y:.3},
    {id:'platform',x:-22,z:stationZ(-10.2),w:44,d:8.25,y:.3},
    ...[-12,0,12].map(x=>({id:'door',x:x-.95,z:stationZ(-2.15),w:1.9,d:.65,y:.3})),
    {id:'stairs',x:-1.8,z:stationZ(-14.2),w:3.6,d:5,y:.3,rise:2.5},
    {id:'landing',x:-2,z:stationZ(-15.6),w:4,d:1.4,y:2.8},
    {id:'concourse',...CONCOURSE}
  ],
  solids: [],
  seats: [],
  columns: [-16,-7,7,16].map(x=>({x,z:stationZ(-5.8),w:.75,d:.75})),
  poles: [-15,-9,-3,3,9,15].flatMap(x=>[-1.75,1.75].map(z=>({x,z}))),
};
const rect=(id,x,z,w,d,top,bottom=.3)=>({id,x,z,w,d,top,bottom});
// Each door keeps its collider until the crowbar opening animation completes.
for(const [a,b] of wallIntervals)LEVEL.solids.push(rect('train-wall',(a+b)/2,TRAIN.rear,b-a,.16,3.35));
for(const x of LEVEL.doors)LEVEL.solids.push(rect('locked-door',x,TRAIN.rear,1.9,.19,3.35));
LEVEL.solids.push(rect('train-front',0,TRAIN.front,36,.15,Infinity),rect('train-end',-18,0,.15,6.7,3.35),rect('train-end',18,0,.15,6.7,3.35));
for(const [a,b] of wallIntervals)for(const side of [-1,1]){
  const x=(a+b)/2,seat={id:side<0?'train-seat':'blocked-seat',x,z:side*2.76,w:b-a-.7,d:.7,top:.86,bottom:.3};
  LEVEL.seats.push(seat);LEVEL.solids.push({...seat,top:side>0?Infinity:.86});
  if(side<0)LEVEL.solids.push(rect('seat-back',x,seat.z-.27,seat.w,.13,1.45));
}
for(const c of LEVEL.columns)LEVEL.solids.push(rect('column',c.x,c.z,c.w,c.d,3.8));
for(const p of LEVEL.poles)LEVEL.solids.push(rect('pole',p.x,p.z,.07,.07,3.15));
for(const x of [-17,-11,11,17]){
  const seat=rect('station-seat',x,stationZ(-9.35),3,.65,.87);LEVEL.seats.push(seat);LEVEL.solids.push(seat);
  LEVEL.solids.push(rect('seat-back',x,seat.z-.27,seat.w,.13,1.45));
}
LEVEL.solids.push(rect('vending',5,stationZ(-9.7),1.1,.85,2.3));
for(const x of [-2.15,2.15])LEVEL.solids.push(rect('stair-rail',x,stationZ(-12.2),.25,5.3,Infinity));
for(const [x,w] of [[-13.25,17.5],[13.25,17.5]])LEVEL.solids.push(rect('back-wall',x,stationZ(-10.3),w,.22,4));
LEVEL.solids.push(...HALL_SOLIDS);
for(const p of INTERACTABLES)LEVEL.solids.push(rect('supply-'+p.id,p.x,p.z,p.w,p.d,p.y+(p.kind==='luggage'?.42:p.kind==='crate'?.8:1.9),p.y));

const within=(r,x,z,pad=0)=>x>=r.x-pad&&x<=r.x+r.w+pad&&z>=r.z-pad&&z<=r.z+r.d+pad;
const inSolid=(r,x,z,radius)=>x>r.x-r.w/2-radius&&x<r.x+r.w/2+radius&&z>r.z-r.d/2-radius&&z<r.z+r.d/2+radius;
export function floorAt(x,z,maxY=Infinity){
  let best=null;
  for(const f of LEVEL.floors)if(within(f,x,z)){
    const y=f.y+(f.rise?Math.max(0,Math.min(1,(f.z+f.d-z)/f.d))*f.rise:0);
    if(y<=maxY+.0001&&(!best||y>best.y))best={id:f.id,y};
  }
  for(const s of LEVEL.seats)if(s.id!=='blocked-seat'&&inSolid(s,x,z,0)&&s.top<=maxY+.0001&&(!best||s.top>best.y))best={id:s.id,y:s.top};
  return best;
}
export function canOccupy(a,x,z,doorsLocked=true){
  const r=a.radius??.23;
  for(const [px,pz] of [[x,z],[x-r,z],[x+r,z],[x,z-r],[x,z+r]])
    if(!LEVEL.floors.some(f=>within(f,px,pz)))return false;
  for(const s of LEVEL.solids){if(s.id==='locked-door'&&!doorLocked(doorsLocked,s.x))continue;if(inSolid(s,x,z,r)&&a.y<s.top-.075&&a.y+(a.bodyHeight??1.8)>s.bottom+.05)return false;}
  const floor=floorAt(x,z);
  return !a.grounded||!floor||floor.y<=a.y+.15;
}
export function moveActor(a,dx,dz,doorsLocked=true){
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.055));
  for(let i=0;i<steps;i++){
    if(canOccupy(a,a.x+dx/steps,a.z,doorsLocked))a.x+=dx/steps;
    if(canOccupy(a,a.x,a.z+dz/steps,doorsLocked))a.z+=dz/steps;
    if(a.grounded){
      const floor=floorAt(a.x,a.z,a.y+.15);
      if(floor&&a.y-floor.y<.16){a.y=floor.y;a.surface=floor.id;}
      else a.grounded=false;
    }
  }
}
function body(x,z,angle){return{x,z,y:.3,vy:0,angle,hp:100,grounded:true,surface:'train',radius:.23,attack:0,cooldown:0,hurt:0,distance:0,gait:0,speed:0,moving:false,running:false,hit:false,deadAge:0,corpseRemoved:false,alerted:false,jumpPrep:0,landing:0,hitAge:10,hitDirX:0,hitDirZ:0,knockX:0,knockZ:0};}
function vertical(a,dt){
  if(a.grounded)return;
  const previous=a.y;a.y+=a.vy*dt-7.75*dt*dt;a.vy-=15.5*dt;
  const ground=floorAt(a.x,a.z,previous+.025);
  if(a.vy<=0&&ground&&a.y<=ground.y){a.y=ground.y;a.vy=0;a.grounded=true;a.surface=ground.id;a.landing=MOTION.landing;}
}

export function clearLine(a,b,doorsLocked=true){
  const dx=b.x-a.x,dz=b.z-a.z,chest=Math.min(a.y,b.y)+1.15;
  for(const s of LEVEL.solids){
    if((s.id==='locked-door'&&!doorLocked(doorsLocked,s.x))||chest>=s.top||chest<=s.bottom)continue;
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
const GRID=.5,MIN_X=-51.5,MIN_Z=-45,WIDTH=207,DEPTH=98;
const navigation=new Map();
function navigationNodes(doorsLocked){
  const key=doorsLocked instanceof Set?[...doorsLocked].sort((a,b)=>a-b).join(','):String(doorsLocked);
  if(navigation.has(key))return navigation.get(key);
  const walkable=new Set();
  for(let iz=0;iz<DEPTH;iz++)for(let ix=0;ix<WIDTH;ix++){
    const x=MIN_X+ix*GRID,z=MIN_Z+iz*GRID,f=floorAt(x,z);
    if(f&&canOccupy({y:f.y,radius:.25,grounded:true},x,z,doorsLocked))walkable.add(iz*WIDTH+ix);
  }
  navigation.set(key,walkable);return walkable;
}
function nearestNode(a,walkable){
  let best=-1,d=Infinity;
  for(const n of walkable){const x=MIN_X+(n%WIDTH)*GRID,z=MIN_Z+Math.floor(n/WIDTH)*GRID,s=(x-a.x)**2+(z-a.z)**2;if(s<d){d=s;best=n;}}
  return best;
}
function findPath(from,to,doorsLocked){
  const walkable=navigationNodes(doorsLocked);
  const start=nearestNode(from,walkable),end=nearestNode(to,walkable),queue=[start],parents=new Map([[start,-1]]);
  for(let i=0;i<queue.length;i++){
    const n=queue[i];if(n===end)break;
    for(const next of [n-1,n+1,n-WIDTH,n+WIDTH]){
      if((Math.abs(next-n)===1&&Math.floor(next/WIDTH)!==Math.floor(n/WIDTH))||!walkable.has(next)||parents.has(next))continue;
      parents.set(next,n);queue.push(next);
    }
  }
  if(!parents.has(end))return[];
  const path=[];for(let n=end;n!==start;n=parents.get(n))path.push({x:MIN_X+(n%WIDTH)*GRID,z:MIN_Z+Math.floor(n/WIDTH)*GRID});
  return path.reverse();
}

export function createSimulation({doorsLocked:initialLocked=true,stationZombies=true}={}){
  let player,zombie,zombies,time,hits,events,visitedPlatform,reachedExit,doorsLocked,opening,drinks,dispensed,vendingCooldown,inventory,searched,tapUses,hallPower,noticeRead,corpseSearched,escaped;
  const move=(a,dx,dz)=>moveActor(a,dx,dz,doorsLocked);
  const emit=(type,text,extra={})=>events.push({type,text,...extra});
  const invalidatePaths=()=>{for(const z of zombies){z.path=[];z.pathTimer=0;}};
  function spawnZombie(type,x,z,id,region){
    const style=ZOMBIE_TYPES[type],a=body(x,z,Math.PI*(id%3)/2);
    return Object.assign(a,{id,type,region,scale:style.scale,bodyHeight:1.8*style.scale,radius:.23*Math.min(1,style.scale),
      surface:region==='station'?'platform':'train',path:[],pathTimer:id*.07,gait:id*.17,hitBySwing:-1});
  }
  function reset(){
    player=body(-15.475,-1.65,Math.PI/2);player.weapon=null;player.armor=null;player.defense=0;player.flashlightOn=true;player.prying=false;player.swingId=0;
    player.thirst=SURVIVAL.maxThirst;player.crouching=false;player.noiseTime=0;
    player.hunger=100;inventory={};searched=new Set();tapUses=0;hallPower=true;
    zombie=spawnZombie('student',12,-1.35,0,'train');zombie.angle=-Math.PI/2;
    zombies=[zombie,...(stationZombies?STATION_ZOMBIES.map((s,i)=>spawnZombie(s.type,s.x,s.z,i+1,'station')):[])];
    doorsLocked=new Set(initialLocked?LEVEL.doors:[]);opening=null;
    time=0;hits=0;events=[];visitedPlatform=false;reachedExit=false;drinks=[];dispensed=0;vendingCooldown=0;noticeRead=false;corpseSearched=false;escaped=false;
  }
  reset();
  function nearDoor(){return LEVEL.doors.find(x=>Math.abs(player.x-x)<1.25&&Math.abs(player.z-TRAIN.rear)<1.5);}
  const nearCrowbar=()=>!inventory.crowbar&&Math.hypot(player.x-CROWBAR.x,player.z-CROWBAR.z)<1.65&&Math.abs(player.y-TRAIN.floor)<.25;
  const nearNotice=()=>!noticeRead&&Math.hypot(player.x-NOTICE.x,player.z-NOTICE.z)<1.5&&Math.abs(player.y-TRAIN.floor)<.25;
  const nearCorpse=()=>zombie.hp<=0&&!corpseSearched&&Math.hypot(player.x-zombie.x,player.z-zombie.z)<2&&Math.abs(player.y-zombie.y)<.5;
  const nearVending=()=>Math.hypot(player.x-VENDING.x,player.z-VENDING.z)<VENDING.reach&&player.z>VENDING.z+.425&&Math.abs(player.y-TRAIN.floor)<.25&&clearLine(player,{x:VENDING.x,z:VENDING.z+.6,y:TRAIN.floor},doorsLocked);
  const nearDrink=()=>drinks.filter(d=>d.settled&&Math.hypot(player.x-d.x,player.z-d.z)<1.1&&Math.abs(player.y-TRAIN.floor)<.25&&clearLine(player,d,doorsLocked)).sort((a,b)=>Math.hypot(player.x-a.x,player.z-a.z)-Math.hypot(player.x-b.x,player.z-b.z))[0];
  const nearSupply=()=>INTERACTABLES.filter(p=>Math.abs(player.y-p.y)<.3&&player.z>=p.z+p.d/2&&Math.hypot(player.x-p.x,player.z-p.z)<Math.max(1.7,p.w/2+.85)&&clearLine(player,{x:p.x,z:p.z+p.d/2+.3,y:p.y},doorsLocked)).sort((a,b)=>Math.hypot(player.x-a.x,player.z-a.z)-Math.hypot(player.x-b.x,player.z-b.z))[0];
  const addItems=loot=>{for(const [id,n] of Object.entries(loot))inventory[id]=(inventory[id]??0)+n;};
  function craft(id){
    const recipe=RECIPES.find(r=>r.id===id);
    if(player.hp<=0||player.prying||player.attack>0||!player.grounded||player.jumpPrep>0||!recipe||!recipeReady(recipe,inventory))return false;
    for(const [item,n] of Object.entries(recipe.ingredients))inventory[item]-=n;
    addItems({[id]:1});emit('craft',`${recipe.name} 제작 완료. 가방에서 ${ITEMS[id].kind==='weapon'?'장착':'사용'}할 수 있다.`);return true;
  }
  function useItem(id){
    const item=ITEMS[id];if(!item||!inventory[id]||player.hp<=0||player.prying||player.attack>0||!player.grounded||player.jumpPrep>0)return false;
    if(item.kind==='weapon'){player.weapon=id;emit('equip',`${item.name} 장착 · Q 공격`);return true;}
    if(item.kind==='armor'){player.armor=id;player.defense=item.defense;emit('equip',`${item.name} 착용 · 방어력 +${item.defense}`);return true;}
    if(item.kind==='material')return false;
    const stats=['hp','hunger','thirst'];
    if(!stats.some(stat=>(item[stat]??0)>0&&player[stat]<100)){emit('message','지금은 사용할 필요가 없다. 가방에 보관하자.');return false;}
    for(const stat of stats)if(item[stat])player[stat]=Math.max(0,Math.min(100,player[stat]+item[stat]));
    inventory[id]--;emit('consume',`${item.name} 사용 · ${item.description}`);return true;
  }
  function interact(){
    if(player.hp<=0||!player.grounded||player.jumpPrep>0||player.attack>0||opening)return false;
    if(nearNotice()){noticeRead=true;emit('notice',NOTICE.text,{title:NOTICE.title});return true;}
    if(nearCorpse()&&nearDoor()===undefined)return searchCorpse();
    const supply=nearSupply();
    if(supply){
      if(supply.kind==='sign'){emit('message',supply.text);return true;}
      if(supply.kind==='switch'){emit('message','비상 전원으로 조명이 유지되고 있다.');return true;}
      if(supply.kind==='tap'){
        if(tapUses>=supply.uses){emit('message','비상 저수통이 비었다.');return true;}
        tapUses++;addItems(supply.loot);emit('loot',`${supply.text} (${supply.uses-tapUses}회 남음)`);return true;
      }
      if(searched.has(supply.id)){emit('message',`${supply.name} · 이미 수색했다.`);return true;}
      searched.add(supply.id);addItems(supply.loot);player.noiseTime=.5;
      emit('loot',`${supply.name}: ${Object.entries(supply.loot).map(([id,n])=>`${ITEMS[id].name} ×${n}`).join(', ')} 확보 · Tab 가방`);return true;
    }
    const drink=nearDrink();
    if(drink){
      if(player.thirst>=SURVIVAL.maxThirst){emit('message','아직 목마르지 않다. 음료는 여기에 두자.');return true;}
      const previous=player.thirst;player.thirst=Math.min(SURVIVAL.maxThirst,player.thirst+DRINKS[drink.type].restore);
      drinks.splice(drinks.indexOf(drink),1);emit('drink',`${DRINKS[drink.type].name}을 마셨다. 수분 +${Math.round((player.thirst-previous)*10)/10}`,{drinkType:drink.type});return true;
    }
    if(nearVending()){
      if(vendingCooldown>0){emit('message','음료가 나오는 중이다…');return true;}
      if(drinks.length>=VENDING.maxDrops){emit('message','바닥의 음료를 먼저 마시자.');return true;}
      const type=dispensed%2===0?'cola':'water',id=++dispensed;
      drinks.push({id,type,x:VENDING.x+(id%3-1)*.16,y:.74,z:VENDING.z+.58,vy:0,vz:.9,age:0,bounces:0,settled:false,rotation:0});
      vendingCooldown=VENDING.cooldown;player.noiseTime=.8;
      emit('vend',`${DRINKS[type].name}이 나왔다. 바닥에 떨어지면 E로 마시기 · 수분 +${DRINKS[type].restore}`);return true;
    }
    if(nearCrowbar()){
      inventory.crowbar=1;player.weapon='crowbar';emit('pickup','두 번째 의자 아래에서 쇠지렛대를 찾았다. Q로 감염자를 제압하자.');return true;
    }
    const x=nearDoor();if(x===undefined)return false;
    if(!doorsLocked.has(x)){emit('message','열린 문이다. 승강장으로 나갈 수 있다.');return true;}
    if(x!==12){emit('message','무너진 잔해 때문에 나갈 수 없을 것 같다');return true;}
    if(zombie.hp>0){emit('message','근처에 좀비가 있어 사용할 수 없습니다.');return true;}
    if(!inventory.crowbar){emit('message','출입문이 잠겨 있다. 좌측 상단 두 번째 의자 아래의 쇠지렛대가 필요하다.');return true;}
    player.weapon='crowbar';
    const side=player.z>TRAIN.rear?1:-1,targetZ=TRAIN.rear+side*.72;
    if(Math.abs(player.y-TRAIN.floor)>.2||!canOccupy(player,x,targetZ,doorsLocked)){emit('message','문 중앙의 바닥으로 내려와 쇠지렛대를 끼우자.');return true;}
    player.x=x;player.z=targetZ;player.angle=side>0?Math.PI:0;player.knockX=player.knockZ=0;
    player.prying=true;opening={x,elapsed:0,beat:0};player.noiseTime=PRY_DURATION;
    emit('pry-start','쇠지렛대를 문틈에 끼웠다. 힘을 주어 벌리는 중…');return true;
  }
  function searchCorpse(){
    if(player.hp<=0||!nearCorpse())return false;
    corpseSearched=true;addItems({leatherJacket:1});emit('loot','찢어진 가죽자켓을 획득했다. 가방에서 착용할 수 있다.');return true;
  }
  function discardItem(id){
    if(!inventory[id]||player.hp<=0)return false;
    inventory[id]--;if(player.weapon===id&&!inventory[id])player.weapon=null;
    if(player.armor===id&&!inventory[id]){player.armor=null;player.defense=0;}
    emit('discard',`${ITEMS[id].name} 1개를 버렸다.`);return true;
  }
  function toggleFlashlight(){
    if(player.hp<=0)return false;
    player.flashlightOn=!player.flashlightOn;emit('message',`후레쉬 ${player.flashlightOn?'켜짐':'꺼짐'}`);return true;
  }
  function jump(){if(player.prying||player.crouching||!player.grounded||player.jumpPrep>0||player.landing>0||player.attack>0||player.hp<=0)return false;player.jumpPrep=MOTION.preparation;player.noiseTime=.9;emit('jump');return true;}
  function attack(){if(player.prying||!player.grounded||player.jumpPrep>0||player.attack>0||player.cooldown>0||player.hp<=0)return false;const weapon=ITEMS[player.weapon];player.attack=weapon?.duration??.48;player.cooldown=weapon?.cooldown??.6;player.hit=false;player.swingId++;player.noiseTime=.9;emit(player.weapon?'crowbar-swing':'swing');return true;}
  function recoil(a,dx,dz,strength=.2){a.hitAge=0;a.hitDirX=dx;a.hitDirZ=dz;a.knockX=dx*COMBAT.knockbackScale*strength;a.knockZ=dz*COMBAT.knockbackScale*strength;}
  function update(dt,keys,bagOpen=false){
    dt=Math.min(dt,.05);time+=dt;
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
      a.hurt=Math.max(0,a.hurt-dt);a.cooldown=Math.max(0,a.cooldown-dt);a.attack=Math.max(0,a.attack-dt);
      a.moving=false;a.speed=0;a.hitAge+=dt;a.landing=Math.max(0,a.landing-dt);
      if(a.hp>0){
        const wasGrounded=a.grounded;
        if(a.jumpPrep>0){a.jumpPrep=Math.max(0,a.jumpPrep-dt);if(a.jumpPrep<1e-7){a.jumpPrep=0;a.grounded=false;a.vy=5.8;}}
        vertical(a,dt);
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
        emit('door-open','끼이익… 출입문이 열렸다. 승강장으로 나가자.');
      }
    }
    let dx=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
    let dz=Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'));
    player.crouching=keys.has('KeyC')&&player.grounded&&player.jumpPrep===0&&!player.prying&&player.attack===0;
    player.bodyHeight=player.crouching?1.3:1.8;
    player.running=!player.crouching&&(keys.has('ShiftLeft')||keys.has('ShiftRight'));
    if(bagOpen||player.attack>0||player.prying){dx=0;dz=0;}
    if(dx||dz){
      const n=Math.hypot(dx,dz),x=player.x,z=player.z,speed=(player.crouching?SURVIVAL.crouchSpeed:player.running?MOTION.runSpeed:MOTION.walkSpeed)*(player.jumpPrep>0?.35:1)*(player.landing>0?.65:1);
      player.angle=Math.atan2(dx,dz);move(player,dx/n*speed*dt,dz/n*speed*dt);
      const distance=Math.hypot(player.x-x,player.z-z);player.moving=distance>.0001;player.distance+=distance;
      player.speed=distance/dt;if(player.grounded)player.gait+=distance/(player.running?MOTION.runCycle:MOTION.walkCycle*(player.crouching?SURVIVAL.crouchCycle:1));
      const beat=Math.floor(player.gait*2);if(player.grounded&&beat!==player.beat){player.beat=beat;emit(player.crouching?'quiet-step':'step');}
    }
    player.thirst=Math.max(0,player.thirst-dt*(player.running&&player.moving?SURVIVAL.runDrain:SURVIVAL.drain));
    player.hunger=Math.max(0,player.hunger-dt*(player.running&&player.moving?.1:.05));
    if(player.z<stationZ(-2.2)&&!visitedPlatform){visitedPlatform=true;emit('message','넓은 승강장 곳곳에 감염자들이 있다. 빠루로 거리를 유지하며 중앙 계단으로 이동하자.');}
    if(player.z<stationZ(-14.35)&&!reachedExit){reachedExit=true;emit('message','대합실 도착. 서쪽 편의점에서 식량을, 동쪽 정비 창고에서 제작 재료를 확보하자.');}
    for(const zombie of zombies){
    const zx=player.x-zombie.x,zz=player.z-zombie.z,d=Math.hypot(zx,zz),height=Math.abs(player.y-zombie.y);
    const unobstructed=d<11&&clearLine(player,zombie,doorsLocked);
    if(zombie.hp>0){
      const inFront=(zx*Math.sin(zombie.angle)+zz*Math.cos(zombie.angle))/Math.max(d,.001)>=SURVIVAL.sightDot;
      const detected=unobstructed&&(zombie.region==='train'||visitedPlatform)&&(!player.crouching||inFront||player.noiseTime>0);
      if(detected){zombie.alerted=true;zombie.lastKnown={x:player.x,z:player.z};zombie.searchLeft=SURVIVAL.searchTime;}
      else if(zombie.alerted){
        zombie.searchLeft=(zombie.searchLeft??SURVIVAL.searchTime)-dt;
        if(zombie.searchLeft<=0){zombie.alerted=false;zombie.path=[];zombie.pathTimer=0;}
      }
      const pursuitTarget=detected?player:zombie.lastKnown;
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
        if(zombie.attack>.25&&zombie.attack<.43&&!zombie.hit){
          zombie.hit=true;
          if(d<1.1&&height<.72&&player.hurt<=0&&unobstructed){const damage=COMBAT.zombieDamage*(1-player.defense/100);player.hp=Math.max(0,player.hp-damage);player.hurt=.9;recoil(player,zx/Math.max(d,.01),zz/Math.max(d,.01));opening=null;player.prying=false;emit('hurt',`감염자에게 ${damage} 피해를 입었다.`);}
        }
        if(zombie.attack===0&&zombie.hurt<=0&&zombie.alerted){
          if(d<.92&&height<.72&&zombie.cooldown<=0&&unobstructed){zombie.attack=.78;zombie.cooldown=1.6;zombie.hit=false;}
          else if(pursuitTarget&&Math.hypot(pursuitTarget.x-zombie.x,pursuitTarget.z-zombie.z)>.3){
            zombie.pathTimer-=dt;
            if(zombie.pathTimer<=0){zombie.path=findPath(zombie,pursuitTarget,doorsLocked);zombie.pathTimer=.65+zombie.id*.015;}
            while(zombie.path.length&&Math.hypot(zombie.path[0].x-zombie.x,zombie.path[0].z-zombie.z)<.18)zombie.path.shift();
            const target=zombie.path[0]||(Math.hypot(pursuitTarget.x-zombie.x,pursuitTarget.z-zombie.z)<1.5?pursuitTarget:null);
            if(target){
              const x=zombie.x,z=zombie.z,tx=target.x-x,tz=target.z-z,n=Math.hypot(tx,tz);
              if(n>.01){
                // Personal space stops the crowd collapsing into one body.
                let sx=0,sz=0;
                for(const other of zombies){if(other===zombie||other.hp<=0||Math.abs(other.y-zombie.y)>.5)continue;
                  const ox=x-other.x,oz=z-other.z,separation=Math.hypot(ox,oz),gap=zombie.radius+other.radius+.15;
                  if(separation<gap){const push=(gap-separation)/gap;sx+=(separation>.001?ox/separation:(zombie.id<other.id?-1:1))*push;sz+=separation>.001?oz/separation*push:0;}
                }
                let vx=tx/n+sx*1.7,vz=tz/n+sz*1.7;const length=Math.max(1,Math.hypot(vx,vz));
                move(zombie,vx/length*MOTION.walkSpeed*COMBAT.zombieSpeedMultiplier*dt,vz/length*MOTION.walkSpeed*COMBAT.zombieSpeedMultiplier*dt);zombie.angle=Math.atan2(tx,tz);
              }
              const distance=Math.hypot(zombie.x-x,zombie.z-z);zombie.distance+=distance;zombie.gait+=distance/(MOTION.zombieCycle*zombie.scale);zombie.speed=distance/dt;zombie.moving=distance>.0001;
            }
          }
        }
      }
    }
    }
  }
  return{reset,jump,attack,interact,craft,useItem,discardItem,searchCorpse,toggleFlashlight,update,drainEvents:()=>events.splice(0),get noticeRead(){return noticeRead;},get corpseSearchable(){return nearCorpse()&&nearDoor()===undefined&&!opening&&player.grounded&&player.attack===0&&player.jumpPrep===0;},get corpseSearched(){return corpseSearched;},get escaped(){return escaped;},get inventory(){return {...inventory};},get searched(){return [...searched];},get hallPower(){return hallPower;},get tapUses(){return tapUses;},get area(){return stationAreaAt(player.x,player.z);},get player(){return player;},get zombie(){return zombie;},get zombies(){return zombies;},get drinks(){return drinks;},get vendingCooldown(){return vendingCooldown;},
    get doorsLocked(){return doorsLocked.size>0;},isDoorLocked:x=>doorsLocked.has(x),
    get doorStates(){return LEVEL.doors.map(x=>({x,locked:doorsLocked.has(x),progress:opening?.x===x?Math.min(1,opening.elapsed/PRY_DURATION):doorsLocked.has(x)?0:1}));},
    get opening(){return opening&&{x:opening.x,progress:Math.min(1,opening.elapsed/PRY_DURATION)};},
    setDoorsLocked(value){doorsLocked=new Set(value?LEVEL.doors:[]);opening=null;player.prying=false;invalidatePaths();},
    get interactionHint(){
      if(opening)return `빠루로 문을 벌리는 중… ${Math.floor(opening.elapsed/PRY_DURATION*100)}%`;
      if(!player.grounded||player.jumpPrep>0||player.attack>0)return '';
      if(nearNotice())return 'E  비상 하차 안내문 줍기';
      if(nearCorpse()&&nearDoor()===undefined)return '';
      if(nearCrowbar())return 'E  좌측 상단 두 번째 의자 수색하기';
      const drink=nearDrink();if(drink)return player.thirst>=SURVIVAL.maxThirst?`${DRINKS[drink.type].name} · 수분이 가득 찼다`:`E  ${DRINKS[drink.type].name} 마시기 · 수분 +${DRINKS[drink.type].restore}`;
      if(nearVending())return vendingCooldown>0?'자판기 · 음료가 나오는 중…':`E  자판기 · ${DRINKS[dispensed%2===0?'cola':'water'].name} 꺼내기`;
      const supply=nearSupply();if(supply)return `E  ${supply.name} · ${supply.kind==='sign'?'읽기':supply.kind==='switch'?'조명 전환':supply.kind==='tap'?(tapUses>=supply.uses?'물이 없음':'물 채우기'):searched.has(supply.id)?'수색 완료':'수색하기'}`;
      const x=nearDoor();return x===undefined?'':!doorsLocked.has(x)?'열린 출입문 · W / S로 통과':x!==12?'E  막힌 출입문 확인':'E  3번 출입문 열기';
    },
    get time(){return time;},get hits(){return hits;},get reachedExit(){return reachedExit;},
    get objective(){return !noticeRead?'비상 하차 안내문을 확인하세요':!inventory.crowbar?'의자 아래의 쇠지렛대를 찾으세요':zombie.hp>0?'멈춰버린 등교길':!escaped?'3번 출입문으로 탈출하세요':reachedExit?'역사 안에서 생존 물자를 확보하세요':visitedPlatform?'중앙 계단으로 이동하세요':'열린 문으로 승강장에 내리세요';}};
}
