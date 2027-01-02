// The text of the film, its one history for code and picture, and the editor.
const L=()=>window.LINK,E=()=>window.EID;
export class Doc{
  constructor(){this.text='';this.back=[];this.fore=[];this.saved='';this.on=new Set();this.held=null;this.beside=new Map();this.besideSaved=new Map();}
  load(text){this.beside=new Map();this.besideSaved=new Map();this.text=this.saved=text;this.back=[];this.fore=[];this.held=null;this.say([],'load');}
  get dirty(){return this.text!==this.saved||this.sides().length>0;}
  // Files of strokes beside the film. They are changed, undone and saved together with it.
  sides(){return [...this.beside].filter(([k,v])=>v!==this.besideSaved.get(k));}
  lay(q,after){if(q.beside)this.beside.set(q.beside.path,after?q.beside.after:q.beside.before);}
  say(edits,why){for(const f of this.on)f(edits,why);}
  // label: what it was, for the menu. join: changes with the same name soon after one another are one step.
  edit(edits,{label='Typing',join=null,spot=null,why='edit',beside=null}={}){
    edits=edits.filter(q=>q.s!==q.e||q.text);if(!edits.length&&!beside)return false;
    const before=this.text,after=L().apply(before,edits),now=performance.now(),last=this.back.at(-1);if(after===before&&!beside)return false;
    this.text=after;if(beside){this.lay({beside},true);this.back.push({before,after,label,join:null,when:now,spot:this.spot?.(),beside});}else if(join&&last?.join===join&&now-last.when<900&&!this.fore.length){last.after=after;last.when=now;last.spotAfter=spot;}else{this.back.push({before,after,label,join,when:now,spot:this.spot?.(),spotAfter:spot});if(this.back.length>400)this.back.shift();}
    this.fore=[];this.say(edits,why);return true;
  }
  // While something is dragged the text already follows. One step remains at the end.
  hold(){this.held={base:this.text,spot:this.spot?.()};}
  trial(edits){const old=this.text;this.text=L().apply(this.held.base,edits);if(old!==this.text)this.say(L().between(old,this.text),'trial');}
  drop(label,keep=true){const h=this.held;this.held=null;if(!h||h.base===this.text)return false;const now=this.text;if(!keep){this.text=h.base;this.say(L().between(now,h.base),'edit');return false;}this.back.push({before:h.base,after:now,label,join:null,when:0,spot:h.spot});this.fore=[];this.say([],'edit');return true;}
  step(from,to,way){const q=from.pop();if(!q)return;to.push(q);this.lay(q,way);const old=this.text;this.text=way?q.after:q.before;this.say(L().between(old,this.text),way?'redo':'undo');return q;}
  undo(){return this.step(this.back,this.fore,false);}redo(){return this.step(this.fore,this.back,true);}
}
const KEY=new Set('film edit photo at size for in if else let const fn return while and or not true false use game test on do repeat break match struct enum global by to step'.split(' '));
// The words that hold in this text: those of a 3D film or of a cut film, short or with their long names.
const wordsOf=src=>{const h=L().style(src),w=E().filmWords[h?.set||'film'],p=h?.prefix||'';return p?Object.fromEntries(Object.entries(w).map(([n,i])=>[p+n,i])):w;};
const safe=t=>t.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[c]);
// Colours the text. marks: places that stand out, such as the chosen statement or a mistake.
function paint(src,marks){
  let toks=[];try{toks=E().lex(src);}catch(e){try{toks=E().lex(src.slice(0,e.s)).filter(t=>t.s<e.s);}catch{}}
  const words=wordsOf(src),bits=[];let p=0;
  const add=(a,b,c)=>{if(b>a)bits.push([a,b,c]);};
  const gap=(a,b)=>{const t=src.slice(a,b);let m,i=0;const r=/\/\/[^\n]*/g;while((m=r.exec(t))){add(a+i,a+m.index,'');add(a+m.index,a+m.index+m[0].length,'c');i=m.index+m[0].length;}add(a+i,b,'');};
  toks.forEach((t,i)=>{if(t.t==='eof'||t.t==='nl'||t.s<p)return;gap(p,t.s);const n=toks[i+1];
    add(t.s,t.e,t.t==='num'?'n':t.t==='str'?'s':t.t==='color'?'h':t.t==='op'?'o':KEY.has(t.v)?'k':n?.v==='('&&(Object.hasOwn(words,t.v)||/^(studio|film|photo)_/.test(t.v))?'w':n?.v===':'&&n.t==='op'?'l':'');p=t.e;});
  gap(p,src.length);let out='';
  for(const [a,b,c] of bits){let q=a;const cuts=[...new Set(marks.flatMap(m=>[m.s,m.e]).filter(x=>x>a&&x<b))].sort((x,y)=>x-y);for(const e of [...cuts,b]){const on=marks.filter(m=>m.s<=q&&m.e>=e).map(m=>m.c).join(' '),t=safe(src.slice(q,e)),cls=(c+' '+on).trim();out+=cls?`<span class="${cls}"${c==='h'?` style="border-color:${src.slice(a,b)}"`:''}>${t}</span>`:t;q=e;}}
  return out+'\n';
}
export class Editor{
  constructor(doc,{onCaret,onRun}){
    const $=id=>document.getElementById(id);this.doc=doc;this.$=$;this.text=$('text');this.ink=$('ink');this.gutter=$('gutter');this.paper=$('paper');this.chip=$('chip');this.hintBox=$('hint');this.offer=$('offer');this.marks={};this.onCaret=onCaret;
    doc.spot=()=>this.text.selectionStart;
    doc.on.add((edits,why)=>{if(this.text.value!==doc.text){const a=this.text.selectionStart,b=this.text.selectionEnd,keep=p=>{let by=0;for(const q of edits)if(q.e<=p)by+=q.text.length-(q.e-q.s);else if(q.s<p)by+=Math.min(0,q.s-p+q.text.length);return p+by;};this.text.value=doc.text;if(why!=='load'){if(why==='undo'||why==='redo'){const q=edits[0];if(q)this.text.setSelectionRange(q.s+q.text.length,q.s+q.text.length);}else this.text.setSelectionRange(keep(a),keep(b));}}this.draw();});
    const t=this.text;
    t.addEventListener('input',e=>{const edits=L().between(doc.text,t.value),c=t.selectionStart;doc.edit(edits,{label:'Typing',join:/^insertText|^deleteContent/.test(e.inputType)?'type'+(e.data===' '||e.inputType.startsWith('delete')?e.inputType:''):null,spot:c});this.suggest();this.near();});
    t.addEventListener('keydown',e=>this.press(e));for(const k of ['keyup','click'])t.addEventListener(k,e=>{if(k==='keyup'&&(e.key==='Escape'||e.key==='Shift'||e.key==='Control'))return;this.near();this.onCaret(t.selectionStart);});
    t.addEventListener('blur',()=>setTimeout(()=>{this.offer.hidden=true;this.hintBox.hidden=true;if(!this.chip.contains(document.activeElement)&&!this.pulling)this.chip.hidden=true;},160));
    this.paper.addEventListener('scroll',()=>{this.chip.hidden=this.offer.hidden=this.hintBox.hidden=true;});
    this.offer.addEventListener('mousedown',e=>{e.preventDefault();const li=e.target.closest('li');if(li)this.take(+li.dataset.i);});
  }
  mark(name,list){this.marks[name]=list;this.draw();}
  draw(){cancelAnimationFrame(this.due);this.due=requestAnimationFrame(()=>{const src=this.doc.text;this.ink.innerHTML=paint(src,Object.values(this.marks).flat().filter(m=>m.e<=src.length));
    const n=src.split('\n').length,lines=c=>new Set((this.marks[c]||[]).flatMap(m=>{const a=this.line(m.s),b=this.line(m.e);return Array.from({length:b-a+1},(_,i)=>a+i);})),on=lines('chosen'),bad=lines('bad');let g='';for(let i=1;i<=n;i++)g+=`<div class="${on.has(i)?'on':''}${bad.has(i)?' bad':''}">${i}</div>`;this.gutter.innerHTML=g;});}
  line(p){let n=1;for(let i=this.doc.text.indexOf('\n');i>=0&&i<p;i=this.doc.text.indexOf('\n',i+1))n++;return n;}
  // Where a place in the text lies in the window.
  spot(p){const src=this.doc.text,a=src.lastIndexOf('\n',p-1)+1,col=[...src.slice(a,p)].reduce((n,c)=>c==='\t'?n+2-n%2:n+1,0);this.wide??=(()=>{const s=document.createElement('span');s.textContent='0'.repeat(50);this.ink.append(s);const w=s.getBoundingClientRect().width/50;s.remove();return w;})();
    const r=this.ink.getBoundingClientRect(),o=this.$('code').getBoundingClientRect();return {x:r.left-o.left+8+col*this.wide,y:r.top-o.top+10+(this.line(p)-1)*20};}
  // Beside the line, at the right edge of the paper, so that the code stays free.
  side(box,p){const {y}=this.spot(p),o=this.$('code').getBoundingClientRect();box.hidden=false;box.style.left=Math.max(4,o.width-box.offsetWidth-16)+'px';box.style.top=Math.max(4,y-3)+'px';}
  put(box,p,below=22){const {x,y}=this.spot(p),o=this.$('code').getBoundingClientRect();box.hidden=false;box.style.left=Math.max(4,Math.min(x,o.width-box.offsetWidth-8))+'px';const low=y+below+box.offsetHeight>o.height;box.style.top=(low?y-box.offsetHeight-4:y+below)+'px';}
  go(s,e=s,focus=true){if(focus)this.text.focus({preventScroll:true});this.text.setSelectionRange(s,e);const y=(this.line(s)-1)*20,h=this.paper.clientHeight;if(y<this.paper.scrollTop+20||y>this.paper.scrollTop+h-60)this.paper.scrollTop=Math.max(0,y-h*.4);const x=this.spot(s).x;if(x<50||x>this.paper.clientWidth-60)this.paper.scrollLeft+=x-120;}
  // The number or colour under the cursor gets a handle to pull, and the call its names.
  near(){
    const src=this.doc.text,p=this.text.selectionStart;let toks;try{toks=E().lex(src);}catch{this.chip.hidden=this.hintBox.hidden=true;return;}
    const t=toks.find(q=>q.s<=p&&q.e>=p&&(q.t==='num'||q.t==='color'));this.chip.hidden=true;
    if(t&&this.text.selectionEnd===p&&this.offer.hidden){const text=src.slice(t.s,t.e);this.chip.textContent='';
      if(t.t==='color'){const c=document.createElement('input');c.type='color';c.value=text.length===7?text:'#808080';c.setAttribute('aria-label','Colour');c.oninput=()=>{const now=E().lex(this.doc.text).find(q=>q.s===t.s&&q.t==='color');if(now)this.doc.edit([{s:now.s,e:now.e,text:c.value}],{label:'Colour',join:'colour'+t.s});};this.chip.append(c,text);}
      else{const d=document.createElement('div');d.className='drag';d.title='Pull to change. Shift: fine, Ctrl: coarse';const n=document.createElement('span');n.textContent=text;this.chip.append(d,n);
        d.onpointerdown=e=>{e.preventDefault();d.setPointerCapture(e.pointerId);this.pulling=true;this.doc.hold();const neg=src[t.s-1]==='-'&&/[(,=*/+\-:?<>\s]/.test(src.slice(0,t.s-1).trimEnd().at(-1)||'('),v0=parseFloat(text)*(neg?-1:1),unit=/[a-zA-Z°%].*$/.exec(text.replace(/e[+-]?\d+/,''))?.[0]||'',whole=!/[.]/.test(text),step=whole&&Math.abs(v0)>=2?1:Math.max(.001,10**Math.floor(Math.log10(Math.max(Math.abs(v0),.05))-1.3));const x0=e.clientX;
          d.onpointermove=m=>{let v=v0+(m.clientX-x0)/3*step*(m.shiftKey?.1:m.ctrlKey?10:1);if(whole&&step===1&&!m.shiftKey)v=Math.round(v);const s=neg?t.s-1:t.s,w=L().say(v,text)+unit;this.doc.trial([{s,e:t.e,text:w}]);n.textContent=w;};
          d.onpointerup=d.onpointercancel=()=>{d.onpointermove=null;this.pulling=false;this.doc.drop('Number '+n.textContent);this.near();};};}
      this.side(this.chip,t.s);}
    const c=L().calls(src).filter(q=>q.ne<p&&q.e>p).at(-1);
    if(c){const k=Math.max(0,c.args.findIndex(a=>p<=a.e)),i=c.args[k]?c.info.fields.indexOf(c.args[k].field):c.args.length;this.hintBox.innerHTML=safe(c.prefix+c.name)+'('+c.info.fields.map((f,j)=>{const d=c.info.defaults[j-c.info.required];const s=safe(f)+(j>=c.info.required?'='+safe(String(d)):'');return j===i?'<b>'+s+'</b>':s;}).join(', ')+')';this.put(this.hintBox,c.s,-28-(this.hintBox.offsetHeight>32?20:0));}else this.hintBox.hidden=true;
  }
  suggest(){
    const src=this.doc.text,p=this.text.selectionStart,m=/(^|[^\w.#"])([a-zA-Z_]\w*)$/.exec(src.slice(0,p)),line=src.slice(src.lastIndexOf('\n',p-1)+1,p);if(!m||line.includes('//')||(line.split('"').length%2===0)){this.offer.hidden=true;return;}
    const q=m[2].toLowerCase(),words=wordsOf(src),own=new Map();for(const r of src.matchAll(/\b(let|fn|const)\s+(\w+)/g))own.set(r[2],r[1]==='fn'?'your function':'your value');for(const r of src.matchAll(/\bfor\s+(\w+)\s+in/g))own.set(r[1],'counts');
    const all=[...Object.entries(words).map(([n,i])=>[n,i.fields.join(' '),true]),...[...own].map(([n,d])=>[n,d,false]),...['sin','cos','sqrt','abs','min','max','round','floor','clamp','for','let','if'].map(n=>[n,'',/^(sin|cos|sqrt|abs|min|max|round|floor|clamp)$/.test(n)])];
    this.list=all.filter(([n])=>n.toLowerCase().startsWith(q)&&n!==m[2]).sort((a,b)=>own.has(b[0])-own.has(a[0])||a[0].length-b[0].length).slice(0,12);this.from=p-m[2].length;this.pick=0;
    if(!this.list.length){this.offer.hidden=true;return;}this.chip.hidden=true;this.show();
  }
  show(){this.offer.innerHTML=this.list.map(([n,d],i)=>`<li role="option" data-i="${i}" aria-selected="${i===this.pick}">${safe(n)}<span>${safe(d)}</span></li>`).join('');this.put(this.offer,this.from);this.offer.children[this.pick]?.scrollIntoView({block:'nearest'});}
  take(i){const [n,,call]=this.list[i],p=this.text.selectionStart,text=n+(call&&this.doc.text[p]!=='('?'()':'');this.offer.hidden=true;this.doc.edit([{s:this.from,e:p,text}],{label:'Complete '+n});const c=this.from+text.length-(text.endsWith('()')?1:0);this.text.focus();this.text.setSelectionRange(c,c);this.near();}
  press(e){
    const t=this.text,src=this.doc.text,a=t.selectionStart,b=t.selectionEnd,ctrl=e.ctrlKey||e.metaKey;
    if(!this.offer.hidden){if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();this.pick=(this.pick+(e.key==='ArrowDown'?1:this.list.length-1))%this.list.length;return this.show();}if(e.key==='Enter'||e.key==='Tab'){e.preventDefault();return this.take(this.pick);}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();this.offer.hidden=true;return;}}
    const put=(edits,s,f=s)=>{e.preventDefault();this.doc.edit(edits,{label:'Typing'});t.setSelectionRange(s,f);};
    const head=src.lastIndexOf('\n',a-1)+1;
    if(e.key==='Tab'){const rows=[];for(let i=head;i>=0&&i<=Math.max(a,b-1);i=src.indexOf('\n',i)+1||-1)rows.push(i);
      if(a===b&&!e.shiftKey)return put([{s:a,e:a,text:'  '}],a+2);
      const edits=rows.map(i=>e.shiftKey?{s:i,e:i+/^ {0,2}/.exec(src.slice(i,i+2))[0].length,text:''}:{s:i,e:i,text:'  '});const by=edits.map(q=>q.text.length-(q.e-q.s));return put(edits,Math.max(head,a+by[0]),b+by.reduce((x,y)=>x+y,0));}
    if(e.key==='Enter'&&!ctrl){const ind=/^[ \t]*/.exec(src.slice(head,a))[0],more=/\{\s*$/.test(src.slice(head,a)),close=src[b]==='}';return put([{s:a,e:b,text:'\n'+ind+(more?'  ':'')+(more&&close?'\n'+ind:'')}],a+1+ind.length+(more?2:0));}
    if(e.key==='}'&&a===b&&/^[ \t]+$/.test(src.slice(head,a))){const s=Math.max(head,a-2);return put([{s,e:a,text:'}'}],s+1);}
    if(ctrl&&e.key==='/'){const rows=[];for(let i=head;i>=0&&i<=Math.max(a,b-1);i=src.indexOf('\n',i)+1||-1)if(src.slice(i).match(/^[ \t]*[^\s]/))rows.push(i);const off=rows.every(i=>/^[ \t]*\/\//.test(src.slice(i,i+200).split('\n')[0]));const edits=rows.map(i=>{const w=/^[ \t]*/.exec(src.slice(i))[0].length;return off?{s:i+w,e:i+w+(src.slice(i+w,i+w+3)==='// '?3:2),text:''}:{s:i+w,e:i+w,text:'// '};});return put(edits,a+(edits[0]?edits[0].text.length-(edits[0].e-edits[0].s):0),b+edits.reduce((n,q)=>n+q.text.length-(q.e-q.s),0));}
    if(ctrl&&e.key.toLowerCase()==='d'&&!e.shiftKey){const end=src.indexOf('\n',b),z=end<0?src.length:end;return put([{s:z,e:z,text:'\n'+src.slice(head,z)}],a+z-head+1,b+z-head+1);}
  }
}
