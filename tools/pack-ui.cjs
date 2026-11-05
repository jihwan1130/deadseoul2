/* Deterministic cropping/atlas packing of generated originals. No repainting. */
const fs=require('node:fs'),path=require('node:path');
const read=require('./png-read.cjs'),write=require('./png-write.cjs');
const root=path.resolve(__dirname,'..'),source=path.join(root,'output/ui-v04'),out=path.join(root,'assets/ui');
fs.mkdirSync(out,{recursive:true});
function crop(p,b){const data=new Uint8ClampedArray(b.w*b.h*4);for(let y=0;y<b.h;y++)data.set(p.data.subarray(((b.y+y)*p.width+b.x)*4,((b.y+y)*p.width+b.x+b.w)*4),y*b.w*4);return{width:b.w,height:b.h,data};}
function blit(dest,p,x,y){for(let row=0;row<p.height;row++)dest.data.set(p.data.subarray(row*p.width*4,(row+1)*p.width*4),((row+y)*dest.width+x)*4);}
const effects=read(path.join(source,'motion-source.png')),cell=320,fx={width:cell*4,height:cell*4,data:new Uint8ClampedArray(cell*cell*16*4)};
for(let y=0;y<4;y++)for(let x=0;x<4;x++){
  const sx=Math.round(x*effects.width/4),sy=Math.round(y*effects.height/4),sw=Math.round((x+1)*effects.width/4)-sx,sh=Math.round((y+1)*effects.height/4)-sy;
  if(sw>cell||sh>cell)throw new Error('Effects exceed canonical cell');
  blit(fx,crop(effects,{x:sx,y:sy,w:sw,h:sh}),x*cell+Math.floor((cell-sw)/2),y*cell+Math.floor((cell-sh)/2));
}
write(path.join(out,'title-effects.png'),fx);
console.log('Packed title motion effects: 4 x 4 cells, 320px per cell. Menu artwork is output/dead-seoul-menu-v1/full.png.');
