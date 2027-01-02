// Colour profiles of the ICC (specification ICC.1:2022), read and written in our own code.
// Read: displays and pictures made of three primaries with curves or tables, grey ones, and
// table-based ones for red, green and blue. Written: our own small profiles of version 4.
'use strict';
const O=require('./ops');
const PCS=[.9642,1,.8249]; // The white of the connection space, as profiles write it.
const s15=(b,p)=>b.readInt32BE(p)/65536,fixed=v=>Math.round(v*65536);
function tags(b){
  if(b.length<132||b.toString('latin1',36,40)!=='acsp')throw Error('This colour profile is damaged');
  const t=new Map(),n=b.readUInt32BE(128);if(n>100||132+12*n>b.length)throw Error('This colour profile is damaged');
  for(let i=0;i<n;i++){const p=132+12*i,at=b.readUInt32BE(p+4),size=b.readUInt32BE(p+8);if(at+size>b.length)throw Error('This colour profile is damaged');t.set(b.toString('latin1',p,p+4),b.subarray(at,at+size));}
  return t;
}
function title(t){
  const b=t.get('desc');if(!b)return 'unnamed profile';const kind=b.toString('latin1',0,4);
  if(kind==='desc')return b.toString('latin1',12,12+Math.max(0,b.readUInt32BE(8)-1)).replace(/\0.*$/s,'');
  if(kind==='mluc'&&b.readUInt32BE(8)){const l=b.readUInt32BE(20),p=b.readUInt32BE(24);let s='';for(let i=0;i+1<l;i+=2)s+=String.fromCharCode(b.readUInt16BE(p+i));return s.replace(/\0/g,'');}
  return 'unnamed profile';
}
// A curve tag to a function from the number in the file (0 to 1) to light, and its length.
function curve(b,p=0){
  const kind=b.toString('latin1',p,p+4);
  if(kind==='curv'){
    const n=b.readUInt32BE(p+8),size=12+2*n;if(!n)return {f:x=>x,size:12};
    if(n===1){const g=b.readUInt16BE(p+12)/256;return {f:x=>x<=0?0:Math.pow(x,g),size};}
    const t=Float64Array.from({length:n},(_,i)=>b.readUInt16BE(p+12+2*i)/65535);return {f:table(t),size};
  }
  if(kind==='para'){
    const type=b.readUInt16BE(p+8),n=[1,3,4,5,7][type];if(!n)throw Error('This colour profile uses a curve of an unknown kind');
    const [g,a=1,B=0,c=0,d=0,e=0,f=0]=Array.from({length:n},(_,i)=>s15(b,p+12+4*i)),P=x=>x<=0?0:Math.pow(x,g);
    const F=[P,x=>x>=-B/a?P(a*x+B):0,x=>x>=-B/a?P(a*x+B)+c:c,x=>x>=d?P(a*x+B):c*x,x=>x>=d?P(a*x+B)+e:c*x+f][type];
    return {f:F,size:12+4*n};
  }
  throw Error('This colour profile uses a curve of an unknown kind');
}
const table=t=>x=>{const v=Math.max(0,Math.min(1,x))*(t.length-1),i=Math.min(t.length-2,Math.floor(v));return t.length<2?t[0]:t[i]+(t[i+1]-t[i])*(v-i);};
const D65=O.xyz(O.D65),HOME=O.mul(O.inverse(O.WORK.toXYZ),O.adapt(PCS,D65)),AWAY=O.mul(O.adapt(D65,PCS),O.WORK.toXYZ);
const lab=c=>{const y=(c[0]+16)/116,x=y+c[1]/500,z=y-c[2]/200,f=t=>t>6/29?t*t*t:(t-4/29)*108/841;return [PCS[0]*f(x),PCS[1]*f(y),PCS[2]*f(z)];};
// Colours through a grid, straight between the eight corners.
function grid(t,n,outs){
  const step=[n[1]*n[2]*outs,n[2]*outs,outs];
  return c=>{
    const at=[],rest=[];for(let i=0;i<3;i++){const v=Math.max(0,Math.min(1,c[i]))*(n[i]-1),k=Math.min(Math.max(0,n[i]-2),Math.floor(v));at.push(k);rest.push(v-k);}
    const o=new Array(outs).fill(0);
    for(let q=0;q<8;q++){let w=1,p=0;for(let i=0;i<3;i++){const u=q>>i&1;w*=u?rest[i]:1-rest[i];p+=(at[i]+(n[i]>1?u:0))*step[i];}if(w)for(let j=0;j<outs;j++)o[j]+=w*t[p+j];}
    return o;
  };
}
function tabled(b,space){
  const kind=b.toString('latin1',0,4),ins=b[8],outs=b[9];if(ins!==3||outs!==3)throw Error('This table-based colour profile has '+ins+' inks. Convert the picture to an RGB profile first');
  const white=space==='Lab ';
  if(kind==='mft1'||kind==='mft2'){
    const n=b[10],wide=kind==='mft2',a=wide?b.readUInt16BE(48):256,z=wide?b.readUInt16BE(50):256,max=wide?65535:255;let p=wide?52:48;
    const take=k=>{const t=new Float64Array(k);for(let i=0;i<k;i++)t[i]=(wide?b.readUInt16BE(p+2*i):b[p+i])/max;p+=k*(wide?2:1);return t;};
    const A=[0,1,2].map(()=>table(take(a))),G=grid(take(n**3*3),[n,n,n],3),Z=[0,1,2].map(()=>table(take(z)));
    // Lab of 16 bits is written in the older way, where 100 is 0xFF00.
    const s=wide?65535/65280:1;
    return c=>{const o=G(c.map((v,i)=>A[i](v))).map((v,i)=>Z[i](v));return white?lab([o[0]*100*s,o[1]*255*s-128,o[2]*255*s-128]):o.map(v=>v*(1+32767/32768));};
  }
  if(kind==='mAB '){
    const [pB,pM,pMc,pC,pA]=[12,16,20,24,28].map(i=>b.readUInt32BE(i)),set=p=>{if(!p)return null;const r=[];for(let i=0;i<3;i++){const c=curve(b,p);r.push(c.f);p+=c.size+3&~3;}return r;};
    const A=set(pA),M=set(pMc),B=set(pB),m=pM?Array.from({length:12},(_,i)=>s15(b,pM+4*i)):null;let G=null;
    if(pC){const n=[b[pC],b[pC+1],b[pC+2]],w=b[pC+16],k=n[0]*n[1]*n[2]*3,t=new Float64Array(k);for(let i=0;i<k;i++)t[i]=w===2?b.readUInt16BE(pC+20+2*i)/65535:b[pC+20+i]/255;G=grid(t,n,3);}
    return c=>{let v=c;if(A)v=v.map((x,i)=>A[i](x));if(G)v=G(v);if(M)v=v.map((x,i)=>M[i](x));if(m)v=[0,1,2].map(i=>m[i*3]*v[0]+m[i*3+1]*v[1]+m[i*3+2]*v[2]+m[9+i]);if(B)v=v.map((x,i)=>B[i](x));
      return white?lab([v[0]*100,v[1]*255-128,v[2]*255-128]):v.map(x=>x*(1+32767/32768));};
  }
  throw Error('This colour profile holds a table of an unknown kind');
}
// Gives {title, curves: three functions, matrix into the working space} or {title, whole: a
// function from three numbers to working light}, or for grey {title, grey: true, curves}.
function read(b){
  const t=tags(b),space=b.toString('latin1',16,20),pcs=b.toString('latin1',20,24),name=title(t);
  if(space==='CMYK')throw Error('The picture uses the ink profile "'+name+'". Pictures in inks (CMYK) cannot be opened yet. Convert it to RGB first');
  if(space==='GRAY'){if(!t.has('kTRC'))throw Error('The grey profile "'+name+'" has no curve');const c=exact(curve(t.get('kTRC')).f);return {title:name,grey:true,curves:[c,c,c],matrix:O.UNIT};}
  if(space!=='RGB ')throw Error('The colour profile "'+name+'" is for '+space.trim()+'. Only red, green and blue or grey can be opened');
  if(['rXYZ','gXYZ','bXYZ','rTRC','gTRC','bTRC'].every(k=>t.has(k))){
    const c=['r','g','b'].map(k=>{const q=t.get(k+'XYZ');return [s15(q,8),s15(q,12),s15(q,16)];}),m=[0,1,2].flatMap(r=>c.map(q=>q[r]));
    return {title:name,curves:['r','g','b'].map(k=>exact(curve(t.get(k+'TRC')).f)),matrix:near(O.mul(HOME,m))};
  }
  const a=t.get('A2B1')||t.get('A2B0');if(!a)throw Error('The colour profile "'+name+'" has neither primaries nor a table');
  const f=tabled(a,pcs);return {title:name,tabled:true,whole:c=>O.by(HOME,f(c))};
}
// Profiles round their numbers. When they mean one of the spaces we know, use its exact numbers,
// so that a picture that goes in and out again comes back as it was.
function near(m){for(const s of Object.values(O.SPACES)){const e=O.into(s);if(e.every((v,i)=>Math.abs(v-m[i])<.0006))return e;}return m;}
const KNOWN=['srgb','rec2020',563/256,2.2,1.8,1].map(c=>O.transfer(c).dec);
function exact(f){for(const k of KNOWN){let worst=0;for(let i=0;i<=64;i++)worst=Math.max(worst,Math.abs(f(i/64)-k(i/64)));if(worst<2e-5)return k;}return f;}

