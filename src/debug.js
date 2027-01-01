'use strict';
// Node-only debugging. No debug module or trace imports in a portable release.
module.exports=function install(E) {
  function ring(size) {
    const entries=new Array(size);
    let at=0;
    return {
      push(value){entries[at++%size]=value;},
      read(){return structuredClone(at<size?entries.slice(0,at):entries.slice(at%size).concat(entries.slice(0,at%size)));}
    };
  }
  function scalar(game,field,actor=0) {
    const d=game.c.globals[field]||game.c.arrays[field]||game.c.props[field];
    const count=game.c.globals[field]?1:d?.n??game.c.max;
    if(!d||!['int','num','bool'].includes(d.t)||!Number.isInteger(actor)||actor<0||actor>=count)throw Error('Choose a numeric field and valid actor: '+field);
    const T=d.t==='num'?Float64Array:Int32Array;
    return new T(game.mem.buffer,d.a,count)[actor];
  }
  E.createTrace=({field,actor,object,inputs,limit=128})=>{
    if(!Number.isInteger(limit)||limit<1||limit>4096||!field||inputs&&(!Array.isArray(inputs)||inputs.length>16))throw Error('Use one field, 1..4096 writes and at most 16 input fields');
    const writes=ring(limit),frames=ring(limit);
    let stage='input',event='start',declaration=null,placement=null;
    return {
      bind(game) {
        const tick=()=>scalar(game,'tick');
        game.observe=(op,line,args)=>{
          if(object===undefined||args[0]!==object||!['live_instance','live_move','live_human'].includes(op))return;
          const source={file:game.c.files[Math.floor(line/1e6)]?.name||'',line:line%1e6};
          if(op==='live_instance')declaration=source;
          if(op==='live_human'){
            // A stationary root can have a new skeletal pose on every tick.
            // Keep the transform source and the physiology source separately.
            if(!placement||!game.c.arrays.hm_output)return;
            const actor=args[1],values=Array.from({length:16},(_,i)=>scalar(game,'hm_output',16*actor+i));
            frames.push({id:object,tick:tick(),seconds:scalar(game,'time'),declaration,...placement,
              motion:{...source,actor,values}});
          }else{
            placement={...source,values:args.slice(op==='live_instance'?3:1)};
            frames.push({id:object,tick:tick(),seconds:scalar(game,'time'),declaration,...placement});
          }
        };
        return {
          trace_context(i){({stage,event}=game.c.traceSites[i]);},
          trace_write(i,id,old,value){
            if(actor!==undefined && id!==actor)return;
            const item={tick:tick(),stage,event,actor:id,field,old,value,...game.c.traceSites[i]};
            if(inputs)item.inputs=Object.fromEntries(inputs.map(n=>[n,scalar(game,n)]));
            writes.push(item);
          }
        };
      },
      history:writes.read,objectAt:tick=>frames.read().findLast(f=>f.tick<=tick)
    };
  };

  function record(src,{seed=1,ticks,events=[],fields=[],optimize=true},options={}) {
    if(!Number.isInteger(ticks)||ticks<0||ticks>10000||!Array.isArray(events)||events.length>4096||
      !Array.isArray(fields)||!fields.length||fields.length>64||ticks*fields.length>100000)throw Error('Replay limit exceeded');
    const game=E.run(src,{...options,optimize,seed});
    try{
      const build={node:process.version,target:'node-wasm',edition:game.c.edition,optimize,
        hash:require('node:crypto').createHash('sha256').update(game.c.wasm).update(src).digest('hex')};
      const selected=fields.map(({name,actor=0})=>({name,actor}));
      const snapshot=()=>Object.fromEntries(selected.map(({name,actor})=>{
        const v=scalar(game.game,name,actor);
        if(!Number.isFinite(v))throw Error('Replay needs finite numeric state');
        return [actor+'.'+name,v];
      }));
      const initial=snapshot(),streams=Object.fromEntries(game.c.streams.map(n=>[n,game.g(n)]));
      const ordered=events.map(({tick,key,down})=>({tick,key,down})).sort((a,b)=>a.tick-b.tick);
      for(const e of ordered){
        if(e.tick>ticks)throw Error('Input outside recorded ticks');
        game.queueKey(e.tick,e.key,e.down);
      }
      const frames=[];
      for(let i=0;i<ticks;i++){game.step();frames.push(snapshot());}
      const data={format:'eid-replay-1',build,seed,ticks,fields:selected,events:ordered,initial,streams,frames};
      if(Buffer.byteLength(JSON.stringify(data))>4*1024*1024)throw Error('Replay size limit exceeded');
      return data;
    }finally{game.game.team?.stop();}
  }
  function firstDivergence(a,b) {
    for(let tick=0;tick<=Math.max(a.frames.length,b.frames.length);tick++){
      const left=tick?a.frames[tick-1]:a.initial,right=tick?b.frames[tick-1]:b.initial;
      for(const key of new Set([...Object.keys(left||{}),...Object.keys(right||{})]))if(left?.[key]!==right?.[key]){
        const [actor,field]=key.split('.');
        return {tick,actor:+actor,field,left:left?.[key],right:right?.[key]};
      }
    }
    return null;
  }
  function playback(src,data,options) {
    if(data.format!=='eid-replay-1')throw Error('Unknown replay format');
    const replay=record(src,{...data,optimize:data.build.optimize},options);
    const same=require('node:util').isDeepStrictEqual;
    if(!same(data.build,replay.build)||!same(data.streams,replay.streams))throw Error('Replay build or stream state changed');
    return {difference:firstDivergence(data,replay)};
  }
  Object.assign(E.verify,{record,playback,firstDivergence});
};
