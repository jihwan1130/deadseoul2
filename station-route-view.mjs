import {createStationRoute} from './station-route.mjs';
import {buildStationRouteGeometry} from './station-route-geometry.mjs';
import {BLOCKS,ELECTRIC,TRACK_Z,UPPER} from './station-route-layout.mjs';
import {createCameraRig} from './camera-3d.mjs';
import {clamp,mix,smooth} from './character-motion.mjs';

export function createStationRouteView({THREE,renderer,canvas,makeCharacter,animate,fit}){
  const width=960,height=540;
  const route=createStationRoute(),scene=new THREE.Scene();
  const geometry=buildStationRouteGeometry(THREE,scene);
  const camera=new THREE.PerspectiveCamera(38,width/height,.1,95);
  const cameraRig=createCameraRig({rise:0,focusHeight:2.1});
  const target=new THREE.Vector3(),position=new THREE.Vector3(),wantTarget=new THREE.Vector3(),wantPosition=new THREE.Vector3();
  const project=new THREE.Vector3(),shadowPoint=new THREE.Vector3();
  const types=['student','commuter','office','worker','teen'];
  const student=makeCharacter(false,'student',scene);
  const enemies=Object.fromEntries(types.map(type=>[type,Array.from({length:3},()=>makeCharacter(true,type,scene))]));
  let previousTime=0,frame,ready=false;
  let umbrellaBlend=0,poseTime=0;
  const cool='#aebebd',warm='#ef9b57',night='#7394a9';
  const ambient=new THREE.HemisphereLight(cool,'#384748',.72);
  const wash=new THREE.DirectionalLight('#9caeaa',.54);wash.position.set(2,10,3);
  const edge=new THREE.DirectionalLight('#8fb4c6',.48);edge.position.set(5,3,-9);
  scene.background=new THREE.Color('#080d11');scene.fog=new THREE.FogExp2('#080d11',.043);
  scene.add(ambient,wash,edge);
  const lamps=Array.from({length:4},()=>new THREE.PointLight(cool,0,9.5,2));
  scene.add(...lamps);
  const torch=new THREE.SpotLight('#d9d2af',0,12,.59,.8,2);
  const torchFill=new THREE.PointLight('#aebdcc',0,3.4,2);
  const sparkLight=new THREE.PointLight('#92d2fa',0,8,1.8);
  torch.castShadow=true;torch.shadow.mapSize.set(512,512);torch.shadow.camera.near=.18;
  torch.shadow.bias=-.0003;torch.shadow.normalBias=.03;
  scene.add(torch,torch.target,torchFill,sparkLight);

  const heldTorch=geometry.flashlight.clone(true);
  heldTorch.position.set(0,0,0);heldTorch.rotation.y=-Math.PI/2;
  const wristTorch=new THREE.Group();wristTorch.add(heldTorch);student.rig.add(wristTorch);
  const heldCrowbar=geometry.crowbar.clone(true);student.rig.add(heldCrowbar);
  heldCrowbar.rotation.set(0,-Math.PI*.34,.21);
  const umbrella=new THREE.Group();umbrella.visible=false;student.rig.add(umbrella);
  const canopy=new THREE.Group();canopy.position.y=.88;umbrella.add(canopy);
  const umbrellaHand=student.elbows[0],gripPoint=new THREE.Vector3(),gripPosition=new THREE.Vector3();
  const nylon=new THREE.MeshStandardMaterial({color:'#293c48',roughness:.33,metalness:.32,side:THREE.DoubleSide});
  const seam=new THREE.LineBasicMaterial({color:'#5b737b',transparent:true,opacity:.75});
  const metal=new THREE.MeshStandardMaterial({color:'#646c65',roughness:.44,metalness:.52});
  const spokes=8,radius=.78,canopyVertices=[];
  for(let i=0;i<spokes;i++){
    const angles=[i,(i+1)%spokes].map(n=>n/spokes*Math.PI*2);
    const rings=angles.map(a=>[[Math.cos(a)*radius*.55,.175,Math.sin(a)*radius*.55],[Math.cos(a)*radius,0,Math.sin(a)*radius]]);
    const [[nearA,farA],[nearB,farB]]=rings;
    canopyVertices.push(0,.245,0,...nearB,...nearA,...nearA,...nearB,...farA,...nearB,...farB,...farA);
    const points=[new THREE.Vector3(0,.25,0),new THREE.Vector3(...nearA),new THREE.Vector3(...farA)];
    canopy.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),seam));
  }
  const canopyGeometry=new THREE.BufferGeometry();
  canopyGeometry.setAttribute('position',new THREE.Float32BufferAttribute(canopyVertices,3));canopyGeometry.computeVertexNormals();
  canopy.add(new THREE.Mesh(canopyGeometry,nylon));
  const shaftLength=canopy.position.y+.25;
  const stem=new THREE.Mesh(new THREE.CylinderGeometry(.013,.013,shaftLength,7),metal);stem.position.y=shaftLength/2;umbrella.add(stem);
  const cap=new THREE.Mesh(new THREE.SphereGeometry(.035,7,5),metal);cap.position.y=.26;canopy.add(cap);
  const gripMaterial=new THREE.MeshStandardMaterial({color:'#282d30',roughness:.9});
  const grip=new THREE.Mesh(new THREE.CylinderGeometry(.027,.032,.19,8),gripMaterial);grip.position.y=-.044;umbrella.add(grip);

  const electricGeometry=new THREE.BufferGeometry();
  const boltCount=15,boltSegments=7,arcs=new Float32Array(boltCount*boltSegments*6);
  electricGeometry.setAttribute('position',new THREE.BufferAttribute(arcs,3).setUsage(THREE.DynamicDrawUsage));
  const arcMaterial=new THREE.LineBasicMaterial({color:'#b3e4ff',transparent:true,opacity:.88,blending:THREE.AdditiveBlending,toneMapped:false,depthWrite:false});
  const electricLines=new THREE.LineSegments(electricGeometry,arcMaterial);
  electricLines.frustumCulled=false;scene.add(electricLines);

  const rainCount=620,rainData=new Float32Array(rainCount*6),rainGeometry=new THREE.BufferGeometry();
  rainGeometry.setAttribute('position',new THREE.BufferAttribute(rainData,3).setUsage(THREE.DynamicDrawUsage));
  const rainMaterial=new THREE.LineBasicMaterial({color:'#a2becc',transparent:true,opacity:.25,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
  const rain=new THREE.LineSegments(rainGeometry,rainMaterial);
  rain.frustumCulled=false;rain.renderOrder=3;scene.add(rain);
  const mistTexture=(()=>{
    const c=document.createElement('canvas');c.width=128;c.height=64;
    const p=c.getContext('2d');p.scale(2,1);const grad=p.createRadialGradient(32,32,1,32,32,32);
    grad.addColorStop(0,'#a5bbc25c');grad.addColorStop(.35,'#89a6af24');grad.addColorStop(1,'#798d9600');
    p.fillStyle=grad;p.fillRect(0,0,64,64);return new THREE.CanvasTexture(c);
  })();
  const mist=Array.from({length:5},()=>{
    const mat=new THREE.SpriteMaterial({map:mistTexture,color:'#7d9ba5',transparent:true,opacity:.25,depthWrite:false,toneMapped:false});
    const sprite=new THREE.Sprite(mat);sprite.scale.set(8,1.7,1);scene.add(sprite);return sprite;
  });
  const mistStages=new Set(['platform','cover','flood','street']);

  function overhead(){return route.state.stage==='rain'||route.state.stage==='chase';}
  function manualCamera(){return !overhead()&&route.state.stage!=='street';}
  function sampleCamera(dt){
    const a=route.player;
    const high=overhead();
    const cut=route.ending;
    const highGround=a.grounded?a.y:a.airFrom??a.y;
    let fov,mode,shot,rigFrame;
    if(cut){
      const glide=smooth(0,5,cut.elapsed);
      wantTarget.set(mix(a.x,90,glide),a.y+1.55,mix(a.z,-26.7,glide));
      wantPosition.set(mix(a.x-3.2,95.8,glide),a.y+mix(3.15,6.4,glide),a.z+mix(7.5,12.1,glide));
      fov=49;mode='cinematic';shot='rainy-exit';
    }else if(high){
      wantTarget.set(mix(a.x,103.1,.22),highGround+.14,mix(a.z,-29.5,.28));
      wantPosition.copy(wantTarget).add(project.set(0,15.25,.077));fov=45;mode='top-down';shot='overhead';
    }else{
      rigFrame=cameraRig.sample(a,dt);
      wantPosition.copy(rigFrame.position);wantTarget.copy(rigFrame.target);
      fov=rigFrame.fov;mode='third-person';shot='quarter';
    }
    const follow=ready&&!rigFrame?1-Math.exp(-9*dt):1;
    target.lerp(wantTarget,follow);position.lerp(wantPosition,follow);
    camera.fov=mix(camera.fov,fov,follow);camera.updateProjectionMatrix();
    camera.position.copy(position);camera.lookAt(target);camera.updateMatrixWorld();
    ready=true;frame={...rigFrame,mode,shot,
      x:position.x,y:position.y,z:position.z,fov:camera.fov,target:{x:target.x,y:target.y,z:target.z}};
  }
  function updateCamera(){
    const dt=route.time-previousTime;
    if(dt<=0)return;
    previousTime=route.time;sampleCamera(dt);
  }
  function update(dt,keys){
    route.update(dt,keys,manualCamera()?cameraRig.input(keys):null);
    updateCamera();
  }
  function cycleCamera(keys){
    const a=route.player;
    if(!manualCamera()||a.hp<=0||a.prying||!a.grounded)return null;
    const degrees=cameraRig.cycle(keys);
    if(degrees!==null)a.cameraQuarterTurn=cameraRig.quarterTurn;
    return degrees;
  }
  function updateLight(){
    const a=route.player,{stage}=route.state,blackout=route.blackout,outdoors=['rain','chase','street'].includes(stage);
    const lampsNear=geometry.lamps.filter(l=>l.parent.visible&&Math.abs(l.y-a.y)<6)
      .sort((aLamp,bLamp)=>Math.hypot(aLamp.x-a.x,aLamp.z-a.z)-Math.hypot(bLamp.x-a.x,bLamp.z-a.z));
    for(const [i,lamp] of lamps.entries()){
      const fixture=lampsNear[i];
      if(!fixture){lamp.intensity=0;continue;}
      const fading=fixture.dim?.24+.17*Math.max(0,Math.sin(route.time*21.4+fixture.x))+(Math.sin(route.time*5.11+fixture.x)>.96?.73:0):1;
      const falloff=1-smooth(6,12,Math.hypot(fixture.x-a.x,fixture.z-a.z));
      lamp.position.set(fixture.x,fixture.y,fixture.z);
      lamp.color.set(fixture.warm?warm:fixture.signal?'#a6d4af':cool);
      lamp.intensity=(fixture.signal?30:39)*fading*falloff*(1-blackout*.99);
    }
    scene.fog.color.set(outdoors?'#0d1822':'#080d11');scene.background.copy(scene.fog.color);
    scene.fog.density=outdoors?.043:.038;
    ambient.color.set(outdoors?night:cool);
    ambient.intensity=mix(outdoors?1.19:.78,.31,blackout);
    wash.intensity=mix(outdoors?1.16:.60,.25,blackout);edge.intensity=mix(outdoors?.95:.49,.33,blackout);
    const direction=student.facing,light=a.flashlightOn&&a.hp>0;
    torch.position.set(a.x+Math.sin(direction)*.35,a.y+(a.crouching?1.05:1.3),a.z+Math.cos(direction)*.35);
    torch.target.position.set(a.x+Math.sin(direction)*7,a.y+.48,a.z+Math.cos(direction)*7);
    torchFill.position.copy(torch.position);
    torch.intensity=light?62:0;torchFill.intensity=light?4:0;
  }
  function noise(value){const v=Math.sin(value*78.233+19.11)*43758.5453;return v-Math.floor(v);}
  function weather(){
    const a=route.player,{state,time}=route,stage=state.stage;
    rain.visible=['rain','chase','street'].includes(stage);
    if(rain.visible){
      rainMaterial.opacity=stage==='street'?.37:.29;
      for(let i=0;i<rainCount;i++){
        const pace=11.3+noise(i+667)*7.2,fall=((noise(i+222)*13-time*pace)%13+13)%13;
        const x=a.x+(noise(i+304)-.5)*30-fall*.16,z=a.z+(noise(i+901)-.5)*24-fall*.04;
        const y=a.y-2.9+fall,len=.18+noise(i+147)*.32,index=i*6;
        rainData[index]=x;rainData[index+1]=y;rainData[index+2]=z;
        rainData[index+3]=x+len*.17;rainData[index+4]=y-len;rainData[index+5]=z-len*.035;
      }
      rainGeometry.attributes.position.needsUpdate=true;
    }
    for(const [i,sprite] of mist.entries()){
      sprite.visible=mistStages.has(stage);
      if(sprite.visible){
        sprite.position.set(a.x+(i-2)*3.5+Math.sin(time*.35+i)*1.25,a.y+.23+(i%2)*.1,a.z-1.9+(i%3)*1.14);
        sprite.material.opacity=stage==='flood'?.34:.21;
      }
    }
    const pad=stage==='flood'&&a.surface==='block-4'&&!state.waterSpark;
    const electric=stage==='platform'?route.electricPhase():'quiet';
    electricLines.visible=pad||electric!=='quiet';
    if(!electricLines.visible){sparkLight.intensity=0;return;}
    const active=pad||electric==='active',x0=pad?BLOCKS[3].x:ELECTRIC.x,w=pad?BLOCKS[3].w:ELECTRIC.end-ELECTRIC.x;
    const y0=pad?UPPER:0.3,z0=pad?TRACK_Z:-8.08;
    const beat=Math.floor(time*36);
    arcMaterial.opacity=active?.82:.30;
    for(let i=0;i<boltCount;i++){
      const base=beat*59+i*18,x=x0+w*noise(i*7.5+beat*.52),z=z0+(noise(i*72.466+beat*.17)-.5)*(pad?2.3:6.3);
      const length=active?.36+noise(base+2)*1.45:.17+noise(base+1)*.4;
      let px=x,py=y0+.028,pz=z;
      for(let j=0;j<boltSegments;j++){
        const progress=(j+1)/boltSegments;
        const nx=x+(noise(base+j+1)-.5)*length*.64,ny=y0+length*Math.sin(progress*Math.PI*.96),nz=z+length*progress*.68;
        arcs.set([px,py,pz,nx,ny,nz],(i*boltSegments+j)*6);px=nx;py=ny;pz=nz;
      }
    }
    electricGeometry.attributes.position.needsUpdate=true;
    sparkLight.position.set(clamp(a.x,x0,x0+w),y0+.8,z0);
    sparkLight.intensity=active?17+Math.sin(time*85)*7:3.2;
  }
  function updateUmbrella(player,dt){
    const freeHand=player.hp>0&&!player.prying;
    const carrying=freeHand&&route.state.umbrella;
    umbrellaBlend=freeHand?THREE.MathUtils.damp(umbrellaBlend,carrying?1:0,20,dt):0;
    umbrella.visible=umbrellaBlend>.58;
    if(umbrellaBlend<.01)return;

    const upperArm=student.arms[0];
    const sway=Math.sin(player.gait*Math.PI*2)*student.walkBlend;
    upperArm.rotation.x=mix(upperArm.rotation.x,.12+sway*.045,umbrellaBlend);
    upperArm.rotation.z=mix(upperArm.rotation.z,.1,umbrellaBlend);
    umbrellaHand.rotation.x=mix(umbrellaHand.rotation.x,-1.67-sway*.025,umbrellaBlend);

    gripPoint.set(0,-.29,.015);
    umbrellaHand.localToWorld(gripPoint);
    student.rig.worldToLocal(gripPoint);
    umbrella.position.copy(gripPoint);
    // The hand holds the shaft in front of the torso. Lean the canopy back over the head.
    umbrella.rotation.set(-.28+sway*.025,0,-.15);
  }
  function render(fade=0){
    updateCamera();
    geometry.update(route,camera.position);weather();
    const a=route.player;
    animate(student,a,false,route);
    updateUmbrella(a,Math.max(0,route.time-poseTime));poseTime=route.time;
    wristTorch.visible=a.flashlightOn&&a.hp>0;
    if(wristTorch.visible){
      shadowPoint.set(0,-.29,.1);student.elbows[0].localToWorld(shadowPoint);student.rig.worldToLocal(shadowPoint);
      wristTorch.position.copy(shadowPoint);
    }
    heldCrowbar.visible=a.prying&&route.state.stage!=='chase';
    if(heldCrowbar.visible){
      shadowPoint.set(0,-.29,.04);student.elbows[1].localToWorld(shadowPoint);student.rig.worldToLocal(shadowPoint);
      heldCrowbar.position.copy(shadowPoint);
    }
    for(const models of Object.values(enemies))for(const m of models)m.root.visible=m.shadow.visible=false;
    for(const z of route.zombies){
      if(Math.abs(z.y-a.y)>4.8||Math.hypot(z.x-a.x,z.z-a.z)>22)continue;
      animate(enemies[z.type][z.id],z,true,route);
    }
    updateLight();
    renderer.toneMappingExposure=route.state.stage==='street'?1.15:1.19;
    renderer.render(scene,camera);
    const blackout=route.blackout,closing=route.state.phase==='blackout'&&route.state.stage==='train';
    const alpha=(1-clamp(fade))*(1-blackout*(closing?.98:.57));
    canvas.style.filter=alpha<.999?'brightness('+alpha.toFixed(3)+')':'';
  }
  function waypoint(){
    const p=route.waypoint();
    if(!p||!frame||route.player.hp<=0)return null;
    const view=canvas.getBoundingClientRect(),cx=view.left+view.width/2,cy=view.top+view.height/2;
    if(view.width===0||view.height===0)return null;
    project.set(p.x,p.y+.4,p.z).applyMatrix4(camera.matrixWorldInverse);
    const behind=project.z>=-camera.near;
    if(behind){project.y=Math.min(-.2,project.y);project.multiplyScalar(3);}
    else project.applyMatrix4(camera.projectionMatrix);
    const dx=project.x*view.width/2,dy=-project.y*view.height/2;
    const ratio=Math.min(1,Math.max(0,view.width/2-74)/Math.max(1,Math.abs(dx)),Math.max(0,view.height/2-55)/Math.max(1,Math.abs(dy)));
    const edge=behind||ratio<1;
    return {label:p.label,meters:Math.hypot(route.player.x-p.x,route.player.z-p.z),x:cx+dx*ratio,y:cy+dy*ratio-(edge?0:35),angle:edge?Math.atan2(dy,dx)*180/Math.PI:90,edge};
  }
  function resetView(){
    previousTime=poseTime=route.time;ready=false;umbrellaBlend=route.state.umbrella?1:0;
    umbrella.visible=false;
    cameraRig.reset(route.player);sampleCamera(0);
  }
  function snapshot(){
    const gripError=umbrella.visible?
      umbrellaHand.localToWorld(gripPoint.set(0,-.29,.015)).distanceTo(umbrella.getWorldPosition(gripPosition)):null;
    return {renderer:'3d',perspective:'third',time:route.time,player:{...route.player},zombies:route.zombies.map(z=>({...z})),
      route:{...route.state,blackout:route.blackout,timer:route.timer,concealed:route.hidden(),missing:[...route.missing]},
      umbrellaPose:{visible:umbrella.visible,gripError},
      firstPerson:{avatarVisible:student.root.visible,viewModel:false},camera:frame,objective:route.objective,interactionHint:route.interactionHint,
      checkpoint:route.checkpoint,ending:route.ending,death:route.death,chasing:route.threat>.65,
      rendering:{width,height,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,passes:1}};
  }
  resetView();
  return {
    stationRoute:true,perspective:'third',render,snapshot,
    reset(){route.reset();resetView();},respawn(){const saved=route.respawn();resetView();return saved;},
    update,events:route.drainEvents,advanceDeath:route.advanceDeath,
    toggleCrouch:route.toggleCrouch,toggleFlashlight:route.toggleFlashlight,toggleUmbrella:route.toggleUmbrella,jump:route.jump,interact:route.interact,
    cycleCamera,get manualCamera(){return manualCamera();},cancelTool:()=>{},attack:()=>false,
    get player(){return route.player;},get objective(){return route.objective;},
    get interactionHint(){return route.interactionHint;},get checkpoint(){return route.checkpoint;},
    get ending(){return route.ending;},get death(){return route.death;},get switchWaypoint(){return waypoint();},
    get area(){return route.area;},get timer(){return route.timer;},get umbrella(){return route.state.umbrella;},
    get rainAmount(){
      const {stage,umbrella}=route.state;
      return stage==='street'?.095:stage==='rain'||stage==='chase'?umbrella?.042:.069:0;
    },
    get hasUmbrella(){return route.state.hasUmbrella;},get jumpSection(){return ['flood','rain','chase'].includes(route.state.stage);},
    get chasing(){return route.threat>.65;},get threat(){return route.threat;},
    setVisible(value){
      canvas.classList.toggle('hidden',!value);document.getElementById('screen').classList.toggle('hidden',value);
      if(value){if(canvas.width!==width)renderer.setSize(width,height,false);fit();}
    },
  };
}