const cache=new Map();
function write(name){
  if(cache.has(name))return cache.get(name);
  const grey=name==='grey',s=grey?O.SPACES.srgb:O.SPACES[name],head=Buffer.alloc(128);
  const tag=(kind,body)=>{const b=Buffer.alloc(8+body.length+3&~3);b.write(kind,0,'latin1');body.copy(b,8);return b;};
  const words=text=>{const b=Buffer.alloc(20+2*text.length);b.writeUInt32BE(1,0);b.writeUInt32BE(12,4);b.write('enUS',8,'latin1');b.writeUInt32BE(2*text.length,12);b.writeUInt32BE(28,16);for(let i=0;i<text.length;i++)b.writeUInt16BE(text.charCodeAt(i),20+2*i);return tag('mluc',b);};
  const numbers=l=>{const b=Buffer.alloc(4*l.length);l.forEach((v,i)=>b.writeInt32BE(fixed(v),4*i));return b;};
  const para=(type,l)=>tag('para',Buffer.concat([Buffer.from([0,type,0,0]),numbers(l)]));
  const trc=s.curve==='srgb'?para(3,[2.4,1/1.055,.055/1.055,1/12.92,.04045]):s.curve==='rec2020'?para(3,[1/.45,1/1.09929682680944,.09929682680944/1.09929682680944,1/4.5,4.5*.018053968510807]):para(0,[s.curve]);
  const list=[['desc',words('EIDOLON '+(grey?'Grey':s.title))],['cprt',words('No copyright. Use freely.')],['wtpt',tag('XYZ ',numbers(PCS))]];
  if(grey)list.push(['kTRC',trc]);
  else{
    const m=O.mul(O.adapt(D65,PCS),s.toXYZ);
    for(const [i,k] of ['r','g','b'].entries())list.push([k+'XYZ',tag('XYZ ',numbers([m[i],m[3+i],m[6+i]]))]);
    list.push(['chad',tag('sf32',numbers(O.adapt(D65,PCS)))]);
    for(const k of 'rgb')list.push([k+'TRC',trc]);
  }
  const index=Buffer.alloc(4+12*list.length);index.writeUInt32BE(list.length,0);let at=132+12*list.length;const parts=[],seen=new Map();
  for(const [i,[k,b]] of list.entries()){if(!seen.has(b)){seen.set(b,at);parts.push(b);at+=b.length;}index.write(k,4+12*i,'latin1');index.writeUInt32BE(seen.get(b),8+12*i);index.writeUInt32BE(b.length,12+12*i);}
  head.writeUInt32BE(at,0);head.writeUInt32BE(0x04400000,8);head.write('mntr'+(grey?'GRAY':'RGB ')+'XYZ ',12,'latin1');[2027,1,1,0,0,0].forEach((v,i)=>head.writeUInt16BE(v,24+2*i));head.write('acsp',36,'latin1');numbers(PCS).copy(head,68);
  const b=Buffer.concat([head,index,...parts]);cache.set(name,b);return b;
}
module.exports={read,write,tags,title,AWAY};
