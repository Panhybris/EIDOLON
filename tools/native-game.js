'use strict';
// A single versioned library contains its own layout, input map and import
// descriptors. Only integer literals and validated ABI names enter C syntax.
const {mirrorKeys}=require('./live-shared');
const names={
  live_material:'mat',live_instance:'inst',live_camera:'cam',live_camera_lens:'cam_lens',
  live_camera_collide:'cam_collide',live_debug_wireframe:'wireframe',pad_rumble:'rumble',
  audio_bus_volume:'audio_bus',audio_load_wav:'audio_wav',audio_play_3d:'audio_3d'
};
const supported=new Set(('begin sky ocean wake glb mesh_preset mat inst move hide cam cam_lens cam_collide '+
  'wireframe light hud_rect hud_bar hud_text hud_line key_down key_pressed mouse_dx mouse_dy mouse_x mouse_y '+
  'mouse_down mouse_pressed dt fps frame anim particle hud_anchor raycast pad_connected pad_down pad_axis '+
  'pad_pressed rumble audio_bus audio_duck audio_wav audio_3d audio_listener audio_music').split(' '));
const services={print:['text'],busy:['int'],past:['int','int','int'],save:['text'],load:['text'],
  saved:['text'],numbers:['text','text','int','int'],contract:['int']};

module.exports=function(E,c,header,title) {
  // The keeper of a native game copies memory of a fixed size. Nobody has taught it lists that grow.
  if(c.lists) throw Error('A native game cannot use lists that grow yet: '+Object.keys(c.lists).join(', ')+'. Use arrays, or a standard desktop build');
  if(c.hostServices.includes('assets')) throw Error('Native Film does not support numeric asset imports.');
  const calls=[],code=[require('./native-loops')(c,E.wasm.O,'ctx->module')];
  for(const item of WebAssembly.Module.imports(new WebAssembly.Module(c.wasm))) {
    const name=item.name;
    if(item.kind!=='function'||item.module!=='env'||!/^[a-zA-Z_]\w*$/.test(name))
      throw Error('Unsupported game ABI entry '+name);
    if(name==='lanes') continue;
    const id='w2c_env_'+name;
    const proto=header.match(new RegExp('^(u32|f64|void) '+id+'\\(struct w2c_env\\*((?:, (?:u32|f64))*)\\);','m'));
    if(!proto) throw Error('Unexpected game signature for '+name);
    const ret=proto[1], types=proto[2].split(', ').slice(1);
    const params=types.map((t,i)=>', '+t+' v'+i).join('');
    const values=types.map((t,i)=>(t==='u32'?'(int32_t)':'')+'v'+i);
    code.push(ret+' '+id+'(struct w2c_env *ctx'+params+') {');
    if(name==='together') code.push('  w2c_eid_part(&ctx->module,v0,v1,v2);');
    else if(['log','exp','pow','atan2'].includes(name)) code.push('  return '+name+'('+values+');');
    else {
      const std=name.startsWith('std_'), fn=std?name.slice(4):name;
      const op=std?(names[fn]||fn.replace(/^live_/,'')):fn;
      if(std ? !supported.has(op) || !/^(?:live_|pad_|audio_)/.test(fn) : !Object.hasOwn(services,fn))
        throw Error('Native Film does not support '+fn+'. Use a standard desktop build for this service.');
      const args=std ? E.standard[fn].params : services[fn];
      if(std) values.shift(); // standard calls carry a leading source line
      if(args.length!==values.length) throw Error('Invalid parameter count for '+fn);
      const index=calls.push({op,args})-1;
      if(args.length) code.push('  double a[] = {'+values+'};');
      const call='invoke(ctx,'+index+','+(args.length?'a':'NULL')+','+args.length+')';
      code.push('  '+(ret==='void'?'':'return ('+ret+')')+call+';');
    }
    code.push('}');
  }
  const current=['screen_w','screen_h','pixel_mode','dt','base_dt','mouse_x','mouse_y','mouse_sx','mouse_sy',
    'mouse_down','mouse_pressed','mouse_released','snd_n','want_restart','inst_n','light_n','poly_n','hud_at'];
  const keep=current.map(k=>c.globals[k]).filter(Boolean).map(d=>[d.a,d.t==='num'?8:4]);
  const keys=c.arrays.keys;
  keep.push([keys.a,keys.n*4]);
  const data=Buffer.from(JSON.stringify({version:1,title,calls,letters:c.letters,textLayout:c.textLayout,keys:keys.a,
    codes:mirrorKeys(null,null,E),full:c.globals.full_said.a,start:c.stateStart,end:c.stateEnd,keep,
    files:c.files.map(x=>x.name),contracts:c.contracts,bytes:c.pages*65536}),'utf8');
  code.push('API const char *game_info(void) {',
    '  static const unsigned char data[] = {'+data.toString('hex').match(/../g).map(x=>'0x'+x).join(',')+',0};',
    '  return (const char *)data;', '}');
  return code.join('\n');
};
