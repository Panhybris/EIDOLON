'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const E=require('../src/node'), {session}=require('../tools/editor');
const replies=[],recv=session(E,m=>replies.push(m));
const uri=name=>new URL('file:///C:/project/'+name+'.eid').href;
const open=(name,text)=>recv({method:'textDocument/didOpen',params:{textDocument:{uri:uri(name),version:1,text}}});
const main='use "items"\nlet cost=price(3)';
open('items','fn price(n:int)->int{return n}');
open('main',main);
open('unrelated','let s=3');
replies.length=0;
recv({method:'textDocument/didChange',params:{textDocument:{uri:uri('items'),version:2},
  contentChanges:[{text:'fn price(n:int)->int{return n*2}'}]}});
assert.deepEqual(replies.map(m=>m.params.uri).sort(),[uri('items'),uri('main')].sort());
const ask=(name,method,position)=>{recv({id:42,method:'textDocument/'+method,params:{textDocument:{uri:uri(name)},position}});return replies.at(-1).result;};
assert.equal(ask('main','definition',{line:1,character:10}).uri,uri('items'));
assert.ok(ask('main','completion',{line:1,character:9}).some(x=>x.label==='price'&&x.detail.includes('int')));
open('wrong',main.replace('price','pric'));
const fixes=ask('wrong','codeAction');
assert.equal(fixes[0].edit.documentChanges[0].edits[0].newText,'price');
open('broken',main.replace('price','pric')+'\nlet y=unresolved()');
assert.deepEqual(ask('broken','codeAction'),[]);
const service=require('../tools/compile-service');
async function check() {
  const pool=service.pool(2);
  try {
    const source='let total:int=0 always { total+=1 }';
    const submit=(op,rest={})=>pool.submit({project:'game',op,...rest});
    const [a,b]=await Promise.all([submit('check',{source}),pool.submit({project:'other',op:'check',source})]);
    assert.notEqual(a.worker,b.worker);
    const again=await submit('check',{source});
    assert.equal(again.stats.cache.image,true);
    const w=await submit('build',{source,profile:'dev'});
    assert.ok(WebAssembly.validate(Buffer.from(w.image,'base64')));
    const dependency={source:main,files:{'items.eid':'fn price(n:int)->int{return n}'}};
    await submit('check',dependency);
    assert.equal((await submit('check',dependency)).stats.cache.image,true);
    dependency.files['items.eid']='fn price(n:int)->int{return n*2}';
    assert.equal((await submit('check',dependency)).stats.cache.image,false);
    await assert.rejects(submit('check',{source:main}),/no file/);
    const first=await submit('open',{source});
    assert.equal(first.tick,0);
    const t=await submit('step',{ticks:4,watch:['total']});
    assert.equal(t.values.total,4);
    await assert.rejects(submit('reload',{source:'let total:text="lost"'}),/type/);
    await assert.rejects(submit('reload',{source:'bad'}));
    assert.equal((await submit('inspect',{watch:['total']})).values.total,4);
    await submit('reload',{source:source.replace('+=1','+=5')});
    assert.equal((await submit('step',{watch:['total']})).values.total,9);
    const docs=await submit('docs',{source:'// A rate\nfn rate(x:num=0.25)->num { return x }'});
    assert.match(docs.markdown,/A rate/);
    assert.match(docs.markdown,/rate\(x: num/);
    assert.match(docs.markdown,/0\.25/);
    await submit('close');
    console.log('Dependency invalidation, verified fixes, parallel builds, documentation and transactional reload passed');
  } finally {await pool.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
