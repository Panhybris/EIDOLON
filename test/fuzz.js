// Compare generated programs with JavaScript and check diagnostics for malformed source.
const E=require('../src/node.js'),fs=require('fs');const seed0=+(process.argv[2]||1),N=+(process.argv[3]||60),M=+(process.argv[4]||120);const next=E.verify.random(seed0);let R;const I=n=>Math.floor(R()*n),P=a=>a[I(a.length)];const found=[];
const V=['a','b','c','d'];
function num(d){if(d<1||R()<.2)return R()<.55?(v=>[v,v])(P(V)):(v=>[v,v])((R()*20-10).toFixed(P([0,1,3]))).map(x=>/\./.test(x)?x:x+'.0').map(x=>x[0]==='-'?'('+x+')':x);const k=I(11);const[x,X]=num(d-1),[y,Y]=num(d-1);
 if(k<3){const o='+-*'[k];return[`(${x} ${o} ${y})`,`(${X}${o}${Y})`]}if(k===3)return[`(${x} / (abs(${y}) + 0.5))`,`(${X}/(Math.abs(${Y})+.5))`];if(k===4)return[`min(${x}, ${y})`,`Math.min(${X},${Y})`];if(k===5)return[`max(${x}, ${y})`,`Math.max(${X},${Y})`];if(k===6)return[`abs(${x})`,`Math.abs(${X})`];if(k===7)return[`sqrt(abs(${x}))`,`Math.sqrt(Math.abs(${X}))`];if(k===8)return[`floor(${x})`,`Math.floor(${X})`];if(k===9)return[`(if ${x} < ${y} then ${x} else ${y})`,`(${X}<${Y}?${X}:${Y})`];return[`clamp(${x}, -100, 100)`,`Math.min(100,Math.max(-100,${X}))`]}
function cond(d){const[x,X]=num(d),[y,Y]=num(d);const[o,O]=P([['<','<'],['>','>'],['<=','<='],['>=','>=']]);let c=[`${x} ${o} ${y}`,`${X}${O}${Y}`];if(R()<.3){const[p,q]=cond(d);const w=P([['and','&&'],['or','||']]);c=[`(${c[0]}) ${w[0]} (${p})`,`(${c[1]})${w[1]}(${q})`]}if(R()<.15)c=[`not (${c[0]})`,`!(${c[1]})`];return c}
let loops=0;function stmt(d){const k=I(d>0?6:3);if(k<3){const v=P(V),[x,X]=num(3);const o=P(['=','+=','-=']);return[`${v} ${o} ${x}`,`${v}${o}${X}`]}if(k===3){const[c,C]=cond(1),[p,q]=block(d-1),[r,t]=block(d-1);return[`if ${c} {\n${p}\n} else {\n${r}\n}`,`if(${C}){${q}}else{${t}}`]}if(k===4){const i='i'+loops++,n=1+I(6),[p,q]=block(d-1);return[`for ${i} in 0..${n} {\n${p}\n${P(V)} += ${i}\n}`,null,i,n,q]}const[p,q]=block(d-1),w='w'+loops++,n=1+I(5);return[`let ${w} = 0.0\nwhile ${w} < ${n} {\n${w} += 1\n${p}\n}`,`let ${w}=0;while(${w}<${n}){${w}+=1;${q}}`]}
function block(d){const a=[],b=[];for(let i=0,n=1+I(3);i<n;i++){const q=stmt(d);if(q[1]===null){const m=q[0].match(/\n(\w) \+= (i\d+)\n}$/);a.push(q[0]);b.push(`for(let ${q[2]}=0;${q[2]}<${q[3]};${q[2]}++){${q[4]};${m[1]}+=${m[2]}}`)}else{a.push(q[0]);b.push(q[1])}}return[a.join('\n'),b.join(';')]}
const base=['lab','report','verification'].map(n=>fs.readFileSync(__dirname+'/../examples/'+n+'.eid','utf8'));
const number = v => Number.isFinite(v) ? v : String(v);
const equal = (a,b) => Object.is(a,b) || a === b ||
  (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a-b) <= 1e-9*Math.max(1,Math.abs(b)));

