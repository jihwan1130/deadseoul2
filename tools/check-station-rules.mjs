import assert from 'node:assert/strict';
import {createSimulation,canOccupy,floorAt,NOTICE,FLASHLIGHT,TRAIN_SWITCH,ESCAPE_TOOL,PRY_DURATION} from '../world-3d.mjs';
import {sectionAt,SECTIONS,SECTION_ZOMBIES,HIDING_SPOTS} from '../station-rules.mjs';
import {INTERACTABLES} from '../station-content.mjs';
import {BLACKOUT_SEARCH,TUTORIAL_CHASE_SPEED} from '../train-tutorial.mjs';
import {TICKET_GATE} from '../station-expansion.mjs';
const keys=(...codes)=>new Set(codes),step=(s,seconds,input=keys())=>{for(let t=0;t<seconds-1e-8;t+=1/120)s.update(1/120,input);};
assert.equal(sectionAt({x:0,z:0,y:.3}),SECTIONS.train);
assert.equal(sectionAt({x:41.2,z:-33,y:4.3}),SECTIONS.before);
assert.equal(sectionAt({x:41.2,z:-35,y:4.3}),SECTIONS.after);
assert.equal(sectionAt({x:-15.5,z:-22,y:6.3}),SECTIONS.after,'final stair stays after the gate');
const zones=createSimulation({stationZombies:true});
assert.equal(zones.zombies.length,1+SECTION_ZOMBIES.length);
for(const z of zones.zombies.slice(1)){assert.equal(sectionAt(z),z.section);assert.ok(canOccupy(z,z.x,z.z,false),'fixed spawn is walkable');}
zones.drainEvents();const positions=zones.zombies.slice(1).map(z=>[z.x,z.z,z.y]);step(zones,3);
assert.deepEqual(zones.zombies.slice(1).map(z=>[z.x,z.z,z.y]),positions,'station cannot affect train');
assert.ok(!zones.drainEvents().some(e=>e.type.startsWith('zombie-')),'inactive sections are silent');
Object.assign(zones.player,{x:41.2,z:-35,y:4.3,surface:'b1-public'});
const before=zones.zombies.filter(z=>z.section===SECTIONS.before);before.forEach(z=>Object.assign(z,{hasSeenPlayer:true,alerted:true}));
step(zones,.1);assert.ok(before.every(z=>!z.hasSeenPlayer&&!z.moving));assert.equal(zones.zombie.dormant,true);
const diagonal=createSimulation({stationZombies:true});diagonal.zombie.hp=0;
Object.assign(diagonal.player,{x:10,z:-8,y:.3});const d=diagonal.zombies.find(z=>z.section===SECTIONS.before);
diagonal.zombies.filter(z=>z!==d).forEach(z=>z.hp=0);Object.assign(d,{x:6,z:-10,y:.3,hasSeenPlayer:true,alerted:true});
step(diagonal,.5);assert.ok(d.x>6.2&&d.z> -9.9,'pursuit changes both ground axes in the same step');
// A wall must be routed around via the actual shop doorway, never diagonally cut.
Object.assign(diagonal.player,{x:-12,z:-47,y:4.3,surface:'b1-public'});
Object.assign(d,{section:SECTIONS.after,x:-12,z:-43,y:4.3,hasSeenPlayer:true,alerted:true,path:[],pathTimer:0});
let furthestX=d.x;for(let i=0;i<600;i++){diagonal.update(1/120,keys());furthestX=Math.max(furthestX,d.x);assert.equal(sectionAt(d),SECTIONS.after);assert.ok(canOccupy(d,d.x,d.z,false));if(diagonal.player.hp<=0)break;}
assert.ok(furthestX> -9&&d.z< -45.6,'glass frontage forces a detour toward the doorway: '+JSON.stringify({x:d.x,z:d.z,path:d.path.slice(0,3),hp:diagonal.player.hp,hurt:d.hurt}));
const hidden=createSimulation({stationZombies:true}),spot=HIDING_SPOTS[0];hidden.zombie.hp=0;
Object.assign(hidden.player,{x:spot.x,z:spot.z+1.1,y:spot.y});assert.equal(hidden.interact(),true);assert.equal(hidden.player.hidden,spot.id);
const guard=hidden.zombies.find(z=>z.section===SECTIONS.before);Object.assign(guard,{x:hidden.player.x,z:hidden.player.z+.3,hasSeenPlayer:true});
const hidePosition=[hidden.player.x,hidden.player.z];step(hidden,.5,keys('KeyD','ShiftLeft'));assert.equal(hidden.player.hp,100);assert.ok(hidden.player.z<hidePosition[1]-.5,'entry moves inside the box');assert.equal(guard.hasSeenPlayer,false);
hidden.interact();assert.equal(hidden.player.hidden,null);assert.equal(hidden.player.hp,100,'unnoticed entry is safe to leave');
const belt=createSimulation();belt.zombie.hp=0;Object.assign(belt.player,{x:38.3,z:-15.12,y:floorAt(38.3,-15.12).y,surface:'escalator-down'});
step(belt,3,keys('KeyW','ShiftLeft'));assert.ok(belt.player.z> -15.3,'down belt beats sprinting uphill');
Object.assign(belt.player,{x:38.3,z:-18,y:floorAt(38.3,-18).y,surface:'escalator-down'});assert.equal(belt.jump(),false,'jumping cannot bypass the down belt');
assert.ok(INTERACTABLES.every(p=>p.kind==='hide'||Object.keys(p.loot).join(',')==='transitCard'));
const economy=createSimulation();economy.zombie.hp=0;Object.assign(economy.player,{x:-23,z:-10,y:.3});economy.interact();
assert.equal(economy.drinks.length,0);assert.equal(economy.craft('bandage'),false);assert.equal(economy.searchCorpse(),false);assert.deepEqual(economy.inventory,{});
const s=createSimulation({tutorial:true});
Object.assign(s.player,{x:NOTICE.x,z:NOTICE.z});s.interact();Object.assign(s.player,{x:FLASHLIGHT.x,z:-1.3});s.interact();
Object.assign(s.player,{x:6.1,z:0});step(s,.02);s.advanceDialogue();assert.equal(s.zombie.chaseSpeed,TUTORIAL_CHASE_SPEED);
s.player.x=-8.6;step(s,6.1);assert.equal(s.zombie.chaseSpeed,TUTORIAL_CHASE_SPEED,'wall impact never raises base speed');
Object.assign(s.player,{x:TRAIN_SWITCH.x,z:-1.3});s.interact();s.toggleFlashlight();step(s,BLACKOUT_SEARCH.duration+.1);
assert.equal(s.tutorial.phase,'search-tool');assert.match(s.tutorial.dialogue.text,/F키.*손전등.*의자 아래/);
Object.assign(s.zombie,{x:0,z:0,stunLeft:0,hasSeenPlayer:false});Object.assign(s.player,{x:8,z:.7});step(s,.6,keys('KeyD','ShiftLeft'));
assert.equal(s.zombie.hasSeenPlayer,false,'running after departure cannot restart dark chase');assert.equal(s.chasing,false);
s.toggleFlashlight();Object.assign(s.zombie,{x:s.player.x-4,z:.7,retreating:true});step(s,.1);assert.equal(s.zombie.hasSeenPlayer,true,'relighting restores detection');
s.toggleFlashlight();Object.assign(s.player,{x:ESCAPE_TOOL.x,z:-1.3});s.interact();assert.equal(s.inventory.crowbar,1,'tool can be found without forced relight');
Object.assign(s.player,{x:12,z:-2.63});s.interact();step(s,PRY_DURATION+.1);Object.assign(s.player,{x:12,z:-5});step(s,.02);assert.match(s.tutorial.dialogue.text,/분위기.*주위를 둘러보자/);
Object.assign(s.player,{x:32.4,z:-26.95,y:4.3,surface:'b1-paid'});s.interact();assert.equal(s.inventory.transitCard,1);
Object.assign(s.player,{x:TICKET_GATE.x,z:-33,y:4.3});s.interact();step(s,.5);assert.equal(s.stationProgress.ticketGate.open,true);Object.assign(s.player,{x:41.2,z:-34.6,y:4.3});step(s,.02);assert.equal(s.tutorial.dialogue.text,'이제 역사 밖으로 나가보자.');
for(const [n,x,z] of [[2,-27.7,-46.2],[3,40.4,-57.8]]){
  Object.assign(s.player,{x,z,y:7.3,surface:n===2?'exit-two-landing':'exit-three-landing'});step(s,.02);
  assert.equal(s.player.hp,0);assert.equal(s.death.reason,'fake-exit');assert.equal(s.death.exitNumber,n);assert.equal(s.respawn(),true);
  assert.equal(s.player.x,TICKET_GATE.x);assert.equal(s.player.z,TICKET_GATE.z+1.4);assert.equal(s.inventory.transitCard,1);assert.ok(s.drainEvents().some(e=>e.text?.includes('개찰구 앞에서 부활')));
}
console.log('PASS: fixed three-section casts, silent boundaries, diagonal chase and glass detour, hiding, down belt, no farming, dark-safe running/relight, equal speed, card and both fatal fake exits with gate-front respawn.');
