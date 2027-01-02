// The pixel work of the photo engine, and nothing else: no files, no Node, no window.
// The same file runs in Node, in its worker threads and in a worker of a browser page.
//
// A picture is a Float32Array with red, green, blue and alpha in turn. Colours are in linear
// light with the primaries of Rec. 2020 and the white D65, multiplied by their alpha. That
// space holds sRGB and Display P3 whole and nearly all of Adobe RGB, its white is the white of
// almost every picture that arrives, and its primaries are real colours, so that the sums
// of a blend stay sensible. Values above one are kept. Nothing is cut before the export.
//
// Every result depends only on the pixels around a place and on where the place lies in the
// whole picture, never on the tile it is worked out in. Wide sums are made of whole numbers,
// because those give the same answer in any order. So tiles match the whole picture bit by bit.
(function(root,make){const api=make();if(typeof module==='object'&&module.exports)module.exports=api;else root.EidPhotoOps=api;})(globalThis,function(){
'use strict';
// ------------------------------------------------------------ colour
const mul=(a,b)=>{const o=[];for(let r=0;r<3;r++)for(let c=0;c<3;c++)o.push(a[r*3]*b[c]+a[r*3+1]*b[3+c]+a[r*3+2]*b[6+c]);return o;};
const by=(m,v)=>[m[0]*v[0]+m[1]*v[1]+m[2]*v[2],m[3]*v[0]+m[4]*v[1]+m[5]*v[2],m[6]*v[0]+m[7]*v[1]+m[8]*v[2]];
function inverse(m){
  const [a,b,c,d,e,f,g,h,i]=m,A=e*i-f*h,B=f*g-d*i,C=d*h-e*g,t=a*A+b*B+c*C;
  if(!(Math.abs(t)>1e-12))throw Error('These primaries do not span a colour space');
  return [A,c*h-b*i,b*f-c*e,B,a*i-c*g,c*d-a*f,C,b*g-a*h,a*e-b*d].map(v=>v/t);
}
const xyz=([x,y])=>[x/y,1,(1-x-y)/y];
// Red, green and blue light to XYZ, from the places of the primaries and the white.
function primaries([r,g,b],w){
  const [R,G,B]=[xyz(r),xyz(g),xyz(b)],m=[R[0],G[0],B[0],R[1],G[1],B[1],R[2],G[2],B[2]],s=by(inverse(m),xyz(w));
  return m.map((v,i)=>v*s[i%3]);
}
const D65=[.3127,.3290],D50=[.3457,.3585];
// Another white (Bradford: Lam, 1985), as profiles of the ICC do it.
const CONE=[.8951,.2664,-.1614,-.7502,1.7135,.0367,.0389,-.0685,1.0296];
function adapt(from,to){const a=by(CONE,from),b=by(CONE,to);return mul(inverse(CONE),mul([b[0]/a[0],0,0,0,b[1]/a[1],0,0,0,b[2]/a[2]],CONE));}
const SPACES={
  'srgb':{red:[.64,.33],green:[.30,.60],blue:[.15,.06],white:D65,curve:'srgb',title:'sRGB'},
  'display-p3':{red:[.68,.32],green:[.265,.69],blue:[.15,.06],white:D65,curve:'srgb',title:'Display P3'},
  'a98-rgb':{red:[.64,.33],green:[.21,.71],blue:[.15,.06],white:D65,curve:563/256,title:'A98 RGB'},
  'rec2020':{red:[.708,.292],green:[.170,.797],blue:[.131,.046],white:D65,curve:'rec2020',title:'Rec. 2020'},
  'prophoto-rgb':{red:[.734699,.265301],green:[.159597,.840403],blue:[.036598,.000105],white:D50,curve:1.8,title:'ROMM RGB'},
  'linear-srgb':{red:[.64,.33],green:[.30,.60],blue:[.15,.06],white:D65,curve:1,title:'Linear sRGB'},
  'linear-rec2020':{red:[.708,.292],green:[.170,.797],blue:[.131,.046],white:D65,curve:1,title:'Linear Rec. 2020'}
};
for(const s of Object.values(SPACES)){
  s.toXYZ=primaries([s.red,s.green,s.blue],s.white);
  if(s.white!==D65)s.toXYZ=mul(adapt(xyz(s.white),xyz(D65)),s.toXYZ);
}
const WORK=SPACES.rec2020,LUMA=WORK.toXYZ.slice(3,6),UNIT=[1,0,0,0,1,0,0,0,1];
// Matrices into and out of the working space. The same space gives exactly nothing to do.
const into=s=>s.toXYZ===WORK.toXYZ||s.toXYZ.every((v,i)=>v===WORK.toXYZ[i])?UNIT:mul(inverse(WORK.toXYZ),s.toXYZ);
const outOf=s=>into(s)===UNIT?UNIT:mul(inverse(s.toXYZ),WORK.toXYZ);

// The scale on which equal steps look about equal: the curve of sRGB, continued above one and
// mirrored below zero. 0 is black, 1 is white, 18 percent grey lies at 0.461.
// A power costs more than everything else in this file. So between 2^low and 2^high a curve is
// read from a table with 2^fine straight pieces in each doubling of the light. The table is made
// by the power itself, and it is off by less than 7 parts in 100 million, about what a 32-bit
// float can hold. Outside of it the power is used.
const F1=new Float32Array(1),U1=new Uint32Array(F1.buffer);
function quick(f,low,high,fine){
  const n=(high-low)*2**fine,X=new Float64Array(n+1),Y=new Float64Array(n+1),S=new Float64Array(n+1),from=2**low,to=2**high,shift=23-fine,base=(low+127)*2**fine;
  for(let i=0;i<=n;i++){X[i]=2**(low+Math.floor(i/2**fine))*(1+i%2**fine/2**fine);Y[i]=f(X[i]);}for(let i=0;i<n;i++)S[i]=(Y[i+1]-Y[i])/(X[i+1]-X[i]);S[n]=S[n-1];
  return x=>{if(!(x>=from&&x<to))return f(x);F1[0]=x;const i=(U1[0]>>>shift)-base;return Y[i]+S[i]*(x-X[i]);};
}
const encode=quick(x=>1.055*Math.pow(x,1/2.4)-.055,-9,7,10),decode=quick(x=>Math.pow((x+.055)/1.055,2.4),-5,3,12);
const enc=x=>x<0?-enc(-x):x<=.0031308?12.92*x:encode(x);
const dec=x=>x<0?-dec(-x):x<=.04045?x/12.92:decode(x);
const B20=.018053968510807,A20=1.09929682680944;
const wide2020=quick(x=>A20*Math.pow(x,.45)-(A20-1),-7,5,10),CURVES=new Map();
const TRANSFER={
  srgb:{enc,dec},
  rec2020:{enc:x=>x<0?-TRANSFER.rec2020.enc(-x):x<B20?4.5*x:wide2020(x),dec:x=>x<0?-TRANSFER.rec2020.dec(-x):x<4.5*B20?x/4.5:Math.pow((x+A20-1)/A20,1/.45)}
};
function transfer(curve){
  if(typeof curve==='string')return TRANSFER[curve];
  if(curve===1)return {enc:x=>x,dec:x=>x};
  if(CURVES.has(curve))return CURVES.get(curve);
  const back=1/curve,e=quick(x=>Math.pow(x,back),-16,2,10),t={enc:x=>x<0?-e(-x):e(x),dec:x=>x<0?-Math.pow(-x,curve):Math.pow(x,curve)};CURVES.set(curve,t);return t;
}
// OKLab (Ottosson, 2020): lightness and two colour axes that keep the hue when lightness moves.
// All three numbers grow together with the cube root of the light. So a and b divided by L stay
// the same when a shadow falls on a thing: that quotient is what the eye calls its colour.
const M1=(()=>{const m=mul([.8189330101,.3618667424,-.1288597137,.0329845436,.9293118715,.0361456387,.0482003018,.2643662691,.6338517070],WORK.toXYZ);
  for(let r=0;r<3;r++){const s=m[r*3]+m[r*3+1]+m[r*3+2];for(let c=0;c<3;c++)m[r*3+c]/=s;}return m;})();
const M2=[.2104542553,.7936177850,1-.2104542553-.7936177850,1.9779984951,-2.4285922050,-1.9779984951+2.4285922050,.0259040371,.7827717662,-.0259040371-.7827717662];
const N1=inverse(M1),N2=inverse(M2);
const [m0,m1,m2,m3,m4,m5,m6,m7,m8]=M1,[n0,n1,n2,n3,n4,n5,n6,n7,n8]=M2,[p0,p1,p2,p3,p4,p5,p6,p7,p8]=N1,[q0,q1,q2,q3,q4,q5,q6,q7,q8]=N2;
function toLab(c){
  const l=Math.cbrt(m0*c[0]+m1*c[1]+m2*c[2]),m=Math.cbrt(m3*c[0]+m4*c[1]+m5*c[2]),s=Math.cbrt(m6*c[0]+m7*c[1]+m8*c[2]);
  c[0]=n0*l+n1*m+n2*s;c[1]=n3*l+n4*m+n5*s;c[2]=n6*l+n7*m+n8*s;
}
function fromLab(c){
  let l=q0*c[0]+q1*c[1]+q2*c[2],m=q3*c[0]+q4*c[1]+q5*c[2],s=q6*c[0]+q7*c[1]+q8*c[2];l*=l*l;m*=m*m;s*=s*s;
  c[0]=p0*l+p1*m+p2*s;c[1]=p3*l+p4*m+p5*s;c[2]=p6*l+p7*m+p8*s;
}
const [LR,LG,LB]=LUMA,luma=c=>LR*c[0]+LG*c[1]+LB*c[2];
// A colour as it is written in the code, six digits of sRGB, in working light.
const SRGB_IN=into(SPACES.srgb);
function hex(t){
  const m=/^#?([\da-f]{6})$/i.exec(t);if(!m)throw Error('Write a colour with six digits, like #c65a33');
  return by(SRGB_IN,[0,2,4].map(i=>dec(parseInt(m[1].slice(i,i+2),16)/255)));
}
const clamp=(x,a,b)=>x<a?a:x>b?b:x;
const smooth=(a,b,x)=>{if(a===b)return x<a?0:1;const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// Whole-number noise: the same place gives the same value, in any tile and on any machine.
function hash(x,y,s){
  let h=Math.imul(x|0,0x27d4eb2d)^Math.imul(y|0,0x165667b1)^Math.imul(s|0,0x9e3779b1);
  h=Math.imul(h^h>>>15,0x85ebca6b);h=Math.imul(h^h>>>13,0xc2b2ae35);return (h^h>>>16)>>>0;
}

// ------------------------------------------------------------ what an edit does to one colour
// Each maker takes the values of the edit and gives a function (colour, x, y) that changes the
// colour in place. x and y are points of the picture as it was opened.
// Monotone cubic through points (Fritsch and Carlson, 1980). It never swings past a point.
function spline(pts){
  const n=pts.length,X=pts.map(p=>p[0]),Y=pts.map(p=>p[1]),d=[],m=[];
  for(let i=0;i<n-1;i++)d.push((Y[i+1]-Y[i])/(X[i+1]-X[i]));
  for(let i=0;i<n;i++){
    if(!i)m.push(d[0]);else if(i===n-1)m.push(d[n-2]);
    else if(d[i-1]*d[i]<=0)m.push(0);
    else{const a=X[i]-X[i-1],b=X[i+1]-X[i],w1=2*b+a,w2=b+2*a;m.push((w1+w2)/(w1/d[i-1]+w2/d[i]));}
  }
  return x=>{
    // Above the last point the curve goes on as steeply as it ended, so bright light stays apart.
    if(x>=X[n-1])return Y[n-1]+Math.max(m[n-1],0)*(x-X[n-1]);
    if(x<=X[0])return x<0&&X[0]<=0?Y[0]+m[0]*(x-X[0]):X[0]>0?Math.max(Y[0]+m[0]*(x-X[0]),Math.min(Y[0],0)):Y[0]+m[0]*(x-X[0]);
    let i=0;while(x>X[i+1])i++;
    const h=X[i+1]-X[i],t=(x-X[i])/h,u=1-t;
    return Y[i]*u*u*(1+2*t)+m[i]*h*t*u*u+Y[i+1]*t*t*(3-2*t)-m[i+1]*h*t*t*u;
  };
}
// f works on the looks-equal scale. Which channels it changes: all three, one, or only the light.
function onScale(f,channel){
  const k={red:0,green:1,blue:2}[channel];
  if(channel==='light')return c=>{const y=luma(c);if(y<=0)return;const r=Math.max(0,dec(f(enc(y))))/y;c[0]*=r;c[1]*=r;c[2]*=r;};
  if(k!==undefined)return c=>{c[k]=dec(f(enc(c[k])));};
  return c=>{c[0]=dec(f(enc(c[0])));c[1]=dec(f(enc(c[1])));c[2]=dec(f(enc(c[2])));};
}
// The colour of a glowing body (Krystek, 1985), in the even colour plane of 1960.
function glow(t){return [(.860117757+1.54118254e-4*t+1.28641212e-7*t*t)/(1+8.42420235e-4*t+7.08145163e-7*t*t),(.317398726+4.22806245e-5*t+4.20481691e-8*t*t)/(1-2.89741816e-5*t+1.61456053e-7*t*t)];}
function whiteOf(kelvin,tint){
  const [u,v]=glow(kelvin),[a,b]=glow(kelvin*1.001),l=Math.hypot(a-u,b-v),s=tint/3000;
  // Across the line of glowing bodies lies green on one side and magenta on the other.
  const U=u+(b-v)/l*s,V=v-(a-u)/l*s,d=2*U-8*V+4;return xyz([3*U/d,2*V/d]);
}
const through=m=>m===UNIT?()=>{}:c=>{const a=c[0],b=c[1],d=c[2];c[0]=m[0]*a+m[1]*b+m[2]*d;c[1]=m[3]*a+m[4]*b+m[5]*d;c[2]=m[6]*a+m[7]*b+m[8]*d;};
// The dyed colour of a pixel: a and b divided by L. Close to black that quotient means nothing.
const MAKE={
  exposure({stops}){const g=Math.pow(2,stops);return c=>{c[0]*=g;c[1]*=g;c[2]*=g;};},
  white({kelvin,tint}){
    if(kelvin===6504&&!tint)return ()=>{};
    return through(mul(inverse(WORK.toXYZ),mul(adapt(whiteOf(kelvin,tint),whiteOf(6504,0)),WORK.toXYZ)));
  },
  contrast({amount,pivot}){
    // Two bends that meet at the pivot with the slope g and end with the slope 1/g (Schlick, 1994).
    // Above white it goes on with that last slope, so no bright value falls onto another one.
    const g=Math.pow(2,amount/100),p=enc(pivot/100),bend=(u,s)=>u/((s-1)*(1-u)+1);
    return onScale(t=>t<=0?t/g:t>=1?1+(t-1)/g:t<p?p*bend(t/p,g):1-(1-p)*bend((1-t)/(1-p),g),'all');
  },
  curve({points,channel}){const f=spline(points.map(p=>[p[0]/100,p[1]/100]));return onScale(f,channel);},
  levels({black,white,gamma,low,high,channel}){
    const b=black/100,w=white/100,l=low/100,h=high/100,g=1/gamma;
    return onScale(t=>{let u=(t-b)/(w-b);if(u<0)u=b>0?0:u;else if(g!==1)u=Math.pow(u,g);return l+(h-l)*u;},channel);
  },
  saturation({amount}){const s=1+amount/100;return c=>{if(s===1)return;toLab(c);c[1]*=s;c[2]*=s;fromLab(c);};},
  vibrance({amount}){
    // Pale colours move most, strong ones hardly, and skin (a hue near 55 degrees) half as much.
    const k=amount/100;
    return c=>{if(!k)return;toLab(c);const L=c[0];if(L<=1e-4){fromLab(c);return;}const s=Math.hypot(c[1],c[2])/L;if(s<1e-7){fromLab(c);return;}
      const warm=(c[1]*.574+c[2]*.819)/(s*L),skin=1-.5*smooth(.8,.98,warm),g=Math.max(0,1+k*skin*Math.exp(-s*s*22));c[1]*=g;c[2]*=g;fromLab(c);};
  },
  hsl({hex:h,hue,saturation,lightness,width}){
    const t=hex(h);toLab(t);const len=Math.hypot(t[1],t[2]),ux=t[1]/len,uy=t[2]/len,cs=Math.cos(hue*Math.PI/180),sn=Math.sin(hue*Math.PI/180);
    const half=width/2*Math.PI/180,end=half*1.6,S=saturation/100,V=lightness/100;
    return c=>{toLab(c);const L=c[0],a=c[1],b=c[2],C=Math.hypot(a,b);if(L>1e-4&&C>1e-7){
      const away=Math.abs(Math.atan2(ux*b-uy*a,ux*a+uy*b)),w=(1-smooth(half*.5,end,away))*smooth(.015,.07,C/L);
      if(w>0){const g=Math.max(0,1+S*w),cw=1+(cs-1)*w,sw=sn*w,r=Math.hypot(cw,sw)||1,x=(a*cw-b*sw)/r*g,y=(a*sw+b*cw)/r*g,q=Math.pow(2,V*w*.5);c[0]=L*q;c[1]=x*q;c[2]=y*q;}}
      fromLab(c);};
  },
  recolor({fromHex,toHex}){
    // The chosen colour becomes the other one, and everything near it moves along. Folds, weave
    // and light stay, because only the quotient a/L, b/L is turned and stretched and the light
    // is scaled by one number. White shine has no colour to turn, so it stays white.
    const f=hex(fromHex),t=hex(toHex);toLab(f);toLab(t);
    const k=t[0]/Math.max(f[0],1e-3),fx=f[1]/f[0],fy=f[2]/f[0],tx=t[1]/Math.max(t[0],1e-3),ty=t[2]/Math.max(t[0],1e-3),ff=fx*fx+fy*fy;
    let A=ff>0?(tx*fx+ty*fy)/ff:0,B=ff>0?(ty*fx-tx*fy)/ff:0;const z=Math.hypot(A,B);if(z>4){A*=4/z;B*=4/z;}
    // A grey thing has no hue that could be turned. Its new colour is added instead.
    const w=smooth(.0009,.0049,ff),ax=tx-(A*fx-B*fy)*w,ay=ty-(B*fx+A*fy)*w;
    return c=>{toLab(c);const L=c[0];if(L>1e-5){const x=c[1]/L,y=c[2]/L,M=L*k;c[0]=M;c[1]=((A*x-B*y)*w+(1-w)*x+ax-(1-w)*fx)*M;c[2]=((B*x+A*y)*w+(1-w)*y+ay-(1-w)*fy)*M;}fromLab(c);};
  },
  monochrome({red,green,blue}){const s=red+green+blue,r=red/s,g=green/s,b=blue/s;return c=>{c[0]=c[1]=c[2]=r*c[0]+g*c[1]+b*c[2];};},
  vignette({amount,size,softness,roundness},z){
    const {x,y,w,h,turn}=z.frame,cx=x+w/2,cy=y+h/2,a=turn*Math.PI/180,cs=Math.cos(a),sn=Math.sin(a),q=roundness/100,R=Math.hypot(w,h)/2;
    const from=size/100*(1-softness/200),to=size/100+softness/100*(1.02-size/100)+1e-3,e=amount/50;
    return (c,X,Y)=>{const u=(X-cx)*cs-(Y-cy)*sn,v=(X-cx)*sn+(Y-cy)*cs,box=Math.hypot(u/w,v/h)*Math.SQRT2,round=Math.hypot(u,v)/R,g=Math.pow(2,e*smooth(from,to,box+(round-box)*q));c[0]*=g;c[1]*=g;c[2]*=g;};
  },
  grain({amount,size,color,seed},z){
    // Clumps of silver of one size, seen through a soft dot. A smaller view averages them.
    const cell=Math.max(size,z.k),s=amount/100*.085/.55*(size/cell),tone=color/100;
    const at=(X,Y,n)=>{const x=X/cell,y=Y/cell,i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;let t=0;
      for(let b=-1;b<2;b++){const wy=b<0?.5*(1-v)*(1-v):b>0?.5*v*v:.75-(v-.5)*(v-.5);
        for(let a=-1;a<2;a++){const wx=a<0?.5*(1-u)*(1-u):a>0?.5*u*u:.75-(u-.5)*(u-.5),h=hash(i+a,j+b,n);t+=wx*wy*((h&65535)+(h>>>16)-65535)*(Math.sqrt(6)/65535);}}
      return t;};
    return (c,X,Y)=>{const e=enc(Math.max(0,luma(c))),w=s*(.35+.65*Math.sqrt(Math.max(0,4*Math.min(e,1)*(1-Math.min(e,1))))),n=at(X,Y,seed);
      for(let i=0;i<3;i++){const d=tone?n*(1-tone)+tone*at(X,Y,seed+101*(i+1)):n;c[i]=c[i]>=0?Math.max(0,dec(enc(c[i])+d*w)):c[i];}};
  }
};
const C=new Float64Array(3);
// Runs such a function over a piece of picture. Colours are taken out of their alpha first.
function point(f,b,w,h,x0,y0,k){
  for(let j=0,i=0;j<h;j++){const Y=(y0+j+.5)*k;for(let x=0;x<w;x++,i+=4){
    const a=b[i+3];if(a===0)continue;
    if(a===1){C[0]=b[i];C[1]=b[i+1];C[2]=b[i+2];f(C,(x0+x+.5)*k,Y);b[i]=C[0];b[i+1]=C[1];b[i+2]=C[2];}
    else{C[0]=b[i]/a;C[1]=b[i+1]/a;C[2]=b[i+2]/a;f(C,(x0+x+.5)*k,Y);b[i]=C[0]*a;b[i+1]=C[1]*a;b[i+2]=C[2]*a;}
  }}
}

// ------------------------------------------------------------ blending
// A mode takes the colour below, b, and the colour above, s, and leaves the blend in s.
// Linear light: normal, multiply, add, difference. The looks-equal scale: screen, overlay, soft
// light, as in every program with layers. Their formulas only hold from 0 to 1, so what lies
// above one is set aside and added again. OKLab: luminosity and colour.
const scaled=f=>(b,s)=>{for(let i=0;i<3;i++){const x=enc(b[i]),y=enc(s[i]),u=clamp(x,0,1),v=clamp(y,0,1);s[i]=dec(f(u,v)+(x-u)+(f===SCREEN?y-v:0));}};
const SCREEN=(b,s)=>b+s-b*s;
const overlay=(b,s)=>b<=.5?2*b*s:1-2*(1-b)*(1-s);
// Soft light as the W3C writes it in "Compositing and Blending", 2015.
const soft=(b,s)=>s<=.5?b-(1-2*s)*b*(1-b):b+(2*s-1)*((b<=.25?((16*b-12)*b+4)*b:Math.sqrt(b))-b);
const V=new Float64Array(3);
// The light of one and the dye of the other.
function dyed(light,dye,out){V[0]=dye[0];V[1]=dye[1];V[2]=dye[2];toLab(V);const d=V[0]>1e-5?V[0]:0,x=d?V[1]/d:0,y=d?V[2]/d:0;V[0]=light[0];V[1]=light[1];V[2]=light[2];toLab(V);const L=V[0];V[1]=x*L;V[2]=y*L;fromLab(V);out[0]=V[0];out[1]=V[1];out[2]=V[2];}
const BLEND={
  normal:null,
  multiply:(b,s)=>{s[0]*=b[0];s[1]*=b[1];s[2]*=b[2];},
  add:(b,s)=>{s[0]+=b[0];s[1]+=b[1];s[2]+=b[2];},
  difference:(b,s)=>{s[0]=Math.abs(b[0]-s[0]);s[1]=Math.abs(b[1]-s[1]);s[2]=Math.abs(b[2]-s[2]);},
  screen:scaled(SCREEN),overlay:scaled(overlay),'soft light':scaled(soft),
  luminosity:(b,s)=>dyed(s,b,s),color:(b,s)=>dyed(b,s,s)
};
const SPACE_OF_BLEND={normal:'linear light',multiply:'linear light',add:'linear light',difference:'linear light',screen:'perceptual scale',overlay:'perceptual scale','soft light':'perceptual scale',luminosity:'OKLab',color:'OKLab'};
const P=new Float64Array(3),Q=new Float64Array(3);
// Lays s over d. cover is a mask of one number a pixel, or null. Where the picture below is clear,
// the layer shows its own colour, and where both are there, the mode decides (Porter and Duff,
// 1984; W3C Compositing).
function over(d,s,cover,opacity,mode){
  const f=BLEND[mode];
  for(let i=0,n=0;i<d.length;i+=4,n++){
    const m=cover?cover[n]*opacity:opacity,a=s[i+3]*m;if(a<=0)continue;const q=1-a,g=d[i+3];
    if(!f||g<=0){d[i]=s[i]*m+d[i]*q;d[i+1]=s[i+1]*m+d[i+1]*q;d[i+2]=s[i+2]*m+d[i+2]*q;}
    else{
      P[0]=d[i]/g;P[1]=d[i+1]/g;P[2]=d[i+2]/g;const t=s[i+3];Q[0]=s[i]/t;Q[1]=s[i+1]/t;Q[2]=s[i+2]/t;f(P,Q);
      const both=a*g,alone=(1-g)*m;
      d[i]=Q[0]*both+s[i]*alone+d[i]*q;d[i+1]=Q[1]*both+s[i+1]*alone+d[i+1]*q;d[i+2]=Q[2]*both+s[i+2]*alone+d[i+2]*q;
    }
    d[i+3]=g===1?1:a+g*q;
  }
}
// Puts a corrected picture r in place of d, as far as the mask says. Nothing gets more solid.
function mix(d,r,cover,opacity,mode){
  const f=BLEND[mode];
  for(let i=0,n=0;i<d.length;i+=4,n++){
    const m=cover?cover[n]*opacity:opacity;if(m<=0)continue;
    if(f&&d[i+3]>0&&r[i+3]>0){const g=d[i+3],t=r[i+3];P[0]=d[i]/g;P[1]=d[i+1]/g;P[2]=d[i+2]/g;Q[0]=r[i]/t;Q[1]=r[i+1]/t;Q[2]=r[i+2]/t;f(P,Q);r[i]=Q[0]*t;r[i+1]=Q[1]*t;r[i+2]=Q[2]*t;}
    if(m>=1){d[i]=r[i];d[i+1]=r[i+1];d[i+2]=r[i+2];d[i+3]=r[i+3];}
    else for(let c=0;c<4;c++)d[i+c]+=(r[i+c]-d[i+c])*m;
  }
}

// ------------------------------------------------------------ filters
// A filter gets a piece that is m pixels larger on every side, and gives the piece itself.
// n is how many numbers belong to one pixel.
function slices(sigma){
  // Five moving averages come very close to a bell curve (Kovesi, 2010).
  const ideal=Math.sqrt(12*sigma*sigma/5+1);let low=Math.floor(ideal);if(low%2===0)low--;low=Math.max(1,low);
  const few=clamp(Math.round((12*sigma*sigma-5*low*low-20*low-15)/(-4*low-4)),0,5);
  return [0,1,2,3,4].map(i=>(i<few?low:low+2)>>1);
}
const NARROW=5;
const reach=sigma=>sigma<.18?0:sigma<=NARROW?Math.ceil(sigma*3.5):slices(sigma).reduce((a,b)=>a+b,0);
function gauss(src,W,H,m,sigma,n){
  const w=W-2*m,h=H-2*m,out=new Float32Array(w*h*n);
  if(sigma<.18){for(let y=0;y<h;y++)out.set(src.subarray(((y+m)*W+m)*n,((y+m)*W+m+w)*n),y*w*n);return out;}
  if(sigma<=NARROW){
    const r=m,k=new Float64Array(2*r+1);let t=0;for(let i=-r;i<=r;i++)t+=k[i+r]=Math.exp(-i*i/(2*sigma*sigma));for(let i=0;i<k.length;i++)k[i]/=t;
    const a=new Float64Array(w*H*n);
    if(n===4)for(let y=0;y<H;y++)for(let x=0;x<w;x++){let p=0,q=0,s=0,t=0,at=(y*W+x)*4;for(let i=0;i<k.length;i++,at+=4){const v=k[i];p+=v*src[at];q+=v*src[at+1];s+=v*src[at+2];t+=v*src[at+3];}const o=(y*w+x)*4;a[o]=p;a[o+1]=q;a[o+2]=s;a[o+3]=t;}
    else for(let y=0;y<H;y++)for(let x=0;x<w;x++)for(let c=0;c<n;c++){let s=0,at=(y*W+x)*n+c;for(let i=0;i<k.length;i++,at+=n)s+=k[i]*src[at];a[(y*w+x)*n+c]=s;}
    const sum=new Float64Array(w*n); // Whole rows at a time: that is how the memory lies.
    for(let y=0;y<h;y++){sum.fill(0);for(let i=0;i<k.length;i++){const v=k[i],at=(y+i)*w*n;for(let x=0;x<sum.length;x++)sum[x]+=v*a[at+x];}out.set(sum,y*w*n);}
    return out;
  }
  // Whole numbers of 1/2^22, so that a running sum gives the same value wherever it began.
  const U=4194304,R=slices(sigma);let a=new Float64Array(W*H*n),b=new Float64Array(W*H*n);
  for(let i=0;i<a.length;i++)a[i]=Math.round(clamp(src[i],-65504,65504)*U);
  const run=(from,to,start,step,count,r)=>{
    // Where the piece ends nothing is known. The m pixels around it are there to be used up.
    let s=0;const d=2*r+1;for(let i=0;i<d;i++)s+=from[start+i*step];
    for(let i=r;i<count-r;i++){to[start+i*step]=Math.round(s/d);if(i+1<count-r)s+=from[start+(i+r+1)*step]-from[start+(i-r)*step];}
  };
  let gone=0;
  for(const r of R){for(let y=0;y<H;y++)for(let c=0;c<n;c++)run(a,b,(y*W+gone)*n+c,n,W-2*gone,r);gone+=r;[a,b]=[b,a];}
  gone=0;
  for(const r of R){for(let x=m;x<W-m;x++)for(let c=0;c<n;c++)run(a,b,(gone*W+x)*n+c,W*n,H-2*gone,r);gone+=r;[a,b]=[b,a];}
  for(let y=0;y<h;y++)for(let x=0;x<w*n;x++)out[y*w*n+x]=a[((y+m)*W+m)*n+x]/U;
  return out;
}
// Averages over a square, of whole numbers. The sums stay below 2^53 and are therefore exact.
function box(src,W,H,r){
  const a=new Float64Array(W*H),out=new Float64Array(W*H);
  for(let y=0;y<H;y++){let s=0;for(let x=0;x<2*r+1;x++)s+=src[y*W+x];for(let x=r;x<W-r;x++){a[y*W+x]=s;if(x+1<W-r)s+=src[y*W+x+r+1]-src[y*W+x-r];}}
  for(let x=r;x<W-r;x++){let s=0;for(let y=0;y<2*r+1;y++)s+=a[y*W+x];for(let y=r;y<H-r;y++){out[y*W+x]=s;if(y+1<H-r)s+=a[(y+r+1)*W+x]-a[(y-r)*W+x];}}
  return out;
}
// The large shapes of light without the texture on them: inside each window the picture is a
// straight line of itself, flat where little happens and exact at edges (Lee, 1980; with the
// lines of all windows averaged as He, Sun and Tang do, 2010). Edges stay, so there is no halo.
// Gives the two numbers of the line, slope and height, for the piece without its 2r pixels of border.
function shapes(t,W,H,r,eps){
  const S=65536,q=new Float64Array(W*H),q2=new Float64Array(W*H),area=(2*r+1)**2;
  for(let i=0;i<q.length;i++){const v=Math.round(clamp(t[i],0,2)*S);q[i]=v;q2[i]=v*v;}
  const m=box(q,W,H,r),v=box(q2,W,H,r),U=1048576,w=W-2*r,h=H-2*r,A=new Float64Array(w*h),B=new Float64Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y+r)*W+x+r,mean=m[i]/area/S,va=Math.max(0,v[i]/area/S/S-mean*mean),a=va/(va+eps);A[y*w+x]=Math.round(a*U);B[y*w+x]=Math.round((1-a)*mean*U);}
  const a=box(A,w,h,r),b=box(B,w,h,r),e=w-2*r,f=h-2*r,out=new Float32Array(e*f*2);
  for(let y=0;y<f;y++)for(let x=0;x<e;x++){const i=(y+r)*w+x+r,o=(y*e+x)*2;out[o]=a[i]/area/U;out[o+1]=b[i]/area/U;}
  return out;
}
// Draws a smooth small piece up by q. The piece has 2 pixels more on every side than w/q by h/q.
function enlarge(s,w,h,q,n){
  if(q===1){const W=w+4,o=new Float32Array(w*h*n);for(let y=0;y<h;y++)o.set(s.subarray(((y+2)*W+2)*n,((y+2)*W+2+w)*n),y*w*n);return o;}
  const W=Math.ceil(w/q)+4,T=[];for(let i=0;i<q;i++){const u=(i+.5)/q-.5,k=Math.floor(u),t=u-k;T.push([k+1,SHARP(1+t),SHARP(t),SHARP(1-t),SHARP(2-t)]);}
  const rows=new Map(),line=y=>{let r=rows.get(y);if(r)return r;r=new Float64Array(w*n);for(let x=0;x<w;x++){const [k,a,b,c,d]=T[x%q];let i=(y*W+(x-x%q)/q+k)*n;for(let e=0;e<n;e++,i++)r[x*n+e]=a*s[i]+b*s[i+n]+c*s[i+2*n]+d*s[i+3*n];}rows.set(y,r);return r;},o=new Float32Array(w*h*n);
  for(let y=0;y<h;y++){const [k,a,b,c,d]=T[y%q],v=(y-y%q)/q+k,A=line(v),B=line(v+1),D=line(v+2),F=line(v+3);for(let x=0;x<w*n;x++)o[y*w*n+x]=a*A[x]+b*B[x]+c*D[x]+d*F[x];}
  return o;
}
const clear=(s,i)=>{const a=s[i+3];return a>0?enc(Math.max(0,LR*s[i]+LG*s[i+1]+LB*s[i+2])/a):0;};
const AREA={
  // A wide blur comes ready made from the engine, which works it out on a smaller picture.
  blur:{wide:(p,k)=>p.radius/k,margin:(p,k)=>reach(p.radius/k),run:(s,W,H,m,p,z)=>gauss(s,W,H,m,p.radius/z.k,4)},
  sharpen:{
    margin:(p,k)=>Math.max(1,reach(p.radius/k)),
    run(s,W,H,m,p,z){
      const t=new Float32Array(W*H);for(let i=0;i<t.length;i++)t[i]=clear(s,i*4);
      const sigma=p.radius/z.k,w=W-2*m,h=H-2*m,out=new Float32Array(w*h*4),b=sigma<.18?null:gauss(t,W,H,m,sigma,1),g=p.amount/100,lim=p.threshold/100;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const i=(y+m)*W+x+m,o=(y*w+x)*4,v=t[i];let r=1;
        if(b&&v>0){
          let d=v-b[y*w+x];d=Math.abs(d)<=lim?0:d-Math.sign(d)*lim;
          // An edge may not grow past its neighbours by more than a little. That is what a halo is.
          let lo=v,hi=v;for(let q=-1;q<2;q++)for(let e=-1;e<2;e++){const n=t[i+q*W+e];if(n<lo)lo=n;if(n>hi)hi=n;}
          const n=clamp(v+d*g,lo-.015-.08*(hi-lo),hi+.015+.08*(hi-lo));r=Math.max(0,dec(n))/dec(v);
        }
        for(let c=0;c<3;c++)out[o+c]=s[i*4+c]*r;out[o+3]=s[i*4+3];
      }
      return out;
    }
  },
  tone:{
    // Highlights and shadows are judged by the large shapes, so small contrast stays as it is.
    // z.shapes gives them, one line for each pixel.
    shapes:(p,k,z)=>p.highlights||p.shadows?Math.max(1,Math.round(.018*Math.max(z.W,z.H)/k)):0,
    margin:()=>0,
    run(s,w,h,m,p,z){
      const out=new Float32Array(w*h*4),line=z.shapes,hi=p.highlights/100*1.3,sh=p.shadows/100*1.6,wh=p.whites/100*.8,bl=p.blacks/100*.09;
      for(let i=0,j=0;i<out.length;i+=4,j+=2){
        const v=clear(s,i);let g=1;
        if(line){const t=clamp(line[j]*clamp(v,0,2)+line[j+1],0,2);g=Math.pow(2,hi*smooth(.4,.95,t)+sh*(1-smooth(.1,.62,t)));}
        if((wh||bl)&&v>0){const a=dec(Math.max(0,v+bl*(1-smooth(0,.38,v))));g*=a/dec(v)*Math.pow(2,wh*smooth(.45,1,v));}
        out[i]=s[i]*g;out[i+1]=s[i+1]*g;out[i+2]=s[i+2]*g;out[i+3]=s[i+3];
      }
      return out;
    }
  }
};

