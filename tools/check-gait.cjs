const path=require('node:path');
const assert=require('node:assert/strict');
const readPNG=require('./png-read.cjs');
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
