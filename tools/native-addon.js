'use strict';
// This function also runs inside the shipped launcher. Keep the instance alive
// with its ArrayBuffer, even if a typed view outlives the original game.
exports.instantiate = function instantiate(addon) {
  return host => {
    const buffer = addon.create();
    // Node already marks external backing stores as untransferable.
    // Marking one again breaks teardown on Node 24.
    const x = {memory:{buffer}};
    for (const [name,fn] of Object.entries(addon)) {
      if (name !== 'create') x[name] = (...args) => fn(buffer,host,...args);
    }
    return {exports:x};
  };
};

// Accept the small numeric ABI emitted by the compiler. Names and types
// must match the generated header and the validated module independently.
exports.glue = function(c,header) {
  const mod = new WebAssembly.Module(c.wasm);
  const imports = WebAssembly.Module.imports(mod);
  const exports = WebAssembly.Module.exports(mod).filter(x=>x.kind!=='memory');
  const code=[], register=[];
  for (const item of [...imports,...exports]) {
    const imp=item.module!==undefined, name=item.name;
    if (item.kind!=='function' || imp && item.module!=='env' || !/^[a-zA-Z_]\w*$/.test(name))
      throw Error('Unsupported game ABI entry '+name);
    const id=(imp?'w2c_env_':'w2c_eid_')+name, self=imp?'struct w2c_env':'w2c_eid';
    const proto=header.match(new RegExp('^(u32|f64|void) '+id+'\\('+self+'\\*((?:, (?:u32|f64))*)\\);','m'));
    if (!proto) throw Error('Unexpected game signature for '+name);
    const ret=proto[1], types=proto[2].split(', ').slice(1);
    const params=types.map((t,i)=>', '+t+' v'+i).join('');
    const values=types.map((t,i)=>', v'+i).join('');
    if (imp) {
      code.push(ret+' '+id+'(struct w2c_env *ctx'+params+') {');
      if (name==='together') {
        code.push('  w2c_eid_part(&ctx->module'+values+');');
      } else {
        code.push('  napi_env env=ctx->env; napi_handle_scope scope=NULL;',
          '  napi_value fn,result,args['+Math.max(types.length,1)+'];',
          '  HOST(napi_open_handle_scope(env,&scope));',
          '  HOST(napi_get_named_property(env,ctx->host,"'+name+'",&fn));');
        types.forEach((t,i)=>code.push('  HOST(box_'+t+'(env,v'+i+',&args['+i+']));'));
        code.push('  HOST(napi_call_function(env,ctx->host,fn,'+types.length+',args,&result));');
        if(ret!=='void') code.push('  '+ret+' out; HOST(read_'+ret+'(env,result,&out));');
        code.push('  napi_close_handle_scope(env,scope);');
        if(ret!=='void') code.push('  return out;');
      }
      code.push('}');
    } else {
      register.push('  REGISTER('+name+');');
      code.push('static napi_value run_'+name+'(napi_env env,napi_callback_info info) {',
        '  ENTER('+(2+types.length)+');');
      types.forEach((t,i)=>code.push('  '+t+' v'+i+'; CHECK(read_'+t+'(env,argv['+(2+i)+'],&v'+i+'));'));
      code.push('  START_CALL();','  '+(ret==='void'?'':ret+' value=')+id+'(&ctx->module'+values+');',
        '  END_CALL();', '  napi_value out;');
      code.push(ret==='void'?'  CHECK(napi_get_undefined(env,&out));':'  CHECK(box_'+ret+'(env,value,&out));');
      code.push('  return out;', '}');
    }
  }
  return code.concat(['NAPI_MODULE_INIT() {','  wasm_rt_init();','  REGISTER(create);', ...register,
    '  return exports;', '}']).join('\n');
};