// ------------------------------------------------------------ shapes, strokes and masks
// How much of each pixel a closed outline covers, exact to the area (the signed area sums of
// Levien's font-rs, 2016). loops: lists of x, y in pixels of the result.
function raster(loops,x0,y0,w,h){
  const acc=new Float64Array(w*h+1),out=new Float32Array(w*h);
  const edge=(ax,ay,bx,by)=>{
    if(ay===by)return;let dir=1;if(ay>by){dir=-1;[ax,ay,bx,by]=[bx,by,ax,ay];}
    const dx=(bx-ax)/(by-ay);let x=ax;if(ay<0){x-=ay*dx;ay=0;}
    for(let y=Math.floor(ay);y<Math.min(h,Math.ceil(by));y++){
      const line=y*w,dy=Math.min(y+1,by)-Math.max(y,ay),next=x+dx*dy,d=dy*dir;let a=x<next?x:next,b=x<next?next:x;
      // Left of the piece the whole row is covered from its first pixel on, right of it nothing is.
      if(b<=0)acc[line]+=d;
      else if(a<w){
        if(a<0||b>w){ // The part of the edge outside the piece is taken apart from the part inside.
          const span=b-a,l=Math.max(0,-a),r=Math.max(0,b-w);acc[line]+=d*l/span;const f=d*(span-l-r)/span;put(line,Math.max(a,0),Math.min(b,w),f);
        }else put(line,a,b,d);
      }
      x=next;
    }
  };
  // Inside a row the sum runs to the end of the row only. What is left over there is taken back.
  const put=(line,a,b,d)=>{
    const i=Math.floor(a),n=Math.ceil(b);
    const add=(k,v)=>{if(k<w)acc[line+k]+=v;};
    if(n<=i+1){const m=(a+b)/2-i;add(i,d*(1-m));add(i+1,d*m);return;}
    const s=1/(b-a),f=a-i,o=.5*s*(1-f)*(1-f),e=b-n+1,z=.5*s*e*e;add(i,d*o);
    if(n===i+2)add(i+1,d*(1-o-z));
    else{const p=s*(1.5-f);add(i+1,d*(p-o));for(let k=i+2;k<n-1;k++)add(k,d*s);const q=p+(n-i-3)*s;add(n-1,d*(1-q-z));}
    add(n,d*z);
  };
  for(const l of loops)for(let i=0,n=l.length;i<n;i+=2){const j=(i+2)%n;edge(l[i]-x0,l[i+1]-y0,l[j]-x0,l[j+1]-y0);}
  for(let y=0;y<h;y++){let s=0;for(let x=0;x<w;x++){s+=acc[y*w+x];out[y*w+x]=Math.min(65536,Math.round(Math.abs(s)*65536))/65536;}}
  return out;
}
// Outlines of simple things. Round corners are four quarter circles.
function rectangle(x,y,w,h,round,turn){
  const r=Math.min(round,w/2,h/2),pts=[],cx=x+w/2,cy=y+h/2,a=turn*Math.PI/180,cs=Math.cos(a),sn=Math.sin(a);
  const put=(u,v)=>pts.push(cx+(u-cx)*cs-(v-cy)*sn,cy+(u-cx)*sn+(v-cy)*cs);
  if(r<=0){put(x,y);put(x+w,y);put(x+w,y+h);put(x,y+h);return pts;}
  const n=Math.max(4,Math.ceil(Math.sqrt(r)*4));
  for(const [px,py,q] of [[x+w-r,y+r,-1],[x+w-r,y+h-r,0],[x+r,y+h-r,1],[x+r,y+r,2]])for(let i=0;i<=n;i++){const t=(q+i/n)*Math.PI/2;put(px+r*Math.cos(t),py+r*Math.sin(t));}
  return pts;
}
function oval(cx,cy,w,h,turn){
  const n=Math.max(32,Math.ceil(Math.sqrt(Math.max(w,h))*11)),pts=[],a=turn*Math.PI/180,cs=Math.cos(a),sn=Math.sin(a);
  for(let i=0;i<n;i++){const t=i/n*2*Math.PI,u=w/2*Math.cos(t),v=h/2*Math.sin(t);pts.push(cx+u*cs-v*sn,cy+u*sn+v*cs);}
  return pts;
}
// A brush that is drawn along a path. Within one stroke the strongest touch counts, so that
// slow hands leave no beads. Several strokes build up. points: x, y and pressure in turn.
function strokes(list,x0,y0,w,h,k){
  const out=new Float32Array(w*h);
  for(const {points:p,radius,hardness,flow,erase} of list){
    const one=new Float32Array(w*h),core=hardness/100,f=flow/100,soft=Math.max(.5*k,0);
    for(let i=0;i<p.length;i+=3){
      const j=i+3<p.length?i+3:i;if(j===i&&p.length>3)break;
      const ax=p[i],ay=p[i+1],bx=p[j],by=p[j+1],ra=radius*p[i+2],rb=radius*p[j+2],R=Math.max(ra,rb)+soft,dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy;
      const X0=Math.max(0,Math.floor((Math.min(ax,bx)-R)/k-x0-.5)),X1=Math.min(w-1,Math.ceil((Math.max(ax,bx)+R)/k-x0-.5)),Y0=Math.max(0,Math.floor((Math.min(ay,by)-R)/k-y0-.5)),Y1=Math.min(h-1,Math.ceil((Math.max(ay,by)+R)/k-y0-.5));
      for(let y=Y0;y<=Y1;y++){const Y=(y+y0+.5)*k;for(let x=X0;x<=X1;x++){
        const X=(x+x0+.5)*k,t=l>0?clamp(((X-ax)*dx+(Y-ay)*dy)/l,0,1):0,r=ra+(rb-ra)*t,d=Math.hypot(X-ax-dx*t,Y-ay-dy*t);if(d>=r+soft)continue;
        const c=r<=0?0:core>=.995?clamp((r-d)/k+.5,0,1):1-smooth(r*core,r,d),n=y*w+x;if(c>one[n])one[n]=c;
      }}
    }
    for(let i=0;i<out.length;i++)if(one[i]>0)out[i]=erase?out[i]*(1-one[i]*f):1-(1-out[i])*(1-one[i]*f);
  }
  return out;
}
// Brightest (or darkest) value within a round reach, without rounding off soft edges.
function spread(src,W,H,m,radius,n){
  const sign=radius<0?-1:1,R=Math.abs(radius),w=W-2*m,h=H-2*m,low=Math.floor(R),f=R-low;
  const disc=r=>{
    const out=new Float32Array(w*h).fill(-Infinity),max=new Float32Array(W*H);let last=-1;
    for(let d=r;d>=0;d--){
      const half=Math.floor(Math.sqrt(r*r-d*d)+1e-9);
      if(half!==last){last=half;rows(half);}
      for(const e of d?[-d,d]:[0])for(let y=0;y<h;y++){const a=(y+m+e)*W+m,b=y*w;for(let x=0;x<w;x++){const v=max[a+x];if(v>out[b+x])out[b+x]=v;}}
    }
    // The largest of a moving window in a fixed number of steps (van Herk, 1992).
    function rows(c){const s=2*c+1,l=new Float32Array(W),g=new Float32Array(W);for(let y=0;y<H;y++){const a=y*W;
      for(let x=0;x<W;x++)l[x]=x%s===0?sign*src[a+x]:Math.max(l[x-1],sign*src[a+x]);
      for(let x=W-1;x>=0;x--)g[x]=x===W-1||x%s===s-1?sign*src[a+x]:Math.max(g[x+1],sign*src[a+x]);
      for(let x=m;x<W-m;x++)max[a+x]=Math.max(g[x-c],l[x+c]);}}
    return out;
  };
  const a=disc(low),b=f>0?disc(low+1):a;for(let i=0;i<a.length;i++)a[i]=sign*(a[i]+(b[i]-a[i])*f);
  return a;
}
// A selection of its own, before it is joined with the mask so far.
const PICK={
  // The dye is compared, not the brightness: a fold in shadow belongs to the jacket as much as a
  // lit one. light says how much a difference in brightness counts beside that. Very dark places
  // have no certain dye, so there the quotient is held back.
  color:(p)=>{const t=hex(p.hex);toLab(t);const w=p.light/100,a=p.range/100,b=a+p.soft/100;return c=>{toLab(c);const q=t[0]/Math.max(c[0],.12),d=Math.hypot(c[1]*q-t[1],c[2]*q-t[2],(c[0]-t[0])*w);return 1-smooth(a,b,d);};},
  light:(p)=>{const a=p.from/100,b=p.to/100,s=p.soft/100;return c=>{const t=enc(Math.max(0,luma(c)));return (a<=0?1:smooth(a-s,a,t))*(b>=100/100?1:1-smooth(b,b+s,t));};}
};
function pick(f,b,w,h){const o=new Float32Array(w*h);for(let i=0;i<o.length;i++){const a=b[i*4+3];if(!(a>0))continue;C[0]=b[i*4]/a;C[1]=b[i*4+1]/a;C[2]=b[i*4+2]/a;o[i]=f(C)*Math.min(1,a);}return o;}
function ramp(p,x0,y0,w,h,k){
  const o=new Float32Array(w*h),dx=p.x2-p.x1,dy=p.y2-p.y1,l=dx*dx+dy*dy;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const X=(x+x0+.5)*k-p.x1,Y=(y+y0+.5)*k-p.y1;o[y*w+x]=p.radius?1-smooth(p.inner/100,1,Math.hypot(X,Y)/p.radius):smooth(0,1,(X*dx+Y*dy)/l);}
  return o;
}
function join(a,b,how,invert){
  for(let i=0;i<b.length;i++){const v=invert?1-b[i]:b[i],o=a?a[i]:0;b[i]=how==='add'?(o>v?o:v):how==='subtract'?o*(1-v):o*v;}
  return b;
}
// A colour that turns into another one, mixed in OKLab so that the middle does not go grey.
function gradient(p,x0,y0,w,h,k){
  const a=hex(p.fromHex),b=hex(p.toHex);toLab(a);toLab(b);const o=new Float32Array(w*h*4),dx=p.x2-p.x1,dy=p.y2-p.y1,l=dx*dx+dy*dy;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const X=(x+x0+.5)*k-p.x1,Y=(y+y0+.5)*k-p.y1,t=clamp(p.shape==='radial'?Math.sqrt((X*X+Y*Y)/l):(X*dx+Y*dy)/l,0,1),i=(y*w+x)*4;
    C[0]=a[0]+(b[0]-a[0])*t;C[1]=a[1]+(b[1]-a[1])*t;C[2]=a[2]+(b[2]-a[2])*t;fromLab(C);o[i]=C[0];o[i+1]=C[1];o[i+2]=C[2];o[i+3]=1;
  }
  return o;
}
function paint(color,cover){const o=new Float32Array(cover.length*4);for(let i=0;i<cover.length;i++){const a=cover[i];if(a){o[i*4]=color[0]*a;o[i*4+1]=color[1]*a;o[i*4+2]=color[2]*a;o[i*4+3]=a;}}return o;}

