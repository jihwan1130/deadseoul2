import assert from 'node:assert/strict';
import {createSimulation,canOccupy} from '../world-3d.mjs';
import {SHOPS,shopFrontZ,CARD_PICKUP} from '../station-expansion.mjs';
import {HIDING_SPOTS,SECTIONS,shopAt} from '../station-rules.mjs';
const tick=s=>s.update(1/120,new Set());
for(const shop of SHOPS){
  const s=createSimulation({stationZombies:true});s.zombie.hp=0;
  const guard=s.zombies.find(z=>z.shopId===shop.id),front=shopFrontZ(shop);
  assert.equal(shopAt(guard),shop.id,'guard starts inside its shop');
  assert.equal(HIDING_SPOTS.filter(p=>p.shopId===shop.id).length,2);
  Object.assign(s.player,{x:shop.doorX,z:front+shop.front*.7,y:4.3});
  const home={x:guard.x,z:guard.z};for(let i=0;i<120;i++)tick(s);
  assert.deepEqual({x:guard.x,z:guard.z},home,'corridor does not activate shop guards');
  Object.assign(s.player,{z:front-shop.front*.5});tick(s);
  assert.equal(guard.shopTriggered,true);assert.ok(guard.hasSeenPlayer);
  Object.assign(s.player,{z:front+shop.front*2});
  for(let i=0;i<600&&s.player.hp>0&&(guard.z-front)*shop.front<.3;i++)tick(s);
  assert.ok((guard.z-front)*shop.front>.2,'guard follows through the actual doorway');
}
assert.ok(CARD_PICKUP.x-HIDING_SPOTS.find(p=>p.id==='b1-card-box').x>10,'card is across the lobby');
for(const [number,x,z] of [[2,-27.7,-46.2],[3,40.4,-57.8]]){
  const s=createSimulation({stationZombies:true});s.zombie.hp=0;
  Object.assign(s.player,{x,z,y:7.3});tick(s);
  assert.equal(s.player.hp,100);assert.equal(s.alarm.number,number);
  assert.ok(s.drainEvents().some(e=>e.type==='exit-alarm-pulse'));
  const initial=new Map(s.zombies.filter(z=>z.section===SECTIONS.after).map(z=>[z.id,{x:z.x,z:z.z}]));
  for(let i=0;i<2400&&s.player.hp>0;i++){
    const previous=s.zombies.map(z=>({x:z.x,z:z.z}));tick(s);
    for(const guard of s.zombies.filter(z=>z.section===SECTIONS.after)){
      assert.ok(Math.hypot(guard.x-previous[guard.id].x,guard.z-previous[guard.id].z)<.1,'horde never pops or teleports');
      assert.ok(canOccupy(guard,guard.x,guard.z,false),'horde respects physical geometry');
    }
  }
  assert.equal(s.death?.reason,'fake-exit');assert.equal(s.death.exitNumber,number);
  assert.ok(s.alarm.elapsed>3,'alarm and approach precede the attack');
  assert.ok(s.zombies.filter(z=>z.section===SECTIONS.after).every(z=>Math.hypot(z.x-initial.get(z.id).x,z.z-initial.get(z.id).z)>1),'multiple zombies respond');
}
console.log('PASS: six shop interiors, twelve wardrobes, doorway pursuit, separated card and both physical alarm hordes.');
