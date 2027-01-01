'use strict';
// Lower validated binary64 blocks to typed C. There are no source identifiers
// here. Each array parameter covers its own proven, aligned memory interval.
module.exports = function nativeLoops(c, O) {
  if (!c.nativeLoops) return '';
  const unary = new Map([[O.fneg,'-'],[O.fabs,'fabs'],[O.fsqrt,'sqrt']]);
  const binary = new Map([[O.fadd,'+'],[O.fsub,'-'],[O.fmul,'*'],[O.fdiv,'/']]);
  function expression(v, base) {
    if (v.array !== undefined) return base+v.array+'[i]';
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
    '  wasm_rt_memory_t *mem = w2c_eid_memory(&module);',
    '  switch (id) {'
  ];
  c.nativeLoops.forEach(({offsets,length,values,outputs,repeated},id) => {
    const limit = offsets.at(-1) + 8*length;
    if (limit > c.pages*65536 || offsets.some((n,i)=>n%8 || n<0 || (i && n<offsets[i-1]+8*length)))
      throw Error('Invalid memory layout in native loop');
    const body = base => [
      ...values.map((v,i)=>'          const double v'+i+' = '+expression(v,base)+';'),
      ...outputs.map(([a,k])=>'          '+base+a+'[i] = v'+k+';')
    ];
    lines.push('    case '+id+': {',
      '      if (end > '+length+' || mem->size < '+limit+') wasm_rt_trap(WASM_RT_TRAP_OOB);',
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
