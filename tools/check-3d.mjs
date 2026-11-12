import assert from 'node:assert/strict';
import {createSimulation,canOccupy,floorAt,LEVEL,TRAIN,stationZ,EXIT_DEBRIS} from '../world-3d.mjs';
import {roomAt,visibilityAt,ROOM_BOUNDS} from '../room-visibility.mjs';
import {MOTION} from '../character-motion.mjs';
const keys=(...codes)=>new Set(codes);
function step(sim,seconds,input=keys()){for(let t=0;t<seconds;t+=1/120)sim.update(1/120,input);}
function isolated(open=false){const s=createSimulation({doorsLocked:!open,stationZombies:false});s.zombie.hp=0;return s;}
function travel(s,code,until,limit=60){for(let i=0;i<limit*120&&!until(s.player);i++)s.update(1/120,keys(code));assert.ok(until(s.player),`reachable route: ${code} ${JSON.stringify(s.player)}`);}
assert.ok(Math.abs(TRAIN.width*TRAIN.depth/(24*3.3)-3)<1e-10,'tutorial floor area is three times the previous train');
assert.ok(TRAIN.depth>=6.6,'width increases usable space rather than only elongating the corridor');
for(const debris of EXIT_DEBRIS){
  assert.ok(debris.z+debris.d/2<ROOM_BOUNDS.minZ,'all rubble is outside the train, including its visual bounds');
  assert.ok(debris.z-debris.d/2> -3.8,'all rubble is outside the playable platform');
  assert.equal(floorAt(debris.x,debris.z),null,'external blocked-door recess is not playable floor');
}
const locked=isolated();Object.assign(locked.player,{x:0,z:0});step(locked,2,keys('KeyW'));
assert.ok(locked.player.z>TRAIN.rear+.3,'locked entrance blocks walking');
locked.jump();step(locked,1,keys('KeyW'));assert.ok(locked.player.z>TRAIN.rear+.3,'jump cannot bypass a locked entrance');
assert.equal(locked.interact(),true);assert.equal(locked.doorsLocked,true);assert.match(locked.drainEvents().at(-1).text,/무너진 잔해/);
assert.ok(locked.interactionHint.includes('E'));locked.setDoorsLocked(false);step(locked,.7,keys('KeyW'));
assert.equal(locked.player.surface,'train','blocked exit stays blocked independently of temporary locks');
Object.assign(locked.player,{x:12,z:TRAIN.rear+.5});step(locked,.8,keys('KeyW'));
assert.equal(locked.player.surface,'platform','only door three has a boarding floor');
locked.reset();assert.equal(locked.doorsLocked,true,'new game restores locked state');
const throughDoor=createSimulation();Object.assign(throughDoor.player,{x:0,z:TRAIN.rear+.5,angle:Math.PI});Object.assign(throughDoor.zombie,{x:0,z:TRAIN.rear-.5});
throughDoor.attack();step(throughDoor,3);
assert.equal(throughDoor.zombie.hp,100,'punch cannot pass through a locked door');assert.equal(throughDoor.player.hp,100,'unseen zombie cannot bite through a locked door');
assert.equal(throughDoor.zombie.alerted,false,'closed room boundary blocks initial detection');
const route=isolated(true);Object.assign(route.player,{x:12,z:0});
travel(route,'KeyW',p=>p.z<=-7.8);travel(route,'KeyD',p=>p.x>=42.5);travel(route,'KeyW',p=>p.z<=-24.5);
assert.ok(route.reachedExit,'the right-hand turn reaches the upper landing');
assert.ok(Math.abs(route.player.y-4.3)<.01,'escalators change physical height');
step(route,1,keys('KeyW'));assert.ok(route.player.z< -26.1,'upper landing now connects into B1');
travel(route,'KeyA',p=>p.x<=38.3);travel(route,'KeyS',p=>p.z>=-8);assert.equal(route.player.y,.3,'down lane carries the player back');
const still={...route.player};step(route,1);assert.equal(route.player.x,still.x);assert.equal(route.player.z,still.z,'outside the belt the player stands still');
const lower=isolated();Object.assign(lower.player,{x:-6,z:0});step(lower,2,keys('KeyS'));
assert.ok(lower.player.z<2.2,'lower bench approach is blocked');lower.jump();step(lower,1,keys('KeyS'));
assert.ok(lower.player.z<2.2,'jump cannot enter the foreground benches');
const seat=isolated();Object.assign(seat.player,{x:-6,z:-2.1});assert.equal(seat.jump(),true);assert.equal(seat.jump(),false);
step(seat,.5,keys('KeyW'));step(seat,.7);assert.equal(seat.player.surface,'train-seat');assert.equal(seat.player.y,.86);
const diagonal=isolated(),straight=isolated();Object.assign(diagonal.player,{x:-6,z:.35});Object.assign(straight.player,{x:-6,z:.35});step(diagonal,.2,keys('KeyD','KeyW'));step(straight,.2,keys('KeyD'));
assert.ok(Math.abs(Math.hypot(diagonal.player.x+6,diagonal.player.z-.35)-(straight.player.x+6))<.02,'diagonal speed is normalized');
const bag=isolated();for(let i=0;i<120;i++)bag.update(1/120,keys('KeyD'),true);assert.equal(bag.player.x,-15.475);
const fight=createSimulation({stationZombies:false});Object.assign(fight.player,{x:0,z:-6,angle:Math.PI/2});Object.assign(fight.zombie,{x:1.1,z:-6,region:'station',section:'before-gate'});
for(let i=0;i<20;i++){assert.equal(fight.attack(),true);step(fight,.7);if(fight.zombie.hp>0)Object.assign(fight.zombie,{x:fight.player.x+1.1,z:-6,attack:0});}
assert.equal(fight.zombie.hp,0);assert.equal(fight.hits,20);
const corpse={x:fight.zombie.x,y:fight.zombie.y,z:fight.zombie.z};step(fight,15);
for(const k of ['x','y','z'])assert.equal(fight.zombie[k],corpse[k],'corpse stays at death location without a timer');
assert.equal(fight.zombie.corpseRemoved,false);fight.reset();assert.equal(fight.zombie.hp,100);
const chase=createSimulation({doorsLocked:false,stationZombies:false});Object.assign(chase.player,{x:12,z:-6});Object.assign(chase.zombie,{x:12,z:-2});
step(chase,5);assert.equal(chase.zombie.dormant,true);assert.equal(chase.zombie.z,-2,'train zombie stays asleep inside the unlocked carriage');
const pursuit=createSimulation({doorsLocked:false,stationZombies:false});Object.assign(pursuit.player,{x:42.5,z:-13.5});Object.assign(pursuit.zombie,{x:42.5,z:-11.5,region:'station',section:'before-gate'});step(pursuit,.1);
Object.assign(pursuit.player,{x:42.5,z:-24.5,y:4.3,surface:'landing'});step(pursuit,30);
assert.ok(pursuit.zombie.z<-23,'an alerted zombie follows the same escalator geometry');
assert.ok(LEVEL.columns.every(c=>!canOccupy({y:.3,grounded:true},c.x,c.z)));
assert.equal(floorAt(42.5,-24.5).y,4.3);
assert.equal(floorAt(0,-14.5),null,'the old central stairs are gone');
const center={x:0,z:0},near={x:0,z:TRAIN.rear+.4};
assert.equal(roomAt(center.x,center.z),'train');assert.equal(visibilityAt(4,1,center),1);
assert.equal(visibilityAt(0,TRAIN.rear-1,center),0,'entire other room is black from inside');
const peek=visibilityAt(0,TRAIN.rear-.7,near);assert.ok(peek>0&&peek<=.24,'close wall proximity allows a restrained local peek');
assert.equal(visibilityAt(8,TRAIN.rear-.7,near),0,'peeking cannot reveal a whole platform');
assert.equal(visibilityAt(0,TRAIN.rear-3,near),0,'peeking has limited depth');
assert.equal(visibilityAt(0,TRAIN.rear-.7,center),0,'moving away hides the exterior again');
const outside={x:0,z:TRAIN.rear-2};assert.equal(roomAt(outside.x,outside.z),'station');
assert.equal(visibilityAt(0,0,outside),0,'crossing a doorway changes the current room symmetrically');
console.log('PASS: outside-only debris, permanent blocked exits, third-door route, directional escalator lanes, upper barrier, pursuit, combat and room-local visibility.');