// ------------------------------------------------------------ another size, another place
// Mitchell and Netravali's two curves (1988). Smaller pictures get the soft one, which leaves no
// ring beside a bright edge in linear light. Moved and enlarged ones get the sharp one, which
// gives every pixel back unchanged when it lands on a pixel.
const cubic=(B,Cc)=>{const a=(12-9*B-6*Cc)/6,b=(-18+12*B+6*Cc)/6,c=(6-2*B)/6,d=(-B-6*Cc)/6,e=(6*B+30*Cc)/6,f=(-12*B-48*Cc)/6,g=(8*B+24*Cc)/6;
  return x=>{x=Math.abs(x);return x<1?(a*x+b)*x*x+c:x<2?((d*x+e)*x+f)*x+g:0;};};
const SOFT=cubic(1/3,1/3),SHARP=cubic(0,.5);
function taps(centre,f){
  const k=f>1.0001?SOFT:SHARP,r=2*Math.max(1,f),from=Math.ceil(centre-r-.5),to=Math.floor(centre+r-.5),w=[];let s=0;
  for(let i=from;i<=to;i++){const v=k((i+.5-centre)/Math.max(1,f));w.push(v);s+=v;}
  let a=0,b=w.length;while(a<b-1&&Math.abs(w[a])<1e-12)a++;while(b>a+1&&Math.abs(w[b-1])<1e-12)b--;
  return {from:from+a,w:w.slice(a,b).map(v=>v/s)};
}
// map: source x = a*x + b*y + c, source y = d*x + e*y + f, for the middle of each pixel.
// need says which part of the source that takes, and resample does it. get(x,y,w,h) gives RGBA
// with the border repeated outside the source.
function resample(get,map,x0,y0,w,h){
  const [a,b,c,d,e,f]=map,out=new Float32Array(w*h*4);
  const whole=v=>Math.abs(v-Math.round(v))<1e-9;
  if(a===1&&e===1&&!b&&!d&&whole(c)&&whole(f))return get(x0+Math.round(c),y0+Math.round(f),w,h);
  const keep=(o,r,g,bl,al)=>{
    // The curve may overshoot. Alpha may not, and a colour may not be stronger than its alpha.
    if(al<=0){out[o]=out[o+1]=out[o+2]=out[o+3]=0;return;}
    if(al>.999999){out[o]=r/al;out[o+1]=g/al;out[o+2]=bl/al;out[o+3]=1;}else{out[o]=r;out[o+1]=g;out[o+2]=bl;out[o+3]=al;}
  };
  if(!b&&!d){
    const X=[],Y=[];for(let x=0;x<w;x++)X.push(taps(a*(x+x0+.5)+c,Math.abs(a)));for(let y=0;y<h;y++)Y.push(taps(e*(y+y0+.5)+f,Math.abs(e)));
    const lx=Math.min(...X.map(t=>t.from)),hx=Math.max(...X.map(t=>t.from+t.w.length)),ly=Math.min(...Y.map(t=>t.from)),hy=Math.max(...Y.map(t=>t.from+t.w.length)),W=hx-lx,s=get(lx,ly,W,hy-ly),q=new Float64Array(w*(hy-ly)*4);
    for(let y=0;y<hy-ly;y++)for(let x=0;x<w;x++){const t=X[x],o=(y*w+x)*4;let i=(y*W+t.from-lx)*4,r=0,g=0,l=0,al=0;for(const v of t.w){r+=v*s[i];g+=v*s[i+1];l+=v*s[i+2];al+=v*s[i+3];i+=4;}q[o]=r;q[o+1]=g;q[o+2]=l;q[o+3]=al;}
    for(let y=0;y<h;y++){const t=Y[y];for(let x=0;x<w;x++){let i=((t.from-ly)*w+x)*4,r=0,g=0,l=0,al=0;for(const v of t.w){r+=v*q[i];g+=v*q[i+1];l+=v*q[i+2];al+=v*q[i+3];i+=w*4;}keep((y*w+x)*4,r,g,l,al);}}
    return out;
  }
  const fx=Math.max(1,Math.hypot(a,b)),fy=Math.max(1,Math.hypot(d,e)),rx=Math.ceil(2*fx)+2,ry=Math.ceil(2*fy)+2;
  let lx=Infinity,hx=-Infinity,ly=Infinity,hy=-Infinity;
  for(const u of [x0+.5,x0+w-.5])for(const v of [y0+.5,y0+h-.5]){const X=a*u+b*v+c,Y=d*u+e*v+f;lx=Math.min(lx,X);hx=Math.max(hx,X);ly=Math.min(ly,Y);hy=Math.max(hy,Y);}
  lx=Math.floor(lx)-rx;ly=Math.floor(ly)-ry;const W=Math.ceil(hx)+rx-lx,H=Math.ceil(hy)+ry-ly,s=get(lx,ly,W,H);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x+x0+.5,v=y+y0+.5,X=taps(a*u+b*v+c,fx),Y=taps(d*u+e*v+f,fy);let r=0,g=0,l=0,al=0;
    for(let j=0;j<Y.w.length;j++){const q=Y.w[j];let i=((Y.from-ly+j)*W+X.from-lx)*4;for(const p of X.w){const t=p*q;r+=t*s[i];g+=t*s[i+1];l+=t*s[i+2];al+=t*s[i+3];i+=4;}}
    keep((y*w+x)*4,r,g,l,al);
  }
  return out;
}

