// JPEG (ITU T.81). Our own encoder, so that the same picture gives the same file everywhere.
// Reading uses ffmpeg, which EIDOLON already needs, for the packed brightness and colour planes.
// Turning those into red, green and blue is done here, with the small colour planes drawn up smoothly.
'use strict';
const {shared}=require('./png');
function marks(b){
  const o={icc:null,exif:null,adobe:null},icc=[];let p=2;if(b[0]!==255||b[1]!==0xd8)throw Error('This is not a JPEG');
  while(p+4<=b.length){
    if(b[p]!==255){p++;continue;}const m=b[p+1];if(m===255){p++;continue;}if(m===0xd9||m===0xda)break;if(m>=0xd0&&m<=0xd7||m===1){p+=2;continue;}
    const n=b.readUInt16BE(p+2),q=b.subarray(p+4,p+2+n);
    if(m===0xe1&&q.toString('latin1',0,6)==='Exif\0\0'&&!o.exif)o.exif=Buffer.from(q.subarray(6));
    else if(m===0xe2&&q.toString('latin1',0,12)==='ICC_PROFILE\0')icc.push([q[12],q.subarray(14)]);
    else if(m===0xee&&q.toString('latin1',0,5)==='Adobe')o.adobe=q[11];
    else if(m===0xe0&&q.toString('latin1',0,4)==='JFIF'){const u=q[7],x=q.readUInt16BE(8);if(u)o.dpi=u===2?Math.round(x*254)/100:x;}
    else if(m>=0xc0&&m<=0xcf&&![0xc4,0xc8,0xcc].includes(m)){o.bits=q[0];o.steps=m===0xc2||m===0xc6||m===0xca;o.h=q.readUInt16BE(1);o.w=q.readUInt16BE(3);o.parts=Array.from({length:q[5]},(_,i)=>({id:q[6+3*i],x:q[7+3*i]>>4,y:q[7+3*i]&15}));}
    p+=2+n;
  }
  if(!o.w||!o.h)throw Error('This JPEG is damaged');
  if(icc.length)o.icc=Buffer.concat(icc.sort((a,b)=>a[0]-b[0]).map(x=>x[1]));
  return o;
}
// Does the picture reach its end mark? A file that was cut off while it was copied does not. Goes from
// mark to mark, because a small picture inside the notes of a camera has an end mark of its own.
function complete(b){
  for(let p=2;p+1<b.length;){
    if(b[p]!==255){p=b.indexOf(255,p);if(p<0)return false;continue;}
    const m=b[p+1];if(m===0xd9)return true;if(m===255){p++;continue;}if(m===0||m===1||m>=0xd0&&m<=0xd7){p+=2;continue;}
    if(p+4>b.length)return false;p+=2+b.readUInt16BE(p+2);
  }
  return false;
}
// run gives the bytes that ffmpeg writes, and puts what it complained about into the list. ffmpeg fills the
// missing part of a damaged picture with flat colour and calls that a success, so it is asked here.
function read(b,run){
  const said=[],notes=[],p=unpack(b,form=>run(form,said)),whole=complete(b);
  if(!whole&&(said.length||p.steps))throw Error('This JPEG ends too early. A part of the picture is missing. Copy the file again');
  if(!whole)notes.push('This JPEG has no end mark. Its last points may be missing');
  else if(said.length)notes.push('This JPEG is damaged. Parts of the picture may be wrong. Look at it closely, or copy the file again');
  return {...p,notes};
}
function unpack(b,run){
  const o=marks(b),{w,h,parts}=o;if(parts.length===4)throw Error('This JPEG is in inks (CMYK). Convert it to RGB first');if(o.bits!==8)throw Error('This JPEG has '+o.bits+' bits. Only 8 can be opened');
  const base={w,h,bits:16,icc:o.icc,exif:o.exif,dpi:o.dpi,steps:o.steps};
  if(parts.length===1){const d=run('gray');if(d.length<w*h)throw Error('This JPEG is damaged');const data=shared(Uint8Array,w*h);data.set(d.subarray(0,w*h));return {...base,bits:8,channels:1,data};}
  if(o.adobe===0||o.adobe===null&&parts.map(p=>p.id).join()==='82,71,66'){const d=run('gbrp'),n=w*h;if(d.length<3*n)throw Error('This JPEG is damaged');const data=shared(Uint8Array,3*n);for(let i=0;i<n;i++){data[i*3]=d[2*n+i];data[i*3+1]=d[i];data[i*3+2]=d[n+i];}return {...base,bits:8,channels:3,data};}
  const fx=parts[0].x/parts[1].x,fy=parts[0].y/parts[1].y,form={11:'yuvj444p',21:'yuvj422p',22:'yuvj420p',12:'yuvj440p',41:'yuvj411p'}[fx*10+fy];if(!form)throw Error('This JPEG shares its colours between pixels in a way that cannot be opened');
  const d=run(form),W=Math.ceil(w/fx),H=Math.ceil(h/fy),n=w*h;if(d.length<n+2*W*H)throw Error('This JPEG is damaged');
  const data=shared(Uint16Array,3*n),line=[new Float64Array(w),new Float64Array(w)],low=new Float64Array(W);
  // A colour sample lies in the middle of the pixels that share it.
  const at=(n,f,max)=>{const a=new Int32Array(n),b=new Int32Array(n),t=new Float64Array(n);for(let i=0;i<n;i++){const v=(i+.5)/f-.5,k=Math.floor(v);a[i]=Math.max(0,Math.min(max-1,k));b[i]=Math.max(0,Math.min(max-1,k+1));t[i]=v-k;}return [a,b,t];};
  const [xa,xb,xt]=at(w,fx,W),[ya,yb,yt]=at(h,fy,H);
  for(let y=0;y<h;y++){
    for(let c=0;c<2;c++){const p=n+c*W*H,a=p+ya[y]*W,b=p+yb[y]*W,t=yt[y],l=line[c];for(let x=0;x<W;x++)low[x]=d[a+x]+(d[b+x]-d[a+x])*t;if(fx===1)l.set(low);else for(let x=0;x<w;x++){const v=low[xa[x]];l[x]=v+(low[xb[x]]-v)*xt[x];}}
    const [cb,cr]=line;
    for(let x=0,i=y*w,o=i*3;x<w;x++,o+=3){const Y=d[i+x],B=cb[x]-128,R=cr[x]-128;let r=(Y+1.402*R)*257,g=(Y-.344136286*B-.714136286*R)*257,l=(Y+1.772*B)*257;data[o]=r<0?0:r>65535?65535:r+.5;data[o+1]=g<0?0:g>65535?65535:g+.5;data[o+2]=l<0?0:l>65535?65535:l+.5;}
  }
  return {...base,channels:3,data};
}
const ZIG=[0,1,8,16,9,2,3,10,17,24,32,25,18,11,4,5,12,19,26,33,40,48,41,34,27,20,13,6,7,14,21,28,35,42,49,56,57,50,43,36,29,22,15,23,30,37,44,51,58,59,52,45,38,31,39,46,53,60,61,54,47,55,62,63];
// The example tables of the standard, scaled by quality as everybody does.
const LIGHT=[16,11,10,16,24,40,51,61,12,12,14,19,26,58,60,55,14,13,16,24,40,57,69,56,14,17,22,29,51,87,80,62,18,22,37,56,68,109,103,77,24,35,55,64,81,104,113,92,49,64,78,87,103,121,120,101,72,92,95,98,112,100,103,99];
const TINT=[17,18,24,47,99,99,99,99,18,21,26,66,99,99,99,99,24,26,56,99,99,99,99,99,47,66,99,99,99,99,99,99];while(TINT.length<64)TINT.push(99);
function dct(d,o,s){ // Eight values at a time (Arai, Agui and Nakajima, 1988).
  const a0=d[o]+d[o+7*s],a7=d[o]-d[o+7*s],a1=d[o+s]+d[o+6*s],a6=d[o+s]-d[o+6*s],a2=d[o+2*s]+d[o+5*s],a5=d[o+2*s]-d[o+5*s],a3=d[o+3*s]+d[o+4*s],a4=d[o+3*s]-d[o+4*s];
  const b0=a0+a3,b3=a0-a3,b1=a1+a2,b2=a1-a2;d[o]=b0+b1;d[o+4*s]=b0-b1;const z1=(b2+b3)*.7071067811865476;d[o+2*s]=b3+z1;d[o+6*s]=b3-z1;
  const c0=a4+a5,c1=a5+a6,c2=a6+a7,z5=(c0-c2)*.3826834323650898,z2=.541196100146197*c0+z5,z4=1.3065629648763766*c2+z5,z3=c1*.7071067811865476,z11=a7+z3,z13=a7-z3;
  d[o+5*s]=z13+z2;d[o+3*s]=z13-z2;d[o+s]=z11+z4;d[o+7*s]=z11-z4;
}
// The shortest code for what this picture holds (annex K.2 of the standard, no code above 16 bits).
function code(count){
  const f=Array.from(count);f.push(1);const size=new Array(257).fill(0),other=new Array(257).fill(-1);
  for(;;){let a=-1,b=-1;for(let i=0;i<257;i++)if(f[i]&&(a<0||f[i]<=f[a]))a=i;for(let i=0;i<257;i++)if(f[i]&&i!==a&&(b<0||f[i]<=f[b]))b=i;if(b<0)break;f[a]+=f[b];f[b]=0;size[a]++;while(other[a]>=0){a=other[a];size[a]++;}other[a]=b;size[b]++;while(other[b]>=0){b=other[b];size[b]++;}}
  const bits=new Array(64).fill(0);for(const s of size)if(s)bits[s]++;
  for(let i=63;i>16;i--)while(bits[i]>0){let j=i-2;while(!bits[j])j--;bits[i]-=2;bits[i-1]++;bits[j+1]+=2;bits[j]--;}
  let i=16;while(!bits[i])i--;bits[i]--;
  const list=[];for(let s=1;s<64;s++)for(let k=0;k<256;k++)if(size[k]===s)list.push(k);
  const C=new Uint32Array(256),L=new Uint8Array(256);let c=0,k=0;for(let s=1;s<=16;s++){for(let n=0;n<bits[s];n++){C[list[k]]=c++;L[list[k++]]=s;}c<<=1;}
  return {bits:bits.slice(1,17),list,C,L};
}
function write({w,h,channels:N,data,quality,icc,exif,dpi}){
  const grey=N===1,full=quality>=90,q=Math.max(1,Math.min(100,quality)),s=q<50?5000/q:200-2*q,tables=[LIGHT,TINT].map(t=>t.map(v=>Math.max(1,Math.min(255,Math.floor((v*s+50)/100)))));
  const AAN=[1,1.387039845,1.306562965,1.175875602,1,.785694958,.541196100,.275899379],div=tables.map(t=>Float64Array.from(t,(v,i)=>1/(v*AAN[i>>3]*AAN[i&7]*8)));
  const f=grey||full?1:2,M=8*f,mx=Math.ceil(w/M),my=Math.ceil(h/M),planes=grey?1:3;
  // Each step is one number: which table, which symbol, and the bits that follow it.
  let steps=new Uint32Array(1<<20),ns=0;const count=Array.from({length:4},()=>new Uint32Array(256)),B=new Float64Array(64),Z=new Int32Array(64),last=[0,0,0],strip=Array.from({length:planes},()=>new Float32Array(mx*M*M));
  const put=(t,sym,v)=>{steps[ns++]=t<<24|sym<<16|v;count[t][sym]++;};
  const block=(src,W,x0,y0,c)=>{
    const t=c?1:0,D=div[t];for(let y=0;y<8;y++)for(let x=0;x<8;x++)B[y*8+x]=src[(y0+y)*W+x0+x];
    for(let i=0;i<8;i++)dct(B,i*8,1);for(let i=0;i<8;i++)dct(B,i,8);
    for(let i=0;i<64;i++){const k=ZIG[i],v=B[k]*D[k];Z[i]=v<0?-Math.floor(.5-v):Math.floor(v+.5);}
    const size=v=>32-Math.clz32(v<0?-v:v),rest=(v,n)=>v<0?v+(1<<n)-1:v;
    const d=Z[0]-last[c];last[c]=Z[0];let n=size(d);put(t,n,rest(d,n));let run=0,end=63;while(end&&!Z[end])end--;
    for(let i=1;i<=end;i++){const v=Z[i];if(!v){run++;continue;}while(run>15){put(2+t,0xf0,0);run-=16;}n=size(v);put(2+t,run<<4|n,rest(v,n));run=0;}
    if(end<63)put(2+t,0,0);
  };
  const W=mx*M,half=f===2?[0,1,2].map(()=>new Float32Array(W/2*8)):null;
  for(let m=0;m<my;m++){
    if(ns+mx*f*f*65*3+1000>steps.length){const more=new Uint32Array(Math.max(steps.length*2,ns+mx*f*f*200+1000));more.set(steps.subarray(0,ns));steps=more;}
    for(let y=0;y<M;y++){const row=Math.min(h-1,m*M+y)*w;for(let x=0;x<W;x++){const i=(row+Math.min(w-1,x))*N,o=y*W+x;
      if(grey){strip[0][o]=data[i]-128;continue;}const r=data[i],g=data[i+1],b=data[i+2];strip[0][o]=.299*r+.587*g+.114*b-128;strip[1][o]=-.168735892*r-.331264108*g+.5*b;strip[2][o]=.5*r-.418687589*g-.081312411*b;}}
    if(half)for(let c=1;c<3;c++)for(let y=0;y<8;y++)for(let x=0;x<W/2;x++){const o=2*y*W+2*x,p=strip[c];half[c][y*W/2+x]=(p[o]+p[o+1]+p[o+W]+p[o+W+1])/4;}
    for(let x=0;x<mx;x++){for(let j=0;j<f;j++)for(let i=0;i<f;i++)block(strip[0],W,x*M+i*8,j*8,0);for(let c=1;c<planes;c++)if(half)block(half[c],W/2,x*8,0,c);else block(strip[c],W,x*8,0,c);}
  }
  const codes=count.map((c,i)=>planes===1&&i%2?null:code(c));let bytes=0;for(let i=0;i<4;i++)if(codes[i])for(let k=0;k<256;k++)bytes+=count[i][k]*(codes[i].L[k]+(k&15));
  const body=Buffer.allocUnsafe(Math.ceil(bytes/8*1.1)+(bytes>>6)+4096);let o=0,acc=0,n=0,out=body;
  const more=()=>{const b=Buffer.allocUnsafe(out.length*2);out.copy(b,0,0,o);out=b;};
  const bitsOut=(v,k)=>{acc=acc<<k|v;n+=k;while(n>=8){const b=acc>>>n-8&255;out[o++]=b;if(b===255)out[o++]=0;n-=8;}acc&=(1<<n)-1;};
  for(let i=0;i<ns;i++){if(o+16>out.length)more();const e=steps[i],t=codes[e>>>24],sym=e>>>16&255;bitsOut(t.C[sym],t.L[sym]);if(sym&15)bitsOut(e&0xffff,sym&15);}
  if(n)bitsOut((1<<8-n)-1,8-n);
  const mark=(m,b)=>{const a=Buffer.alloc(4);a[0]=255;a[1]=m;a.writeUInt16BE(b.length+2,2);return Buffer.concat([a,b]);},parts=[Buffer.from([255,0xd8])];
  const jf=Buffer.from([74,70,73,70,0,1,1,1,0,0,0,0,0,0]),d=Math.min(65535,Math.round(dpi||72));jf.writeUInt16BE(d,8);jf.writeUInt16BE(d,10);parts.push(mark(0xe0,jf));
  if(exif){if(exif.length>65000)throw Error('There are too many notes for a JPEG');parts.push(mark(0xe1,Buffer.concat([Buffer.from('Exif\0\0','latin1'),exif])));}
  if(icc){const k=Math.ceil(icc.length/65000);for(let i=0;i<k;i++)parts.push(mark(0xe2,Buffer.concat([Buffer.from('ICC_PROFILE\0','latin1'),Buffer.from([i+1,k]),icc.subarray(i*65000,(i+1)*65000)])));}
  for(let t=0;t<(grey?1:2);t++)parts.push(mark(0xdb,Buffer.from([t,...ZIG.map(i=>tables[t][i])])));
  const sof=Buffer.from([8,0,0,0,0,planes]);sof.writeUInt16BE(h,1);sof.writeUInt16BE(w,3);parts.push(mark(0xc0,Buffer.concat([sof,...Array.from({length:planes},(_,c)=>Buffer.from([c+1,c?0x11:f*17,c?1:0]))])));
  for(const [i,c] of codes.entries())if(c)parts.push(mark(0xc4,Buffer.from([(i>>1)<<4|i&1,...c.bits,...c.list])));
  parts.push(mark(0xda,Buffer.from([planes,...Array.from({length:planes},(_,c)=>[c+1,c?0x11:0]).flat(),0,63,0])),out.subarray(0,o),Buffer.from([255,0xd9]));
  return Buffer.concat(parts);
}
module.exports={marks,read,write};
