// OpenEXR, for light without a top end. Written and read in our own code as plain rows, packed
// with ZIP, in full or half floats. Files that are packed in another way are left to ffmpeg.
'use strict';
const z=require('node:zlib'),{shared}=require('./png');
const half=(()=>{const f=new Float32Array(1),u=new Uint32Array(f.buffer);return {
  to(v){f[0]=v;const x=u[0],s=x>>>16&0x8000,e=(x>>>23&255)-112,m=x&0x7fffff;if(e>=31)return (x&0x7fffffff)>0x7f800000?s|0x7e00:s|0x7c00;if(e<=0){if(e<-10)return s;const q=(m|0x800000)>>>1-e,r=q+0xfff+((q>>>13)&1);return s|r>>>13;}const r=m+0xfff+((m>>>13)&1);return s|(e<<10)+(r>>>13);},
  from(h){const s=h&0x8000?-1:1,e=h>>10&31,m=h&1023;return e===0?s*m*2**-24:e===31?m?NaN:s*Infinity:s*(1+m/1024)*2**(e-15);}};})();
function read(b){
  if(b.length<8||b.readUInt32LE(0)!==20000630)throw Error('This is not an EXR');
  const version=b.readUInt32LE(4);let p=8;const word=()=>{const e=b.indexOf(0,p),s=b.toString('latin1',p,e);p=e+1;return s;},o={attributes:{}};
  if(version&0x1a00)return {foreign:true,attributes:{}};
  for(;;){const k=word();if(!k)break;const type=word(),n=b.readInt32LE(p);p+=4;const v=b.subarray(p,p+n);p+=n;
    if(k==='channels'){o.list=[];for(let q=0;v[q];){const e=v.indexOf(0,q),name=v.toString('latin1',q,e);q=e+1;o.list.push({name,type:v.readInt32LE(q),x:v.readInt32LE(q+8),y:v.readInt32LE(q+12)});q+=16;}}
    else if(k==='compression')o.pack=v[0];else if(k==='dataWindow')o.box=[0,4,8,12].map(i=>v.readInt32LE(i));else if(k==='displayWindow')o.show=[0,4,8,12].map(i=>v.readInt32LE(i));else if(k==='chromaticities')o.places=Array.from({length:8},(_,i)=>v.readFloatLE(4*i));else if(type==='string')o.attributes[k]=v.toString('utf8');}
  const pick=['R','G','B','A','Y'].map(n=>o.list.findIndex(c=>c.name===n||c.name.endsWith('.'+n)&&!o.list.some(q=>q.name===n))),grey=pick[0]<0&&pick[4]>=0;
  if(![0,1,2,3].includes(o.pack)||o.list.some(c=>c.x!==1||c.y!==1)||!grey&&pick.slice(0,3).some(i=>i<0))return {foreign:true,places:o.places,attributes:o.attributes};
  const [x0,y0,x1,y1]=o.box,w=x1-x0+1,h=y1-y0+1,[X0,Y0,X1,Y1]=o.show||o.box,W=X1-X0+1,H=Y1-Y0+1;if(!(w>0&&h>0&&W>0&&H>0&&W*H<=3e8))throw Error('This EXR is damaged');const alpha=pick[3]>=0,C=(grey?1:3)+(alpha?1:0),data=shared(Float32Array,W*H*C),rows=o.pack===3?16:1,size=o.list.map(c=>c.type===1?2:4),line=w*size.reduce((a,c)=>a+c,0),starts=[];let s=0;for(const v of size){starts.push(s);s+=v*w;}
  const take=grey?[pick[4]]:pick.slice(0,3);if(alpha)take.push(pick[3]);
  for(let i=0;i<Math.ceil(h/rows);i++){
    const at=Number(b.readBigUInt64LE(p+8*i)),y=b.readInt32LE(at)-y0,n=b.readInt32LE(at+4),want=line*Math.min(rows,h-y);let d=b.subarray(at+8,at+8+n);
    if(o.pack&&n<want){let r;if(o.pack===1){r=Buffer.alloc(want);let q=0,t=0;while(q<d.length&&t<want){const c=d.readInt8(q++);if(c<0){d.copy(r,t,q,q-c);q-=c;t-=c;}else{r.fill(d[q++],t,t+c+1);t+=c+1;}}}else r=z.inflateSync(d);
      for(let q=1;q<r.length;q++)r[q]=r[q-1]+r[q]-128;d=Buffer.allocUnsafe(want);const k=want+1>>1;for(let q=0;q<want;q++)d[q]=r[q&1?k+(q>>1):q>>1];}
    for(let r=0;r<Math.min(rows,h-y);r++){const Y=y+r+y0-Y0;if(Y<0||Y>=H)continue;for(const [c,k] of take.entries()){const q=r*line+starts[k];for(let x=0;x<w;x++){const X=x+x0-X0;if(X<0||X>=W)continue;const e=o.list[k].type;data[(Y*W+X)*C+c]=e===1?half.from(d.readUInt16LE(q+2*x)):e===2?d.readFloatLE(q+4*x):d.readUInt32LE(q+4*x);}}}
  }
  return {w:W,h:H,channels:C,bits:32,data,places:o.places,multiplied:alpha,attributes:o.attributes};
}
// space: an entry of the table of colour spaces. Alpha is multiplied in, as the format wants it.
function write({w,h,channels:N,bits,data,space,dpi,notes={}}){
  const names=N===1?['Y']:N===3?['B','G','R']:['A','B','G','R'],from=N===1?[0]:N===3?[2,1,0]:[3,2,1,0],S=bits===16?2:4;
  const i4=(...l)=>{const b=Buffer.alloc(4*l.length);l.forEach((v,i)=>b.writeInt32LE(v,4*i));return b;},f4=(...l)=>{const b=Buffer.alloc(4*l.length);l.forEach((v,i)=>b.writeFloatLE(v,4*i));return b;},z0=s=>Buffer.from(s+'\0','latin1'),at=(k,t,b)=>Buffer.concat([z0(k),z0(t),i4(b.length),b]);
  const head=Buffer.concat([Buffer.from([0x76,0x2f,0x31,1,2,0,0,0]),at('channels','chlist',Buffer.concat([...names.map(n=>Buffer.concat([z0(n),i4(S===2?1:2),Buffer.alloc(4),i4(1,1)])),Buffer.alloc(1)])),
    at('chromaticities','chromaticities',f4(...space.red,...space.green,...space.blue,...space.white)),at('compression','compression',Buffer.from([3])),at('dataWindow','box2i',i4(0,0,w-1,h-1)),at('displayWindow','box2i',i4(0,0,w-1,h-1)),at('lineOrder','lineOrder',Buffer.alloc(1)),at('pixelAspectRatio','float',f4(1)),at('screenWindowCenter','v2f',f4(0,0)),at('screenWindowWidth','float',f4(1)),
    ...(dpi?[at('xDensity','float',f4(dpi))]:[]),at('software','string',Buffer.from('EIDOLON')),...Object.entries(notes).map(([k,v])=>at(k,'string',Buffer.from(String(v)))),Buffer.alloc(1)]);
  const n=Math.ceil(h/16),index=Buffer.alloc(8*n),parts=[head,index],line=w*N*S;let pos=head.length+index.length;
  for(let i=0;i<n;i++){
    const rows=Math.min(16,h-16*i),raw=Buffer.allocUnsafe(line*rows);
    for(let r=0;r<rows;r++)for(const [k,c] of from.entries()){let q=r*line+k*w*S;for(let x=0;x<w;x++,q+=S){const v=data[((16*i+r)*w+x)*N+c];if(S===2)raw.writeUInt16LE(half.to(v),q);else raw.writeFloatLE(v,q);}}
    const t=Buffer.allocUnsafe(raw.length),m=raw.length+1>>1;for(let q=0;q<raw.length;q++)t[q&1?m+(q>>1):q>>1]=raw[q];for(let q=t.length-1;q>0;q--)t[q]=t[q]-t[q-1]+128;
    let d=z.deflateSync(t,{level:4});if(d.length>=raw.length)d=raw;index.writeBigUInt64LE(BigInt(pos),8*i);const b=Buffer.concat([i4(16*i,d.length),d]);parts.push(b);pos+=b.length;
  }
  return Buffer.concat(parts);
}
module.exports={read,write,half};
