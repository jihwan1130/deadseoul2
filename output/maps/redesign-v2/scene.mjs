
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