function evaluate(src, want) {
  try {
    if (!want) {
      new WebAssembly.Module(E.compile(src).wasm);
      return null;
    }
    const r = E.run(src);
    r.step();
    const got = ['A','B','C','D'].map(n=>r.g(n));
    const i = got.findIndex((g,k)=>!equal(g, want[k]));
    if (i !== -1) return { id:'answer/'+i, kind:'different answer', want:want.map(number), got:got.map(number), src };
  } catch (e) {
    if (!want && e.line !== undefined) return null;
    const kind = want ? 'valid program refused' : 'crash instead of a message';
    const msg = e.line !== undefined ? E.show(e,src) : (e.stack || String(e)).split('\n').slice(0,3).join(' | ');
    const site = e.stack?.split('\n')[1]?.trim().split(' (')[0] || '';
    return { id:kind+'/'+e.name+'/'+e.message+'/'+site, kind, msg, src, want:want?.map(number) };
  }
  return null;
}
function valid(draw) {
  R = draw;
  loops=0;const[p,q]=block(3);const src=`game "f" { }\nlet A = 0.0 let B = 0.0 let C = 0.0 let D = 0.0\non start {\nlet a = 1.5\nlet b = -2.25\nlet c = 3.0\nlet d = 0.125\n${p}\nA = a B = b C = c D = d\n}`;let want;try{want=new Function(`let a=1.5,b=-2.25,c=3,d=.125;${q};return[a,b,c,d]`)()}catch(e){throw new Error('JavaScript generator failed: '+e.message)}
  return evaluate(src, want);
}
function broken(draw) {
  R = draw;
  let t=P(base);const toks=t.split(/(\s+|[{}(),])/);for(let j=0;j<1+I(2);j++){const i=I(toks.length),m=I(5);if(m===0)toks[i]='';else if(m===1)toks[i]=toks[i]+toks[i];else if(m===2)toks[i]=toks[I(toks.length)];else if(m===3)toks[i]=P(['}','{','(','1e999','"',"'",'for','..','=','fn','🙂','\0','-','0..','if','vec','@']);else toks.length=Math.max(2,i)}t=toks.join('');
  return evaluate(t);
}
// Delta reduction also drops pieces of the example used to create malformed
// input. Replay uses the saved source even if the examples later change.
function reduceSource(record, budget = 32) {
  let chunks = record.src.split(/(\s+)/), size = Math.ceil(chunks.length/2);
  while (size && budget > 0) {
    for (let i=0; i+size<=chunks.length && budget>0;) {
      const smaller = chunks.slice(0,i).concat(chunks.slice(i+size));
      budget--;
      const candidate = evaluate(smaller.join(''));
      if (candidate?.id === record.id) {
        chunks = smaller;
        Object.assign(record,candidate);
      } else i += size;
    }
    size = Math.floor(size/2);
  }
}
if (process.argv[2] === '--replay') {
  const cases = JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
  const list = cases.found ?? cases;
  const r = Array.isArray(list) ? list[Number(process.argv[4] || 0)] : list;
  if (!r || typeof r.src !== 'string') throw new Error('Missing replay case');
  const actual = evaluate(r.src, r.want?.map(Number));
  const status = !actual ? 'passed' : (r.id ? r.id === actual.id : r.kind === actual.kind) ? 'reproduced' : 'different failure';
  console.log(JSON.stringify({ status, actual }));
  process.exitCode = actual ? 1 : 0;
} else {
  let wrong=0, crash=0, diagnosticFailures=0;
  for (let k=0;k<N;k++) {
    const fail=E.verify.trial(valid,next,found.length<3?48:0);
    if (!fail) continue;
    if (fail.kind==='different answer') wrong++; else crash++;
    if (found.length<3) found.push({seed:seed0,index:k,...fail});
  }
  for (let k=0;k<M;k++) {
    const fail=E.verify.trial(broken,next,found.length<6?16:0);
    if (!fail) continue;
    diagnosticFailures++;
    if (found.length<6) {
      reduceSource(fail);
      found.push({seed:seed0,index:k,...fail});
    }
  }
  console.log(JSON.stringify({seed:seed0,valid:{count:N,wrong,crash},invalid:{count:M,diagnosticFailures},found}));
  if(wrong || crash || diagnosticFailures)process.exitCode=1;
}
