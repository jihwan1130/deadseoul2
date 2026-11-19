import {PLATFORM,LOWER_LANDING,UPPER_LANDING,ESCALATORS,SCREEN_SEGMENTS,SCREEN_Z,EXIT_DEBRIS,ESCALATOR_BELT_SPEED} from './station-layout.mjs';

export function buildStationArchitecture({THREE,root,box,material,tiledMaterial,mountSign,occluders,VENDING,wallGaps=[]}){
  const metal=material('#87918f',{metalness:.55,roughness:.5}),edge=material('#34434b'),black=material('#111b20');
  const upper=material('#a4ada6'),lower=material('#526265'),yellow=material('#b5a15b');
  const glass=material('#769da0',{transparent:true,opacity:.34,metalness:.12,roughness:.32,depthWrite:false});
  function group(dynamic=false){const g=new THREE.Group();root.add(g);occluders.push({group:g,dynamic});return g;}
  const floor=f=>box(root,f.w,.3,f.d,f.x+f.w/2,f.y-.15,f.z+f.d/2,tiledMaterial('floor',f.w,f.d));
  for(const f of [PLATFORM,LOWER_LANDING,UPPER_LANDING])floor(f);
  const wallEdges=[-24,...wallGaps.flatMap(gap=>[gap.x-gap.w/2,gap.x+gap.w/2]),36.4];
  const wallRuns=wallEdges.flatMap((x,i)=>i%2?[]:[[x,wallEdges[i+1]]]);
  for(const [a,b] of [...wallRuns,[44.4,52]]){
    const g=group(),x=(a+b)/2;
    box(g,b-a,1.2,.22,x,.9,-12.1,lower);
    box(g,b-a,2.45,.22,x,2.725,-12.1,upper);
    box(g,b-a,.1,.3,x,1.52,-12.07,metal);
    box(g,b-a,.1,.28,x,.4,-11.98,edge);
  }
  for(const x of [-24,52]){const g=group();box(g,.22,3.7,8.3,x,2.15,-7.95,lower);}
  // Ceiling panels remain real geometry and only cut away where the lens crosses them.
  for(let x=-20;x<52;x+=8){const g=group();box(g,7.96,.12,8.3,x,4.08,-7.95,tiledMaterial('steel',4,4));}
  for(const [a,b] of SCREEN_SEGMENTS){
    const g=group();box(g,b-a,.15,.19,(a+b)/2,.4,SCREEN_Z,edge);
    box(g,b-a,.23,.22,(a+b)/2,3.08,SCREEN_Z,edge);
    for(let x=a;x<b;){const end=Math.min(x+1.6,b);
      box(g,end-x,2.45,.045,(x+end)/2,1.75,SCREEN_Z,glass);
      box(g,.07,2.85,.16,x,1.75,SCREEN_Z,metal);x=end;
    }
    box(g,.07,2.85,.16,b,1.75,SCREEN_Z,metal);
    box(g,b-a,.045,.12,(a+b)/2,1.3,SCREEN_Z,metal);
  }
  // Raised tactile marks never become a physical barrier at the open exit.
  box(root,75,.025,.3,14,.326,-4.42,yellow);
  for(let x=-23.3;x<51.5;x+=.35)for(const z of [-4.48,-4.35])box(root,.065,.02,.05,x,.35,z,yellow);
  // A sliding screen gate is coupled to the existing third carriage door.
  const gate=group(true);gate.position.x=12;
  for(const dx of [-1.02,1.02])box(gate,.1,2.9,.22,dx,1.75,SCREEN_Z,metal);
  box(gate,2.1,.25,.24,0,3.15,SCREEN_Z,edge);
  const gatePanels=[];
  for(const side of [-1,1]){
    const panel=new THREE.Group();gate.add(panel);
    box(panel,.91,2.6,.045,side*.475,1.75,SCREEN_Z,glass);
    for(const dx of [-.44,.44])box(panel,.055,2.65,.12,side*.475+dx,1.75,SCREEN_Z,metal);
    box(panel,.94,.08,.14,side*.475,1.3,SCREEN_Z,yellow);
    gatePanels.push({panel,side});
  }
  // Blocked exit rubble is in the external, unsupported doorway recess only.
  const rubbleNodes=[];
  for(const p of EXIT_DEBRIS){
    const mesh=box(root,p.w,p.h,p.d,p.x,p.y+p.h/2,p.z,material('#746d5c'));
    mesh.rotation.z=p.roll;mesh.userData.fade=true;mesh.userData.externalDebris=true;rubbleNodes.push(mesh);
  }
  // Utility door details supplement the active wall-mounted supply objects.
  for(const x of [-22.7,37.7]){
    if(x>36.4)continue;
    const g=group();box(g,1.2,2.25,.12,x,1.425,-11.94,metal);box(g,.055,.18,.08,x+.42,1.3,-11.82,edge);
  }
  const machine=group();
  box(machine,1.1,2,.85,VENDING.x,1.3,VENDING.z,material('#763e3b'));
  box(machine,.82,1.16,.03,VENDING.x,1.6,VENDING.z+.445,black);
  for(let row=0;row<3;row++)for(let col=0;col<4;col++)box(machine,.13,.22,.04,VENDING.x-.3+col*.2,1.25+row*.3,VENDING.z+.48,[upper,metal,yellow][(row+col)%3]);
  box(machine,.6,.18,.035,VENDING.x,.73,VENDING.z+.48,edge);
  mountSign('음료',VENDING.x,2.4,VENDING.z+.49,.8,.24);
  mountSign('서울 · SEOUL  /  에스컬레이터 →',20,3.3,-11.9,6,.42);
  mountSign('좌측 하행 / 우측 상행 · 운행 중',40.4,3.25,-12.16,6.5,.4);
  mountSign('B1 개찰구 ↑',40.4,6.15,-26.05,5,.48,'#c7dcad');
  for(const lane of ESCALATORS.lanes){
    for(let i=0;i<32;i++){
      const run=ESCALATORS.d/32,h=(i+1)*ESCALATORS.rise/32;
      const z=-15.1-(i+.5)*run,top=.3+h;
      box(root,lane.w,h,run,lane.centerX,.3+h/2,z,metal);
      box(root,lane.w,.018,.035,lane.centerX,top+.012,z+run*.43,yellow);
      for(let j=0;j<7;j++)box(root,.018,.012,run*.86,lane.x+.2+j*.43,top+.01,z,edge);
    }
    mountSign(lane.sign+' · 운행 중',lane.centerX,1.15,-13.5,1.6,.27);
  }
  const angle=Math.atan(.5),runLength=Math.hypot(8,4);
  for(const rail of ESCALATORS.rails){
    const g=group();
    const plate=box(g,rail.w,.75,runLength,rail.x,2.82,-19.1,glass);plate.rotation.x=angle;
    const hand=box(g,rail.w+.05,.1,runLength+.25,rail.x,3.32,-19.1,black);hand.rotation.x=angle;
    const base=box(g,rail.w,.2,runLength,rail.x,2.45,-19.1,metal);base.rotation.x=angle;
    for(const [y,z] of [[.3,-14.6],[4.3,-23.6]]){
      box(g,rail.w,.85,1,rail.x,y+.425,z,metal);box(g,rail.w+.06,.1,1.2,rail.x,y+.9,z,black);
    }
  }
  for(const x of [36.5,44.3])for(const f of [LOWER_LANDING,UPPER_LANDING]){
    const g=group();box(g,.14,.9,f.d,x,f.y+.45,f.z+f.d/2,metal);
    box(g,.19,.1,f.d,x,f.y+.95,f.z+f.d/2,black);
  }
  // A ceiling over the rising connector, also using local cutaway groups.
  for(const [y,z,d] of [[4.05,-13.6,3],[8.05,-24.6,3]]){const g=group();box(g,8,.12,d,40.4,y,z,upper);}
  const roof=group(),roofSlope=box(roof,8,.12,runLength,40.4,6.05,-19.1,upper);roofSlope.rotation.x=angle;
  // Moving step-edge strips communicate belt direction without adding colliders.
  const movingEdges=ESCALATORS.lanes.map(lane=>{
    const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(lane.w,.025,.045),yellow,24);
    mesh.userData.fade=true;root.add(mesh);return{mesh,lane};
  });
  const transform=new THREE.Matrix4();
  function animateEscalators(time){
    for(const {mesh,lane} of movingEdges)for(let i=0;i<24;i++){
      const direction=lane.id==='escalator-down'?-1:1,t=((i/24+direction*time*ESCALATOR_BELT_SPEED/ESCALATORS.d)%1+1)%1;
      transform.makeTranslation(lane.centerX,.34+t*4,-15.1-t*8);mesh.setMatrixAt(i,transform);mesh.instanceMatrix.needsUpdate=true;
    }
  }
  animateEscalators(0);return{gatePanels,rubbleNodes,animateEscalators};
}
