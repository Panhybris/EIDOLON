'use strict';
// Long sums that come out the same each time are done once on a computer and then kept, in
// memory and in a folder of the system's temporary files. Numbers are kept whole, so a kept
// answer is the same to the last bit. A change in the program that made it asks for a new one.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),v8=require('node:v8'),crypto=require('node:crypto');
const FOLDER=path.join(os.tmpdir(),'eidolon-kept'),MOST=60,here=new Map(),program=new Map();
// source: the file of the program that makes the answer. question: plain values.
function kept(source,question,make){
  if(!program.has(source))program.set(source,crypto.createHash('sha1').update(fs.readFileSync(source)).digest('hex'));
  const key=crypto.createHash('sha1').update(program.get(source)+JSON.stringify(question)).digest('hex');
  if(here.has(key))return here.get(key);
  const file=path.join(FOLDER,key);let answer;
  try{answer=v8.deserialize(fs.readFileSync(file));const now=new Date();fs.utimesSync(file,now,now);}catch{
    answer=make();
    // Another process may do the same at this moment. Each writes its own file whole and then gives it the name.
    try{
      fs.mkdirSync(FOLDER,{recursive:true});const t=file+'.'+process.pid+'.'+Math.random().toString(36).slice(2);fs.writeFileSync(t,v8.serialize(answer));fs.renameSync(t,file);
      const old=fs.readdirSync(FOLDER).map(f=>path.join(FOLDER,f)).map(f=>({f,t:fs.statSync(f).mtimeMs})).sort((a,b)=>b.t-a.t).slice(MOST);for(const {f} of old)fs.rmSync(f,{force:true});
    }catch{}
  }
  if(here.size>=MOST)here.delete(here.keys().next().value);here.set(key,answer);return answer;
}
module.exports={kept,FOLDER};
