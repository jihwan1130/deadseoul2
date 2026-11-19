import {TUNE} from './escape-tuning.mjs';

const floor=(id,x,z,w,d,y=.3,more={})=>({id,x,z,w,d,y,chapter:true,...more});
const solid=(id,x,z,w,d,bottom=.3,top=3.3,more={})=>({id,x,z,w,d,bottom,top,chapter:true,...more});
const point=(id,name,x,z,y=.3,more={})=>({id,name,x,z,y,...more});

export const EXIT_RELEASES=Object.freeze([
  point('release-a','복도 비상 해제함',16.5,-39.2,4.3,{route:'A'}),
  point('release-b','약국 수동 레버',11.4,-35.42,4.3,{route:'B',shop:'pharmacy'}),
]);
export const ALT_RELEASES=Object.freeze([
  point('release-a','복도 비상 해제함',27.4,-41.15,4.3,{route:'A'}),
  point('release-b','약국 수동 레버',7.65,-37.64,4.3,{route:'B',shop:'pharmacy'}),
]);
export const RESCUE=point('books-shutter','서점 셔터',26.5,-45.05,4.3);
export const OFFICE_SWITCH=point('office-panel','관리실 셔터 스위치',33.67,-16.85);
export const BUS=point('evac-bus','대피 버스 탑승',195,-41.7);
export const STREET_ALARM=point('street-alarm','경보 차량 문',85.8,-27.3);
export const PLAZA_ALARM=point('plaza-alarm','경보 차량',206.3,-24);
export const INSIDE_STORE={x:148.24,z:-59.75,w:9.5,d:5.65};
export const STAGES={1:'지하철 객차',2:'B2 승강장',3:'B1 로비·상가',4:'지상 사거리',5:'대피 집결지'};
export const IN_ZONE=(p,r)=>p.x>=r.x&&p.x<=r.x+r.w&&p.z>=r.z&&p.z<=r.z+r.d;
export const STREET='street',PLAZA='plaza';
export const exteriorSection=p=>p.x>=178?PLAZA:p.x>=79?STREET:null;
export const CHECKPOINTS=Object.freeze([
  null,{stage:1,x:12,z:-2.63,y:.3}, {stage:2,x:32.1,z:-14.35,y:.3}, {stage:2,x:34.6,z:-12.65,y:.3},
  {stage:3,x:41.2,z:-32.7,y:4.3},{stage:3,x:25.5,z:-42.35,y:4.3},
  {stage:4,x:88,z:-17.3,y:.3},{stage:4,x:153,z:-57.3,y:.3},{stage:5,x:195,z:-36.6,y:.3},
]);

export const BARRICADES=Object.freeze([
  point('defense-left','왼쪽 정류장',189.47,-35.55,.3,{xWall:188.8,zWall:-36.55,w:.45,d:4.8}),
  point('defense-center','가운데 도로',195,-32.5,.3,{xWall:195,zWall:-31.95,w:5,d:.45}),
  point('defense-right','오른쪽 골목',200.53,-35.55,.3,{xWall:201.2,zWall:-36.55,w:.45,d:4.8}),
]);

export const APPLIANCES=Object.freeze([
  point('train-close','객차 연결문 닫기',8.05,1.84,.3,{stage:1,target:[8.1,0],range:1.45}),
  point('office-drop','비상 방화 셔터 내리기',32.15,-14.75,.3,{stage:2,target:[31.1,-13.68],range:1.4}),
  point('reverse-belt','정지된 하행 에스컬레이터 역가동',34.8,-45.1,4.3,{stage:3,target:[34.7,-47.9],range:2.6}),
  point('street-car-door','차량 문 밀치기',112.25,-27.8,.3,{stage:4,target:[112.3,-26.8],range:1.65,stun:true}),
]);

