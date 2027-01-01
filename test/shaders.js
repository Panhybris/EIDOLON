'use strict';
// smoothstep(a,b,x) has no defined answer when a is not below b. One graphics
// card still draws it, the next one may not, and no compiler says a word.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const folder=path.join(__dirname,'..','film','shaders');
const mix=(a,b,t)=>a+(b-a)*t;
function calls(text){
  const found=[];
  for(const m of text.matchAll(/\bsmoothstep\s*\(/g)){
    const start=m.index+m[0].length,parts=[];let depth=1,from=start,i=start;
    for(;depth&&i<text.length;i++){
      const c=text[i];
      if(c==='('||c==='[')depth++;
      else if(c===')'||c===']'){if(!--depth)parts.push(text.slice(from,i));}
      else if(c===','&&depth===1){parts.push(text.slice(from,i));from=i+1;}
    }
    found.push({line:text.slice(0,m.index).split('\n').length,parts});
  }
  return found;
}
// A name stands for any size, so try several. Wrong is what is swapped for all.
function value(text,size){
  const plain=text.replace(/\bfloat\s*\(/g,'(').replace(/\bvec[234]\(([^(),]*)\)/g,'($1)').replace(/\bmix\s*\(/g,'@(')
    .replace(/[A-Za-z_][\w.]*(\[[^\]]*\](\.\w+)?)?/g,()=>`(${size})`).replace(/@\(/g,'mix(');
  return Function('mix',`'use strict';return (${plain});`)(mix);
}
function swapped(text){
  return calls(text).filter(({parts})=>parts.length===3&&[.02,.3,.9,7,60].every(size=>!(value(parts[0],size)<value(parts[1],size)))).map(c=>c.line);
}
assert.deepEqual(swapped('a=smoothstep(.3,.1,x);\nb=smoothstep(.1,.3,x);\nc=smoothstep(r+.1,r-.1,x);\nd=smoothstep(.5+k*.1,0.,abs(x));\ne=smoothstep(.2,.2,x);\nf=smoothstep(e,mix(e,1.,.75),x);\ng=smoothstep(.05,.16,x);'),[1,3,4,5]);
let seen=0;
const files=fs.readdirSync(folder).filter(f=>/\.(glsl|comp)$/.test(f));
for(const file of files){
  const text=fs.readFileSync(path.join(folder,file),'utf8').replace(/\/\/.*$/gm,'');
  seen+=calls(text).length;
  assert.deepEqual(swapped(text),[],`${file}: the smaller number of smoothstep comes first. Write 1.-smoothstep(small,large,x) for a falling edge`);
}
assert.ok(files.length>10&&seen>100,'the shaders were not read');
console.log(`Shaders: ${seen} soft edges in ${files.length} files, and none of them is swapped.`);
