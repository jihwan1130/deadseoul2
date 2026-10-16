// Minimal read-only RGBA/RGB PNG decoder for local asset checks (8-bit, non-interlaced).
const fs = require('node:fs');
const zlib = require('node:zlib');
module.exports = function readPNG(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 1, 4) !== 'PNG') throw new Error(`Not PNG: ${file}`);
  const width=b.readUInt32BE(16),height=b.readUInt32BE(20),depth=b[24],type=b[25];
  if(depth!==8||![2,6].includes(type)||b[28]!==0)throw new Error(`Unsupported PNG format: ${file}`);
  const chunks=[];
  for(let offset=8;offset<b.length;){const n=b.readUInt32BE(offset),kind=b.toString('ascii',offset+4,offset+8);if(kind==='IDAT')chunks.push(b.subarray(offset+8,offset+8+n));offset+=n+12;}
  const source=zlib.inflateSync(Buffer.concat(chunks)),channels=type===6?4:3,stride=width*channels;
  const raw=Buffer.alloc(stride*height),rgba=new Uint8ClampedArray(width*height*4);
  const paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;};
  let pos=0;
  for(let y=0;y<height;y++){
    const filter=source[pos++];
    if(filter>4)throw new Error('Invalid PNG filter');
    for(let x=0;x<stride;x++){
      const i=y*stride+x,left=x>=channels?raw[i-channels]:0,up=y?raw[i-stride]:0,upperLeft=y&&x>=channels?raw[i-stride-channels]:0;
      const prediction=filter===1?left:filter===2?up:filter===3?Math.floor((left+up)/2):filter===4?paeth(left,up,upperLeft):0;
      raw[i]=(source[pos++]+prediction)&255;
    }
  }
  for(let i=0,j=0;i<raw.length;i+=channels,j+=4){rgba[j]=raw[i];rgba[j+1]=raw[i+1];rgba[j+2]=raw[i+2];rgba[j+3]=channels===4?raw[i+3]:255;}
  return {width,height,data:rgba};
};
