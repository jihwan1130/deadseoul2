import {B1_PUBLIC,B1_PAID,B1_WEST,STATION_CORE,TICKET_GATE,EXIT_ONE,EXIT_BRANCHES,EXIT_LANDINGS,SHOPS,shopFrontZ,EXPANSION_SOLIDS} from './station-expansion.mjs';

export function buildExpansionArchitecture({THREE,root,box,material,tiledMaterial,mountSign,occluders}){
  const steel=material('#8e9a98',{metalness:.55,roughness:.45}),dark=material('#25373c'),black=material('#131c20');
  const stone=material('#a4aea6'),low=material('#556966'),yellow=material('#b8a35b');
  const glass=material('#88b9bd',{transparent:true,opacity:.3,metalness:.12,roughness:.22,depthWrite:false});
  function group(dynamic=false){const g=new THREE.Group();root.add(g);occluders.push({group:g,dynamic});return g;}
  function floor(f){box(root,f.w,.3,f.d,f.x+f.w/2,f.y-.15,f.z+f.d/2,tiledMaterial('floor',f.w,f.d));}
  function label(text,x,y,z,w=4,yaw=0,color){
    const face=mountSign(text,x,y,z,w,.4,color),g=face.parent;
    if(yaw){const c=Math.cos(yaw),s=Math.sin(yaw);g.rotation.y=yaw;g.position.set(x-c*x-s*z,0,z+s*x-c*z);}
    return face;
  }
  function roof(x,y,z,w,d,rotation=0,axis='x'){
    const g=group(),n=box(g,w,.12,d,x,y,z,stone);n.rotation[axis]=rotation;n.userData.architectureRoof=true;
  }
  for(const f of [B1_PUBLIC,B1_PAID,B1_WEST,...EXIT_LANDINGS])floor(f);
  // Unwalkable structural core matches the yellow rectangle of the user drawing.
  const core=group();box(core,STATION_CORE.w,3.9,STATION_CORE.d,9.5,6.25,-30.1,low);
  box(core,STATION_CORE.w,.08,STATION_CORE.d,9.5,8.23,-30.1,steel);
  for(const w of EXPANSION_SOLIDS.filter(s=>s.id.startsWith('b1-'))){
    const g=group();box(g,w.w,1.2,w.d,w.x,4.9,w.z,low);box(g,w.w,2.5,w.d,w.x,6.75,w.z,stone);
  }
  for(let x=-16;x<44.4;x+=8)roof(x,8.05,-42.1,Math.min(8,44.4-(x-4)),16);
  roof(37.2,8.05,-30.1,14.4,8);roof(-15.5,8.05,-30.1,9,8);
  for(const s of SHOPS){
    const g=group(),front=shopFrontZ(s),back=s.front===1?s.z:s.z+s.d;
    box(root,s.w-.2,.025,s.d-.2,s.x+s.w/2,4.32,s.z+s.d/2,material(s.color));
    for(const x of [s.x,s.x+s.w])box(g,.15,3.5,s.d,x,6.05,s.z+s.d/2,stone);
    box(g,s.w,3.5,.15,s.x+s.w/2,6.05,back,low);
    for(const [a,b] of [[s.x,s.doorX-1],[s.doorX+1,s.x+s.w]]){
      box(g,b-a,2.6,.045,(a+b)/2,5.85,front,glass);
      box(g,b-a,.25,.12,(a+b)/2,4.45,front,steel);
      box(g,b-a,.15,.13,(a+b)/2,7.2,front,steel);
      for(let x=a;x<=b+.001;x+=1.4)box(g,.055,2.85,.1,x,5.85,front,steel);
      box(g,.065,2.85,.1,b,5.85,front,steel);
    }
    label(s.name,s.x+s.w/2,7.55,front+s.front*.1,Math.min(s.w-1,6),s.front===1?0:Math.PI,'#ded8b3');
    // Distinct, small game-native display props rather than pasted pictures.
    const px=s.x+s.w*.73,pz=s.front===1?s.z+.7:s.z+s.d-.7;
    if(s.id==='bakery')for(let i=0;i<6;i++){
      box(root,.3,.14,.24,px-.6+(i%3)*.48,5.32,pz+(Math.floor(i/3)-.5)*.25,material('#ad7e43'));
      box(root,.21,.025,.12,px-.6+(i%3)*.48,5.4,pz+(Math.floor(i/3)-.5)*.25,material('#caa66b'));
    }
    if(s.id==='pharmacy'){
      box(g,.9,.2,.08,s.x+s.w/2,6.3,back-.13,material('#914b46'));
      box(g,.2,.9,.09,s.x+s.w/2,6.3,back-.14,material('#914b46'));
    }
    if(s.id==='cafe')for(const dx of [-.5,0,.5]){
      box(root,.2,.28,.2,px+dx,5.4,pz,material('#d2c7ad'));box(root,.23,.03,.23,px+dx,5.55,pz,black);
    }
  }
  // Security bank: closed test lanes and one card-controlled, physically blocked passage.
  for(const w of EXPANSION_SOLIDS.filter(s=>s.id==='ticket-bank')){
    const g=group();box(g,w.w,1.5,.12,w.x,5.05,w.z,glass);box(g,w.w,.16,.55,w.x,4.5,w.z,steel);
    for(let x=w.x-w.w/2+.5;x<w.x+w.w/2;x+=2.4)box(g,.6,1.1,.9,x,4.85,w.z,steel);
  }
  const ticket=group(true),ticketPanels=[];
  for(const side of [-1,1]){
    const panel=new THREE.Group();ticket.add(panel);box(panel,.87,1.45,.08,TICKET_GATE.x+side*.445,5.05,TICKET_GATE.z,glass);
    box(panel,.87,.07,.12,TICKET_GATE.x+side*.445,5.8,TICKET_GATE.z,steel);ticketPanels.push({panel,side});
  }
  const reader=group();box(reader,.5,1.05,.7,TICKET_GATE.readerX,4.825,TICKET_GATE.readerZ,steel);
  box(reader,.34,.06,.4,TICKET_GATE.readerX,5.38,TICKET_GATE.readerZ,black);
  const lampMaterial=material('#b25a4c',{emissive:'#a53f30',emissiveIntensity:.8}).clone();
  const lamp=box(reader,.23,.035,.12,TICKET_GATE.readerX,5.43,TICKET_GATE.readerZ+.13,lampMaterial);lamp.userData.fade=true;
  label('교통카드 태그 · E',41.2,6.4,-33.9,4.4);
  label('B1 상가 ←  /  1번 출구',36.4,7.5,-35.3,6,Math.PI,'#c7dcad');
  label('1번 출구 ↓',-15.5,7.2,-27.2,4.5,Math.PI,'#c7dcad');
  label('2번 출구 ←',-19.4,7.3,-46.1,4,Math.PI/2,'#c7dcad');
  label('3번 출구 ↑',40.4,7.3,-49.2,4.7,0,'#c7dcad');
  // Three physical stair branches; all treads are fixed.
  for(const f of EXIT_BRANCHES){
    const alongX=f.riseAxis.startsWith('x'),run=alongX?f.w:f.d,count=32;
    for(let i=0;i<count;i++){
      const t=(i+.5)/count,h=(i+1)/count*f.rise;
      const x=alongX?f.x+f.w*(1-t):f.x+f.w/2,z=alongX?f.z+f.d/2:f.riseAxis==='z+'?f.z+f.d*t:f.z+f.d*(1-t);
      box(root,alongX?run/count:f.w,h,alongX?f.d:run/count,x,f.y+h/2,z,steel);
      box(root,alongX?.035:f.w,.02,alongX?f.d:.035,x,f.y+h+.012,z,yellow);
    }
    const angle=Math.atan(f.rise/run),length=Math.hypot(run,f.rise),sign=f.riseAxis==='z+'?-1:1;
    for(const side of [-1,1]){
      const g=group(),x=alongX?f.x+f.w/2:f.x+f.w/2+side*(f.w/2+.2),z=alongX?f.z+f.d/2+side*(f.d/2+.1):f.z+f.d/2;
      const plate=box(g,alongX?length:.18,.75,alongX?.18:length,x,f.y+f.rise/2+.4,z,glass);
      const hand=box(g,alongX?length:.23,.09,alongX?.23:length,x,f.y+f.rise/2+.95,z,black);
      plate.rotation[alongX?'z':'x']=hand.rotation[alongX?'z':'x']=alongX?-angle:sign*angle;
    }
    roof(f.x+f.w/2,f.y+f.rise/2+3.7,f.z+f.d/2,alongX?length:f.w,alongX?f.d:length,alongX?-angle:sign*angle,alongX?'z':'x');
  }
  for(const f of EXIT_LANDINGS.filter(f=>f.id!=='exit-outside'))roof(f.x+f.w/2,f.y+3.7,f.z+f.d/2,f.w,f.d);
  for(const w of EXPANSION_SOLIDS.filter(s=>['exit-one-landing-rail','exit-one-frame','outside-edge'].includes(s.id))){
    const g=group(),h=w.id==='exit-one-frame'?3.6:1;
    box(g,w.w,h,w.d,w.x,w.bottom+h/2,w.z,w.id==='exit-one-frame'?stone:steel);
  }
  const final=group(true),exitPanels=[];
  for(const side of [-1,1]){const panel=new THREE.Group();final.add(panel);box(panel,1.36,3,.14,EXIT_ONE.x+side*.7,9.8,EXIT_ONE.z,steel);
    box(panel,.65,.85,.03,EXIT_ONE.x+side*.7,10.15,EXIT_ONE.z-.09,black);exitPanels.push({panel,side});}
  label('1번 출구 · 지상 / E',-15.5,11.65,-15.25,6,Math.PI,'#c7dcad');
  const rubbleNodes=[];
  for(const w of EXPANSION_SOLIDS.filter(s=>['exit-two-cap','exit-three-cap'].includes(s.id))){
    const g=group();box(g,w.w,3.2,w.d,w.x,8.9,w.z,steel);
  }
  label('2번 출구 봉쇄',-28.85,10.6,-46.1,4.7,Math.PI/2,'#d5bb7b');
  label('3번 출구 봉쇄',40.4,10.6,-58.95,5,0,'#d5bb7b');
  for(let i=0;i<4;i++){
    const a=box(root,.45,.5+i*.15,.7,-29.65-i*.25,7.6+i*.1,-47.5+i*.8,material('#746d5c'));a.userData.fade=true;rubbleNodes.push(a);
    const b=box(root,.7,.5+i*.15,.45,37.5+i*1.5,7.6+i*.1,-59.7-i*.25,material('#746d5c'));b.userData.fade=true;rubbleNodes.push(b);
  }
  return{ticketPanels,exitPanels,lampMaterial,rubbleNodes};
}