export const PICKUPS=Object.freeze([
  point('tunnel-bottle','유리병',11.2,-11.12,.3,{tool:'bottle'}),
  point('b1-bottle','유리병',30.7,-41.9,4.3,{tool:'bottle'}),
  point('shop-extinguisher','소화기',-6.6,-46.9,4.3,{tool:'extinguisher'}),
  point('pharmacy-bandage','붕대',8.5,-35.8,4.3,{tool:'bandage'}),
  point('taxi-remote','차량 리모컨 키',98.6,-23.2,.3,{tool:'remote'}),
  point('street-bandage','붕대',153.1,-57.7,.3,{tool:'bandage'}),
  point('street-bottle','유리병',154.4,-57.7,.3,{tool:'bottle'}),
  point('plaza-extinguisher','소화기',196.8,-33.8,.3,{tool:'extinguisher'}),
  point('plaza-bottle-1','유리병',191.2,-36.95,.3,{tool:'bottle'}),
  point('plaza-bottle-2','유리병',199.1,-36.93,.3,{tool:'bottle'}),
]);

export const JOURNALS=Object.freeze([
  point('log-1','근무일지 1',16.65,1.25,.3,{text:'출근 시간인데 승강장 CCTV에 쓰러진 승객이 보였다. 반대편 승객들이 도와주려다 같이 쓰러졌다. 119가 통화 중이라 역무실 전화까지 꺼내 들었다.'}),
  point('log-2','근무일지 2',29.7,-13.02,.3,{text:'선로 대피통로를 마지막으로 확인했다. 손전등을 비춰도 고개를 돌리지 않는데, 구두 뒤축 소리에는 곧장 달려왔다. 통로를 지날 사람에게 뛰지 말라고 방송해야겠다.'}),
  point('log-3','근무일지 3',34.55,-16.6,.3,{text:'방화복을 입은 대원이 유리 앞을 지나갔다. 몇 번이나 부르는데 헬멧 안에서는 대답이 없었다. 출입문이 휘어지는 소리를 듣고 관리실 문을 잠갔다.'}),
  point('log-4','근무일지 4',38.2,-36.9,4.3,{text:'휴대전화에 딸이 남긴 부재중 전화가 있다. 역사 방송으로 한 사람이라도 내보내면 나도 어딘가에서 그 애를 만날 수 있겠지. 1번 출구 비상 잠금이 걸렸으니 보조 장치를 알려주자.'}),
  point('log-5','근무일지 5',17.4,-38.3,4.3,{text:'서점 셔터 안에서 학생 목소리가 난다. 내가 직접 가려 했는데 무거운 발걸음이 다시 방송실 쪽으로 온다. 내가 못 나가도 사람들이 들을 수 있게 마지막 안내를 녹음할 생각이다.'}),
  point('log-6','근무일지 6',104.7,-38.3,-3.7,{text:'지하보도 매점 안에 대피 차량의 무전 번호를 남긴다. 구청 앞 버스 무전 주파수에 녹음해 두겠다. 이 메모를 보는 사람은 지상에 올라가면 그 방송을 꼭 들어 주기 바란다.'}),
]);

export const STREET_CARS=Object.freeze([
  [86,-29,4.4,2.2,1.5,'alarm'],[98,-24.75,4.2,2.15,1.5,'taxi'],[103,-29,4.1,2.05,1.45],[112,-29.3,4.2,2.2,1.5],
  [119,-26.3,4.2,2.1,1.45],[129,-27.2,4.4,2.0,1.52],[143,-26.4,10.8,2.6,2.8,'bus'],[153,-30,4,2.2,1.55],
  [92.1,-42.9,4.2,2.05,1.55],[104.3,-44,4.2,2.2,1.5],[113.7,-42,4.3,2.2,1.52],[125.5,-43.1,4.15,2.1,1.5],
  [141,-44.2,4.2,2.2,1.55],[149.8,-46.25,10.8,2.6,2.7,'bus'],
].map(([x,z,w,d,height,kind],i)=>({id:`car-${i}`,x,z,w,d,height,kind})));

