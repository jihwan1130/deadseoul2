// Pack generated poses into equal cells. No limb drawing or procedural poses.
// node tools/pack-sprites.cjs <student|zombie> <motion.png> <side.png> <actions.png>
const path=require('node:path');
const read=require('./png-read.cjs'),write=require('./png-write.cjs');
const {resample}=require('../pixel-grid.js');
const [character,motionFile,sideFile,actionFile]=process.argv.slice(2);
const retainBackBag=process.argv.includes('--retain-back-bag');
if(!['student','zombie'].includes(character)||!actionFile)throw Error('Expected character, motion, side and actions PNG paths');
function source(file,columns,rows){
  const img=read(file),frames=[],visited=new Uint8Array(img.width*img.height),components=[];
  // Generation gives a visual grid, not exact cell boundaries. Extract the
  // connected silhouettes FIRST so another row's shoes can never leak in.
  for(let start=0;start<visited.length;start++){
    if(visited[start]||img.data[start*4+3]<=200)continue;
    const todo=[start];visited[start]=1;
    let left=img.width,right=0,top=img.height,bottom=0;
    for(let i=0;i<todo.length;i++){
      const p=todo[i],x=p%img.width,y=Math.floor(p/img.width);
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      for(const n of [x>0?p-1:-1,x<img.width-1?p+1:-1,y>0?p-img.width:-1,y<img.height-1?p+img.width:-1])if(n>=0&&!visited[n]&&img.data[n*4+3]>200){visited[n]=1;todo.push(n);}
    }
    if(todo.length>300)components.push({left,right,top,bottom,count:todo.length});
  }
  components.sort((a,b)=>b.count-a.count);
  if(components.length<columns*rows)throw Error(`${file}: expected ${columns*rows} silhouettes, found ${components.length}`);
  const selected=components.slice(0,columns*rows).sort((a,b)=>(a.top+a.bottom)-(b.top+b.bottom));
  const ordered=[];
  for(let row=0;row<rows;row++)ordered.push(...selected.slice(row*columns,(row+1)*columns).sort((a,b)=>(a.left+a.right)-(b.left+b.right)));
  for(const {left,right,top,bottom} of ordered){
    const f={x:left,y:top,w:right-left+1,h:bottom-top+1};
    let hl=right,hr=left;
    for(let y=top;y<top+f.h*.24;y++)for(let x=left;x<=right;x++)if(img.data[(y*img.width+x)*4+3]>200){hl=Math.min(hl,x);hr=Math.max(hr,x);}
    f.headWidth=hr-hl+1;frames.push(f);
  }
  const heads=frames.slice(0,columns).map(f=>f.headWidth).sort((a,b)=>a-b);
  return{img,frames,columns,factor:80/heads[Math.floor(heads.length/2)]};
}
function pack(columns,rows,pick,file){
  const width=columns*256,height=rows*256,data=new Uint8ClampedArray(width*height*4);
  for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
    const [s,index]=pick(row,col),f=s.frames[index];
    const p=resample(s.img.data,s.img.width,f,Math.round(f.w*s.factor),Math.round(f.h*s.factor),1);
    const left=128-Math.round(p.width/2),top=230-p.height;
    if(left<4||top<4||left+p.width>252)throw Error(`${file}: insufficient margin at ${row},${col}`);
    for(let y=0;y<p.height;y++)data.set(p.data.subarray(y*p.width*4,(y+1)*p.width*4),((row*256+top+y)*width+col*256+left)*4);
  }
  write(path.resolve(__dirname,'../assets',file),{width,height,data});
  console.log(`${file}: ${columns}x${rows}, ${columns*rows} poses, transparent equal cells`);
}
const motion=source(motionFile,8,6),side=sideFile==='-'?null:source(sideFile,4,4),action=source(actionFile,6,retainBackBag?8:character==='student'?9:6);
const previous=retainBackBag?source(path.resolve(__dirname,'../assets/student-actions.png'),6,9):null;
pack(8,6,(r,c)=>side&&r===1?[side,c]:side&&r===4?[side,8+c]:[motion,r*8+c],`${character}-motion.png`);
pack(6,character==='student'?9:6,(r,c)=>previous&&r===5?[previous,r*6+c]:previous&&r===4&&c===3?[previous,r*6+c]:[action,(previous&&r>5?r-1:r)*6+c],`${character}-actions.png`);
