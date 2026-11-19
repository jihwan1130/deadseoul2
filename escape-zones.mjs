/* Zone graph for EXIT 01 v3. Pure data plus propagation maths, so the whole
 * file is unit-testable without a renderer. Rect bounds are world space:
 * x along the carriage, y up, -z towards the escalators.
 * Zone types: 'quiet' | 'horde' | 'safe' | 'normal' | 'stair'.
 * Spawn points, horde anchors, vantage points and signal bars are authored here
 * but only consumed from Phase 2 (zone behaviour) and Phase 3 (phone) onward. */
import {TUNE as T} from './escape-tuning.mjs';

const rect=(x,z,w,d,y0=-1,y1=2.5)=>({x,z,w,d,y0,y1});
const spawn=(id,x,z,y,kind)=>({id,x,z,y,kind});
const floorPatch=(kind,x,z,w,d,y)=>({kind,x,z,w,d,y});

// `door` null means a permanent opening: still counts as "past an open door".
const link=(zone,at,door=null)=>({zone,at:{x:at[0],z:at[1],y:at[2]},door});

export const ZONES=Object.freeze([
  {id:'train-car',type:'quiet',cap:3,lit:true,signal:0,
    bounds:[rect(-18.2,-3.9,36.4,7.4,-1,2)],
    spawnPoints:[spawn('gangway-fore',8.1,1.88,.3,'door'),spawn('gangway-aft',-17.5,1.9,.3,'gangway'),spawn('cab-door',17.5,-1.9,.3,'cab')],
    noisyFloors:[floorPatch('glass',1.6,-2.4,2.8,2.4,.3)],
    signalSpots:[{x:12,z:-3.35,y:.3,radius:2.5,bars:1}],
    neighbors:[link('b2-platform',[12,-3.6,.3],12)]},

  {id:'b2-platform',type:'quiet',cap:6,lit:false,signal:0,
    bounds:[rect(-24,-12.1,76,8.3,-1,2.5)],
    spawnPoints:[spawn('track-west',-22.8,-4.6,.3,'track'),spawn('track-door-a',-12,-4.15,.3,'track'),
      spawn('track-door-b',0,-4.15,.3,'track'),spawn('track-east',50.8,-4.6,.3,'track')],
    // Broken glass on the platform in front of the down belt.
    noisyFloors:[floorPatch('glass',36,-11.6,3,1.2,.3)],
    neighbors:[link('train-car',[12,-3.6,.3],12),link('b2-evac',[10.7,-12.1,.3]),
      link('b2-office',[34.52,-12.15,.3],'s2-return'),link('b2-stairs',[40.4,-12.1,.3])]},

  {id:'b2-evac',type:'quiet',cap:2,lit:false,signal:0,
    bounds:[rect(9.6,-14.2,21.55,2.1),rect(18.1,-15.75,2.4,1.73),rect(25.4,-15.75,2.4,1.73)],
    spawnPoints:[spawn('evac-end',30.6,-13.3,.3,'door')],
    noisyFloors:[floorPatch('water',12.5,-14.2,7.5,1.3,.3),floorPatch('water',21.5,-14.2,6.5,1.3,.3)],
    neighbors:[link('b2-platform',[10.7,-12.1,.3]),link('b2-office',[30.95,-13.8,.3])]},

  {id:'b2-office',type:'safe',lit:true,signal:0,safeDoor:'s2-return',
    bounds:[rect(30.8,-17.6,5.4,4.1),rect(33.55,-13.8,1.96,1.7)],
    neighbors:[link('b2-evac',[30.95,-13.8,.3]),link('b2-platform',[34.52,-12.15,.3],'s2-return')]},

  {id:'b2-stairs',type:'stair',lit:false,signal:1,
    bounds:[rect(36.4,-26.1,8,14,-1,5.5)],
    neighbors:[link('b2-platform',[40.4,-12.1,.3]),link('b1-paid',[40.4,-26.1,4.3])]},

  {id:'b1-paid',type:'safe',lit:true,signal:2,
    bounds:[rect(30,-34.1,14.4,8,3.6,6.5)],
    vantagePoints:[{id:'vantage-gate',x:41,z:-30.8,y:4.3,target:'b1-east-hall',note:'개찰구 안쪽에서 대합실 조망'}],
    neighbors:[link('b2-stairs',[40.4,-26.1,4.3]),link('b1-east-hall',[41.2,-34.1,4.3],'ticket-gate')]},

  {id:'b1-east-hall',type:'horde',lit:false,signal:1,
    bounds:[rect(33,-50.1,11.4,16,3.6,6.5)],
    horde:{anchor:{x:39.5,z:-46.8,y:4.3},count:7,wanderRadius:4},
    vantagePoints:[{id:'vantage-corner',x:33.6,z:-41.4,y:4.3,target:'b1-east-hall',note:'복도 동쪽 모퉁이'}],
    detours:[{id:'core-alcove',via:[[41,-35.5],[36.5,-36.3],[33.2,-39.2]],note:'코어 벽 남쪽 알코브'}],
    edgeRoutes:[{id:'north-edge',via:[[41,-43],[35.5,-43.5],[33,-42]],note:'북쪽 가장자리 은밀 통과'}],
    lureTriggers:[{id:'found-phone',kind:'placed'},{id:'alarm-exit-3',kind:'fixed',trap:true},{id:'emergency-sms-2',kind:'scripted'}],
    neighbors:[link('b1-paid',[41.2,-34.1,4.3],'ticket-gate'),link('b1-arcade',[33,-42,4.3]),link('b1-exit-three',[40.2,-50.1,4.3])]},

  {id:'b1-arcade',type:'normal',lit:true,signal:0,
    bounds:[rect(16,-50.1,17,16,3.6,6.5)],
    neighbors:[link('b1-east-hall',[33,-42,4.3]),link('b1-lobby',[16,-42,4.3])]},

  {id:'b1-lobby',type:'quiet',cap:4,lit:false,signal:0,
    bounds:[rect(-20,-50.1,36,16,3.6,6.5)],
    spawnPoints:[spawn('wc-door',-19.3,-36.5,4.3,'door'),spawn('staff-back',3.5,-35.5,4.3,'door'),
      // In the gap between the pharmacy (x 5..15) and the houseware shop (x 18..30),
      // kept west of the arcade boundary at x = 16.
      spawn('vent-west',-16,-44.6,4.3,'vent'),spawn('vent-arcade',15.7,-36.2,4.3,'vent')],
    noisyFloors:[floorPatch('glass',4.8,-41,5.5,1.6,4.3)],
    neighbors:[link('b1-arcade',[16,-42,4.3]),link('b1-west',[-15.5,-34.1,4.3]),link('b1-exit-two',[-20,-46.1,4.3])]},

  {id:'b1-west',type:'normal',lit:false,signal:0,
    bounds:[rect(-20,-34.1,9,8,3.6,6.5)],
    neighbors:[link('b1-lobby',[-15.5,-34.1,4.3]),link('b1-exit-one',[-15.5,-26.1,4.3])]},

  {id:'b1-exit-one',type:'stair',lit:false,signal:3,
    bounds:[rect(-19.6,-26.1,8.2,8,3.6,9.5),rect(-20,-18.1,9,5.5,7.4,10)],
    neighbors:[link('b1-west',[-15.5,-26.1,4.3])]},

  {id:'b1-exit-two',type:'stair',lit:false,signal:0,
    bounds:[rect(-26,-49.1,6,6,3.6,9.5),rect(-29,-49.1,3,6,6.4,9.5)],
    neighbors:[link('b1-lobby',[-20,-46.1,4.3])]},

  {id:'b1-exit-three',type:'stair',lit:false,signal:0,
    bounds:[rect(36.8,-56.1,7.2,6,3.6,9.5),rect(36.4,-59.1,8,3,6.4,9.5)],
    neighbors:[link('b1-east-hall',[40.2,-50.1,4.3])]},

  {id:'street-store',type:'safe',lit:true,signal:4,safeDoor:'store-door',
    bounds:[rect(148.24,-59.75,9.5,5.65,-1,4.5)],
    neighbors:[link('street-road',[153,-54,.3],'store-door')]},

  {id:'street-under-stairs',type:'stair',lit:false,signal:1,
    bounds:[rect(104,-27,4,9,-4.5,1.2),rect(131,-58,4,9,-4.5,1.2)],
    neighbors:[link('street-road',[106,-19,.3]),link('street-road',[133,-57,.3]),
      link('street-underpass',[106,-26.6,-3.7]),link('street-underpass',[133,-49.4,-3.7])]},

  {id:'street-underpass',type:'quiet',cap:4,lit:false,signal:0,
    bounds:[rect(103.5,-48.5,5,21.5,-4.5,-1),rect(103.5,-49.5,32,4.5,-4.5,-1)],
    spawnPoints:[spawn('kiosk-shutter',104.66,-37.8,-3.7,'shutter'),spawn('drain-south',107.2,-30.2,-3.7,'drain'),
      // At the foot of the north stairs, inside the cross corridor rather than
      // inside the stair zone itself.
      spawn('drain-cross',120.5,-47.8,-3.7,'drain'),spawn('stair-dark-north',132.5,-47.2,-3.7,'stair')],
    noisyFloors:[floorPatch('water',104.2,-45.5,3.6,3,-3.7),floorPatch('water',112,-50.3,6,3.4,-3.7)],
    neighbors:[link('street-under-stairs',[106,-26.6,-3.7]),link('street-under-stairs',[133,-49.4,-3.7])]},

  {id:'plaza',type:'horde',lit:true,signal:4,
    bounds:[rect(178,-46,34,32,-1,5)],
    horde:{anchor:{x:186.5,z:-26,y:.3},count:12,wanderRadius:4},
    vantagePoints:[{id:'vantage-cargo',x:195,z:-36.6,y:.3,target:'plaza',note:'진입 직후 낮은 화물 뒤'}],
    lureTriggers:[{id:'bus-horn',kind:'scripted'},{id:'plaza-alarm',kind:'fixed'}],
    neighbors:[]},

  {id:'street-road',type:'horde',lit:true,signal:4,
    bounds:[rect(79,-62,99,51,-1.2,8)],
    horde:{anchor:{x:109.1,z:-33.6,y:.3},count:12,wanderRadius:4.5},
    vantagePoints:[{id:'vantage-exit',x:88,z:-17.3,y:.3,target:'street-road',note:'1번 출구 밖 인도'},
      {id:'vantage-taxi',x:98,z:-24.75,y:1.8,target:'street-road',note:'택시 지붕'}],
    detours:[{id:'overpass',via:[[128.75,-18],[128.75,-52],[136,-58]],note:'육교'},
      {id:'underpass',via:[[106,-16],[106,-47],[133,-57]],note:'지하보도'}],
    lureTriggers:[{id:'street-alarm',kind:'fixed'},{id:'street-alarm-2',kind:'fixed'}],
    neighbors:[link('street-under-stairs',[106,-19,.3]),link('street-under-stairs',[133,-57,.3]),
      link('street-store',[153,-54,.3],'store-door')]},
].map(z=>Object.freeze({cap:0,signal:0,spawnPoints:[],noisyFloors:[],vantagePoints:[],detours:[],edgeRoutes:[],lureTriggers:[],signalSpots:[],neighbors:[],...z})));