// The two recessed entrances are omitted from the surface slabs. The tunnel can then
// run below the road without making the stairs or overhead floor ambiguous.
const streetFloors=[
  floor('street-south-west',80,-21,24,9),floor('street-south-east',108,-21,52,9),floor('street-south-front',104,-18,4,6),
  floor('street-road-mid',80,-49,80,22),floor('street-road-south-west',80,-27,24,6),floor('street-road-south-east',108,-27,52,6),
  floor('street-road-north-west',80,-51,51,2),floor('street-road-north-east',135,-51,25,2),
  floor('street-north-west',80,-61,51,10),floor('street-north-east',135,-61,25,10),floor('street-north-end',131,-61,4,3),
  floor('under-south-stairs',104,-27,4,9,-3.7,{rise:4,riseAxis:'z+'}),
  floor('under-long',104,-48,4,21,-3.7),floor('under-cross',104,-49,31,4,-3.7),floor('under-north-stairs',131,-58,4,9,-3.7,{rise:4,riseAxis:'z-'}),
  floor('walkway-south',127,-25.6,3.5,9.6,.3,{rise:5,riseAxis:'z-',runnerSafe:true}),
  floor('walkway-top',127,-48.3,3.5,22.7,5.3,{runnerSafe:true}),
  floor('walkway-north',127,-58,3.5,9.7,.3,{rise:5,riseAxis:'z+',runnerSafe:true}),
];

for(const car of STREET_CARS){
  streetFloors.push(floor(`${car.id}-roof`,car.x-car.w/2,car.z-car.d/2,car.w,car.d,.3+car.height,{runnerSafe:true}));
  // Clear jump-free access at one end of each car. Inaccessible bumper sides retain collision.
  const run=car.height*1.8;
  streetFloors.push(floor(`${car.id}-ramp`,car.x-car.w/2-run,car.z-.48,run,.96,.3,{rise:car.height,riseAxis:'x+',runnerSafe:true}));
}

export const EXTRA_FLOORS=Object.freeze([
  floor('b2-evac-entry',9.6,-14.2,2.2,2.36),floor('b2-evac-tunnel',9.6,-14.2,21.55,1.77),
  floor('b2-listener-bay-1',18.1,-15.75,2.4,1.72),floor('b2-listener-bay-2',25.4,-15.75,2.4,1.72),
  floor('b2-office',30.8,-17.6,5.4,4.1),floor('b2-office-exit',33.55,-13.8,1.96,2),
  ...streetFloors,floor('evac-plaza',180,-45,30,30),
]);

export const EXTRA_SOLIDS=Object.freeze([
  solid('s2-shutter',42.5,-14.83,3,.28,.3,3.8,{lock:true}),
  solid('s2-return',34.52,-12.15,1.94,.24,.3,3.3,{lock:true}),
  solid('s2-tunnel-south',21.3,-12.43,19.1,.13),
  solid('s2-office-east',36.2,-15.57,.2,4.1),solid('s2-office-north',33.5,-17.6,5.4,.16),
  solid('s2-office-glass',30.8,-16.0,.16,3.12,.3,3.3,{glass:true}),
  solid('s2-office-front-a',32.14,-13.49,2.65,.15),solid('s2-office-front-b',35.84,-13.49,.67,.15),
  solid('s3-rescue',26.5,-45.64,1.99,.13,4.3,7.32,{lock:true}),
  ...[[-39.5,81.5,15],[-39.5,118.5,44],[-39.5,150.5,20]].map(([z,x,w])=>solid('median',x,z,w,.72,.1,2.55)),
  solid('under-wall-west',103.93,-37.4,.16,19.2,-3.7,.1),solid('under-wall-east',108.07,-36.3,.16,16.5,-3.7,.1),
  solid('under-wall-south',119.35,-44.97,22.6,.15,-3.7,.1),solid('under-wall-north',118.05,-49.07,28.1,.15,-3.7,.1),
  solid('store-back',153,-60,10,.28,.3,3.7),solid('store-east',158,-57,.25,6,.3,3.7),solid('store-west',148,-57,.25,6,.3,3.7),
  solid('store-south',149.75,-54,3.5,.28,.3,3.7),solid('store-south',156.25,-54,3.5,.28,.3,3.7),
  ...STREET_CARS.map(c=>solid(c.id,c.x,c.z,c.w,c.d,.36,.3+c.height,{car:true})),
  solid('bus',195,-43.6,11,2.7,.3,3.45),solid('plaza-car',206.2,-25.4,4.2,2.1,.3,1.8),
  ...[188.8,201.2].flatMap(x=>[solid('defense-fixed',x,-40.65,.45,3.65,.3,2.5),solid('defense-fixed',x,-33.04,.45,2.25,.3,2.5)]),
  ...[190.67,199.33].map(x=>solid('defense-fixed',x,-31.95,3.76,.45,.3,2.5)),
  ...[191.4,198.6].map(x=>solid('defense-fixed',x,-42.28,5.25,.38,.3,2.5)),
  ...BARRICADES.map(b=>solid(b.id,b.xWall,b.zWall,b.w,b.d,.3,2.5,{lock:true})),
]);

