import * as THREE from './vendor/three.module.min.js';
import { LEVEL, TRAIN, STATION_SHIFT, CROWBAR, NOTICE, FLASHLIGHT, TRAIN_SWITCH, DRINKS, SURVIVAL, VENDING, ITEMS, RECIPES, createSimulation } from './world-3d.mjs';
import {CONCOURSE,INTERACTABLES,STATION_FURNITURE} from './station-content.mjs';
import {buildStationArchitecture} from './station-geometry.mjs';
import {buildExpansionArchitecture} from './station-expansion-geometry.mjs';
import {buildOutdoor} from './outdoor-geometry.mjs';
import {ENDING_ZOMBIES} from './station-ending.mjs';
import {insideTrain} from './train-zombie.mjs';
import {createSharpSigns} from './sharp-signs.mjs';
import {B1_PUBLIC,B1_PAID,SHOPS,nearExpansionTurn} from './station-expansion.mjs';
import {PLATFORM,ESCALATORS,EXIT_DEBRIS,inTurnArea} from './station-layout.mjs';
import {ROOM_BOUNDS,ROOM_SHADER,roomAt,wallProximity,visibilityAt} from './room-visibility.mjs';
import {LEG,gaitPose,jumpPose,solveLeg,reaction,mix,smooth} from './character-motion.mjs';
import {ZOMBIE_TYPES} from './zombie-types.mjs';
import {BLACKOUT_ZONES,LIGHT_SOURCES,SIGHT,lampPower,darknessAt,sightAt,LIGHTING_SHADER} from './lighting-3d.mjs';
import {heldCrowbarPose} from './crowbar-motion.mjs';
import {createCameraRig,createImpactFocus} from './camera-3d.mjs';
import {createFirstPersonRig} from './first-person-camera.mjs';
import {createFirstPersonView} from './first-person-view.mjs';
import {buildEscapeGeometry} from './escape-geometry.mjs';
import {STATION_WALL_GAPS} from './escape-level.mjs';
import {createStationRouteView} from './station-route-view.mjs';

/* Real meshes, articulated characters, depth testing and perspective projection.
 * No painted map or sprite sheet is used as gameplay geometry. */