export const ZONE_BY_ID=new Map(ZONES.map(z=>[z.id,z]));
// Resolution order matters: the first rect that contains the point wins, so
// stairs and interiors are listed before the open areas that overlap them.
const ORDER=['street-store','street-under-stairs','street-underpass','plaza','street-road',
  'b2-evac','b2-office','b2-stairs','b1-exit-one','b1-exit-two','b1-exit-three',
  'b1-paid','b1-east-hall','b1-arcade','b1-lobby','b1-west','train-car','b2-platform'];
const RESOLVE=ORDER.map(id=>ZONE_BY_ID.get(id));
if(RESOLVE.some(z=>!z))throw new Error('escape-zones: resolution order does not match ZONES');

const inRect=(r,p)=>p.x>=r.x&&p.x<=r.x+r.w&&p.z>=r.z&&p.z<=r.z+r.d&&p.y>=r.y0&&p.y<=r.y1;
export function zoneAt(p){
  for(const zone of RESOLVE)for(const r of zone.bounds)if(inRect(r,p))return zone;
  return null;
}
export const zoneIdAt=p=>zoneAt(p)?.id??null;
export const isLit=p=>zoneAt(p)?.lit??true;

export function noisyFloorAt(p){
  const zone=zoneAt(p);if(!zone)return null;
  for(const f of zone.noisyFloors)if(p.x>=f.x&&p.x<=f.x+f.w&&p.z>=f.z&&p.z<=f.z+f.d&&Math.abs(p.y-f.y)<.6)return f;
  return null;
}

