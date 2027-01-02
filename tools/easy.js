'use strict';
const fs=require('node:fs'),path=require('node:path');
const starters={light:'first_light',eclipse:'eclipse',tide:'tide',desk:'still_life',planet:'faultline',bike:'sundown',wall:'breakthrough',cut:'first_cut',math:'lab'};
function create(which='light',filename=which+'.eid'){
  if(!Object.hasOwn(starters,which))throw Error('Choose '+Object.keys(starters).join(', '));
  if(!filename.endsWith('.eid'))throw Error('Give the new file a .eid extension');
  const template=path.join(__dirname,'..','examples',starters[which]+'.eid');
  fs.copyFileSync(template,filename,fs.constants.COPYFILE_EXCL);
  return 'Created '+filename+'\n'+(which==='math'?'Run with eid run ':'Render with eid make ')+filename;
}
function describe(name,info){
  const list=info.fields.map((field,i)=>i<info.required?field:field+'='+JSON.stringify(info.defaults[i-info.required]));
  return name+'('+list.join(', ')+')';
}
function words(E,query){
  const parts=[];
  for(const [group,ops] of Object.entries(E.filmWords)){
    if(!query||query===group||Object.hasOwn(ops,query)){
      parts.push(group==='photo'?'photo "My photo" {':group+' "My film" 3s at 60 size 1920x1080 {');
      for(const [name,info] of Object.entries(ops))if(!query||query===group||query===name)
        parts.push('  '+describe(name,info)+'   // '+info.full);
      parts.push('}');
    }
  }
  if(parts.length)return 'Values after = are defaults. For a named value write name: value.\n'+parts.join('\n');
  const fns=require('./schema')(E.standard).functions.filter(f=>f.name===query||f.name.startsWith(query+'_'));
  if(!fns.length)throw Error('Unknown command. Try eid help film, eid help edit or eid help math');
  return fns.map(f=>f.name+'('+f.parameters.map(p=>p.name+': '+p.type).join(', ')+') -> '+f.result).join('\n');
}
function route(E,file){
  const source=fs.readFileSync(file,'utf8');
  const t=E.lex(source);
  for(let i=0;i<t.length-1;i++){
    if(t[i].t!=='id')continue;
    const op=t[i].v;
    if(op==='photo'&&(t[i+1].t==='str'||t[i+1].v==='{'))return 'photo';
    if((op==='film'||op==='edit')&&['str','num'].includes(t[i+1].t))
      return op==='film'?'studio':'film';
    if(t[i+1].v==='('){
      if(op==='studio_begin')return 'studio';
      if(op==='film_begin')return 'film';
    }
  }
  throw Error('Expected a film, edit or photo block. Use eid run for an ordinary program.');
}
async function make(E,cmd,args){
  if(!args.length)throw Error('Give a .eid film, for example eid make examples/first_light.eid');
  const [file,...rest]=args;
  const mode=route(E,file);
  // A photo has no frames. "still" and "board" show it, and "make" writes the exports that it names.
  if(mode==='photo')return require('../film/tools/photo').main(cmd==='make'?['render',file,...rest]:['frame',file,...rest,...(rest.includes('--out')?[]:['--out',file.replace(/\.eid$/i,'')+'-view.png'])]);
  const action=cmd==='make'?'render':cmd==='board'?'board':'frame';
  const base=file.replace(/\.eid$/i,'');
  if(action==='frame'&&!rest.includes('--frame')){
    const pick=/^\d+$/.test(rest[0]||'')?rest.shift():'0';
    rest.push('--frame',pick);
  }
  if(!rest.includes('--out')){
    const dest=base+(action==='render'?'.mp4':action==='board'?'-board.png':'-f'+rest[rest.indexOf('--frame')+1]+'.png');
    if(fs.existsSync(dest))throw Error(dest+' exists. Choose a new --out path.');
    rest.push('--out',dest);
  }
  if(!rest.includes('--strict'))rest.push('--strict');
  const engine=mode==='studio'?require('../film/tools/studio'):require('../film/tools/timeline');
  return engine.main([action,file,...rest]);
}
module.exports={make,create,describe,words,route};
