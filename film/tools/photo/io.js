// Pictures from files and into files. Nothing here changes a file that was opened.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const O=require('./ops'),icc=require('./icc'),png=require('./png'),jpeg=require('./jpeg'),tiff=require('./tiff'),exr=require('./exr'),exif=require('./exif');
const {shared}=png;
// said: a list that takes what ffmpeg complained about although it went on.
function ffmpeg(args,input,said){
  const r=spawnSync('ffmpeg',['-v','error','-nostdin',...args],{input,windowsHide:true,maxBuffer:2**31-1});
  if(r.error)throw r.error.code==='ENOENT'?Error('ffmpeg is needed for this kind of picture and was not found'):r.error;
  if(r.status)throw Error('ffmpeg could not read or write this picture: '+r.stderr.toString().trim().split('\n').at(-1));const t=r.stderr.toString().trim();if(t)said?.push(t);return r.stdout;
}
function kind(b){
  const s=b.toString('latin1',0,16);
  if(s.startsWith('\x89PNG'))return 'png';if(b[0]===255&&b[1]===0xd8)return 'jpeg';
  if(/^(CR\x02|.{8}CR)/s.test(s)&&/^(II\*\0|MM\0\*)/.test(s))return 'raw';
  if(/^(II\*\0|MM\0\*|II\+\0|MM\0\+)/.test(s))return 'tiff';if(s.startsWith('RIFF')&&s.slice(8,12)==='WEBP')return 'webp';if(b.length>4&&b.readUInt32LE(0)===20000630)return 'exr';
  if(s.slice(4,8)==='ftyp')return /avif|avis/.test(s)?'avif':/hei|hev|mif|msf/.test(s)?'heic':/crx/.test(s)?'raw':'video';if(/^(FUJIFILM|IIRO|IIRS|IIU\0|\0MRM)/.test(s))return 'raw';return null;
}
const NOT={raw:'This is the raw data of a camera. Developing raw files is not built yet. Save it as a 16-bit TIFF first',avif:'AVIF pictures cannot be opened yet',heic:'HEIC pictures cannot be opened yet. Save it as JPEG or TIFF first',video:'This is a film, not a picture'};
// Turns and mirrors as the camera noted them (1 to 8). Gives a new array.
function upright(p,o){
  if(!(o>1&&o<9))return p;const {w,h,channels:C,data}=p,W=o>4?h:w,H=o>4?w:h,out=shared(data.constructor,w*h*C);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const [a,b]=o===2?[w-1-x,y]:o===3?[w-1-x,h-1-y]:o===4?[x,h-1-y]:o===5?[y,x]:o===6?[y,h-1-x]:o===7?[w-1-y,h-1-x]:[w-1-y,x],i=(b*w+a)*C,q=(y*W+x)*C;for(let c=0;c<C;c++)out[q+c]=data[i+c];}
  return {...p,w:W,h:H,data:out};
}
function webp(b,file){
  const o={};let w,h;for(let p=12;p+8<=b.length;){const t=b.toString('latin1',p,p+4),n=b.readUInt32LE(p+4),q=b.subarray(p+8,p+8+n);if(t==='ICCP')o.icc=Buffer.from(q);else if(t==='EXIF')o.exif=Buffer.from(q);
    else if(t==='VP8X'){w=q.readUIntLE(4,3)+1;h=q.readUIntLE(7,3)+1;if(q[0]&2)throw Error('This WebP moves. Only still pictures can be opened');}else if(t==='VP8 '&&!w){w=q.readUInt16LE(6)&0x3fff;h=q.readUInt16LE(8)&0x3fff;}else if(t==='VP8L'&&!w){const v=q.readUInt32LE(1);w=(v&0x3fff)+1;h=(v>>>14&0x3fff)+1;}p+=8+n+(n&1);}
  if(b.length<8+b.readUInt32LE(4))throw Error('This WebP ends too early. A part of the picture is missing. Copy the file again');
  const d=ffmpeg(['-noautorotate','-i',file,'-frames:v','1','-sws_flags','accurate_rnd+full_chroma_int+full_chroma_inp+bicubic','-pix_fmt','rgba','-f','rawvideo','-']);if(!w||d.length<4*w*h)throw Error('This WebP is damaged');
  const data=shared(Uint8Array,4*w*h);data.set(d.subarray(0,4*w*h));return {...o,w,h,channels:4,bits:8,data};
}
const bareExif=p=>p.exif&&!Buffer.isBuffer(p.exif)?null:p.exif;
// Gives everything the engine needs: the numbers of the file as they are, and how they become
// working light. profile: auto, or the name of a space that the picture is known to be in.
function open(file,{profile='auto'}={}){
  const b=fs.readFileSync(file);return {...picture(b,file,profile),hash:crypto.createHash('sha256').update(b).update(profile).digest('hex').slice(0,24)};
}
function picture(b,file,profile='auto'){
  const k=kind(b);if(!k)throw Error('This file is no picture that can be opened. PNG, JPEG, TIFF, WebP and EXR can');if(NOT[k])throw Error(NOT[k]);
  const notes=[];let p;
  if(k==='png')p=png.read(b);else if(k==='tiff')p=tiff.read(b);else if(k==='webp')p=webp(b,file);
  else if(k==='jpeg'){p=jpeg.read(b,(form,said)=>ffmpeg(['-noautorotate','-i',file,'-frames:v','1','-pix_fmt',form,'-f','rawvideo','-'],undefined,said));notes.push(...p.notes);}
  else{p=exr.read(b);if(p.foreign){const q=JSON.parse(spawnSync('ffprobe',['-v','error','-show_streams','-of','json',file],{windowsHide:true}).stdout.toString()).streams[0],d=ffmpeg(['-i',file,'-frames:v','1','-pix_fmt','gbrapf32le','-f','rawvideo','-']),n=q.width*q.height;if(d.length<16*n)throw Error('This EXR is damaged');const f=new Float32Array(d.buffer.slice(d.byteOffset,d.byteOffset+16*n)),data=shared(Float32Array,4*n);for(let i=0;i<n;i++){data[4*i]=f[2*n+i];data[4*i+1]=f[i];data[4*i+2]=f[n+i];data[4*i+3]=f[3*n+i];}p={...p,w:q.width,h:q.height,channels:4,bits:32,data,multiplied:true};}}
  if(p.w*p.h>268e6)throw Error('This picture has more than 268 million points. That is the most this engine opens');
  const meta=exif.read(bareExif(p)),turn=meta.orientation||1;p=upright(p,turn);if(turn>1)notes.push('The camera noted a turn. The picture was set upright');
  const float=p.bits===32,colours=p.channels<3?1:3;let how,title,matrix=O.UNIT,curves=null,f=null;
  if(profile!=='auto'){const s=O.SPACES[profile];if(!s)throw Error('Unknown colour profile "'+profile+'". Known are '+Object.keys(O.SPACES).join(', '));how='said in the code';title=s.title;matrix=O.into(s);f=O.transfer(s.curve).dec;}
  else if(p.icc){const r=icc.read(p.icc);how='profile in the file';title=r.title;if(r.tabled)curves=r;else{matrix=r.matrix;f=r.curves;}if(r.grey&&colours===3)throw Error('This colour picture carries a profile for grey pictures');}
  else if(p.places||k==='exr'){const [rx,ry,gx,gy,bx,by,wx,wy]=p.gamma?[p.places[2],p.places[3],p.places[4],p.places[5],p.places[6],p.places[7],p.places[0],p.places[1]]:p.places||[.64,.33,.3,.6,.15,.06,.3127,.329];
    const white=[wx,wy],m=O.mul(O.adapt(O.xyz(white),O.xyz(O.D65)),O.primaries([[rx,ry],[gx,gy],[bx,by]],white));matrix=O.into({toXYZ:m});for(const s of Object.values(O.SPACES)){const e=O.into(s);if(e.every((v,i)=>Math.abs(v-matrix[i])<2e-5))matrix=e;}f=O.transfer(k==='exr'?1:p.gamma).dec;how=p.places?'primaries in the file':'linear light, primaries not named, taken as sRGB';title=k==='exr'?'linear light':'primaries and gamma';}
  else if(p.gamma){matrix=O.into(O.SPACES.srgb);f=O.transfer(Math.abs(p.gamma-2.2)<.01?'srgb':p.gamma).dec;how='gamma in the file';title='gamma '+p.gamma.toFixed(2);}
  else{const s=O.SPACES.srgb;matrix=O.into(s);f=float?x=>x:O.transfer('srgb').dec;title=float?'Linear sRGB':'sRGB';how=p.named?'named in the file':'assumed, because the file does not say';if(!p.named)notes.push(float?'The picture does not name its colours. They are taken as linear sRGB':'The picture does not name its colours. They are taken as sRGB');}
  const info={kind:k,width:p.w,height:p.h,bits:p.bits,channels:p.channels,profile:title,how,dpi:p.dpi||0,meta,notes,attributes:p.attributes};
  const source={w:p.w,h:p.h,channels:p.channels,data:p.data,matrix,multiplied:!!p.multiplied,opaque:!!p.opaque,luts:null,bits:p.bits};
  if(curves){ // A table-based profile: worked out once, as light, and kept in full numbers.
    const top=p.bits===8?255:p.bits===16?65535:1,C=p.channels,n=p.w*p.h,out=shared(Float32Array,n*C);let last='',o=[0,0,0];
    const seen=new Map();for(let i=0;i<n;i++){const a=p.data[i*C],g=p.data[i*C+1],l=p.data[i*C+2],q=a*4294967296+g*65536+l;if(q!==last){last=q;o=seen.get(q);if(!o){o=curves.whole([a/top,g/top,l/top]);if(seen.size<200000)seen.set(q,o);}}out[i*C]=o[0];out[i*C+1]=o[1];out[i*C+2]=o[2];if(C===4)out[i*C+3]=p.data[i*C+3]/top;}
    source.data=out;source.bits=32;return {info,source};
  }
  const F=Array.isArray(f)?f:[f,f,f];
  if(float){if(F[0](.5)!==.5||F[0](2)!==2){const out=shared(Float32Array,p.data.length),C=p.channels;for(let i=0;i<out.length;i++){const c=i%C;out[i]=c<colours?F[c](p.data[i]):p.data[i];}source.data=out;}}
  else{const n=p.bits===8?256:65536,luts=[];for(let c=0;c<colours;c++)if(c&&F[c]===F[0])luts.push(luts[0]);else{const t=shared(Float32Array,n);for(let i=0;i<n;i++)t[i]=F[c](i/(n-1));luts.push(t);}source.luts=luts;}
  return {info,source};
}