/* Breadth-first spread of one noise event. `locked(id)` reports closed doors.
 * Returns zoneId -> {factor, at}. `at` is the doorway an enemy may walk to when
 * the sound only reached it through a closed door; null means "walk to the source". */
export function spread(fromId,locked=()=>false){
  const reached=new Map([[fromId,{factor:1,at:null}]]);
  if(!ZONE_BY_ID.has(fromId))return reached;
  const queue=[fromId];
  while(queue.length){
    const id=queue.shift(),here=reached.get(id);
    for(const n of ZONE_BY_ID.get(id)?.neighbors??[]){
      const closed=n.door!=null&&locked(n.door);
      const factor=here.factor*(closed?T.ZONE_SPREAD_CLOSED:T.ZONE_SPREAD_OPEN);
      if(factor<T.ZONE_SPREAD_CUTOFF-1e-9)continue;
      // Inherit a muffling doorway from upstream so a closed door never leaks
      // an exact source position two rooms away.
      const at=closed?n.at:here.at;
      const previous=reached.get(n.zone);
      if(previous&&(previous.factor>factor||previous.factor===factor&&(!previous.at||at)))continue;
      reached.set(n.zone,{factor,at});queue.push(n.zone);
    }
  }
  return reached;
}

export const SPAWN_POINTS=Object.freeze(ZONES.flatMap(z=>z.spawnPoints.map(p=>Object.freeze({...p,zone:z.id}))));
export const HORDE_ZONES=Object.freeze(ZONES.filter(z=>z.type==='horde'));
export const QUIET_ZONES=Object.freeze(ZONES.filter(z=>z.type==='quiet'));
