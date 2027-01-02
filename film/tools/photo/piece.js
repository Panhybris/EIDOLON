// The last step for one piece of the picture. The main thread and its helpers use the same one.
'use strict';
const O=require('./ops');
// A piece of the finished picture in the numbers of the target.
function piece(engine,t,x,y,w,h){
  const tally={gamut:0,white:0};let b;
  if(t.sharpen){ // Output sharpening looks at the finished size, after everything else.
    const p={amount:t.sharpen,radius:.7,threshold:.4},z={k:1},m=O.AREA.sharpen.margin(p,1);b=O.AREA.sharpen.run(engine.view(t.node,t.out,x-m,y-m,w+2*m,h+2*m,t.full),w+2*m,h+2*m,m,p,z);
  }else b=engine.view(t.node,t.out,x,y,w,h,t.full);
  if(t.light)return {data:b,tally};
  return {data:O.deliver(b,w,h,x,y,O.target(t.target),tally),tally};
}
function lay(whole,W,n,d,x,y,w,h){for(let j=0;j<h;j++)whole.set(d.subarray(j*w*n,(j+1)*w*n),((y+j)*W+x)*n);}
module.exports={piece,lay};
