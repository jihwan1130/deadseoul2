/* Three-dimensional gameplay coordinates: x along train, y up, z towards camera.
 * Shared by collision, navigation and the actual meshes in game-3d.mjs. */
export const LEVEL = {
  doors: [-6, 0, 6],
  floors: [
    {id:'train',x:-12,z:-1.65,w:24,d:3.3,y:.3},
    {id:'platform',x:-16,z:-10.2,w:32,d:8.25,y:.3},
    ...[-6,0,6].map(x=>({id:'door',x:x-.95,z:-2.15,w:1.9,d:.65,y:.3})),
    {id:'stairs',x:-1.8,z:-14.2,w:3.6,d:5,y:.3,rise:2.5},
    {id:'landing',x:-2,z:-15.6,w:4,d:1.4,y:2.8}
  ],
  solids: [],
  seats: [],
  columns: [-10,-3.7,3.7,10].map(x=>({x,z:-5.8,w:.75,d:.75})),
};
const rect=(id,x,z,w,d,top,bottom=.3)=>({id,x,z,w,d,top,bottom});
// Train's back wall has real open doorways. Front wall is a low cutaway sill.
for(const [a,b] of [[-12,-6.95],[-5.05,-.95],[.95,5.05],[6.95,12]])
  LEVEL.solids.push(rect('train-wall',(a+b)/2,-1.7,b-a,.16,3.05));
LEVEL.solids.push(rect('train-front',0,1.7,24,.15,Infinity),rect('train-end',-12,0,.15,3.4,3.05),rect('train-end',12,0,.15,3.4,3.05));
for(const x of [-9.3,-3,3,9.3])for(const side of [-1,1]){
  const seat={id:side<0?'train-seat':'blocked-seat',x,z:side*1.13,w:3,d:.66,top:.86,bottom:.3};
  LEVEL.seats.push(seat);LEVEL.solids.push({...seat,top:side>0?Infinity:.86});
  if(side<0)LEVEL.solids.push(rect('seat-back',x,seat.z-.27,seat.w,.13,1.45));
}
for(const c of LEVEL.columns)LEVEL.solids.push(rect('column',c.x,c.z,c.w,c.d,3.8));
for(const x of [-11,-6.5,7,11.2]){
  const seat=rect('station-seat',x,-9.35,3,.65,.87);LEVEL.seats.push(seat);LEVEL.solids.push(seat);
  LEVEL.solids.push(rect('seat-back',x,seat.z-.27,seat.w,.13,1.45));
}
LEVEL.solids.push(rect('vending',5,-9.7,1.1,.85,2.3));
for(const x of [-2.15,2.15])LEVEL.solids.push(rect('stair-rail',x,-12.2,.25,5.3,Infinity));
for(const [x,w] of [[-10.25,11.5],[10.25,11.5]])LEVEL.solids.push(rect('back-wall',x,-10.3,w,.22,4));
LEVEL.solids.push(rect('landing-wall',0,-15.65,4.2,.2,6));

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
export function canOccupy(a,x,z){
  const r=a.radius??.23;
  for(const [px,pz] of [[x,z],[x-r,z],[x+r,z],[x,z-r],[x,z+r]])
    if(!LEVEL.floors.some(f=>within(f,px,pz)))return false;
  for(const s of LEVEL.solids)if(inSolid(s,x,z,r)&&a.y<s.top-.075&&a.y+1.55>s.bottom+.05)return false;
  const floor=floorAt(x,z);
  return !a.grounded||!floor||floor.y<=a.y+.15;
}
export function moveActor(a,dx,dz){
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.055));
  for(let i=0;i<steps;i++){
    if(canOccupy(a,a.x+dx/steps,a.z))a.x+=dx/steps;
    if(canOccupy(a,a.x,a.z+dz/steps))a.z+=dz/steps;
    if(a.grounded){
      const floor=floorAt(a.x,a.z,a.y+.15);
      if(floor&&a.y-floor.y<.16){a.y=floor.y;a.surface=floor.id;}
      else a.grounded=false;
    }
  }
}
function body(x,z,angle){return{x,z,y:.3,vy:0,angle,hp:100,grounded:true,surface:'train',radius:.23,attack:0,cooldown:0,hurt:0,distance:0,moving:false,running:false,hit:false,deadAge:0,corpseRemoved:false,alerted:false};}
function vertical(a,dt){
  if(a.grounded)return;
  const previous=a.y;a.y+=a.vy*dt-7.75*dt*dt;a.vy-=15.5*dt;
  const ground=floorAt(a.x,a.z,previous+.025);
  if(a.vy<=0&&ground&&a.y<=ground.y){a.y=ground.y;a.vy=0;a.grounded=true;a.surface=ground.id;}
}

