import * as THREE from './vendor/three.module.min.js';
import { LEVEL, TRAIN, STATION_SHIFT, CROWBAR, NOTICE, DRINKS, SURVIVAL, VENDING, ITEMS, RECIPES, createSimulation, floorAt } from './world-3d.mjs';
import {CONCOURSE,STORE,HALL_SOLIDS,INTERACTABLES} from './station-content.mjs';
import {ROOM_BOUNDS,ROOM_SHADER,roomAt,wallProximity,visibilityAt} from './room-visibility.mjs';
import {LEG,gaitPose,jumpPose,solveLeg,reaction,mix,smooth} from './character-motion.mjs';
import {ZOMBIE_TYPES} from './zombie-types.mjs';
import {BLACKOUT_ZONES,LIGHT_SOURCES,SIGHT,lampPower,darknessAt,sightAt,LIGHTING_SHADER} from './lighting-3d.mjs';
import {heldCrowbarPose} from './crowbar-motion.mjs';
import {createCameraRig} from './camera-3d.mjs';

/* Real meshes, articulated characters, depth testing and perspective projection.
 * No painted map or sprite sheet is used as gameplay geometry. */
export function createGame3D({canvas}) {
  const simulation=createSimulation();
  const renderer=new THREE.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'});
  renderer.setPixelRatio(1);renderer.setSize(640,360,false);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.16;
  const scene=new THREE.Scene();scene.background=new THREE.Color('#000000');
  const camera=new THREE.PerspectiveCamera(38,640/360,.08,150),cameraRig=createCameraRig();
  let cameraFrame;
  const staticRoot=new THREE.Group();scene.add(staticRoot);
  const stationRoot=new THREE.Group();stationRoot.position.z=STATION_SHIFT;staticRoot.add(stationRoot);
  let buildRoot=staticRoot;
  const cube=new THREE.BoxGeometry(1,1,1),poleGeometry=new THREE.CylinderGeometry(.035,.035,1,6);
  const materials=new Map(),textures=new Map(),roundedGeometries=new Map(),occluders=[],doorModels=[];
  let visible=false,hitFlash=0,hitPoint=null,cameraMotionTime=0,lastRenderStats={calls:0,triangles:0,passes:1};
  const clamp=THREE.MathUtils.clamp;
  function material(color,extra={}){
    const key=color+JSON.stringify(extra);
    if(!materials.has(key))materials.set(key,new THREE.MeshStandardMaterial({color,roughness:.95,flatShading:true,...extra}));
    return materials.get(key);
  }
  const metal=material('#7d8786',{metalness:.3,roughness:.68}),edge=material('#34434b'),dark=material('#14242e'),black=material('#10171c');
  const seat=material('#23445a'),seatTop=material('#365d75'),yellow=material('#b09a5c'),silver=material('#a0aaa8',{metalness:.72,roughness:.35});
  const white=material('#b6c3be'),rust=material('#613d34');
  const cyan=material('#a0e1de',{emissive:'#4baead',emissiveIntensity:1.3});
  const red=material('#e2614d',{emissive:'#f23c26',emissiveIntensity:1.8});
  function box(parent,w,h,d,x,y,z,mat){
    const mesh=new THREE.Mesh(cube,mat);mesh.scale.set(w,h,d);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
  }
  function pole(parent,x,y,z,height){
    const mesh=new THREE.Mesh(poleGeometry,silver);mesh.position.set(x,y+height/2,z);mesh.scale.y=height;mesh.castShadow=true;parent.add(mesh);return mesh;
  }
  function crowbar(parent){
    const root=new THREE.Group();parent.add(root);
    const steel=material('#aab9b7',{metalness:.8,roughness:.32}),paint=material('#a34532',{metalness:.45,roughness:.65});
    // Twelve percent longer overall. Pivot sits in the grip near the chisel
    // end, leaving nearly the whole shank ahead of the hand.
    const model=new THREE.Group();root.add(model);model.scale.set(1,CROWBAR.lengthScale,1);
    const shift=.4-CROWBAR.gripFromEnd;
    box(model,.065,.82,.065,0,.12+shift,0,paint);
    box(model,.083,.2,.083,0,-.4+CROWBAR.gripFromEnd+shift,0,black);
    const neck=box(model,.065,.16,.065,0,.57+shift,.045,steel);neck.rotation.x=.65;
    const hook=box(model,.065,.065,.19,0,.63+shift,.14,steel);hook.rotation.x=-.2;
    box(model,.085,.12,.025,0,-.34+shift,0,steel);
    const tip=new THREE.Object3D();tip.position.set(0,.63+shift,.14);model.add(tip);root.userData.tip=tip;
    return root;
  }
  function pixelTexture(kind){
    if(textures.has(kind))return textures.get(kind);
    const c=document.createElement('canvas');c.width=c.height=64;const p=c.getContext('2d');
    p.fillStyle=kind==='floor'?'#606b6b':kind==='vinyl'?'#797d78':kind==='steel'?'#8d9391':kind==='cloth'?'#7b8078':'#718080';p.fillRect(0,0,64,64);
    let seed=175;const random=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646;};
    for(let i=0;i<300;i++){const v=Math.floor(random()*30);p.fillStyle=`rgba(${v+70},${v+95},${v+98},.23)`;p.fillRect(Math.floor(random()*64),Math.floor(random()*64),1+Math.floor(random()*3),1);}
    if(kind==='floor'){
      p.fillStyle='#233c43';p.fillRect(0,0,64,1);p.fillRect(0,0,1,64);
      p.fillStyle='#718080';p.fillRect(1,1,63,1);p.fillRect(1,1,1,63);
      p.fillStyle='#3a4b51';p.fillRect(19,30,8,1);p.fillRect(26,31,1,3);
    }else if(kind==='wall'){p.fillStyle='#4b5c61';p.fillRect(0,0,64,2);p.fillRect(0,31,64,1);p.fillRect(0,0,1,64);}
    else if(kind==='steel'){for(let x=0;x<64;x+=3){p.fillStyle=x%2?'#89918e':'#989e98';p.fillRect(x,0,1,64);}p.fillStyle='#606d6b';p.fillRect(0,0,1,64);}
    else if(kind==='vinyl'){for(let i=0;i<450;i++){p.fillStyle=i%2?'#8c9188':'#646f6c';p.fillRect(Math.floor(random()*64),Math.floor(random()*64),1,1);}p.fillStyle='#5b6462';p.fillRect(5,31,12,1);p.fillRect(17,32,3,1);}
    else if(kind==='cloth'){for(let y=0;y<64;y+=2){p.fillStyle='#92958a60';p.fillRect(0,y,64,1);}}
    const t=new THREE.CanvasTexture(c);t.magFilter=t.minFilter=THREE.NearestFilter;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;textures.set(kind,t);return t;
  }
  function tiledMaterial(kind,rx,rz){const t=pixelTexture(kind).clone();t.repeat.set(rx,rz);t.needsUpdate=true;return new THREE.MeshStandardMaterial({map:t,roughness:.98,color:'#bac7c4'});}
  function sign(text,width=2.5,height=.52,color='#b7c5be',background='#142b36'){
    const c=document.createElement('canvas');c.width=512;c.height=128;const p=c.getContext('2d');
    p.fillStyle=background;p.fillRect(0,0,512,128);p.strokeStyle='#60767c';p.lineWidth=5;p.strokeRect(3,3,506,122);
    p.fillStyle=color;p.font='bold 44px "Malgun Gothic",sans-serif';p.textAlign='center';p.textBaseline='middle';p.fillText(text,256,67,480);
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.magFilter=THREE.NearestFilter;
    const m=new THREE.MeshBasicMaterial({map:t});
    return{width,height,material:m};
  }
  function mountSign(text,x,y,z,width=2.5,height=.52,color){
    const group=new THREE.Group();buildRoot.add(group);
    const s=sign(text,width,height,color);box(group,width+.08,height+.08,.1,x,y,z-.03,edge);
    const face=box(group,width,height,.015,x,y,z+.03,s.material);
    group.traverse(n=>{if(n.isMesh){n.userData.fade=true;n.material=n.material.clone();n.material.transparent=true;}});
    occluders.push({group,dynamic:true});return face;
  }
  function emergency(x,y,z,front=true){
    box(buildRoot,.3,.44,.16,x,y,z,dark);box(buildRoot,.14,.23,.18,x,y,z+.04,red);
    // A few pooled lights, instead of one shader light for every bulb.
    if(front){const l=new THREE.PointLight('#e44c36',1.5,3,2);l.position.set(x,y-.2,z+.4+(buildRoot===stationRoot?STATION_SHIFT:0));scene.add(l);}
  }
  let failedLamps=0;
  function strip(x,y,z,width=2.5){
    box(buildRoot,width+.25,.16,.18,x,y,z,edge);box(buildRoot,width,.065,.2,x,y-.02,z+.025,material('#52615e',{emissive:'#47605a',emissiveIntensity:.07}));
  }
  function bench(s){
    const {x,z,w,top,bottom}=s,station=s.id==='station-seat',backZ=z+(z>0?.27:-.27);
    for(const offset of [-w*.32,w*.32])box(buildRoot,.13,top-bottom,.38,x+offset,bottom+(top-bottom)/2,z,edge);
    box(buildRoot,w,.09,.58,x,top-.13,z,edge);
    const count=Math.round(w/.5),segment=w/count;
    for(let i=0;i<count;i++){
      const sx=x-w/2+(i+.5)*segment;
      const cushion=new THREE.Mesh(roundedGeometry(segment-.035,.14,.61,.045),seatTop);cushion.position.set(sx,top-.07,z);cushion.castShadow=cushion.receiveShadow=true;buildRoot.add(cushion);
      const back=new THREE.Mesh(roundedGeometry(segment-.035,.55,.13,.035),seat);back.position.set(sx,top+.18,backZ);back.rotation.x=z>0?-.08:.08;back.castShadow=back.receiveShadow=true;buildRoot.add(back);
      box(buildRoot,segment-.11,.018,.025,sx,top+.4,backZ+(z>0?-.075:.075),seatTop);
    }
    for(const offset of [-w/2,w/2]){pole(buildRoot,x+offset,bottom,z,station?.6:2.3);if(station)box(buildRoot,.06,.08,.6,x+offset,top+.15,z,silver);}
  }

  // Tracks, roofless train and continuous boarding thresholds.
  box(buildRoot,37,.38,7.1,0,-.12,0,dark);
  box(buildRoot,36,.3,6.6,0,.15,0,tiledMaterial('vinyl',18,3.3));
  for(const z of [-.92,.92])box(buildRoot,37,.11,.08,0,-.42,z,silver);
  for(let x=-18;x<=18;x+=.65)box(buildRoot,.17,.11,3,x,-.52,0,edge);
  for(const s of LEVEL.solids.filter(s=>s.id==='train-wall')){
    const m=tiledMaterial('steel',s.w,2.5);m.transparent=true;
    const g=new THREE.Group();staticRoot.add(g);
    for(const [w,h,d,x,y,z,mat] of [
      [s.w,.7,.17,s.x,.65,s.z,m],
      [s.w,.48,.17,s.x,3.06,s.z,m],
      [s.w-.35,1.5,.08,s.x,2.0,s.z-.03,black],
      [s.w,.065,.21,s.x,1.26,s.z,silver],
      [.12,2.9,.19,s.x-s.w/2+.06,1.8,s.z,m],
      [.12,2.9,.19,s.x+s.w/2-.06,1.8,s.z,m]
    ])box(g,w,h,d,x,y,z,mat);
    // Kept separate from instancing to cut away wall sections when needed.
    g.traverse(n=>{if(n.isMesh){n.userData.fade=true;n.material=n.material.clone();n.material.transparent=true;}});
    occluders.push({group:g,x:s.x,z:s.z,w:s.w});
    for(let x=s.x-s.w/2+.65;x<s.x+s.w/2-.3;x+=1.8){
      box(g,.055,1.56,.14,x,2,s.z+.02,silver);
      box(g,1.55,.025,.015,x+.75,2.45,s.z+.025,material('#304451'));
    }
    strip(s.x,3.05,s.z+.13,Math.min(3.4,s.w-.4));
  }
  for(const x of LEVEL.doors){
    box(buildRoot,1.9,.07,.66,x,.32,TRAIN.rear-.16,yellow);
    for(const side of [-1,1])box(buildRoot,.1,2.95,.22,x+side*.99,1.77,TRAIN.rear,silver);
    box(buildRoot,2.1,.18,.23,x,3.32,TRAIN.rear,metal);
    const label=mountSign('출입문  ·  잠김',x,3.07,TRAIN.rear+.16,1.4,.23);
    const openLabel=sign('승강장  ↑',1.4,.23,'#b8e3ce').material;
    emergency(x+1.25,2.8,TRAIN.rear+.17,false);
    const door=new THREE.Group();staticRoot.add(door);door.position.x=x;
    door.userData={panels:[],label,lockedLabel:label.material,openLabel};
    for(const side of [-1,1]){
      const panel=new THREE.Group();door.add(panel);door.userData.panels.push({panel,side});
      box(panel,.91,2.72,.13,side*.475,1.67,TRAIN.rear,tiledMaterial('steel',1,2));
      box(panel,.52,.91,.025,side*.475,2.12,TRAIN.rear+.075,black);
      box(panel,.56,.035,.03,side*.475,1.65,TRAIN.rear+.09,silver);
      box(panel,.045,.3,.03,side*.08,1.3,TRAIN.rear+.1,dark);
    }
    door.traverse(n=>{if(n.isMesh){n.userData.fade=true;n.material=n.material.clone();n.material.transparent=true;}});doorModels.push(door);
  }
  box(buildRoot,36,.42,.15,0,.5,TRAIN.front,metal);
  for(const x of [-18,18]){box(buildRoot,.14,1.35,6.7,x,.97,0,metal);box(buildRoot,.18,.07,6.7,x,1.67,0,silver);}
  const trainForeground=new THREE.Group();staticRoot.add(trainForeground);
  for(const s of LEVEL.seats){buildRoot=s.z>0?trainForeground:staticRoot;bench(s);}
  for(const p of LEVEL.poles){buildRoot=p.z>0?trainForeground:staticRoot;pole(buildRoot,p.x,.3,p.z,2.8);box(buildRoot,.13,.045,.13,p.x,.33,p.z,edge);}
  for(const z of [-1.75,1.75]){
    buildRoot=z>0?trainForeground:staticRoot;
    const bar=pole(buildRoot,0,0,z,34);bar.rotation.z=Math.PI/2;bar.position.set(0,3.08,z);
    for(let x=-16.5;x<18;x+=1.5){
      pole(buildRoot,x,2.68,z,.4);
      const ring=new THREE.Mesh(new THREE.TorusGeometry(.095,.022,5,10),white);ring.position.set(x,2.59,z);buildRoot.add(ring);
    }
  }
  occluders.push({group:trainForeground});buildRoot=staticRoot;
  // The visible underside closes the upper frame of the low interior shot.
  const ceilingMaterial=tiledMaterial('steel',18,3);ceilingMaterial.color.set('#345356');
  ceilingMaterial.emissive.set('#173136');ceilingMaterial.emissiveIntensity=.25;
  ceilingMaterial.transparent=true;
  const ceiling=box(buildRoot,36,.1,6.6,0,3.6,0,ceilingMaterial);ceiling.castShadow=false;ceiling.userData.fade=true;
  for(const x of [-15,6,15]){
    const paper=box(buildRoot,.27,.005,.22,x,.306,.8,white);paper.rotation.y=x*.17;
  }
  box(buildRoot,.62,.34,.31,15,.48,1.2,material('#54463d'));box(buildRoot,.29,.07,.05,15,.69,1.2,dark);

  // Station platform, tactile strip, back wall, pillars and street furniture.
  buildRoot=stationRoot;
  box(buildRoot,44,.6,8.25,0,0,-6.075,tiledMaterial('floor',44,8.25));
  box(buildRoot,44,.035,.36,0,.322,-2.2,yellow);
  // Raised tactile studs are geometry, visible under moving light.
  for(let x=-21.8;x<22;x+=.25)for(const z of [-2.3,-2.16])box(buildRoot,.07,.025,.065,x,.35,z,material('#c29c4e'));
  box(buildRoot,44,.25,.18,0,.12,-1.96,edge);
  const wallMat=tiledMaterial('wall',14,4);
  for(const [x,w] of [[-13.25,17.5],[13.25,17.5]]){
    box(buildRoot,w,3.8,.25,x,2.1,-10.35,wallMat);
    box(buildRoot,w,.12,.32,x,.48,-10.18,edge);box(buildRoot,w,.14,.36,x,4,-10.3,edge);
  }
  for(const x of [-20,-15,-10,-5,5,10,15,20])strip(x,3.4,-10.12,2.5);
  for(const x of [-20,20])emergency(x,2.5,-10.06);
  for(const source of LEVEL.columns){
    const column=new THREE.Group();stationRoot.add(column);buildRoot=column;
    const c={...source,z:source.z-STATION_SHIFT};
    box(buildRoot,c.w+.2,.2,c.d+.2,c.x,.4,c.z,edge);
    box(buildRoot,c.w,2.8,c.d,c.x,1.9,c.z,material('#697c7c'));
    for(const side of [-1,1])box(buildRoot,.045,2.8,.045,c.x+side*.32,1.9,c.z+.39,edge);
    box(buildRoot,c.w+.15,.22,c.d+.15,c.x,3.4,c.z,edge);
    box(buildRoot,c.w+.03,.13,c.d+.03,c.x,.8,c.z,yellow);
    strip(c.x,2.4,c.z+c.d/2,.45);
    pole(buildRoot,c.x-.3,.55,c.z+.46,1.4);
    occluders.push({group:column});
  }
  buildRoot=stationRoot;
  mountSign('서울  ·  SEOUL',-9,2.5,-10.17,3.5,.65);
  mountSign('↑  출구  EXIT',0,5.05,-15.48,3.5,.65,'#d8b66c');
  mountSign('대합실  ↑',-3.7,1.65,-5.38,.65,.4);
  // Route map built with short mounted lines, not a floating game label.
  box(buildRoot,3,.9,.1,-5.5,2.1,-10.12,white);
  for(const [offset,mat] of [[0,seatTop],[.19,yellow],[-.19,rust]]){
    box(buildRoot,2.5,.035,.025,-5.5,2.1+offset,-10.05,mat);
    for(let i=0;i<7;i++)box(buildRoot,.04,.09,.035,-6.6+i*.36,2.1+offset,-10.03,mat);
  }
  // Service doors and a vending machine, with readable silhouettes.
  for(const x of [-14,14]){
    box(buildRoot,1.45,2.5,.12,x,1.55,-10.15,edge);box(buildRoot,1.2,2.28,.14,x,1.48,-10.05,metal);
    box(buildRoot,.07,.2,.08,x+.4,1.35,-9.93,silver);box(buildRoot,.7,.45,.02,x,2.1,-9.96,black);
  }
  box(buildRoot,1.1,2,.85,5,1.3,-9.7,material('#763e3b'));box(buildRoot,.82,1.16,.03,5,1.6,-9.255,black);
  for(let row=0;row<3;row++)for(let col=0;col<4;col++)box(buildRoot,.13,.22,.04,4.7+col*.2,1.25+row*.3,-9.22,[white,seatTop,yellow][(row+col)%3]);
  box(buildRoot,.6,.18,.035,5,.73,-9.22,dark);
  mountSign('음료',5,2.2,-9.23,.7,.22);
  // Stair treads and collision ramp share identical rise and run.
  for(let i=0;i<20;i++){
    const h=(i+1)*.125;
    box(buildRoot,3.6,h,.25,0,.3+h/2,-9.325-i*.25,metal);
    box(buildRoot,3.6,.025,.045,0,.31+h,-9.22-i*.25,silver);
  }
  box(buildRoot,4,.3,1.4,0,2.65,-14.9,tiledMaterial('floor',4,1.4));
  mountSign('대합실 · 편의점 ←  /  정비 창고 →',0,5.7,-15.65,6,.5);
  for(const x of [-2.15,2.15]){
    box(buildRoot,.25,1.2,5.3,x,.9,-12.2,edge);
    const rail=box(buildRoot,.09,.09,5.6,x,2.45,-11.7,silver);rail.rotation.x=Math.atan(.5);
  }
  // Escalators flank the usable stairs; fenced, decorative in this prototype.
  for(const x of [-3.2,3.2]){
    for(let i=0;i<20;i++){const h=(i+1)*.125;box(buildRoot,1.1,h,.25,x,.3+h/2,-9.325-i*.25,dark);}
    for(const side of [-.65,.65]){
      const rail=box(buildRoot,.14,.55,5.6,x+side,2.0,-11.7,metal);rail.rotation.x=Math.atan(.5);
      const hand=box(buildRoot,.17,.09,5.7,x+side,2.32,-11.7,black);hand.rotation.x=Math.atan(.5);
    }
  }
  // Small debris stays away from the boarding thresholds and stair approach.
  for(const [x,z,r] of [[-11,-7,.2],[11,-4,-.3],[-4,-8,.5],[7,-7,-.2]]){
    const paper=box(buildRoot,.33,.008,.24,x,.307,z,white);paper.rotation.y=r;
  }
  box(buildRoot,.65,.38,.4,8.5,.5,-9.1,material('#563d32'));
  box(buildRoot,.34,.12,.12,8.5,.75,-9.1,edge);

  // An elevated, fully traversable concourse continues directly from the stairs.
  buildRoot=staticRoot;
  const hall=CONCOURSE;
  box(buildRoot,hall.w,.4,hall.d,0,hall.y-.2,hall.z+hall.d/2,tiledMaterial('floor',52,14));
  box(buildRoot,STORE.w,.025,STORE.d,STORE.x+STORE.w/2,hall.y+.016,STORE.z+STORE.d/2,tiledMaterial('vinyl',10,7.5));
  for(const s of HALL_SOLIDS){
    if(s.id==='hall-column')continue;
    // Full-height rooms provide a backdrop; only walls crossing the lens fade.
    const group=new THREE.Group();staticRoot.add(group);
    const height=s.top-s.bottom;
    box(group,s.w,height,s.d,s.x,s.bottom+height/2,s.z,s.id==='shop-wall'?material('#557671'):wallMat);
    box(group,s.w,.06,s.d+.06,s.x,s.top,s.z,silver);
    occluders.push({group});
  }
  for(const x of [-44,-8,12,32,46])for(const z of [-28,-43]){
    const column=new THREE.Group();staticRoot.add(column);
    box(column,.65,3.2,.65,x,4.4,z,material('#5a7477'));
    box(column,.72,.14,.72,x,3.3,z,yellow);occluders.push({group:column});
  }
  // Continuous tactile route and wayfinding make the larger floor navigable.
  box(buildRoot,93,.025,.28,0,2.83,-23,yellow);
  box(buildRoot,.28,.025,5,0,2.83,-20,yellow);
  mountSign('서울역  ·  중앙 대합실',0,5.2,-42.5,7,.7);
  mountSign('편의점  /  24 MART',-23,5.3,-25,9,.8,'#cde7b8');
  mountSign('← 편의점     물품 보관소 · 정비 창고 →',0,5.4,-22,9,.55);
  mountSign('물품 보관소',24,5.1,-40,6,.65);
  mountSign('정비 창고 · 자재',41,5.1,-40,7,.65,'#dfbf83');
  for(const x of [-46,-39,-5,5,15,30,47]){
    box(buildRoot,2.8,.17,.65,x,3.32,-43,seatTop);
    for(const side of [-1,1])box(buildRoot,.12,.5,.5,x+side,3.05,-43,metal);
    box(buildRoot,2.8,.55,.12,x,3.65,-43.28,seat);
  }
  const supplyModels=INTERACTABLES.map(p=>{
    const group=new THREE.Group();staticRoot.add(group);buildRoot=group;
    const {x,y,z,w,d,kind}=p;
    const h=kind==='luggage'?.42:kind==='crate'?.8:1.9;
    const color=kind==='medical'?'#d2d2b9':kind==='crate'?'#7b6247':kind==='shelf'?'#9caa9a':kind==='fridge'?'#d2dbd4':'#506974';
    box(buildRoot,w,h,d,x,y+h/2,z,material(color));
    if(kind==='shelf'||kind==='fridge'){
      box(buildRoot,w-.12,h-.15,.035,x,y+h/2,z+d/2+.025,black);
      for(const sy of [.4,.95,1.5])box(buildRoot,w-.08,.06,d+.08,x,y+sy,z,metal);
    }else if(kind==='locker'){
      box(buildRoot,w-.12,.04,.03,x,y+.95,z+d/2+.02,silver);
      for(const side of [-1,1])box(buildRoot,.055,.18,.04,x+side*w*.24,y+1.1,z+d/2+.03,yellow);
    }else if(kind==='medical'){
      box(buildRoot,.48,.12,.035,x,y+1,z+d/2+.03,rust);box(buildRoot,.12,.48,.04,x,y+1,z+d/2+.04,rust);
    }else if(kind==='crate'){
      for(const side of [-1,1])box(buildRoot,.07,h+.03,d+.03,x+side*w*.3,y+h/2,z,edge);
    }else if(kind==='tap'){
      box(buildRoot,.2,.15,.3,x,y+1.3,z+d/2+.12,silver);
    }
    mountSign(p.name,x,y+(kind==='shelf'||kind==='fridge'?2.13:h+.22),z+d/2+.04,Math.min(w+1,2.4),.25,'#d8d2ac');
    let stock=null;
    if(kind==='shelf'||kind==='fridge'){
      const itemColor=Object.keys(p.loot)[0];
      stock=new THREE.InstancedMesh(cube,material(({chocolate:'#693d31',ramen:'#cf6b3f',water:'#8fc4ce',cola:'#b24538',crackers:'#d9bb6d',canned:'#8a9d84'})[itemColor]??'#a5be8a'),12);
      for(let i=0;i<12;i++){
        const matrix=new THREE.Matrix4().compose(new THREE.Vector3(x-w*.34+(i%4)*w*.22,y+.55+Math.floor(i/4)*.54,z+d/2+.03),new THREE.Quaternion(),new THREE.Vector3(w*.14,.28,.15));stock.setMatrixAt(i,matrix);
      }
      stock.userData.fade=true;stock.material=stock.material.clone();stock.material.transparent=true;stock.castShadow=true;group.add(stock);
    }
    const marker=new THREE.Mesh(new THREE.RingGeometry(.36,.4,16),new THREE.MeshBasicMaterial({color:'#d9bc72',transparent:true,opacity:.7,side:THREE.DoubleSide,depthWrite:false}));
    marker.rotation.x=-Math.PI/2;marker.position.set(x,y+.035,z+d/2+.65);marker.userData.fade=true;scene.add(marker);
    occluders.push({group});return{point:p,stock,marker};
  });
  buildRoot=staticRoot;

  // Batch static cubes by material. Hundreds of studs and fittings cost a few
  // instanced draw calls instead of a separate call for every piece.
  for(const o of occluders)o.group.traverse(n=>{if(n.isMesh&&!n.userData.fade){n.userData.fade=true;n.material=n.material.clone();n.material.transparent=true;}});
  staticRoot.updateMatrixWorld(true);
  for(const o of occluders)o.bounds=new THREE.Box3().setFromObject(o.group);
  // Each ceiling fixture has its own emissive surface. It is deliberately
  // excluded from static instancing so a failed bulb can flicker independently.
  const fixtureModels=LIGHT_SOURCES.map(source=>{
    box(staticRoot,1.65,.12,.36,source.x,source.y+.02,source.z,edge);
    const bulbMaterial=material(source.color,{emissive:source.color,emissiveIntensity:1.8}).clone();
    const bulb=box(staticRoot,1.42,.055,.25,source.x,source.y+.095,source.z,bulbMaterial);bulb.userData.fade=true;
    if(source.kind!=='live')failedLamps++;
    return{source,bulb,material:bulbMaterial};
  });
  staticRoot.updateMatrixWorld(true);
  const batches=new Map(),remove=[];
  staticRoot.traverse(mesh=>{
    if(!mesh.isMesh||mesh.userData.fade)return;
    const id=mesh.geometry.uuid+'|'+mesh.material.uuid;if(!batches.has(id))batches.set(id,{geometry:mesh.geometry,material:mesh.material,matrices:[]});
    batches.get(id).matrices.push(mesh.matrixWorld.clone());remove.push(mesh);
  });
  for(const mesh of remove)mesh.removeFromParent();
  for(const {geometry,material:mat,matrices} of batches.values()){
    const mesh=new THREE.InstancedMesh(geometry,mat,matrices.length);matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.castShadow=true;mesh.receiveShadow=true;staticRoot.add(mesh);
  }

  scene.add(new THREE.HemisphereLight('#a1b7b7','#49534e',.65));
  // Reuse four local ceiling lights. The two nearest cast real soft shadows;
  // the remaining pair fill the edge of the view without extra shadow passes.
  const localLights=Array.from({length:4},(_,i)=>{
    const l=new THREE.SpotLight('#c8d6c4',80,15,1.05,.8,2);l.castShadow=i<2;
    l.shadow.mapSize.set(1024,1024);l.shadow.camera.near=.15;l.shadow.camera.far=17;
    l.shadow.bias=-.00012;l.shadow.normalBias=.035;l.shadow.radius=3;
    l.shadow.intensity=.48;
    scene.add(l,l.target);return l;
  });
  const sightLight=new THREE.SpotLight('#d0dbc9',38,8.5,.95,.85,2);
  sightLight.castShadow=true;sightLight.shadow.mapSize.set(1024,1024);
  sightLight.shadow.camera.near=.12;sightLight.shadow.camera.far=10;
  sightLight.shadow.bias=-.00015;sightLight.shadow.normalBias=.035;sightLight.shadow.radius=3;
  sightLight.shadow.intensity=.5;
  scene.add(sightLight,sightLight.target);
  // A short near-field beam starts exactly at the feet and joins the main
  // shadow-casting beam, avoiding a detached bright patch farther ahead.
  const sightBaseLight=new THREE.SpotLight('#d0dbc9',.65,3.5,Math.PI/3,.85,2);
  scene.add(sightBaseLight,sightBaseLight.target);
  const footLight=new THREE.PointLight('#a7b9b6',2,2.3,2);scene.add(footLight);
  function updateLighting(a){
    const time=simulation.time,room=roomAt(a.x,a.z);
    LIGHT_SOURCES.forEach((l,i)=>{roomUniforms.uLampPower.value[i]=l.hall&&!simulation.hallPower?0:lampPower(l,time);});
    const nearest=LIGHT_SOURCES.filter(l=>l.room===room&&l.kind!=='off').sort((l,r)=>((l.x-a.x)**2+(l.z-a.z)**2)-((r.x-a.x)**2+(r.z-a.z)**2));
    localLights.forEach((light,i)=>{
      const source=nearest[i];if(!source){light.intensity=0;return;}
      light.userData.fixture=source.id;light.color.set(source.color);
      light.position.set(source.x,source.y-.12,source.z);light.target.position.set(source.x,source.hall?2.8:.3,source.z);
      light.intensity=(source.room==='station'?115:78)*(source.hall&&!simulation.hallPower?0:lampPower(source,time));
    });
    for(const fixture of fixtureModels){
      const power=fixture.source.hall&&!simulation.hallPower?0:lampPower(fixture.source,time);fixture.material.emissiveIntensity=power*2.5;
      fixture.material.color.set(power>.1?fixture.source.color:'#273330');
    }
    const fx=Math.sin(student.facing),fz=Math.cos(student.facing);
    // Keep the emitter just outside the chest to avoid self-occlusion. The
    // wider downward cone overlaps the foot glow right from the player's base.
    sightLight.position.set(a.x+fx*.18,a.y+1.35,a.z+fz*.18);
    sightLight.target.position.set(a.x+fx*4.8,a.y+.15,a.z+fz*4.8);
    sightBaseLight.position.set(a.x,a.y+.16,a.z);
    sightBaseLight.target.position.set(a.x+fx*3,a.y+.1,a.z+fz*3);
    const flashlight=a.hp>0&&a.flashlightOn!==false;
    roomUniforms.uFlashlightOn.value=flashlight?1:0;
    sightBaseLight.intensity=flashlight?.65:0;
    sightLight.intensity=flashlight?38:0;footLight.intensity=flashlight?2:0;footLight.position.set(a.x,a.y+.55,a.z);
  }

  function roundedGeometry(w,h,d,r=.04){
    const key=[w,h,d,r].join('|');if(roundedGeometries.has(key))return roundedGeometries.get(key);
    const geo=new THREE.BoxGeometry(w,h,d,2,2,2),positions=geo.attributes.position;
    const v=new THREE.Vector3(),inner=new THREE.Vector3();
    for(let i=0;i<positions.count;i++){
      v.fromBufferAttribute(positions,i);inner.set(clamp(v.x,-w/2+r,w/2-r),clamp(v.y,-h/2+r,h/2-r),clamp(v.z,-d/2+r,d/2-r));
      v.sub(inner).normalize().multiplyScalar(r).add(inner);positions.setXYZ(i,v.x,v.y,v.z);
    }
    geo.computeVertexNormals();roundedGeometries.set(key,geo);return geo;
  }
  function character(infected,type='student'){
    const root=new THREE.Group(),rig=new THREE.Group();root.add(rig);scene.add(root);
    const style=infected?ZOMBIE_TYPES[type]:null;
    if(style)root.scale.set(style.scale*style.width,style.scale,style.scale);
    const skin=material(style?.skin??'#c6a589'),hair=material(style?.hair??'#181c22'),hairLight=material(style?.hairLight??'#252a2e');
    const shirt=material(style?.shirt??'#c3c6c0'),vest=material(style?.coat??'#303b47',{map:pixelTexture('cloth')});
    const trousers=material(style?.pants??'#353a40'),shoe=material('#23282b'),sole=material('#a4aaa3');
    function part(parent,w,h,d,x,y,z,mat,r=.035){const mesh=new THREE.Mesh(roundedGeometry(w,h,d,r),mat);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
    function oval(parent,w,h,d,x,y,z,mat){const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,12,8),mat);mesh.scale.set(w/2,h/2,d/2);mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);return mesh;}
    function limb(parent,top,bottom,length,depth,y,mat){const mesh=new THREE.Mesh(new THREE.CylinderGeometry(top,bottom,length,8),mat);mesh.scale.z=depth;mesh.position.y=y;mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);return mesh;}
    const hips=new THREE.Group();hips.position.y=LEG.hipHeight;rig.add(hips);
    part(hips,.37,.2,.25,0,0,0,trousers);
    const torso=new THREE.Group();torso.position.set(0,.15,0);hips.add(torso);
    const chest=part(torso,.46,.58,.265,0,.12,0,vest,.055);
    chest.geometry=chest.geometry.clone();
    const cp=chest.geometry.attributes.position;for(let i=0;i<cp.count;i++)cp.setX(i,cp.getX(i)*(.93+.13*(cp.getY(i)/.58+.5)));chest.geometry.computeVertexNormals();
    part(torso,.14,.42,.025,0,.15,.143,shirt,.008);
    for(const side of [-1,1]){const collar=part(torso,.105,.13,.04,side*.075,.36,.162,shirt,.01);collar.rotation.z=side*.45;}
    if(!style||style.outfit==='uniform'||style.outfit==='suit')part(torso,.042,.25,.032,0,.18,.175,material(style?.outfit==='suit'?'#8e4944':'#263039'),.007);
    for(const side of [-1,1])part(torso,.11,.014,.02,side*.13,-.02,.147,material('#202d36'),.004);
    if(!infected){
      part(torso,.35,.48,.19,0,.04,-.215,material('#675442'),.055);
      part(torso,.28,.18,.05,0,-.07,-.325,material('#544434'),.025);
      part(torso,.12,.022,.015,0,-.04,-.356,material('#a38d65'),.004);
      for(const s of [-1,1])part(torso,.045,.51,.04,s*.18,.1,.15,material('#5d4d3b'),.008);
    }else{
      for(const [x,y] of [[-.17,.1],[.17,-.04],[.03,.22]])part(torso,.055,.09,.018,x,y,.148,rust,.005);
      if(style.outfit==='uniform'||style.outfit==='suit'||style.outfit==='coat')for(const side of [-1,1]){const lapel=part(torso,.075,.25,.035,side*.1,.25,.17,vest,.01);lapel.rotation.z=side*.2;}
      if(style.outfit==='coat'){
        part(torso,.48,.28,.29,0,-.24,0,vest,.045);
        for(const y of [-.15,.02,.19])part(torso,.025,.025,.022,.06,y,.166,silver,.003);
      }
      if(style.outfit==='vest'){
        for(const side of [-1,1])part(torso,.065,.47,.022,side*.155,.12,.159,yellow,.005);
        for(const y of [-.03,.19])part(torso,.45,.055,.025,0,y,.168,silver,.004);
      }
      if(style.outfit==='hoodie'){
        oval(torso,.43,.35,.26,0,.4,-.07,vest);
        for(const x of [-.065,.065])part(torso,.016,.16,.022,x,.3,.165,white,.003);
        part(torso,.26,.1,.03,0,-.05,.155,vest,.02);
      }
      if(style.outfit==='striped')for(const y of [-.08,.055,.19,.31])part(torso,.43,.045,.025,0,y,.154,shirt,.005);
      if(style.bag){
        const strap=part(torso,.035,.64,.025,0,.06,.18,material('#73543d'),.004);strap.rotation.z=-.55;
        part(torso,.21,.26,.14,.3,-.2,.03,material('#a68b67'),.035);
      }
      if(style.backpack){
        part(torso,.31,.4,.17,0,.07,-.22,material(style.outfit==='striped'?'#9c4543':'#8b7660'),.045);
        for(const side of [-1,1])part(torso,.04,.46,.03,side*.17,.12,.158,material('#997750'),.006);
      }
    }
    oval(torso,.13,.15,.14,0,.46,0,skin);
    const head=new THREE.Group();head.position.set(0,.59,.015);torso.add(head);
    oval(head,.355,.38,.325,0,0,.005,skin);
    oval(head,.385,.215,.35,0,.12,-.025,hair);
    oval(head,.34,.24,.13,0,.02,-.15,hair);
    for(const [x,y,z,rz] of [[-.135,.07,.125,-.2],[-.045,.115,.157,-.25],[.06,.12,.145,.35],[.145,.035,.08,.2]]){
      const lock=oval(head,.105,.18,.095,x,y,z,hairLight);lock.rotation.z=rz;
    }
    if(style?.hairStyle==='parted'){
      const sweep=oval(head,.32,.105,.14,-.035,.18,.08,hairLight);sweep.rotation.z=-.18;
    }
    if(style?.hairStyle==='ponytail'){
      oval(head,.38,.3,.18,0,.015,-.15,hair);
      oval(head,.16,.36,.18,.09,-.14,-.23,hairLight);
      part(head,.16,.045,.15,.08,.005,-.23,material('#ac795b'),.01);
    }
    if(style?.hairStyle==='fringe'){
      const fringe=oval(head,.34,.18,.13,0,.07,.14,hairLight);fringe.rotation.z=.2;
    }
    if(style?.hairStyle==='pigtails')for(const side of [-1,1]){
      oval(head,.19,.25,.16,side*.22,-.04,-.06,hair);
      part(head,.065,.05,.07,side*.19,.025,-.04,material('#d1ac61'),.008);
    }
    if(style?.glasses){
      for(const side of [-1,1]){
        for(const y of [-.058,.018])part(head,.11,.014,.018,side*.077,y,.185,black,.003);
        for(const x of [side*.077-.05,side*.077+.05])part(head,.014,.08,.018,x,-.02,.185,black,.003);
      }
      part(head,.06,.014,.018,0,-.012,.187,silver,.003);
    }
    if(style?.hardhat){
      oval(head,.44,.24,.4,0,.18,-.015,yellow);
      part(head,.47,.045,.46,0,.13,.035,yellow,.025);
      part(head,.055,.045,.35,0,.29,-.015,material('#d6bd65'),.012);
    }
    for(const s of [-1,1]){
      oval(head,.05,.09,.06,s*.18,-.03,0,skin);
      part(head,.037,infected?.034:.023,.018,s*.075,-.02,.158,infected?material('#55574b'):black,.004);
      part(head,.045,.012,.02,s*.075,.017,.156,hair,.003);
      if(infected)part(head,.014,.019,.02,s*.075,-.02,.169,material('#c4c5b6'),.002);
    }
    oval(head,.032,.05,.05,0,-.058,.16,skin);
    part(head,.065,infected?.03:.013,.018,0,-.123,.14,infected?material('#58413a'):material('#876b58'),.004);
    if(infected)part(head,.025,.07,.015,.025,-.16,.112,rust,.004);
    const legs=[],knees=[],ankles=[],soles=[],arms=[],elbows=[];
    for(const side of [-1,1]){
      const leg=new THREE.Group();leg.position.set(side*.11,-LEG.hipOffset,0);hips.add(leg);legs.push(leg);
      limb(leg,.105,.085,.42*LEG.scale,1.05,-LEG.upper/2,trousers);
      const knee=new THREE.Group();knee.position.y=-LEG.upper;leg.add(knee);knees.push(knee);
      limb(knee,.083,.064,.38*LEG.scale,1.05,-.19*LEG.scale,style?.outfit==='striped'?skin:trousers);
      const ankle=new THREE.Group();ankle.position.y=-LEG.lower;knee.add(ankle);ankles.push(ankle);
      part(ankle,.17,.14,.3,0,.02,.055,shoe,.035);
      part(ankle,.17,.04,.3,0,-.032,.055,sole,.012);
      part(ankle,.09,.016,.08,0,.074,.09,material('#727b7c'),.005);
      const soleProbe=new THREE.Object3D();soleProbe.position.set(0,-.052,.055);ankle.add(soleProbe);soles.push(soleProbe);
      const arm=new THREE.Group();arm.position.set(side*.285,.33,0);torso.add(arm);arms.push(arm);
      limb(arm,.094,.076,.33,1.05,-.135,infected?vest:shirt);
      if(!infected)part(arm,.16,.035,.165,0,-.275,0,shirt,.012);
      const elbow=new THREE.Group();elbow.position.y=-.29;arm.add(elbow);elbows.push(elbow);
      limb(elbow,.069,.05,.28,.95,-.13,skin);
      oval(elbow,.12,.15,.09,0,-.29,.015,skin);
    }
    if(!textures.has('contact-shadow')){
      const c=document.createElement('canvas');c.width=c.height=64;const p=c.getContext('2d');
      const gradient=p.createRadialGradient(32,32,3,32,32,31);gradient.addColorStop(0,'rgba(255,255,255,.85)');gradient.addColorStop(.45,'rgba(255,255,255,.35)');gradient.addColorStop(1,'rgba(255,255,255,0)');
      p.fillStyle=gradient;p.fillRect(0,0,64,64);const t=new THREE.CanvasTexture(c);t.minFilter=t.magFilter=THREE.LinearFilter;textures.set('contact-shadow',t);
    }
    const shadow=new THREE.Mesh(new THREE.PlaneGeometry(.9,.9),new THREE.MeshBasicMaterial({color:'#01090d',map:textures.get('contact-shadow'),transparent:true,opacity:.3,depthWrite:false}));
    shadow.rotation.x=-Math.PI/2;scene.add(shadow);
    return{root,rig,hips,torso,head,legs,knees,ankles,soles,arms,elbows,shadow,type,walkBlend:0,runBlend:0};
  }
  const student=character(false),zombieModels=simulation.zombies.map(z=>character(true,z.type)),infected=zombieModels[0];
  const heldCrowbar=crowbar(student.rig);
  const heldSpear=new THREE.Group();student.rig.add(heldSpear);
  box(heldSpear,.065,2.3,.065,0,.68,0,material('#8c7050'));
  box(heldSpear,.085,.32,.085,0,.2,0,black);
  box(heldSpear,.09,.18,.09,0,1.76,0,material('#b3ac8c'));
  const spearTip=new THREE.Mesh(new THREE.ConeGeometry(.13,.45,4),silver);spearTip.position.y=2;heldSpear.add(spearTip);
  const droppedCrowbar=crowbar(staticRoot);droppedCrowbar.position.set(CROWBAR.x,TRAIN.floor+.08,CROWBAR.z);droppedCrowbar.rotation.set(-Math.PI/2,0,-.65);
  const noticeModel=new THREE.Group();staticRoot.add(noticeModel);noticeModel.position.set(NOTICE.x,TRAIN.floor+.025,NOTICE.z);noticeModel.rotation.y=.22;
  box(noticeModel,.45,.012,.32,0,0,0,material('#bcb295'));
  for(let i=0;i<5;i++)box(noticeModel,i===0?.3:.33,.002,.008,0,.008,-.105+i*.045,material(i===0?'#6b4837':'#797565'));
  const noticeOutline=new THREE.Group();noticeModel.add(noticeOutline);
  const noticeOutlineMaterial=new THREE.MeshBasicMaterial({color:'#e34b3f'});
  for(const z of [-.185,.185])box(noticeOutline,.51,.008,.018,0,.012,z,noticeOutlineMaterial);
  for(const x of [-.246,.246])box(noticeOutline,.018,.008,.388,x,.012,0,noticeOutlineMaterial);
  const noticeLabel=new THREE.Group();staticRoot.add(noticeLabel);buildRoot=noticeLabel;
  mountSign('E  안내문 줍기',NOTICE.x,.7,NOTICE.z,1.7,.26,'#e9d9b3');buildRoot=staticRoot;
  const pickupLabel=new THREE.Group();staticRoot.add(pickupLabel);buildRoot=pickupLabel;
  mountSign('E  의자 수색',CROWBAR.x,.7,CROWBAR.z+.85,1.5,.24,'#efd69b');buildRoot=staticRoot;
  const pryCrowbar=crowbar(staticRoot);
  // Pool both silhouettes before materials receive the room/lighting shaders.
  const drinkModels=Array.from({length:VENDING.maxDrops},()=>{
    const root=new THREE.Group();scene.add(root);root.visible=false;
    const variants={};
    const cylinder=(parent,radius,height,y,mat)=>{
      const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,height,10),mat);
      mesh.position.y=y;mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);return mesh;
    };
    for(const type of ['cola','water']){
      const model=new THREE.Group();root.add(model);variants[type]=model;
      if(type==='cola'){
        cylinder(model,.082,.25,0,material('#ae302b'));
        cylinder(model,.084,.012,.125,silver);cylinder(model,.084,.012,-.125,silver);
        box(model,.13,.065,.012,0,.005,.08,white);
      }else{
        cylinder(model,.074,.27,0,material('#77bbd1',{metalness:.15,roughness:.3}));
        cylinder(model,.043,.065,.16,white);cylinder(model,.046,.035,.205,seatTop);
        cylinder(model,.077,.075,-.015,material('#d1dfe0'));
      }
    }
    const label=new THREE.Group();scene.add(label);buildRoot=label;
    mountSign('E  음료',0,.68,0,.86,.21,'#b6d9de');buildRoot=staticRoot;
    label.visible=false;
    return{root,variants,label};
  });
  const spark=new THREE.Group();scene.add(spark);
  for(let i=0;i<5;i++){const m=box(spark,.04,.04,.15,Math.sin(i*1.8)*.25,i*.07,Math.cos(i*1.8)*.25,yellow);m.rotation.x=i*.5;}
  spark.visible=false;
  const roomUniforms={uRoomPlayer:{value:new THREE.Vector2(-6,.35)},uRoomBounds:{value:new THREE.Vector4(ROOM_BOUNDS.minX,ROOM_BOUNDS.minZ,ROOM_BOUNDS.maxX,ROOM_BOUNDS.maxZ)},uActiveRoom:{value:0},uPeekPass:{value:0},uSightDirection:{value:new THREE.Vector2(0,-1)},uFlashlightOn:{value:1},uLampPower:{value:new Float32Array(LIGHT_SOURCES.length)}};
  const patched=new Set();
  scene.traverse(object=>{
    if(!object.isMesh)return;
    for(const mat of Array.isArray(object.material)?object.material:[object.material]){
      if(patched.has(mat))continue;patched.add(mat);
      mat.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,roomUniforms);
        shader.vertexShader='varying vec3 vRoomPosition;\n'+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
          vec4 roomPosition=vec4(transformed,1.0);
          #ifdef USE_INSTANCING
            roomPosition=instanceMatrix*roomPosition;
          #endif
          vRoomPosition=(modelMatrix*roomPosition).xyz;`);
        shader.fragmentShader=ROOM_SHADER+LIGHTING_SHADER+shader.fragmentShader.replace('#include <dithering_fragment>',`float roomLight=roomVisibility(vRoomPosition.xz);
          if(uPeekPass>0.5){
            if(roomLight>0.999||roomLight<0.001)discard;
            gl_FragColor.rgb *= roomLight;
          }else if(roomLight<0.999)discard;
          gl_FragColor.rgb *= sightVisibility(vRoomPosition.xz);
          #include <dithering_fragment>`);
      };
      mat.customProgramCacheKey=()=> 'dead-seoul-perspective-rooms-v4';mat.needsUpdate=true;
    }
  });
  // The replacement signs are assigned only after a door opens, so include
  // these off-scene materials in the same room-visibility shader contract.
  for(const door of doorModels){
    const {lockedLabel,openLabel}=door.userData;
    openLabel.onBeforeCompile=lockedLabel.onBeforeCompile;
    openLabel.customProgramCacheKey=lockedLabel.customProgramCacheKey;openLabel.needsUpdate=true;
  }
  // A small second pass shows only the dim local peek through the occluding
  // wall. Current-room fragments discard, so the wall cannot hide this hint.
  const peekTarget=new THREE.WebGLRenderTarget(640,360,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
  const peekScene=new THREE.Scene(),peekCamera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  peekScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.MeshBasicMaterial({map:peekTarget.texture,transparent:true,opacity:.46,blending:THREE.AdditiveBlending,depthTest:false,depthWrite:false,toneMapped:false})));
  const actorBox=new THREE.Box3(),frustum=new THREE.Frustum(),projection=new THREE.Matrix4();
  const down=new THREE.Vector3(0,-1,0);
  function placeHands(model,grip,axis){
    model.rig.updateWorldMatrix(true,true);
    model.handErrors=[];
    for(let i=0;i<2;i++){
      const arm=model.arms[i],elbow=model.elbows[i],offset=i===1?-.04:.105;
      const goal=new THREE.Vector3(grip.x+axis.x*offset,grip.y+axis.y*offset,grip.z+axis.z*offset);
      model.rig.localToWorld(goal);model.torso.worldToLocal(goal);
      const delta=goal.clone().sub(arm.position),distance=delta.length(),reach=clamp(distance,.025,.579);
      const direction=delta.normalize(),hint=new THREE.Vector3(i===0?-1:1,-.35,-.3);
      const bend=hint.addScaledVector(direction,-hint.dot(direction)).normalize();
      const joint=arm.position.clone().addScaledVector(direction,reach*.5).addScaledVector(bend,Math.sqrt(.29*.29-reach*reach*.25));
      arm.quaternion.setFromUnitVectors(down,joint.clone().sub(arm.position).normalize());
      const forearm=arm.position.clone().addScaledVector(direction,reach).sub(joint).normalize();
      forearm.applyQuaternion(arm.quaternion.clone().invert());elbow.quaternion.setFromUnitVectors(down,forearm);
      model.handErrors.push(Math.max(0,distance-.579));
    }
  }
  function animate(model,a,isZombie){
    model.root.visible=!a.corpseRemoved;model.shadow.visible=!a.corpseRemoved;
    if(model.actor!==a){model.actor=a;model.motionTime=simulation.time;model.facing=a.angle;model.walkBlend=0;model.runBlend=0;model.crouchBlend=0;}
    const dt=clamp(simulation.time-model.motionTime,0,.05);model.motionTime=simulation.time;
    const moving=a.moving&&a.grounded&&!a.jumpPrep&&!a.landing&&a.hp>0;
    model.walkBlend=THREE.MathUtils.damp(model.walkBlend,moving?1:0,moving?12:16,dt);
    model.runBlend=THREE.MathUtils.damp(model.runBlend,a.running?1:0,10,dt);
    model.crouchBlend=THREE.MathUtils.damp(model.crouchBlend,!isZombie&&a.crouching?1:0,14,dt);
    model.facing+=Math.atan2(Math.sin(a.angle-model.facing),Math.cos(a.angle-model.facing))*(1-Math.exp(-18*dt));
    model.root.position.set(a.x,a.y,a.z);model.root.rotation.set(0,model.facing,0);
    const ground=floorAt(a.x,a.z,a.y+.025)?.y??.3;
    const base=gaitPose(a.gait,model.walkBlend,model.runBlend,isZombie),jump=jumpPose(a,Math.max(0,a.y-ground));
    const pose=jump?{...base,...jump,sway:0,twist:0}:base;
    const crouch=model.crouchBlend;
    if(crouch>0&&!jump){
      pose.hip-=.25*crouch;pose.lean+=.48*crouch;pose.sway*=1-.65*crouch;pose.twist*=1-.6*crouch;
      for(const f of pose.feet){f.z*=mix(1,SURVIVAL.crouchCycle,crouch);f.y=mix(f.y,.052+(f.y-.052)*.55,crouch);}
    }
    const hit=reaction(a.hitAge),localX=a.hitDirX*Math.cos(model.facing)-a.hitDirZ*Math.sin(model.facing),localZ=a.hitDirX*Math.sin(model.facing)+a.hitDirZ*Math.cos(model.facing);
    if(a.hp>0&&a.hitAge<.6){
      const age=a.hitAge,planted=0,step=1,backTravel=.19*(1-Math.exp(-11*age));
      pose.feet[planted].z-=localZ*backTravel*(1-smooth(.27,.6,age));
      pose.feet[step].z+=localZ*.14*smooth(.02,.28,age)*(1-smooth(.35,.6,age));
      pose.feet[step].y+=.085*Math.sin(Math.PI*clamp(age/.32,0,1));pose.feet[step].contact=age>=.32;
    }
    for(const f of pose.feet)pose.hip=Math.min(pose.hip,LEG.hipOffset+f.y+Math.sqrt(Math.max(.25*LEG.scale**2,(LEG.upper+LEG.lower-.005)**2-f.z*f.z)));
    model.rig.rotation.set(0,0,0);model.rig.position.set(0,0,0);
    model.hips.position.y=pose.hip+(moving?0:Math.sin(simulation.time*2.5)*.003);
    model.hips.rotation.set(0,0,pose.sway-localX*hit*.045);
    model.torso.position.set(localX*hit*.025,.15+(LEG.hipHeight-pose.hip)*.25,localZ*hit*.035);
    model.torso.rotation.set(pose.lean+localZ*hit*.28,-pose.twist+localX*hit*.12,-pose.sway*.6);
    model.head.rotation.set((isZombie?.08:-.25*crouch)-localZ*reaction(a.hitAge-.045)*.13,pose.twist*.3,0);
    model.contacts=[];
    for(let i=0;i<2;i++){
      const f=pose.feet[i],leg=solveLeg(f.y-(model.hips.position.y-LEG.hipOffset),f.z);
      model.legs[i].rotation.set(leg.hip,0,0);model.knees[i].rotation.set(leg.knee,0,0);model.ankles[i].rotation.set(-leg.hip-leg.knee+f.pitch,0,0);
      model.contacts.push(a.grounded&&f.contact);
      const wave=Math.sin((a.gait+i*.5)*Math.PI*2),armSwing=-wave*model.walkBlend*mix(.28,.52,model.runBlend);
      model.arms[i].rotation.set(jump?pose.arms:armSwing-(isZombie?(i===0?.48:.27):model.runBlend*.16),0,(i===0?1:-1)*.06);
      model.elbows[i].rotation.set(jump?-.38:isZombie?-.28:-.12-model.runBlend*.55,0,0);
      if(crouch>0&&!jump){model.arms[i].rotation.x-=.28*crouch;model.elbows[i].rotation.x-=.25*crouch;}
      if(hit>.01){model.arms[i].rotation.x-=hit*.25;model.elbows[i].rotation.x-=hit*.3;}
    }
    if(a.attack>0){
      const duration=isZombie?.78:ITEMS[a.weapon]?.duration??.48,progress=1-a.attack/duration;
      const thrust=smooth(.12,.43,progress)*(1-smooth(.48,1,progress));
      model.torso.rotation.y-=thrust*.3;model.torso.rotation.x+=thrust*.05;
      model.arms[1].rotation.x=-.55-thrust*.9;model.elbows[1].rotation.x=-.95+thrust*.85;
      model.arms[0].rotation.x=-.45;model.elbows[0].rotation.x=-.9;
    }
    if(!isZombie&&a.weapon==='crowbar'&&!a.prying&&a.hp>0){
      const swing=heldCrowbarPose(a,CROWBAR.duration);model.weaponPose=swing;
      model.torso.rotation.y=swing.twist;model.torso.rotation.x+=a.attack>0?.04:0;
      placeHands(model,swing.grip,swing.axis);
    }
    if(!isZombie&&(a.weapon==='woodSpear'||a.weapon==='scrapSpear')&&!a.prying&&a.hp>0){
      const progress=1-a.attack/ITEMS[a.weapon].duration,thrust=a.attack>0?Math.sin(Math.max(0,Math.min(1,(progress-.18)/.7))*Math.PI)*.48:0;
      const pose={grip:{x:.08,y:1.08,z:.34+thrust},axis:{x:0,y:.12,z:Math.sqrt(1-.12**2)}};
      model.weaponPose=pose;model.torso.rotation.x+=thrust*.2;placeHands(model,pose.grip,pose.axis);
    }
    if(!isZombie&&a.prying){
      const progress=simulation.opening?.progress??0,pull=Math.sin(progress*Math.PI*8),effort=smooth(0,.18,progress);
      model.torso.rotation.x=.12+effort*(.09+pull*.06);model.torso.rotation.y=pull*.08;
      model.arms[1].rotation.set(-1.1+pull*.18,0,-.1);model.elbows[1].rotation.x=-.65-pull*.15;
      model.arms[0].rotation.set(-1.05+pull*.18,0,.25);model.elbows[0].rotation.x=-.65;
      model.head.rotation.x=.1;
    }
    model.shadow.position.set(a.x,ground+.012,a.z);model.shadow.scale.setScalar((a.scale??1)*(a.grounded?1:.75));model.shadow.material.opacity=a.grounded?.4:.23;
    if(a.hp<=0){
      const fall=smooth(.06,.7,a.deadAge);model.rig.rotation.x=-fall*Math.PI/2;model.rig.position.y=fall*.23;
      model.hips.position.y=LEG.hipHeight-.08*Math.sin(Math.PI*fall);model.hips.rotation.set(0,0,0);model.torso.position.set(0,.15,0);model.torso.rotation.set(0,0,0);model.head.rotation.set(0,0,0);
      model.arms.forEach((arm,i)=>{arm.rotation.x=-.25;arm.rotation.z=i===0?.15:-.2;});model.elbows.forEach(elbow=>{elbow.rotation.x=-.15;});model.legs.forEach(leg=>{leg.rotation.x=0;});model.knees.forEach(k=>{k.rotation.x=0;});model.ankles.forEach(ankle=>ankle.rotation.set(0,0,0));
      if(a.surface==='stairs')model.root.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.atan(.5)*fall));
    }
  }
  function fit(){
    const w=window.innerWidth,h=window.innerHeight,scale=Math.min(w/640,h/360);
    const width=640*scale,height=360*scale;
    Object.assign(canvas.style,{width:width+'px',height:height+'px',left:Math.floor((w-width)/2)+'px',top:Math.floor((h-height)/2)+'px'});
  }
  function updateCamera(){
    const a=simulation.player,dt=clamp(simulation.time-cameraMotionTime,0,.05);cameraMotionTime=simulation.time;
    cameraFrame=cameraRig.sample(a,dt);
    const {position,target,fov}=cameraFrame;
    camera.position.set(position.x,position.y,position.z);camera.fov=fov;camera.updateProjectionMatrix();
    camera.lookAt(target.x,target.y,target.z);camera.updateMatrixWorld();
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(projection);
  }
  function reset(){simulation.reset();hitFlash=0;hitPoint=null;cameraRig.reset(simulation.player);cameraMotionTime=0;student.root.visible=true;zombieModels.forEach(m=>{m.root.visible=m.shadow.visible=true;});updateCamera();}
  const occlusionRay=new THREE.Ray(),occlusionHit=new THREE.Vector3(),occlusionTarget=new THREE.Vector3();
  function render(fade=0){
    updateCamera();animate(student,simulation.player,false);
    ceilingMaterial.opacity=1-smooth(0,.45,cameraFrame.depth);ceilingMaterial.depthWrite=cameraFrame.depth<.01;
    ceiling.visible=ceilingMaterial.opacity>.001;
    const a=simulation.player;
    drinkModels.forEach(({root,variants,label},i)=>{
      const drink=simulation.drinks[i];root.visible=!!drink;label.visible=false;
      if(!drink)return;
      root.position.set(drink.x,drink.y,drink.z);root.rotation.set(drink.rotation,drink.id*.9,0);
      for(const type of Object.keys(variants))variants[type].visible=type===drink.type;
      label.position.set(drink.x,0,drink.z);
      label.visible=drink.settled&&Math.hypot(a.x-drink.x,a.z-drink.z)<2.5;
    });
    roomUniforms.uSightDirection.value.set(Math.sin(student.facing),Math.cos(student.facing));
    updateLighting(a);
    simulation.zombies.forEach((z,i)=>{
      const model=zombieModels[i];animate(model,z,true);
      if(z.hp<=0&&!z.corpseRemoved&&z.deadAge>.85&&(z.id!==0||simulation.corpseSearched)){actorBox.setFromObject(model.root);if(!frustum.intersectsBox(actorBox))z.corpseRemoved=true;}
      const local=!z.corpseRemoved&&visibilityAt(z.x,z.z,a)>0;
      model.root.visible=model.shadow.visible=local;
    });
    heldCrowbar.visible=a.weapon==='crowbar'&&!a.prying&&a.hp>0;
    heldSpear.visible=(a.weapon==='woodSpear'||a.weapon==='scrapSpear')&&!a.prying&&a.hp>0;
    const held=heldSpear.visible?heldSpear:heldCrowbar;
    if(held.visible){
      const {grip,axis}=student.weaponPose;held.position.set(grip.x,grip.y,grip.z);
      held.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(axis.x,axis.y,axis.z));
      heldSpear.scale.setScalar(a.weapon==='woodSpear'?.83:1);
    }
    droppedCrowbar.visible=!simulation.inventory.crowbar;
    noticeModel.visible=!simulation.noticeRead;
    noticeLabel.visible=!simulation.noticeRead&&Math.hypot(a.x-NOTICE.x,a.z-NOTICE.z)<3;
    pickupLabel.visible=!simulation.inventory.crowbar&&Math.hypot(a.x-CROWBAR.x,a.z-CROWBAR.z)<3;
    const searched=new Set(simulation.searched);
    for(const {point,stock,marker} of supplyModels){
      const empty=searched.has(point.id)||(point.kind==='tap'&&simulation.tapUses>=point.uses);
      if(stock)stock.visible=!empty;
      marker.visible=!empty&&Math.abs(a.y-point.y)<.5&&Math.hypot(a.x-point.x,a.z-point.z)<5;
      marker.material.opacity=.5+.2*Math.sin(simulation.time*3);
    }
    const opening=simulation.opening;pryCrowbar.visible=!!opening;
    if(opening){
      const pull=Math.sin(opening.progress*Math.PI*8),side=a.z>TRAIN.rear?1:-1;
      pryCrowbar.position.set(opening.x,a.y+1.13,TRAIN.rear+side*(.4+.08*opening.progress));
      pryCrowbar.rotation.set(-side*(.85+pull*.16),0,-.12+pull*.1);
      const grip=student.rig.worldToLocal(pryCrowbar.position.clone()),axis=new THREE.Vector3(0,1,0).applyQuaternion(pryCrowbar.quaternion);
      axis.applyQuaternion(student.rig.getWorldQuaternion(new THREE.Quaternion()).invert());placeHands(student,grip,axis);
    }
    roomUniforms.uRoomPlayer.value.set(a.x,a.z);roomUniforms.uActiveRoom.value=roomAt(a.x,a.z)==='train'?0:1;
    for(const o of occluders){
      if(o.dynamic||!o.bounds){o.group.updateWorldMatrix(true,true);o.bounds??=new THREE.Box3();o.bounds.setFromObject(o.group);}
      const cut=[.25,.9,1.65].some(height=>{
        occlusionTarget.set(a.x,a.y+height,a.z);
        const distance=camera.position.distanceTo(occlusionTarget);
        occlusionRay.set(camera.position,occlusionTarget.sub(camera.position).normalize());
        const intersects=occlusionRay.intersectBox(o.bounds,occlusionHit);
        return !!intersects&&camera.position.distanceTo(occlusionHit)<distance-.25;
      });
      o.group.traverse(n=>{if(n.isMesh){n.material.opacity=cut?.08:1;n.material.depthWrite=!cut;n.castShadow=!cut;}});
    }
    for(const door of doorModels){
      const state=simulation.doorStates.find(d=>d.x===door.position.x);
      const slide=.87*(.18*smooth(0,.78,state.progress)+.82*smooth(.72,1,state.progress));
      for(const {panel,side} of door.userData.panels)panel.position.x=side*slide;
      door.userData.label.material=state.locked?door.userData.lockedLabel:door.userData.openLabel;
      const near=camera.position.z>TRAIN.rear&&a.z<TRAIN.rear&&Math.abs(a.x-door.position.x)<1.8;
      const opacity=opening?.x===door.position.x?1:near?.24:1;
      door.traverse(n=>{if(n.isMesh){n.material.opacity=opacity;n.material.depthWrite=opacity===1;n.castShadow=opacity===1;}});
    }
    spark.visible=hitFlash>0;
    if(spark.visible&&hitPoint)spark.position.set(hitPoint.x,hitPoint.y,hitPoint.z);
    renderer.render(scene,camera);
    lastRenderStats={calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,passes:1};
    if(wallProximity(a).distance<.95){
      roomUniforms.uPeekPass.value=1;renderer.shadowMap.autoUpdate=false;
      renderer.setRenderTarget(peekTarget);renderer.render(scene,camera);renderer.setRenderTarget(null);
      lastRenderStats.calls+=renderer.info.render.calls;lastRenderStats.triangles+=renderer.info.render.triangles;
      roomUniforms.uPeekPass.value=0;renderer.shadowMap.autoUpdate=true;
      renderer.autoClear=false;renderer.render(peekScene,peekCamera);renderer.autoClear=true;
      lastRenderStats.calls+=renderer.info.render.calls;lastRenderStats.triangles+=renderer.info.render.triangles;lastRenderStats.passes=3;
    }
    canvas.style.filter=fade>0?`brightness(${Math.max(0,1-fade)})`:'';
  }
  function update(dt,keys,bagOpen){simulation.update(dt,keys,bagOpen);hitFlash=Math.max(0,hitFlash-dt);}
  function events(){const list=simulation.drainEvents();const hit=list.findLast(e=>e.type==='hit'||e.type==='crowbar-hit');if(hit){hitFlash=.16;hitPoint=hit;}return list;}
  function snapshot(){
    const clean=a=>({x:a.x,y:a.y,z:a.z,hp:a.hp,thirst:a.thirst,hunger:a.hunger,armor:a.armor,defense:a.defense,flashlightOn:a.flashlightOn,crouching:a.crouching,grounded:a.grounded,surface:a.surface,angle:a.angle,moving:a.moving,running:a.running,attack:a.attack,jumpPrep:a.jumpPrep,landing:a.landing,hitAge:a.hitAge,corpseRemoved:a.corpseRemoved,weapon:a.weapon,prying:a.prying,swingId:a.swingId});
    const a=simulation.player,probe=(x,z)=>{const p=new THREE.Vector3(x,.32,z).project(camera);return{x:Math.round((p.x+1)*320),y:Math.round((1-p.y)*180),visibility:visibilityAt(x,z,a)};};
    const nearProbe=probe(a.x,TRAIN.rear-.7),wall=wallProximity(a);let peekPixel=null;
    if(wall.distance<.95&&nearProbe.x>=0&&nearProbe.x<640&&nearProbe.y>=0&&nearProbe.y<360){const pixel=new Uint8Array(4);renderer.readRenderTargetPixels(peekTarget,nearProbe.x,359-nearProbe.y,1,1,pixel);peekPixel=Array.from(pixel);}
    return{renderer:'3d',engine:'Three.js r180 / WebGL2',player:clean(a),zombie:clean(simulation.zombie),punchHits:simulation.hits,reachedExit:simulation.reachedExit,
      zombies:simulation.zombies.map((z,i)=>({...clean(z),id:z.id,type:z.type,name:ZOMBIE_TYPES[z.type].name,region:z.region,alerted:z.alerted,
        scale:zombieModels[i].root.scale.toArray(),visible:zombieModels[i].root.visible,sight:sightAt(z.x,z.z,{...a,angle:student.facing},simulation.time,simulation.hallPower),screen:probe(z.x,z.z),
        height:new THREE.Box3().setFromObject(zombieModels[i].root).getSize(new THREE.Vector3()).y})),
      doorsLocked:simulation.doorsLocked,doors:simulation.doorStates,opening:simulation.opening,interactionHint:simulation.interactionHint,objective:simulation.objective,
      inventory:simulation.inventory,recipes:RECIPES,progress:{noticeRead:simulation.noticeRead,escaped:simulation.escaped,corpseSearched:simulation.corpseSearched},station:{concourse:CONCOURSE,area:simulation.area,interactions:INTERACTABLES.length+5,searched:simulation.searched,hallPower:simulation.hallPower},
      vending:{...VENDING,cooldown:simulation.vendingCooldown},drinks:simulation.drinks.map((d,i)=>({...d,...DRINKS[d.type],visible:drinkModels[i].root.visible})),
      crowbar:{...CROWBAR,collected:!!simulation.inventory.crowbar,heldVisible:heldCrowbar.visible,pose:student.weaponPose,handErrors:student.handErrors,
        grip:heldCrowbar.getWorldPosition(new THREE.Vector3()).toArray(),tip:heldCrowbar.userData.tip.getWorldPosition(new THREE.Vector3()).toArray(),hands:student.elbows.map(e=>e.localToWorld(new THREE.Vector3(0,-.29,.015)).toArray())},room:roomAt(a.x,a.z),train:{width:TRAIN.width,depth:TRAIN.depth,area:TRAIN.width*TRAIN.depth,previousArea:24*3.3},
      visibility:{wall,outside:visibilityAt(a.x,TRAIN.rear-.7,a),farProbe:probe(a.x,TRAIN.rear-3.5),nearProbe,peekPixel},
      lighting:{darkness:darknessAt(a.x,a.z,simulation.time,simulation.hallPower),inBlackout:darknessAt(a.x,a.z,simulation.time,simulation.hallPower)>.5,facing:student.facing,range:SIGHT.range,failedLamps,zones:BLACKOUT_ZONES,
        sources:LIGHT_SOURCES.map(l=>({...l,power:l.hall&&!simulation.hallPower?0:lampPower(l,simulation.time)})),shadowLights:localLights.filter(l=>l.castShadow).length+1,shadowType:'PCFSoft',
        probes:[{name:'train-dark',x:13,z:0},{name:'train-lit',x:0,z:0},{name:'platform-dark',x:-10,z:-8},{name:'platform-lit',x:0,z:-8},
          {name:'faulty-floor',x:-15,z:.8},{name:'steady-floor',x:0,z:.8},
          {name:'west',x:a.x-2,z:a.z+.45},{name:'east',x:a.x+2,z:a.z+.45},{name:'lit-safe',x:-6,z:.8}].map(p=>({...p,screen:probe(p.x,p.z),sight:sightAt(p.x,p.z,{...a,angle:student.facing},simulation.time,simulation.hallPower)}))},
      rendering:{width:640,height:360,drawCalls:lastRenderStats.calls,triangles:lastRenderStats.triangles,passes:lastRenderStats.passes,camera:'perspective'},
      camera:{x:camera.position.x,y:camera.position.y,z:camera.position.z,...cameraFrame},rig:{studentLegAngles:student.legs.map(l=>l.rotation.x),studentKneeAngles:student.knees.map(l=>l.rotation.x),studentScale:student.root.scale.toArray(),walkBlend:student.walkBlend,phase:a.gait,hip:student.hips.position.y,
        crouchBlend:student.crouchBlend,torsoLean:student.torso.rotation.x,feet:student.soles.map((p,i)=>{const v=p.getWorldPosition(new THREE.Vector3());return{x:v.x,y:v.y,z:v.z,contact:student.contacts&&student.contacts[i]};}),zombieHip:infected.hips.position.y,zombieFeet:infected.soles.map(p=>p.getWorldPosition(new THREE.Vector3()).toArray()),zombieTorso:[infected.torso.rotation.x,infected.torso.rotation.y,infected.torso.rotation.z]},time:simulation.time};
  }
  addEventListener('resize',fit);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();document.getElementById('error').textContent='3D 화면 연결이 끊겼습니다. 페이지를 새로고침해 주세요.';document.getElementById('error').classList.remove('hidden');});
  fit();reset();
  return{reset,update,render,events,snapshot,cycleCamera:()=>cameraRig.cycle(),craft:id=>simulation.craft(id),useItem:id=>simulation.useItem(id),discardItem:id=>simulation.discardItem(id),searchCorpse:()=>simulation.searchCorpse(),toggleFlashlight:()=>simulation.toggleFlashlight(),get corpseSearchable(){return simulation.corpseSearchable;},get corpseScreen(){const p=new THREE.Vector3(simulation.zombie.x,simulation.zombie.y+.5,simulation.zombie.z).project(camera);return{x:(p.x+1)/2,y:(1-p.y)/2};},get inventory(){return simulation.inventory;},items:ITEMS,recipes:RECIPES,jump:()=>simulation.jump(),attack:()=>simulation.attack(),interact:()=>simulation.interact(),get objective(){return simulation.objective;},get interactionHint(){return simulation.interactionHint;},get player(){return simulation.player;},
    get inBlackout(){return darknessAt(simulation.player.x,simulation.player.z,simulation.time,simulation.hallPower)>.5;},
    setVisible(value){visible=value;canvas.classList.toggle('hidden',!value);document.getElementById('screen').classList.toggle('hidden',value);if(value)fit();},get visible(){return visible;}};
}
