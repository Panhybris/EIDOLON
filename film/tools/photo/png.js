// PNG (W3C, third edition), read and written in our own code: 1 to 16 bits, grey, colour, palette,
// alpha, interlaced files, and the notes about colour: iCCP, sRGB, gAMA and cHRM.
'use strict';
const z=require('node:zlib');
const SIGN=Buffer.from([137,80,78,71,13,10,26,10]);
const shared=(T,n)=>new T(new SharedArrayBuffer(n*T.BYTES_PER_ELEMENT));
// Undoes the filter of each row, in place. s: bytes in a row, N: bytes in a pixel.
function rows(r,at,s,h,N){
  const o=Buffer.allocUnsafe(s*h);
  for(let y=0,i=at;y<h;y++){
    const f=r[i++],a=y*s,u=a-s;if(f>4)throw Error('This PNG is damaged');
    if(f===0||f===2&&!y)r.copy(o,a,i,i+s);
    else if(f===1){for(let x=0;x<N;x++)o[a+x]=r[i+x];for(let x=N;x<s;x++)o[a+x]=r[i+x]+o[a+x-N];}
    else if(f===2)for(let x=0;x<s;x++)o[a+x]=r[i+x]+o[u+x];
    else if(f===3)for(let x=0;x<s;x++)o[a+x]=r[i+x]+((x>=N?o[a+x-N]:0)+(y?o[u+x]:0)>>1);
    else for(let x=0;x<s;x++){const L=x>=N?o[a+x-N]:0,U=y?o[u+x]:0,C=x>=N&&y?o[u+x-N]:0,e=L+U-C,p=Math.abs(e-L),q=Math.abs(e-U),t=Math.abs(e-C);o[a+x]=r[i+x]+(p<=q&&p<=t?L:q<=t?U:C);}
    i+=s;
  }
  return o;
}
function read(b){
  if(!b.subarray(0,8).equals(SIGN))throw Error('This is not a PNG');
  const id=[],c={};let w,h,d,type,lace;
  for(let p=8;p+12<=b.length;){
    const n=b.readUInt32BE(p),t=b.toString('latin1',p+4,p+8),q=b.subarray(p+8,p+8+n);if(q.length<n)throw Error('This PNG ends too early');
    if(t==='IHDR'){w=q.readUInt32BE(0);h=q.readUInt32BE(4);d=q[8];type=q[9];lace=q[12];}
    else if(t==='IDAT')id.push(q);else if(t==='IEND')break;
    else if(['PLTE','tRNS','gAMA','cHRM','sRGB','iCCP','eXIf','pHYs'].includes(t))c[t]=q;
    p+=12+n;
  }
  const N={0:1,2:3,3:1,4:2,6:4}[type];if(!N||![1,2,4,8,16].includes(d)||!id.length)throw Error('This PNG is damaged');
  let r;try{r=z.inflateSync(Buffer.concat(id));}catch{throw Error('This PNG is damaged');}
  const bits=N*d,width=n=>Math.ceil(n*bits/8),step=Math.max(1,bits>>3);
  // Everything ends as whole samples of 8 or 16 bits. Seven passes of an interlaced file are laid out.
  const wide=d===16,raw=shared(wide?Uint16Array:Uint8Array,w*h*N);
  const lay=(o,pw,ph,x0,y0,dx,dy)=>{const s=width(pw);for(let y=0;y<ph;y++)for(let x=0,i=y*s;x<pw;x++){const at=((y0+y*dy)*w+x0+x*dx)*N;
    if(wide)for(let k=0;k<N;k++)raw[at+k]=o[i++]<<8|o[i++];else if(d===8)for(let k=0;k<N;k++)raw[at+k]=o[i++];
    else raw[at]=o[y*s+(x*d>>3)]>>8-d-(x*d&7)&(1<<d)-1;}};
  if(!lace){if(r.length<(width(w)+1)*h)throw Error('This PNG ends too early');const o=rows(r,0,width(w),h,step);if(d===8)raw.set(o);else lay(o,w,h,0,0,1,1);}
  else{let at=0;for(const [x0,y0,dx,dy] of [[0,0,8,8],[4,0,8,8],[0,4,4,8],[2,0,4,4],[0,2,2,4],[1,0,2,2],[0,1,1,2]]){const pw=Math.ceil((w-x0)/dx),ph=Math.ceil((h-y0)/dy);if(pw<=0||ph<=0)continue;const s=width(pw);lay(rows(r,at,s,ph,step),pw,ph,x0,y0,dx,dy);at+=(s+1)*ph;}}
  let data=raw,channels=N;
  if(type===3){
    const a=c.tRNS;if(!c.PLTE)throw Error('This PNG has no palette');channels=a?4:3;data=shared(Uint8Array,w*h*channels);
    for(let i=0;i<w*h;i++){const k=raw[i];for(let j=0;j<3;j++)data[i*channels+j]=c.PLTE[k*3+j];if(a)data[i*4+3]=k<a.length?a[k]:255;}
  }else if(d<8){const m=255/((1<<d)-1);for(let i=0;i<data.length;i++)data[i]*=m;}
  if(c.tRNS&&type!==3){ // One colour of the file means "nothing here".
    const key=[];for(let k=0;k<N;k++)key.push(c.tRNS.readUInt16BE(2*k)*(d<8?255/((1<<d)-1):1));const o=shared(wide?Uint16Array:Uint8Array,w*h*(N+1)),top=wide?65535:255;
    for(let i=0;i<w*h;i++){let same=true;for(let k=0;k<N;k++){o[i*(N+1)+k]=data[i*N+k];if(data[i*N+k]!==key[k])same=false;}o[i*(N+1)+N]=same?0:top;}data=o;channels=N+1;
  }
  const o={w,h,channels,bits:wide?16:8,data,exif:c.eXIf};
  if(c.iCCP){const e=c.iCCP.indexOf(0);try{o.icc=z.inflateSync(c.iCCP.subarray(e+2));}catch{throw Error('The colour profile in this PNG is damaged');}}
  else if(c.sRGB)o.named='srgb';
  else if(c.gAMA&&c.gAMA.readUInt32BE(0)){o.gamma=100000/c.gAMA.readUInt32BE(0);if(c.cHRM)o.places=Array.from({length:8},(_,i)=>c.cHRM.readUInt32BE(4*i)/100000);}
  if(c.pHYs&&c.pHYs[8]===1)o.dpi=Math.round(c.pHYs.readUInt32BE(0)*.0254*100)/100;
  return o;
}
function chunk(t,d){const b=Buffer.alloc(12+d.length);b.writeUInt32BE(d.length,0);b.write(t,4,'latin1');d.copy(b,8);b.writeUInt32BE(z.crc32(b.subarray(4,8+d.length)),8+d.length);return b;}
function write({w,h,channels,bits,data,icc,named,exif,dpi}){
  const N=channels*bits/8,s=w*N,src=Buffer.from(data.buffer,data.byteOffset,data.byteLength),r=Buffer.allocUnsafe((s+1)*h);
  let px=src;if(bits===16){px=Buffer.from(src);px.swap16();}
  // Each row takes the filter that leaves the smallest numbers, which packs best.
  const t=[1,2,4].map(()=>Buffer.allocUnsafe(s));
  for(let y=0;y<h;y++){
    const a=y*s,u=a-s;let best=0,least=Infinity;
    for(const [q,f] of [1,2,4].entries()){
      const o=t[q];let e=0;if(f!==1&&!y)continue;
      for(let x=0;x<s;x++){const L=x>=N?px[a+x-N]:0;let p=L;if(f===2)p=px[u+x];else if(f===4){const U=px[u+x],C=x>=N?px[u+x-N]:0,g=L+U-C,l=Math.abs(g-L),m=Math.abs(g-U),n=Math.abs(g-C);p=l<=m&&l<=n?L:m<=n?U:C;}
        const v=px[a+x]-p&255;o[x]=v;e+=v<128?v:256-v;}
      if(e<least){least=e;best=q;}
    }
    r[y*(s+1)]=[1,2,4][best];t[best].copy(r,y*(s+1)+1);
  }
  const head=Buffer.alloc(13);head.writeUInt32BE(w,0);head.writeUInt32BE(h,4);head[8]=bits;head[9]={1:0,2:4,3:2,4:6}[channels];const out=[SIGN,chunk('IHDR',head)];
  if(named==='srgb')out.push(chunk('sRGB',Buffer.from([1])));else if(icc)out.push(chunk('iCCP',Buffer.concat([Buffer.from('EIDOLON\0\0','latin1'),z.deflateSync(icc)])));
  if(dpi){const p=Buffer.alloc(9);p.writeUInt32BE(Math.round(dpi/.0254),0);p.writeUInt32BE(Math.round(dpi/.0254),4);p[8]=1;out.push(chunk('pHYs',p));}
  if(exif)out.push(chunk('eXIf',exif));
  out.push(chunk('IDAT',z.deflateSync(r,{level:6})),chunk('IEND',Buffer.alloc(0)));return Buffer.concat(out);
}
module.exports={read,write,shared};
