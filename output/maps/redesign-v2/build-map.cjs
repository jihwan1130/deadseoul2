/* Design artifacts only. Does not import or modify the game's active scene. */
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const os = require('node:os');
const {spawn} = require('node:child_process');
const assert = require('node:assert/strict');
const base = __dirname;
const root = path.resolve(base, '../../..');
const pause = ms => new Promise(r => setTimeout(r, ms));

function planSVG(L) {
  const X=x=>160+(x+24)*20, Z=z=>210+(z+26.1)*20;
  const rect=(x,z,w,d,fill,stroke='#8f9d9f',extra='')=>`<rect x="${X(x)}" y="${Z(z)}" width="${w*20}" height="${d*20}" fill="${fill}" stroke="${stroke}" stroke-width="2" ${extra}/>`;
  const t=(x,y,s,size=22,color='#e4e9e4',extra='')=>`<text x="${x}" y="${y}" font-size="${size}" fill="${color}" ${extra}>${s}</text>`;
  const line=(x1,y1,x2,y2,color='#66777b',extra='')=>`<path d="M${x1},${y1} L${x2},${y2}" stroke="${color}" fill="none" ${extra}/>`;
  const blocks=[];
  blocks.push(`<svg xmlns="http://www.w3.org/2000/svg" width="2160" height="1400" viewBox="0 0 2160 1400"><defs>
    <pattern id="floor" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="#3e4a4b"/><path d="M20 0H0V20" fill="none" stroke="#536061" stroke-width=".7"/></pattern>
    <pattern id="trainfloor" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="#53605d"/><path d="M16 0H0V16" fill="none" stroke="#66736f" stroke-width=".5"/></pattern>
    <pattern id="steps" width="160" height="9" patternUnits="userSpaceOnUse"><rect width="160" height="9" fill="#444c50"/><path d="M0 1H160" stroke="#a6b3b4" stroke-width="2"/></pattern>
    <marker id="arrow" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0L9 5L0 10Z" fill="#75d7d1"/></marker>
    <marker id="whitearrow" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0L9 5L0 10Z" fill="#dce4e0"/></marker>
    <style>text{font-family:'Malgun Gothic','Noto Sans KR',sans-serif} .bold{font-weight:700}</style>
  </defs><rect width="2160" height="1400" fill="#11191e"/>`);
  blocks.push(t(74,69,'DEAD:SEOUL',27,'#8caaa9','font-weight="700" letter-spacing="3"'));
  blocks.push(t(74,119,'새 맵 배치도 — 긴 승강장 + 직각 에스컬레이터',38,'#edf0e7','class="bold"'));
  blocks.push(t(74,158,'설계안 v2 · 실제 게임 적용 전 · 치수는 기존 월드 단위 · 2026.11.09',20,'#a5b6b6'));
  // Main floors share exact coordinates with the specification.
  for(const f of [L.corridor,L.lowerLanding,L.upperLanding])blocks.push(rect(f.x,f.z,f.w,f.d,'url(#floor)'));
  blocks.push(rect(L.train.x,L.train.z,L.train.w,L.train.d,'url(#trainfloor)','#b7c1bc'));
  for(const lane of [L.escalators.leftLane,L.escalators.rightLane])blocks.push(rect(lane.minX,-23.1,lane.maxX-lane.minX,8,'url(#steps)','#a3afb0'));
  for(const rail of L.escalators.rails)blocks.push(rect(rail.x-rail.w/2,-23.1,rail.w,8,'#1a282f','#c4cfcb'));
  // North wall with the right-hand opening.
  blocks.push(line(X(-24),Z(-12.1),X(36.4),Z(-12.1),'#d6dcd3','stroke-width="7"'));
  blocks.push(line(X(44.4),Z(-12.1),X(52),Z(-12.1),'#d6dcd3','stroke-width="7"'));
  blocks.push(line(X(-24),Z(-12.1),X(-24),Z(-3.8),'#d6dcd3','stroke-width="7"'));
  blocks.push(line(X(52),Z(-12.1),X(52),Z(-3.8),'#d6dcd3','stroke-width="7"'));
  // Screen doors are interrupted at the three aligned train doors only.
  const ranges=[[-24,-12.95],[-11.05,-.95],[.95,11.05],[12.95,52]];
  for(const [a,b] of ranges){
    blocks.push(line(X(a),Z(-3.8),X(b),Z(-3.8),'#9bb4b8','stroke-width="6"'));
    for(let x=a+.7;x<b;x+=1.8)blocks.push(line(X(x),Z(-4.05),X(x),Z(-3.55),'#202c32','stroke-width="3"'));
  }
  blocks.push(line(X(-23.5),Z(-4.6),X(51.5),Z(-4.6),'#a89e55','stroke-width="4"'));
  for(const d of L.doors){
    blocks.push(rect(d.x-d.w/2,-3.8,d.w,.5,d.id===3?'#267d88':'#f2cd4d',d.id===3?'#75d7d1':'#f2cd4d'));
    const x=X(d.x);
    if(d.id!==3){
      blocks.push(`<path d="M${x-13},${Z(-3.8)-9}l26,25m0,-25l-26,25" stroke="#151f25" stroke-width="4"/>`);
    }
    blocks.push(`<rect x="${x-84}" y="${Z(-5.3)-22}" width="168" height="29" rx="3" fill="#243339"/>`);
    blocks.push(t(x,Z(-5.3),d.id===3?'3번 · 탈출구':d.id+'번 · 잔해 봉쇄',18,d.id===3?'#9ce4df':'#f2cd4d','text-anchor="middle"'));
  }
  // Furnishings stay on the wall, away from the main route.
  for(const x of [-20,-7,6,20,30])blocks.push(rect(x,-11.55,2.6,.65,'#4a788c','#7693a0'));
  for(const x of [-15,1,16,27,48])blocks.push(rect(x,-11.6,.9,.7,'#697473','#b1bbb1'));
  for(const [a,b] of [[-17,-13.3],[-10.7,-1.3],[1.3,10.7],[13.3,17]])for(const z of [-2.9,2.35]){
    blocks.push(rect(a,z,b-a,.5,'#36688a','#7594a8'));
    for(let x=a+.5;x<b;x+=.65)blocks.push(line(X(x),Z(z),X(x),Z(z+.5),'#a2b4bc','stroke-width="1"'));
  }
  const route=L.mainRoute.map(([x,z])=>[X(x),Z(z)]);
  blocks.push(`<polyline points="${route.map(p=>p.join(',')).join(' ')}" fill="none" stroke="#75d7d1" stroke-width="5" stroke-linejoin="round" marker-end="url(#arrow)"/>`);
  for(const i of [1,2,3,4]){
    const p=route[i-1],q=route[i];const a=[p[0]+(q[0]-p[0])*.57,p[1]+(q[1]-p[1])*.57];
    const b=[p[0]+(q[0]-p[0])*.64,p[1]+(q[1]-p[1])*.64];
    blocks.push(line(...a,...b,'#75d7d1','stroke-width="5" marker-end="url(#arrow)"'));
  }
  blocks.push(`<circle cx="${route[0][0]}" cy="${route[0][1]}" r="8" fill="#bdeee5"/>`);
  blocks.push(t(X(-16.4),Z(.65),'기존 객차 36 × 6.6',24,'#d8e2d7','class="bold"'));
  blocks.push(t(X(-19),Z(-9.8),'긴 승강장 통로 76 × 8.3',25,'#e8ebe2','class="bold"'));
  blocks.push(t(X(-19),Z(-8.3),'뒤쪽: 역사 내부 벽 / 앞쪽: 유리 스크린도어',19,'#b4c3be'));
  blocks.push(t(X(26),Z(-6.4),'우측으로 진행',19,'#b5e6df'));
  blocks.push(t(X(-16),Z(5.1),'객차 좌표·크기·튜토리얼 유지',19,'#97a8aa'));
  // Dimensions and north indicator.
  const dimY=Z(-12.1)-42;
  blocks.push(line(X(-24),dimY,X(52),dimY,'#7c9293'));
  for(const x of [-24,52])blocks.push(line(X(x),dimY-7,X(x),dimY+7,'#7c9293','stroke-width="2"'));
  blocks.push(t(710,dimY-12,'76 world units',17,'#9aafb0','text-anchor="middle"'));
  blocks.push(line(109,332,109,255,'#9aafb0','stroke-width="2" marker-end="url(#whitearrow)"'));
  blocks.push(t(109,239,'-Z',18,'#b5c5c3','text-anchor="middle"'));
  blocks.push(t(86,363,'+X →',18,'#b5c5c3'));
  // Escalator labels and lane directions; one static direction per lane.
  blocks.push(line(X(38.3),Z(-21.6),X(38.3),Z(-16.2),'#dce4e0','stroke-width="3" marker-end="url(#whitearrow)"'));
  blocks.push(line(X(42.5),Z(-16.2),X(42.5),Z(-21.6),'#dce4e0','stroke-width="3" marker-end="url(#whitearrow)"'));
  blocks.push(t(X(38.3),Z(-24.45),'하행',18,'#e8ece7','text-anchor="middle"'));
  blocks.push(t(X(42.5),Z(-24.45),'상행',18,'#e8ece7','text-anchor="middle"'));
  // Future connection is deliberately outside the floor polygon.
  blocks.push(`<rect x="${X(34.4)}" y="${Z(-28.3)}" width="240" height="42" fill="#172229" stroke="#6c8085" stroke-width="2" stroke-dasharray="6 6"/>`);
  blocks.push(t(X(40.4),Z(-27.0),'다음 상층 연결 · 미구현',16,'#a8b8b8','text-anchor="middle"'));
  blocks.push(line(X(36.4),Z(-26.1),X(44.4),Z(-26.1),'#c9c9a8','stroke-width="4" stroke-dasharray="7 5"'));
  // Leader notes occupy the negative space to the right of the connector.
  blocks.push(line(X(44.4),Z(-24.7),1660,Z(-24.7),'#647e84'));
  blocks.push(t(1680,Z(-25.05),'상부 랜딩',23,'#e4eae3','class="bold"'));
  blocks.push(t(1680,Z(-23.75),'Y 4.3 / 다음 구간 전 경계 처리',18,'#a7b9b7'));
  blocks.push(line(X(44.4),Z(-19.6),1660,Z(-19.6),'#647e84'));
  blocks.push(t(1680,Z(-20.0),'정지한 에스컬레이터 2줄',23,'#e4eae3','class="bold"'));
  blocks.push(t(1680,Z(-18.65),'왼쪽 하행 · 오른쪽 상행 표지',18,'#a7b9b7'));
  blocks.push(t(1680,Z(-17.35),'양쪽 모두 직접 걸어 양방향 이동',18,'#a7b9b7'));
  blocks.push(t(1680,Z(-16.05),'수평 8 / 상승 4 / 자동 이동 없음',18,'#a7b9b7'));
  const cx=X(42.5),cy=Z(-13.3);
  blocks.push(`<circle cx="${cx}" cy="${cy}" r="24" fill="#111f26" stroke="#75d7d1" stroke-width="2"/>`);
  blocks.push(t(cx,cy+7,'V',23,'#b2eae2','text-anchor="middle" class="bold"'));
  blocks.push(line(cx+26,cy,1722,cy,'#647e84'));
  blocks.push(t(1742,cy-7,'직각 전환부',23,'#e3eae2','class="bold"'));
  blocks.push(t(1742,cy+24,'V → 90° 시점',19,'#b2eae2'));
  blocks.push(t(1742,cy+53,'강제 회전 없음',17,'#9aaead'));
  // Door legend immediately under map.
  blocks.push(`<rect x="1260" y="789" width="22" height="13" fill="#f2cd4d"/>`);
  blocks.push(t(1296,802,'노랑: 1·2번문 통과 불가',19,'#c3cfc6'));
  blocks.push(line(1260,832,1285,832,'#75d7d1','stroke-width="4"'));
  blocks.push(t(1296,839,'청록: 3번문부터 이어지는 주 경로',19,'#c3cfc6'));
  blocks.push(t(1260,875,'점선 상층은 접속 계획이며 플레이 바닥이 아닙니다.',17,'#8ea3a5'));
  blocks.push(line(74,927,2086,927,'#40545b'));
  blocks.push(t(74,978,'V 한 번 = 90° 회전',29,'#e7eee5','class="bold"'));
  blocks.push(t(74,1013,'저각도 횡스크롤 구도를 유지하고 카메라만 인물 주위를 공전합니다.',20,'#abbfbc'));
  const cams=[['0°','카메라 +Z','D → +X','승강장 진행'],['90°','카메라 +X','D → -Z','에스컬레이터 상승'],['180°','카메라 -Z','D → -X','반대 측면'],['270°','카메라 -X','D → +Z','에스컬레이터 하강']];
  cams.forEach((c,i)=>{
    const x=85+i*514;
    if(i)blocks.push(line(x-28,1044,x-28,1210,'#334a52'));
    blocks.push(t(x,1074,c[0],32,i===1?'#75d7d1':'#d9e4da','class="bold"'));
    blocks.push(t(x+102,1074,c[1],20,'#9fb7b5'));
    blocks.push(t(x,1120,c[2],23,'#e0e9df','class="bold"'));
    blocks.push(t(x,1160,c[3],20,'#a9bfba'));
    blocks.push(t(x,1200,i===3?'다음 V → 0°':`다음 V → ${cams[i+1][0]}`,18,'#7e9d9e'));
  });
  blocks.push(t(74,1270,'제안: 약 0.32초 회전 · 반복/보간 중 입력 무시 · 회전 완료 후 이동키를 놓으면 새 방향으로 조작',20,'#aabfba'));
  blocks.push(t(74,1310,'도면은 설계 자료입니다. 3번문은 실제 게임에서 튜토리얼 조건을 완료한 뒤 열립니다.',18,'#819a9d'));
  blocks.push(t(74,1351,'출처: 사용자 스케치 2번 + 승강장·에스컬레이터 사진 3번 / 기존 객차 좌표 보존',18,'#819a9d'));
  blocks.push('</svg>');
  return blocks.join('\n');
}