// ------------------------------------------------------------ repairs
// Moves a piece of skin or wall onto another place so that its edge meets the edge there: the
// difference along the border is carried inwards as smoothly as a soap film hangs in a bent
// wire (Perez, Gangnet and Blake, 2003). d is the difference at every pixel, free tells which
// pixels have to be found. It works from coarse to fine, so large repairs are quick too.
function film(d,free,w,h,n){
  if(w>24&&h>24){
    const W=(w+1)>>1,H=(h+1)>>1,e=new Float64Array(W*H*n),g=new Uint8Array(W*H);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){let c=0;const o=y*W+x;for(let j=0;j<2;j++)for(let i=0;i<2;i++){const X=2*x+i,Y=2*y+j;if(X>=w||Y>=h||free[Y*w+X])continue;c++;for(let q=0;q<n;q++)e[o*n+q]+=d[(Y*w+X)*n+q];}
      if(c)for(let q=0;q<n;q++)e[o*n+q]/=c;else g[o]=1;}
    film(e,g,W,H,n);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(free[y*w+x])for(let q=0;q<n;q++)d[(y*w+x)*n+q]=e[((y>>1)*W+(x>>1))*n+q];
  }
  const size=Math.max(w,h),over=2/(1+Math.sin(Math.PI/Math.max(3,Math.min(size,48)))),rounds=w>24&&h>24?60:400;
  for(let t=0;t<rounds;t++){
    let most=0;
    for(let red=0;red<2;red++)for(let y=0;y<h;y++)for(let x=(y+red)&1;x<w;x+=2){
      const i=y*w+x;if(!free[i])continue;
      for(let q=0;q<n;q++){let s=0,c=0;if(x){s+=d[(i-1)*n+q];c++;}if(x<w-1){s+=d[(i+1)*n+q];c++;}if(y){s+=d[(i-w)*n+q];c++;}if(y<h-1){s+=d[(i+w)*n+q];c++;}
        const v=(s/c-d[i*n+q])*over;d[i*n+q]+=v;const a=v<0?-v:v;if(a>most)most=a;}
    }
    if(most<1e-6)break;
  }
}
// to and from hold the same piece of picture at the two places, on the looks-equal scale, three
// numbers a pixel. cover is the brush. gives the healed piece. free is where the brush is at all.
function heal(to,from,cover,w,h){
  const free=new Uint8Array(w*h),d=new Float64Array(w*h*3);for(let i=0;i<free.length;i++)free[i]=cover[i]>0?1:0;
  // One noisy pixel on the border would draw a streak. So the border is read through a small window
  // that never looks under the brush.
  const r=3;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(free[i])continue;
    let near=false;for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]])if(x+a>=0&&x+a<w&&y+b>=0&&y+b<h&&free[(y+b)*w+x+a])near=true;
    const R=near?r:0;let c=0;for(let j=-R;j<=R;j++)for(let k=-R;k<=R;k++){const X=x+k,Y=y+j;if(X<0||Y<0||X>=w||Y>=h||free[Y*w+X])continue;const q=Y*w+X;c++;for(let p=0;p<3;p++)d[i*3+p]+=to[q*3+p]-from[q*3+p];}
    for(let p=0;p<3;p++)d[i*3+p]/=c;}
  film(d,free,w,h,3);
  const out=new Float32Array(w*h*3);for(let i=0;i<free.length;i++)for(let p=0;p<3;p++)out[i*3+p]=free[i]?from[i*3+p]+d[i*3+p]:to[i*3+p];
  return out;
}
// The place nearby whose surroundings look most like the surroundings of the mark. The shifts around
// midX, midY are tried in a fixed order, so the answer is always the same. t holds the window
// on the looks-equal scale, bad marks the pixels under the brush. ring lists [x,y] around it,
// inside it the pixels that will be replaced. size is how far the whole search goes. spots, from
// standout, says where the picture has a freckle or a crumb of its own. A good edge is not enough:
// without it a freckle that lies well inside the clean piece would be copied onto the mark.
function match(t,bad,W,H,ring,inside,midX,midY,reachX,reachY,step,size=reachX,spots=null){
  let best=null,least=Infinity;
  for(let dy=midY-reachY;dy<=midY+reachY;dy+=step)shift:for(let dx=midX-reachX;dx<=midX+reachX;dx+=step){
    for(const [x,y] of inside){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=W||Y>=H||bad[Y*W+X])continue shift;}
    let m0=0,m1=0,m2=0,s=0,n=0;
    for(const [x,y] of ring){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=W||Y>=H||bad[Y*W+X])continue shift;const a=(Y*W+X)*3,b=(y*W+x)*3,p=t[a]-t[b],q=t[a+1]-t[b+1],r=t[a+2]-t[b+2];m0+=p;m1+=q;m2+=r;s+=p*p+q*q+r*r;n++;}
    // The even part of the difference is healed away later, so it counts little. Shape counts.
    const even=(m0*m0+m1*m1+m2*m2)/n,far=Math.hypot(dx,dy)/size,score=(s-even+even*.15)/n+far*1e-4;if(score>=least)continue;
    let most=0;if(spots){for(const [x,y] of inside){const v=spots.map[(y+dy)*W+x+dx];if(v>most)most=v;}most=Math.max(0,most-spots.limit);}
    if(score+most*most<least){least=score+most*most;best=[dx,dy];}
  }
  return best;
}
// How far every pixel stands out from what lies around it: a little blur against a wide one, both
// blind to what is under the brush. Nine tenths of the ring around the mark set the limit. In
// cloth or grass that is high, because there everything stands out, and on skin it is low.
function standout(t,bad,W,H,ring,sigma){
  const blur=s=>{
    const r=Math.ceil(s*3),g=Array.from({length:2*r+1},(_,i)=>Math.exp(-.5*((i-r)/s)**2)),o=new Float64Array(W*H*4),q=new Float64Array(W*H*4);
    for(let i=0;i<W*H;i++)if(!bad[i]){q[i*4]=t[i*3];q[i*4+1]=t[i*3+1];q[i*4+2]=t[i*3+2];q[i*4+3]=1;}
    const pass=(a,b,step,size,at)=>{for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x,p=at(x,y);for(let j=Math.max(-r,-p);j<=Math.min(r,size-1-p);j++){const w=g[j+r],c=(i+j*step)*4;for(let e=0;e<4;e++)b[i*4+e]+=w*a[c+e];}}};
    pass(q,o,1,W,x=>x);q.fill(0);pass(o,q,W,H,(x,y)=>y);return q;
  };
  const a=blur(1),b=blur(sigma),map=new Float32Array(W*H);
  for(let i=0;i<map.length;i++){const u=a[i*4+3],v=b[i*4+3];if(!(u>1e-6&&v>1e-6))continue;let s=0;for(let e=0;e<3;e++)s+=(a[i*4+e]/u-b[i*4+e]/v)**2;map[i]=Math.sqrt(s);}
  const own=ring.map(([x,y])=>map[y*W+x]).sort((p,q)=>p-q);return {map,limit:own[Math.floor(own.length*.9)]??0};
}
// Fills a hole from the edge inwards with pieces of the surroundings, each piece the one that fits
// what is already there best, and overlapping pieces averaged (after Efros and Leung, 1999, and
// Wexler, Shechtman and Irani, 2004). Every candidate is tried, in order. It starts on a
// small picture and is refined twice on the large one.
function rebuild(t,hole,W,H,check){
  const out=Float64Array.from(t),R=3;
  const small=Math.max(W,H)>64;let guess=null;
  if(small){
    const w=W>>1,h=H>>1,a=new Float64Array(w*h*3),b=new Uint8Array(w*h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){let c=0;for(let j=0;j<2;j++)for(let i=0;i<2;i++){const q=(2*y+j)*W+2*x+i;if(hole[q])continue;c++;for(let p=0;p<3;p++)a[(y*w+x)*3+p]+=t[q*3+p];}if(c<4)b[y*w+x]=1;if(c)for(let p=0;p<3;p++)a[(y*w+x)*3+p]/=c;}
    guess=rebuild(a,b,w,h,check);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(hole[y*W+x]){const q=Math.min(h-1,y>>1)*w+Math.min(w-1,x>>1);for(let p=0;p<3;p++)out[(y*W+x)*3+p]=guess.at[q*3+p];}
  }else{
    const d=Float64Array.from(t);film(d,hole,W,H,3);out.set(d);
  }
  const good=new Uint8Array(W*H),spots=[],need=[];
  for(let y=R;y<H-R;y++)for(let x=R;x<W-R;x++){let any=0;for(let j=-R;j<=R;j++)for(let i=-R;i<=R;i++)any|=hole[(y+j)*W+x+i];if(!any){good[y*W+x]=1;spots.push(y*W+x);}else if((x+y)%2===0||!small)need.push(y*W+x);}
  if(!spots.length)throw Error('There is not enough picture around this place to build from');
  // A large window is searched around the place found on the small picture, a small one whole.
  const from=new Int32Array(W*H).fill(-1);
  if(guess)for(const q of need){const x=q%W,y=(q-x)/W,c=Math.min(guess.h-1,y>>1)*guess.w+Math.min(guess.w-1,x>>1);
    // Only every second place was looked up there, like the squares of a chess board. Its neighbour knows.
    let g=guess.from[c];for(const d of [1,-1,guess.w,-guess.w])if(g<0)g=guess.from[c+d]??-1;if(g>=0){const gx=g%guess.w,gy=(g-gx)/guess.w;from[q]=clamp(gy*2+(y&1),R,H-R-1)*W+clamp(gx*2+(x&1),R,W-R-1);}}
  for(let round=0;round<(small?3:6);round++){
    const sum=new Float64Array(W*H*3),weight=new Float64Array(W*H);
    for(const [step,q] of need.entries()){
      if(check&&step%512===0)check();let least=Infinity,best=-1;
      const test=s=>{let e=0;for(let j=-R;j<=R&&e<least;j++)for(let i=-R;i<=R;i++){const a=(q+j*W+i)*3,b=(s+j*W+i)*3,l=hole[q+j*W+i]?.5:1,p=out[a]-t[b],u=out[a+1]-t[b+1],v=out[a+2]-t[b+2];e+=l*(p*p+u*u+v*v);}if(e<least){least=e;best=s;}};
      if(from[q]>=0&&small){const x=from[q]%W,y=(from[q]-x)/W;for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){const X=x+i,Y=y+j;if(X>=R&&Y>=R&&X<W-R&&Y<H-R&&good[Y*W+X])test(Y*W+X);}}
      if(best<0)for(const s of spots)test(s);
      from[q]=best;const g=1/(1e-4+least);
      for(let j=-R;j<=R;j++)for(let i=-R;i<=R;i++){const a=q+j*W+i;if(!hole[a])continue;const u=g*Math.exp(-(i*i+j*j)/6),b=best+j*W+i;weight[a]+=u;for(let p=0;p<3;p++)sum[a*3+p]+=u*t[b*3+p];}
    }
    for(let i=0;i<hole.length;i++)if(hole[i]&&weight[i])for(let p=0;p<3;p++)out[i*3+p]=sum[i*3+p]/weight[i];
  }
  return {at:out,from,w:W,h:H};
}