// On Windows a virus scanner or a folder that is being synchronised may hold a file for a moment.
// Windows then names one of several reasons, and for some of them Node only says UNKNOWN.
function move(from,to,rename=fs.renameSync){
  for(let n=0;;n++)try{return rename(from,to);}catch(e){if(!['EPERM','EBUSY','EACCES','UNKNOWN'].includes(e.code))throw e;if(n>=20)throw Error(path.basename(to)+' is held by another program. Close it there and export again');Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,100);}
}
const FORMATS={'.jpg':['jpeg',8,[8]],'.jpeg':['jpeg',8,[8]],'.png':['png',8,[8,16]],'.tif':['tiff',16,[8,16,32]],'.tiff':['tiff',16,[8,16,32]],'.webp':['webp',8,[8]],'.exr':['exr',32,[16,32]]};
// Writes beside the place first and then moves, so that a failed export leaves no half picture.
function save(file,p,{format,profile,quality,dpi,metadata,meta,notes}){
  const named=profile==='srgb'&&p.channels>2?'srgb':'',body=format==='exr'?null:icc.write(p.channels<3?'grey':profile);let out;
  const thumbnail=metadata.has('thumbnail')&&p.small?jpeg.write({...p.small,channels:3,quality:80}):null,ex=exif.write(meta,metadata,{width:p.w,height:p.h,thumbnail}),all={...p,icc:body,exif:ex,dpi,quality};
  if(format==='jpeg')out=jpeg.write(all);else if(format==='png')out=png.write({...all,named});else if(format==='tiff')out=tiff.write(all);
  else if(format==='exr')out=exr.write({...p,space:O.SPACES[profile],dpi,notes});
  else{
    const raw=ffmpeg(['-f','rawvideo','-pix_fmt',p.channels===4?'rgba':'rgb24','-s',p.w+'x'+p.h,'-i','-','-frames:v','1','-c:v','libwebp',...(quality>=100?['-lossless','1']:['-quality',String(quality)]),'-pix_fmt',quality>=100||p.channels===4&&quality>=100?'bgra':p.channels===4?'yuva420p':'yuv420p','-sws_flags','accurate_rnd+full_chroma_int+bicubic','-f','webp','-'],Buffer.from(p.data.buffer,p.data.byteOffset,p.data.byteLength));
    const keep=[],c=(t,b)=>{const h=Buffer.alloc(8);h.write(t,0,'latin1');h.writeUInt32LE(b.length,4);return Buffer.concat(b.length&1?[h,b,Buffer.alloc(1)]:[h,b]);};
    for(let q=12;q+8<=raw.length;){const t=raw.toString('latin1',q,q+4),n=raw.readUInt32LE(q+4);if(['ALPH','VP8 ','VP8L'].includes(t))keep.push(c(t,raw.subarray(q+8,q+8+n)));q+=8+n+(n&1);}
    const x=Buffer.alloc(10);x[0]=32|(p.channels===4?16:0)|(ex?8:0);x.writeUIntLE(p.w-1,4,3);x.writeUIntLE(p.h-1,7,3);const b=Buffer.concat([Buffer.from('WEBP'),c('VP8X',x),c('ICCP',body),...keep,...(ex?[c('EXIF',ex)]:[])]),h=Buffer.alloc(8);h.write('RIFF',0,'latin1');h.writeUInt32LE(b.length,4);out=Buffer.concat([h,b]);
  }
  fs.mkdirSync(path.dirname(file),{recursive:true});const part=file+'.'+process.pid+'.part';
  try{fs.writeFileSync(part,out);move(part,file);}catch(e){fs.rmSync(part,{force:true});throw e;}
  return out.length;
}
// Width and height without reading the whole picture, for formulas in the code.
function size(file){const b=fs.readFileSync(file),k=kind(b);if(!k||NOT[k])throw Error(NOT[k]||'This file is no picture that can be opened');
  if(k==='png')return [b.readUInt32BE(16),b.readUInt32BE(20)];if(k==='jpeg'){const m=jpeg.marks(b),o=exif.read(m.exif).orientation;return o>4?[m.h,m.w]:[m.w,m.h];}const p=picture(b,file).info;return [p.width,p.height];}
module.exports={open,picture,save,move,size,kind,FORMATS,ffmpeg};
