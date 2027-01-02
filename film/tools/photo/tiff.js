// TIFF 6.0, read and written in our own code: 8 and 16 bits and floats, grey and red, green, blue
// with or without alpha, in strips or tiles, plain, LZW, Deflate or PackBits.
'use strict';
const z=require('node:zlib'),{list,value,order}=require('./exif'),{shared}=require('./png');
function lzw(b,size){
  const out=Buffer.alloc(size),from=new Int32Array(4097),len=new Int32Array(4097);let n=258,w=9,acc=0,bits=0,o=0,last=-1;
  for(let p=0;;){
    while(bits<w){if(p>=b.length)return out;acc=(acc<<8|b[p++])>>>0&0xffffff;bits+=8;}
    const c=acc>>>bits-w&(1<<w)-1;bits-=w;
    if(c===257)return out;if(c===256){n=258;w=9;last=-1;continue;}
    const start=o;
    if(c<256)out[o++]=c;
    else if(c<n){for(let i=0;i<len[c]&&o<size;i++)out[o++]=out[from[c]+i];}
    else if(c===n&&last>=0){for(let i=0;i<len[c=== n?4096:c]&&o<size;i++)out[o++]=out[last+i];if(o<size)out[o++]=out[last];}
    else throw Error('This TIFF is damaged');
    // A new word is the last one and the first letter of this one. It already stands in the result.
    if(last>=0&&n<4096){from[n]=last;len[n]=len[4096]+1;n++;}
    last=start;len[4096]=o-start;if(n>=(1<<w)-1&&w<12)w++;
  }
}
function packbits(b,size){const o=Buffer.alloc(size);let i=0,p=0;while(p<b.length&&i<size){const n=b.readInt8(p++);if(n>=0){b.copy(o,i,p,p+n+1);i+=n+1;p+=n+1;}else if(n>-128){o.fill(b[p++],i,i+1-n);i+=1-n;}}return o;}
function read(b){
  const le=order(b);if(le===null)throw Error(b.length>4&&(b[2]===43||b[3]===43)?'BigTIFF files cannot be opened yet':'This TIFF is damaged');
  const t=list(b,le?b.readUInt32LE(4):b.readUInt32BE(4),le).out,many=(k,d)=>{const q=t.get(k);if(!q)return d;const n=q.type===3?2:4;return Array.from({length:q.count},(_,i)=>n===2?le?q.bytes.readUInt16LE(2*i):q.bytes.readUInt16BE(2*i):le?q.bytes.readUInt32LE(4*i):q.bytes.readUInt32BE(4*i));},one=(k,d)=>{const q=t.get(k);if(!q)return d;const v=value(q,le);return Array.isArray(v)?v[0]:v;};
  const w=one(256),h=one(257),N=one(277,1),depth=many(258,[1]),bits=depth[0],pack=one(259,1),kind=one(262,1),format=one(339,1),planar=one(284,1),lead=one(317,1);
  if(!w||!h||w*h>3e8)throw Error('This TIFF is damaged');
  if(kind===5)throw Error('This TIFF is in inks (CMYK). Convert it to RGB first');
  if(![0,1,2].includes(kind))throw Error('This TIFF stores its colours in a way that cannot be opened yet (kind '+kind+')');
  if(depth.some(d=>d!==bits)||!(format===1&&(bits===8||bits===16)||format===3&&bits===32))throw Error('This TIFF has '+bits+' bits of a kind that cannot be opened yet. 8 and 16 bits and 32-bit floats can');
  if(![1,5,8,32946,32773].includes(pack))throw Error('This TIFF is packed in a way that cannot be opened yet (method '+pack+')');
  const colours=kind===2?3:1;if(N<colours)throw Error('This TIFF is damaged');
  const more=N>colours?1:0,assoc=many(338,[])[0],C=colours+more,size=bits/8,T=bits===8?Uint8Array:bits===16?Uint16Array:Float32Array,data=shared(T,w*h*C);
  const tiles=t.has(324),W=tiles?one(322):w,H=tiles?one(323):Math.min(h,one(278,h)),at=many(tiles?324:273,[]),lens=many(tiles?325:279,[]),across=Math.ceil(w/W),down=Math.ceil(h/H),per=planar===2?1:N;
  for(let i=0;i<at.length;i++){
    const plane=planar===2?Math.floor(i/(across*down)):0,q=i%(across*down),x0=q%across*W,y0=Math.floor(q/across)*H;if(plane>=C)break;
    const rowsHere=tiles?H:Math.min(H,h-y0),row=W*per*size,want=row*rowsHere;let s=b.subarray(at[i],at[i]+(lens[i]??b.length));
    if(pack===5)s=lzw(s,want);else if(pack===8||pack===32946){try{s=z.inflateSync(s);}catch{throw Error('This TIFF is damaged');}}else if(pack===32773)s=packbits(s,want);
    if(s.length<want)throw Error('This TIFF ends too early');
    let v;
    if(lead===3){ // Floats are stored as differences of their bytes, the largest byte first.
      v=new Float32Array(want/4);const r=Buffer.alloc(row);for(let y=0;y<rowsHere;y++){s.copy(r,0,y*row,(y+1)*row);for(let x=per;x<row;x++)r[x]+=r[x-per];const n=row/4,o=Buffer.alloc(4);for(let x=0;x<n;x++){o[0]=r[x];o[1]=r[n+x];o[2]=r[2*n+x];o[3]=r[3*n+x];v[y*n+x]=o.readFloatBE(0);}}
    }else{
      const c=Buffer.from(s.subarray(0,want));if(!le){if(size===2)c.swap16();else if(size===4)c.swap32();}v=new T(c.buffer.slice(c.byteOffset,c.byteOffset+want));
      if(lead===2)for(let y=0;y<rowsHere;y++)for(let x=per,o=y*W*per;x<W*per;x++)v[o+x]+=v[o+x-per];
    }
    for(let y=0;y<Math.min(rowsHere,h-y0);y++)for(let x=0;x<Math.min(W,w-x0);x++){const o=((y0+y)*w+x0+x)*C,p=(y*W+x)*per;if(planar===2)data[o+plane]=v[p];else for(let c=0;c<C;c++)data[o+c]=v[p+c];}
  }
  if(kind===0){const top=bits===8?255:bits===16?65535:1;for(let i=0;i<w*h;i++)data[i*C]=top-data[i*C];}
  const icc=t.get(34675)?.bytes,unit=one(296,2),res=one(282);
  return {w,h,channels:C,bits,data,icc:icc&&Buffer.from(icc),exif:b,multiplied:more&&assoc===1,opaque:more&&assoc===0,dpi:res?Math.round((unit===3?res*2.54:res)*100)/100:0};
}
// One strip every 64 rows, packed with Deflate, with the difference to the left for whole numbers.
function write({w,h,channels:N,bits,data,icc,exif,dpi}){
  const size=bits/8,parts=[],at=[],lens=[],T=data.constructor;let pos=8;
  for(let y=0;y<h;y+=64){
    const rows=Math.min(64,h-y),v=new T(data.subarray(y*w*N,(y+rows)*w*N));
    if(bits<32)for(let r=0;r<rows;r++)for(let x=w*N-1,o=r*w*N;x>=N;x--)v[o+x]-=v[o+x-N];
    const c=z.deflateSync(Buffer.from(v.buffer,v.byteOffset,v.byteLength),{level:bits===32?4:6}),e=c.length&1?Buffer.concat([c,Buffer.alloc(1)]):c;at.push(pos);lens.push(c.length);parts.push(e);pos+=e.length;
  }
  const S=l=>{const b=Buffer.alloc(2*l.length);l.forEach((v,i)=>b.writeUInt16LE(v,2*i));return [3,l.length,b];},L=l=>{const b=Buffer.alloc(4*l.length);l.forEach((v,i)=>b.writeUInt32LE(v,4*i));return [4,l.length,b];},R=v=>{const b=Buffer.alloc(8);b.writeUInt32LE(Math.round(v*100),0);b.writeUInt32LE(100,4);return [5,1,b];};
  const tags=[[256,...L([w])],[257,...L([h])],[258,...S(Array(N).fill(bits))],[259,...S([8])],[262,...S([N<3?1:2])],[273,...L(at)],[277,...S([N])],[278,...L([64])],[279,...L(lens)],[282,...R(dpi||72)],[283,...R(dpi||72)],[284,...S([1])],[296,...S([2])],[317,...S([bits<32?2:1])],[339,...S(Array(N).fill(bits===32?3:1))]];
  if(N===2||N===4)tags.push([338,...S([bits===32?1:2])]);if(icc)tags.push([34675,7,icc.length,icc]);
  // What the camera noted comes along as entries of its own. Its places are counted from a new start.
  let extra=null;
  if(exif){const m=list(exif,exif.readUInt32LE(4),true).out;for(const k of [0x010e,0x010f,0x0110,0x0131,0x013b,0x8298])if(m.has(k))tags.push([k,m.get(k).type,m.get(k).count,m.get(k).bytes]);extra=[[0x8769,m.get(0x8769)],[0x8825,m.get(0x8825)]].filter(q=>q[1]).map(([k,q])=>[k,list(exif,value(q,true),true).out]);}
  const block=(entries,start)=>{entries.sort((a,b)=>a[0]-b[0]);const head=Buffer.alloc(2+12*entries.length+4);head.writeUInt16LE(entries.length,0);let more=start+head.length;const tail=[];entries.forEach(([k,type,count,b],i)=>{const p=2+12*i;head.writeUInt16LE(k,p);head.writeUInt16LE(type,p+2);head.writeUInt32LE(count,p+4);if(b.length<=4)b.copy(head,p+8);else{head.writeUInt32LE(more,p+8);const e=b.length&1?Buffer.concat([b,Buffer.alloc(1)]):b;tail.push(e);more+=e.length;}});return Buffer.concat([head,...tail]);};
  for(const [k,m] of extra||[]){const b=block([...m].map(([q,e])=>[q,e.type,e.count,e.bytes]),pos);tags.push([k,...L([pos])]);parts.push(b);pos+=b.length;}
  const head=Buffer.alloc(8);head.write('II*\0',0,'latin1');head.writeUInt32LE(pos,4);return Buffer.concat([head,...parts,block(tags,pos)]);
}
module.exports={read,write};
