const assert=require('node:assert/strict');
const {CONFIG,resample,displaySize,snap}=require('../pixel-grid.js');
function solidScaledShape(factor){
  const width=20*factor,height=40*factor,data=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4;
    if(x>=4*factor&&x<16*factor){data[i]=y<10*factor?32:192;data[i+1]=96;data[i+2]=160;data[i+3]=255;}
  }
  return resample(data,width,{x:0,y:0,w:width,h:height},10,20);
}
assert.deepEqual(solidScaledShape(1).data,solidScaledShape(3).data,'same pose at different source resolutions produces the same logical pixels');
const stripes=new Uint8ClampedArray(512*8*4);
for(let y=0;y<8;y++)for(let x=0;x<512;x++){
  const i=(y*512+x)*4;stripes[i]=stripes[i+1]=stripes[i+2]=x%2?255:0;stripes[i+3]=255;
}
const averaged=resample(stripes,512,{x:0,y:0,w:512,h:8},64,1);
for(let i=0;i<averaged.data.length;i+=4){assert.equal(averaged.data[i],128,'box filter integrates fine detail instead of picking/dropping rows');assert.equal(averaged.data[i+3],255);}
const edge=new Uint8ClampedArray([255,255,255,0,64,96,128,255]);
const premult=resample(edge,2,{x:0,y:0,w:2,h:1},1,1);
assert.deepEqual(Array.from(premult.data),[64,96,128,255],'transparent white margins cannot create a halo');
for(const [w,h,dpr] of [[1366,768,1],[1920,1080,1],[1536,864,1.25],[1440,900,2]]){
  const view=displaySize(w,h,dpr);
  assert.ok(Number.isInteger(view.zoom)&&view.zoom>=1);
  assert.equal(view.width*dpr,CONFIG.width*view.zoom,'whole physical pixels per logical texel');
  assert.equal(view.height*dpr,CONFIG.height*view.zoom);
  assert.ok(view.width<=w&&view.height<=h,'desktop viewport fits without fractional scaling');
}
for(const n of [0,1,2.2,3.8,617.8,999.4])assert.equal(snap(n)/CONFIG.worldPerPixel,Math.round(n/CONFIG.worldPerPixel),'camera and actor share integer logical coordinates');
console.log('PASS: source-resolution independence, area anti-alias filtering, premultiplied-alpha edge handling, integer physical display zoom and common camera/actor pixel grid.');
