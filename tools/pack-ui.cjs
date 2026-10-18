/* Deterministic cropping/atlas packing of generated originals. No repainting. */
const fs=require('node:fs'),path=require('node:path');
const read=require('./png-read.cjs'),write=require('./png-write.cjs');
const root=path.resolve(__dirname,'..'),source=path.join(root,'output/ui-v04'),out=path.join(root,'assets/ui');
fs.mkdirSync(out,{recursive:true});
function crop(p,b){const data=new Uint8ClampedArray(b.w*b.h*4);for(let y=0;y<b.h;y++)data.set(p.data.subarray(((b.y+y)*p.width+b.x)*4,((b.y+y)*p.width+b.x+b.w)*4),y*b.w*4);return{width:b.w,height:b.h,data};}
function blit(dest,p,x,y){for(let row=0;row<p.height;row++)dest.data.set(p.data.subarray(row*p.width*4,(row+1)*p.width*4),((row+y)*dest.width+x)*4);}
const logo=read(path.join(source,'logo-source.png'));let l=logo.width,r=0,t=logo.height,b=0;
for(let y=0;y<logo.height;y++)for(let x=0;x<logo.width;x++)if(logo.data[(y*logo.width+x)*4+3]>8){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}
l=Math.max(0,l-5);t=Math.max(0,t-5);r=Math.min(logo.width-1,r+5);b=Math.min(logo.height-1,b+5);
write(path.join(out,'title-logo.png'),crop(logo,{x:l,y:t,w:r-l+1,h:b-t+1}));
const buttons=read(path.join(source,'buttons-source.png')),seen=new Uint8Array(buttons.width*buttons.height),queue=new Int32Array(seen.length),parts=[];
for(let n=0;n<seen.length;n++){
  if(seen[n]||buttons.data[n*4+3]<185)continue;
  let head=0,tail=1;queue[0]=n;seen[n]=1;let x0=buttons.width,y0=buttons.height,x1=0,y1=0;
  while(head<tail){const p=queue[head++],x=p%buttons.width,y=Math.floor(p/buttons.width);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
    for(const q of [x>0?p-1:-1,x<buttons.width-1?p+1:-1,y>0?p-buttons.width:-1,y<buttons.height-1?p+buttons.width:-1])if(q>=0&&!seen[q]&&buttons.data[q*4+3]>=185){seen[q]=1;queue[tail++]=q;}
  }
  if(x1-x0>250&&y1-y0>60&&tail>12000)parts.push({x:Math.max(0,x0-7),y:Math.max(0,y0-7),w:x1-x0+15,h:y1-y0+15,area:tail});
}
if(parts.length!==9)throw new Error('Expected nine isolated button faces: '+JSON.stringify(parts));
parts.sort((a,b)=>a.y-b.y);for(let row=0;row<3;row++)parts.splice(row*3,3,...parts.slice(row*3,row*3+3).sort((a,b)=>a.x-b.x));
const bw=Math.max(...parts.map(p=>p.w))+8,bh=Math.max(...parts.map(p=>p.h))+8,atlas={width:bw*3,height:bh*3,data:new Uint8ClampedArray(bw*bh*9*4)};
parts.forEach((p,i)=>blit(atlas,crop(buttons,p),(i%3)*bw+Math.floor((bw-p.w)/2),Math.floor(i/3)*bh+Math.floor((bh-p.h)/2)));
write(path.join(out,'menu-buttons.png'),atlas);
const effects=read(path.join(source,'motion-source.png')),cell=320,fx={width:cell*4,height:cell*4,data:new Uint8ClampedArray(cell*cell*16*4)};
for(let y=0;y<4;y++)for(let x=0;x<4;x++){
  const sx=Math.round(x*effects.width/4),sy=Math.round(y*effects.height/4),sw=Math.round((x+1)*effects.width/4)-sx,sh=Math.round((y+1)*effects.height/4)-sy;
  if(sw>cell||sh>cell)throw new Error('Effects exceed canonical cell');
  blit(fx,crop(effects,{x:sx,y:sy,w:sw,h:sh}),x*cell+Math.floor((cell-sw)/2),y*cell+Math.floor((cell-sh)/2));
}
write(path.join(out,'title-effects.png'),fx);
const spec={logo:{width:r-l+1,height:b-t+1},buttons:{columns:3,rows:3,cellWidth:bw,cellHeight:bh,labels:['등교하기','조작 안내','설정'],states:['normal','focus','pressed']},effects:{columns:4,rows:4,cellWidth:320,cellHeight:320,smokeFrames:8,birdFrames:8}};
fs.writeFileSync(path.join(out,'art.json'),JSON.stringify(spec,null,2)+'\n');console.log(JSON.stringify(spec));