const sceneJS = String.raw`
import * as THREE from '/vendor/three.module.min.js';
const L=await(await fetch('./layout.json')).json();
const W=2160,H=1080;
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(1);renderer.setSize(W,H);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.3;
document.getElementById('scene').appendChild(renderer.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color('#11191e');
scene.add(new THREE.HemisphereLight('#dfedee','#4b5757',2.8));
const light=new THREE.DirectionalLight('#fff2dc',3.1);light.position.set(-8,65,20);light.target.position.set(15,0,-10);
light.castShadow=true;light.shadow.mapSize.set(4096,4096);Object.assign(light.shadow.camera,{left:-62,right:62,top:45,bottom:-45,near:1,far:180});
light.shadow.bias=-.00015;light.shadow.normalBias=.025;light.shadow.radius=3;
scene.add(light,light.target);
const fill=new THREE.DirectionalLight('#cadfe9',1.8);fill.position.set(45,40,-30);scene.add(fill);
function mat(color,metalness=0,roughness=.85){return new THREE.MeshStandardMaterial({color,metalness,roughness});}
const stone=mat('#8b9290'),low=mat('#515f63'),chrome=mat('#aeb9b7',.65,.32),rubber=mat('#142127'),blue=mat('#3c708e'),seatback=mat('#40657c'),rubble=mat('#746d5b'),yellow=mat('#d8b847'),dark=mat('#29383f');
const cyan=new THREE.MeshBasicMaterial({color:'#7ce0d4'});
const glass=new THREE.MeshStandardMaterial({color:'#8eafb2',metalness:.1,roughness:.22,transparent:true,opacity:.34,depthWrite:false,side:THREE.DoubleSide});
function box(x,y,z,w,h,d,m){const n=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);n.position.set(x,y+h/2,z);n.castShadow=true;n.receiveShadow=true;scene.add(n);return n;}
function slab(f,m){return box(f.x+f.w/2,f.y-.2,f.z+f.d/2,f.w,.2,f.d,m);}
let seed=157;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
const texcanvas=document.createElement('canvas');texcanvas.width=256;texcanvas.height=256;const ctx=texcanvas.getContext('2d');
ctx.fillStyle='#6c7774';ctx.fillRect(0,0,256,256);
for(let i=0;i<21000;i++){const n=Math.floor(95+rand()*56);ctx.fillStyle='rgba('+n+','+(n+7)+','+(n+5)+',.18)';ctx.fillRect(rand()*256,rand()*256,1,1);}
ctx.strokeStyle='#8e9690';ctx.lineWidth=1.5;for(let a=0;a<=256;a+=64){ctx.beginPath();ctx.moveTo(a,0);ctx.lineTo(a,256);ctx.moveTo(0,a);ctx.lineTo(256,a);ctx.stroke();}
function floormat(w,d){const texture=new THREE.CanvasTexture(texcanvas);texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(w/4,d/4);texture.anisotropy=4;return new THREE.MeshStandardMaterial({map:texture,roughness:.95});}
for(const f of [L.train,L.corridor,L.lowerLanding,L.upperLanding])slab(f,floormat(f.w,f.d));
// Rear wall: full-height facing surfaces, with an actual opening at the connector.
function backwall(a,b,z){box((a+b)/2,.3,z,b-a,1.25,.2,low);box((a+b)/2,1.55,z,b-a,1.45,.2,stone);box((a+b)/2,2.96,z,b-a,.07,.3,chrome);}
backwall(-24,36.4,-12.1);backwall(44.4,52,-12.1);
for(const x of [-24,52]){box(x,.3,-7.95,.22,1.45,8.3,low);box(x,1.75,-7.95,.22,.4,8.3,stone);}
for(let x=-22;x<51;x+=8){
  box(x,2.65,-11.87,2.3,.12,.15,new THREE.MeshStandardMaterial({color:'#e9eee2',emissive:'#becdb6',emissiveIntensity:.6}));
  box(x,1.52,-11.88,3,.14,.07,mat('#d4d8cb'));
}
// Utility doors / cabinets and five benches along the station wall.
for(const x of [-15,1,16,27,48]){box(x,.3,-11.86,1.15,2,.13,chrome);box(x+.4,1.25,-11.75,.07,.05,.05,rubber);}
for(const x of [-20,-7,6,20,30]){
  for(let i=0;i<4;i++){box(x+i*.6,.72,-11.1,.55,.13,.6,blue);box(x+i*.6,.86,-11.38,.55,.55,.08,seatback);}
  for(const dx of [.1,1.7])box(x+dx,.3,-11.1,.09,.42,.4,chrome);
}
// Tactile line is continuous along the screen-door side.
for(let x=-23.5;x<51.5;x+=.5)box(x,.304,-4.55,.46,.045,.35,yellow);
// Screen wall: never spans any of the three actual exits.
for(const [a,b] of [[-24,-12.95],[-11.05,-.95],[.95,11.05],[12.95,52]]){
  box((a+b)/2,.3,-3.7,b-a,.18,.16,dark);box((a+b)/2,2.38,-3.7,b-a,.16,.2,dark);
  let edge=a;
  while(edge<b-.001){const end=Math.min(edge+1.7,b);box((edge+end)/2,.5,-3.7,end-edge,1.88,.045,glass);box(edge,.3,-3.7,.07,2.15,.18,dark);edge=end;}
  box(b,.3,-3.7,.07,2.15,.18,dark);
}
// Door 1/2 blocked, door 3 visibly open, all with floor bridges.
for(const door of L.doors){
  slab({x:door.x-.95,z:-3.8,w:1.9,d:.5,y:.3},chrome);
  for(const dx of [-1.03,1.03])box(door.x+dx,.3,-3.7,.1,2.3,.28,chrome);
  box(door.x,2.6,-3.7,1.9,.25,.22,door.id===3?mat('#3f8990'):yellow);
  if(door.id!==3){
    box(door.x,.3,-3.55,1.85,1.95,.2,chrome);
    for(let i=0;i<6;i++){const n=box(door.x+(rand()-.5)*1.4,.3,-3.45+(rand()-.5)*.5,.45+rand()*.55,.2+rand()*.65,.35+rand()*.4,rubble);n.rotation.y=rand();n.rotation.z=(rand()-.5)*.4;}
  }
}
// Train interior, seats and cutaway exterior shell, preserving its original size.
box(0,.3,3.3,36,.45,.16,chrome);
for(const x of [-18,18])box(x,.3,0,.2,1.6,6.6,chrome);
for(const [a,b] of [[-18,-12.95],[-11.05,-.95],[.95,11.05],[12.95,18]])box((a+b)/2,.3,-3.3,b-a,.7,.16,chrome);
for(const [a,b] of [[-17,-13.3],[-10.7,-1.3],[1.3,10.7],[13.3,17]])for(const side of [-1,1]){
  for(let x=a+.26;x<b-.2;x+=.58){box(x,.3,side*2.7,.54,.5,.65,blue);box(x,.8,side*2.98,.54,.45,.1,seatback);}
}
for(const x of [-15,-9,-3,3,9,15])for(const side of [-1,1])box(x,.3,side*1.75,.06,2.25,.06,chrome);
// Exactly 24 immobile treads on each escalator; a smooth slope is the intended game collision.
const E=L.escalators;
for(const lane of [E.leftLane,E.rightLane]){
  const n=24;
  for(let i=0;i<n;i++){
    const run=E.d/n;const top=.3+(i+1)/n*E.rise;const z=E.lowerZ-(i+.5)*run;
    box((lane.minX+lane.maxX)/2,.1,z,lane.maxX-lane.minX,top-.1,run,chrome);
    box((lane.minX+lane.maxX)/2,top+.005,z+run*.46,lane.maxX-lane.minX,.025,.035,yellow);
    for(let j=0;j<7;j++)box(lane.minX+.2+j*.43,top+.01,z,.015,.01,run*.8,dark);
  }
}
// Sloped side plates with fixed black handrails.
function segment(a,b,width,depth,m){const v=new THREE.Vector3().subVectors(b,a);const n=new THREE.Mesh(new THREE.BoxGeometry(width,v.length(),depth),m);n.position.copy(a).add(b).multiplyScalar(.5);n.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());n.castShadow=true;n.receiveShadow=true;scene.add(n);return n;}
for(const rail of E.rails){
  segment(new THREE.Vector3(rail.x,.7,E.lowerZ),new THREE.Vector3(rail.x,4.7,E.upperZ),rail.w,.8,glass);
  segment(new THREE.Vector3(rail.x,1.3,E.lowerZ+.5),new THREE.Vector3(rail.x,5.3,E.upperZ-.5),rail.w+.06,.15,rubber);
  for(const [y,z] of [[.3,-13.9],[4.3,-24.25]]){box(rail.x,y,z,rail.w,.9,1.3,chrome);box(rail.x,y+.92,z,rail.w+.08,.12,1.5,rubber);}
}
for(const x of [36.4,44.4]){
  box(x,.3,-13.6,.15,1,3,chrome);box(x,4.3,-24.6,.15,1,3,chrome);
}
box(40.4,4.3,-26.1,8,.85,.15,dark);
for(let x=36.6;x<44.4;x+=.6)box(x,5.15,-26.1,.3,.05,.2,yellow);
// Route ribbon follows floor elevation; this annotation is not a gameplay asset.
function height(z){return .3+Math.max(0,Math.min(1,(-15.1-z)/8))*4;}
function ribbon(a,b){const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.1);for(let i=0;i<n;i++){const t=(i+.5)/n;const x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;box(x,height(z)+.19,z,.115,.025,.115,cyan);}}
for(let i=1;i<L.mainRoute.length;i++)ribbon(L.mainRoute[i-1],L.mainRoute[i]);
function floorArrow(x,z,direction,material=cyan){const s=new THREE.Shape();s.moveTo(-.35,-.35);s.lineTo(.35,-.35);s.lineTo(.35,.1);s.lineTo(.7,.1);s.lineTo(0,.8);s.lineTo(-.7,.1);s.lineTo(-.35,.1);s.closePath();const n=new THREE.Mesh(new THREE.ShapeGeometry(s),material);n.rotation.x=-Math.PI/2;n.rotation.z=direction;n.position.set(x,height(z)+.15,z);scene.add(n);}
floorArrow(28,-7.8,-Math.PI/2);floorArrow(42.5,-13.5,0);floorArrow(38.3,-13.5,Math.PI,new THREE.MeshBasicMaterial({color:'#d2ddd4'}));
const target=new THREE.Vector3(14,.4,-10.2);
const camera=new THREE.OrthographicCamera(-42,42,21,-21,.1,200);
camera.position.copy(target).add(new THREE.Vector3(4,67,48));camera.lookAt(target);
scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);renderer.render(scene,camera);
window.labels=[
  {name:'기존 객차',note:'36 × 6.6 · 튜토리얼 유지',p:[-6,.3,5.7]},
  {name:'긴 승강장 통로',note:'스크린도어 · 역사 내부 벽',p:[-7,3.1,-13.5]},
  {name:'3번 출입문',note:'1·2번문은 잔해로 봉쇄',p:[22,.3,0]},
  {name:'V · 90° 회전',note:'직각 동선 / 자동 전환 없음',p:[48.5,2,-15.8]},
  {name:'정지한 에스컬레이터',note:'왼쪽 하행 / 오른쪽 상행 표지',p:[32.2,5.4,-22.6]},
  {name:'상부 랜딩',note:'Y 4.3 · 다음 맵은 별도 연결',p:[45,5.8,-26.8]}
];
for(const label of window.labels){const p=new THREE.Vector3(...label.p).project(camera);const el=document.createElement('div');el.className='label';el.style.left=((p.x+1)/2*W)+'px';el.style.top=((1-p.y)/2*H)+'px';el.innerHTML='<strong>'+label.name+'</strong><span>'+label.note+'</span>';document.getElementById('scene').appendChild(el);}
await document.fonts.ready;
window.__ready=true;
`;