// Ground-level navigation uses the same collision geometry as player movement.
const GRID=.5,MIN_X=-15.5,MIN_Z=-15,WIDTH=63,DEPTH=34;
const walkable=new Set();
for(let iz=0;iz<DEPTH;iz++)for(let ix=0;ix<WIDTH;ix++){
  const x=MIN_X+ix*GRID,z=MIN_Z+iz*GRID,f=floorAt(x,z);
  if(f&&canOccupy({y:f.y,radius:.25,grounded:true},x,z))walkable.add(iz*WIDTH+ix);
}
function nearestNode(a){
  let best=-1,d=Infinity;
  for(const n of walkable){const x=MIN_X+(n%WIDTH)*GRID,z=MIN_Z+Math.floor(n/WIDTH)*GRID,s=(x-a.x)**2+(z-a.z)**2;if(s<d){d=s;best=n;}}
  return best;
}
function findPath(from,to){
  const start=nearestNode(from),end=nearestNode(to),queue=[start],parents=new Map([[start,-1]]);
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

export function createSimulation(){
  let player,zombie,time,hits,events,path,pathTimer,visitedPlatform,reachedExit;
  const emit=(type,text)=>events.push({type,text});
  function reset(){
    player=body(-6,.35,Math.PI);zombie=body(8,-5,Math.PI*.5);zombie.surface='platform';
    time=0;hits=0;events=[];path=[];pathTimer=0;visitedPlatform=false;reachedExit=false;
  }
  reset();
  function jump(){if(!player.grounded||player.attack>0||player.hp<=0)return false;player.grounded=false;player.vy=5.8;emit('jump');return true;}
  function attack(){if(!player.grounded||player.attack>0||player.cooldown>0||player.hp<=0)return false;player.attack=.48;player.cooldown=.6;player.hit=false;emit('swing');return true;}
  function update(dt,keys,bagOpen=false){
    dt=Math.min(dt,.05);time+=dt;
    for(const a of [player,zombie]){
      a.hurt=Math.max(0,a.hurt-dt);a.cooldown=Math.max(0,a.cooldown-dt);a.attack=Math.max(0,a.attack-dt);
      a.moving=false;
      if(a.hp>0)vertical(a,dt);else a.deadAge+=dt;
    }
    if(player.hp<=0)return;
    let dx=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
    let dz=Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'));
    player.running=keys.has('ShiftLeft')||keys.has('ShiftRight');
    if(bagOpen||player.attack>0){dx=0;dz=0;}
    if(dx||dz){
      const n=Math.hypot(dx,dz),x=player.x,z=player.z,speed=player.running?5.8:3.1;
      player.angle=Math.atan2(dx,dz);moveActor(player,dx/n*speed*dt,dz/n*speed*dt);
      const distance=Math.hypot(player.x-x,player.z-z);player.moving=distance>.0001;player.distance+=distance;
      const beat=Math.floor(player.distance/.85);if(player.grounded&&beat!==player.beat){player.beat=beat;emit('step');}
    }
    if(player.z< -2.2&&!visitedPlatform){visitedPlatform=true;emit('message','승강장이다. 중앙 계단으로 대합실 입구까지 이동해 보자.');}
    if(player.z< -14.35&&!reachedExit){reachedExit=true;emit('message','대합실 입구에 도착했다. 이번 시제품은 여기까지 탐색할 수 있다.');}
    const zx=player.x-zombie.x,zz=player.z-zombie.z,d=Math.hypot(zx,zz),height=Math.abs(player.y-zombie.y);
    if(zombie.hp>0){
      if(d<11)zombie.alerted=true;
      zombie.angle=Math.atan2(zx,zz);
      if(player.attack>.15&&player.attack<.34&&!player.hit&&d<1.65&&height<.72){
        const dot=(-zx*Math.sin(player.angle)-zz*Math.cos(player.angle))/Math.max(d,.001);
        if(dot>.25){
          player.hit=true;hits++;zombie.hp=Math.max(0,zombie.hp-25);zombie.hurt=.42;zombie.attack=0;zombie.cooldown=.85;
          if(zombie.hp>0)moveActor(zombie,-zx/Math.max(d,.01)*.42,-zz/Math.max(d,.01)*.42);
          else{zombie.vy=0;zombie.grounded=true;zombie.y=floorAt(zombie.x,zombie.z)?.y??.3;zombie.deadAge=0;}
          emit('hit',zombie.hp>0?'주먹이 닿았다. 거리를 유지하자.':'감염자가 쓰러졌다.');
        }
      }
      if(zombie.hp>0){
        if(zombie.attack>.25&&zombie.attack<.43&&!zombie.hit){
          zombie.hit=true;
          if(d<1.1&&height<.72&&player.hurt<=0){player.hp=Math.max(0,player.hp-18);player.hurt=.9;emit('hurt','물렸다! 달리거나 점프해서 거리를 벌리자.');}
        }
        if(zombie.attack===0&&zombie.hurt<=0&&zombie.alerted){
          if(d<.92&&height<.72&&zombie.cooldown<=0){zombie.attack=.78;zombie.cooldown=1.6;zombie.hit=false;}
          else if(d>.78){
            pathTimer-=dt;
            if(pathTimer<=0){path=findPath(zombie,player);pathTimer=.65;}
            while(path.length&&Math.hypot(path[0].x-zombie.x,path[0].z-zombie.z)<.18)path.shift();
            const target=path[0]||(d<1.5?player:null);
            if(target){const x=zombie.x,z=zombie.z,tx=target.x-x,tz=target.z-z,n=Math.hypot(tx,tz);if(n>.01){moveActor(zombie,tx/n*1.45*dt,tz/n*1.45*dt);zombie.angle=Math.atan2(tx,tz);}const distance=Math.hypot(zombie.x-x,zombie.z-z);zombie.distance+=distance;zombie.moving=distance>.0001;}
          }
        }
      }
    }
  }
  return{reset,jump,attack,update,drainEvents:()=>events.splice(0),get player(){return player;},get zombie(){return zombie;},
    get time(){return time;},get hits(){return hits;},get reachedExit(){return reachedExit;},
    get objective(){return reachedExit?'대합실 입구 도착 · 승강장을 더 탐색할 수 있습니다.':visitedPlatform?'기둥 사이를 지나 중앙 계단으로 이동하세요.':'열린 문으로 내려 승강장을 확인하세요.';}};
}
