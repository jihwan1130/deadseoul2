import assert from 'node:assert/strict';
import {createSimulation,VENDING,DRINKS,SURVIVAL,TRAIN,stationZ} from '../world-3d.mjs';
const keys=(...codes)=>new Set(codes);
function step(s,seconds,input=keys()){for(let t=0;t<seconds-1e-8;t+=1/120)s.update(1/120,input);}
function isolated(){const s=createSimulation({stationZombies:false});s.zombie.hp=0;return s;}
function machine(){const s=isolated();Object.assign(s.player,{x:VENDING.x,z:VENDING.z+1.15,thirst:50,surface:'platform'});return s;}

const s=machine();assert.equal(s.interactionHint,'');assert.equal(s.interact(),false);assert.equal(s.drinks.length,0);
const drain=isolated();step(drain,10);assert.equal(drain.player.thirst,100);assert.equal(drain.player.hunger,100,'no supply farming loop remains');

const sneak=isolated(),walk=isolated();Object.assign(sneak.player,{x:-6,z:.35});Object.assign(walk.player,{x:-6,z:.35});sneak.toggleCrouch();step(sneak,1,keys('KeyD','ShiftLeft'));step(walk,1,keys('KeyD'));
assert.equal(sneak.player.crouching,true);assert.equal(sneak.player.running,false,'crouch takes priority over sprint');
assert.ok(Math.abs(sneak.player.x+6-SURVIVAL.crouchSpeed)<1e-7);assert.ok(sneak.player.x<walk.player.x);
assert.equal(sneak.jump(),false,'jump requires standing up first');
const footsteps=sneak.drainEvents();assert.ok(footsteps.some(e=>e.type==='quiet-step'));assert.ok(!footsteps.some(e=>e.type==='step'));
sneak.toggleCrouch();step(sneak,.1);assert.equal(sneak.player.crouching,false);assert.equal(sneak.player.bodyHeight,1.8);

function encounter(angle,x=0,z=0){const sim=createSimulation({stationZombies:false});Object.assign(sim.player,{x,z});Object.assign(sim.zombie,{x:0,z:2,angle});return sim;}
for(const [label,angle] of [['behind',0],['side',Math.PI/2]]){
  const quiet=encounter(angle);quiet.toggleCrouch();step(quiet,.6,keys('KeyD'));assert.equal(quiet.zombie.alerted,false,`crouch stays undetected from ${label}`);
}
const front=encounter(Math.PI);front.toggleCrouch();step(front,.1);assert.equal(front.zombie.alerted,true,'front sight detects crouch');
const normal=encounter(0);step(normal,.1);assert.equal(normal.zombie.alerted,true,'ordinary movement retains normal detection');
const release=encounter(0);release.toggleCrouch();step(release,.1);assert.equal(release.zombie.alerted,false);release.toggleCrouch();step(release,.1);assert.equal(release.zombie.alerted,true);
const noisy=encounter(0);noisy.toggleCrouch();step(noisy,.1);noisy.attack();step(noisy,.1);assert.equal(noisy.zombie.alerted,true,'attacks reveal a crouched player');
const hidden=createSimulation({stationZombies:false});Object.assign(hidden.player,{x:0,z:TRAIN.rear+.6});Object.assign(hidden.zombie,{x:0,z:TRAIN.rear-.6,angle:0});
hidden.toggleCrouch();step(hidden,.2);assert.equal(hidden.zombie.alerted,false,'walls block frontal detection');
const search=encounter(Math.PI);step(search,.1);const last={...search.zombie.lastKnown};
Object.assign(search.player,{x:15,z:0});search.toggleCrouch();step(search,.5);
assert.deepEqual(search.zombie.lastKnown,{x:search.player.x,z:search.player.z},'once seen, the zombie keeps following the player');assert.equal(search.zombie.alerted,true,'hiding does not erase pursuit');
step(search,SURVIVAL.searchTime+.2);assert.equal(search.zombie.alerted,true,'pursuit persists beyond the old search timeout');
const station=createSimulation();Object.assign(station.player,{x:5,z:stationZ(-8),surface:'platform'});
for(const z of station.zombies)Object.assign(z,{angle:0,x:5,z:stationZ(-7)});
station.toggleCrouch();step(station,.1);assert.ok(station.zombies.every(z=>!z.alerted),'station arrival does not bypass crouch rules');
s.reset();assert.equal(s.player.thirst,100);assert.equal(s.player.crouching,false);assert.equal(s.drinks.length,0);assert.equal(s.vendingCooldown,0);
assert.equal(DRINKS.cola.restore,10);assert.equal(DRINKS.water.restore,15);
console.log('PASS: no vending loot or hunger drain, toggled crouch, quiet steps, directional stealth, noise, walls, last-known search and reset.');
