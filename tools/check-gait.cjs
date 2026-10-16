const path=require('node:path');
const assert=require('node:assert/strict');
const readPNG=require('./png-read.cjs');
function footSpan(image,columns,rows,row,col){
  const x0=Math.round(col*image.width/columns),x1=Math.round((col+1)*image.width/columns);
  const y0=Math.round(row*image.height/rows),y1=Math.round((row+1)*image.height/rows);
  let top=y1,bottom=y0;
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(image.data[(y*image.width+x)*4+3]>200){top=Math.min(top,y);bottom=Math.max(bottom,y);}
  let left=x1,right=x0;
  for(let y=Math.round(top+(bottom-top)*.79);y<=bottom;y++)for(let x=x0;x<x1;x++)if(image.data[(y*image.width+x)*4+3]>200){left=Math.min(left,x);right=Math.max(right,x);}
  return (right-left+1)/(bottom-top+1);
}
for(const character of ['student','zombie']){
  const image=readPNG(path.resolve(__dirname,`../assets/${character}-move.png`));
  for(const row of [1,2]){
    const spans=[];
    for(let col=0;col<4;col++){
      const x0=Math.round(col*image.width/8),x1=Math.round((col+1)*image.width/8);
      const y0=Math.round(row*image.height/4),y1=Math.round((row+1)*image.height/4);
      let top=y1,bottom=y0;
      for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(image.data[(y*image.width+x)*4+3]>200){top=Math.min(top,y);bottom=Math.max(bottom,y);}
      let left=x1,right=x0;
      for(let y=Math.round(top+(bottom-top)*.79);y<=bottom;y++)for(let x=x0;x<x1;x++)if(image.data[(y*image.width+x)*4+3]>200){left=Math.min(left,x);right=Math.max(right,x);}
      spans.push(right-left+1);
    }
    const contacts=(spans[0]+spans[2])/2,passing=(spans[1]+spans[3])/2;
    assert.ok(passing<contacts*.85,`${character} row ${row}: passing legs must visibly converge: ${spans}`);
    console.log(`${character} ${row===1?'left':'right'} foot spans: ${spans.join(', ')}; passing/contact=${(passing/contacts).toFixed(2)}`);
  }
}
console.log('PASS: all four side-walk loops contain narrow passing frames between the planted strides.');
for(const character of ['student','zombie']){
  const walk=readPNG(path.resolve(__dirname,`../assets/${character}-side-walk-8.png`));
  const idle=readPNG(path.resolve(__dirname,`../assets/${character}-idle-breathe.png`));
  const phases=Array.from({length:8},(_,i)=>footSpan(walk,4,2,Math.floor(i/4),i%4));
  const contact=(phases[0]+phases[4])/2,passing=(phases[2]+phases[6])/2;
  assert.ok(passing<contact*.85,`${character}: 8-frame cycle has clear passing poses`);
  for(const row of [1,2])assert.ok(footSpan(idle,4,4,row,0)<contact*.8,`${character}: side idle closes the wide walking stride`);
  console.log(`${character}: eight walk phases=${phases.map(n=>n.toFixed(2)).join(', ')}; planted idle is narrower than walking contact.`);
}
