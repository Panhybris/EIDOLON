// What a camera writes beside the picture (Exif 2.32, which is a small TIFF). Read into plain
// names, and written anew from a list of things that are safe to pass on. Places, serial
// numbers, names of owners, small copies of the picture and the private notes of the camera
// maker stay behind unless the source asks for them.
'use strict';
const SIZE=[0,1,1,2,4,8,1,1,2,4,8,4,8];
const NAMES={0x010e:'description',0x010f:'make',0x0110:'model',0x0112:'orientation',0x0131:'software',0x0132:'changed',0x013b:'artist',0x8298:'copyright',
  0x829a:'exposureSeconds',0x829d:'fNumber',0x8827:'iso',0x9003:'taken',0x9004:'digitised',0x9010:'timeZone',0x9204:'exposureBias',0x9207:'metering',0x9209:'flash',0x920a:'focalMm',0xa405:'focal35Mm',0xa433:'lensMake',0xa434:'lensModel',
  0xa430:'owner',0xa431:'cameraSerial',0xa435:'lensSerial',0xa420:'imageId',0x927c:'makerNote'};
const PRIVATE={serial:['owner','cameraSerial','lensSerial','imageId']};
// Goes through one list of entries. Nothing is trusted: every place is checked against the end.
function list(b,at,le){
  const u2=p=>le?b.readUInt16LE(p):b.readUInt16BE(p),u4=p=>le?b.readUInt32LE(p):b.readUInt32BE(p),out=new Map();
  if(at<8||at+2>b.length)return {out,next:0};const n=u2(at);if(at+2+12*n>b.length)return {out,next:0};
  for(let i=0;i<n;i++){const p=at+2+12*i,type=u2(p+2),count=u4(p+4),size=(SIZE[type]||0)*count,q=size<=4?p+8:u4(p+8);if(!size||q+size>b.length)continue;out.set(u2(p),{type,count,at:q,bytes:b.subarray(q,q+size)});}
  const e=at+2+12*n;return {out,next:e+4<=b.length?u4(e):0};
}
function value(t,le){
  const {type,count,bytes:b}=t;if(type===2)return b.toString('utf8').replace(/\0.*$/s,'').trim();if(type===7||type===1&&count>8)return b;
  const one=i=>{const p=i*SIZE[type];switch(type){case 1:return b[p];case 3:return le?b.readUInt16LE(p):b.readUInt16BE(p);case 4:return le?b.readUInt32LE(p):b.readUInt32BE(p);case 9:return le?b.readInt32LE(p):b.readInt32BE(p);case 8:return le?b.readInt16LE(p):b.readInt16BE(p);case 6:return b.readInt8(p);
    case 5:{const n=le?b.readUInt32LE(p):b.readUInt32BE(p),d=le?b.readUInt32LE(p+4):b.readUInt32BE(p+4);return d?n/d:0;}case 10:{const n=le?b.readInt32LE(p):b.readInt32BE(p),d=le?b.readInt32LE(p+4):b.readInt32BE(p+4);return d?n/d:0;}
    case 11:return le?b.readFloatLE(p):b.readFloatBE(p);case 12:return le?b.readDoubleLE(p):b.readDoubleBE(p);}};
  return count===1?one(0):Array.from({length:Math.min(count,64)},(_,i)=>one(i));
}
const order=b=>{const t=b.length>=8&&b.toString('latin1',0,4);return t==='II*\0'?true:t==='MM\0*'?false:null;};
function read(b){
  const o={};if(!b)return o;if(b.toString('latin1',0,6)==='Exif\0\0')b=b.subarray(6);const le=order(b);if(le===null)return o;
  const take=m=>{for(const [k,t] of m)if(NAMES[k]&&!(NAMES[k] in o))o[NAMES[k]]=value(t,le);};
  const first=list(b,le?b.readUInt32LE(4):b.readUInt32BE(4),le);take(first.out);
  const sub=k=>{const t=first.out.get(k);return t&&t.type===4?list(b,value(t,le),le).out:null;},e=sub(0x8769),g=sub(0x8825);if(e)take(e);
  if(g&&g.size){const d=k=>{const t=g.get(k),v=t&&value(t,le);return Array.isArray(v)?v[0]+v[1]/60+(v[2]||0)/3600:null;},r=k=>g.get(k)&&value(g.get(k),le),la=d(2),lo=d(4);
    o.location=la!==null&&lo!==null?{latitude:r(1)==='S'?-la:la,longitude:r(3)==='W'?-lo:lo}:{};
    if(typeof r(6)==='number')o.location.metres=r(5)===1?-r(6):r(6);}
  if(first.next){const t=list(b,first.next,le).out;if(t.has(0x0201)||t.has(0x0111))o.thumbnail=true;}
  return o;
}
// allow: a set with any of basic, description, location, serial, thumbnail. thumbnail is a fresh small JPEG of
// the finished picture, never the old one, which may still show what was taken out.
function write(o,allow,{width,height,thumbnail}={}){
  if(!allow.size)return null;
  const main=[],cam=[],gps=[],small=[];
  const text=(k,v)=>({k,type:2,b:Buffer.from(String(v)+'\0','utf8')}),short=(k,v)=>{const b=Buffer.alloc(2);b.writeUInt16LE(v);return {k,type:3,b};},long=(k,v)=>{const b=Buffer.alloc(4);b.writeUInt32LE(v);return {k,type:4,b};};
  const ratio=(k,v,type=5)=>{const l=[].concat(v),b=Buffer.alloc(8*l.length);l.forEach((x,i)=>{const d=x&&x<1?1e7:1e4;b.writeInt32LE(Math.round(x*d),8*i);b.writeInt32LE(d,8*i+4);});return {k,type,b};};
  if(allow.has('basic')){
    for(const [n,k] of [['make',0x010f],['model',0x0110],['artist',0x013b],['copyright',0x8298]])if(o[n])main.push(text(k,o[n]));
    for(const [n,k] of [['taken',0x9003],['digitised',0x9004],['timeZone',0x9010],['lensMake',0xa433],['lensModel',0xa434]])if(typeof o[n]==='string'&&o[n])cam.push(text(k,o[n]));
    for(const [n,k] of [['exposureSeconds',0x829a],['fNumber',0x829d],['focalMm',0x920a]])if(o[n]>0)cam.push(ratio(k,o[n]));if(Number.isFinite(o.exposureBias))cam.push(ratio(0x9204,o.exposureBias,10));
    for(const [n,k] of [['iso',0x8827],['metering',0x9207],['flash',0x9209],['focal35Mm',0xa405]]){const v=[].concat(o[n])[0];if(v>=0&&v<65536)cam.push(short(k,v));}
  }
  // What somebody wrote about the picture may name a person or a house. So it is asked for by itself.
  if(allow.has('description')&&o.description)main.push(text(0x010e,o.description));
  if(allow.has('serial'))for(const [n,k] of [['owner',0xa430],['cameraSerial',0xa431],['lensSerial',0xa435],['imageId',0xa420]])if(typeof o[n]==='string'&&o[n])cam.push(text(k,o[n]));
  if(allow.has('location')&&Number.isFinite(o.location?.latitude)){
    const d=v=>{v=Math.abs(v);const a=Math.floor(v),m=Math.floor((v-a)*60);return [a,m,((v-a)*60-m)*60];},{latitude:a,longitude:l,metres:m}=o.location;
    gps.push({k:0,type:1,b:Buffer.from([2,3,0,0])},text(1,a<0?'S':'N'),ratio(2,d(a)),text(3,l<0?'W':'E'),ratio(4,d(l)));if(Number.isFinite(m))gps.push({k:5,type:1,b:Buffer.from([m<0?1:0])},ratio(6,Math.abs(m)));
  }
  main.push(text(0x0131,'EIDOLON'));if(width)cam.push(long(0xa002,width),long(0xa003,height));cam.push({k:0x9000,type:7,b:Buffer.from('0232')});
  if(allow.has('thumbnail')&&thumbnail)small.push(short(0x0103,6),long(0x0201,0),long(0x0202,thumbnail.length));
  main.push(long(0x8769,0));if(gps.length)main.push(long(0x8825,0));
  const sizes=l=>2+12*l.length+4+l.reduce((s,t)=>s+(t.b.length>4?t.b.length+1&~1:0),0);
  const at0=8,at1=at0+sizes(main),at2=at1+sizes(cam),at3=gps.length?at2+sizes(gps):at2,end=small.length?at3+sizes(small):at3,b=Buffer.alloc(end+(small.length?thumbnail.length:0));
  b.write('II*\0',0,'latin1');b.writeUInt32LE(8,4);
  main.find(t=>t.k===0x8769).b.writeUInt32LE(at1);if(gps.length)main.find(t=>t.k===0x8825).b.writeUInt32LE(at2);if(small.length){small.find(t=>t.k===0x0201).b.writeUInt32LE(end);thumbnail.copy(b,end);}
  const put=(l,at,next)=>{l.sort((x,y)=>x.k-y.k);b.writeUInt16LE(l.length,at);let more=at+2+12*l.length+4;l.forEach((t,i)=>{const p=at+2+12*i;b.writeUInt16LE(t.k,p);b.writeUInt16LE(t.type,p+2);b.writeUInt32LE(t.b.length/SIZE[t.type],p+4);if(t.b.length<=4)t.b.copy(b,p+8);else{b.writeUInt32LE(more,p+8);t.b.copy(b,more);more+=t.b.length+1&~1;}});b.writeUInt32LE(next,at+2+12*l.length);};
  put(main,at0,small.length?at3:0);put(cam,at1,0);if(gps.length)put(gps,at2,0);if(small.length)put(small,at3,0);
  return b;
}
module.exports={read,write,list,value,order,PRIVATE};