const zed=(key,x,z,behavior,section,extra={})=>({key,x,z,behavior,section,type:'worker',y:.3,...extra});
export const EXTRA_ZOMBIES=Object.freeze([
  zed('train-practice',8.1,0,'walker','train',{type:'commuter',practice:true,angle:Math.PI/2}),
  zed('listener-b2-east',19.3,-15.12,'listener','before-gate',{type:'commuter'}),
  zed('listener-b2-west',26.55,-15.12,'listener','before-gate',{type:'teen'}),
  zed('office-fire-teaser',29.45,-16.8,'firesuit','before-gate',{teaser:true}),
  zed('street-walker-west',91.5,-26.1,'walker',STREET,{type:'office'}),zed('street-walker-east',139.2,-27,'walker',STREET,{type:'commuter'}),
  ...Array.from({length:12},(_,i)=>zed(`street-horde-${i}`,107.1+i%4*1.35,-34.8+Math.floor(i/4)*1.2,'horde',STREET,{group:'street-horde',type:['commuter','worker','office','teen'][i%4]})),
  zed('street-runner-1',126.2,-24,'runner',STREET,{type:'teen'}),zed('street-runner-2',136.5,-32.4,'runner',STREET,{type:'office'}),
  ...[[105.2,-31.5],[107,-42.4],[125,-47.8]].map(([x,z],i)=>zed(`under-listener-${i}`,x,z,'listener',STREET,{y:-3.7,type:'commuter'})),
  ...Array.from({length:9},(_,i)=>zed(`plaza-walker-${i}`,182.5+i%3*4.3,-28+Math.floor(i/3)*2.2,'walker',PLAZA,{type:i===0?'worker':['commuter','office','teen'][i%3],barricade:i%3})),
  zed('plaza-fire',206,-27,'firesuit',PLAZA,{at:TUNE.S5_EVENT_FIRE,barricade:2}),
  zed('plaza-runner-1',194,-31.1,'runner',PLAZA,{at:TUNE.S5_EVENT_RUNNERS,barricade:1}),zed('plaza-runner-2',197,-31.05,'runner',PLAZA,{at:TUNE.S5_EVENT_RUNNERS,barricade:1}),
]);

export const STATION_WALL_GAPS=[{x:10.7,w:2.2},{x:34.52,w:1.94}];
export const ROUTE_SIGN=point('release-sign','1번 출구 · 복도 해제함 A / 약국 레버 B',41.4,-36.3,4.3);
export const UNDER_SHOP=point('under-shop','지하보도 매점 셔터',104.66,-37.8,-3.7,{id:'under-shop',kind:'hide',front:1,w:.8,d:.55});
