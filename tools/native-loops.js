'use strict';
// Lower validated binary64 blocks to typed C. There are no source identifiers
// here. Each array parameter covers its own proven, aligned memory interval.
module.exports = function nativeLoops(c, O, instance='module') {
  if (!c.nativeLoops) return '';
  const unary = new Map([[O.fneg,'-'],[O.fabs,'fabs'],[O.fsqrt,'sqrt']]);
  const binary = new Map([[O.fadd,'+'],[O.fsub,'-'],[O.fmul,'*'],[O.fdiv,'/']]);
  function expression(v, base) {
    if (v.array !== undefined) {
      const delta=v.delta || 0;
      return base+v.array+'[i'+(delta>0?'+'+delta:delta||'')+']';
    }
    if (v.param !== undefined) return 'p'+v.param;
    if (v.constant) {
      const n = Buffer.from(v.constant).readDoubleLE(1);
      if (Object.is(n,-0)) return '-0.0';
      if (Number.isNaN(n)) return 'NAN';
      if (!Number.isFinite(n)) return n<0 ? '-INFINITY' : 'INFINITY';
      return n.toExponential(17);
    }
    const [x,y] = v.args.map(k=>'v'+k);
    if (unary.has(v.op)) return unary.get(v.op)+'('+x+')';
    if (binary.has(v.op)) return x+' '+binary.get(v.op)+' '+y;
    throw Error('Unsupported native double operation');
  }
  const lines = [
    '#include <string.h>',
    'void w2c_env_lanes(struct w2c_env *ctx, u32 id, u32 start, u32 end, u32 turns, f64 p0, f64 p1, f64 p2, f64 p3) {',
    '  wasm_rt_memory_t *mem = w2c_eid_memory(&'+instance+');',
    '  switch (id) {'
  ];
  c.nativeLoops.forEach((block,id) => {
    if (block.kind==='group') {
      const {keys,values,totals,groups,n}=block;
      const spans=[[keys,n*4,4],[values,n*8,8],[totals,groups*8,8]].sort((a,b)=>a[0]-b[0]);
      if (![groups,n].every(x=>Number.isSafeInteger(x)&&x>0) ||
          spans.some(([a,size,alignment],i)=>!Number.isSafeInteger(a)||a<0||a%alignment||
            a+size>c.pages*65536 || i && spans[i-1][0]+spans[i-1][1]>a))
        throw Error('Invalid memory layout in native groups');
      const limit=spans[2][0]+spans[2][1];
      lines.push('    case '+id+': {',
        '      if (mem->size < '+limit+') wasm_rt_trap(WASM_RT_TRAP_OOB);',
        '      const u32 *restrict keys=(const u32 *)(mem->data+'+keys+');',
        '      const double *restrict values=(const double *)(mem->data+'+values+');',
        '      double *restrict totals=(double *)(mem->data+'+totals+');',
        '      memset(totals,0,'+groups*8+');',
        // Expose several independent destination loads without reassociating
        // additions. Repeated keys still update in the original ticket order.
        '      #pragma clang loop unroll_count(8)',
        '      for (u32 j=0;j<'+n+';j++) {',
        '        u32 k=keys[j]; if (k<'+groups+') totals[k]+=values[j];',
        '      }','      return;', '    }');
      return;
    }
    const {offsets,length,values,outputs,repeated,extents}=block;
    const sizes=extents || offsets.map(()=>length);
    const limit=offsets.at(-1)+8*sizes.at(-1);
    if (!Number.isSafeInteger(length) || length<=0 || sizes.length!==offsets.length ||
        sizes.some(n=>!Number.isSafeInteger(n) || n<length) || limit>c.pages*65536 ||
        offsets.some((n,i)=>!Number.isSafeInteger(n) || n%8 || n<0 || (i && n<offsets[i-1]+8*sizes[i-1])))
      throw Error('Invalid memory layout in native loop');
    let low=0;
    for (const {array,delta=0} of values) if (array!==undefined) {
      if (!Number.isInteger(array) || array<0 || array>=sizes.length ||
          !Number.isSafeInteger(delta) || length+delta>sizes[array] || delta<=-length ||
          delta && (!extents || repeated || outputs.some(([out])=>out===array)))
        throw Error('Invalid shifted read layout in native loop');
      low=Math.max(low,-delta);
    }
    const body = base => [
      ...values.map((v,i)=>'          const double v'+i+' = '+expression(v,base)+';'),
      ...outputs.map(([a,k])=>'          '+base+a+'[i] = v'+k+';')
    ];
    lines.push('    case '+id+': {',
      '      if ('+(low?'start < '+low+' || ':'')+'end > '+length+' || mem->size < '+limit+') wasm_rt_trap(WASM_RT_TRAP_OOB);',
      ...offsets.map((addr,i)=>'      double *restrict a'+i+' = (double *)(mem->data + '+addr+');'));
    if (repeated) {
      // Constant trip count lets LLVM keep independent vectors in registers.
      lines.push('      for (; start+32 <= end; start+=32) {',
        ...offsets.map((_,i)=>'        double b'+i+'[32]; memcpy(b'+i+', a'+i+'+start, sizeof b'+i+');'),
        '        for (u32 t=0; t<turns; ++t) for (u32 i=0; i<32; ++i) {',
        ...body('b'), '        }',
        ...outputs.map(([a])=>'        memcpy(a'+a+'+start, b'+a+', sizeof b'+a+');'),
        '      }', '      for (u32 t=0; t<turns; ++t)');
    }
    lines.push('        for (u32 i=start; i<end; ++i) {',
      ...body('a'), '        }', '      return;', '    }');
  });
  lines.push('    default: wasm_rt_trap(WASM_RT_TRAP_UNREACHABLE);','  }','}');
  return lines.join('\n');
};
