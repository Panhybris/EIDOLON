'use strict';
// Reads a .glb model: which parts, joints, clips and face shapes it has, and
// the points that hair can grow on. film/src/GltfAsset.cs loads the same parts
// in the same order.
const fs=require('node:fs'),path=require('node:path');
const COUNT={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
const TYPE={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
function read(file) {
  const raw=fs.readFileSync(file);
  if(raw.length<20||raw.readUInt32LE(0)!==0x46546C67)throw Error(path.basename(file)+' is not a .glb model');
  const size=raw.readUInt32LE(12),json=JSON.parse(raw.toString('utf8',20,20+size));
  let bin=Buffer.alloc(0);
  for(let at=20+size;at+8<=raw.length;at+=8+raw.readUInt32LE(at))
    if(raw.readUInt32LE(at+4)===0x004E4942){bin=raw.subarray(at+8,at+8+raw.readUInt32LE(at));break;}
  const numbers=i=>{
    const a=json.accessors[i],v=json.bufferViews[a.bufferView],per=COUNT[a.type],T=TYPE[a.componentType],wide=T.BYTES_PER_ELEMENT;
    const from=(v.byteOffset??0)+(a.byteOffset??0),step=v.byteStride??wide*per,out=new (a.normalized?Float32Array:T)(a.count*per);
    if(a.sparse)throw Error(path.basename(file)+' stores points sparsely. Export it without sparse accessors');
    const top={Uint8Array:255,Uint16Array:65535,Int8Array:127,Int16Array:32767}[T.name];
    const view=new DataView(bin.buffer,bin.byteOffset,bin.length),get={5120:'getInt8',5121:'getUint8',5122:'getInt16',5123:'getUint16',5125:'getUint32',5126:'getFloat32'}[a.componentType];
    for(let k=0;k<a.count;k++)for(let c=0;c<per;c++){
      const n=view[get](from+k*step+c*wide,true);out[k*per+c]=a.normalized?n/top:n;
    }
    return out;
  };
  const parts=[];
  for(const node of json.nodes??[]) {
    if(node.mesh===undefined)continue;
    const mesh=json.meshes[node.mesh];
    for(const p of mesh.primitives)if(p.attributes.POSITION!==undefined)
      parts.push({mesh:mesh.name??'',material:json.materials?.[p.material]?.name??'',skinned:node.skin!==undefined,
        attributes:p.attributes,indices:p.indices,shapes:mesh.extras?.targetNames??[],numbers});
  }
  if(!parts.length)throw Error(path.basename(file)+' has no surface');
  return {file,parts,extras:json.extras,joints:[...new Set((json.skins??[]).flatMap(s=>s.joints.map(j=>json.nodes[j].name)))],
    clips:(json.animations??[]).map((a,i)=>a.name??'clip'+i),shapes:[...new Set(parts.flatMap(p=>p.shapes))].filter(s=>!s.endsWith('_half'))};
}
module.exports={read};
