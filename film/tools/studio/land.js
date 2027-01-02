// Land: a ground of square cells with a height in every corner, shaped step by step.
// The same file runs in Node (module.exports) and as a plain script in a page
// (globalThis.EidLand), so it requires nothing. It uses only + - * / and the square
// root, which every machine rounds alike: a land is the same everywhere, to the last bit.
//   make({x,y,z,width,depth,divisions,steps:[{kind,values}]}) -> land
//   add(land,{kind,values}) -> [i0,k0,i1,k1], the corners that changed, the last one included
(function(root,make){const api=make();if(typeof module==='object'&&module.exports)module.exports=api;else root.EidLand=api;})(globalThis,function(){
'use strict';
const COVERS=['grass','soil','rock','sand','snow'];
const KINDS=['alps','meadow','desert','beach','moon','snow'];
const FORMS=['raise','dig','smooth','level','rough'];
const BRUSHES=[...FORMS,...COVERS];
const STEPS=['hill','ridge','level','rough','terrace','erode','brush','cover'];
const clamp=(x,a,b)=>x<a?a:x>b?b:x;
const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x);

// Values are checked when a statement is read, long before the land is made.
const inside=(x,a,b,what)=>{if(!Number.isFinite(x)||x<a||x>b)throw Error(what+' must be in '+a+'..'+b);};
function check(kind,v){
  const place=(x,z)=>{inside(x,-1e5,1e5,'Place');inside(z,-1e5,1e5,'Place');};
  switch(kind){
    case 'land':
      for(const n of v.slice(0,3))inside(n,-1e5,1e5,'Place');
      inside(v[3],.1,20000,'Width');inside(v[4],.1,20000,'Depth');
      if(!Number.isInteger(v[5])||v[5]<8||v[5]>1024)throw Error('Divisions must be a whole number in 8..1024');
      if(Math.min(v[3],v[4])*v[5]<Math.max(v[3],v[4])*2)throw Error('This land is too narrow for its divisions. Use more divisions or a wider land');
      break;
    case 'hill':place(v[0],v[1]);inside(v[2],.01,20000,'Radius');inside(v[3],-10000,10000,'Height');inside(v[4],-1,1,'Shape');break;
    case 'ridge':place(v[0],v[1]);place(v[2],v[3]);inside(v[4],.01,20000,'Width');inside(v[5],-10000,10000,'Height');inside(v[6],-1,1,'Shape');break;
    case 'level':place(v[0],v[1]);inside(v[2],.01,20000,'Radius');inside(v[3],-1e5,1e5,'Height');inside(v[4],0,10,'Soft');break;
    case 'rough':inside(v[0],0,10000,'Height');inside(v[1],.01,20000,'Size');inside(v[3],0,1,'Sharp');break;
    case 'terrace':inside(v[0],.01,1000,'Step');inside(v[1],0,1,'Sharp');break;
    case 'erode':inside(v[0],0,1,'Amount');break;
    case 'brush':{
      if(!BRUSHES.includes(v[0]))throw Error('Unknown brush '+v[0]+'. Try '+BRUSHES.join(', '));
      inside(v[1],.01,20000,'Radius');
      if(['raise','dig'].includes(v[0]))inside(v[2],-10000,10000,'Strength in metres');
      else if(v[0]==='rough')inside(v[2],0,10000,'Strength in metres');
      else inside(v[2],COVERS.includes(v[0])?-1:0,1,'Strength of '+v[0]);
      points.read(v[3]);break;
    }
    case 'cover':
      if(!KINDS.includes(v[0]))throw Error('Unknown cover '+v[0]+'. Try '+KINDS.join(', '));
      inside(v[1],-1e5,1e5,'Snow line');inside(v[2],-1e5,1e5,'Green line');inside(v[3],0,1,'Layers');inside(v[4],0,1,'Stones');break;
    default:throw Error('Unknown step '+kind+'. Try '+STEPS.join(', '));
  }
}

// The path of a stroke as a short text "x z x z ...", in metres of the world.
const points={
  read(text){
    const words=String(text).trim().split(/[\s,;]+/).filter(Boolean),out=words.map(Number);
    if(!out.length)throw Error('A stroke needs points, like "0 0 4 2"');
    if(out.some(n=>!Number.isFinite(n)||Math.abs(n)>1e5))throw Error('Write the points of a stroke as numbers, like "0 0 4 2"');
    if(out.length%2)throw Error('Every point of a stroke needs an x and a z. This one has '+out.length+' numbers');
    if(out.length>20000)throw Error('Use up to 10000 points in one stroke');
    return out;
  },
  // Takes [x,z,x,z,...] or [[x,z],...]. Leaves out every point that lies within the
  // tolerance, in metres, of the line without it (Douglas and Peucker, 1973).
  write(list,tolerance=.02){
    const p=Array.isArray(list[0])?list.flat():Array.from(list),n=p.length>>1;
    if(!n)return '';
    const keep=new Uint8Array(n);keep[0]=keep[n-1]=1;
    const open=[[0,n-1]];
    while(open.length){
      const [a,b]=open.pop();let most=tolerance*tolerance,at=-1;
      for(let i=a+1;i<b;i++){const d=apart(p[2*i],p[2*i+1],p[2*a],p[2*a+1],p[2*b],p[2*b+1]);if(d>most){most=d;at=i;}}
      if(at>=0){keep[at]=1;open.push([a,at],[at,b]);}
    }
    const say=x=>{const r=Math.round(x*100)/100;return String(r===0?0:r);},out=[];
    for(let i=0;i<n;i++)if(keep[i]){
      const q=say(p[2*i])+' '+say(p[2*i+1]);if(q!==out[out.length-1])out.push(q);
    }
    return out.join(' ');
  }
};
// Square of the distance from a point to a piece of a line.
function apart(x,z,ax,az,bx,bz){
  const dx=bx-ax,dz=bz-az,l=dx*dx+dz*dz,t=l>0?clamp(((x-ax)*dx+(z-az)*dz)/l,0,1):0;
  const ex=x-ax-t*dx,ez=z-az-t*dz;return ex*ex+ez*ez;
}

// Smooth noise from -1 to 1 (Perlin, "Improving noise", 2002) with our own directions.
const GX=new Float64Array([1,.92388,.707107,.382683,0,-.382683,-.707107,-.92388,-1,-.92388,-.707107,-.382683,0,.382683,.707107,.92388]);
const GZ=new Float64Array([0,.382683,.707107,.92388,1,.92388,.707107,.382683,0,-.382683,-.707107,-.92388,-1,-.92388,-.707107,-.382683]);
const mix32=h=>{h=Math.imul(h^(h>>>15),0x2c1b3c6d);h=Math.imul(h^(h>>>12),0x297a2d39);return (h^(h>>>15))>>>0;};
function noise(x,z,seed){
  const i=Math.floor(x),k=Math.floor(z),u=x-i,w=z-k;
  const a=Math.imul(i,0x1f123bb5)+seed|0,b=a+0x1f123bb5|0,c=Math.imul(k,0x5f356495),d=c+0x5f356495|0;
  const p=mix32(a^c)&15,q=mix32(b^c)&15,r=mix32(a^d)&15,s=mix32(b^d)&15;
  const f=u*u*u*(u*(u*6-15)+10),g=w*w*w*(w*(w*6-15)+10);
  const n0=GX[p]*u+GZ[p]*w,n1=GX[q]*(u-1)+GZ[q]*w,n2=GX[r]*u+GZ[r]*(w-1),n3=GX[s]*(u-1)+GZ[s]*(w-1);
  const e=n0+f*(n1-n0),h=n2+f*(n3-n2);
  return 1.55*(e+g*(h-e));
}
// Unevenness with forms of every size below 1. Low places stay smoother than high ones,
// as in nature, where they fill with earth (hybrid multifractal, Musgrave, 1994).
function uneven(x,z,seed,sharp,octaves){
  const wx=.13*noise(x*1.3+7.3,z*1.3-2.9,seed+101),wz=.13*noise(x*1.3-4.1,z*1.3+9.7,seed+211);
  x+=wx;z+=wz;
  let sum=0,size=1,weight=1;
  for(let o=0;o<octaves;o++){
    // Each size is turned against the one before, so that no grid shows.
    let n=noise(x,z,seed+o*977);
    if(sharp>0){const r=1-2.6*Math.abs(n)*(1.2-.2*Math.abs(n));n+=sharp*(r-n);}
    sum+=weight*size*n;weight=clamp(.42+.75*(sum+.25),.12,1);
    size*=.49;const t=1.62*x-1.19*z;z=1.19*x+1.62*z+3.7;x=t-1.9;
  }
  return sum*.62;
}

function make(spec,before){
  check('land',[spec.x,spec.y,spec.z,spec.width,spec.depth,spec.divisions]);
  const steps=spec.steps||[];
  const old=before&&reuse(spec,steps,before);
  const land=old||fresh(spec);
  for(let n=land.spec.steps.length;n<steps.length;n++)add(land,steps[n]);
  return land;
}
function fresh(spec){
  const cell=Math.max(spec.width,spec.depth)/spec.divisions;
  const nx=Math.round(spec.width/cell)+1,nz=Math.round(spec.depth/cell)+1,width=(nx-1)*cell,depth=(nz-1)*cell;
  return {spec:{...spec,steps:[]},x:spec.x,y:spec.y,z:spec.z,width,depth,cell,nx,nz,x0:spec.x-width/2,z0:spec.z-depth/2,
    // Metres above the flat height y. Painted covers, -127 to 127. Water that ran and earth that settled, 0 to 255.
    heights:new Float32Array(nx*nz),paint:{},flow:null,settled:null,cover:null,erosion:null,saved:null};
}
const same=(a,b)=>a.kind===b.kind&&a.values.length===b.values.length&&a.values.every((v,i)=>v===b.values[i]);
const copyOf=q=>({heights:q.heights.slice(),paint:Object.fromEntries(Object.entries(q.paint).map(([k,a])=>[k,a.slice()])),
  flow:q.flow&&q.flow.slice(),settled:q.settled&&q.settled.slice(),cover:q.cover,erosion:q.erosion&&{...q.erosion}});
// A land that begins with the same steps is taken over, so that one more stroke, or a
// change after the rain, does not make everything again.
function reuse(spec,steps,before){
  const a=before.spec;
  if(['x','y','z','width','depth','divisions'].some(k=>a[k]!==spec[k]))return null;
  let n=0;while(n<a.steps.length&&n<steps.length&&same(a.steps[n],steps[n]))n++;
  const from=n===a.steps.length?{at:n,...before}:before.saved&&before.saved.at<=n?before.saved:null;
  if(!from)return null;
  const land=fresh(spec);Object.assign(land,copyOf(from));
  land.spec.steps=steps.slice(0,from.at);land.saved=before.saved&&before.saved.at<=from.at?before.saved:null;
  return land;
}

const ALL=land=>[0,0,land.nx-1,land.nz-1],NONE=[0,0,-1,-1];
function around(land,x0,z0,x1,z1){
  const c=land.cell,r=[Math.max(0,Math.ceil((x0-land.x0)/c)),Math.max(0,Math.ceil((z0-land.z0)/c)),Math.min(land.nx-1,Math.floor((x1-land.x0)/c)),Math.min(land.nz-1,Math.floor((z1-land.z0)/c))];
  return r[2]<r[0]||r[3]<r[1]?NONE:r;
}
function add(land,step){
  const {kind,values:v}=step;check(kind,v);
  const rect=kind==='brush'?brush(land,...v):DO[kind](land,...v);
  land.spec.steps.push({kind,values:Array.from(v)});
  if(kind==='erode')land.saved={at:land.spec.steps.length,...copyOf(land)};
  return rect;
}
// Height of a hill at a distance u from its middle, 1 at 0 and 0 at 1.
function profile(u,shape){
  if(u>=1)return 0;
  const round=(1-u*u)*(1-u*u);
  if(shape===0)return round;
  const other=shape<0?1-smooth((u-.45)/.55):(1-u)*(1-u)*(1+.35*u);
  return round+Math.abs(shape)*(other-round);
}
const DO={
  hill(land,x,z,radius,height,shape){
    const r=around(land,x-radius,z-radius,x+radius,z+radius),{heights:h,nx,cell}=land;
    for(let k=r[1];k<=r[3];k++)for(let i=r[0];i<=r[2];i++){
      const dx=land.x0+i*cell-x,dz=land.z0+k*cell-z,d=dx*dx+dz*dz;
      if(d<radius*radius)h[k*nx+i]+=height*profile(Math.sqrt(d)/radius,shape);
    }
    return r;
  },
  ridge(land,x1,z1,x2,z2,width,height,shape){
    const w=width/2,r=around(land,Math.min(x1,x2)-w,Math.min(z1,z2)-w,Math.max(x1,x2)+w,Math.max(z1,z2)+w),{heights:h,nx,cell}=land;
    for(let k=r[1];k<=r[3];k++)for(let i=r[0];i<=r[2];i++){
      const d=apart(land.x0+i*cell,land.z0+k*cell,x1,z1,x2,z2);
      if(d<w*w)h[k*nx+i]+=height*profile(Math.sqrt(d)/w,shape);
    }
    return r;
  },
  // height is a height in the world, as ground() tells it.
  level(land,x,z,radius,height,soft){
    const R=radius*(1+soft),r=around(land,x-R,z-R,x+R,z+R),{heights:h,nx,cell}=land,to=height-land.y;
    for(let k=r[1];k<=r[3];k++)for(let i=r[0];i<=r[2];i++){
      const dx=land.x0+i*cell-x,dz=land.z0+k*cell-z,d=Math.sqrt(dx*dx+dz*dz);
      if(d>R)continue;
      const m=soft>0?1-smooth((d-radius)/(R-radius)):1,o=k*nx+i;h[o]+=m*(to-h[o]);
    }
    return r;
  },
  rough(land,height,size,seed,sharp){
    const {heights:h,nx,nz,cell}=land,f=1/size;
    let octaves=1;for(let s=size;s>3*cell&&octaves<11;s*=.5)octaves++;
    for(let k=0,o=0;k<nz;k++){const z=(land.z0+k*cell)*f;for(let i=0;i<nx;i++,o++)h[o]+=height*uneven((land.x0+i*cell)*f,z,seed|0,sharp,octaves);}
    return ALL(land);
  },
  terrace(land,step,sharp){
    const {heights:h,nx,nz,cell}=land,f=1/(step*9);
    for(let k=0,o=0;k<nz;k++)for(let i=0;i<nx;i++,o++){
      // The edges of the steps wander a little, and each step is level.
      const lift=.35*step*noise((land.x0+i*cell)*f,(land.z0+k*cell)*f,71),t=(h[o]+lift)/step,n=Math.floor(t),u=t-n;
      const s=smooth((u-.5*sharp)/(1-.5*sharp)),steep=s*s*(3-2*s);
      h[o]+=sharp*((n+steep)*step-h[o]);
    }
    return ALL(land);
  },
  erode(land,amount,seed){if(amount>0)rain(land,amount,seed|0);return ALL(land);},
  cover(land,kind,snow,green,layers,stones){land.cover={kind,snow,green,layers,stones};return ALL(land);}
};

// A hand draws curves. Between its points the path runs through a smooth curve (Hermite, with
// the slope at each point taken from its two neighbours), in as many pieces as it bends.
function bend(p,fine){
  const n=p.length>>1;if(n<3)return p;
  const mx=new Float64Array(n),mz=new Float64Array(n),long=j=>{const x=p[2*j+2]-p[2*j],z=p[2*j+3]-p[2*j+1];return Math.sqrt(x*x+z*z);};
  for(let j=0;j<n;j++){
    const a=j>0?long(j-1):0,b=j<n-1?long(j):0,A=a>0?[(p[2*j]-p[2*j-2])/a,(p[2*j+1]-p[2*j-1])/a]:null,B=b>0?[(p[2*j+2]-p[2*j])/b,(p[2*j+3]-p[2*j+1])/b]:null;
    if(A&&B){mx[j]=(b*A[0]+a*B[0])/(a+b);mz[j]=(b*A[1]+a*B[1])/(a+b);}else if(A||B)[mx[j],mz[j]]=A||B;
  }
  const out=[p[0],p[1]];
  for(let j=0;j<n-1;j++){
    const l=long(j),x=p[2*j],z=p[2*j+1],X=p[2*j+2],Z=p[2*j+3],ux=mx[j]*l,uz=mz[j]*l,wx=mx[j+1]*l,wz=mz[j+1]*l;
    const dx=ux-wx,dz=uz-wz,parts=Math.min(24,Math.max(1,Math.ceil(Math.sqrt(Math.sqrt(dx*dx+dz*dz)/8/fine))));
    for(let q=1;q<parts;q++){const t=q/parts,s=t*t*(3-2*t),a=t*(1-t)*(1-t),b=t*t*(t-1);out.push(x+s*(X-x)+a*ux+b*wx,z+s*(Z-z)+a*uz+b*wz);}
    out.push(X,Z);
  }
  return out;
}
// One stroke. First the distance of every corner to the whole path, then the change, once.
// So the middle of a stroke is as high as its strength, whatever the number of points.
let room=new Float32Array(0),spare=new Float32Array(0),spare2=new Float32Array(0);
const atLeast=(a,n)=>a.length<n?new Float32Array(Math.ceil(n*1.3)):a;
function brush(land,kind,radius,strength,text){
  const {nx,cell,heights:h}=land,p=bend(points.read(text),.03*radius+.1*cell),n=p.length>>1;
  let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9;
  for(let j=0;j<n;j++){x0=Math.min(x0,p[2*j]);x1=Math.max(x1,p[2*j]);z0=Math.min(z0,p[2*j+1]);z1=Math.max(z1,p[2*j+1]);}
  const r=around(land,x0-radius,z0-radius,x1+radius,z1+radius),w=r[2]-r[0]+1,d=r[3]-r[1]+1;
  if(w<=0||d<=0)return NONE;
  // Squares of distances, in cells.
  const near=room=atLeast(room,w*d),far=radius*radius/(cell*cell);near.fill(far,0,w*d);
  const gx=x=>(x-land.x0)/cell-r[0],gz=z=>(z-land.z0)/cell-r[1],reach=radius/cell;
  for(let j=0;j<Math.max(1,n-1);j++){
    const q=n>1?j+1:j,ax=gx(p[2*j]),az=gz(p[2*j+1]),bx=gx(p[2*q]),bz=gz(p[2*q+1]),dx=bx-ax,dz=bz-az,l=dx*dx+dz*dz,inv=l>0?1/l:0;
    const k0=Math.max(0,Math.ceil(Math.min(az,bz)-reach)),k1=Math.min(d-1,Math.floor(Math.max(az,bz)+reach));
    const i0=Math.max(0,Math.ceil(Math.min(ax,bx)-reach)),i1=Math.min(w-1,Math.floor(Math.max(ax,bx)+reach));
    for(let k=k0;k<=k1;k++){
      const ez=k-az;
      for(let i=i0,o=k*w+i0;i<=i1;i++,o++){
        const ex=i-ax;let t=(ex*dx+ez*dz)*inv;t=t<0?0:t>1?1:t;
        const ux=ex-t*dx,uz=ez-t*dz,s=ux*ux+uz*uz;if(s<near[o])near[o]=s;
      }
    }
  }
  const inv=1/far,mask=s=>{const u=1-s*inv;return u*u;};
  if(kind==='raise'||kind==='dig'){
    const up=kind==='dig'?-strength:strength;
    for(let k=0,o=0;k<d;k++)for(let i=0,a=(k+r[1])*nx+r[0];i<w;i++,o++,a++)if(near[o]<far)h[a]+=up*mask(near[o]);
  }else if(kind==='level'){
    // The place where the stroke begins says how high. Flat in the middle, soft at the rim.
    const to=at(land,clamp(p[0],land.x0,land.x0+land.width),clamp(p[1],land.z0,land.z0+land.depth));
    for(let k=0,o=0;k<d;k++)for(let i=0,a=(k+r[1])*nx+r[0];i<w;i++,o++,a++)if(near[o]<far)h[a]+=strength*smooth(1.6*mask(near[o]))*(to-h[a]);
  }else if(kind==='rough'){
    const f=2/radius;let octaves=1;for(let s=radius/2;s>3*cell&&octaves<9;s*=.5)octaves++;
    for(let k=0,o=0;k<d;k++)for(let i=0,a=(k+r[1])*nx+r[0];i<w;i++,o++,a++)if(near[o]<far)h[a]+=strength*mask(near[o])*uneven((land.x0+(i+r[0])*cell)*f,(land.z0+(k+r[1])*cell)*f,5003,.25,octaves);
  }else if(kind==='smooth'){
    blur(land,r,w,d,Math.max(1,Math.round(.22*reach)));
    for(let k=0,o=0;k<d;k++)for(let i=0,a=(k+r[1])*nx+r[0];i<w;i++,o++,a++)if(near[o]<far)h[a]+=strength*smooth(1.6*mask(near[o]))*(spare[o]-h[a]);
  }else{
    // Painting one cover takes the others away. A strength below 0 takes this one away.
    const mine=land.paint[kind]??=new Int8Array(h.length),goal=strength<0?-127:127,much=Math.abs(strength);
    const rest=strength>0?COVERS.filter(c=>c!==kind&&land.paint[c]).map(c=>land.paint[c]):[];
    for(let k=0,o=0;k<d;k++)for(let i=0,a=(k+r[1])*nx+r[0];i<w;i++,o++,a++)if(near[o]<far){
      const m=much*smooth(1.8*mask(near[o]));
      mine[a]=Math.round(mine[a]+m*(goal-mine[a]));
      for(const other of rest)other[a]=Math.round(other[a]*(1-m));
    }
  }
  return r;
}
// Two passes of a running mean in each direction. The cost does not grow with the width.
function blur(land,r,w,d,half){
  const {nx,nz,heights:h}=land,n=w*d;spare=atLeast(spare,n);spare2=atLeast(spare2,n);
  for(let k=0,o=0;k<d;k++)for(let i=0,a=(k+r[1])*nx+r[0];i<w;i++,o++,a++)spare[o]=h[a];
  const line=(from,to,count,step,start)=>{
    const c=j=>from[start+(j<0?0:j>=count?count-1:j)*step];
    let sum=0;for(let j=-half;j<=half;j++)sum+=c(j);
    const s=1/(2*half+1);
    for(let j=0;j<count;j++){to[start+j*step]=sum*s;sum+=c(j+half+1)-c(j-half);}
  };
  for(let pass=0;pass<2;pass++){
    for(let k=0;k<d;k++)line(spare,spare2,w,1,k*w);
    for(let i=0;i<w;i++)line(spare2,spare,d,w,i);
  }
}

// Height above y at a place, on the same two triangles of a cell that are drawn.
function at(land,x,z){
  const {nx,nz,cell,heights:h}=land,u=(x-land.x0)/cell,w=(z-land.z0)/cell;
  if(!(u>=-1e-6&&w>=-1e-6&&u<=nx-1+1e-6&&w<=nz-1+1e-6))return NaN;
  const i=clamp(Math.floor(u),0,nx-2),k=clamp(Math.floor(w),0,nz-2),a=u-i,b=w-k,o=k*nx+i;
  return a+b<=1?h[o]+a*(h[o+1]-h[o])+b*(h[o+nx]-h[o]):h[o+nx+1]+(1-a)*(h[o+nx]-h[o+nx+1])+(1-b)*(h[o+1]-h[o+nx+1]);
}
// Height in the world, or NaN beside the land.
const height=(land,x,z)=>land.y+at(land,x,z);
const slope=(land,i,k)=>{
  const {nx,nz,cell,heights:h}=land,o=k*nx+i,a=i>0?1:0,b=i<nx-1?1:0,c=k>0?1:0,d=k<nz-1?1:0;
  return [(h[o+b]-h[o-a])/((a+b)*cell),(h[o+d*nx]-h[o-c*nx])/((c+d)*cell)];
};
function normal(land,x,z){
  const {nx,nz,cell}=land,u=(x-land.x0)/cell,w=(z-land.z0)/cell;
  if(!(u>=-1e-6&&w>=-1e-6&&u<=nx-1+1e-6&&w<=nz-1+1e-6))return null;
  const i=clamp(Math.floor(u),0,nx-2),k=clamp(Math.floor(w),0,nz-2),a=u-i,b=w-k;
  let gx=0,gz=0;
  for(const [p,q,s] of [[0,0,(1-a)*(1-b)],[1,0,a*(1-b)],[0,1,(1-a)*b],[1,1,a*b]]){const g=slope(land,i+p,k+q);gx+=s*g[0];gz+=s*g[1];}
  const l=1/Math.sqrt(1+gx*gx+gz*gz);return [-gx*l,l,-gz*l];
}
// Corners in the world: position and normal. Corner (i,k) is number k*nx+i.
function mesh(land){
  const {nx,nz}=land,v=new Float32Array(6*nx*nz),t=new Uint32Array(6*(nx-1)*(nz-1));
  for(let k=0,o=0;k<nz-1;k++)for(let i=0;i<nx-1;i++){
    const a=k*nx+i,b=a+1,c=a+nx,d=c+1;
    t[o++]=a;t[o++]=c;t[o++]=b;t[o++]=b;t[o++]=c;t[o++]=d;
  }
  const m={v,t};refresh(land,m,ALL(land));return m;
}
// Writes the corners of a changed rectangle into a mesh that exists.
function refresh(land,m,rect){
  const {nx,nz,cell,heights:h,x0,y,z0}=land,{v}=m,i0=Math.max(0,rect[0]-1),i1=Math.min(nx-1,rect[2]+1),k0=Math.max(0,rect[1]-1),k1=Math.min(nz-1,rect[3]+1);
  if(rect[2]<rect[0])return;
  for(let k=k0;k<=k1;k++){
    const c=k>0?nx:0,d=k<nz-1?nx:0,sz=cell*((c?1:0)+(d?1:0));
    for(let i=i0;i<=i1;i++){
      const o=k*nx+i,a=i>0?1:0,b=i<nx-1?1:0,gx=(h[o+b]-h[o-a])/((a+b)*cell),gz=(h[o+d]-h[o-c])/sz,l=1/Math.sqrt(1+gx*gx+gz*gz);
      const q=6*o;v[q]=x0+i*cell;v[q+1]=y+h[o];v[q+2]=z0+k*cell;v[q+3]=-gx*l;v[q+4]=l;v[q+5]=-gz*l;
    }
  }
}
// For a hand that is still drawing: show() draws the stroke so far and takes the one
// before it back. keep() leaves it on the land, drop() takes it away.
function trial(land){
  let held=null;
  const back=()=>{
    if(!held)return null;
    const {r,old,paint}=held,{nx}=land,w=r[2]-r[0]+1;held=null;
    for(let k=r[1],o=0;k<=r[3];k++,o+=w)land.heights.set(old.subarray(o,o+w),k*nx+r[0]);
    for(const c of Object.keys(land.paint))if(!paint[c])delete land.paint[c];else for(let k=r[1],o=0;k<=r[3];k++,o+=w)land.paint[c].set(paint[c].subarray(o,o+w),k*nx+r[0]);
    land.spec.steps.pop();return r;
  };
  const join=(a,b)=>!a||a[2]<a[0]?b:!b||b[2]<b[0]?a:[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])];
  return {
    show(step){
      const was=back(),v=step.values;check(step.kind,v);
      if(step.kind!=='brush')throw Error('Only a brush can be tried');
      const p=points.read(v[3]);let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9;
      for(let j=0;j<p.length;j+=2){x0=Math.min(x0,p[j]);x1=Math.max(x1,p[j]);z0=Math.min(z0,p[j+1]);z1=Math.max(z1,p[j+1]);}
      const r=around(land,x0-v[1],z0-v[1],x1+v[1],z1+v[1]),w=r[2]-r[0]+1,d=r[3]-r[1]+1;
      const cut=(from,C)=>{const q=new C(Math.max(0,w*d));for(let k=r[1],o=0;k<=r[3];k++,o+=w)q.set(from.subarray(k*land.nx+r[0],k*land.nx+r[2]+1),o);return q;};
      held={r,old:cut(land.heights,Float32Array),paint:Object.fromEntries(Object.entries(land.paint).map(([c,a])=>[c,cut(a,Int8Array)]))};
      return join(was,add(land,step));
    },
    keep(){held=null;},drop(){return back()||NONE;}
  };
}
// Rain. Every cell gives its water to one lower neighbour, and a cell wears down by the
// water that passes times the slope (stream power). The rule is solved from the sea
// upwards in one pass (Braun and Willett, 2013), so long rivers and short gullies grow
// together. What is cut away travels down and settles where the ground gets flat.
// Slopes that are too steep slide (Musgrave, Kolb and Mace, 1989). First on a coarse
// copy of the land for the large valleys, then finer and finer.
// Nothing is lost: cut = settled + carried. rivers is the part of carried that was weighed
// as it left over the edge, run by run. The small rest comes from going over to a finer grid.
function rain(land,amount,seed){
  const {nx,nz,cell,heights:h}=land,long=Math.max(nx,nz),runs=[];
  for(let f=1;;f*=2){runs.unshift(f);if(long/f<200)break;}
  let total=0;for(let o=0;o<h.length;o++)total+=h[o];
  const wet=new Float32Array(h.length),laid=new Float32Array(h.length);
  const start=h.slice();let low=Infinity,high=-Infinity;
  for(const x of h){if(x<low)low=x;if(x>high)high=x;}
  const relief=high-low;let away=0;if(!(relief>0))return;
  runs.forEach((f,turn)=>{
    const last=f===1,w=Math.ceil((nx-1)/f)+1,d=Math.ceil((nz-1)/f)+1;
    const g=f===1?h:coarse(h,nx,nz,f,w,d),was=f===1?null:g.slice();
    const state=flow(g,w,d,cell*f,relief,amount,seed+turn*7717,turn===0?36:last?7:13,turn===0,last);
    away+=state.gone*f*f;
    if(f>1){for(let o=0;o<g.length;o++)was[o]=g[o]-was[o];fine(was,w,d,f,h,nx,nz,1);}
    // Only the finest run tells the cover where water ran and earth settled.
    if(last){wet.set(state.wet);laid.set(state.laid);}
  });
  // What the finest run has settled, together with all that lies higher than before.
  const water=land.flow??=new Uint8Array(h.length),earth=land.settled??=new Uint8Array(h.length);
  let end=0,settled=0,cut=0;
  for(let o=0;o<h.length;o++){
    end+=h[o];const rise=h[o]-start[o];if(rise>0)settled+=rise;else cut-=rise;
    water[o]=clamp(Math.round(wet[o]*255),0,255);
    earth[o]=clamp(Math.round(255*(Math.max(0,rise)/(.02*relief)+laid[o]/(.01*relief))),0,255);
  }
  const area=cell*cell;
  land.erosion={cut:cut*area,settled:settled*area,carried:(total-end)*area,rivers:away*area};
}
// Mean of a small neighbourhood, so that no peak is missed or doubled.
function coarse(h,nx,nz,f,w,d){
  const out=new Float32Array(w*d),r=f>>1;
  for(let k=0;k<d;k++)for(let i=0;i<w;i++){
    let sum=0,n=0;
    for(let b=-r;b<=r;b++)for(let a=-r;a<=r;a++){
      const s=(r+1-Math.abs(a))*(r+1-Math.abs(b)),x=clamp(i*f+a,0,nx-1),z=clamp(k*f+b,0,nz-1);sum+=s*h[z*nx+x];n+=s;
    }
    out[k*w+i]=sum/n;
  }
  return out;
}
// Adds a coarse change to the fine land, smoothly (Catmull and Rom, 1974).
function fine(g,w,d,f,h,nx,nz,gain){
  const W=new Float64Array(4*f);
  for(let j=0;j<f;j++){const t=j/f;W[4*j]=.5*t*(-1+t*(2-t));W[4*j+1]=.5*(2+t*t*(-5+3*t));W[4*j+2]=.5*t*(1+t*(4-3*t));W[4*j+3]=.5*t*t*(t-1);}
  const rows=new Float32Array(d*nx);
  for(let k=0;k<d;k++)for(let i=0;i<nx;i++){
    const c=Math.floor(i/f),q=4*(i-c*f),b=k*w;
    rows[k*nx+i]=W[q]*g[b+Math.max(0,c-1)]+W[q+1]*g[b+c]+W[q+2]*g[b+Math.min(w-1,c+1)]+W[q+3]*g[b+Math.min(w-1,c+2)];
  }
  for(let k=0;k<nz;k++){
    const c=Math.floor(k/f),q=4*(k-c*f),a=Math.max(0,c-1)*nx,b=c*nx,e=Math.min(d-1,c+1)*nx,s=Math.min(d-1,c+2)*nx;
    for(let i=0;i<nx;i++)h[k*nx+i]+=gain*(W[q]*rows[a+i]+W[q+1]*rows[b+i]+W[q+2]*rows[e+i]+W[q+3]*rows[s+i]);
  }
}
function flow(h,w,d,cell,relief,amount,seed,turns,first,last){
  const n=w*d,to=new Int32Array(n),order=new Int32Array(n),donors=new Uint8Array(n),pool=new Uint8Array(n),water=new Float32Array(n),load=new Float32Array(n);
  const level=new Float32Array(n),next=new Int32Array(n),wet=new Float32Array(n),laid=new Float32Array(n),shift=new Float32Array(n);
  const DI=[1,1,0,-1,-1,-1,0,1],DK=[0,1,1,1,0,-1,-1,-1],ON=DI.map((i,j)=>i+DK[j]*w),FAR=DI.map((i,j)=>cell*(i&&DK[j]?1.41421356:1)),NEAR=FAR.map(x=>1/x);
  // Hard and soft ground. Strata of the one and the other give steps in a slope.
  const soft=new Float32Array(n),hold=new Float32Array(n);
  for(let k=0,o=0;k<d;k++)for(let i=0;i<w;i++,o++){const s=7/Math.max(w,d);soft[o]=clamp(1+.9*noise(i*s,k*s,seed+5)+.5*noise(i*s*3.1,k*s*3.1,seed+6),.25,2.2);hold[o]=clamp(1.25-.35*soft[o],.6,1.15);}
  const pace=(first?.034:.05)*amount*(.3+.7*amount);
  const buckets=new Int32Array(4097);let gone=0;
  const flood=()=>{
    // A level that always runs off: each hollow is filled to its lowest rim, from the edge
    // inwards (Barnes, Lehman and Mulla, 2014), in buckets of height instead of a heap.
    let lo=Infinity,hi=-Infinity;for(let o=0;o<n;o++){if(h[o]<lo)lo=h[o];if(h[o]>hi)hi=h[o];}
    const s=4095/Math.max(1e-9,hi-lo),tiny=cell*1e-4;buckets.fill(-1);level.fill(Infinity);
    const put=(o,y)=>{level[o]=y;const b=Math.min(4096,Math.max(0,Math.floor((y-lo)*s)));next[o]=buckets[b];buckets[b]=o;};
    for(let i=0;i<w;i++){put(i,h[i]);put((d-1)*w+i,h[(d-1)*w+i]);}
    for(let k=1;k<d-1;k++){put(k*w,h[k*w]);put(k*w+w-1,h[k*w+w-1]);}
    for(let b=0;b<=4096;b++)while(buckets[b]>=0){
      const o=buckets[b];buckets[b]=next[o];
      const i=o%w,k=(o-i)/w,y=level[o]+tiny;
      for(let j=0;j<8;j++){
        const a=i+DI[j],c=k+DK[j];if(a<0||c<0||a>=w||c>=d)continue;
        const q=o+ON[j];if(level[q]<Infinity)continue;
        const t=h[q]>y?h[q]:y,z=Math.min(4096,Math.max(b,Math.floor((t-lo)*s)));
        level[q]=t;next[q]=buckets[z];buckets[z]=q;
      }
    }
  };
  for(let turn=0;turn<turns;turn++){
    if(first||turn%3===0)flood();else level.set(h);
    donors.fill(0);for(let o=0;o<n;o++)pool[o]=level[o]-h[o]>1e-3*cell?1:0;
    // The steeper the way down, the likelier it is taken. Chance keeps rivers off the eight
    // directions of the grid.
    for(let k=0,o=0;k<d;k++)for(let i=0;i<w;i++,o++){
      const rim=i===0||k===0||i===w-1||k===d-1;let sum=0,best=-1,y=level[o],dice=mix32(Math.imul(o,0x27d4eb2f)^Math.imul(turn+1,0x165667b1)^seed);
      for(let j=0;j<8;j++){
        if(rim&&(i+DI[j]<0||i+DI[j]>=w||k+DK[j]<0||k+DK[j]>=d))continue;
        const q=o+ON[j],s=(y-level[q])*NEAR[j];if(!(s>0))continue;
        const p=s*s*s;sum+=p;dice=Math.imul(dice,0x2c1b3c6d)+0x3c6ef35f>>>0;
        if((dice>>>8)*sum<=p*16777216)best=q;
      }
      to[o]=best;if(best>=0)donors[best]++;
    }
    let count=0;for(let o=0;o<n;o++){water[o]=1;load[o]=0;if(!donors[o])order[count++]=o;}
    for(let c=0;c<count;c++){const o=order[c],q=to[o];if(q<0)continue;water[q]+=water[o];if(!--donors[q])order[count++]=q;}
    // From the sea upwards: cut.
    for(let c=count-1;c>=0;c--){
      const o=order[c],q=to[o];if(q<0)continue;
      const base=pool[q]?level[q]:h[q];if(pool[o]||h[o]<=base)continue;
      const f=pace*soft[o]*Math.sqrt(water[o]),y=(h[o]+f*base)/(1+f);load[o]=h[o]-y;h[o]=y;
    }
    // Downhill: what was cut settles in hollows, and where the slope gets gentle.
    for(let c=0;c<count;c++){
      const o=order[c],q=to[o];let s=load[o];if(!(s>0))continue;
      let put=0;if(pool[o])put=Math.min(s,level[o]-h[o]);
      else if(q>=0){const g=Math.max(0,h[o]-h[q])/cell;put=Math.min(s,.85*s/water[o]*3/(1+30*g*g),.02*relief);}
      h[o]+=put;laid[o]+=put;s-=put;
      if(q>=0)load[q]+=s;else gone+=s;
    }
    // Slides and creep. Each pair of neighbours trades, so nothing is lost.
    // After the last rain the gentle ground gets time to become even.
    for(let pass=0;pass<(!last?2:turn<turns-1?1:8);pass++){
      shift.fill(0);
      // A cell has eight neighbours, so no pair may trade more than a twelfth of what lies between.
      for(let j=0;j<4;j++){
        const on=ON[j],far=FAR[j],inv=1/far,i0=DI[j]<0?1:0,i1=DI[j]>0?w-1:w,k1=DK[j]?d-1:d;
        for(let k=0;k<k1;k++)for(let o=k*w+i0,e=k*w+i1;o<e;o++){
          const q=o+on,drop=h[o]-h[q],size=drop<0?-drop:drop,s=size*inv;
          let m=(pool[o]&pool[q]?.08:.0015+.05/(1+80*s*s))*size;
          if(s>hold[o])m+=.11*(s-hold[o])*far;
          if(drop<0)m=-m;shift[o]-=m;shift[q]+=m;
        }
      }
      for(let o=0;o<n;o++)h[o]+=shift[o];
    }
    for(let o=0;o<n;o++)wet[o]+=Math.sqrt(water[o]);
  }
  // 0 on a crest, 1 in the largest river. Square roots keep the small gullies visible.
  const top=Math.sqrt(Math.sqrt(n*.12)),s=1/turns;
  for(let o=0;o<n;o++)wet[o]=Math.min(1,(Math.sqrt(wet[o]*s)-1)/(top-1));
  return {wet,laid,gone};
}
// What a cover is made of. Colours are linear red, green and blue. rock, grass and snow are
// slopes, as rise over run: where rock comes through, where grass ends, where snow slides off.
const MADE={
  alps:{rock:.86,grass:.74,snow:1.12,sand:0,green:1,craters:0,ripples:0,colours:[[.046,.074,.018],[.140,.124,.042],[.112,.083,.055],[.245,.232,.212],[.090,.085,.081],[.26,.235,.195],[.80,.825,.865]]},
  meadow:{rock:1.25,grass:1.02,snow:1.2,sand:0,green:1,craters:0,ripples:0,colours:[[.050,.084,.020],[.138,.136,.046],[.098,.070,.043],[.235,.222,.198],[.110,.104,.095],[.30,.25,.18],[.80,.825,.865]]},
  desert:{rock:.60,grass:.5,snow:1.1,sand:1,green:0,craters:0,ripples:1,colours:[[.085,.090,.032],[.240,.180,.075],[.300,.172,.092],[.370,.170,.086],[.205,.082,.044],[.470,.300,.155],[.80,.825,.865]]},
  beach:{rock:.95,grass:.85,snow:1.1,sand:-1,green:1,craters:0,ripples:.75,colours:[[.070,.098,.028],[.230,.205,.088],[.190,.145,.092],[.215,.198,.172],[.090,.084,.076],[.545,.455,.325],[.80,.825,.865]]},
  moon:{rock:1.7,grass:.6,snow:1,sand:0,green:0,craters:1,ripples:0,colours:[[.060,.085,.022],[.120,.110,.045],[.128,.124,.118],[.165,.160,.152],[.085,.082,.079],[.14,.135,.128],[.80,.825,.865]]},
  snow:{rock:1.0,grass:.6,snow:1.18,sand:0,green:0,craters:0,ripples:0,colours:[[.050,.078,.018],[.150,.128,.046],[.100,.082,.064],[.150,.145,.140],[.060,.058,.058],[.26,.235,.195],[.81,.835,.875]]}
};
// The numbers of a cover on this land. A line of 0 is found from the lowest and the highest
// place. Heights here are above the flat height y, as in land.heights.
function look(land){
  let low=Infinity,high=-Infinity;for(const h of land.heights){if(h<low)low=h;if(h>high)high=h;}
  const c=land.cover,rise=Math.max(high-low,1e-3),far=1e6;
  if(!c)return {kind:'',low,high,band:.06*rise,snow:far,green:far,layers:.5,stones:.5,made:{...MADE.alps,green:-1}};
  const made={...MADE[c.kind]},auto={alps:[.60,.45],meadow:[far,far],desert:[far,-far],beach:[far,.30],moon:[far,-far],snow:[-far,-far]}[c.kind];
  const line=(given,share)=>given!==0?given-land.y:Math.abs(share)===far?share:low+share*rise;
  // Where a beach reaches below y = 0 there is a sea, and the sand ends a little above it.
  if(c.kind==='beach'&&low+land.y<0&&high+land.y>0)auto[1]=(Math.max(.8,.16*(high+land.y))-land.y-low)/rise;
  // Something grows wherever the film gives a green line.
  if(c.green!==0&&!made.green)made.green=1;
  return {kind:c.kind,low,high,band:.055*rise,snow:line(c.snow,auto[0]),green:line(c.green,auto[1]),layers:c.layers,stones:c.stones,made};
}
// How deep each corner lies between its neighbours, near and wide: -1 on a crest, 1 in a gully.
function hollows(land){
  const {nx,nz,cell,heights:h}=land,out=new Float32Array(h.length),all=ALL(land);
  for(const half of [2,Math.max(5,Math.round(Math.max(nx,nz)/48))]){
    blur(land,all,nx,nz,half);const s=1.1/(half*cell);
    for(let o=0;o<h.length;o++)out[o]+=(spare[o]-h[o])*s;
  }
  for(let o=0;o<h.length;o++)out[o]=clamp(out[o],-1,1);
  return out;
}
// How much grass stands at a place, 0 to 1, by the same limits as the shader.
function grassy(land,view=look(land)){
  const m=view.made,B=view.band,{nx,nz,cell,heights:h}=land,step=(a,b,x)=>smooth((x-a)/(b-a));
  return (x,z)=>{
    const i=Math.round((x-land.x0)/cell),k=Math.round((z-land.z0)/cell);if(i<0||k<0||i>=nx||k>=nz)return 0;
    const o=k*nx+i,[gx,gz]=slope(land,i,k),s=Math.sqrt(gx*gx+gz*gz),y=h[o],e=.3*noise(x*.5,z*.5,9)+.25*noise(x*2.1,z*2.1,8),p=c=>land.paint[c]?land.paint[c][o]/127:0;
    let g=m.green<0?0:m.green*(1-step(-.1,.1,s+.5*e-m.grass))*(m.sand<0?step(-.45*B,.45*B,y-view.green):1-step(-B,B,y-view.green))*(land.flow?1-.85*step(.5,.8,land.flow[o]/255):1)
      *(1-step(-.16*B,.16*B,y-view.snow))*(1+Math.min(0,p('grass')));
    const by=step(.36,.64,Math.max(0,p('grass'))*(1+.5*e));
    for(const c of COVERS)if(c!=='grass')g*=1-step(.30,.58,p(c)*(1+.5*e)+.3*e*(p(c)>0?1:0));
    return clamp(g+(1-g)*by,0,1);
  };
}
// Colours of the corners, for a quick picture without the renderer: the same limits as the
// shader, without its fine detail. base is the paint of a land without a cover.
function colours(land,base=[.4,.4,.4],rect=ALL(land),into,view=look(land)){
  const {nx,nz,heights:h}=land,out=into??new Float32Array(3*nx*nz),[grass,dry,soil,rock,deep,sand,white]=view.made.colours,m=view.made,own=m.green<0;
  const step=(a,b,x)=>smooth((x-a)/(b-a)),c=[0,0,0],lay=(to,w)=>{for(let j=0;j<3;j++)c[j]+=w*(to[j]-c[j]);};
  for(let k=Math.max(0,rect[1]-1);k<=Math.min(nz-1,rect[3]+1);k++)for(let i=Math.max(0,rect[0]-1);i<=Math.min(nx-1,rect[2]+1);i++){
    const o=k*nx+i,[gx,gz]=slope(land,i,k),s=Math.sqrt(gx*gx+gz*gz),y=h[o],B=view.band;
    const e=.30*noise(i*.31,k*.31,9)+.2*noise(i*.09,k*.09,8),wide=noise(i*3.1/nx*8,k*3.1/nx*8,7)*.4;
    if(own)for(let j=0;j<3;j++)c[j]=base[j];else{
      const on=j=>land.paint[j]?1+Math.min(0,land.paint[j][o]/127):1,bed=land.flow?step(.5,.8,land.flow[o]/255):0;
      for(let j=0;j<3;j++)c[j]=soil[j]*(1+.5*e);
      const beach=m.sand<0?1-step(-.45*B,.45*B,y+B*wide-view.green):m.sand;
      lay(sand,beach*on('sand'));
      const r=step(-.13,.13,s+.4*e-m.rock)*on('rock');for(let j=0;j<3;j++)c[j]+=r*(rock[j]*.6+deep[j]*.4-c[j]);
      const g=m.green*(1-step(-.17,.17,s+.5*e-m.grass))*(m.sand<0?1-beach:1-step(-B,B,y+1.9*B*wide-view.green))*(1-.85*bed)*on('grass'),old=clamp(.42+wide+.5*e,0,1);
      for(let j=0;j<3;j++)c[j]+=g*(grass[j]+old*(dry[j]-grass[j])-c[j]);
      lay(white,step(-.5*B,.5*B,y+1.6*B*(wide+e)-view.snow)*(1-step(-.24,.24,s+.5*e-m.snow))*on('snow'));
    }
    for(const j of COVERS){const p=land.paint[j];if(p&&p[o]>0)lay({grass,soil,rock,sand,snow:white}[j],step(.26,.74,p[o]/127*(1+.5*e)+.5*e*(p[o]<126?1:0)));}
    out[3*o]=c[0];out[3*o+1]=c[1];out[3*o+2]=c[2];
  }
  return out;
}
return {make,add,check,look,hollows,grassy,colours,height,normal,mesh,refresh,trial,points,noise,COVERS,KINDS,BRUSHES,STEPS};
});
