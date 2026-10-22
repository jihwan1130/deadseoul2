import assert from 'node:assert/strict';
import {BLACKOUT_ZONES,darknessAt,sightAt,SIGHT} from '../lighting-3d.mjs';
assert.ok(BLACKOUT_ZONES.some(z=>z.room==='train'));
assert.ok(BLACKOUT_ZONES.some(z=>z.room==='station'));
assert.equal(darknessAt(-6,.35),0,'initial pickup stays in a lit section');
assert.equal(darknessAt(0,-8),0,'station entrance and central route remain lit');
for(const [x,z] of [[12,0],[-12,0],[-10,-8],[12,-8]])assert.equal(darknessAt(x,z),1);
const east={x:12,z:0,angle:Math.PI/2};
assert.ok(sightAt(14,0,east)>.99,'facing direction reveals the dark floor');
assert.equal(sightAt(10,0,east),0,'darkness behind remains hidden');
assert.equal(sightAt(12,2,east),0,'view is directional instead of a radial reveal');
assert.equal(sightAt(14,0,{...east,angle:-Math.PI/2}),0,'looking away hides a previously seen patch');
assert.ok(sightAt(10,0,{...east,angle:-Math.PI/2})>.99);
assert.equal(sightAt(10+SIGHT.range+.1,0,{...east,x:10}),0,'view range is limited');
assert.ok(sightAt(12,0,east)>.5,'own feet remain readable');
for(const player of [east,{x:-10,z:-8,angle:Math.PI},{x:12,z:-8,angle:0}]){
  for(const [x,z] of [[0,0],[0,-8],[-17,-8],[4,-10]])assert.equal(sightAt(x,z,player),1,'lit places stay fully visible from darkness, including behind the observer');
}
const station={x:-10,z:-8,angle:Math.PI/2};
assert.equal(sightAt(-12,-8,station),0);assert.ok(sightAt(-8,-8,station)>.99);
const edge=darknessAt(7.7,0);assert.ok(edge>0&&edge<1,'failed lighting blends smoothly at zone edges');
console.log('PASS: train/station blackout zones, directional visibility, turning, finite range, readable player, soft edges and persistently bright lit areas.');
