'use strict';
// Fair-weather clouds with volume. Warm air rises in bubbles. Where it has
// cooled enough its water turns into droplets, which gives the flat base, and
// bubbles grow on bubbles, which gives the heaped top. The shape is built that
// way, puff on puff. It is not a simulation of the air.
//
// The film keeps one square of sky that repeats in all directions. Each cell
// holds how deep it lies inside the cloud. The shader adds the fine lobes.
const {random}=require('./space');
const CELL=40,WIDE=256,TALL=48,DEEP=160;   // metres, cells, cells, metres of depth per byte range
const EDGE=70;                             // the shader's lobes reach this far out
// Droplets take out twice their shadow: 3 LWC / (2 rho r). A cloud over land
// with 0.5 g of water per cubic metre in droplets of 7 micrometres thins light
// by e every 9 m.
const thickness=(grams,radius=7e-6)=>3*grams*1e-3/(2*1000*radius);
function puffs(cover,seed){
  const next=random(seed),side=CELL*WIDE,list=[],flat=[];
  let shaded=0,tries=0;
  while(shaded<Math.max(cover*.9,-.95*Math.log(1.0001-cover)*(cover>.5))*side*side&&tries++<4000){
    // Many small clouds and few large ones.
    const size=260*Math.pow(1-.93*next(),-.55),x=next()*side,z=next()*side;
    const near=(a,b)=>{const d=Math.abs(a-b)%side;return Math.min(d,side-d);};
    if(cover<.6&&flat.some(c=>Math.hypot(near(c.x,x),near(c.z,z))<.8*(c.size+size)))continue;
    flat.push({x,z,size});shaded+=2.2*size*size;
    const turn=next()*Math.PI,long=1+.7*next(),n=5+Math.round(size/90);
    for(let i=0;i<n;i++){
      // Bubbles crowd the middle, where they rise highest.
      const a=next()*2*Math.PI,q=Math.sqrt(next())*.85,u=q*Math.cos(a)*size*long,v=q*Math.sin(a)*size/long;
      const r=size*(.30+.22*next())*(1.1-.5*q),y=r*.35+Math.pow(1-q,1.4)*size*(.35+.75*next());
      grow({x:x+u*Math.cos(turn)-v*Math.sin(turn),y,z:z+u*Math.sin(turn)+v*Math.cos(turn),r},2);
    }
  }
  function grow(b,more){
    list.push(b);if(!more||b.r<70)return;
    for(let i=0;i<7;i++){
      const a=next()*2*Math.PI,up=-.15+1.1*next(),f=Math.sqrt(Math.max(0,1-up*up)),r=b.r*(.34+.24*next()),d=b.r*(.78+.2*next());
      grow({x:b.x+d*f*Math.cos(a),y:b.y+d*up,z:b.z+d*f*Math.sin(a),r},more-1);
    }
  }
  return list;
}
// Depth inside the cloud in metres, below zero outside, from -EDGE on.
function field(cover,seed){
  const depth=new Float32Array(WIDE*TALL*WIDE).fill(-1e3);
  for(const b of puffs(cover,seed)){
    const reach=b.r+EDGE+CELL,lo=v=>Math.ceil((v-reach)/CELL-.5),hi=v=>Math.floor((v+reach)/CELL-.5);
    for(let l=lo(b.z);l<=hi(b.z);l++)for(let j=Math.max(0,lo(b.y+EDGE));j<=Math.min(TALL-2,hi(b.y+EDGE));j++)for(let i=lo(b.x);i<=hi(b.x);i++){
      const X=(i+.5)*CELL-b.x,Y=(j+.5)*CELL-EDGE-b.y,Z=(l+.5)*CELL-b.z,d=b.r-Math.sqrt(X*X+Y*Y+Z*Z);
      if(d<-EDGE-CELL)continue;
      const e=(i&WIDE-1)+WIDE*(j+TALL*(l&WIDE-1));
      // The base is flat where the air reaches its dew point.
      const flat=Math.min(d,(j+.5)*CELL-EDGE);
      if(flat>depth[e])depth[e]=flat;
    }
  }
  return depth;
}
// One byte per cell and the largest byte near each block of 8 cells.
function pack({cover,base,seed,wind,heading,haze,grams=.5}){
  const depth=field(cover,seed),B=[WIDE/8,TALL/8,WIDE/8],blocks=B[0]*B[1]*B[2];
  const bytes=new Uint8Array(depth.length),tops=new Uint8Array(blocks);
  for(let l=0,e=0;l<WIDE;l++)for(let j=0;j<TALL;j++)for(let i=0;i<WIDE;i++,e++){
    const v=bytes[e]=Math.max(0,Math.min(255,Math.round(255*(depth[e]+EDGE)/(DEEP+EDGE))));if(!v)continue;
    for(let r=0;r<8;r++){
      const x=(i+((r&1)?1:-1)&WIDE-1)>>3,y=j+((r>>1&1)?1:-1)>>3,z=(l+((r>>2)?1:-1)&WIDE-1)>>3;if(y<0||y>=B[1])continue;
      const t=x+B[0]*(y+B[1]*z);if(v>tops[t])tops[t]=v;
    }
  }
  const h=heading*Math.PI/180,head=new ArrayBuffer(56),d=new DataView(head);
  d.setUint32(0,0x53444C43,true);[WIDE,TALL,WIDE].forEach((v,k)=>d.setUint32(4+4*k,v,true));
  [-CELL*WIDE/2,base-EDGE,-CELL*WIDE/2,CELL,wind*Math.sin(h),-wind*Math.cos(h),thickness(grams),EDGE,DEEP,haze].forEach((v,k)=>d.setFloat32(16+4*k,v,true));
  return [new Uint8Array(head),tops,bytes];
}
module.exports={pack,field,puffs,thickness,CELL,WIDE,TALL,EDGE,DEEP};
