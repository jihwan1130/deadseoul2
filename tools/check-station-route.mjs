import assert from 'node:assert/strict';
import {createStationRoute} from '../station-route.mjs';
import {BLOCKS,COVERS,ELECTRIC,FLIGHTS,POINTS,TRACK_Z,WAVE} from '../station-route-layout.mjs';

const step=1/120,none=new Set(),game=createStationRoute();
const p=()=>game.player,s=()=>game.state;
const trace=[];
function wait(seconds){
  let count=0;
  for(let t=0;t<seconds;t+=step){game.update(step,none);count++;}
  trace.push({count,keys:[]});
}
function until(test,codes,seconds,label){
  const keys=new Set(codes);let count=0;
  for(let t=0;t<seconds&&!test();t+=step){
    if(game.death)break;
    game.update(step,keys);count++;
  }
  if(count)trace.push({count,keys:codes});
  assert.ok(test(),[label,s().stage,s().stairProgress,p().surface,p().x,p().y,p().z,game.death?.reason].join(' / '));
}
function go(axis,to,run=false){
  const forward=to>p()[axis],key=(axis==='x'?['KeyA','KeyD']:['KeyW','KeyS'])[Number(forward)];
  until(()=>forward?p()[axis]>=to:p()[axis]<=to,run?[key,'ShiftLeft']:[key],24,key+' '+to);
}
function press(method,code){trace.push({code});return game[method]();}
function retry(){trace.push({retry:true});assert.ok(game.respawn());}
function mark(name){
  trace.push({name,stage:s().stage,phase:s().phase,checkpoint:game.checkpoint.id,death:game.death?.reason??null,
    umbrella:s().umbrella,concealed:game.hidden(),ending:!!game.ending?.complete});
}
function jumpTo(axis,to){
  assert.ok(press('jump','Space'),'jump available on '+p().surface);
  go(axis,to);
  until(()=>p().grounded,[],1.5,'land');
  assert.equal(game.death,null);
}
function interact(){assert.ok(press('interact','KeyE'),[s().stage,s().phase,game.interactionHint].join(' / '));}

mark('01-carriage');
go('z',-1.49);
go('x',POINTS.flashlight.x-.35);
mark('01b-flashlight-prompt');
interact();
assert.ok(p().flashlightOn);
assert.equal(game.checkpoint.id,'train');
go('x',-6.2);
assert.equal(s().phase,'retreat');
assert.ok(game.zombies.length);
go('x',-14.3,true);
assert.ok(press('toggleFlashlight','KeyF'));
assert.ok(press('toggleCrouch','KeyC'));
wait(3.2);
assert.equal(s().phase,'sneak');
mark('02-blackout');
go('x',POINTS.crate.x-.42);
assert.equal(s().phase,'crate');
assert.equal(game.zombies.length,0);
interact();assert.ok(s().crateOpen);assert.ok(!s().hasCrowbar);
interact();assert.ok(s().hasCrowbar);
press('toggleCrouch','KeyC');
go('x',12);
go('z',-2.6);interact();go('z',-5.2);
assert.equal(s().stage,'platform');

go('x',POINTS.umbrella.x);go('z',POINTS.umbrella.z+.35);
interact();assert.equal(game.checkpoint.id,'electric');
press('toggleFlashlight','KeyF');assert.ok(p().flashlightOn);
assert.ok(press('toggleUmbrella','KeyR'));assert.ok(!p().flashlightOn);
assert.equal(press('toggleFlashlight','KeyF'),false);
const before=p().x;
until(()=>p().x>=before+1,['KeyD','ShiftLeft'],1,'covered walk');
assert.equal(p().running,false);
go('x',ELECTRIC.x+2,true);mark('03-platform');
go('x',ELECTRIC.end+.6,true);
assert.equal(game.death,null);
press('toggleUmbrella','KeyR');
go('x',42.4,true);go('z',-12.45);
assert.equal(game.checkpoint.id,'push');
wait(10.3);assert.equal(game.death?.reason,'push');mark('04-blocked-stairs');retry();
assert.equal(game.checkpoint.respawns,1);
go('z',-12.65);interact();wait(.69);go('z',-23.1,true);
assert.equal(s().stage,'lobby');

