import assert from 'node:assert/strict';
import {createSimulation,floorAt,canOccupy,clearLine,LEVEL} from '../world-3d.mjs';
import {TICKET_GATE,EXIT_ONE,SHOPS,shopFrontZ,EXIT_BRANCHES} from '../station-expansion.mjs';
const keys=(...codes)=>new Set(codes),s=createSimulation({doorsLocked:false});s.zombie.hp=0;
const step=(seconds,input=keys())=>{for(let i=0;i<Math.ceil(seconds*120);i++)s.update(1/120,input);};
function travel(code,until,max=70){for(let i=0;i<max*120&&!until(s.player);i++)s.update(1/120,keys(code));assert.ok(until(s.player),`route ${code}: ${JSON.stringify(s.player)}`);step(.02);}
Object.assign(s.player,{x:12,z:0});travel('KeyW',p=>p.z<=-7.8);travel('KeyD',p=>p.x>=42.5);travel('KeyW',p=>p.z<=-28.5);travel('KeyA',p=>p.x<=41.2);travel('KeyW',p=>p.z<=-32.9);
assert.equal(s.player.y,4.3);assert.equal(s.stationProgress.ticketGate.open,false);
s.interact();assert.ok(s.drainEvents().some(e=>e.type==='card-denied'));travel('KeyW',p=>p.z<=-33.7);
step(1,keys('KeyW'));assert.ok(s.player.z> -33.77,'no card: gate blocks walking');
s.jump();step(1.1,keys('KeyW'));assert.ok(s.player.z> -33.77,'jump cannot bypass card gate');
const closedLocks=new Set([-12,0,'ticket-gate','exit-one']);
assert.equal(canOccupy({y:4.3,grounded:true},35,-34.1,closedLocks),false,'closed test lanes are not bypasses');
assert.equal(canOccupy({y:4.3,grounded:true},0,-30,closedLocks),false,'central yellow core is solid');
travel('KeyS',p=>p.z>=-26.85);travel('KeyA',p=>p.x<=32.4);assert.match(s.interactionHint,/유실물함/);
s.interact();assert.equal(s.inventory.transitCard,1);s.interact();assert.equal(s.inventory.transitCard,1,'card is unique');
assert.equal(s.discardItem('transitCard'),false);assert.equal(s.useItem('transitCard'),false);assert.equal(s.inventory.transitCard,1);
travel('KeyD',p=>p.x>=41.2);travel('KeyW',p=>p.z<=-33.5);s.interact();assert.equal(s.stationProgress.ticketGate.open,false);
step(.2,keys('KeyW'));assert.equal(s.stationProgress.ticketGate.open,false,'opening still collides');step(.3);
assert.equal(s.stationProgress.ticketGate.open,true);assert.equal(s.inventory.transitCard,1,'tag never consumes the card');
travel('KeyW',p=>p.z<=-42.1);assert.equal(s.stationProgress.visitedB1,true);
for(const shop of SHOPS){
  const z=shopFrontZ(shop),front=shop.front;
  assert.equal(clearLine({x:shop.x+1.5,z:z+front*.5,y:4.3},{x:shop.x+1.5,z:z-front*.5,y:4.3},false),false,'glass blocks interaction rays');
  const actor={x:shop.doorX,z:z+front*.7,y:4.3,radius:.23,grounded:true};
  const {moveActor}=await import('../world-3d.mjs');moveActor(actor,0,-front*1.4,false);
  assert.ok((actor.z-z)*front<-.6,`${shop.name} has a real walkable doorway`);
}
// Visit both blocked branches all the way to their raised landings, then return.
travel('KeyA',p=>p.x<=-18);travel('KeyW',p=>p.z<=-46.1);travel('KeyA',p=>p.x<=-27.7);
assert.equal(s.player.y,7.3);s.interact();assert.match(s.drainEvents().at(-1).text,/2번 출구.*봉쇄/);step(2,keys('KeyA'));assert.ok(s.player.x> -28.7);
travel('KeyD',p=>p.x>=-18);travel('KeyS',p=>p.z>=-42.1);travel('KeyD',p=>p.x>=40.4);travel('KeyW',p=>p.z<=-57.7);
assert.equal(s.player.y,7.3);s.interact();assert.match(s.drainEvents().at(-1).text,/3번 출구.*봉쇄/);step(2,keys('KeyW'));assert.ok(s.player.z> -58.8);
travel('KeyS',p=>p.z>=-42.1);travel('KeyA',p=>p.x<=-15.5);travel('KeyS',p=>p.z>=-16.1);
assert.equal(s.player.y,8.3);assert.equal(s.stationProgress.stationEscaped,false);assert.match(s.interactionHint,/1번 최종 출구/);
s.interact();step(.2,keys('KeyS'));assert.equal(s.stationProgress.exitOne.open,false);step(.3);
assert.equal(s.stationProgress.exitOne.open,true);travel('KeyS',p=>p.z>=-13.7);
assert.equal(s.stationProgress.stationEscaped,true);assert.match(s.objective,/탈출 완료/);assert.match(s.interactionHint,/탈출 완료/);
assert.equal(s.zombies.length,1,'no new zombies in any expanded area');
for(const f of EXIT_BRANCHES){
  const low=f.riseAxis==='x-'?[f.x+f.w,f.z+f.d/2]:f.riseAxis==='z+'?[f.x+f.w/2,f.z]:[f.x+f.w/2,f.z+f.d];
  assert.ok(Math.abs(floorAt(...low).y-f.y)<.001,'stair low edge shares adjacent floor');
}
assert.ok(!LEVEL.solids.some(w=>w.id==='upper-boundary'),'old upper barrier was removed');
s.reset();assert.equal(s.stationProgress.ticketGate.open,false);assert.equal(s.stationProgress.stationEscaped,false);assert.deepEqual(s.inventory,{});
console.log('PASS: full B2→B1→exit route, no-card and jump blocking, unique reusable card, animated gate, glass shop doors, both blocked stair branches, three stair axes, final door and escape, reset, no added zombies.');
