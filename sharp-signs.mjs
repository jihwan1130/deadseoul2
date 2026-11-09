// Keep the low-resolution world while drawing physical sign faces at display
// resolution. Projection, facing, room light and wall occlusion still apply.
export function createSharpSigns({THREE,canvas,camera,occluders,visibility}){
  const overlay=document.createElement('canvas');overlay.id='world-signs';overlay.ariaHidden='true';
  Object.assign(overlay.style,{position:'absolute',pointerEvents:'none',imageRendering:'auto'});canvas.after(overlay);
  const ctx=overlay.getContext('2d'),entries=[],ray=new THREE.Ray(),raycaster=new THREE.Raycaster(),hit=new THREE.Vector3();let drawn=0;
  const ancestor=(node,parent)=>{for(let n=node;n;n=n.parent)if(n===parent)return true;return false;};
  function triangle(img,source,target){
    const [a,b,c]=source,[u,v,w]=target,den=(b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y);if(Math.abs(den)<.001)return;
    const ax=((v.x-u.x)*(c.y-a.y)-(w.x-u.x)*(b.y-a.y))/den;
    const bx=((w.x-u.x)*(b.x-a.x)-(v.x-u.x)*(c.x-a.x))/den;
    const ay=((v.y-u.y)*(c.y-a.y)-(w.y-u.y)*(b.y-a.y))/den;
    const by=((w.y-u.y)*(b.x-a.x)-(v.y-u.y)*(c.x-a.x))/den;
    ctx.save();ctx.beginPath();ctx.moveTo(u.x,u.y);ctx.lineTo(v.x,v.y);ctx.lineTo(w.x,w.y);ctx.closePath();ctx.clip();
    ctx.transform(ax,ay,bx,by,u.x-ax*a.x-bx*a.y,u.y-ay*a.x-by*a.y);ctx.drawImage(img,0,0);ctx.restore();
  }
  function fit(){
    const rect=canvas.getBoundingClientRect(),ratio=Math.min(devicePixelRatio||1,2);
    overlay.width=Math.round(rect.width*ratio);overlay.height=Math.round(rect.height*ratio);
    Object.assign(overlay.style,{width:rect.width+'px',height:rect.height+'px',left:canvas.style.left,top:canvas.style.top});
  }
  return {register(face){entries.push(face);},fit,setVisible(value){overlay.hidden=!value;},get count(){return drawn;},
    render(fade=0,disabled=false){
      ctx.clearRect(0,0,overlay.width,overlay.height);drawn=0;if(disabled)return;
      const faces=[];
      for(const face of entries){
        let visible=true;for(let n=face;n;n=n.parent)if(!n.visible||n.userData.occluded){visible=false;break;}
        if(!visible||face.material.opacity<.3)continue;
        const center=face.getWorldPosition(new THREE.Vector3()),distance=camera.position.distanceTo(center);
        if(distance>19||visibility(center)<.04)continue;
        const normal=new THREE.Vector3(0,0,1).transformDirection(face.matrixWorld);
        if(normal.dot(camera.position.clone().sub(center))<=0)continue;
        ray.set(camera.position,center.clone().sub(camera.position).normalize());
        raycaster.ray.copy(ray);raycaster.far=distance-.12;
        if(occluders.some(o=>o.group.visible&&!o.group.userData.occluded&&o.bounds&&!ancestor(face,o.group)&&ray.intersectBox(o.bounds,hit)&&camera.position.distanceTo(hit)<distance-.12&&raycaster.intersectObject(o.group,true).some(h=>h.object.visible&&h.object.material.opacity>=.65)))continue;
        const points=[[-.5,.5],[.5,.5],[.5,-.5],[-.5,-.5]].map(([x,y])=>face.localToWorld(new THREE.Vector3(x,y,.51)).project(camera));
        if(points.some(p=>p.z< -1||p.z>1))continue;
        const quad=points.map(p=>({x:(p.x+1)*overlay.width/2,y:(1-p.y)*overlay.height/2}));
        if(Math.hypot(quad[0].x-quad[3].x,quad[0].y-quad[3].y)<9)continue;
        faces.push({face,quad,distance});
      }
      faces.sort((a,b)=>b.distance-a.distance);ctx.globalAlpha=Math.max(0,1-fade);
      for(const {face,quad:q} of faces){const img=face.material.map?.image;if(!img)continue;
        const s=[{x:0,y:0},{x:img.width,y:0},{x:img.width,y:img.height},{x:0,y:img.height}];
        triangle(img,[s[0],s[1],s[2]],[q[0],q[1],q[2]]);triangle(img,[s[0],s[2],s[3]],[q[0],q[2],q[3]]);drawn++;
      }
      ctx.globalAlpha=1;
    }};
}