// ------------------------------------------------------------ the one step to the eye
// "plain" leaves the picture as it is. "film" bends linear light of a render the way a negative
// and its print do: grey stays grey, bright light eases towards white and loses colour there.
function display(curve,contrast){
  if(curve==='plain')return null;
  const g=1.24*Math.pow(2,contrast/100);
  return c=>{
    const y=luma(c);if(y<=0){c[0]=c[1]=c[2]=0;return;}
    const ev=Math.log2(y/.18),grip=ev*(g-Math.max(0,g-1)*(1-1/Math.sqrt(1+(ev/3.7)**2))),odds=Math.pow(2,Math.min(80,grip))*(.18/.82),t=odds/(1+odds);
    const keep=.97*(1-.35*smooth(.5,1,t));for(let i=0;i<3;i++)c[i]=t*(1+(c[i]/y-1)*keep);
  };
}
// Brings a colour that the target cannot show back to its edge. Negative light is taken out by
// going towards grey of the same brightness, which keeps the hue. Then what is above one is cut.
function fit(c,y,tally){
  const low=Math.min(c[0],c[1],c[2]);
  if(low<-1e-6&&y>0){const g=Math.min(y,1),s=g/(g-low);if(low<-.002)tally.gamut++;for(let i=0;i<3;i++)c[i]=g+(c[i]-g)*s;}
  if(c[0]>1.0005||c[1]>1.0005||c[2]>1.0005)tally.white++;
  for(let i=0;i<3;i++)c[i]=clamp(c[i],0,1);
}
// Everything about the way out that deliver needs, from plain values: {profile, depth, channels,
// display: {curve, contrast, gain}, background, dither}. Light for an EXR takes no display step.
function target(t){
  const s=SPACES[t.profile==='grey'?'srgb':t.profile],d=t.display,show=d&&display(d.curve,d.contrast),gain=d?d.gain:1;
  return {matrix:outOf(s),curve:transfer(t.profile==='grey'?'srgb':s.curve),depth:t.depth,channels:t.channels,coded:t.depth===32&&!/^linear-/.test(t.profile),behind:hex(t.background||'ffffff'),dither:!!t.dither&&t.depth===8,
    show:show||gain!==1?c=>{if(gain!==1){c[0]*=gain;c[1]*=gain;c[2]*=gain;}if(show)show(c);}:null};
}
// Works a piece out into whole numbers or floats of the target. how: {matrix, curve, depth, grey,
// channels 1|3|4, show (the display step), behind (colour under clear places), dither}.
// Less than one step of noise, fixed to its place, keeps a soft sky from falling into bands. A
// value that lies exactly on a step is left exactly there.
function deliver(b,w,h,x0,y0,how,tally){
  const n=how.channels,top=how.depth===8?255:65535,out=how.depth===8?new Uint8Array(w*h*n):how.depth===16?new Uint16Array(w*h*n):new Float32Array(w*h*n),f=how.matrix,t=how.curve,flat=how.behind,seen=how.depth===32;
  for(let y=0,i=0,o=0;y<h;y++)for(let x=0;x<w;x++,i+=4,o+=n){
    let a=b[i+3];a=a>1?1:a;
    if(a>=1){C[0]=b[i];C[1]=b[i+1];C[2]=b[i+2];}
    else if(n===4){if(a<=0){continue;}if(seen&&!how.show){C[0]=b[i];C[1]=b[i+1];C[2]=b[i+2];}else{C[0]=b[i]/a;C[1]=b[i+1]/a;C[2]=b[i+2]/a;}}
    else if(how.show&&a>0){C[0]=b[i]/a;C[1]=b[i+1]/a;C[2]=b[i+2]/a;}
    else{C[0]=b[i]+flat[0]*(1-a);C[1]=b[i+1]+flat[1]*(1-a);C[2]=b[i+2]+flat[2]*(1-a);}
    if(how.show){how.show(C);if(a<1&&n!==4)for(let c=0;c<3;c++)C[c]=C[c]*a+flat[c]*(1-a);}
    const light=luma(C);
    if(f!==UNIT){const r=C[0],g=C[1],l=C[2];C[0]=f[0]*r+f[1]*g+f[2]*l;C[1]=f[3]*r+f[4]*g+f[5]*l;C[2]=f[6]*r+f[7]*g+f[8]*l;}
    if(n===1)C[0]=C[1]=C[2]=light;
    if(seen){const s=how.show&&n===4?a:1;for(let c=0;c<Math.min(n,3);c++)out[o+c]=(how.coded?t.enc(C[c]):C[c])*s;if(n===4)out[o+3]=a;continue;}
    fit(C,light,tally);
    const d=how.dither?(hash(x+x0,y+y0,7)/4294967296-.5)*.96:0;
    for(let c=0;c<Math.min(n,3);c++){const v=t.enc(C[c])*top,r=Math.round(v);
      out[o+c]=Math.abs(v-r)<.004?r:clamp(Math.round(v+d),0,top);}
    if(n===4)out[o+3]=Math.round(a*top);
  }
  return out;
}
return {mul,by,inverse,primaries,adapt,xyz,D65,D50,SPACES,WORK,UNIT,LUMA,into,outOf,enc,dec,transfer,toLab,fromLab,luma,hex,clamp,smooth,hash,spline,whiteOf,MAKE,point,BLEND,SPACE_OF_BLEND,over,mix,AREA,gauss,reach,box,shapes,enlarge,clear,spread,
  raster,rectangle,oval,strokes,PICK,pick,ramp,join,gradient,paint,resample,taps,film,heal,match,standout,rebuild,display,fit,target,deliver};
});
