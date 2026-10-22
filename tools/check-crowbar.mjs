import assert from 'node:assert/strict';
import {createSimulation,TRAIN,PRY_DURATION,canOccupy,stationZ} from '../world-3d.mjs';
const keys=(...codes)=>new Set(codes);
function step(s,seconds,input=keys()){for(let t=0;t<seconds;t+=1/120)s.update(1/120,input);}
function quiet(){const s=createSimulation({stationZombies:false});Object.assign(s.zombie,{x:21,z:stationZ(-9)});return s;}
function equipped(){const s=quiet();assert.equal(s.interact(),true);return s;}
const pickup=quiet();assert.match(pickup.interactionHint,/E.*빠루/);
assert.equal(pickup.player.weapon,null);assert.equal(pickup.interact(),true);
assert.equal(pickup.player.weapon,'crowbar');assert.equal(pickup.interact(),false,'collected weapon cannot be collected again');
assert.equal(pickup.drainEvents().filter(e=>e.type==='pickup').length,1);
const remote=quiet();remote.player.x=4;assert.equal(remote.interact(),false);assert.equal(remote.player.weapon,null);
const airborne=quiet();airborne.jump();assert.equal(airborne.interact(),false);step(airborne,.3);assert.equal(airborne.interact(),false);

const fist=quiet();Object.assign(fist.player,{x:0,z:0,angle:Math.PI/2});Object.assign(fist.zombie,{x:2,z:0,hurt:1});
fist.attack();step(fist,.65);assert.equal(fist.zombie.hp,100,'fist cannot reach a target two units away');
const fight=equipped();Object.assign(fight.player,{x:0,z:0,angle:Math.PI/2});Object.assign(fight.zombie,{x:2,z:0,hurt:1});
fight.attack();step(fight,.8);assert.equal(fight.zombie.hp,50,'crowbar reaches further and deals 50 damage');
Object.assign(fight.zombie,{x:fight.player.x+1.6,z:0,attack:0});fight.attack();step(fight,.8);
assert.equal(fight.zombie.hp,0,'two crowbar hits kill an infected');assert.equal(fight.hits,2);
const death={x:fight.zombie.x,z:fight.zombie.z};step(fight,5);
assert.deepEqual({x:fight.zombie.x,z:fight.zombie.z},death,'armed kills keep the corpse in place');

const escape=equipped();Object.assign(escape.player,{x:0,z:TRAIN.rear+.65});
assert.equal(escape.interact(),true);assert.equal(escape.player.prying,true);
assert.equal(escape.interact(),false,'E cannot restart the opening');assert.equal(escape.jump(),false);assert.equal(escape.attack(),false);
const start={x:escape.player.x,z:escape.player.z};step(escape,1,keys('KeyW','KeyD'));
assert.deepEqual({x:escape.player.x,z:escape.player.z},start,'opening holds a stable stance');
assert.equal(escape.isDoorLocked(0),true,'collider stays shut during the opening');
assert.equal(canOccupy(escape.player,0,TRAIN.rear,new Set(escape.doorStates.filter(d=>d.locked).map(d=>d.x))),false);
assert.ok(escape.opening.progress>0&&escape.opening.progress<1);
step(escape,PRY_DURATION);
assert.equal(escape.opening,null);assert.equal(escape.player.prying,false);assert.equal(escape.isDoorLocked(0),false);
assert.equal(escape.isDoorLocked(-12),true);assert.equal(escape.isDoorLocked(12),true,'only the targeted door opens');
assert.ok(escape.drainEvents().some(e=>e.type==='door-open'));
step(escape,9,keys('KeyW'));assert.equal(escape.reachedExit,true);assert.equal(escape.player.y,2.8,'normal walking reaches the station stairs and landing');
assert.equal(escape.player.weapon,'crowbar','weapon is retained outside the train');
step(escape,9,keys('KeyS'));assert.equal(escape.player.surface,'train','opened doorway supports return travel');

const blocked=equipped();Object.assign(blocked.player,{x:0,z:TRAIN.rear+.5,angle:Math.PI});Object.assign(blocked.zombie,{x:0,z:TRAIN.rear-.5});
blocked.attack();step(blocked,.8);assert.equal(blocked.zombie.hp,100,'crowbar cannot strike through a locked door');
const interrupted=equipped();Object.assign(interrupted.player,{x:0,z:TRAIN.rear+.72});
interrupted.interact();Object.assign(interrupted.zombie,{x:0,z:interrupted.player.z+.8,attack:.44,hit:false});step(interrupted,.12);
assert.equal(interrupted.player.hp,82);assert.equal(interrupted.opening,null);assert.equal(interrupted.isDoorLocked(0),true,'a bite cancels opening without unlocking');
const elevated=equipped();Object.assign(elevated.player,{x:0,z:TRAIN.rear+.72,y:.86});
elevated.interact();assert.equal(elevated.opening,null,'opening cannot snap an elevated player into the doorway');
escape.reset();assert.equal(escape.player.weapon,null);assert.ok(escape.doorStates.every(d=>d.locked&&d.progress===0));
assert.equal(escape.interactionHint.includes('빠루 줍기'),true,'retry restores the floor pickup');
console.log('PASS: crowbar pickup, reach/damage, armed corpse, locked-wall attacks, timed per-door opening, bite interruption, station stairs, return trip and reset.');