const sceneHTML=`<!doctype html><html lang="ko"><meta charset="utf-8"><title>DEAD:SEOUL 새 맵 3D 구조안 v2</title><style>
*{box-sizing:border-box}html,body{margin:0;background:#11191e;color:#e8ede5;font-family:'Malgun Gothic',sans-serif;width:2160px;height:1400px;overflow:hidden}
header{position:absolute;left:74px;top:38px;z-index:2}small{color:#9fb5b3;letter-spacing:2px;font-size:23px}h1{font-size:38px;margin:18px 0 12px}p{color:#a6bbb9;font-size:20px;margin:0}
#scene{position:absolute;top:165px;left:0;width:2160px;height:1080px}.label{position:absolute;transform:translate(-50%,-50%);text-align:center;white-space:nowrap;background:rgba(17,25,30,.9);padding:10px 14px;border-left:2px solid #83c5bc}.label strong{display:block;font-size:23px;font-weight:700;color:#e2ebe1}.label span{display:block;font-size:17px;margin-top:6px;color:#a6bfba}
footer{position:absolute;left:74px;right:74px;bottom:34px;border-top:1px solid #3c5157;padding-top:23px;font-size:21px;line-height:1.9;color:#bdd0c6}footer small{font-size:17px;letter-spacing:0;color:#89a2a3}.tag{color:#92d9cf}
</style><header><small>DEAD:SEOUL · MAP DESIGN v2</small><h1>새 맵 3D 구조안 — 승강장 끝에서 90°로 꺾이는 동선</h1><p>사용자 스케치 2·3번 기준 · 구조 검토용 별도 모델 · 실제 게임 적용 전 · 2026.11.09</p></header><div id="scene"></div><footer><span class="tag">전동차 → 3번문 → 긴 승강장 → V로 시야 회전 → 오른쪽 정지 에스컬레이터 → 상부 랜딩</span><br><small>청록선은 설계용 경로 표시입니다. 천장·전면 벽은 구조 확인을 위해 절개했습니다. 게임 플레이 카메라는 기존 저각도 측면 구도를 유지합니다.</small><br><small>새 구조의 별도 3D 모델이며 현재 게임에서 추출한 캡처가 아닙니다. 기존 중앙 계단·대형 대합실은 이번 구조에 포함하지 않았습니다.</small></footer><script type="module" src="./scene.mjs"></script></html>`;

