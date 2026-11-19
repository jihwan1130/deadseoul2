import {APPLIANCES,BARRICADES,BUS,EXIT_RELEASES,EXTRA_FLOORS,EXTRA_SOLIDS,JOURNALS,OFFICE_SWITCH,PICKUPS,PLAZA_ALARM,RESCUE,ROUTE_SIGN,STREET_CARS,UNDER_SHOP} from './escape-level.mjs';
import {TUNE} from './escape-tuning.mjs';

export function buildEscapeGeometry({THREE,scene,station,box,material,mountSign}){
  const stationRoot=new THREE.Group(),street=new THREE.Group(),plaza=new THREE.Group();
  station.add(stationRoot);scene.add(street,plaza);
  const rootAt=x=>x>=178?plaza:x>=79?street:stationRoot;
  const concrete=material('#687575'),stone=material('#92968a'),asphalt=material('#383d3f'),dark=material('#272c2c');
  const white=material('#dfdacf'),yellow=material('#c4a356'),teal=material('#427d77'),metal=material('#75888a',{metalness:.4});
  const wood=material('#6d5543'),red=material('#954036'),paper=material('#dfcaa1'),glass=material('#789fa2',{transparent:true,opacity:.38});
  const greenLight=material('#8ad2a0',{emissive:'#397d55',emissiveIntensity:1.0});
  const rustLight=material('#b96747',{emissive:'#a0472c',emissiveIntensity:1.0});
  const obstacleMeshes=new Map(),items=new Map(),props=new Map(),releaseControls=new Map();

  function stairs(root,f,mat){
    const alongX=f.riseAxis.startsWith('x'),direction=f.riseAxis.endsWith('+')?1:-1;
    const depth=alongX?f.w:f.d,lead=alongX?f.x:f.z,count=Math.ceil(f.rise/.15);
    for(let i=0;i<count;i++){
      const p=(i+.5)/count,h=f.rise*(direction>0?p:1-p);
      const coord=lead+depth*p;
      box(root,alongX?depth/count:f.w,.22,alongX?f.d:depth/count,alongX?coord:f.x+f.w/2,f.y+h-.11,alongX?f.z+f.d/2:coord,mat);
    }
  }
  for(const f of EXTRA_FLOORS){
    if(f.id.match(/^car-.+-roof$/))continue;
    const root=rootAt(f.x),mat=f.id.includes('road')?asphalt:f.id.startsWith('under')?dark:f.id.includes('plaza')?stone:concrete;
    if(f.rise)stairs(root,f,mat);
    else box(root,f.w,.25,f.d,f.x+f.w/2,f.y-.125,f.z+f.d/2,mat);
  }
  for(const s of EXTRA_SOLIDS){
    if(s.car||s.id==='bus'||s.id==='plaza-car')continue;
    const root=rootAt(s.x),mat=s.glass?glass:s.id.startsWith('defense')?wood:s.lock?metal:s.id==='median'?concrete:stone;
    const mesh=box(root,s.w,s.top-s.bottom,s.d,s.x,(s.top+s.bottom)/2,s.z,mat);
    if(s.lock)obstacleMeshes.set(s.id,mesh);
  }
  function signBuild(point,height,width,rotation=0){
    if(point.x<79){const face=mountSign(point.name,point.x,point.y+height,point.z,width,.26,'#eee6c4');return face.parent;}
    const canvas=document.createElement('canvas');canvas.width=640;canvas.height=128;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#22453f';ctx.fillRect(0,0,640,128);ctx.strokeStyle='#a4c2ac';ctx.lineWidth=6;ctx.strokeRect(8,8,624,112);
    ctx.fillStyle='#faf0d4';ctx.font='bold 52px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(point.name,320,64,600);
    const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,width/5),new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide}));
    mesh.position.set(point.x,point.y+height,point.z);mesh.rotation.y=rotation;rootAt(point.x).add(mesh);return mesh;
  }
  function consoleBox(p,color=teal){
    const root=rootAt(p.x),body=box(root,.52,.94,.40,p.x,p.y+.47,p.z,color);
    const lamp=box(root,.24,.06,.13,p.x,p.y+.98,p.z,rustLight);props.set(p.id,lamp);
    if(p.route)releaseControls.set(p.id,{body,lamp});
  }
  for(const p of EXIT_RELEASES){
    consoleBox(p);const sign=signBuild({...p,name:`${p.route} · ${p.name}`,z:p.z+.25},1.42,2.2);
    releaseControls.get(p.id).sign=sign;
  }
  for(const p of [OFFICE_SWITCH,...APPLIANCES]){consoleBox(p);signBuild(p,1.65,2.7);}
  signBuild(ROUTE_SIGN,2.6,5.6);
  signBuild({name:'선로 대피통로 · 관리실',x:10.7,z:-11.94,y:.3},2.5,3.1);
  signBuild({...RESCUE,name:'서점 · 수동 셔터'},1.55,2.5);
  signBuild({name:'2번 봉쇄 · 비상벨',x:-20.0,z:-46.09,y:4.3},1.72,3);
  signBuild({name:'3번 봉쇄 · 비상벨',x:40.4,z:-50,y:4.3},1.72,3);
  const trainSlide=box(stationRoot,.13,2.28,1.18,8.1,1.44,1.88,metal);
  const officeDrop=box(stationRoot,1.08,1.14,.16,31.1,3.31,-13.68,metal);
  const reverseSteps=Array.from({length:8},(_,i)=>box(stationRoot,1.41,.14,.46,34.72,4.38,-49.37+i*.47,metal));
  for(const x of [33.88,35.56])box(stationRoot,.13,.42,4.1,x,4.53,-47.77,teal);
  box(street,.8,1.7,.36,UNDER_SHOP.x,UNDER_SHOP.y+.85,UNDER_SHOP.z,dark);
  const underLamp=new THREE.PointLight('#c6b47c',14,10,2);underLamp.position.set(106,-1.6,-38.5);street.add(underLamp);
  for(const z of [-29.5,-43.5]){const lamp=new THREE.PointLight('#789c9a',9,8,2);lamp.position.set(106,-1.5,z);street.add(lamp);}
  for(let x=82;x<160;x+=4)for(const z of [-24,-30.5,-36.5,-44,-49])if(!(x>103&&x<109&&z===-24))box(street,2.25,.018,.095,x,.31,z,yellow);
  for(let x=85;x<160;x+=10)for(const z of [-15,-59]){
    box(street,.14,5.1,.14,x,2.8,z,metal);box(street,.65,.13,.4,x,5.3,z-.42,white);
    if(x<146)box(street,8.8,8.3,2.1,x,4.45,z===-15?-11.9:-62,concrete);
  }
  for(const z of [-29,-35,-42,-47.5])for(const x of [127.07,130.42]){
    box(street,.10,1.12,.10,x,5.86,z,metal);if(z!==-47.5)box(street,.08,.065,5.7,x,6.32,z-2.8,metal);
  }
  const carColors=['#485960','#9d8756','#4f6665','#6a565e','#6e7c80','#6b7260','#59837a'];
  function car(root,c,index){
    const mat=material(carColors[index%carColors.length],{metalness:.2});
    box(root,c.w,c.height*.59,c.d,c.x,.34+c.height*.295,c.z,mat);
    box(root,c.w*.62,c.height*.36,c.d*.94,c.x-.11,.34+c.height*.78,c.z,glass);
    box(root,c.w*.66,.09,c.d*.94,c.x-.11,.3+c.height-.05,c.z,mat);
    for(const sx of [-1,1])for(const sz of [-1,1])box(root,.64,.61,.25,c.x+sx*c.w*.31,.64,c.z+sz*c.d*.49,dark);
    if(c.kind==='alarm')for(const dz of [-1,1])props.set(`alarm-${c.x}-${dz}`,box(root,.16,.15,.32,c.x+c.w*.5,.82,c.z+dz*c.d*.28,white));
  }
  STREET_CARS.forEach((carData,i)=>car(street,carData,i));car(plaza,{...PLAZA_ALARM,z:-25.45,w:4.2,d:2.1,height:1.5,kind:'alarm'},0);
  const carDoor=box(street,1.39,.70,.09,112.25,.91,-28.18,teal);
  const bus=new THREE.Group();plaza.add(bus);
  box(bus,11,1.35,2.7,195,.98,-43.6,teal);box(bus,11,.43,2.7,195,3.235,-43.6,white);
  box(bus,11,1.36,.12,195,2.33,-44.9,glass);
  for(const x of [190.1,191.2,192.4,193.5,196.5,197.6,198.7,199.8])box(bus,.97,1.35,.10,x,2.33,-42.28,glass);
  for(const x of [190.3,199.4])for(const z of [-42.29,-44.88])box(bus,.92,.88,.25,x,.63,z,dark);
  const busDoors=[-1,1].map(side=>box(bus,.82,2.56,.12,195+side*.43,1.71,-42.25,metal));
  bus.add(signBuild({name:'긴급 대피 버스',x:195,y:.3,z:-42.18},3.15,3.2));
  signBuild({name:'상가 거리 · 육교 →',x:91.7,y:.3,z:-16.58},2.55,3.9);
  signBuild({name:'지하보도 입구',x:106,y:.3,z:-18.8},2.45,3.1);
  signBuild({name:'편의점 · 안전지대',x:153,y:.3,z:-53.9},3.05,5);
  signBuild({name:'대피 집결지 →',x:158.45,y:.3,z:-52.9},2.35,2.8);
  signBuild({name:'구청 앞 대피 집결지',x:195,y:.3,z:-20},3.15,5.2);
  for(const b of BARRICADES){signBuild(b,1.55,2.45);box(plaza,.58,.45,.4,b.x,b.y+.225,b.z,wood);}
  const arms=BARRICADES.map(b=>box(plaza,.19,.19,.8,b.xWall,1.53,b.zWall,red));
  const officeArm=box(stationRoot,.2,.2,.75,31.86,1.5,-13.53,red);

  function itemMesh(p){
    const mat={bottle:glass,extinguisher:red,bandage:paper,remote:yellow}[p.tool]??paper;
    const mesh=box(rootAt(p.x),p.tool==='extinguisher'?.24:.29,p.tool==='extinguisher'?.54:.14,p.tool==='bottle'?.12:.22,p.x,p.y+.17,p.z,mat);
    if(!p.tool)mesh.rotation.y=.33;
    items.set(p.id,mesh);return mesh;
  }
  [...PICKUPS,...JOURNALS].forEach(itemMesh);
  const debugFx=new THREE.Group();scene.add(debugFx);
  const aim=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:'#f9dc83',transparent:true,opacity:.78,depthTest:false}));
  const aimPositions=new Float32Array(45);aim.geometry.setAttribute('position',new THREE.BufferAttribute(aimPositions,3));
  debugFx.add(aim);aim.frustumCulled=false;
  const projectile=box(debugFx,.12,.14,.12,0,0,0,glass);
  const cloud=Array.from({length:8},(_,i)=>{
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(.7,8,5),new THREE.MeshBasicMaterial({color:'#ccd8d2',transparent:true,opacity:.12,depthWrite:false}));
    mesh.position.set(0,i*.02,0);debugFx.add(mesh);return mesh;
  });
  const rings=[];
  /* ?debug=1 overlays: one floor cone per nearby enemy and an outline of the
   * zone the player is standing in. Numbers live in the HTML debug panel. */
  const CONE_STEPS=15,CONE_POINTS=CONE_STEPS+3;
  const cones=[],zoneOutline=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:'#7fd3ff',transparent:true,opacity:.5,depthTest:false}));
  zoneOutline.geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(15),3));
  zoneOutline.frustumCulled=false;zoneOutline.visible=false;debugFx.add(zoneOutline);
  const coneSpec=behavior=>behavior==='listener'?null:
    behavior==='runner'?{fov:TUNE.RUNNER_ANGLE,range:TUNE.RUNNER_SIGHT}:
    behavior==='horde'?{fov:TUNE.HORDE_FOV_DEG,range:TUNE.HORDE_VISION}:
    behavior==='firesuit'?{fov:TUNE.VISION_FOV_DEG,range:TUNE.FIRESUIT_SIGHT}:
    {fov:TUNE.VISION_FOV_DEG,range:TUNE.VISION_RANGE_LIT};
  function drawCones(sim){
    const show=sim.chapterDebug,a=sim.player;
    const list=show?sim.zombies.filter(z=>z.hp>0&&z.section===sim.section&&coneSpec(z.behavior)&&Math.hypot(a.x-z.x,a.z-z.z)<26):[];
    while(cones.length<list.length){
      const line=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:'#ffe08a',transparent:true,opacity:.4,depthTest:false}));
      line.geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(CONE_POINTS*3),3));
      line.frustumCulled=false;debugFx.add(line);cones.push(line);
    }
    cones.forEach((line,i)=>{
      const z=list[i];line.visible=!!z;if(!z)return;
      const {fov,range}=coneSpec(z.behavior),half=fov*Math.PI/360,y=z.y+.04;
      const values=line.geometry.attributes.position.array;
      values.set([z.x,y,z.z],0);
      for(let s=0;s<=CONE_STEPS;s++){
        const angle=z.angle-half+2*half*(s/CONE_STEPS);
        values.set([z.x+Math.sin(angle)*range,y,z.z+Math.cos(angle)*range],(s+1)*3);
      }
      values.set([z.x,y,z.z],(CONE_STEPS+2)*3);
      line.geometry.attributes.position.needsUpdate=true;
      line.material.color.set(z.state==='chase'?'#ff8a6a':z.state==='alert'||z.state==='investigate'||z.state==='lured'?'#ffd17d':'#8fe0a8');
    });
    const here=show?sim.zoneDebug.find(zone=>zone.here):null;
    zoneOutline.visible=!!here;
    if(!here)return;
    const r=here.bounds[0],y=a.y+.05,corners=[[r.x,r.z],[r.x+r.w,r.z],[r.x+r.w,r.z+r.d],[r.x,r.z+r.d],[r.x,r.z]];
    const values=zoneOutline.geometry.attributes.position.array;
    corners.forEach(([x,z],i)=>values.set([x,y,z],i*3));
    zoneOutline.geometry.attributes.position.needsUpdate=true;
  }
  function update(sim){
    const s=sim.chapter;if(!s)return;
    street.visible=s.stage===4&&!sim.ending;plaza.visible=s.stage===5&&!sim.ending;
    stationRoot.visible=s.stage<=3&&!sim.ending;
    for(const [id,mesh] of obstacleMeshes){
      const opening=id==='s3-rescue'?s.rescue/TUNE.S3_SHUTTER_DURATION:0;
      mesh.visible=sim.isDoorLocked(id);if(id==='s3-rescue')mesh.position.y=5.81+opening*2.9;
    }
    for(const p of s.loose)if(!items.has(p.id))itemMesh(p);
    const looseIds=new Set(s.loose.map(p=>p.id));
    for(const [id,mesh] of items){
      if(id.startsWith('drop-')&&!looseIds.has(id)){mesh.removeFromParent();items.delete(id);continue;}
      mesh.visible=!s.taken.includes(id)&&!s.logs.includes(id);
    }
    for(const [id,mesh] of props){
      const lit=id.startsWith('alarm-')?!!s.alarm&&Math.floor(s.clock*9)%2===0:id.startsWith('release-')?!!s.release:id===OFFICE_SWITCH.id?!!s.office?.complete:s.used.includes(id);
      mesh.material=id.startsWith('alarm-')?(lit?rustLight:white):(lit?greenLight:rustLight);
    }
    for(const [i,p] of s.releasePoints.entries()){
      const {body,lamp,sign}=releaseControls.get(p.id),base=EXIT_RELEASES[i];
      body.position.set(p.x,p.y+.47,p.z);lamp.position.set(p.x,p.y+.98,p.z);sign.position.set(p.x-base.x,p.y-base.y,p.z-base.z);
    }
    const effect=s.effect,progress=effect?1-effect.left/TUNE.ENV_MOTION_SECONDS:0;
    trainSlide.position.z=1.88-(effect?.id==='train-close'?Math.sin(Math.PI*progress)*1.4:0)+(s.trainBang>0?Math.sin(s.clock*42)*.045:0);
    officeDrop.position.y=3.31-(effect?.id==='office-drop'?Math.sin(Math.PI*progress)*1.95:0);
    for(const [i,step] of reverseSteps.entries())step.position.z=-49.37+i*.47+(effect?.id==='reverse-belt'?(progress*4)%1*.47:0);
    carDoor.rotation.y=effect?.id==='street-car-door'?Math.sin(Math.PI*progress)*1.22:0;
    const closing=s.runEnded?Math.max(0,(s.runEnded.elapsed-.65)/(s.runEnded.duration-.65)):0;
    bus.position.x=s.arrival>0?13*(s.arrival/TUNE.S5_BUS_ARRIVAL)**2:-5.8*closing*closing;
    busDoors.forEach((door,i)=>{const side=i?1:-1;door.position.x=195+side*(s.defense?.ready&&!s.runEnded?1.22:.43);});
    officeArm.visible=!!(s.office?.arm>0)&&!s.office.complete;
    arms.forEach((arm,i)=>{arm.visible=!!(s.defense?.arms[i]>0)&&!s.defense.ready;arm.rotation.y=i===1?0:Math.PI/2;});
    aim.visible=!!s.flight?.aim;projectile.visible=!!s.flight&&!s.flight.aim;
    if(s.flight){
      const {origin,land}=s.flight;
      const arc=t=>[origin.x+(land.x-origin.x)*t,origin.y+.15+(1-t)*.96+Math.sin(Math.PI*t)*2.2,origin.z+(land.z-origin.z)*t];
      if(aim.visible){for(let i=0;i<15;i++)aimPositions.set(arc(i/14),i*3);aim.geometry.attributes.position.needsUpdate=true;}
      else projectile.position.set(...arc(1-s.flight.left/TUNE.BOTTLE_FLIGHT));
    }
    cloud.forEach((mesh,i)=>{
      const smoke=s.smoke;mesh.visible=!!smoke;
      if(smoke){const elapsed=TUNE.EXTINGUISHER_SMOKE-smoke.left;mesh.position.set(smoke.x+Math.cos(i*2.4)*(i*.14+elapsed*.21),smoke.y+.55+i*.115,smoke.z+Math.sin(i*2.4)*(i*.15+elapsed*.18));mesh.material.opacity=Math.min(.22,smoke.left*.09);}
    });
    const noises=sim.chapterDebug?s.noises:[];
    while(rings.length<noises.length){const ring=new THREE.Mesh(new THREE.RingGeometry(.985,1,52),new THREE.MeshBasicMaterial({color:'#ffd17d',transparent:true,opacity:.55,side:THREE.DoubleSide,depthWrite:false}));ring.rotation.x=-Math.PI/2;debugFx.add(ring);rings.push(ring);}
    rings.forEach((ring,i)=>{const n=noises[i];ring.visible=!!n;if(n){ring.position.set(n.position.x,n.position.y+.032,n.position.z);ring.scale.setScalar(n.radius);}});
    drawCones(sim);
  }
  return {update};
}
