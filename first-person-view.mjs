// Camera-space hands and the same equipment meshes used by the world avatar.
export function createFirstPersonView({THREE,flashlight,crowbar,spear}){
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(70,16/9,.02,6),root=new THREE.Group();scene.add(root);
  const ambient=new THREE.HemisphereLight('#e3ece2','#5b605c',1.4),key=new THREE.DirectionalLight('#f0e8d0',1.8);key.position.set(-1,2,3);scene.add(ambient,key);
  const clone=source=>{
    const object=source.clone(true);object.position.set(0,0,0);object.rotation.set(0,0,0);object.quaternion.identity();
    const materials=new Map();object.traverse(n=>{if(!n.isMesh)return;
      if(!materials.has(n.material)){const m=n.material.clone();m.onBeforeCompile=()=>{};m.customProgramCacheKey=()=> 'first-person-equipment';m.needsUpdate=true;materials.set(n.material,m);}
      n.material=materials.get(n.material);n.castShadow=n.receiveShadow=false;
    });root.add(object);return object;
  };
  const torch=clone(flashlight),bar=clone(crowbar),point=clone(spear);
  const lensMaterials=[];torch.traverse(n=>{if(n.isMesh&&n.material.emissiveIntensity>2)lensMaterials.push(n.material);});
  const hands=[];
  for(const side of [-1,1]){
    const hand=new THREE.Group();root.add(hand);hands.push(hand);
    const skin=new THREE.MeshStandardMaterial({color:'#c6a589',roughness:.95,flatShading:true}),shirt=new THREE.MeshStandardMaterial({color:'#c3c6c0',roughness:.95,flatShading:true});
    const forearm=new THREE.Mesh(new THREE.CylinderGeometry(.055,.07,.38,8),skin);forearm.position.set(0,-.16,.09);forearm.rotation.x=-.45;hand.add(forearm);
    const cuff=new THREE.Mesh(new THREE.CylinderGeometry(.072,.078,.13,8),shirt);cuff.position.set(0,-.33,.17);cuff.rotation.x=-.45;hand.add(cuff);
    const palm=new THREE.Mesh(new THREE.SphereGeometry(1,10,6),skin);palm.scale.set(.065,.077,.052);palm.position.set(0,.015,-.015);hand.add(palm);
    hand.position.set(side*.23,-.31,-.47);
  }
  let visible=false;
  return{get visible(){return visible;},snapshot(){return{visible,hands:hands.filter(h=>h.visible).length,flashlight:torch.visible,crowbar:bar.visible,spear:point.visible};},render(renderer,player,frame,{light=1,opening=null}={}){
    torch.visible=false;hands.forEach(h=>h.visible=false);
    bar.visible=player.hp>0&&(player.weapon==='crowbar'||!!opening);point.visible=player.hp>0&&(player.weapon==='woodSpear'||player.weapon==='scrapSpear');
    visible=bar.visible||point.visible;
    if(!visible)return {calls:0,triangles:0};
    camera.fov=frame.fov;camera.updateProjectionMatrix();
    ambient.intensity=.08+1.35*light;key.intensity=.06+1.8*light;
    const swing=player.attack>0?Math.sin(Math.min(1,player.attack/.6)*Math.PI):0;
    const pry=opening?Math.sin(opening.progress*Math.PI*8)*.07:0;
    root.position.set(0,player.moving?Math.cos(player.gait*Math.PI*2)*.009:0,0);root.rotation.z=player.moving?Math.sin(player.gait*Math.PI*2)*.012:0;
    bar.visible=player.weapon==='crowbar'||!!opening;point.visible=player.weapon==='woodSpear'||player.weapon==='scrapSpear';
    torch.position.set(-.23,-.28,-.5);torch.rotation.set(-.08,Math.PI,-.12);
    lensMaterials.forEach(m=>m.emissiveIntensity=player.flashlightOn!==false?1.6:0);
    bar.position.set(.24-swing*.22,-.35+pry,-.54-swing*.2);bar.rotation.set(-.2-swing*.9,0,-.28+swing*.7);
    point.position.set(.24,-.34,-.58-swing*.45);point.rotation.set(-Math.PI/2+.1,0,-.12);point.scale.setScalar(player.weapon==='woodSpear'?.83:1);
    hands[1].position.set(.23-swing*.22,-.31+pry,-.47-swing*.25);
    renderer.autoClear=false;renderer.clearDepth();renderer.render(scene,camera);renderer.autoClear=true;
    return{calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};
  },hide(){visible=false;}};
}