go('x',POINTS.card.x);go('z',POINTS.card.z);interact();assert.ok(s().hasCard);
go('z',TRACK_Z);go('x',46.63);interact();
assert.equal(game.checkpoint.id,'gate');assert.equal(s().stage,'cover');
wait(WAVE.delay-.15);assert.equal(game.zombies.length,0);
wait(.24);assert.ok(game.zombies.length);
wait(7);assert.equal(game.death?.reason,'cover');
retry();assert.ok(!s().gateOpen);interact();
const cover=COVERS[2];
go('x',cover.x+.8,true);go('z',cover.z,true);go('x',cover.x+.06,true);press('toggleCrouch','KeyC');
assert.ok(game.hidden());
wait(1.4);
assert.ok(game.zombies.length);
mark('05-cover');
until(()=>game.zombies.every(z=>z.x<p().x-2),[],5,'zombies pass the recess');
assert.equal(game.death,null);
press('toggleCrouch','KeyC');go('x',cover.x+.8,true);go('z',TRACK_Z,true);go('x',77.25,true);
assert.equal(s().stage,'flood');assert.equal(game.checkpoint.id,'flood');

go('x',77.9);
const center=i=>BLOCKS[i].x+BLOCKS[i].w/2;
jumpTo('x',center(0));assert.equal(p().surface,'block-1');
wait(6.2);assert.equal(game.death,null,'first block is stable');
jumpTo('x',center(1));assert.equal(p().surface,'block-2');
wait(6.2);assert.equal(game.death?.reason,'flood');assert.ok(game.missing.has('block-2'));
retry();assert.equal(game.missing.size,0);
go('x',77.9);
for(let i=0;i<4;i++){jumpTo('x',center(i));assert.equal(p().surface,BLOCKS[i].id);}
assert.equal(press('jump','Space'),false);
press('toggleUmbrella','KeyR');wait(.68);mark('06-flood');wait(1.35);assert.ok(s().waterSpark);
jumpTo('x',center(4));assert.equal(p().surface,'block-5');
jumpTo('x',96.6);assert.equal(p().surface,'iron-landing');interact();
assert.equal(s().stage,'rain');assert.equal(game.checkpoint.id,'rain');
assert.ok(s().umbrella);

function climb(from,to,run){
  for(const f of FLIGHTS.slice(from,to)){
    const axis=f.dx?'x':'z',sign=f.dx||f.dz,start=f.dx?f.from.cx:f.from.cz;
    if(f.gap){
      go(axis,start+sign*(f.gap[0]-.23),run);
      if(f.i===1)mark('07-rainy-stairs');
      jumpTo(axis,start+sign*(f.gap[1]+1.18));
    }
    go(axis,f.dx?f.to.cx:f.to.cz,run);
    assert.equal(p().surface,'landing-'+(f.i+1));
    assert.equal(game.death,null);
  }
}
climb(0,4,false);
assert.equal(s().stage,'chase');
assert.equal(game.checkpoint.id,'chase');
press('toggleUmbrella','KeyR');
mark('08-chase');
climb(4,8,true);
go('x',97.05,true);interact();wait(.65);go('x',93.2,true);
assert.equal(s().stage,'street');assert.ok(game.ending);
wait(3.6);mark('09-exit-night');
wait(5.4);assert.ok(game.ending.complete);mark('10-escape-complete');
assert.equal(game.death,null);
console.log(process.argv.includes('--trace')?JSON.stringify(trace):
  'PASS: 3인칭 객차 암전, 우산, 전기, 구조물, 카드 경보, 은신, 발판 붕괴·방전, 계단 두 바퀴, 엔딩과 체크포인트.');
