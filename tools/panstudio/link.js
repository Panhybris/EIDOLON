// The link between code and picture. It reads the calls of a film out of the
// source, says what each argument is, and changes only the characters that must
// change. Comments, spaces, loops, formulas and names stay as they were written.
// The same file runs in the Panstudio window and in Node.
(function(root,make){const api=make;if(typeof module==='object'&&module.exports)module.exports=api;else root.EidLink=api;})(globalThis,function(E){
'use strict';
// Every call of a film word, with the place of each argument. Inside film { } and edit { }
// the short words hold, each block with its own. Elsewhere only the long names do.
function calls(src){
  let tokens;try{tokens=E.lex(src);}catch{return [];}
  const out=[];let level=0,inside=null;
  for(let i=0;i<tokens.length-1;i++){
    const t=tokens[i],n=tokens[i+1];
    if(t.t==='op'){if(t.v==='{')level++;else if(t.v==='}'&&--level<=0)inside=null;continue;}
    if(t.t!=='id')continue;
    if(!level&&(t.v==='film'||t.v==='edit'||t.v==='photo')&&n.t==='str'){inside=t.v;continue;}
    if(n.t!=='op'||n.v!=='('||tokens[i-1]?.v==='fn'||tokens[i-1]?.v==='.')continue;
    const long=/^(studio|film|photo)_(\w+)$/.exec(t.v),set=long?({studio:'film',film:'edit',photo:'photo'})[long[1]]:inside,name=long?long[2]:t.v;
    const info=set&&Object.prototype.hasOwnProperty.call(E.filmWords[set],name)?E.filmWords[set][name]:null;
    if(!info||CONTROL.has(t.v))continue;
    let depth=0,j=i+1,from=i+2;const parts=[];
    for(;j<tokens.length;j++){
      const q=tokens[j];if(q.t==='eof')break;
      if(q.t==='op'&&'([{'.includes(q.v))depth++;
      else if(q.t==='op'&&')]}'.includes(q.v)){if(--depth===0)break;}
      else if(q.t==='op'&&q.v===','&&depth===1){parts.push(tokens.slice(from,j));from=j+1;}
    }
    if(tokens[j]?.v!==')')continue;
    if(j>from||parts.length)parts.push(tokens.slice(from,j));
    const args=parts.map((p,k)=>{
      p=p.filter(q=>q.t!=='nl');if(!p.length)return null;
      const named=p.length>2&&p[0].t==='id'&&p[1].v===':'&&info.fields.includes(p[0].v),v=named?p.slice(2):p;
      return {field:named?p[0].v:info.fields[k],named,s:p[0].s,e:p.at(-1).e,vs:v[0].s,ve:v.at(-1).e,...sort(v,src)};
    }).filter(Boolean);
    const a=src.lastIndexOf('\n',t.s-1)+1;
    out.push({name,set,prefix:long?long[1]+'_':'',info,s:t.s,ne:t.e,e:tokens[j].e,args,line:t.line,indent:/^[ \t]*/.exec(src.slice(a))[0]});
  }
  return out;
}
// A number with a name that the command line can set: its usual value may be changed here.
const CONTROL=new Set(['film_num','film_text','option','word']);
// A plain number, colour, text or yes/no can be written anew. All else is a formula.
function sort(v,src){
  const text=src.slice(v[0].s,v.at(-1).e);
  if(v.length>5&&v[0].t==='id'&&CONTROL.has(v[0].v)&&v[1].v==='('&&v[2].t==='str'&&v[3].v===','&&v.at(-1).v===')'){
    const inner=v.slice(4,-1),q=sort(inner,src);
    if(q.sort==='number'||q.sort==='text')return {...q,whole:text,control:v[2].v,vs:inner[0].s,ve:inner.at(-1).e};
  }
  if(v.length===1&&v[0].t==='num')return {text,sort:'number',value:v[0].v};
  if(v.length===2&&v[0].v==='-'&&v[1].t==='num')return {text,sort:'number',value:-v[1].v};
  if(v.length===1&&v[0].t==='color')return {text,sort:'color'};
  if(v.length===1&&v[0].t==='str')return {text,sort:'text',value:v[0].v};
  if(v.length===1&&v[0].t==='id'&&(v[0].v==='true'||v[0].v==='false'))return {text,sort:'bool'};
  return {text,sort:'formula'};
}
const at=(src,s)=>calls(src).find(c=>c.s===s)||null;
const places=t=>{const m=/\.(\d+)/.exec(t);return m?m[1].length:0;};
// A number as somebody would type it: no more digits than the change needs.
function say(n,old=''){
  const size=Math.abs(n),fine=Math.max(Math.min(places(old),6),size>=100?1:size>=.5?3:4);
  let t=n.toFixed(fine);if(t.includes('.'))t=t.replace(/0+$/,'').replace(/\.$/,'');
  return t==='-0'?'0':t;
}
const unitOf=t=>/[a-zA-Z°%][a-zA-Z°%/²³^0-9]*$/.exec(t.replace(/^-?[\d.]+(e[+-]?\d+)?/,''))?.[0]||'';
// Adds an amount to a formula. A number at its end takes it in, otherwise it is added there.
function shift(src,arg,by){
  const toks=E.lex(src.slice(arg.vs,arg.ve)).filter(t=>t.t!=='nl'&&t.t!=='eof');let depth=0,weak=false,last=-1;
  toks.forEach((t,i)=>{if(t.t==='op'){if('([{'.includes(t.v))depth++;else if(')]}'.includes(t.v))depth--;else if(!depth&&i&&(t.v==='+'||t.v==='-')&&!['op'].includes(toks[i-1].t)||!depth&&i&&(t.v==='+'||t.v==='-')&&')]'.includes(toks[i-1].v))last=i;else if(!depth&&['?','<','>','<=','>=','==','!='].includes(t.v))weak=true;}else if(!depth&&t.t==='id'&&['and','or','not','if','else'].includes(t.v))weak=true;});
  const end=toks.at(-1);
  if(!weak&&last===toks.length-2&&end.t==='num'&&!end.unit){
    const now=(toks[last].v==='-'?-1:1)*end.v+by,old=src.slice(arg.vs+end.s,arg.vs+end.e),t=say(Math.abs(now),old);
    if(Number(t)===0)return [{s:arg.vs+toks[last-1].e,e:arg.ve,text:''}];
    return [{s:arg.vs+toks[last].s,e:arg.vs+toks[last].e,text:now<0?'-':'+'},{s:arg.vs+end.s,e:arg.ve,text:t}];
  }
  const t=say(Math.abs(by));if(Number(t)===0)return [];
  const tail=(by<0?' - ':' + ')+t;
  return weak?[{s:arg.vs,e:arg.vs,text:'('},{s:arg.ve,e:arg.ve,text:')'+tail}]:[{s:arg.ve,e:arg.ve,text:tail}];
}
// Writes one value of a call. now: what the formula gives for the object in hand.
function set(src,call,field,value,now){
  const arg=call.args.find(a=>a.field===field);
  const hex=/^#[\da-f]{6}$/i.test(value);
  const write=old=>typeof value==='number'?say(value,old):typeof value==='boolean'?String(value):hex&&/^"[\da-f]{6}"$/i.test(old)?'"'+value.slice(1).toLowerCase()+'"':hex&&!old.startsWith('"')&&!call.prefix?value.toLowerCase():
    '"'+String(value).replace(/["\n\r]/g,'')+'"';
  if(!arg){
    if(!call.info.fields.includes(field))throw Error(call.name+' has no '+field);
    // Left out so far, so it had its default. It is added by name, at the end.
    const close=call.e-1;return [{s:close,e:close,text:(call.args.length?', ':'')+field+':'+write('')}];
  }
  if(arg.sort==='formula'){
    if(typeof value!=='number'||!Number.isFinite(now))throw Error('This is a formula. Change it in the code');
    return shift(src,arg,value-now);
  }
  if(arg.sort==='number'&&typeof value==='number'){
    const unit=unitOf(arg.text);if(unit)value/=Math.abs(arg.value/parseFloat(arg.text))||1;
    const text=say(value,arg.text)+unit;return text===arg.text?[]:[{s:arg.vs,e:arg.ve,text}];
  }
  const text=write(arg.text);return text===arg.text?[]:[{s:arg.vs,e:arg.ve,text}];
}
// A new statement behind another one: on a line of its own, or in the same line inside braces.
function after(src,call,line){
  const end=src.indexOf('\n',call.e),rest=src.slice(call.e,end<0?src.length:end);
  if(/^\s*(\/\/.*)?\r?$/.test(rest)){const p=end<0?src.length:end-(src[end-1]==='\r'?1:0);return [{s:p,e:p,text:'\n'+call.indent+line}];}
  return [{s:call.e,e:call.e,text:'; '+line}];
}
// How this film is written, and where its statements stand: a film or an edit in a
// block of its own with short words, or "on start" with the long names.
function style(src){
  let t;try{t=E.lex(src);}catch{return null;}
  const top=[];let d=0;t.forEach((q,k)=>{if(q.t==='op'){if(q.v==='{')d++;else if(q.v==='}')d--;}else if(!d&&q.t==='id')top.push(k);});
  let i=top.find(k=>(t[k].v==='film'||t[k].v==='edit'||t[k].v==='photo')&&t[k+1].t==='str'),set=i===undefined?null:t[i].v,prefix='';
  if(i===undefined){
    const long=t.find(q=>q.t==='id'&&/^(studio|film|photo)_begin$/.test(q.v));if(!long)return null;
    set={studio_begin:'film',film_begin:'edit',photo_begin:'photo'}[long.v];prefix=long.v.replace('begin','');i=top.filter(k=>t[k].s<long.s).at(-1);
  }
  while(i<t.length&&t[i].v!=='{')i++;
  for(let k=i,n=0;k<t.length;k++){if(t[k].t!=='op')continue;if(t[k].v==='{')n++;else if(t[k].v==='}'&&--n===0)return {set,prefix,open:t[i].e,close:t[k].s};}
  return null;
}
// A statement in the way this film is written. The long names want every argument.
function write(how,name,args){
  const info=E.filmWords[how.set][name],word=d=>typeof d==='number'?String(d):'"'+d+'"';let a=args.map(v=>typeof v==='number'?say(v):v);
  if(how.prefix){a=info.fields.map((f,i)=>a[i]??word(info.defaults[i-info.required]));a=a.map(v=>/^#[\da-f]{6}$/i.test(v)?'"'+v.slice(1)+'"':v);}
  return how.prefix+name+'('+a.join(', ')+')';
}
function append(src,lines){
  const b=style(src);if(!b)throw Error('This file has no film yet');
  const head=src.lastIndexOf('\n',b.close-1)+1,own=/^[ \t]*$/.test(src.slice(head,b.close));
  const text=lines.map(l=>'  '+l+'\n').join('');
  return own?[{s:head,e:head,text}]:[{s:b.close,e:b.close,text:'\n'+text}];
}
// Takes a whole statement away, and its line when nothing else stands on it.
function remove(src,call){
  const a=src.lastIndexOf('\n',call.s-1)+1;let b=src.indexOf('\n',call.e);b=b<0?src.length:b+1;
  if(/^[ \t]*$/.test(src.slice(a,call.s))&&/^\s*(\/\/.*)?\r?\n?$/.test(src.slice(call.e,b)))return [{s:a,e:b,text:''}];
  // In a longer line one semicolon goes with it: the one behind it, or else the one before it.
  const m=/^\s*;\s*/.exec(src.slice(call.e,b)),q=m?null:/;\s*$/.exec(src.slice(a,call.s));return [{s:call.s-(q?q[0].length:0),e:call.e+(m?m[0].length:0),text:''}];
}
// Several changes at once. They must not overlap.
function apply(src,edits){
  const list=[...edits].sort((a,b)=>b.s-a.s||b.e-a.e);let at=Infinity;
  for(const q of list){if(q.e>at||q.s>q.e||q.s<0||q.e>src.length)throw Error('Changes overlap');at=q.s;src=src.slice(0,q.s)+q.text+src.slice(q.e);}
  return src;
}
// Where a place in the old text is found in the new one.
function follow(p,edits){let by=0;for(const q of edits)if(q.e<=p&&!(q.s===p&&q.e===p))by+=q.text.length-(q.e-q.s);else if(q.s<p)return null;return p+by;}
// The smallest change that turns one text into another, for text that somebody typed.
function between(a,b){
  if(a===b)return [];let s=0;const n=Math.min(a.length,b.length);while(s<n&&a[s]===b[s])s++;
  let e=0;while(e<n-s&&a[a.length-1-e]===b[b.length-1-e])e++;return [{s,e:a.length-e,text:b.slice(s,b.length-e)}];
}
return {calls,at,set,shift,after,append,remove,style,write,apply,follow,between,say,sort};
});
