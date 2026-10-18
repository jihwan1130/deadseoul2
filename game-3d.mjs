import * as THREE from './vendor/three.module.min.js';
import { LEVEL, createSimulation, floorAt } from './world-3d.mjs';

/* Real meshes, articulated characters, depth testing and orthographic projection.
 * No painted map or sprite sheet is used as gameplay geometry. */
export function createGame3D({canvas}) {
  const simulation=createSimulation();
  const renderer=new THREE.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'});
  renderer.setPixelRatio(1);renderer.setSize(640,360,false);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;
  const scene=new THREE.Scene();scene.background=new THREE.Color('#03080c');
  const camera=new THREE.OrthographicCamera(-10.7,10.7,6.02,-6.02,.1,100);
  const staticRoot=new THREE.Group();scene.add(staticRoot);
  const cube=new THREE.BoxGeometry(1,1,1),poleGeometry=new THREE.CylinderGeometry(.035,.035,1,6);
  const materials=new Map(),textures=new Map(),occluders=[];
  let visible=false,hitFlash=0;
  const clamp=THREE.MathUtils.clamp;
  function material(color,extra={}){
    const key=color+JSON.stringify(extra);
    if(!materials.has(key))materials.set(key,new THREE.MeshStandardMaterial({color,roughness:.95,flatShading:true,...extra}));
    return materials.get(key);
  }
  const metal=material('#506b73'),edge=material('#243c49'),dark=material('#10222c'),black=material('#0c131d');
  const seat=material('#18436d'),seatTop=material('#285778'),yellow=material('#ad873a'),silver=material('#859b9f',{metalness:.55,roughness:.42});
  const white=material('#b6c3be'),rust=material('#613d34');
  const cyan=material('#a0e1de',{emissive:'#4baead',emissiveIntensity:1.3});
  const red=material('#e2614d',{emissive:'#f23c26',emissiveIntensity:1.8});
  function box(parent,w,h,d,x,y,z,mat){
    const mesh=new THREE.Mesh(cube,mat);mesh.scale.set(w,h,d);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
  }
  function pole(parent,x,y,z,height){
    const mesh=new THREE.Mesh(poleGeometry,silver);mesh.position.set(x,y+height/2,z);mesh.scale.y=height;mesh.castShadow=true;parent.add(mesh);return mesh;
  }
  function pixelTexture(kind){
    if(textures.has(kind))return textures.get(kind);
    const c=document.createElement('canvas');c.width=c.height=64;const p=c.getContext('2d');
    p.fillStyle=kind==='floor'?'#4b6063':'#587078';p.fillRect(0,0,64,64);
    let seed=175;const random=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646;};
    for(let i=0;i<300;i++){const v=Math.floor(random()*30);p.fillStyle=`rgba(${v+70},${v+95},${v+98},.23)`;p.fillRect(Math.floor(random()*64),Math.floor(random()*64),1+Math.floor(random()*3),1);}
    if(kind==='floor'){
      p.fillStyle='#233c43';p.fillRect(0,0,64,1);p.fillRect(0,0,1,64);
      p.fillStyle='#718080';p.fillRect(1,1,63,1);p.fillRect(1,1,1,63);
      p.fillStyle='#3a4b51';p.fillRect(19,30,8,1);p.fillRect(26,31,1,3);
    }else{p.fillStyle='#2b434b';p.fillRect(0,0,64,2);p.fillRect(0,31,64,1);p.fillRect(0,0,1,64);}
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
    const s=sign(text,width,height,color);box(staticRoot,width+.08,height+.08,.1,x,y,z-.03,edge);
    return box(staticRoot,width,height,.015,x,y,z+.03,s.material);
  }
  function emergency(x,y,z,front=true){
    box(staticRoot,.3,.44,.16,x,y,z,dark);box(staticRoot,.14,.23,.18,x,y,z+.04,red);
    // A few pooled lights, instead of one shader light for every bulb.
    if(front){const l=new THREE.PointLight('#e44c36',4.5,4,2);l.position.set(x,y-.2,z+.4);scene.add(l);}
  }
  function strip(x,y,z,width=2.5){box(staticRoot,width+.25,.16,.18,x,y,z,edge);box(staticRoot,width,.065,.2,x,y-.02,z+.025,cyan);}
  function bench(s){
    const {x,z,w,top,bottom}=s,station=s.id==='station-seat',backZ=z+(z>0?.27:-.27);
    for(const offset of [-w*.32,w*.32])box(staticRoot,.13,top-bottom,.38,x+offset,bottom+(top-bottom)/2,z,edge);
    box(staticRoot,w,.15,.65,x,top-.075,z,seatTop);
    box(staticRoot,w,.57,.13,x,top+.2,backZ,seat);
    const count=Math.round(w/.5);
    for(let i=1;i<count;i++)box(staticRoot,.018,.46,.15,x-w/2+i*w/count,top+.19,backZ,edge);
    for(const offset of [-w/2,w/2]){pole(staticRoot,x+offset,bottom,z,station?.6:2.3);if(station)box(staticRoot,.06,.08,.6,x+offset,top+.15,z,silver);}
  }

  // Tracks, roofless train and continuous boarding thresholds.
  box(staticRoot,25,.38,3.9,0,-.12,0,dark);
  box(staticRoot,24,.3,3.3,0,.15,0,tiledMaterial('floor',24,3.3));
  for(const z of [-.92,.92])box(staticRoot,25,.11,.08,0,-.42,z,silver);
  for(let x=-12;x<=12;x+=.65)box(staticRoot,.17,.11,3,x,-.52,0,edge);
  for(const s of LEVEL.solids.filter(s=>s.id==='train-wall')){
    const m=metal.clone();m.transparent=true;
    const g=new THREE.Group();staticRoot.add(g);
    for(const [w,h,d,x,y,z,mat] of [
      [s.w,.48,.17,s.x,.54,s.z,m],
      [s.w,.34,.17,s.x,2.82,s.z,m],
      [s.w-.35,1.25,.08,s.x,1.85,s.z-.03,black],
      [s.w,.065,.21,s.x,1.18,s.z,silver],
      [.12,2.5,.19,s.x-s.w/2+.06,1.55,s.z,m],
      [.12,2.5,.19,s.x+s.w/2-.06,1.55,s.z,m]
    ])box(g,w,h,d,x,y,z,mat);
    // Kept separate from instancing to cut away wall sections when needed.
    g.traverse(n=>{if(n.isMesh){n.userData.fade=true;n.material=n.material.clone();n.material.transparent=true;}});
    occluders.push({group:g,x:s.x,z:s.z,w:s.w});
    strip(s.x,2.7,s.z+.13,Math.min(2.7,s.w-.4));
  }
  for(const x of LEVEL.doors){
    box(staticRoot,1.9,.07,.66,x,.32,-1.86,yellow);
    for(const side of [-1,1])box(staticRoot,.1,2.7,.22,x+side*.99,1.62,-1.7,silver);
    box(staticRoot,2.1,.18,.23,x,3.02,-1.7,metal);
    mountSign('승강장  ↑',x,2.7,-1.54,1.4,.25);
    emergency(x+1.25,2.55,-1.53,false);
  }
  box(staticRoot,24,.38,.15,0,.48,1.7,metal); // low foreground cutaway; solid collision remains tall
  for(const x of [-12,12])box(staticRoot,.14,1.1,3.4,x,.85,0,metal);
  LEVEL.seats.forEach(bench);

  // Station platform, tactile strip, back wall, pillars and street furniture.
  box(staticRoot,32,.6,8.25,0,0,-6.075,tiledMaterial('floor',32,8.25));
  box(staticRoot,32,.035,.36,0,.322,-2.2,yellow);
  // Raised tactile studs are geometry, visible under moving light.
  for(let x=-15.8;x<16;x+=.25)for(const z of [-2.3,-2.16])box(staticRoot,.07,.025,.065,x,.35,z,material('#c29c4e'));
  box(staticRoot,32,.25,.18,0,.12,-1.96,edge);
  const wallMat=tiledMaterial('wall',14,4);
  for(const [x,w] of [[-10.25,11.5],[10.25,11.5]]){
    box(staticRoot,w,3.8,.25,x,2.1,-10.35,wallMat);
    box(staticRoot,w,.12,.32,x,.48,-10.18,edge);box(staticRoot,w,.14,.36,x,4,-10.3,edge);
  }
  for(const x of [-15,-10,-5,5,10,15])strip(x,3.4,-10.12,2.5);
  for(const x of [-15,15])emergency(x,2.5,-10.06);
  for(const c of LEVEL.columns){
    box(staticRoot,c.w+.2,.2,c.d+.2,c.x,.4,c.z,edge);
    box(staticRoot,c.w,2.8,c.d,c.x,1.9,c.z,material('#697c7c'));
    for(const side of [-1,1])box(staticRoot,.045,2.8,.045,c.x+side*.32,1.9,c.z+.39,edge);
    box(staticRoot,c.w+.15,.22,c.d+.15,c.x,3.4,c.z,edge);
    box(staticRoot,c.w+.03,.13,c.d+.03,c.x,.8,c.z,yellow);
    strip(c.x,2.4,c.z+c.d/2,.45);
    pole(staticRoot,c.x-.3,.55,c.z+.46,1.4);
  }
  mountSign('서울  ·  SEOUL',-9,2.5,-10.17,3.5,.65);
  mountSign('↑  출구  EXIT',0,5.05,-15.48,3.5,.65,'#d8b66c');
  mountSign('대합실  ↑',-3.7,1.65,-5.38,.65,.4);
  // Route map built with short mounted lines, not a floating game label.
  box(staticRoot,3,.9,.1,-5.5,2.1,-10.12,white);
  for(const [offset,mat] of [[0,seatTop],[.19,yellow],[-.19,rust]]){
    box(staticRoot,2.5,.035,.025,-5.5,2.1+offset,-10.05,mat);
    for(let i=0;i<7;i++)box(staticRoot,.04,.09,.035,-6.6+i*.36,2.1+offset,-10.03,mat);
  }
  // Service doors and a vending machine, with readable silhouettes.
  for(const x of [-14,14]){
    box(staticRoot,1.45,2.5,.12,x,1.55,-10.15,edge);box(staticRoot,1.2,2.28,.14,x,1.48,-10.05,metal);
    box(staticRoot,.07,.2,.08,x+.4,1.35,-9.93,silver);box(staticRoot,.7,.45,.02,x,2.1,-9.96,black);
  }
  box(staticRoot,1.1,2,.85,5,1.3,-9.7,material('#763e3b'));box(staticRoot,.82,1.16,.03,5,1.6,-9.255,black);
  for(let row=0;row<3;row++)for(let col=0;col<4;col++)box(staticRoot,.13,.22,.04,4.7+col*.2,1.25+row*.3,-9.22,[white,seatTop,yellow][(row+col)%3]);
  box(staticRoot,.6,.18,.035,5,.73,-9.22,dark);
  mountSign('음료',5,2.2,-9.23,.7,.22);
  // Stair treads and collision ramp share identical rise and run.
  for(let i=0;i<20;i++){
    const h=(i+1)*.125;
    box(staticRoot,3.6,h,.25,0,.3+h/2,-9.325-i*.25,metal);
    box(staticRoot,3.6,.025,.045,0,.31+h,-9.22-i*.25,silver);
  }
  box(staticRoot,4,.3,1.4,0,2.65,-14.9,tiledMaterial('floor',4,1.4));
  box(staticRoot,4.2,3,.2,0,4.2,-15.65,wallMat);
  for(const x of [-2.15,2.15]){
    box(staticRoot,.25,1.2,5.3,x,.9,-12.2,edge);
    const rail=box(staticRoot,.09,.09,5.6,x,2.45,-11.7,silver);rail.rotation.x=Math.atan(.5);
  }
  // Escalators flank the usable stairs; fenced, decorative in this prototype.
  for(const x of [-3.2,3.2]){
    for(let i=0;i<20;i++){const h=(i+1)*.125;box(staticRoot,1.1,h,.25,x,.3+h/2,-9.325-i*.25,dark);}
    for(const side of [-.65,.65]){
      const rail=box(staticRoot,.14,.55,5.6,x+side,2.0,-11.7,metal);rail.rotation.x=Math.atan(.5);
      const hand=box(staticRoot,.17,.09,5.7,x+side,2.32,-11.7,black);hand.rotation.x=Math.atan(.5);
    }
  }
  // Small debris stays away from the boarding thresholds and stair approach.
  for(const [x,z,r] of [[-11,-7,.2],[11,-4,-.3],[-4,-8,.5],[7,-7,-.2]]){
    const paper=box(staticRoot,.33,.008,.24,x,.307,z,white);paper.rotation.y=r;
  }
  box(staticRoot,.65,.38,.4,8.5,.5,-9.1,material('#563d32'));
  box(staticRoot,.34,.12,.12,8.5,.75,-9.1,edge);

  // Batch static cubes by material. Hundreds of studs and fittings cost a few
  // instanced draw calls instead of a separate call for every piece.
  staticRoot.updateMatrixWorld(true);
  const batches=new Map(),remove=[];
  staticRoot.traverse(mesh=>{
    if(!mesh.isMesh||mesh.geometry!==cube||mesh.userData.fade)return;
    const id=mesh.material.uuid;if(!batches.has(id))batches.set(id,{material:mesh.material,matrices:[]});
    batches.get(id).matrices.push(mesh.matrixWorld.clone());remove.push(mesh);
  });
  for(const mesh of remove)mesh.removeFromParent();
  for(const {material:mat,matrices} of batches.values()){
    const mesh=new THREE.InstancedMesh(cube,mat,matrices.length);matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.castShadow=true;mesh.receiveShadow=true;staticRoot.add(mesh);
  }

  scene.add(new THREE.HemisphereLight('#a5c9d4','#273139',2.1));
  const sun=new THREE.DirectionalLight('#b2d6df',3);sun.position.set(-8,18,8);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-24,right:24,top:24,bottom:-24,near:.5,far:70});sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0003;sun.shadow.normalBias=.025;scene.add(sun);
  const platformLight=new THREE.PointLight('#75bebe',14,18,2);platformLight.position.set(0,4,-6);scene.add(platformLight);

  function roundedGeometry(w,h,d,r=.04){
    const geo=new THREE.BoxGeometry(w,h,d,2,2,2),positions=geo.attributes.position;
    const v=new THREE.Vector3(),inner=new THREE.Vector3();
    for(let i=0;i<positions.count;i++){
      v.fromBufferAttribute(positions,i);inner.set(clamp(v.x,-w/2+r,w/2-r),clamp(v.y,-h/2+r,h/2-r),clamp(v.z,-d/2+r,d/2-r));
      v.sub(inner).normalize().multiplyScalar(r).add(inner);positions.setXYZ(i,v.x,v.y,v.z);
    }
    geo.computeVertexNormals();return geo;
  }
  function character(infected){
    const root=new THREE.Group(),rig=new THREE.Group();root.add(rig);scene.add(root);
    const skin=material(infected?'#b8b5a0':'#d9ae8b'),hair=material('#171e2c'),hairLight=material('#252d40');
    const shirt=material(infected?'#858b7d':'#c3c8be'),vest=material(infected?'#59604b':'#263648');
    const trousers=material(infected?'#383c35':'#303945'),shoe=material('#17212c'),sole=material('#bbc4bc');
    function part(parent,w,h,d,x,y,z,mat,r=.035){const mesh=new THREE.Mesh(roundedGeometry(w,h,d,r),mat);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
    const hips=new THREE.Group();hips.position.y=.77;rig.add(hips);
    part(hips,.48,.21,.3,0,0,0,trousers);
    const torso=new THREE.Group();torso.position.set(0,.19,0);hips.add(torso);
    part(torso,.55,.51,.32,0,.08,0,vest);
    part(torso,.18,.34,.025,0,.13,.171,shirt,.008);
    for(const side of [-1,1]){const collar=part(torso,.14,.16,.04,side*.1,.28,.19,shirt,.01);collar.rotation.z=side*.4;}
    part(torso,.06,.2,.04,0,.12,.205,material('#172536'),.008);
    if(!infected){
      part(torso,.48,.54,.24,0,.02,-.25,material('#5a4537'));
      part(torso,.35,.21,.07,0,-.09,-.4,material('#44372f'));
      for(const s of [-1,1])part(torso,.07,.48,.05,s*.21,.05,.184,material('#68503b'),.01);
    }else{
      for(const [x,y] of [[-.17,.1],[.2,-.04],[.03,.22]])part(torso,.085,.07,.02,x,y,.18,rust,.005);
    }
    part(torso,.17,.15,.19,0,.4,0,skin);
    const head=new THREE.Group();head.position.set(0,.57,0);torso.add(head);
    part(head,.51,.47,.43,0,0,.015,skin,.07);
    part(head,.58,.28,.5,0,.18,-.02,hair,.075);
    part(head,.56,.25,.15,0,.05,-.22,hair,.04);
    for(const [x,y,z,rz] of [[-.2,.08,.2,-.25],[-.065,.15,.235,-.2],[.08,.14,.235,.35],[.23,.04,.15,.2]]){
      const lock=part(head,.15,.28,.1,x,y,z,hairLight,.025);lock.rotation.z=rz;
    }
    for(const s of [-1,1]){
      part(head,.07,.12,.07,s*.273,-.04,.015,skin,.025);
      part(head,.055,.06,.018,s*.12,-.035,.236,infected?white:black,.006);
      if(infected)part(head,.022,.04,.02,s*.12,-.04,.248,black,.003);
    }
    part(head,.09,.025,.02,0,-.15,.238,infected?rust:material('#8c6656'),.005);
    const legs=[],knees=[],arms=[],elbows=[];
    for(const side of [-1,1]){
      const leg=new THREE.Group();leg.position.set(side*.145,-.05,0);hips.add(leg);legs.push(leg);
      part(leg,.21,.34,.23,0,-.16,0,trousers);
      const knee=new THREE.Group();knee.position.y=-.31;leg.add(knee);knees.push(knee);
      part(knee,.19,.3,.21,0,-.15,0,trousers);
      part(knee,.25,.13,.35,0,-.3,.06,shoe);
      part(knee,.25,.045,.35,0,-.35,.06,sole,.015);
      const arm=new THREE.Group();arm.position.set(side*.35,.25,0);torso.add(arm);arms.push(arm);
      part(arm,.2,.27,.23,0,-.105,0,infected?vest:shirt);
      const elbow=new THREE.Group();elbow.position.y=-.23;arm.add(elbow);elbows.push(elbow);
      part(elbow,.15,.24,.17,0,-.1,0,skin);
      part(elbow,.17,.16,.19,0,-.24,.015,skin);
    }
    const shadow=new THREE.Mesh(new THREE.CircleGeometry(.43,16),new THREE.MeshBasicMaterial({color:'#01090d',transparent:true,opacity:.42,depthWrite:false}));
    shadow.rotation.x=-Math.PI/2;scene.add(shadow);
    return{root,rig,hips,torso,head,legs,knees,arms,elbows,shadow};
  }
  const student=character(false),infected=character(true);
  const spark=new THREE.Group();scene.add(spark);
  for(let i=0;i<5;i++){const m=box(spark,.04,.04,.15,Math.sin(i*1.8)*.25,i*.07,Math.cos(i*1.8)*.25,yellow);m.rotation.x=i*.5;}
  spark.visible=false;
  const actorBox=new THREE.Box3(),frustum=new THREE.Frustum(),projection=new THREE.Matrix4();
  function animate(model,a,isZombie){
    model.root.visible=!a.corpseRemoved;model.shadow.visible=!a.corpseRemoved;
    model.root.position.set(a.x,a.y,a.z);model.root.rotation.set(0,a.angle,0);
    const phase=a.distance*(a.running?7:9),stride=a.moving?(a.running?.85:.58):0;
    model.rig.rotation.set(0,0,0);model.rig.position.set(0,0,0);
    model.hips.position.y=.77+(a.moving?Math.abs(Math.sin(phase))*.025:Math.sin(simulation.time*2.6)*.008);
    model.torso.rotation.set(a.running?.12:0,0,0);model.head.rotation.set(0,0,0);
    for(let i=0;i<2;i++){
      const wave=Math.sin(phase+i*Math.PI);
      model.legs[i].rotation.set(wave*stride,0,0);
      model.knees[i].rotation.set(-Math.max(0,wave)*stride*.8,0,0);
      model.arms[i].rotation.set(-wave*stride*.7,0,(i===0?1:-1)*.07);
      model.elbows[i].rotation.x=-.12;
      if(isZombie){model.arms[i].rotation.x-=.6;model.elbows[i].rotation.x=-.18;}
      if(!a.grounded){model.legs[i].rotation.x=i===0?-.55:.35;model.knees[i].rotation.x=-.65;model.arms[i].rotation.x=-.5;}
    }
    if(a.attack>0){
      const duration=isZombie?.78:.48,progress=1-a.attack/duration;
      const thrust=Math.sin(clamp((progress-.14)/.65,0,1)*Math.PI);
      model.torso.rotation.y=-thrust*.4;model.arms[1].rotation.x=-.8-thrust*.85;model.elbows[1].rotation.x=-.9+thrust*.85;
      model.arms[0].rotation.x=-.65;model.elbows[0].rotation.x=-.9;
    }
    if(a.hurt>0){model.torso.rotation.x=-.18;model.head.rotation.x=.1;}
    const ground=floorAt(a.x,a.z,a.y+.025)?.y??.3;
    model.shadow.position.set(a.x,ground+.012,a.z);model.shadow.scale.setScalar(a.grounded?1:.75);model.shadow.material.opacity=a.grounded?.4:.23;
    if(a.hp<=0){
      const fall=clamp(a.deadAge/.5,0,1);model.rig.rotation.x=-fall*Math.PI/2;
      model.rig.position.y=fall*.23;model.arms.forEach(arm=>{arm.rotation.x=-.2;});model.legs.forEach(leg=>{leg.rotation.x=0;});model.knees.forEach(k=>{k.rotation.x=0;});
      if(a.surface==='stairs')model.root.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.atan(.5)*fall));
    }
  }
  function fit(){
    const dpr=window.devicePixelRatio||1,w=window.innerWidth,h=window.innerHeight;
    const scale=Math.max(1,Math.floor(Math.min(w*dpr/640,h*dpr/360)));
    const width=640*scale/dpr,height=360*scale/dpr;
    Object.assign(canvas.style,{width:width+'px',height:height+'px',left:Math.floor((w-width)/2)+'px',top:Math.floor((h-height)/2)+'px'});
  }
  function updateCamera(){
    const a=simulation.player,ground=floorAt(a.x,a.z,a.y+.025)?.y??.3;
    const target=new THREE.Vector3(a.x,ground+.65,a.z-.65);
    camera.position.copy(target).add(new THREE.Vector3(0,18,13));camera.lookAt(target);camera.updateMatrixWorld();
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(projection);
  }
  function reset(){simulation.reset();hitFlash=0;student.root.visible=infected.root.visible=true;updateCamera();}
  function render(fade=0){
    updateCamera();animate(student,simulation.player,false);animate(infected,simulation.zombie,true);
    for(const o of occluders){
      const a=simulation.player,cut=o.z>a.z&&o.z-a.z<2.6&&Math.abs(o.x-a.x)<o.w/2+.4;
      o.group.traverse(n=>{if(n.isMesh){n.material.opacity=cut?.17:1;n.material.depthWrite=!cut;n.castShadow=!cut;}});
    }
    const z=simulation.zombie;
    if(z.hp<=0&&!z.corpseRemoved&&z.deadAge>.6){actorBox.setFromObject(infected.root);if(!frustum.intersectsBox(actorBox)){z.corpseRemoved=true;infected.root.visible=infected.shadow.visible=false;}}
    spark.visible=hitFlash>0;
    if(spark.visible)spark.position.set(z.x,z.y+1,z.z);
    renderer.render(scene,camera);
    canvas.style.filter=fade>0?`brightness(${Math.max(0,1-fade)})`:'';
  }
  function update(dt,keys,bagOpen){simulation.update(dt,keys,bagOpen);hitFlash=Math.max(0,hitFlash-dt);}
  function events(){const list=simulation.drainEvents();if(list.some(e=>e.type==='hit'))hitFlash=.16;return list;}
  function snapshot(){
    const clean=a=>({x:a.x,y:a.y,z:a.z,hp:a.hp,grounded:a.grounded,surface:a.surface,angle:a.angle,moving:a.moving,running:a.running,attack:a.attack,corpseRemoved:a.corpseRemoved});
    return{renderer:'3d',engine:'Three.js r180 / WebGL2',player:clean(simulation.player),zombie:clean(simulation.zombie),punchHits:simulation.hits,reachedExit:simulation.reachedExit,
      rendering:{width:640,height:360,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,camera:'orthographic'},
      camera:{x:camera.position.x,y:camera.position.y,z:camera.position.z},rig:{studentLegAngles:student.legs.map(l=>l.rotation.x),studentScale:student.root.scale.toArray()},time:simulation.time};
  }
  addEventListener('resize',fit);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();document.getElementById('error').textContent='3D 화면 연결이 끊겼습니다. 페이지를 새로고침해 주세요.';document.getElementById('error').classList.remove('hidden');});
  fit();reset();
  return{reset,update,render,events,snapshot,jump:()=>simulation.jump(),attack:()=>simulation.attack(),get objective(){return simulation.objective;},get player(){return simulation.player;},
    setVisible(value){visible=value;canvas.classList.toggle('hidden',!value);document.getElementById('screen').classList.toggle('hidden',value);if(value)fit();},get visible(){return visible;}};
}
