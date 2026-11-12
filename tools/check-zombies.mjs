import assert from 'node:assert/strict';
import {createSimulation,canOccupy,CROWBAR,TRAIN,PRY_DURATION} from '../world-3d.mjs';
import {ZOMBIE_TYPES,STATION_ZOMBIES} from '../zombie-types.mjs';
import {SECTION_ZOMBIES} from '../station-rules.mjs';
const keys=(...codes)=>new Set(codes);
function step(s,seconds,input=keys()){for(let t=0;t<seconds;t+=1/120)s.update(1/120,input);}
const defaultGame=createSimulation();assert.equal(defaultGame.zombies.length,1,'only the authored carriage enemy is active by default');
defaultGame.setDoorsLocked(false);Object.assign(defaultGame.player,{x:12,z:-7.8});defaultGame.update(.05,keys());
assert.equal(defaultGame.zombies.length,1,'leaving the carriage never spawns additional enemies');
// Explicit opt-in retains the existing appearance/AI regression fixture only.
const s=createSimulation({stationZombies:true});
assert.equal(Object.keys(ZOMBIE_TYPES).length,6,'original plus five new looks');
assert.equal(s.zombies.length,1+SECTION_ZOMBIES.length,'one train enemy and the fixed station cast');
assert.equal(new Set(s.zombies.map(z=>z.id)).size,1+SECTION_ZOMBIES.length);
assert.equal(new Set(s.zombies.filter(z=>z.region==='station').map(z=>z.type)).size,5,'all new looks are present in the playable station');
assert.ok(Math.max(...STATION_ZOMBIES.map(z=>z.x))-Math.min(...STATION_ZOMBIES.map(z=>z.x))>30,'enemies occupy the width of the larger map');
for(const z of s.zombies){assert.equal(z.hp,100);assert.ok(canOccupy(z,z.x,z.z),'all spawns stand on clear supported ground');}
assert.ok(s.zombies.find(z=>z.type==='child').scale<.8,'child silhouette is smaller');
assert.ok(CROWBAR.lengthScale>1&&CROWBAR.lengthScale<1.2,'only a modest length increase');
assert.ok(CROWBAR.gripFromEnd<.15,'hand pivot is near the end');
assert.ok(CROWBAR.reach>2.2&&CROWBAR.reach<2.6,'medium range remains controlled');

Object.assign(s.player,{x:CROWBAR.x,z:CROWBAR.z+1.2});s.interact();s.zombie.hp=0;Object.assign(s.player,{x:12,z:TRAIN.rear+.72});s.interact();
step(s,PRY_DURATION+.1);
assert.equal(s.isDoorLocked(12),false);
assert.ok(s.zombies.filter(z=>z.region==='station').every(z=>!z.alerted),'station crowd does not flood the train during the opening');
step(s,.8,keys('KeyW'));Object.assign(s.player,{x:32,z:-8});step(s,.1);
assert.ok(s.player.z<TRAIN.rear-.5);
assert.ok(s.zombies.some(z=>z.region==='station'&&z.alerted),'an explicitly enabled nearby test enemy notices arrival');
Object.assign(s.player,{x:32,z:-7});const previous=s.zombies.map(z=>({x:z.x,z:z.z}));step(s,.5);
assert.ok(s.zombies.filter((z,i)=>z.region==='station'&&Math.hypot(z.x-previous[i].x,z.z-previous[i].z)>.1).length>=2,'independent enemies pursue');
assert.notEqual(s.zombies[3].path,s.zombies[4].path,'navigation state is not shared');

const fight=createSimulation({stationZombies:true});Object.assign(fight.player,{x:CROWBAR.x,z:CROWBAR.z+1.2});fight.interact();Object.assign(fight.player,{x:0,z:0,angle:Math.PI/2});
for(const z of fight.zombies)Object.assign(z,{x:21,z:-10,hurt:10});
Object.assign(fight.zombies[1],{x:2.25,z:-.2,section:'train'});Object.assign(fight.zombies[2],{x:2.25,z:.2,section:'train'});
fight.attack();step(fight,.65);
assert.equal(fight.zombies[1].hp,75);assert.equal(fight.zombies[2].hp,75,'a crowbar sweep can catch adjacent enemies');
assert.equal(fight.hits,2,'a swing cannot hit the same target repeatedly');
assert.deepEqual(new Set(fight.drainEvents().filter(e=>e.type==='crowbar-hit').map(e=>e.targetId)),new Set([1,2]),'hit effects identify their actual victims');
step(fight,.25);Object.assign(fight.zombies[1],{x:2.25,z:-.2,section:'train'});Object.assign(fight.zombies[2],{x:2.25,z:.2,section:'train'});
for(let i=0;i<3;i++){Object.assign(fight.zombies[1],{x:2.25,z:-.2,hurt:10,section:'train'});Object.assign(fight.zombies[2],{x:2.25,z:.2,hurt:10,section:'train'});fight.attack();step(fight,.85);}assert.equal(fight.zombies[1].hp,0);assert.equal(fight.zombies[2].hp,0);
const corpses=fight.zombies.slice(1,3).map(z=>({x:z.x,z:z.z}));step(fight,3);
assert.deepEqual(fight.zombies.slice(1,3).map(z=>({x:z.x,z:z.z})),corpses,'each corpse persists at its own death position');

const group=createSimulation({doorsLocked:false,stationZombies:true});group.zombie.hp=0;
Object.assign(group.player,{x:0,z:-5});
for(const z of group.zombies.slice(1))Object.assign(z,{x:0,z:-8,alerted:true,section:'before-gate'});
step(group,1);
assert.ok(new Set(group.zombies.slice(1).map(z=>`${z.x.toFixed(2)},${z.z.toFixed(2)}`)).size>=5,'crowd separates instead of becoming one overlapping zombie');
s.reset();assert.equal(s.zombies.length,1+SECTION_ZOMBIES.length);assert.ok(s.zombies.every(z=>z.hp===100&&!z.alerted&&!z.corpseRemoved));
assert.equal(s.player.weapon,null);assert.ok(s.doorStates.every(d=>d.locked));
console.log('PASS: five new variants, safe distributed spawns, station arrival detection, independent pursuit, end-grip medium range, multi-target sweeps, corpse persistence, crowd separation and reset.');
