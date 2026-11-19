import {
  BLOCKS,BRIDGE,COVERS,DOOR_BANK,ELECTRIC,FINAL,FLIGHTS,FLOOD,HALL,LOBBY,LOWER,LOWER_STAIRS,
  POINTS,STAIR_LANDINGS,STREET,TRACK_Z,TRAIN_CAR,UPPER,WALKWAY,heightAt,
} from './station-route-layout.mjs';

export function buildStationRouteGeometry(THREE,scene){
  const cube=new THREE.BoxGeometry(1,1,1);
  const palette=new Map(),surfaceMaps=new Map(),batches=new Map(),lamps=[],cameraWalls=[];
  let seed=18923;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  function group(parent=scene){const g=new THREE.Group();parent.add(g);return g;}
  function cameraWall(parent,axis,boundary,outward=-1){
    const wall=group(parent);
    cameraWalls.push({wall,axis,boundary,outward});
    return wall;
  }
  function matte(color,roughness=.88,metalness=0){
    const key=[color,roughness,metalness].join('/');
    if(!palette.has(key))palette.set(key,new THREE.MeshStandardMaterial({color,roughness,metalness}));
    return palette.get(key);
  }
  function paintedSurface(kind){
    if(surfaceMaps.has(kind))return surfaceMaps.get(kind);
    const c=document.createElement('canvas');c.width=c.height=256;
    const ctx=c.getContext('2d'),tile=kind==='tile',steel=kind==='steel',concrete=kind==='concrete';
    ctx.fillStyle=tile?'#788082':steel?'#7f8180':concrete?'#676d6c':'#5d6264';ctx.fillRect(0,0,256,256);
    if(tile){
      for(let y=0;y<256;y+=32)for(let x=0;x<256;x+=64){
        const v=102+Math.floor(random()*33);
        ctx.fillStyle='#282f31';ctx.fillRect(x,y,64,32);
        ctx.fillStyle='rgb('+v+','+(v+8)+','+(v+6)+')';ctx.fillRect(x+1,y+1,62,30);
        ctx.fillStyle='#c9c7ad32';ctx.fillRect(x+2,y+1,61,1);
      }
    }
    for(let i=0;i<3800;i++){
      const dark=random()<.61,x=random()*256,y=random()*256,size=random();
      ctx.fillStyle=dark?'rgba(20,27,26,'+(random()*.24)+')':'rgba(191,183,160,'+(random()*.22)+')';
      ctx.fillRect(x,y,steel?size*40+1:size*(concrete?4:2)+.6,steel?.75:size*2+.5);
    }
    for(let i=0;i<58;i++){
      const x=random()*256,y=random()*256,rx=4+random()*42,ry=3+random()*(tile?50:21);
      ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
      const wash=ctx.createRadialGradient(0,0,.09,0,0,1);
      wash.addColorStop(0,i%3?'#151e2271':'#47352a58');wash.addColorStop(1,'#151e2200');
      ctx.fillStyle=wash;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
    if(tile||concrete){
      for(let i=0;i<45;i++){
        const x=random()*256,y=random()*256,length=5+random()*58;
        ctx.fillStyle=i%4?'#23292627':'#aca18630';
        ctx.fillRect(x,y,.65+random()*2,length);
      }
    }
    const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
    map.wrapS=map.wrapT=THREE.RepeatWrapping;
    surfaceMaps.set(kind,map);return map;
  }
  function textured(kind,color,roughness,metalness=0){
    const map=paintedSurface(kind),scale={tile:.47,steel:.30,concrete:.28,vinyl:.55}[kind];
    const material=new THREE.MeshStandardMaterial({map,color,roughness,metalness,bumpMap:map,bumpScale:kind==='steel'?.014:.035});
    material.onBeforeCompile=shader=>{
      shader.uniforms.uRouteTextureScale={value:scale};
      shader.vertexShader='uniform float uRouteTextureScale;\n'+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
        vec4 routeSurface = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          routeSurface = instanceMatrix * routeSurface;
        #endif
        vec3 routeWorld = (modelMatrix * routeSurface).xyz;
        vec2 surfaceUv = abs(normal.y) > 0.5 ? routeWorld.xz : abs(normal.z) > 0.5 ? routeWorld.xy : routeWorld.zy;
        vMapUv = surfaceUv * uRouteTextureScale;
        vBumpMapUv = vMapUv;`);
    };
    material.customProgramCacheKey=()=> 'station-route-world-surfaces';
    return material;
  }
  const concrete=textured('concrete','#a4aeb0',.77),wetConcrete=textured('concrete','#727f83',.4);
  const tiles=textured('tile','#bdc3b8',.61,.09),blueTiles=textured('tile','#6e929b',.58,.13);
  const steel=textured('steel','#b8bfbb',.55,.44),darkSteel=textured('steel','#515f62',.57,.4);
  const vinyl=textured('vinyl','#a4abae',.75),asphalt=textured('concrete','#666f73',.44,.13);
  const black=matte('#11191d'),rubber=matte('#141a1e'),white=matte('#a4a7a0'),olive=matte('#46513b'),oliveEdge=matte('#292e25');
  const blue=matte('#355461',.64),blueSeat=matte('#294651',.72),ochre=matte('#a08549'),rust=matte('#77513c');
  const hazard=matte('#a96937',.79),paper=matte('#b5af94');
  const glass=new THREE.MeshPhysicalMaterial({color:'#131e22',roughness:.14,metalness:.4,clearcoat:1,clearcoatRoughness:.1});
  const diffuse=(c)=>new THREE.MeshBasicMaterial({color:c,toneMapped:false});
  const tube=diffuse('#a8b8aa'),orangeTube=diffuse('#dc8746'),exitTube=diffuse('#7ea37c');
  const darkTube=diffuse('#475552'),warning=diffuse('#ca6c38');

  function box(parent,w,h,d,x,y,z,material,angle=0){
    const target=new THREE.Mesh(cube,material);
    target.position.set(x,y,z);target.scale.set(w,h,d);target.rotation.y=angle;
    target.receiveShadow=true;parent.add(target);return target;
  }
  function fixed(parent,w,h,d,x,y,z,material,angle=0){
    let list=batches.get(parent);
    if(!list)batches.set(parent,list=new Map());
    if(!list.has(material))list.set(material,[]);
    const rotation=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),angle);
    list.get(material).push(new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),rotation,new THREE.Vector3(w,h,d)));
  }
  function beam(parent,a,b,width,material){
    const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),difference=end.clone().sub(start);
    const rod=box(parent,width,difference.length(),width,0,0,0,material);
    rod.position.copy(start.addScaledVector(difference,.5));
    rod.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),difference.normalize());
    return rod;
  }
  function slab(parent,r,material,depth=.38){
    fixed(parent,r.w,depth,r.d,r.x+r.w/2,r.y-depth/2,r.z+r.d/2,material);
  }
  function stencil(parent,text,x,y,z,w,h,options={}){
    const {sub='',ink='#ccd2bc',fill='#202e34',angle=0}=options;
    const c=document.createElement('canvas');c.width=512;c.height=128;
    const p=c.getContext('2d');p.fillStyle=fill;p.fillRect(0,0,512,128);
    p.strokeStyle=ink;p.globalAlpha=.45;p.lineWidth=3;p.strokeRect(7,7,498,114);p.globalAlpha=1;
    p.fillStyle=ink;p.font='bold '+(sub?51:62)+'px Malgun Gothic, sans-serif';p.textBaseline='middle';
    p.fillText(text,23,sub?51:65,468);
    if(sub){p.font='23px Malgun Gothic, sans-serif';p.fillText(sub,24,98,465);}
    for(let i=0;i<45;i++){
      p.fillStyle='#1d211d32';p.fillRect(random()*512,random()*128,1+random()*12,1+random()*3);
    }
    const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
    const face=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map,toneMapped:false}));
    face.position.set(x,y,z);face.rotation.y=angle;parent.add(face);
    return face;
  }
  function fixture(parent,x,y,z,{warm=false,dim=false,signal=false,size=1.27}={}){
    fixed(parent,size+.16,.145,.24,x,y,z,black);
    const material=dim?darkTube:signal?exitTube:warm?orangeTube:tube;
    const bulb=box(parent,size,.033,.17,x,y-.083,z,material);
    box(parent,size,.04,.035,x,y,z+.119,material);
    lamps.push({parent,x,y:y-.3,z,bulb,dim,warm,signal});
    return bulb;
  }
  function pipe(parent,x1,x2,y,z,material=darkSteel){
    fixed(parent,x2-x1,.09,.11,(x1+x2)/2,y,z,material);
    for(let x=x1+.46;x<x2;x+=1.31)fixed(parent,.076,.17,.16,x,y,z,steel);
  }
  function drains(parent,x1,x2,y,z){
    for(let x=x1;x<x2;x+=1.9){
      fixed(parent,.74,.016,.19,x,y,z,black);
      for(let i=0;i<10;i++)fixed(parent,.026,.013,.16,x-.32+i*.072,y+.008,z,darkSteel);
    }
  }
  const puddleTexture=(()=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
    const p=canvas.getContext('2d'),gradient=p.createRadialGradient(32,32,4,32,32,31);
    gradient.addColorStop(0,'#ffffffff');gradient.addColorStop(.63,'#ffffffa3');gradient.addColorStop(1,'#ffffff00');
    p.fillStyle=gradient;p.fillRect(0,0,64,64);return new THREE.CanvasTexture(canvas);
  })();
  function grime(parent,x1,x2,y,z,count,depth){
    const material=new THREE.MeshStandardMaterial({color:'#53686b',map:puddleTexture,roughness:.18,metalness:.35,transparent:true,opacity:.48,depthWrite:false});
    const film=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),material,count);
    const position=new THREE.Vector3(),rotation=new THREE.Quaternion(),scale=new THREE.Vector3();
    const euler=new THREE.Euler(-Math.PI/2,0,0,'YXZ');
    for(let i=0;i<count;i++){
      const w=.19+random()*2.2,d=.14+random()*depth*.45;
      euler.y=random()*Math.PI;
      film.setMatrixAt(i,new THREE.Matrix4().compose(position.set(x1+(x2-x1)*random(),y+(i%3)*.001,z+depth*(random()-.5)),
        rotation.setFromEuler(euler),scale.set(w,d,1)));
    }
    parent.add(film);
  }
  const train=group(),platform=group(),lowerStairs=group(),lobby=group(),cover=group(),flood=group(),tower=group(),street=group();
  const groups={train,platform,lowerStairs,lobby,cover,flood,tower,street};
  const trainBack=cameraWall(train,'z',-3.28);
  const trainWest=cameraWall(train,'x',-18),trainEast=cameraWall(train,'x',18,1);
  slab(train,TRAIN_CAR,vinyl,.24);slab(train,BRIDGE,steel,.2);
  fixed(train,36.7,.49,6.9,0,-.04,0,darkSteel);
  fixed(train,36,.035,.7,0,LOWER+.007,-.1,matte('#454d50'));
  fixed(train,36,.018,.026,0,LOWER+.012,-.46,steel);
  fixed(train,36,.018,.026,0,LOWER+.012,.26,steel);
  for(const [start,end] of [[-18,11.07],[12.93,18]])fixed(trainBack,end-start,2.98,.24,(start+end)/2,1.78,-3.29,steel);
  fixed(trainBack,36,.26,.62,0,3.5,-3.05,darkSteel);
  fixed(train,36,.23,.3,0,LOWER+.1,3.24,darkSteel);
  fixed(trainWest,.33,3.16,6.65,-18,1.88,0,steel);fixed(trainEast,.33,3.16,6.65,18,1.88,0,steel);
  for(const x of [-14.8,-9.4,-4,1.6,7,15.5]){
    fixed(trainBack,3.82,1.19,.13,x,2.07,-3.12,rubber);
    fixed(trainBack,3.54,.99,.08,x,2.07,-3.025,glass);
    fixed(trainBack,3.36,.045,.025,x,1.69,-2.975,matte('#344447',.2,.37));
    fixed(trainBack,.06,1.02,.10,x,2.08,-2.98,darkSteel);
    fixed(train,3.85,.13,.74,x,.75,-2.63,blue);
    for(let i=0;i<6;i++){
      const sx=x+(i-2.5)*.59;
      fixed(train,.54,.115,.68,sx,.83,-2.61,blue);
      fixed(train,.55,.49,.19,sx,1.10,-2.94,blueSeat);
      fixed(train,.5,.025,.028,sx,1.37,-2.82,blue);
    }
    for(const side of [-1,1]){
      fixed(train,.051,2.7,.054,x+2.15*side,1.65,-2.17,steel);
      fixed(train,.07,.22,.065,x+2.15*side,3.08,-1.72,rubber);
    }
    fixture(train,x,3.37,-2.11,{size:2.2,dim:x===-9.4||x===7});
    fixed(train,2.15,.032,.052,x,2.8,-1.94,steel);
    for(let i=0;i<4;i++){
      const sx=x+(i-1.5)*.53;
      fixed(train,.028,.24,.033,sx,2.64,-1.94,rubber);
      fixed(train,.12,.035,.05,sx,2.51,-1.94,white);
    }
  }
  stencil(trainBack,'비상 정차',-16.75,2.84,-3.125,1.34,.31,{ink:'#d9bb87',fill:'#55352c'});
  stencil(trainBack,'안전선 안쪽으로',2,2.81,-3.115,1.73,.34,{sub:'DEAD:SEOUL METRO'});
  stencil(trainBack,'비상 출입문',12,3.25,-3.12,1.76,.31,{ink:'#e4b18c',fill:'#502e27'});
  const trainDoor=group(trainBack);
  trainDoor.position.set(12,0,-3.23);
  const trainPanels=[-1,1].map(side=>{
    const g=group(trainDoor);g.position.x=side*.458;
    box(g,.91,2.85,.12,0,1.74,0,steel);
    box(g,.52,1.12,.07,0,2.06,.07,black);
    box(g,.45,1.03,.07,0,2.06,.09,glass);
    box(g,.036,.42,.045,-side*.31,1.33,.1,ochre);
    return {g,side};
  });
  const flashlight=group(train);
  flashlight.position.set(POINTS.flashlight.x,LOWER+.12,POINTS.flashlight.z);
  const red=matte('#a83e30',.46,.2);
  box(flashlight,.35,.12,.124,0,0,0,red,-.42);
  box(flashlight,.06,.156,.15,.16,0,.064,steel,-.42);
  box(flashlight,.024,.109,.1,.197,0,.077,diffuse('#d9c8a5'),-.42);
  const crate=group(train);crate.position.set(POINTS.crate.x,LOWER,POINTS.crate.z);
  box(crate,.98,.47,.7,0,.235,0,olive);
  box(crate,1.01,.095,.73,0,.09,0,oliveEdge);
  for(const side of [-1,1]){
    box(crate,.1,.43,.73,side*.38,.24,0,oliveEdge);
    box(crate,.085,.19,.06,side*.28,.36,.368,steel);
  }
  stencil(crate,'비상 공구',0,.25,.378,.48,.14,{ink:'#d0c795',fill:'#383f30'});
  const crateLid=group(crate);crateLid.position.set(0,.48,-.35);
  box(crateLid,1.03,.095,.73,0,0,.35,olive);
  box(crateLid,.86,.014,.55,0,.051,.35,oliveEdge);
  const crowbar=group(crate);crowbar.position.set(0,.46,0);crowbar.rotation.y=-.24;
  box(crowbar,.74,.046,.051,0,0,0,steel);
  box(crowbar,.23,.061,.063,-.19,0,0,darkSteel);
  box(crowbar,.09,.047,.19,.352,0,-.056,steel);

  slab(platform,WALKWAY,concrete,.57);
  fixed(platform,38.6,.15,.12,26.75,.24,-3.83,darkSteel);
  for(let x=7.8;x<46;x+=.22)fixed(platform,.12,.012,.7,x,LOWER+.006,-4.43,ochre);
  for(const z of [-4.05,-11.97])fixed(platform,38.5,.022,.12,26.75,LOWER+.014,z,steel);
  const platformBack=cameraWall(platform,'z',WALKWAY.z);
  for(const [from,to] of [[7.5,40.36],[44.44,46]]){
    fixed(platformBack,to-from,3.46,.38,(from+to)/2,2.02,-12.34,tiles);
    fixed(platformBack,to-from,.48,.42,(from+to)/2,.62,-12.33,blueTiles);
    pipe(platformBack,from,to,2.63,-12.06);
  }
  drains(platform,8.3,45.8,LOWER+.013,-5.2);
  grime(platform,8.5,45.5,LOWER+.013,-9.05,125,5.2);
  for(let x=9;x<40;x+=5.7){
    fixed(platform,.61,3.82,.62,x,2.18,-11.42,tiles);
    fixed(platform,.65,.19,.66,x,2.49,-11.42,blue);
    fixture(platform,x+1.9,3.38,-10.3,{dim:x>20&&x<32});
  }
  stencil(platformBack,'B2   정비 통로  →',14.8,2.97,-12.122,3.3,.55,{sub:'MAINTENANCE PASSAGE'});
  stencil(platformBack,'고압 · 감전 주의',23.5,2.52,-12.12,2.25,.47,{ink:'#f1ba7a',fill:'#4f3028'});
  stencil(platformBack,'상행 계단  →',39.6,2.98,-12.122,2.7,.55,{sub:'EXIT  /  B1'});
  const umbrellaPickup=group(platform);umbrellaPickup.position.set(POINTS.umbrella.x,LOWER,POINTS.umbrella.z-.36);
  box(platform,1.53,.94,.56,POINTS.umbrella.x,LOWER+.47,POINTS.umbrella.z-.43,oliveEdge);
  box(platform,1.5,.095,.62,POINTS.umbrella.x,LOWER+.97,POINTS.umbrella.z-.43,olive);
  stencil(platform,'비상 장비',POINTS.umbrella.x,1.01,POINTS.umbrella.z-.131,.84,.17,{ink:'#d9c697',fill:'#333b31'});
  box(umbrellaPickup,.83,.1,.1,0,1.08,0,blue,.22);
  box(umbrellaPickup,.18,.035,.044,.43,1.08,-.09,steel,.2);
  for(let x=ELECTRIC.x+.15;x<ELECTRIC.end;x+=.27)fixed(platform,.21,.015,.12,x,LOWER+.02,-10.35,warning);
  pipe(platform,ELECTRIC.x,ELECTRIC.end,.36,-10.5,black);
  for(const x of [24.45,27.2,29.86]){
    fixed(platform,.48,.66,.27,x,1.71,-12.03,darkSteel);
    fixed(platform,.31,.43,.06,x,1.72,-11.88,rust);
  }
  const stairs=LOWER_STAIRS,stepDepth=.42;
  for(let d=0;d<stairs.d;d+=stepDepth){
    const run=Math.min(stepDepth,stairs.d-d),z=-12-d-run/2,y=heightAt(stairs,42.4,z);
    fixed(lowerStairs,stairs.w,.29,run+.017,42.4,y-.145,z,concrete);
    fixed(lowerStairs,stairs.w-.14,.013,.048,42.4,y+.005,z+run/2-.035,ochre);
  }
  for(const x of [40.36,44.44]){
    beam(lowerStairs,[x,LOWER+.85,-12],[x,UPPER+.83,-21.52],.045,darkSteel);
    for(let i=0;i<8;i++){
      const z=-12-i*1.27,y=heightAt(stairs,x,z);
      fixed(lowerStairs,.14,.9,.15,x,y+.44,z,steel);
    }
  }
  const obstruction=group(lowerStairs);
  obstruction.position.set(42.4,heightAt(stairs,42.4,-13.7),-13.7);
  box(obstruction,3.86,.93,.41,0,.45,0,darkSteel);
  box(obstruction,3.64,.61,.44,0,.5,0,olive);
  for(let i=0;i<9;i++){
    const stripe=box(obstruction,.19,.34,.026,-1.52+i*.38,.53,.234,ochre);
    stripe.rotation.z=-.54;
  }
  stencil(lowerStairs,'통행 제한',43.5,2.08,-16,1.35,.28,{ink:'#b9a66f',fill:'#3c3026'});
  fixture(lowerStairs,42.4,4.61,-16.6,{warm:true});

  slab(lobby,LOBBY,concrete);slab(cover,HALL,wetConcrete);
  function hallway(parent,r){
    const back=cameraWall(parent,'z',r.z);
    const x=r.x+r.w/2;
    fixed(back,r.w,3.34,.28,x,UPPER+1.67,r.z-.11,tiles);
    fixed(back,r.w,.48,.36,x,UPPER+.26,r.z-.1,blueTiles);
    fixed(back,r.w,.37,.52,x,UPPER+3.23,r.z+.01,darkSteel);
    fixed(parent,r.w,.16,.24,x,UPPER-.02,r.z+r.d,concrete);
    pipe(back,r.x,r.x+r.w,UPPER+2.74,r.z+.07);
    drains(parent,r.x+.43,r.x+r.w,UPPER+.013,r.z+.52);
    for(let sx=r.x+.8;sx<r.x+r.w;sx+=4.65){
      fixed(back,.31,3.3,.45,sx,UPPER+1.63,r.z+.14,concrete);
      fixture(parent,sx+1.3,UPPER+3.17,r.z+.8,{warm:sx%3<1.5,dim:sx%5<1.4,size:1.42});
    }
    grime(parent,r.x+.6,r.x+r.w-.3,UPPER+.015,r.z+3,Math.ceil(r.w*3),4.95);
    return back;
  }
  const lobbyBack=hallway(lobby,LOBBY),coverBack=hallway(cover,HALL);
  const card=group(lobby);card.position.set(POINTS.card.x,UPPER+.84,POINTS.card.z);
  box(lobby,1,.83,.62,POINTS.card.x,UPPER+.415,POINTS.card.z,steel);
  box(card,.22,.015,.14,0,0,0,matte('#adbd9b'),-.4);
  box(card,.14,.018,.026,-.043,0,.02,blue,-.4);
  stencil(lobbyBack,'개찰구  →',45.45,UPPER+2.5,-27.235,2.68,.56,{sub:'CARD ACCESS  /  통과 후 폐쇄'});
  const gatePanel=group(lobby);gatePanel.position.set(47.06,UPPER,TRACK_Z);
  box(gatePanel,.085,1.62,3.3,0,.83,0,darkSteel);
  for(let z=-1.55;z<=1.57;z+=.22)box(gatePanel,.15,1.48,.039,.018,.84,z,steel);
  for(const side of [-1,1]){
    fixed(lobby,.64,1.18,1,47.06,UPPER+.59,TRACK_Z+side*2.17,darkSteel);
    fixed(lobby,.39,.027,.37,46.96,UPPER+1.19,TRACK_Z+side*2.18,orangeTube);
  }
  const gateLED=box(lobby,.17,.1,.14,46.77,UPPER+1.23,TRACK_Z+1.69,warning);
  for(const [i,c] of COVERS.entries()){
    const front=c.z+c.d/2-.075;
    const panel=c.w-c.opening,cx=c.x-c.opening/2;
    fixed(cover,panel,1.18,.19,cx,UPPER+.60,front,hazard);
    fixed(cover,panel+.12,.10,.24,cx,UPPER+1.205,front,rust);
    fixed(cover,panel-.24,.66,.038,cx,UPPER+.55,front+.108,matte('#966337'));
    fixed(cover,.126,1.27,.3,c.x-c.w/2,UPPER+.585,front,darkSteel);
    fixed(cover,c.w+.5,.017,c.d+.34,c.x,UPPER+.009,c.z,matte('#69513b'));
    stencil(cover,'대피 '+String(i+1).padStart(2,'0'),cx,UPPER+.62,front+.133,.82,.20,{ink:'#e4c597',fill:'#69472d'});
  }
  stencil(coverBack,'←  진입 금지',69,UPPER+2.72,-27.235,2.45,.49,{sub:'폐선 통제구역',ink:'#d0a989',fill:'#503426'});

  const waterMaterial=new THREE.MeshPhysicalMaterial({color:'#243b41',metalness:.54,roughness:.29,clearcoat:1,clearcoatRoughness:.11});
  const water=box(flood,FLOOD.w,.08,FLOOD.d,FLOOD.x+FLOOD.w/2,FLOOD.y-.05,FLOOD.z+FLOOD.d/2,waterMaterial);
  waterMaterial.onBeforeCompile=shader=>{
    shader.uniforms.uWaterTime={value:0};water.userData.shader=shader;
    shader.vertexShader='varying vec2 vWetUv;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvWetUv=uv;');
    shader.fragmentShader='uniform float uWaterTime; varying vec2 vWetUv;\n'+shader.fragmentShader.replace('#include <dithering_fragment>',
      'float wave = sin(vWetUv.y*90.0 + sin(vWetUv.x*65.0)*2.4 + uWaterTime*2.0);\n'+
      'float shimmer = pow(max(0.0, wave), 7.0)* (0.035+0.12*pow(max(0.0,sin(vWetUv.x*29.0-uWaterTime*0.9)),5.0));\n'+
      'gl_FragColor.rgb += vec3(0.48,0.67,0.72)*shimmer;\n#include <dithering_fragment>');
  };
  const floodBack=cameraWall(flood,'z',FLOOD.z);
  fixed(floodBack,FLOOD.w,4.25,.31,FLOOD.x+FLOOD.w/2,UPPER+1.025,FLOOD.z-.15,blueTiles);
  fixed(flood,FLOOD.w,.33,.49,FLOOD.x+FLOOD.w/2,FLOOD.y-.02,FLOOD.z+FLOOD.d,wetConcrete);
  pipe(floodBack,FLOOD.x,FLOOD.x+FLOOD.w,UPPER+.32,FLOOD.z+.12);
  fixture(flood,81.5,UPPER+2.8,FLOOD.z+.4,{warm:true,dim:true});
  fixture(flood,89.85,UPPER+2.8,FLOOD.z+.4,{warm:false});
  fixture(flood,95.7,UPPER+2.8,FLOOD.z+.4,{signal:true});
  const blocks=BLOCKS.map((r,i)=>{
    const block=group(flood);block.position.set(r.x+r.w/2,r.y,r.z+r.d/2);
    box(block,r.w,.85,r.d,0,-.425,0,wetConcrete);
    box(block,r.w-.1,.064,r.d-.13,0,-.032,0,concrete);
    box(block,r.w-.14,.026,.061,0,-.038,r.d/2+.006,i===3?rust:ochre);
    const label=stencil(block,String(i+1).padStart(2,'0'),0,.006,.06,.55,.23,{ink:'#ccc6ab',fill:'#414948'});
    label.rotation.x=-Math.PI/2;
    return block;
  });
  slab(flood,DOOR_BANK,concrete,.7);
  const iron=group(flood);iron.position.set(97.82,UPPER,TRACK_Z);
  box(iron,.13,2.7,3.18,0,1.35,0,darkSteel);
  box(iron,.15,2.25,2.88,.047,1.30,0,steel);
  box(iron,.25,.15,.29,-.15,1.09,1.17,steel);
  stencil(flood,'비상계단',97.78,UPPER+2.96,TRACK_Z,2.17,.43,{angle:-Math.PI/2,ink:'#c5d5ab',fill:'#273d31'});

  const towerLandings=STAIR_LANDINGS.map(r=>{
    const landing=group(tower);
    slab(landing,r,wetConcrete,.36);
    fixed(landing,r.w-.1,.022,.075,r.cx,r.y+.008,r.z+.08,ochre);
    const label=stencil(landing,r.index===8?'← 지상':r.index===4?'두 번째 바퀴':'↑',r.cx,r.y+.013,r.cz,.97,.32,{ink:'#c8c19c',fill:'#3a4849'});
    label.rotation.x=-Math.PI/2;
    return landing;
  });
  const towerFlights=FLIGHTS.map(f=>{
    const flight=group(tower);
    const width=f.dx?f.domain.d:f.domain.w;
    const span=f.gap?[[f.start,f.gap[0]],[f.gap[1],f.end]]:[[f.start,f.end]];
    for(const [a,b] of span){
      const count=Math.ceil((b-a)/.33),run=(b-a)/count;
      for(let i=0;i<count;i++){
        const s=a+(i+.5)*run,x=f.from.cx+f.dx*s,z=f.from.cz+f.dz*s;
        const y=heightAt({flight:f.i},x,z);
        fixed(flight,f.dx?run+.013:width,.23,f.dz?run+.013:width,x,y-.115,z,wetConcrete);
        fixed(flight,f.dx?.036:width-.13,.012,f.dz?.036:width-.13,x-f.dx*run*.41,y+.008,z-f.dz*run*.41,ochre);
      }
      for(const side of [-1,1]){
        const coords=distance=>{
          const x=f.from.cx+f.dx*distance+f.dz*side*width/2,z=f.from.cz+f.dz*distance+f.dx*side*width/2;
          return [x,heightAt({flight:f.i},x,z)+.57,z];
        };
        const start=coords(a),end=coords(b);
        beam(flight,start,end,.033,steel);
        for(let d=a+.06;d<b;d+=(b-a)/Math.ceil((b-a)/1.32)){
          const [x,y,z]=coords(d);fixed(flight,.042,.61,.042,x,y-.28,z,steel);
        }
      }
    }
    if(f.gap){
      for(const d of f.gap){
        const x=f.from.cx+f.dx*d,z=f.from.cz+f.dz*d,y=heightAt({flight:f.i},x,z);
        fixed(flight,f.dx?.09:width,.048,f.dz?.09:width,x,y-.01,z,rust);
      }
    }
    return flight;
  });
  for(const [x,z] of [[96.9,-37.1],[110.25,-37.1],[110.25,-22.1],[96.9,-22.1]]){
    fixed(tower,.43,11.7,.43,x,9.5,z,wetConcrete);
    fixed(tower,.69,.22,.69,x,15.2,z,darkSteel);
  }
  fixed(tower,15,.3,15.5,103.6,UPPER-1.67,-29.5,wetConcrete);
  for(const z of [-37.35,-21.81]){
    fixed(tower,14.8,11.5,.34,103.6,UPPER+4.27,z,blueTiles);
    for(let y=UPPER+.1;y<STREET.y+.1;y+=2.8)fixed(tower,14.8,.16,.47,103.6,y,z,steel);
  }
  for(const [x,from,to] of [[96.47,-37.12,-26.45],[96.47,-22.64,-21.92],[110.72,-37.12,-21.92]]){
    fixed(tower,.34,11.5,to-from,x,UPPER+4.27,(from+to)/2,blueTiles);
    for(let y=UPPER+.15;y<STREET.y;y+=2.8)fixed(tower,.48,.17,to-from,x,y,(from+to)/2,steel);
  }
  for(const y of [UPPER+2.5,UPPER+6.7,UPPER+10.9]){
    fixture(tower,110.45,y,-29.5,{size:.40,dim:true});
    fixture(tower,96.74,y,-29.5,{size:.40,dim:true});
  }
  const debris=group(street);
  debris.position.set(FINAL.x,FINAL.y,FINAL.z);
  for(let i=0;i<13;i++){
    const jag=box(debris,.38+random()*.52,.15+random()*.25,.39+random()*.57,(random()-.5)*.82,.14+(i%4)*.23,(random()-.5)*2.6,wetConcrete,random()*Math.PI);
    jag.rotation.x=random()*.64;jag.rotation.z=(random()-.5)*.48;
  }
  beam(debris,[-.38,.21,-1.7],[.35,1.25,1.02],.11,rust);
  beam(debris,[-.45,1.15,-1],[.2,.27,1.47],.085,steel);
  slab(street,STREET,asphalt,.42);
  fixed(street,23,.37,12.3,81,STREET.y-.22,-27.9,asphalt);
  fixed(street,27,.37,6.6,76,STREET.y-.29,-32.4,asphalt);
  fixed(street,24,.10,.21,80,STREET.y+.011,-26.75,wetConcrete);
  for(let i=0;i<9;i++)fixed(street,.42,.013,3.22,81.2+i*.62,STREET.y+.006,-30.15,white);
  grime(street,72,98,STREET.y+.01,TRACK_Z-1.71,160,10.2);
  for(let i=0;i<7;i++){
    const x=68.2+i*4.8,z=-36.8+(i%3)*.48,h=3.2+random()*5.5;
    fixed(street,4.42,h,4.6,x,STREET.y+h/2,z,matte(['#364044','#3c4344','#414443'][i%3]));
    for(let row=0;row<Math.floor(h/1.03)-1;row++)for(let col=-1;col<=1;col++){
      const lit=random()<.3;
      fixed(street,.65,.43,.05,x+col*1.2,STREET.y+1.45+row*1.03,z+2.32,lit?matte('#b6a07d',.34):glass);
    }
  }
  const stationY=STREET.y;
  fixed(street,7.2,.34,3.66,91.7,stationY+3.18,-24.65,steel);
  fixed(street,7.09,.079,3.49,91.7,stationY+3.39,-24.65,wetConcrete);
  for(const x of [88.4,94.9])for(const z of [-26.16,-23.13])fixed(street,.19,3.16,.22,x,stationY+1.58,z,steel);
  stencil(street,'1  서울 지하철',91.7,stationY+3.14,-22.794,4.4,.44,{sub:'METRO  /  EXIT 01',ink:'#c9d9c4',fill:'#1b3934'});
  fixture(street,91.0,stationY+2.98,-24.72,{size:2.1,signal:true});
  for(const [x,z] of [[86.9,-29.3],[78.1,-27.7],[72.7,-32.8]]){
    fixed(street,.11,4.1,.12,x,stationY+2.04,z,darkSteel);
    fixed(street,.69,.095,.13,x+.31,stationY+4.06,z,steel);
    fixture(street,x+.65,stationY+4.02,z,{warm:true,size:.56});
  }

  for(const [parent,byMaterial] of batches){
    for(const [material,matrices] of byMaterial){
      const mesh=new THREE.InstancedMesh(cube,material,matrices.length);
      matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
      mesh.receiveShadow=true;parent.add(mesh);
    }
  }
  return {
    groups,lamps,flashlight,crowbar,
    update(route,eye){
      const {state,player,time}=route;
      const stage=state.stage,insideTower=['rain','chase','street'].includes(stage);
      train.visible=stage==='train';
      platform.visible=['platform','stairs'].includes(stage)||stage==='train'&&player.x>4.5;
      lowerStairs.visible=['platform','stairs','lobby'].includes(stage);
      lobby.visible=['stairs','lobby','cover'].includes(stage);
      cover.visible=['lobby','cover','flood'].includes(stage);
      flood.visible=['cover','flood','rain'].includes(stage);
      tower.visible=insideTower||stage==='flood'&&player.x>93;
      street.visible=stage==='street'||stage==='chase'&&state.stairProgress>7.4;
      // The wall nearest an orbiting camera becomes a cutaway while its floor and props remain visible.
      for(const {wall,axis,boundary,outward} of cameraWalls)wall.visible=(eye[axis]-boundary)*outward<=0;
      // The view looks through a cutaway of the stacked shaft. Fade upper
      // flights by their groups so the next gap stays readable from above.
      const ceiling=Math.floor(state.stairProgress)+3;
      towerLandings.forEach((g,i)=>{g.visible=i<=ceiling;});
      towerFlights.forEach((g,i)=>{g.visible=i<ceiling;});
      const doorProgress=state.trainDoorAt===null?0:Math.min(1,(time-state.trainDoorAt)/.73);
      trainPanels.forEach(({g,side})=>{g.position.x=side*(.458+.887*doorProgress*doorProgress);});
      flashlight.visible=!player.hasFlashlight;
      crateLid.rotation.x=state.crateOpen?-1.24:0;crowbar.visible=state.crateOpen&&!state.hasCrowbar;
      umbrellaPickup.visible=!state.hasUmbrella;
      obstruction.position.x=42.4+(state.pushAt===null?0:Math.min(1,(time-state.pushAt)/.65)*4.14);
      obstruction.rotation.y=state.pushAt===null?0:.19;
      card.visible=!state.hasCard;gatePanel.position.y=UPPER+(state.gateOpen?Math.min(2.15,(time-state.stageAt)*7):0);
      gateLED.material=state.gateOpen?exitTube:warning;
      iron.rotation.y=state.ironOpen?-.9:0;
      for(const [i,mesh] of blocks.entries()){
        const id=BLOCKS[i].id,age=player.surface===id?state.blockAge:0;
        mesh.visible=!route.missing.has(id)||time-(state.collapsedAt??0)<.37;
        mesh.position.y=route.missing.has(id)?UPPER-Math.min(1.25,(time-state.collapsedAt)*4.5):UPPER+Math.sin(time*49)*Math.max(0,age-3.4)*.009;
        mesh.rotation.z=route.missing.has(id)?Math.min(.4,(time-state.collapsedAt)*1.15):0;
      }
      if(water.userData.shader)water.userData.shader.uniforms.uWaterTime.value=time;
      const topple=state.debrisAt===null?0:Math.min(1,(time-state.debrisAt)/.62);
      debris.rotation.z=-1.38*topple;debris.position.x=FINAL.x+.9*topple;debris.position.y=FINAL.y-.22*topple;
    },
  };
}