async function main(){
  const L=JSON.parse(await fs.readFile(path.join(base,'layout.json'),'utf8'));
  await fs.writeFile(path.join(base,'새_맵_배치도_v2.svg'),planSVG(L),'utf8');
  await fs.writeFile(path.join(base,'scene.mjs'),sceneJS,'utf8');
  await fs.writeFile(path.join(base,'preview.html'),sceneHTML,'utf8');
  const server=http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://localhost');
      if(url.pathname==='/favicon.ico'){res.writeHead(204);res.end();return;}
      const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
      if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
      const mime={'.html':'text/html; charset=utf-8','.svg':'image/svg+xml','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json'};
      res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(await fs.readFile(file));
    }catch(error){res.writeHead(404);res.end(error.message);}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const port=server.address().port;
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),'deadseoul-design-'));
  const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',[
    '--headless=new','--no-sandbox','--disable-gpu-sandbox','--disable-background-networking','--disable-extensions',
    '--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,
    '--use-angle=swiftshader','--enable-unsafe-swiftshader','about:blank'
  ],{windowsHide:true,stdio:'ignore'});
  let ws;
  try{
    let debugPort;
    for(let i=0;i<100;i++){try{debugPort=Number((await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);break;}catch{await pause(200);}}
    assert.ok(debugPort,'Chrome failed to start');
    const origin='http://127.0.0.1:'+port;
    const target=await(await fetch('http://127.0.0.1:'+debugPort+'/json/new?'+encodeURIComponent(origin+'/output/maps/redesign-v2/preview.html'),{method:'PUT'})).json();
    ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
    const waiting=new Map();let seq=0;const errors=[];
    ws.onmessage=({data})=>{const msg=JSON.parse(data);if(msg.id){const p=waiting.get(msg.id);if(p){waiting.delete(msg.id);msg.error?p.reject(msg.error):p.resolve(msg.result);}}if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails);};
    const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;const timeout=setTimeout(()=>{waiting.delete(id);reject(new Error(method+' timed out'));},45000);waiting.set(id,{resolve:r=>{clearTimeout(timeout);resolve(r);},reject:e=>{clearTimeout(timeout);reject(e);}});ws.send(JSON.stringify({id,method,params}));});
    const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
    await send('Runtime.enable');await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride',{width:2160,height:1400,deviceScaleFactor:1,mobile:false});
    await send('Page.reload',{ignoreCache:true});
    let ready=false;for(let i=0;i<100;i++){if(await evaluate('!!window.__ready')){ready=true;break;}if(errors.length)break;await pause(250);}
    assert.ok(ready,'Design scene failed: '+JSON.stringify(errors));
    const labels=await evaluate(`window.labels.map(l=>{const nodes=[...document.querySelectorAll('.label')];const el=nodes.find(n=>n.innerText.startsWith(l.name));const r=el.getBoundingClientRect();return {name:l.name,x:r.x,y:r.y,w:r.width,h:r.height};})`);
    const shot=await send('Page.captureScreenshot',{format:'png'});
    await fs.writeFile(path.join(base,'새_맵_3D_구조안_v2.png'),Buffer.from(shot.data,'base64'));
    await send('Page.navigate',{url:origin+'/output/maps/redesign-v2/'+encodeURIComponent('새_맵_배치도_v2.svg')});
    await pause(400);await evaluate('document.fonts.ready');
    const plan=await send('Page.captureScreenshot',{format:'png'});
    await fs.writeFile(path.join(base,'새_맵_배치도_v2.png'),Buffer.from(plan.data,'base64'));
    assert.deepEqual(errors,[]);
    await fs.writeFile(path.join(base,'render-check.json'),JSON.stringify({width:2160,height:1400,browserErrors:errors,labels,generated:['새_맵_3D_구조안_v2.png','새_맵_배치도_v2.png'],status:'design-only'},null,2));
    console.log('Saved two design PNGs (2160×1400), editable SVG and render-check.json. Active gameplay source untouched.');
  }finally{
    if(ws?.readyState===WebSocket.OPEN)ws.close();chrome.kill();await new Promise(r=>server.close(r));
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
