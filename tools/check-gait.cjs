const path=require('node:path'),assert=require('node:assert/strict');
const read=require('./png-read.cjs');
function bounds(img,columns,rows,row,col){
  const x0=col*img.width/columns,x1=(col+1)*img.width/columns,y0=row*img.height/rows,y1=(row+1)*img.height/rows;
  let left=x1,right=x0,top=y1,bottom=y0;
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(img.data[(y*img.width+x)*4+3]>200){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
  assert.ok(left<right&&top<bottom,'every cell contains a complete pose');
  assert.ok(left>x0+3&&right<x1-4&&top>y0+3&&bottom<y1-4,'all poses have transparent margins');
  return{left,right,top,bottom,h:bottom-top+1};
}
function footSpan(img,row,col){
  const b=bounds(img,8,6,row,col);let left=b.right,right=b.left;
  for(let y=Math.round(b.top+b.h*.79);y<=b.bottom;y++)for(let x=b.left;x<=b.right;x++)if(img.data[(y*img.width+x)*4+3]>200){left=Math.min(left,x);right=Math.max(right,x);}
  return(right-left+1)/b.h;
}
for(const character of ['student','zombie']){
  const img=read(path.resolve(__dirname,`../assets/${character}-motion.png`));
  for(const row of [1,4]){
    const spans=Array.from({length:8},(_,col)=>footSpan(img,row,col));
    const contact=(spans[0]+spans[4])/2,passing=(spans[2]+spans[6])/2;
    assert.ok(passing<contact*.65,`${character} ${row===1?'walk':'run'}: feet must pass under hips: ${spans}`);
    assert.ok(spans[2]<spans[0]*.7&&spans[6]<spans[4]*.7,'BOTH halves have a narrow passing phase');
    console.log(`${character} ${row===1?'walk':'run'}: passing/contact=${(passing/contact).toFixed(2)}, eight spans=${spans.map(x=>x.toFixed(2)).join(',')}`);
  }
  const action=read(path.resolve(__dirname,`../assets/${character}-actions.png`));
  for(let row=0;row<6;row++)for(let col=0;col<8;col++)bounds(img,8,6,row,col);
  for(let row=0;row<(character==='student'?9:6);row++)for(let col=0;col<6;col++)bounds(action,6,character==='student'?9:6,row,col);
  for(const atlas of [img,action])for(let i=3;i<atlas.data.length;i+=4)assert.ok(atlas.data[i]===0||atlas.data[i]===255,'packed sprites have clean alpha, no background haze');
}
console.log('PASS: both characters have narrow leg-passing poses twice per walk/run cycle, complete cells and transparent backgrounds.');
