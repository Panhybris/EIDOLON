'use strict';
// A single compiler-backed JSON-RPC endpoint. Open buffers take precedence
// over files on disk and are never executed by the editor.
const fs=require('node:fs'),path=require('node:path');
const {fileURLToPath,pathToFileURL}=require('node:url');
function signature(fn) {
  return fn.name+'('+fn.parameters.map(p=>p.name+': '+p.type).join(', ')+')'+
    (fn.result==='void'?'':' -> '+fn.result)+(fn.effect?' needs { '+fn.effect+' }':'');
}
function point(src,index){
  const before=src.slice(0,index);
  return {line:before.split('\n').length-1,character:index-before.lastIndexOf('\n')-1};
}
function span(src,a,b){
  return {start:point(src,a),end:point(src,b)};
}
function analysis(E,doc,docs){
  const src=doc.text,uri=doc.uri;
  const dir=uri.startsWith('file:')?path.dirname(fileURLToPath(uri)):null;
  const result={diagnostics:[],symbols:[],dependencies:new Map(),actions:[],visible:[]};
  const read=name=>{
    if(!dir)return null;
    const filename=path.resolve(dir,name),url=pathToFileURL(filename).href,pending=docs.get(url);
    const text=pending?.text??(fs.existsSync(filename)?fs.readFileSync(filename,'utf8'):null);
    result.dependencies.set(url,text);
    return text;
  };
  try{
    const tokens=E.lex(src);
    const kind=new Map([['fn',12],['entity',5],['test',6],['game',2],['film',2],['edit',2],['struct',23],['enum',10]]);
    for(let i=0;i<tokens.length-1;i++){
      const a=tokens[i],b=tokens[i+1];
      if(a.t!=='id'||!kind.has(a.v)||!['str','id'].includes(b.t))continue;
      result.symbols.push({name:b.v,kind:kind.get(a.v),location:{uri,range:span(src,b.s,b.e)}});
    }
    const options=dir?require('./project').options(dir):{};
    const c=E.compile(src,E.LIBS,{...options,cache:doc.cache,read,tests:true});
    new WebAssembly.Module(c.wasm);
    for (const sym of c.symbols) {
      const owner=sym.file?pathToFileURL(path.resolve(dir,sym.file)).href:uri;
      const text=sym.file?result.dependencies.get(owner):src;
      const start=sym.offset;
      const detail=describeSymbol(sym);
      result.visible.push({name:sym.name,detail,location:{uri:owner,range:span(text,start,start+sym.name.length)}});
    }
    for(const w of c.warnings||[]){
      const line=Math.max(0,(w.line||1)-1);
      result.diagnostics.push({range:w.s!=null&&!w.file?span(src,w.s,w.e):{start:{line,character:0},end:{line,character:1}},
        severity:2,source:'eidolon',code:w.code,data:w,message:w.message||String(w)});
    }
  }catch(err){
    const fromImport=!!(err.file||err.lib);
    const a=fromImport?0:Math.min(src.length,Math.max(0,err.s??0));
    const b=fromImport?0:Math.min(src.length,Math.max(a,err.e??a+1));
    const data=E.diagnostic(err);
    result.diagnostics.push({range:span(src,a,b),severity:1,source:'eidolon',code:data.code,data,
      relatedInformation:fromImport?[]:data.related.map(r=>({message:r.message,location:{uri,range:span(src,r.s,r.e)}})),
      message:(fromImport?(err.file||err.lib)+' line '+(err.line||1)+' — ':'')+err.message+(err.hint?'\n'+err.hint:'')});
    const replacement=err.hint?.match(/^Did you mean ([\p{L}_][\p{L}\d_]*)\(/u)?.[1];
    if (!fromImport && replacement && /^[\p{L}_][\p{L}\d_]*$/u.test(src.slice(a,b))) {
      try {
        const fixed=src.slice(0,a)+replacement+src.slice(b);
        const candidate=E.compile(fixed,E.LIBS,{read,tests:true,cache:false});
        new WebAssembly.Module(candidate.wasm);
        result.actions.push({title:'Replace with '+replacement,kind:'quickfix',diagnostics:result.diagnostics.slice(),
          edit:{documentChanges:[{textDocument:{uri,version:doc.version},edits:[{range:span(src,a,b),newText:replacement}]}]}});
      } catch { /* Never offer an edit that leaves compiler errors. */ }
    }
  }
  return result;
}
function describeSymbol(sym){
  return sym.name+(sym.generic?'<'+sym.generic+'>':'')+'('+sym.parameters.map(p=>
    p.name+': '+(p.type||'inferred')+(p.optional?' = '+p.defaultText:'')).join(', ')+')'+
    (sym.result?' -> '+sym.result:'');
}
function session(E,send){
  const docs=new Map(),api=require('./schema')(E.standard).functions;
  const library=new Map(api.map(fn=>[fn.name,signature(fn)]));
  const {describe}=require('./easy');
  const short=new Map(Object.entries(E.filmWords).map(([group,ops])=>[
    group,new Map(Object.entries(ops).map(([key,info])=>[key,describe(key,info)]))
  ]));
  function local(doc,pos){
    if(!doc||!pos)return null;
    const lines=doc.text.split('\n').slice(0,pos.line+1);
    lines[pos.line]=(lines[pos.line]||'').slice(0,pos.character);
    let active=null,depth=0;
    try {
      for(const token of E.lex(lines.join('\n'))){
        if(!depth&&token.t==='id'&&short.has(token.v))active=token.v;
        if(token.t==='op'&&token.v==='{')depth++;
        if(token.t==='op'&&token.v==='}'&&--depth===0)active=null;
      }
    }catch{return null;}
    return depth>0?short.get(active):null;
  }
  let shutdown=false;
  function refresh(changed){
    for(const doc of docs.values()){
      if(changed && doc.uri!==changed && !doc.dependencies?.has(changed)) continue;
      const {diagnostics,symbols,dependencies,visible,actions}=analysis(E,doc,docs);
      Object.assign(doc,{diagnostics,symbols,dependencies,visible,actions});
      send({method:'textDocument/publishDiagnostics',params:{uri:doc.uri,version:doc.version,diagnostics}});
    }
  }
  function word(doc,pos){
    const line=doc.text.split('\n')[pos.line]||'';
    const a=line.slice(0,pos.character).match(/[\p{L}\d_]+$/u)?.[0]||'';
    const b=line.slice(pos.character).match(/^[\p{L}\d_]+/u)?.[0]||'';
    return a+b;
  }
  return function receive({method,id,params:p={}}){
    const reply=result=>send({id,result});
    const fail=(code,message)=>send({id,error:{code,message}});
    if(method==='exit')return shutdown?0:1;
    if(shutdown){if(id!==undefined)fail(-32600,'Server has shut down');return;}
    const file=p.textDocument,doc=docs.get(file?.uri);
    switch(method){
      case 'initialize':
        reply({capabilities:{textDocumentSync:1,hoverProvider:true,definitionProvider:true,
          documentSymbolProvider:true,codeActionProvider:true,completionProvider:{triggerCharacters:['_']}},
          serverInfo:{name:'EIDOLON'}});
        break;
      case 'shutdown':shutdown=true;reply(null);break;
      case 'textDocument/didOpen':
        docs.set(file.uri,{uri:file.uri,text:file.text,version:file.version,cache:E.createCompileCache()});
        refresh(file.uri);break;
      case 'textDocument/didChange':
        if(doc&&file.version>doc.version&&p.contentChanges.length){
          doc.text=p.contentChanges.at(-1).text;doc.version=file.version;refresh(file.uri);
        }
        break;
      case 'textDocument/didClose':
        docs.delete(file.uri);
        send({method:'textDocument/publishDiagnostics',params:{uri:file.uri,diagnostics:[]}});
        refresh(file.uri);break;
      case 'workspace/didChangeWatchedFiles':
        for(const uri of new Set((p.changes||[]).map(c=>c.uri))) refresh(uri);
        break;
      case 'textDocument/codeAction':{
        const actions=[...(doc?.actions||[])];
        for(const d of doc?.diagnostics||[]){
          if(!d.data?.edits?.length||d.data.file||!p.context?.diagnostics.some(x=>x.code===d.code))continue;
          const edits=d.data.edits.map(e=>({range:span(doc.text,e.s,e.e),newText:e.text}));
          actions.push({title:d.data.hint,kind:'quickfix',diagnostics:[d],edit:{changes:{[doc.uri]:edits}}});
        }
        reply(actions);break;
      }
      case 'textDocument/documentSymbol':reply(doc?.symbols||[]);break;
      case 'textDocument/completion': {
        const names=new Map([...(local(doc,p.position)||[]),...library]);
        for(const s of doc?.symbols||[]) if(!names.has(s.name)) names.set(s.name,s.name);
        for(const s of doc?.visible||[]) names.set(s.name,s.detail);
        reply([...names].map(([label,detail])=>({label,kind:3,detail})));
        break;
      }
      case 'textDocument/hover':{
        const key=doc&&word(doc,p.position);
        const help=doc?.visible.find(s=>s.name===key)?.detail||local(doc,p.position)?.get(key)||library.get(key);
        reply(help?{contents:{kind:'plaintext',value:help}}:null);break;
      }
      case 'textDocument/definition':{
        const key=doc&&word(doc,p.position);
        reply(doc?.visible.find(s=>s.name===key)?.location??doc?.symbols.find(s=>s.name===key)?.location??null);break;
      }
      default:if(id!==undefined)fail(-32601,'Unknown method '+method);
    }
  };
}
function start(E,input=process.stdin,output=process.stdout){
  function send(obj){
    const data=Buffer.from(JSON.stringify({jsonrpc:'2.0',...obj}),'utf8');
    output.write('Content-Length: '+data.length+'\r\n\r\n');output.write(data);
  }
  const receive=session(E,send);
  let bytes=Buffer.alloc(0);
  input.on('data',chunk=>{
    bytes=Buffer.concat([bytes,chunk]);
    for(;;){
      const offset=bytes.indexOf('\r\n\r\n');
      if(offset===-1){
        if(bytes.length>8192)input.destroy();
        return;
      }
      const header=bytes.subarray(0,offset).toString('ascii');
      const size=Number(/^Content-Length:\s*(\d+)\s*$/im.exec(header)?.[1]);
      if(!Number.isSafeInteger(size)||size>16777216){input.destroy();return;}
      const end=offset+4+size;if(bytes.length<end)return;
      const frame=bytes.subarray(offset+4,end);bytes=bytes.subarray(end);
      let msg;
      try{msg=JSON.parse(frame.toString('utf8'));}
      catch{send({id:null,error:{code:-32700,message:'Malformed JSON'}});continue;}
      try{
        const status=receive(msg);
        if(Number.isInteger(status)){process.exitCode=status;input.destroy();return;}
      }catch(e){if(msg?.id!==undefined)send({id:msg.id,error:{code:-32603,message:e.message}});}
    }
  });
}
module.exports={signature,session,start,describeSymbol};