export function createGame3D({canvas,expanded=true}) {
  const debug=new URLSearchParams(window.location.search).get('debug')==='1';
  const simulation=createSimulation({tutorial:true,stationZombies:true,expanded,debug});
  const escapeTool=simulation.crowbarLocation;
  const renderer=new THREE.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'});
  renderer.setPixelRatio(1);renderer.setSize(640,360,false);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.16;
  const scene=new THREE.Scene();scene.background=new THREE.Color('#000000');
  const camera=new THREE.PerspectiveCamera(38,640/360,.08,450),cameraRig=createCameraRig();
  const firstPersonRig=createFirstPersonRig();let firstPerson=true;
  let cameraFrame,impactView={watching:false,blend:0};const impactFocus=createImpactFocus();
  const staticRoot=new THREE.Group();scene.add(staticRoot);
  const stationRoot=new THREE.Group();stationRoot.position.z=STATION_SHIFT;staticRoot.add(stationRoot);
  let buildRoot=staticRoot;
  const cube=new THREE.BoxGeometry(1,1,1),poleGeometry=new THREE.CylinderGeometry(.035,.035,1,6);
  const materials=new Map(),textures=new Map(),roundedGeometries=new Map(),occluders=[],doorModels=[];
  const sharpSigns=createSharpSigns({THREE,canvas,camera,occluders,visibility:p=>visibilityAt(p.x,p.z,simulation.player)*sightAt(p.x,p.z,simulation.player,simulation.time,simulation.hallPower,simulation.trainPower)});
  let endingCameraStart=null;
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
    const c=document.createElement('canvas');c.height=192;c.width=Math.min(4096,Math.round(192*width/height));const p=c.getContext('2d');
    p.fillStyle=background;p.fillRect(0,0,c.width,c.height);p.strokeStyle='#60767c';p.lineWidth=3;p.strokeRect(2,2,c.width-4,c.height-4);
    p.fillStyle=color;p.font='bold 112px "Malgun Gothic",sans-serif';p.textAlign='center';p.textBaseline='middle';
    const size=Math.min(112,112*(c.width-36)/Math.max(1,p.measureText(text).width));p.font=`bold ${size}px "Malgun Gothic",sans-serif`;p.fillText(text,c.width/2,c.height*.52);
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.magFilter=THREE.LinearFilter;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    const m=new THREE.MeshBasicMaterial({map:t});
    return{width,height,material:m};
  }
  function mountSign(text,x,y,z,width=2.5,height=.52,color){
    const group=new THREE.Group();buildRoot.add(group);
    const s=sign(text,width,height,color);box(group,width+.08,height+.08,.1,x,y,z-.03,edge);
    const face=box(group,width,height,.015,x,y,z+.03,s.material);
    group.traverse(n=>{if(n.isMesh){n.userData.fade=true;n.material=n.material.clone();n.material.transparent=true;}});
    occluders.push({group,dynamic:true});sharpSigns.register(face);return face;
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
    const {x,z,w,top,bottom}=s,station=s.id==='station-seat',backZ=z+(station||z>0?.27:-.27);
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
    door.traverse(n=>{if(n.isMesh){n.userData.fade=true;n.material=n.material.clone();n.material.transparent=true;}});doorModels.push(door);occluders.push({group:door,dynamic:true});
  }
  box(buildRoot,36,.42,.15,0,.5,TRAIN.front,metal);
  for(const x of [-18,18]){const end=new THREE.Group();staticRoot.add(end);box(end,.14,1.35,6.7,x,.97,0,metal);box(end,.18,.07,6.7,x,1.67,0,silver);occluders.push({group:end});}
  const trainForeground=new THREE.Group();staticRoot.add(trainForeground);
  for(const s of LEVEL.seats){const g=new THREE.Group();staticRoot.add(g);buildRoot=g;bench(s);occluders.push({group:g});}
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
  const ceilingGroup=new THREE.Group();staticRoot.add(ceilingGroup);
  const ceiling=box(ceilingGroup,36,.1,6.6,0,3.6,0,ceilingMaterial);ceiling.castShadow=false;occluders.push({group:ceilingGroup});
  for(const x of [-15,6,15]){
    const paper=box(buildRoot,.27,.005,.22,x,.306,.8,white);paper.rotation.y=x*.17;
  }
  box(buildRoot,.62,.34,.31,15,.48,1.2,material('#54463d'));box(buildRoot,.29,.07,.05,15,.69,1.2,dark);

  // Shared layout builds the long platform and the two walkable, stationary escalators.
  buildRoot=staticRoot;
  const stationArchitecture=buildStationArchitecture({THREE,root:stationRoot,box,material,tiledMaterial,mountSign,occluders,VENDING,wallGaps:expanded?STATION_WALL_GAPS:[]});
  const expansionArchitecture=buildExpansionArchitecture({THREE,root:stationRoot,box,material,tiledMaterial,mountSign,occluders});
  const supplyModels=STATION_FURNITURE.map(p=>{
    const group=new THREE.Group();staticRoot.add(group);buildRoot=group;
    const hideDoors=[];
    const {x,y,z,w,d,kind}=p;
    const h=kind==='luggage'?.42:kind==='crate'?.8:kind==='counter'||kind==='card'?.95:1.9;
    const color=kind==='hide'?'#364044':kind==='medical'?'#d2d2b9':kind==='crate'?'#7b6247':kind==='shelf'?'#9caa9a':kind==='fridge'?'#d2dbd4':'#506974';
    if(kind==='hide'||p.canHide){
      const shell=material(color),inside=material('#16252b');
      for(const side of [-1,1])box(buildRoot,.07,h,d,x+side*(w/2-.035),y+h/2,z,shell);
      box(buildRoot,w,h,.07,x,y+h/2,z-d/2,inside);box(buildRoot,w,.07,d,x,y+h-.035,z,shell);
      box(buildRoot,w,.07,d,x,y+.035,z,inside);
      // From inside, full-height doors remain ajar. AI still treats the occupant
      // as concealed: the opening is a deliberate gameplay allowance.
      for(const side of [-1,1]){
        const door=new THREE.Group();buildRoot.add(door);door.position.set(x+side*w/2,y,z+d/2);hideDoors.push({door,side});
        box(door,w/2-.018,h-.08,.065,-side*w*.25,h/2,0,shell);
        box(door,.045,.22,.09,-side*(w*.46),1.05,.065,silver);
        for(const sy of [.32,.5,1.42,1.6])box(door,w*.27,.018,.075,-side*w*.25,sy,0,edge);
        box(buildRoot,.045,h,.07,x+side*(w/2-.03),y+h/2,z+d/2,edge);
      }
    }else box(buildRoot,w,h,d,x,y+h/2,z,material(color));
    if(kind==='shelf'||kind==='fridge'){
      box(buildRoot,w-.12,h-.15,.035,x,y+h/2,z+d/2+.025,black);
      for(const sy of [.4,.95,1.5])box(buildRoot,w-.08,.06,d+.08,x,y+sy,z,metal);
    }else if(kind==='locker'&&!p.canHide){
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
    if(kind==='card')stock=box(buildRoot,.27,.018,.17,x,y+h+.015,z,material('#79a8a5'));
    if(kind==='shelf'||kind==='fridge'){
      const itemColor=Object.keys(p.loot)[0];
      stock=new THREE.InstancedMesh(cube,material(({chocolate:'#693d31',ramen:'#cf6b3f',water:'#8fc4ce',cola:'#b24538',crackers:'#d9bb6d',canned:'#8a9d84'})[itemColor]??'#a5be8a'),12);
      for(let i=0;i<12;i++){
        const matrix=new THREE.Matrix4().compose(new THREE.Vector3(x-w*.34+(i%4)*w*.22,y+.55+Math.floor(i/4)*.54,z+d/2+.03),new THREE.Quaternion(),new THREE.Vector3(w*.14,.28,.15));stock.setMatrixAt(i,matrix);
      }
      stock.userData.fade=true;stock.material=stock.material.clone();stock.material.transparent=true;stock.castShadow=true;group.add(stock);
    }
    const marker=new THREE.Group();marker.visible=false;
    if(p.front===-1){group.rotation.y=Math.PI;group.position.set(2*x,0,2*z);}
    occluders.push({group,dynamic:hideDoors.length>0});return{point:p,stock,marker,hideDoors};
  });
  buildRoot=staticRoot;

  // Batch static cubes by material. Hundreds of studs and fittings cost a few
  // instanced draw calls instead of a separate call for every piece.
  for(const o of occluders)o.group.traverse(n=>{if(n.isMesh){if(!n.userData.fade){n.userData.fade=true;n.material=n.material.clone();n.material.transparent=true;}n.userData.baseOpacity=n.material.opacity;n.userData.baseDepthWrite=n.material.depthWrite;}});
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

  const ambientLight=new THREE.HemisphereLight('#a1b7b7','#49534e',.65);scene.add(ambientLight);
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
  const deathLight=new THREE.PointLight('#d3b0a2',0,3.6,2);scene.add(deathLight);
  function updateLighting(a){
    const time=simulation.time,room=roomAt(a.x,a.z);
    const power=l=>(l.hall&&!simulation.hallPower||l.room==='train'&&!simulation.trainPower)?0:lampPower(l,time);
    LIGHT_SOURCES.forEach((l,i)=>{roomUniforms.uLampPower.value[i]=power(l);});
    const nearest=LIGHT_SOURCES.filter(l=>l.room===room&&l.kind!=='off').sort((l,r)=>((l.x-a.x)**2+(l.z-a.z)**2)-((r.x-a.x)**2+(r.z-a.z)**2));
    localLights.forEach((light,i)=>{
      const source=nearest[i];if(!source){light.intensity=0;return;}
      light.userData.fixture=source.id;light.color.set(source.color);
      light.position.set(source.x,source.y-.12,source.z);light.target.position.set(source.x,source.floorY??.3,source.z);
      light.intensity=(source.room==='station'?115:78)*power(source);
    });
    for(const fixture of fixtureModels){
      const brightness=power(fixture.source);fixture.material.emissiveIntensity=brightness*2.5;
      fixture.material.color.set(brightness>.1?fixture.source.color:'#273330');
    }
    const fx=Math.sin(student.facing),fz=Math.cos(student.facing);
    // The beam follows the lens in the hand, including turns and crouching.
    heldFlashlight.updateWorldMatrix(true,true);
    const lens=flashlightLens.getWorldPosition(new THREE.Vector3());
    const beam=new THREE.Vector3(0,0,1).applyQuaternion(heldFlashlight.getWorldQuaternion(new THREE.Quaternion()));
    if(firstPerson&&!simulation.ending){
      camera.getWorldDirection(beam);lens.copy(camera.position).addScaledVector(beam,.2);lens.y-=.18;
    }
    sightLight.position.copy(lens).addScaledVector(beam,.025);
    sightLight.target.position.copy(lens).addScaledVector(beam,5);
    sightBaseLight.position.set(a.x,a.y+.16,a.z);
    sightBaseLight.target.position.set(a.x+fx*3,a.y+.1,a.z+fz*3);
    const flashlight=a.hasFlashlight&&heldFlashlight.visible&&a.flashlightOn!==false;
    flashlightGlass.emissiveIntensity=flashlight?2.5:0;
    flashlightGlass.color.set(flashlight?'#eef4d7':'#788481');
    roomUniforms.uFlashlightOn.value=flashlight?1:0;
    sightBaseLight.intensity=flashlight?.65:0;
    sightLight.intensity=flashlight?38:0;footLight.intensity=flashlight?2:0;footLight.position.set(a.x,a.y+.55,a.z);
    const dying=simulation.death;
    deathLight.intensity=dying?7:0;deathLight.position.set(a.x+.6,a.y+1.1,a.z+.6);
    if(dying){roomUniforms.uFlashlightOn.value=1;sightBaseLight.intensity=.7;footLight.intensity=3;}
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
  const routeCharacterMaterials=new Map();
  function character(infected,type='student',targetScene=scene){
    const root=new THREE.Group(),rig=new THREE.Group();root.add(rig);targetScene.add(root);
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
    const mouth=part(head,.065,infected?.03:.013,.018,0,-.123,.14,infected?material('#58413a'):material('#876b58'),.004);
    const jaw=infected?part(head,.115,.045,.085,0,-.145,.105,skin,.012):null;
    if(infected)part(head,.025,.07,.015,.025,-.16,.112,rust,.004);
    if(infected){
      mouth.position.z=.182;mouth.scale.x=1.25;
      const socket=material('#2a2624'),deadEye=material('#d4d1b7'),bruise=material('#5b4548'),blood=material('#713331');
      for(const side of [-1,1]){
        const brow=part(head,.095,.038,.019,side*.078,.016,.171,socket,.008);brow.rotation.z=side*.2;
        part(head,.044,.024,.018,side*.079,-.024,.177,deadEye,.004);
        part(head,.016,.022,.012,side*.079,-.023,.189,material('#3e2726'),.003);
        part(head,.065,.026,.022,side*.12,-.065,.153,bruise,.006);
      }
      part(head,.028,.11,.018,.115,-.11,.144,blood,.003);
      part(head,.085,.035,.022,0,-.12,.16,socket,.005);
      for(const x of [-.027,0,.027])part(head,.017,.016,.016,x,-.11,.177,material('#b3ad8c'),.002);
      for(const [x,y,w,h] of [[-.16,.27,.045,.16],[.11,-.07,.1,.035],[.03,.04,.03,.12]])part(torso,w,h,.018,x,y,.16,blood,.004);
    }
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
    shadow.rotation.x=-Math.PI/2;targetScene.add(shadow);
    if(targetScene!==scene)root.traverse(object=>{
      if(!object.isMesh)return;
      const shared=object.material;
      if(!routeCharacterMaterials.has(shared))routeCharacterMaterials.set(shared,shared.clone());
      object.material=routeCharacterMaterials.get(shared);
    });
    return{root,rig,hips,torso,head,mouth,jaw,legs,knees,ankles,soles,arms,elbows,shadow,type,walkBlend:0,runBlend:0};
  }
  const student=character(false),zombieModels=simulation.zombies.map(z=>character(true,z.type)),infected=zombieModels[0];
  const companionModel=expanded?character(true,'commuter'):null;
  const introRunner=expanded?character(true,'teen'):null;
  for(const [i,z] of simulation.zombies.entries())if(z.behavior==='firesuit'){
    const m=zombieModels[i];box(m.torso,.46,.10,.31,0,-.07,0,material('#d4ae52'));
    box(m.head,.36,.16,.065,0,.03,.154,material('#1c2929',{metalness:.55}));
  }
  const endingCast=ENDING_ZOMBIES.map(c=>{
    const model=character(true,c.type);
    model.root.name='ending-only-zombie-'+c.id;model.root.visible=model.shadow.visible=false;
    scene.remove(model.root,model.shadow);
    const actor={...simulation.zombie,id:c.id,type:c.type,hp:100,grounded:true,surface:'outdoor-cinematic',scale:ZOMBIE_TYPES[c.type].scale,
      corpseRemoved:false,departed:false,leap:null,stunLeft:0,attack:0,hurt:0,hitAge:10,deadAge:0,crouching:false,jumpPrep:0,landing:0,running:false};
    return {model,actor};
  });
  const heldFlashlight=new THREE.Group();heldFlashlight.name='held-red-flashlight';student.rig.add(heldFlashlight);
  heldFlashlight.scale.setScalar(FLASHLIGHT.scale);
  const flashlightPaint=material('#bd3029',{metalness:.25,roughness:.42,emissive:'#8a1812',emissiveIntensity:.2});
  const flashlightRubber=material('#222b2b',{roughness:.85});
  const flashlightGlass=material('#eef4d7',{emissive:'#e5efc9',emissiveIntensity:2.5,roughness:.2});
  function flashlightCylinder(radius,backRadius,length,z,mat){
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius,backRadius,length,12),mat);
    mesh.rotation.x=Math.PI/2;mesh.position.z=z;mesh.castShadow=mesh.receiveShadow=true;heldFlashlight.add(mesh);return mesh;
  }
  flashlightCylinder(.058,.058,.29,-.015,flashlightPaint);
  flashlightCylinder(.064,.064,.035,-.165,flashlightRubber);
  for(const z of [-.09,-.055,.035])flashlightCylinder(.061,.061,.014,z,flashlightRubber);
  flashlightCylinder(.095,.061,.11,.175,flashlightPaint);
  flashlightCylinder(.098,.098,.032,.238,flashlightRubber);
  flashlightCylinder(.081,.081,.008,.257,silver);
  const flashlightLens=flashlightCylinder(.069,.069,.009,.264,flashlightGlass);
  flashlightLens.castShadow=false;
  box(heldFlashlight,.035,.018,.055,0,.061,.078,flashlightRubber);
  const flashlightStrap=new THREE.Mesh(new THREE.TorusGeometry(.045,.008,4,10),flashlightRubber);
  flashlightStrap.position.set(0,-.055,-.18);heldFlashlight.add(flashlightStrap);
  const droppedFlashlight=heldFlashlight.clone();droppedFlashlight.name='seat-red-flashlight';staticRoot.add(droppedFlashlight);
  droppedFlashlight.position.set(FLASHLIGHT.x,TRAIN.floor+.13,FLASHLIGHT.z+.16);droppedFlashlight.rotation.set(0,Math.PI/2,.1);
  const switchModel=new THREE.Group();scene.add(switchModel);switchModel.position.set(TRAIN_SWITCH.x,TRAIN_SWITCH.y,TRAIN_SWITCH.z);
  box(switchModel,.27,.38,.08,0,0,0,edge);box(switchModel,.21,.3,.09,0,0,.025,silver);
  const switchButton=box(switchModel,.115,.15,.07,0,-.03,.1,black);
  const switchIndicator=material('#a3cc80',{emissive:'#95ce60',emissiveIntensity:1.5});
  box(switchModel,.09,.035,.015,0,.105,.077,switchIndicator);
  mountSign('객실 조명',TRAIN_SWITCH.x,TRAIN_SWITCH.y+.33,TRAIN_SWITCH.z+.04,.7,.16);
  const heldCrowbar=crowbar(student.rig);
  const heldSpear=new THREE.Group();student.rig.add(heldSpear);
  box(heldSpear,.065,2.3,.065,0,.68,0,material('#8c7050'));
  box(heldSpear,.085,.32,.085,0,.2,0,black);
  box(heldSpear,.09,.18,.09,0,1.76,0,material('#b3ac8c'));
  const spearTip=new THREE.Mesh(new THREE.ConeGeometry(.13,.45,4),silver);spearTip.position.y=2;heldSpear.add(spearTip);
  const droppedCrowbar=crowbar(staticRoot);droppedCrowbar.position.set(escapeTool.x,TRAIN.floor+.08,escapeTool.z+.28);droppedCrowbar.rotation.set(-Math.PI/2,0,-.65);
  const noticeModel=new THREE.Group();staticRoot.add(noticeModel);noticeModel.position.set(NOTICE.x,TRAIN.floor+.025,NOTICE.z);noticeModel.rotation.y=.22;
  box(noticeModel,.45,.012,.32,0,0,0,material('#bcb295'));
  for(let i=0;i<5;i++)box(noticeModel,i===0?.3:.33,.002,.008,0,.008,-.105+i*.045,material(i===0?'#6b4837':'#797565'));
  const noticeOutline=new THREE.Group();noticeModel.add(noticeOutline);
  const noticeOutlineMaterial=new THREE.MeshBasicMaterial({color:'#e34b3f'});
  for(const z of [-.185,.185])box(noticeOutline,.51,.008,.018,0,.012,z,noticeOutlineMaterial);
  for(const x of [-.246,.246])box(noticeOutline,.018,.008,.388,x,.012,0,noticeOutlineMaterial);
  const noticeLabel=new THREE.Group();staticRoot.add(noticeLabel);buildRoot=noticeLabel;
  buildRoot=staticRoot;
  const pickupLabel=new THREE.Group();staticRoot.add(pickupLabel);buildRoot=pickupLabel;
  buildRoot=staticRoot;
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
  const bloodRoot=new THREE.Group();scene.add(bloodRoot);bloodRoot.visible=false;
  const bloodMaterial=material('#8f2024',{roughness:.45,emissive:'#3a080b',emissiveIntensity:.1});
  const bloodDrops=Array.from({length:24},(_,i)=>{
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(.016+(i%3)*.004,5,4),bloodMaterial);mesh.castShadow=false;bloodRoot.add(mesh);return mesh;
  });
  const bloodPool=new THREE.Mesh(new THREE.CircleGeometry(.36,14),bloodMaterial);bloodPool.rotation.x=-Math.PI/2;bloodPool.receiveShadow=true;bloodRoot.add(bloodPool);
  const roomUniforms={uFirstPerson:{value:0},uOutdoorScene:{value:0},uRoomPlayer:{value:new THREE.Vector2(-6,.35)},uRoomBounds:{value:new THREE.Vector4(ROOM_BOUNDS.minX,ROOM_BOUNDS.minZ,ROOM_BOUNDS.maxX,ROOM_BOUNDS.maxZ)},uActiveRoom:{value:0},uPeekPass:{value:0},uSightDirection:{value:new THREE.Vector2(0,-1)},uFlashlightOn:{value:1},uLampPower:{value:new Float32Array(LIGHT_SOURCES.length)}};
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
        shader.fragmentShader='uniform float uOutdoorScene;\nuniform float uFirstPerson;\n'+ROOM_SHADER+LIGHTING_SHADER+shader.fragmentShader.replace('#include <dithering_fragment>',`float roomLight=mix(roomVisibility(vRoomPosition.xz),1.0,uOutdoorScene);
          if(uFirstPerson>0.5){gl_FragColor.rgb *= roomLight;}
          else if(uPeekPass>0.5){
            if(roomLight>0.999||roomLight<0.001)discard;
            gl_FragColor.rgb *= roomLight;
          }else if(roomLight<0.999)discard;
          gl_FragColor.rgb *= mix(sightVisibility(vRoomPosition.xz),1.0,uOutdoorScene);
          #include <dithering_fragment>`);
      };
      mat.customProgramCacheKey=()=> 'dead-seoul-perspective-rooms-v6';mat.needsUpdate=true;
    }
  });
  // Build after the interior shader pass: the outdoor set has real daylight.
  const outdoor=buildOutdoor({THREE,scene});
  const escapeGeometry=expanded?buildEscapeGeometry({THREE,scene,station:stationRoot,box,material,mountSign,occluders}):null;
  const firstPersonView=createFirstPersonView({THREE,flashlight:heldFlashlight,crowbar:heldCrowbar,spear:heldSpear});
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
  function animate(model,a,isZombie,world=simulation){
    model.root.visible=!a.corpseRemoved;model.shadow.visible=!a.corpseRemoved;
    const actorIdentity=world===simulation?a:a.id??a;
    if(model.actor!==actorIdentity||world!==simulation&&model.motionTime>world.time){model.actor=actorIdentity;model.motionTime=world.time;model.facing=a.angle;model.walkBlend=0;model.runBlend=0;model.crouchBlend=0;}
    const dt=clamp(world.time-model.motionTime,0,.05);model.motionTime=world.time;
    const moving=a.moving&&a.grounded&&!a.jumpPrep&&!a.landing&&a.hp>0;
    model.walkBlend=THREE.MathUtils.damp(model.walkBlend,moving?1:0,moving?12:16,dt);
    model.runBlend=THREE.MathUtils.damp(model.runBlend,a.running?1:0,10,dt);
    model.crouchBlend=THREE.MathUtils.damp(model.crouchBlend,!isZombie&&a.crouching?1:0,14,dt);
    model.facing+=Math.atan2(Math.sin(a.angle-model.facing),Math.cos(a.angle-model.facing))*(1-Math.exp(-18*dt));
    model.root.position.set(a.x,a.y,a.z);model.root.rotation.set(0,model.facing,0);
    const ground=a.surface==='outdoor-cinematic'?8.3:world.support(a.x,a.z,a.y+.025)?.y??a.airFrom??.3;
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
    model.hips.position.y=pose.hip+(moving?0:Math.sin(world.time*2.5)*.003);
    model.hips.rotation.set(0,0,pose.sway-localX*hit*.045);
    model.torso.position.set(localX*hit*.025,.15+(LEG.hipHeight-pose.hip)*.25,localZ*hit*.035);
    model.torso.rotation.set(pose.lean+localZ*hit*.28,-pose.twist+localX*hit*.12,-pose.sway*.6);
    model.head.rotation.set((isZombie?.08:-.25*crouch)-localZ*reaction(a.hitAge-.045)*.13,pose.twist*.3,0);
    if(model.jaw){model.jaw.position.y=-.145;model.mouth.scale.y=1;}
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
    if(isZombie&&a.hp>0&&a.hasSeenPlayer&&!a.retreating&&!a.leap&&!(a.stunLeft>0)){
      const stride=Math.sin(a.gait*Math.PI*2),lurch=Math.sin(a.gait*Math.PI);
      model.torso.rotation.x+=.12+model.runBlend*.1;model.torso.rotation.z+=lurch*.028*model.walkBlend;
      model.head.rotation.set(-.16+stride*.018,Math.sin(world.time*1.3+a.id)*.035,.055+lurch*.025);
      model.arms[0].rotation.set(-.73+stride*.09,0,.14);model.arms[1].rotation.set(-.92-stride*.12,0,-.11);
      model.elbows[0].rotation.set(-.37-stride*.07,0,0);model.elbows[1].rotation.set(-.57+stride*.08,0,0);
    }
    if(isZombie&&a.hp>0&&(a.roarAge??10)<1.2&&!a.leap&&!(a.stunLeft>0)){
      const roar=smooth(0,.1,a.roarAge)*(1-smooth(.65,1.2,a.roarAge));
      model.head.rotation.x-=roar*.22;model.mouth.scale.y=1+roar*2.4;
      if(model.jaw)model.jaw.position.y-=roar*.045;
    }
    if(a.attack>0){
      const duration=isZombie?.78:ITEMS[a.weapon]?.duration??.48,progress=1-a.attack/duration;
      const thrust=smooth(.12,.43,progress)*(1-smooth(.48,1,progress));
      model.torso.rotation.y-=thrust*.3;model.torso.rotation.x+=thrust*.05;
      model.arms[1].rotation.x=-.55-thrust*.9;model.elbows[1].rotation.x=-.95+thrust*.85;
      model.arms[0].rotation.x=-.45;model.elbows[0].rotation.x=-.9;
    }
    if(!isZombie&&a.weapon==='crowbar'&&!world.tutorial&&!a.prying&&a.hp>0){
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
      const progress=world.opening?.progress??0,pull=Math.sin(progress*Math.PI*8),effort=smooth(0,.18,progress);
      model.torso.rotation.x=.12+effort*(.09+pull*.06);model.torso.rotation.y=pull*.08;
      model.arms[1].rotation.set(-1.1+pull*.18,0,-.1);model.elbows[1].rotation.x=-.65-pull*.15;
      model.arms[0].rotation.set(-1.05+pull*.18,0,.25);model.elbows[0].rotation.x=-.65;
      model.head.rotation.x=.1;
    }
    if(!isZombie&&!a.prying&&a.hp>0&&a.hasFlashlight&&a.flashlightOn!==false){
      // Upper arm stays close to the ribs; the bent forearm carries the torch.
      const sway=Math.sin(a.gait*Math.PI*2)*.035*model.walkBlend;
      model.arms[0].rotation.set(-.18-.18*crouch+sway,0,.035);
      model.elbows[0].rotation.set(-1.28-sway,0,0);
    }
    model.shadow.position.set(a.x,ground+.012,a.z);model.shadow.scale.setScalar((a.scale??1)*(a.grounded?1:.75));model.shadow.material.opacity=a.grounded?.4:.23;
    const death=world.death;
    if(isZombie&&a.stunLeft>0&&!death){
      model.torso.rotation.x=.28;model.head.rotation.set(.2,0,Math.sin(world.time*2.2)*.055);
      model.arms.forEach((arm,i)=>arm.rotation.set(.15,0,i===0?.1:-.1));model.elbows.forEach(elbow=>elbow.rotation.set(-.2,0,0));
    }
    if(isZombie&&death?.killerId===a.id){
      const age=death.age,bite=smooth(0,.18,age)*(1-smooth(.95,1.6,age)),chew=Math.sin(age*27);
      model.torso.rotation.set(.32*bite+chew*.035*bite,0,0);model.head.rotation.set(.22*bite+chew*.04*bite,0,0);
      model.arms.forEach((arm,i)=>arm.rotation.set(-1.03*bite,0,(i===0?.15:-.15)*bite));
      model.elbows.forEach(elbow=>elbow.rotation.set(-.85*bite,0,0));
      if(model.jaw){model.jaw.position.y=-.145-(.015+.012*chew)*bite;model.mouth.scale.y=1+(.7+.5*chew)*bite;}
    }
    if(a.hp<=0){
      const age=death&&!isZombie?death.age:a.deadAge,fall=death&&!isZombie?smooth(.65,1.65,age):smooth(.06,.7,age);
      model.rig.rotation.x=-fall*Math.PI/2+(death&&!isZombie?Math.sin(age*45)*.025*(1-fall):0);model.rig.position.y=fall*.23;
      model.hips.position.y=LEG.hipHeight-.08*Math.sin(Math.PI*fall);model.hips.rotation.set(0,0,0);model.torso.position.set(0,.15,0);model.torso.rotation.set(0,0,0);model.head.rotation.set(0,0,0);
      model.arms.forEach((arm,i)=>{arm.rotation.x=-.25-(death&&!isZombie?.9*(1-fall):0);arm.rotation.z=i===0?.15:-.2;});model.elbows.forEach(elbow=>{elbow.rotation.x=-.15-(death&&!isZombie?.7*(1-fall):0);});model.legs.forEach(leg=>{leg.rotation.x=0;});model.knees.forEach(k=>{k.rotation.x=0;});model.ankles.forEach(ankle=>ankle.rotation.set(0,0,0));
      if(a.surface?.startsWith('escalator-'))model.root.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.atan(.5)*fall));
    }
  }
  function fit(){
    const w=window.innerWidth,h=window.innerHeight,scale=Math.min(w/640,h/360);
    const width=640*scale,height=360*scale;
    Object.assign(canvas.style,{width:width+'px',height:height+'px',left:Math.floor((w-width)/2)+'px',top:Math.floor((h-height)/2)+'px'});
    sharpSigns.fit();
  }
  function updateCamera(){
    const a=simulation.player,dt=clamp(simulation.time-cameraMotionTime,0,.05);cameraMotionTime=simulation.time;
    const ending=simulation.ending;
    const board=simulation.chapter?.runEnded;
    if(board){
      const t=board.elapsed/board.duration,target={x:195-2.5*t,y:1.75,z:-43.3};
      camera.position.set(200.4-4.7*t,3.32+t*.82,-37.0-t*1.5);camera.fov=49;camera.updateProjectionMatrix();
      camera.lookAt(target.x,target.y,target.z);camera.updateMatrixWorld();cameraFrame={...cameraFrame,mode:'cinematic',shot:'evac-bus',target,fov:camera.fov};
      projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(projection);return;
    }
    if(ending){
      endingCameraStart??={position:camera.position.clone(),target:new THREE.Vector3(cameraFrame.target.x,cameraFrame.target.y,cameraFrame.target.z),fov:camera.fov};
      const blend=smooth(0,1.2,ending.elapsed),shot=ending.camera;
      camera.position.copy(endingCameraStart.position).lerp(new THREE.Vector3(shot.position.x,shot.position.y,shot.position.z),blend);
      const target=endingCameraStart.target.clone().lerp(new THREE.Vector3(shot.target.x,shot.target.y,shot.target.z),blend);
      camera.fov=mix(endingCameraStart.fov,shot.fov,blend);camera.updateProjectionMatrix();camera.lookAt(target);camera.updateMatrixWorld();
      cameraFrame={...cameraFrame,mode:'cinematic',shot:ending.shot,target:{x:target.x,y:target.y,z:target.z},fov:camera.fov};
      projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(projection);return;
    }
    endingCameraStart=null;
    if(firstPerson||a.hidden){
      cameraFrame=firstPersonRig.sample(a,dt,simulation.death?.age??0);
      const {position,target,fov,roll}=cameraFrame;
      camera.position.set(position.x,position.y,position.z);camera.fov=fov;camera.updateProjectionMatrix();
      camera.lookAt(target.x,target.y,target.z);camera.rotateZ(roll);camera.updateMatrixWorld();
      impactView={watching:false,blend:0};
      projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(projection);return;
    }
    cameraFrame=cameraRig.sample(a,dt);
    const {position,target,fov}=cameraFrame;
    camera.position.set(position.x,position.y,position.z);camera.fov=fov;camera.updateProjectionMatrix();
    const z=simulation.zombie;impactView=impactFocus.sample(a,z,dt,roomAt(a.x,a.z)===roomAt(z.x,z.z));
    const impactCameraBlend=impactView.blend;
    const right=cameraFrame.right;
    const shift=((z.x-a.x)*right.x+(z.z-a.z)*right.z)*.5*impactCameraBlend;
    camera.position.x+=right.x*shift+Math.sin(cameraFrame.yaw)*3*impactCameraBlend;
    camera.position.z+=right.z*shift+Math.cos(cameraFrame.yaw)*3*impactCameraBlend;
    camera.lookAt(target.x+right.x*shift,target.y,target.z+right.z*shift);camera.updateMatrixWorld();
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(projection);
  }
  function resetView(){hitFlash=0;hitPoint=null;lastMovementKeys.clear();impactFocus.reset();cameraRig.reset(simulation.player);firstPersonRig.reset(simulation.player);endingCameraStart=null;cameraMotionTime=simulation.time;student.root.visible=true;zombieModels.forEach(m=>{m.root.visible=m.shadow.visible=true;});updateCamera();}
  function reset(cp=0,stage=0){
    if(cp)simulation.startAt(cp);else if(stage)simulation.startStage(stage);else simulation.reset();
    if(firstPerson&&!cp&&stage<=1)simulation.player.z=-.7;
    simulation.startChapter();resetView();
  }
  function respawn(){const restored=simulation.respawn();if(!restored&&firstPerson)simulation.player.z=-.7;resetView();return restored;}
  const occlusionRay=new THREE.Ray(),occlusionHit=new THREE.Vector3(),occlusionTarget=new THREE.Vector3();
  function render(fade=0){
    updateCamera();animate(student,simulation.player,false);
    const a=simulation.player;
    const ending=simulation.ending,chapter=simulation.chapter,exterior=chapter?.stage>=4,under=exterior&&a.y< -1;
    const daylight=ending?smooth(0,1.1,ending.elapsed):exterior?1:0;
    const eyes=(firstPerson||!!a.hidden)&&!ending&&!chapter?.runEnded;
    student.root.visible=student.shadow.visible=(!firstPerson||!!ending&&ending.elapsed>=.3)&&!a.hidden&&!chapter?.runEnded;
    roomUniforms.uFirstPerson.value=eyes?1:0;
    student.mouth.scale.y=1;
    endingCast.forEach(({model,actor},i)=>{
      const frame=ending?.cast[i];
      if(!frame?.visible){model.root.visible=model.shadow.visible=false;if(model.root.parent)scene.remove(model.root,model.shadow);return;}
      if(!model.root.parent){scene.add(model.root,model.shadow);model.actor=null;}
      Object.assign(actor,frame);animate(model,actor,true);
    });
    outdoor.setVisible(!!ending);staticRoot.visible=!exterior&&(!ending||ending.elapsed<3.7);
    scene.background.set('#000000').lerp(outdoor.sky,daylight);
    ambientLight.color.set(daylight?'#d6e7ef':'#a1b7b7');ambientLight.groundColor.set(daylight?'#aea38a':'#49534e');ambientLight.intensity=under?.29:mix(.65,1.3,daylight);
    renderer.toneMappingExposure=mix(1.16,.88,daylight);
    roomUniforms.uOutdoorScene.value=daylight;
    escapeGeometry?.update(simulation);
    if(companionModel){
      const companion=chapter.companion;
      companionModel.root.visible=companionModel.shadow.visible=!!companion&&!ending&&!chapter.runEnded;
      if(companion&&companionModel.root.visible)animate(companionModel,{...a,...companion,deadAge:0,prying:false,attack:0,crouching:false},false);
      introRunner.root.visible=introRunner.shadow.visible=chapter.stage===4&&chapter.streetIntro>0;
      if(introRunner.root.visible)animate(introRunner,{...simulation.zombie,x:98+chapter.streetIntro*6,z:-25.8,y:.3,angle:-Math.PI/2,hp:100,moving:true,running:true,speed:5.3,gait:chapter.streetIntro*6},true);
    }
    drinkModels.forEach(({root,variants,label},i)=>{
      const drink=simulation.drinks[i];root.visible=!!drink;label.visible=false;
      if(!drink)return;
      root.position.set(drink.x,drink.y,drink.z);root.rotation.set(drink.rotation,drink.id*.9,0);
      for(const type of Object.keys(variants))variants[type].visible=type===drink.type;
      label.position.set(drink.x,0,drink.z);
      label.visible=drink.settled&&Math.hypot(a.x-drink.x,a.z-drink.z)<2.5;
    });
    const sightAngle=eyes?firstPersonRig.yaw:student.facing;
    roomUniforms.uSightDirection.value.set(Math.sin(sightAngle),Math.cos(sightAngle));
    simulation.zombies.forEach((z,i)=>{
      const model=zombieModels[i];
      const matchingStage=exterior?z.section===simulation.section:z.section!=='street'&&z.section!=='plaza';
      if(expanded&&(!matchingStage||!simulation.canRenderZombie(z)||(exterior&&Math.hypot(z.x-a.x,z.z-a.z)>52))){model.root.visible=model.shadow.visible=false;return;}
      if(z.region==='train'&&(!insideTrain(a)||z.dormant)){model.root.visible=model.shadow.visible=false;if(model.root.parent)scene.remove(model.root,model.shadow);return;}
      if(!model.root.parent){scene.add(model.root,model.shadow);model.actor=null;}
      animate(model,z,true);
      if(z.hp<=0&&!z.corpseRemoved&&z.deadAge>.85&&(z.id!==0||simulation.corpseSearched)){actorBox.setFromObject(model.root);if(!frustum.intersectsBox(actorBox))z.corpseRemoved=true;}
      const local=matchingStage&&simulation.canRenderZombie(z)&&(z.region==='station'||simulation.isZombieActive(z))&&!ending&&!z.corpseRemoved&&z.tutorialActive!==false&&(exterior?Math.hypot(z.x-a.x,z.z-a.z)<52:visibilityAt(z.x,z.z,a)>0);
      model.root.visible=model.shadow.visible=local;
    });
    heldCrowbar.visible=!simulation.tutorial&&a.weapon==='crowbar'&&!a.prying&&a.hp>0;
    heldSpear.visible=(a.weapon==='woodSpear'||a.weapon==='scrapSpear')&&!a.prying&&a.hp>0;
    const held=heldSpear.visible?heldSpear:heldCrowbar;
    if(held.visible){
      const {grip,axis}=student.weaponPose;held.position.set(grip.x,grip.y,grip.z);
      held.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(axis.x,axis.y,axis.z));
      heldSpear.scale.setScalar(a.weapon==='woodSpear'?.83:1);
    }
    droppedCrowbar.visible=!simulation.inventory.crowbar&&insideTrain(a);
    droppedFlashlight.visible=!a.hasFlashlight&&simulation.noticeRead;
    noticeModel.visible=!simulation.noticeRead;
    noticeLabel.visible=false;pickupLabel.visible=false;
    stationArchitecture.animateEscalators(simulation.time);
    switchButton.rotation.x=simulation.trainPower?-.1:.15;
    switchIndicator.emissiveIntensity=simulation.trainPower?1.5:.04;
    const searched=new Set(simulation.searched);
    for(const {point,stock,marker,hideDoors} of supplyModels){
      const empty=searched.has(point.id)||(point.kind==='tap'&&simulation.tapUses>=point.uses);
      if(stock)stock.visible=!empty;
      marker.visible=false;
      const entry=a.hidden===point.id?1+Math.sin(Math.PI*clamp(a.hiding.elapsed/.65,0,1))*.25:0;
      for(const {door,side} of hideDoors)door.rotation.y=side*entry;
    }
    const opening=simulation.opening;pryCrowbar.visible=!!opening&&!eyes;
    if(opening){
      const pull=Math.sin(opening.progress*Math.PI*8),side=a.z>TRAIN.rear?1:-1;
      pryCrowbar.position.set(opening.x,a.y+1.13,TRAIN.rear+side*(.4+.08*opening.progress));
      pryCrowbar.rotation.set(-side*(.85+pull*.16),0,-.12+pull*.1);
      const grip=student.rig.worldToLocal(pryCrowbar.position.clone()),axis=new THREE.Vector3(0,1,0).applyQuaternion(pryCrowbar.quaternion);
      axis.applyQuaternion(student.rig.getWorldQuaternion(new THREE.Quaternion()).invert());placeHands(student,grip,axis);
    }
    heldFlashlight.visible=!ending&&a.hasFlashlight&&(a.hp>0||!!simulation.death);
    if(heldFlashlight.visible){
      if(a.prying||simulation.death){
        // Set the torch by the feet so both hands can work in the blackout.
        heldFlashlight.position.set(.45,.12,.15);
        heldFlashlight.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),new THREE.Vector3(0,.65,1).normalize());
      }else if(a.flashlightOn!==false||!a.weapon){
        const wrist=student.elbows[0].localToWorld(new THREE.Vector3(0,-.29,.035));
        heldFlashlight.position.copy(student.rig.worldToLocal(wrist));
        heldFlashlight.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),new THREE.Vector3(0,a.flashlightOn!==false?-.2:-1,a.flashlightOn!==false?1:.15).normalize());
      }else{
        // Both hands remain available for equipment when the lamp is off.
        heldFlashlight.position.set(-.25,student.hips.position.y,.02);heldFlashlight.rotation.set(Math.PI/2,0,0);
      }
    }
    const death=simulation.death;bloodRoot.visible=!!death;
    if(death){
      bloodRoot.position.set(death.x,death.y,death.z);
      const emitter=student.head.getWorldPosition(new THREE.Vector3()).sub(bloodRoot.position);emitter.y-=.13;
      bloodDrops.forEach((drop,i)=>{
        const t=death.age-(.14+Math.floor(i/8)*.2),flight=Math.max(0,t),vx=Math.sin(i*2.41)*.85,vz=Math.cos(i*1.87)*.75;
        drop.visible=t>=0&&t<1.3;drop.position.set(emitter.x+vx*flight,Math.max(.025,emitter.y+.5*flight-3.7*flight*flight),emitter.z+vz*flight);drop.scale.set(1,1.8,1);
      });
      bloodPool.visible=death.age>.4;bloodPool.position.set(0,.012,-.2);bloodPool.scale.setScalar(smooth(.4,2.2,death.age));
    }
    updateLighting(a);
    if(ending){for(const light of localLights)light.intensity=0;sightLight.intensity=sightBaseLight.intensity=footLight.intensity=0;}
    roomUniforms.uRoomPlayer.value.set(a.x,a.z);roomUniforms.uActiveRoom.value=roomAt(a.x,a.z)==='train'?0:1;
    for(const o of occluders){
      if(o.dynamic||!o.bounds){o.group.updateWorldMatrix(true,true);o.bounds??=new THREE.Box3();o.bounds.setFromObject(o.group);}
      // The other room is only visible through the existing small peek envelope.
      // Avoid hundreds of black, shader-masked B1 draw calls while inside the train.
      const b=o.bounds,cx=(b.min.x+b.max.x)/2,cz=(b.min.z+b.max.z)/2;
      const sameRoom=roomAt(cx,cz)===roomAt(a.x,a.z);
      const nearestX=clamp(a.x,b.min.x,b.max.x),nearestZ=clamp(a.z,b.min.z,b.max.z);
      o.group.visible=sameRoom||Math.hypot(a.x-nearestX,a.z-nearestZ)<3;
      if(!o.group.visible)continue;
      const cut=!eyes&&[.25,.9,1.65].some(height=>{
        occlusionTarget.set(a.x,a.y+height,a.z);
        const distance=camera.position.distanceTo(occlusionTarget);
        occlusionRay.set(camera.position,occlusionTarget.sub(camera.position).normalize());
        const intersects=occlusionRay.intersectBox(o.bounds,occlusionHit);
        return !!intersects&&camera.position.distanceTo(occlusionHit)<distance-.25;
      });
      o.group.userData.occluded=cut;
      o.group.traverse(n=>{if(n.isMesh){n.material.opacity=cut?Math.min(.08,n.userData.baseOpacity??1):(n.userData.baseOpacity??1);n.material.depthWrite=!cut&&(n.userData.baseDepthWrite??true);n.castShadow=!cut;}});
    }
    for(const door of doorModels){
      const state=simulation.doorStates.find(d=>d.x===door.position.x);
      const slide=.87*(.18*smooth(0,.78,state.progress)+.82*smooth(.72,1,state.progress));
      for(const {panel,side} of door.userData.panels)panel.position.x=side*slide;
      door.userData.label.material=state.locked?door.userData.lockedLabel:door.userData.openLabel;
      const opacity=door.userData.occluded?.08:1;
      door.traverse(n=>{if(n.isMesh){n.material.opacity=opacity;n.material.depthWrite=opacity===1;n.castShadow=opacity===1;}});
    }
    const gateState=simulation.doorStates.find(d=>d.x===12);
    const gateSlide=.87*(.18*smooth(0,.78,gateState.progress)+.82*smooth(.72,1,gateState.progress));
    for(const {panel,side} of stationArchitecture.gatePanels)panel.position.x=side*gateSlide;
    const progress=simulation.stationProgress;
    for(const {panel,side} of expansionArchitecture.ticketPanels)panel.position.x=side*.92*smooth(0,1,progress.ticketGate.progress);
    for(const {panel,side} of expansionArchitecture.exitPanels)panel.position.x=side*1.35*smooth(0,1,progress.exitOne.progress);
    expansionArchitecture.lampMaterial.color.set(progress.ticketGate.open?'#71b38b':'#b25a4c');
    expansionArchitecture.lampMaterial.emissive.set(progress.ticketGate.open?'#437850':'#a53f30');
    spark.visible=hitFlash>0;
    if(spark.visible&&hitPoint)spark.position.set(hitPoint.x,hitPoint.y,hitPoint.z);
    renderer.render(scene,camera);
    lastRenderStats={calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,passes:1};
    if(!firstPerson&&!ending&&wallProximity(a).distance<.95){
      roomUniforms.uPeekPass.value=1;renderer.shadowMap.autoUpdate=false;
      renderer.setRenderTarget(peekTarget);renderer.render(scene,camera);renderer.setRenderTarget(null);
      lastRenderStats.calls+=renderer.info.render.calls;lastRenderStats.triangles+=renderer.info.render.triangles;
      roomUniforms.uPeekPass.value=0;renderer.shadowMap.autoUpdate=true;
      renderer.autoClear=false;renderer.render(peekScene,peekCamera);renderer.autoClear=true;
      lastRenderStats.calls+=renderer.info.render.calls;lastRenderStats.triangles+=renderer.info.render.triangles;lastRenderStats.passes=3;
    }
    if(eyes){
      const light=sightAt(a.x,a.z,{...a,angle:firstPersonRig.yaw},simulation.time,simulation.hallPower,simulation.trainPower);
      const stats=firstPersonView.render(renderer,a,cameraFrame,{light,opening:simulation.opening});
      lastRenderStats.calls+=stats.calls;lastRenderStats.triangles+=stats.triangles;lastRenderStats.passes++;
    }else firstPersonView.hide();
    canvas.style.filter=fade>0?`brightness(${Math.max(0,1-fade)})`:'';
    sharpSigns.render(fade,!!ending||!!a.hidden||exterior);
  }
  let lastMovementKeys=new Set();
  function update(dt,keys,bagOpen,realDt=dt){
    lastMovementKeys=new Set(keys);
    if(firstPerson&&!bagOpen&&!simulation.ending){simulation.player.firstPersonYaw=firstPersonRig.yaw;simulation.player.firstPersonPitch=firstPersonRig.pitch;}
    const prior=simulation.chapter?.stage;
    simulation.update(dt,keys,bagOpen,{...(firstPerson?firstPersonRig.input(keys):cameraRig.input(keys)),realDt});
    if(prior!==simulation.chapter?.stage&&simulation.chapter?.stage>=4)resetView();
    hitFlash=Math.max(0,hitFlash-dt);
  }
  function setPerspective(mode){firstPerson=mode==='first';resetView();}
  function look(dx,dy){
    if(!firstPerson||simulation.ending||!expanded&&simulation.alarm||simulation.player.hp<=0)return false;
    firstPersonRig.look(dx,dy);Object.assign(simulation.player,{angle:firstPersonRig.yaw,firstPersonYaw:firstPersonRig.yaw,firstPersonPitch:firstPersonRig.pitch});return true;
  }
  function cycleCamera(){
    const a=simulation.player;
    if(firstPerson||simulation.ending||a.hp<=0||a.prying||!a.grounded||a.jumpPrep>0||simulation.tutorial?.dialogue?.blocking)return null;
    const degrees=cameraRig.cycle(lastMovementKeys);if(degrees!==null)a.cameraQuarterTurn=cameraRig.quarterTurn;return degrees;
  }
  function events(){const list=simulation.drainEvents();const hit=list.findLast(e=>e.type==='hit'||e.type==='crowbar-hit');if(hit){hitFlash=.16;hitPoint=hit;}return list;}
  function switchWaypoint(){
    const story=simulation.tutorial,a=simulation.player;
    if(!story||a.hp<=0||!insideTrain(a))return null;
    const target=story.hintTarget==='notice'?{...NOTICE,y:TRAIN.floor,label:'비상 안내문',kind:'notice'}:
      story.hintTarget==='flashlight'?{...FLASHLIGHT,y:TRAIN.floor,label:'손전등',kind:'flashlight'}:
      story.hintTarget==='switch'&&simulation.trainPower?{...TRAIN_SWITCH,label:'객실 조명',kind:'switch'}:null;
    if(!target)return null;
    const p=new THREE.Vector3(target.x,target.y+.25,target.z+.1).project(camera);
    const view=canvas.getBoundingClientRect(),cx=window.innerWidth/2,cy=window.innerHeight/2;
    let px=view.left+(p.x+1)*view.width/2,py=view.top+(1-p.y)*view.height/2;
    if(p.z>1){px=window.innerWidth-px;py=window.innerHeight-py;}
    const dx=px-cx,dy=py-cy,ratio=Math.min(1,(cx-72)/Math.max(1,Math.abs(dx)),(cy-92)/Math.max(1,Math.abs(dy)));
    const edge=ratio<1||p.z>1;
    return{x:cx+dx*ratio,y:edge?cy+dy*ratio:Math.max(100,py-52),angle:edge?Math.atan2(dy,dx)*180/Math.PI:90,edge,
      label:target.label,kind:target.kind,meters:Math.hypot(a.x-target.x,a.z-target.z)*TRAIN.lengthMeters/TRAIN.width};
  }
  function enemyDebug(){
    const tags=[],a=simulation.player;
    for(const z of simulation.zombies){
      if(z.section!==simulation.section||!simulation.canRenderZombie(z)||Math.hypot(a.x-z.x,a.z-z.z)>24)continue;
      const spot=new THREE.Vector3(z.x,z.y+2,z.z).project(camera);
      if(spot.z>1||Math.abs(spot.x)>1||Math.abs(spot.y)>1)continue;
      const phase=z.hp<=0?'dead':z.hideSearch?.phase??z.state;
      const meter=z.exposure>0?` ${z.exposure.toFixed(1)}`:'';
      tags.push({x:(spot.x+1)*50,y:(1-spot.y)*50,label:`${z.behavior} · ${phase}${meter}${z.tell>0?' !':''}`});
    }
    return tags;
  }
  function snapshot(){
    const clean=a=>({x:a.x,y:a.y,z:a.z,hp:a.hp,hidden:a.hidden??null,hiding:a.hiding?{elapsed:a.hiding.elapsed,safe:a.hiding.safe,wasChased:a.hiding.wasChased,progress:a.hiding.progress}:null,carriedSpeed:a.carriedSpeed??0,withdrawn:!!a.withdrawn,shopId:a.shopId??null,shopTriggered:!!a.shopTriggered,hideSearch:a.hideSearch?.phase??null,section:a.section??simulation.section,thirst:a.thirst,hunger:a.hunger,armor:a.armor,defense:a.defense,hasFlashlight:a.hasFlashlight,flashlightOn:a.flashlightOn,crouching:a.crouching,grounded:a.grounded,surface:a.surface,angle:a.angle,moving:a.moving,running:a.running,attack:a.attack,jumpPrep:a.jumpPrep,landing:a.landing,hitAge:a.hitAge,corpseRemoved:a.corpseRemoved,departed:a.departed,dormant:!!a.dormant,returnSpot:a.returnSpot,hasSeenPlayer:a.hasSeenPlayer,retreating:a.retreating,stunLeft:a.stunLeft??0,leaping:!!a.leap,chaseSpeed:a.chaseSpeed,nextGroan:a.nextGroan,weapon:a.weapon,prying:a.prying,swingId:a.swingId});
    const a=simulation.player,probe=(x,z)=>{const p=new THREE.Vector3(x,.32,z).project(camera);return{x:Math.round((p.x+1)*320),y:Math.round((1-p.y)*180),visibility:visibilityAt(x,z,a)};};
    const nearProbe=probe(a.x,TRAIN.rear-.7),wall=wallProximity(a);let peekPixel=null;
    if(!firstPerson&&wall.distance<.95&&nearProbe.x>=0&&nearProbe.x<640&&nearProbe.y>=0&&nearProbe.y<360){const pixel=new Uint8Array(4);renderer.readRenderTargetPixels(peekTarget,nearProbe.x,359-nearProbe.y,1,1,pixel);peekPixel=Array.from(pixel);}
    return{renderer:'3d',itemMarkers:supplyModels.filter(p=>p.marker.visible).length,perspective:firstPerson?'first':'third',firstPerson:{yaw:firstPersonRig.yaw,pitch:firstPersonRig.pitch,viewModel:firstPersonView.visible,equipment:firstPersonView.snapshot(),avatarVisible:student.root.visible},engine:'Three.js r180 / WebGL2',player:clean(a),zombie:clean(simulation.zombie),punchHits:simulation.hits,reachedExit:simulation.reachedExit,
      zombies:simulation.zombies.map((z,i)=>({...clean(z),id:z.id,type:z.type,name:ZOMBIE_TYPES[z.type].name,region:z.region,alerted:z.alerted,
        scale:zombieModels[i].root.scale.toArray(),visible:zombieModels[i].root.visible,sight:sightAt(z.x,z.z,{...a,angle:student.facing},simulation.time,simulation.hallPower,simulation.trainPower),screen:probe(z.x,z.z),
        height:new THREE.Box3().setFromObject(zombieModels[i].root).getSize(new THREE.Vector3()).y})),
      chapter:simulation.chapter?{stage:simulation.chapter.stage,release:simulation.chapter.release,choice:simulation.chapter.choice,durability:simulation.chapter.durability,defense:simulation.chapter.defense,result:simulation.chapter.runEnded}:null,
      alarm:simulation.alarm,ending:simulation.ending,endingCast:endingCast.map(({model,actor})=>({id:actor.id,x:actor.x,y:actor.y,z:actor.z,visible:model.root.visible,moving:actor.moving})),outdoor:{...outdoor.stats,visible:outdoor.root.visible},sharpSigns:sharpSigns.count,stationProgress:simulation.stationProgress,switchWaypoint:switchWaypoint(),chasing:simulation.chasing,death:simulation.death&&{...simulation.death,bloodVisible:bloodRoot.visible,drops:bloodDrops.filter(d=>d.visible).length,poolVisible:bloodPool.visible,fallAngle:student.rig.rotation.x},checkpoint:simulation.checkpoint,tutorial:simulation.tutorial,trainPower:simulation.trainPower,doorsLocked:simulation.doorsLocked,opening:simulation.opening,doors:simulation.doorStates,interactionHint:simulation.interactionHint,objective:simulation.objective,
      inventory:simulation.inventory,recipes:[],progress:{noticeRead:simulation.noticeRead,escaped:simulation.escaped,corpseSearched:simulation.corpseSearched},section:simulation.section,station:{layout:'b1-shops-exits-v3',expansion:{public:B1_PUBLIC,paid:B1_PAID,shops:SHOPS},platform:PLATFORM,escalators:ESCALATORS,debris:EXIT_DEBRIS,concourse:CONCOURSE,area:simulation.area,interactions:INTERACTABLES.length+5,searched:simulation.searched,hallPower:simulation.hallPower},
      vending:{...VENDING,cooldown:simulation.vendingCooldown},drinks:simulation.drinks.map((d,i)=>({...d,...DRINKS[d.type],visible:drinkModels[i].root.visible})),
      crowbar:{...CROWBAR,pickupVisible:droppedCrowbar.visible,pickupPosition:droppedCrowbar.position.toArray(),collected:!!simulation.inventory.crowbar,heldVisible:heldCrowbar.visible,pryVisible:pryCrowbar.visible,pose:student.weaponPose,handErrors:student.handErrors,
        grip:heldCrowbar.getWorldPosition(new THREE.Vector3()).toArray(),tip:heldCrowbar.userData.tip.getWorldPosition(new THREE.Vector3()).toArray(),hands:student.elbows.map(e=>e.localToWorld(new THREE.Vector3(0,-.29,.015)).toArray())},room:roomAt(a.x,a.z),train:{width:TRAIN.width,lengthMeters:TRAIN.lengthMeters,depth:TRAIN.depth,area:TRAIN.width*TRAIN.depth,previousArea:24*3.3},
      flashlight:{visible:heldFlashlight.visible,on:a.flashlightOn,scale:FLASHLIGHT.scale,pickupVisible:droppedFlashlight.visible,color:flashlightPaint.color.getHexString(),grip:heldFlashlight.getWorldPosition(new THREE.Vector3()).toArray(),hand:student.elbows[0].localToWorld(new THREE.Vector3(0,-.29,.035)).toArray(),lens:flashlightLens.getWorldPosition(new THREE.Vector3()).toArray(),emitter:sightLight.position.toArray(),target:sightLight.target.position.toArray(),intensity:sightLight.intensity},
      visibility:{wall,outside:visibilityAt(a.x,TRAIN.rear-.7,a),farProbe:probe(a.x,TRAIN.rear-3.5),nearProbe,peekPixel},
      lighting:{darkness:darknessAt(a.x,a.z,simulation.time,simulation.hallPower,simulation.trainPower),inBlackout:darknessAt(a.x,a.z,simulation.time,simulation.hallPower,simulation.trainPower)>.5,facing:student.facing,range:SIGHT.range,failedLamps,zones:BLACKOUT_ZONES,
        sources:LIGHT_SOURCES.map(l=>({...l,power:l.hall&&!simulation.hallPower||l.room==='train'&&!simulation.trainPower?0:lampPower(l,simulation.time)})),shadowLights:localLights.filter(l=>l.castShadow).length+1,shadowType:'PCFSoft',
        probes:[{name:'train-dark',x:13,z:0},{name:'train-lit',x:0,z:0},{name:'platform-dark',x:-10,z:-8},{name:'platform-lit',x:0,z:-8},
          {name:'faulty-floor',x:-15,z:.8},{name:'steady-floor',x:0,z:.8},
          {name:'west',x:a.x-2,z:a.z+.45},{name:'east',x:a.x+2,z:a.z+.45},{name:'lit-safe',x:-6,z:.8}].map(p=>({...p,screen:probe(p.x,p.z),sight:sightAt(p.x,p.z,{...a,angle:student.facing},simulation.time,simulation.hallPower,simulation.trainPower)}))},
      rendering:{width:640,height:360,drawCalls:lastRenderStats.calls,triangles:lastRenderStats.triangles,passes:lastRenderStats.passes,camera:'perspective'},
      camera:{x:camera.position.x,y:camera.position.y,z:camera.position.z,...cameraFrame,impactFocus:impactView},rig:{studentLegAngles:student.legs.map(l=>l.rotation.x),studentKneeAngles:student.knees.map(l=>l.rotation.x),studentScale:student.root.scale.toArray(),walkBlend:student.walkBlend,phase:a.gait,hip:student.hips.position.y,
        crouchBlend:student.crouchBlend,torsoLean:student.torso.rotation.x,feet:student.soles.map((p,i)=>{const v=p.getWorldPosition(new THREE.Vector3());return{x:v.x,y:v.y,z:v.z,contact:student.contacts&&student.contacts[i]};}),zombieHip:infected.hips.position.y,zombieFeet:infected.soles.map(p=>p.getWorldPosition(new THREE.Vector3()).toArray()),zombieTorso:[infected.torso.rotation.x,infected.torso.rotation.y,infected.torso.rotation.z]},time:simulation.time};
  }
  addEventListener('resize',fit);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();document.getElementById('error').textContent='3D 화면 연결이 끊겼습니다. 페이지를 새로고침해 주세요.';document.getElementById('error').classList.remove('hidden');});
  fit();reset();
  return{reset,respawn,setPerspective,look,get perspective(){return firstPerson?'first':'third';},get ending(){return simulation.ending;},get switchWaypoint(){return switchWaypoint();},advanceDeath:dt=>simulation.advanceDeath(dt),get checkpoint(){return simulation.checkpoint;},get chasing(){return simulation.chasing;},update,render,events,snapshot,advanceDialogue:()=>simulation.advanceDialogue(),get tutorial(){return simulation.tutorial;},cycleCamera,craft:id=>simulation.craft(id),useItem:id=>simulation.useItem(id),discardItem:id=>simulation.discardItem(id),searchCorpse:()=>simulation.searchCorpse(),toggleFlashlight:()=>simulation.toggleFlashlight(),toggleCrouch:()=>simulation.toggleCrouch(),get corpseSearchable(){return simulation.corpseSearchable;},get corpseScreen(){const p=new THREE.Vector3(simulation.zombie.x,simulation.zombie.y+.5,simulation.zombie.z).project(camera);return{x:(p.x+1)/2,y:(1-p.y)/2};},get inventory(){return simulation.inventory;},items:Object.fromEntries(Object.entries(ITEMS).filter(([id])=>['crowbar','transitCard'].includes(id))),recipes:[],jump:()=>simulation.jump(),attack:()=>simulation.attack(),interact:()=>simulation.interact(),get objective(){return simulation.objective;},get interactionHint(){if(simulation.ending)return '';if(firstPerson)return simulation.interactionHint;const hint=simulation.interactionHint;return hint||((inTurnArea(simulation.player)||nearExpansionTurn(simulation.player))?cameraRig.pendingRelease&&!cameraRig.rotating?'이동키를 놓으면 새 시점 방향으로 이동합니다':'V · 시야 90° 회전':'');},get player(){return simulation.player;},
    createStationRoute:()=>createStationRouteView({THREE,renderer,canvas,makeCharacter:character,animate,fit}),
    get chapter(){return simulation.chapter;},get chapterDebug(){return simulation.chapterDebug;},get journals(){return simulation.journals;},get record(){return simulation.record;},get death(){return simulation.death;},
    selectTool:simulation.selectTool,useTool:simulation.useTool,dropTool:simulation.dropTool,cancelTool:simulation.cancelTool,setDifficulty:simulation.setDifficulty,enemyDebug,
    get zoneDebug(){return simulation.zoneDebug;},get threat(){return simulation.threat;},
    get inBlackout(){return darknessAt(simulation.player.x,simulation.player.z,simulation.time,simulation.hallPower,simulation.trainPower)>.5;},
    setVisible(value){visible=value;sharpSigns.setVisible(value);canvas.classList.toggle('hidden',!value);document.getElementById('screen').classList.toggle('hidden',value);if(value){if(canvas.width!==640)renderer.setSize(640,360,false);fit();}},get visible(){return visible;}};
}
