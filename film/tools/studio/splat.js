'use strict';
// 3D Gaussian splats: a photographed place stored as soft coloured blobs.
// Reads the common .ply layout described by Kerbl, Kopanas, Leimkuehler and
// Drettakis, "3D Gaussian Splatting for Real-Time Radiance Field Rendering",
// 2023. Written from the paper. Their program is for non-commercial use only
// and none of it is used here.
const fs=require('node:fs');
const {BufferGeometry,BufferAttribute}=require('three');
const LIMIT=1000000,STRIDE=28;
const sigmoid=x=>1/(1+Math.exp(-x));
// Captures are fitted to ordinary pictures, so their colours are encoded.
const decode=c=>c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);
const kinds={float:['readFloatLE',4],float32:['readFloatLE',4],double:['readDoubleLE',8],float64:['readDoubleLE',8],uchar:['readUInt8',1],uint8:['readUInt8',1],char:['readInt8',1],int8:['readInt8',1],
  short:['readInt16LE',2],int16:['readInt16LE',2],ushort:['readUInt16LE',2],uint16:['readUInt16LE',2],int:['readInt32LE',4],int32:['readInt32LE',4],uint:['readUInt32LE',4],uint32:['readUInt32LE',4]};
function read(file){
  const bytes=fs.readFileSync(file),stop=bytes.indexOf('end_header\n');
  if(bytes.toString('latin1',0,3)!=='ply'||stop<0)throw Error('Expected a .ply file of Gaussian splats');
  const head=bytes.toString('latin1',0,stop).split(/\r?\n/);
  if(!head.includes('format binary_little_endian 1.0'))throw Error('Splat files must be binary little-endian .ply');
  let count=0,stride=0,inside=false;const at={};
  for(const line of head){
    const w=line.trim().split(/\s+/);
    if(w[0]==='element'){if(count&&!inside)break;inside=w[1]==='vertex';if(inside)count=Number(w[2]);else if(!count)throw Error('Splats must come first in the .ply');}
    if(w[0]==='property'&&inside){const k=kinds[w[1]];if(!k)throw Error('Unknown .ply number '+w[1]);at[w[2]]=[k[0],stride];stride+=k[1];}
  }
  for(const name of ['x','y','z','opacity','scale_0','scale_1','scale_2','rot_0','rot_1','rot_2','rot_3','f_dc_0','f_dc_1','f_dc_2'])
    if(!at[name])throw Error('This .ply has no '+name+', so it is not a Gaussian splat file');
  if(!(count>0&&count<=LIMIT))throw Error('Use between 1 and '+LIMIT+' splats');
  const start=stop+11;
  if(bytes.length<start+count*stride)throw Error('The splat file is cut short');
  const get=(i,name)=>bytes[at[name][0]](start+i*stride+at[name][1]);
  // Colour may change with direction. The first order is kept, as in the paper.
  let rest=0;while(at['f_rest_'+rest])rest++;
  const per=rest/3,list=[];
  for(let i=0;i<count;i++){
    const f=[0,1,2].map(c=>[get(i,'f_dc_'+c),...[0,1,2].map(k=>per>=3?get(i,'f_rest_'+(c*per+k)):0)]);
    list.push({at:['x','y','z'].map(k=>get(i,k)),size:[0,1,2].map(k=>Math.exp(get(i,'scale_'+k))),
      turn:[0,1,2,3].map(k=>get(i,'rot_'+k)),opacity:sigmoid(get(i,'opacity')),colour:f});
  }
  return list;
}
// Each splat: centre and opacity, three rows that map space to its unit
// sphere, then colour with its change along x, y and z. All linear light.
function build(list){
  const kept=list.filter(s=>s.opacity>.004&&s.size.every(v=>v>0&&Number.isFinite(v))&&s.at.every(Number.isFinite));
  if(!kept.length)throw Error('No visible splats');
  const data=new Float32Array(kept.length*STRIDE),points=new Float32Array(kept.length*24),index=new Uint32Array(kept.length*36);
  const faces=[0,2,1,1,2,3,4,5,6,5,7,6,0,1,4,1,5,4,2,6,3,3,6,7,0,4,2,2,4,6,1,3,5,3,7,5];
  kept.forEach((s,i)=>{
    let [w,x,y,z]=s.turn;const l=Math.hypot(w,x,y,z)||1;w/=l;x/=l;y/=l;z/=l;
    // Columns of the turn are the axes of the blob.
    const axis=[[1-2*(y*y+z*z),2*(x*y+w*z),2*(x*z-w*y)],[2*(x*y-w*z),1-2*(x*x+z*z),2*(y*z+w*x)],[2*(x*z+w*y),2*(y*z-w*x),1-2*(x*x+y*y)]];
    const size=s.size.map(v=>Math.max(v,1e-5)),reach=Math.sqrt(2*Math.log(Math.max(1.02,s.opacity/.004)));
    data.set([...s.at,s.opacity,...axis.flatMap((a,k)=>[...a.map(v=>v/size[k]),0])],i*STRIDE);
    for(let c=0;c<3;c++){
      const base=.5+.28209479*s.colour[c][0];
      const slope=[-.48860251*s.colour[c][3],-.48860251*s.colour[c][1],.48860251*s.colour[c][2]];
      data.set([base,...slope],i*STRIDE+16+c*4);
    }
    for(let k=0;k<8;k++){
      const sign=[k&1?1:-1,k&2?1:-1,k&4?1:-1];
      for(let j=0;j<3;j++)points[(i*8+k)*3+j]=s.at[j]+reach*(sign[0]*axis[0][j]*size[0]+sign[1]*axis[1][j]*size[1]+sign[2]*axis[2][j]*size[2]);
    }
    for(let k=0;k<36;k++)index[i*36+k]=i*8+faces[k];
  });
  const mesh=new BufferGeometry();
  mesh.setAttribute('position',new BufferAttribute(points,3));
  mesh.setAttribute('normal',new BufferAttribute(new Float32Array(points.length).fill(0).map((_,i)=>i%3===1?1:0),3));
  mesh.setIndex(new BufferAttribute(index,1));
  mesh.splats=data;mesh.count=kept.length;
  return mesh;
}
// Write blobs in the same layout other programs use.
function save(file,list){
  const names=['x','y','z','f_dc_0','f_dc_1','f_dc_2','opacity','scale_0','scale_1','scale_2','rot_0','rot_1','rot_2','rot_3'];
  const head='ply\nformat binary_little_endian 1.0\nelement vertex '+list.length+'\n'+names.map(n=>'property float '+n).join('\n')+'\nend_header\n';
  const body=new Float32Array(list.length*14);
  list.forEach((s,i)=>body.set([...s.at,...s.colour.map(c=>(c-.5)/.28209479),Math.log(s.opacity/(1-s.opacity)),...s.size.map(Math.log),...s.turn],i*14));
  fs.writeFileSync(file,Buffer.concat([Buffer.from(head,'latin1'),Buffer.from(body.buffer)]));
}
module.exports={read,build,save,decode,STRIDE};
