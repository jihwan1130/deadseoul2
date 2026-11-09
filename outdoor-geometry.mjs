import {OUTDOOR_Y as Y} from './station-ending.mjs';

// Authored scenery only: no colliders, actors, spawners, or interactable points.
export function buildOutdoor({THREE,scene}){
  const root=new THREE.Group();root.name='daylight-city-backdrop';scene.add(root);root.visible=false;
  const cube=new THREE.BoxGeometry(1,1,1),batches=new Map(),dummy=new THREE.Object3D();
  const mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.88,...extra});
  const stone=mat('#c4c2b7'),paving=mat('#bcafa0'),curb=mat('#d6d1c3'),road=mat('#555c61'),steel=mat('#3b5158',{metalness:.55}),
    glass=mat('#b2d8da',{transparent:true,opacity:.24,depthWrite:false,metalness:.3,roughness:.2}),yellow=mat('#e5bd45'),white=mat('#e2e3da'),
    trunk=mat('#746650'),leaves=[mat('#6b8553'),mat('#83965d'),mat('#576f4d')],windowMat=mat('#779aa6',{metalness:.35,roughness:.4});
  function box(w,h,d,x,y,z,m){
    if(!batches.has(m))batches.set(m,[]);
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(0,0,0);dummy.updateMatrix();batches.get(m).push(dummy.matrix.clone());
  }
  // Ground surrounds a real open stairwell. The city extends past the camera's
  // farthest authored view; there is no floating-pad edge in the ending shot.
  box(190,.22,400,-115,Y-.13,15,stone);box(191,.22,400,84.5,Y-.13,15,stone);
  box(9,.22,180,-15.5,Y-.13,-116.1,stone);box(9,.22,210,-15.5,Y-.13,89.9,stone);
  // Keep the stairwell closed underneath when the underground scene is culled.
  box(9,.24,3,-15.5,Y-.11,-16.6,stone);
  for(let i=0;i<32;i++){
    const h=(i+1)/8;box(8.2,h,8/32,-15.5,4.3+h/2+.01,-26.1+(i+.5)/4,stone);
  }
  box(9,.24,3,-15.5,4.19,-27.6,stone);box(9,4.3,.2,-15.5,6.15,-28.9,stone);
  box(360,.08,23,0,Y+.01,0,paving);box(360,.2,.4,0,Y+.02,11.6,curb);
  box(360,.05,27,0,Y-.08,25.4,road);box(360,.2,.4,0,Y+.02,39.2,curb);
  box(360,.08,12,0,Y+.01,45.4,paving);
  for(let x=-170;x<180;x+=8){box(3.8,.025,.14,x,Y-.035,25.4,white);box(3.8,.025,.14,x,Y-.035,32,white);}
  box(360,.025,.12,0,Y-.03,18.7,yellow);box(360,.025,.12,0,Y-.03,19,yellow);
  // Filtered tile joints avoid subpixel geometry flicker in the moving shot.
  const tile=document.createElement('canvas');tile.width=tile.height=128;const tilePaint=tile.getContext('2d');
  tilePaint.fillStyle='#bcafa0';tilePaint.fillRect(0,0,128,128);tilePaint.fillStyle='#a69b8d';tilePaint.fillRect(0,0,128,2);tilePaint.fillRect(0,0,2,128);
  const tileTexture=new THREE.CanvasTexture(tile);tileTexture.colorSpace=THREE.SRGBColorSpace;tileTexture.wrapS=tileTexture.wrapT=THREE.RepeatWrapping;tileTexture.repeat.set(120,8);tileTexture.anisotropy=8;
  paving.color.set('#ffffff');paving.map=tileTexture;
  box(.65,.025,9,-15.5,Y+.08,-10.3,yellow);box(140,.025,.65,15,Y+.08,-5.2,yellow);
  const tactileRib=mat('#b69b3e');
  for(let i=0;i<5;i++)box(.045,.035,8.8,-15.76+i*.13,Y+.1,-10.3,tactileRib);
  // Stone stairwell cheeks, glass shelter, steel roof ribs and guard rails.
  for(const x of [-20,-11]){
    box(.36,1.15,11,x,Y+.57,-20.6,stone);
    box(.1,1.05,10.8,x,Y+1.65,-20.6,glass);
    for(let z=-25.8;z<-14.8;z+=2.1)box(.12,3.9,.12,x,Y+1.95,z,steel);
    box(.15,.12,11.3,x,Y+3.95,-20.6,steel);
    box(.12,.12,11.3,x,Y+2.2,-20.6,steel);
  }
  box(9.4,.1,11.4,-15.5,Y+3.95,-20.6,glass);
  for(let z=-25.8;z<-14.6;z+=1.5)box(9.3,.1,.12,-15.5,Y+4,z,steel);
  for(const x of [-19.6,-11.4]){box(.65,2.3,.65,x,Y+1.15,-14.7,stone);box(.82,.12,.82,x,Y+2.33,-14.7,curb);}
  box(9.5,.5,.32,-15.5,Y+3.72,-14.8,steel);
  // Exit pylon; text is an actual high-resolution texture, not an external image.
  box(.65,4.8,.65,-9.3,Y+2.4,-10,steel);
  const c=document.createElement('canvas');c.width=256;c.height=1024;const p=c.getContext('2d');
  p.fillStyle='#233943';p.fillRect(0,0,256,1024);p.textAlign='center';p.fillStyle='#f5d15d';p.font='bold 160px sans-serif';p.fillText('1',128,180);
  p.fillStyle='#ffffff';p.font='bold 80px "Malgun Gothic",sans-serif';['서','울','역'].forEach((s,i)=>p.fillText(s,128,360+i*115));
  p.font='36px sans-serif';p.fillText('EXIT',128,850);p.fillText('출구',128,920);
  const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=8;
  const label=new THREE.Mesh(new THREE.PlaneGeometry(.6,2.4),new THREE.MeshBasicMaterial({map:texture}));label.position.set(-9.3,Y+3,-9.665);root.add(label);
  // Near street furniture anchors the scale and hides transitions to scenery.
  for(let x=-65;x<90;x+=15){
    box(1.9,.35,1.9,x,Y+.18,7.6,stone);box(.27,4.9,.27,x,Y+2.5,7.6,trunk);
    for(let j=0;j<5;j++){
      const foliage=new THREE.Mesh(new THREE.IcosahedronGeometry(1,1),leaves[j%3]);
      foliage.position.set(x+Math.sin(j*2.4)*1.3,Y+5.2+(j%2)*.7,7.6+Math.cos(j*2.4));foliage.scale.set(2.3,2,2.2);root.add(foliage);
    }
    box(.13,7,.13,x+6,Y+3.5,9,steel);box(1.7,.14,.45,x+5.3,Y+7,9,steel);
  }
  // Parked vehicles, deliberately empty. A road and opposite shopfronts continue
  // laterally beyond frame instead of being a flat wall directly behind the exit.
  const paints=['#d9deda','#b9c4c9','#466779','#e1dac3','#626a70'].map(c=>mat(c,{metalness:.4,roughness:.48}));
  const tire=mat('#2c3236');
  for(let i=0;i<16;i++){
    const x=-110+i*15,z=i%2?34.6:15.1,m=paints[i%paints.length];
    box(4.6,.8,1.9,x,Y+.52,z,m);box(2.6,.75,1.7,x-.25,Y+1.2,z,windowMat);box(2.8,.12,1.8,x-.25,Y+1.6,z,m);
    for(const sx of [-1.4,1.4])for(const sz of [-.9,.9])box(.7,.65,.3,x+sx,Y+.32,z+sz,tire);
    box(.12,.22,1.35,x+2.32,Y+.65,z,white);
  }
  const facades=['#d9d0bb','#c2c7c6','#c1b6a3','#a9bcc2','#c6b9b0'].map(c=>mat(c));
  for(let i=0;i<18;i++){
    const x=-150+i*18,h=9+(i*7%5)*4,z=61+(i%3)*4,m=facades[i%5];
    box(16,h,13,x,Y+h/2,z,m);box(16.4,.35,13.4,x,Y+h+.1,z,curb);
    box(14,2.5,.08,x,Y+1.6,z-6.55,windowMat);box(15,.6,.5,x,Y+3.2,z-6.8,paints[(i+2)%5]);
    for(let y=5;y<h-1;y+=3)for(let wx=-5;wx<=5;wx+=3)box(1.6,1.65,.08,x+wx,Y+y,z-6.55,windowMat);
  }
  // The reverse angle also has a populated near background behind the exit.
  for(let i=0;i<14;i++){
    const x=-120+i*18,h=8+(i*3%5)*3,z=-54-(i%3)*4;
    box(16,h,12,x,Y+h/2,z,facades[(i+2)%5]);box(16.4,.3,12.3,x,Y+h,z,curb);
    box(14,2.4,.09,x,Y+1.5,z+6.06,windowMat);box(15,.65,.5,x,Y+3,z+6.2,paints[i%5]);
    for(let y=5;y<h-1;y+=3)for(let wx=-5;wx<=5;wx+=3)box(1.7,1.7,.08,x+wx,Y+y,z+6.06,windowMat);
  }
  // Softer, pale silhouettes create depth at the horizon in every camera direction.
  // Three small street wings frame the ending's real, open alley passages.
  for(const [x,z,w,h] of [[0,-23,8,8.5],[14,-25,8,10.5],[32,-23,10,9]]){
    box(w,h,12,x,Y+h/2,z,facades[Math.floor(x/10)%5]);box(w+.25,.25,12.25,x,Y+h,z,curb);
    box(w-.8,2.3,.12,x,Y+1.4,z+6.08,windowMat);box(w+.2,.45,1.1,x,Y+2.9,z+6.4,steel);
    for(let y=4.6;y<h-1;y+=2.7)for(let wx=-w/2+1.3;wx<w/2;wx+=2.5)box(1.3,1.5,.1,x+wx,Y+y,z+6.07,windowMat);
  }
  const alley=mat('#56605b'),rubbish=mat('#4c5e50');
  for(const [x,w,z] of [[7,6,-24],[22.5,9,-24],[-7.5,6.5,-22]]){
    box(w,.025,14,x,Y+.015,z,alley);
    box(.75,.9,.8,x-w/2+.6,Y+.45,z+2,rubbish);box(.8,.08,.9,x-w/2+.6,Y+.94,z+2,steel);
  }
  const distant=[mat('#b8cbd1'),mat('#a6bfc9'),mat('#ccd5d3')];
  for(let i=0;i<40;i++){
    const a=i*Math.PI/20,r=145+(i%3)*18,h=15+(i*13%31);
    box(12+(i%4)*3,h,13,Math.sin(a)*r,Y+h/2,Math.cos(a)*r,distant[i%3]);
  }
  for(const [m,matrices] of batches){
    const mesh=new THREE.InstancedMesh(cube,m,matrices.length);matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));mesh.receiveShadow=true;root.add(mesh);
  }
  const sun=new THREE.DirectionalLight('#fff4d7',2.4);sun.position.set(-35,70,25);sun.target.position.set(-10,Y,-8);sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-35,right:35,top:35,bottom:-35,near:1,far:130});sun.shadow.normalBias=.06;
  scene.add(sun,sun.target);sun.visible=false;
  const sky=new THREE.Color('#a4cde2');
  return {root,sun,sky,stats:{layers:4,buildings:75,vehicles:16,interactive:false},setVisible(value){root.visible=sun.visible=value;}};
}
