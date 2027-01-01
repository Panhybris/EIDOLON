// Minimal WebAssembly binary writer. Code is a nested array of bytes plus
// structured nodes; labels are resolved to branch depths when flattened.
(function (E) {
'use strict';
const I32 = 0x7f, F64 = 0x7c;
const buf8 = new Uint8Array(8), dv = new DataView(buf8.buffer);
function uleb(n) { const r = []; n >>>= 0; do { let b = n & 127; n >>>= 7; if (n) b |= 128; r.push(b); } while (n); return r; }
function sleb(n) { const r = []; n |= 0; for (;;) { const b = n & 127; n >>= 7; if ((n === 0 && !(b & 64)) || (n === -1 && (b & 64))) { r.push(b); return r; } r.push(b | 128); } }
const O = {
  i32: n => [0x41, ...sleb(n)],
  f64: n => { dv.setFloat64(0, n, true); return [0x44, ...buf8]; },
  get: l => [0x20, ...uleb(l)], set: l => [0x21, ...uleb(l)], tee: l => [0x22, ...uleb(l)],
  call: f => [0x10, ...uleb(f)],
  ld: (op, off) => [op, op === 0x2b || op === 0x39 ? 3 : op === 0x2d || op === 0x3a ? 0 : 2, ...uleb(off)],
  eqz: 0x45, eq: 0x46, ne: 0x47, lt: 0x48, gt: 0x4a, le: 0x4c, ge: 0x4e, geu: 0x4f, ltu: 0x49, leu: 0x4d,
  add: 0x6a, sub: 0x6b, mul: 0x6c, div: 0x6d, rem: 0x6f, and: 0x71, or: 0x72, xor: 0x73, shl: 0x74, shr: 0x75, shru: 0x76,
  feq: 0x61, fne: 0x62, flt: 0x63, fgt: 0x64, fle: 0x65, fge: 0x66,
  fabs: 0x99, fneg: 0x9a, fceil: 0x9b, ffloor: 0x9c, ftrunc: 0x9d, fsqrt: 0x9f, fadd: 0xa0, fsub: 0xa1, fmul: 0xa2, fdiv: 0xa3, fmin: 0xa4, fmax: 0xa5,
  toF: 0xb7, toI: [0xfc, 0x02], f32of: 0xb6, f64of: 0xbb, select: 0x1b, ret: 0x0f, drop: 0x1a,
};
// A tiny validation probe for i32.const 0, i8x16.splat, drop.
const simd = typeof WebAssembly !== 'undefined' && WebAssembly.validate(Uint8Array.of(
  0,97,115,109,1,0,0,0, 1,4,1,96,0,0, 3,2,1,0, 10,9,1,7,0,65,0,253,15,26,11
));
const packedOps = new Map([
  [O.fabs,236], [O.fneg,237], [O.fsqrt,239],
  [O.fadd,240], [O.fsub,241], [O.fmul,242], [O.fdiv,243]
]);
// Recover a straight-line block of binary64 values from the typed stack
// instructions. Every value has one definition. Temporaries and array[i]
// refer to the latest definition, so stores can be delayed to the end.
// No other memory, calls, control flow, or writes to enclosing locals.
function doubleBlock(code, f, plan, counts) {
  const { setup, addresses, first } = plan;
  const arrays = [...new Set(addresses.values())].sort((a,b) => a.addr - b.addr);
  const storage = [...new Set(arrays.map(a=>a.base || a))].sort((a,b)=>a.addr-b.addr);
  if (!arrays.length || storage.some((a,i) => i && storage[i-1].addr + storage[i-1].len * 8 > a.addr)) return null;
  const values = [], stack = [], locals = new Map(), current = new Map(), outputs = new Map();
  const inputs = [], parameters = [];
  let forwarded = 0;
  function push(value) {
    stack.push(values.length);
    values.push(value);
    return true;
  }
  function visit(c) {
    if (setup.has(c)) return true;
    if (packedOps.has(c)) {
      const n = c >= O.fadd ? 2 : 1;
      return stack.length >= n && push({ op:c, args:stack.splice(-n) });
    }
    if (!Array.isArray(c)) return false;
    const a = addresses.get(c[0]);
    if (a) {
      const store = c.length === 3, access = c.at(-1), array = arrays.indexOf(a);
      if (access?.[0] !== (store ? 0x39 : 0x2b) || (!store && c.length !== 2)) return false;
      if (store) {
        // A shifted stream may only read from a separate input array.
        if (a.base || arrays.some(other=>other.base === a)) return false;
        const depth = stack.length;
        if (!visit(c[1]) || stack.length !== depth + 1) return false;
        current.set(array, stack.pop());
        outputs.set(array, current.get(array));
      } else if (current.has(array)) {
        stack.push(current.get(array));
        forwarded++;
      } else {
        inputs[array] = values.length;
        current.set(array, values.length);
        push({ array });
      }
      return true;
    }
    if (c[0] === 0x44 && c.length === 9) return push({ constant:c });
    if ((c[0] === 0x20 || c[0] === 0x21) && c.length === 2) {
      const i = c[1], type = i < f.ps.length ? f.ps[i] : f.locals[i-f.ps.length];
      if (type !== F64) return false;
      if (c[0] === 0x21) {
        if (i < first || !stack.length) return false;
        locals.set(i, stack.pop());
      } else if (i < first) {
        if (!parameters.includes(i)) parameters.push(i);
        push({ param:parameters.indexOf(i) });
      } else if (locals.has(i)) stack.push(locals.get(i));
      else return false;
      return true;
    }
    return c.every(visit);
  }
  if (!visit(code) || stack.length || !outputs.size || values.length > 128) return null;
  const block = { values, parameters, inputs, outputs:[...outputs], offsets:arrays.map(a=>a.addr),
    length:plan.length, forwarded };
  const result=counts ? simplifyDoubles(block,counts) : block;
  if (plan.native && plan.shifted) {
    // Keep a single restricted pointer per physical column. Derive shifted
    // reads by indexing that column, never by constructing an invalid base.
    result.offsets=storage.map(a=>a.addr);
    result.extents=storage.map(a=>a.len);
    for (const v of result.values) if (v.array!==undefined) {
      const a=arrays[v.array], base=a.base || a;
      v.array=storage.indexOf(base);
      v.delta=(a.addr-base.addr)/8;
    }
    result.outputs=result.outputs.map(([a,id])=>[storage.indexOf(arrays[a]),id]);
  }
  return result;
}

// Pure f64 SSA only. Keep operand order, IEEE signed zeros and all stores.
// Avoid folding NaNs, whose payload can depend on the execution target.
function simplifyDoubles(block,counts) {
  const values=[], remap=[], known=new Map(), live=new Set();
  for (const original of block.values) {
    let v=original;
    if (v.op) {
      const args=v.args.map(i=>remap[i]);
      v={op:v.op,args};
      if (args.every(i=>values[i].constant)) {
        const [a,b]=args.map(i=>new DataView(Uint8Array.from(values[i].constant).buffer).getFloat64(1,true));
        const result=v.op===O.fadd?a+b : v.op===O.fsub?a-b : v.op===O.fmul?a*b :
          v.op===O.fdiv?a/b : v.op===O.fneg?-a : v.op===O.fabs?Math.abs(a) : NaN;
        if (Number.isFinite(result)) { v={constant:O.f64(result)}; counts.folded++; }
      }
    }
    const key=v.constant?'c'+v.constant : v.op?'o'+v.op+','+v.args :
      v.array!==undefined?'a'+v.array : 'p'+v.param;
    let id=known.get(key);
    if (id===undefined) { id=values.length; known.set(key,id); values.push({...v,type:F64}); }
    else counts.common++;
    remap.push(id);
  }
  const mark=i=>{ if (!live.has(i)) { live.add(i); values[i].args?.forEach(mark); } };
  for (const [,i] of block.outputs) mark(remap[i]);
  const compact=[], next=[];
  values.forEach((v,i)=>{
    if (!live.has(i)) { counts.dead++; return; }
    next[i]=compact.length;
    if (v.args) v.args=v.args.map(j=>next[j]);
    compact.push(v);
  });
  return {...block,values:compact,inputs:block.inputs.map(i=>next[remap[i]]),
    outputs:block.outputs.map(([a,i])=>[a,next[remap[i]]])};
}

// Emit one or more independent pairs. With several time steps, loads and
// stores surround the time loop. Copy all new values before replacing any
// input, including for swaps or when one result feeds several arrays.
function packDoubles(block, index, tmp, {pairs = 1, cursor = false, scalar = false} = {}) {
  const { values, parameters, inputs, outputs, offsets } = block;
  const load = [], step = [], store = [], carry = [], invariant = [];
  const slot = () => tmp(scalar ? F64 : 0x7b); // f64 or v128
  const constants = values.map(v => {
    if (!v.constant && v.param === undefined) return;
    const id = slot();
    invariant.push(v.constant || O.get(parameters[v.param]), scalar ? [] : [0xfd,20], O.set(id));
    return id;
  });
  // Loads happen together before the first operation. Splat values and
  // loop-carried inputs outlive the step, as do results destined for stores.
  const lastUse=[];
  values.forEach((v,i)=>v.args?.forEach(k=>{lastUse[k]=i;}));
  for (const [,k] of outputs) lastUse[k]=Infinity;
  const offset = cursor ? index : [index, O.i32(3), O.shl];
  let reused=0;
  for (let j = 0; j < pairs; j++) {
    const addr = a => uleb(offsets[a] + j * 16);
    const ids = values.map((v,i) => v.op ? undefined : constants[i] ?? slot());
    const free=[];
    values.forEach((v,i) => {
      if (v.array !== undefined) load.push(offset, scalar ? 0x2b : [0xfd,0], 3, addr(v.array), O.set(ids[i]));
      if (v.op) {
        const args=v.args.map(k=>O.get(ids[k]));
        for (const k of new Set(v.args)) {
          if (lastUse[k]===i && constants[k]===undefined && (pairs===1 || values[k].op)) free.push(ids[k]);
        }
        if (free.length) reused++;
        ids[i]=free.pop() ?? slot();
        step.push(args,scalar ? v.op : [0xfd,uleb(packedOps.get(v.op))],O.set(ids[i]));
      }
    });
    for (const [a,k] of outputs) {
      const input = inputs[a];
      if (input !== undefined && pairs > 1) carry.push([ids[input],ids[k]]);
      store.push(offset, O.get(ids[k]), scalar ? 0x39 : [0xfd,11], 3, addr(a));
    }
  }
  return { reused, invariant, load, step, store, carry:[carry.map(([,src])=>O.get(src)),
    carry.reverse().map(([dest])=>O.set(dest))] };
}
function flatten(code) {
  const out = [], st = [];
  const go = c => {
    if (typeof c === 'number') { out.push(c); return; }
    if (Array.isArray(c)) { for (let i = 0; i < c.length; i++) go(c[i]); return; }
    if (typeof c === 'function') { go(c()); return; }
    if (!c) return;
    if (c.blk) { out.push(c.blk === 'loop' ? 3 : 2, 0x40); st.push(c.L); go(c.body); st.pop(); out.push(0x0b); return; }
    if (c.iff) { out.push(4, c.ty || 0x40); st.push(null); go(c.a); if (c.b && c.b.length) { out.push(5); go(c.b); } st.pop(); out.push(0x0b); return; }
    if (c.br) { const d = st.length - 1 - st.lastIndexOf(c.br); if (st.lastIndexOf(c.br) < 0) throw Error('internal: lost label'); out.push(c.cond ? 0x0d : 0x0c, ...uleb(d)); return; }
    if (c.table) { out.push(0x0e, ...uleb(c.table.length)); for (const L of [...c.table, c.table[0]]) out.push(...uleb(st.length - 1 - st.lastIndexOf(L))); return; }
    throw Error('internal: bad code node ' + JSON.stringify(c));
  };
  go(code); return out;
}
class Module {
  constructor() { this.types = []; this.tkeys = new Map(); this.imports = []; this.funcs = []; this.table = []; this.exports = []; this.data = []; this.pages = 16; }
  type(ps, rs) { const k = ps.join() + '>' + rs.join(); if (!this.tkeys.has(k)) { this.tkeys.set(k, this.types.length); this.types.push([ps, rs]); } return this.tkeys.get(k); }
  import(name, ps, rs) { this.imports.push({ name, t: this.type(ps, rs) }); return this.imports.length - 1; }
  func(name) { const f = { name, i: this.imports.length + this.funcs.length, ps: [], rs: [], locals: [], code: [] }; this.funcs.push(f); return f; }
  slot(f) { let k = this.table.indexOf(f); if (k < 0) { k = this.table.length; this.table.push(f); } return k; }
  build(o = {}) { // o.shared: the memory comes from outside, so several cores can use it. o.data false: without the starting values
    const out = [0, 0x61, 0x73, 0x6d, 1, 0, 0, 0];
    const str = s => { const b = [...new TextEncoder().encode(s)]; return [...uleb(b.length), ...b]; };
    const sec = (id, items) => { if (!items.length) return; const n = uleb(items.length); let len = n.length; for (const x of items) len += x.length; out.push(id, ...uleb(len), ...n); for (const x of items) for (let i = 0; i < x.length; i++) out.push(x[i]); };
    const bodies = this.funcs.map(f => {
      if (f.encoded) return f.encoded;
      const loc = []; for (const t of f.locals) { const l = loc[loc.length - 1]; if (l && l[1] === t) l[0]++; else loc.push([1, t]); }
      const code = flatten(f.code); const head = [...uleb(loc.length), ...loc.flatMap(([n, t]) => [...uleb(n), t])];
      const L = head.length + code.length + 1; const r = [...uleb(L), ...head]; for (let i = 0; i < code.length; i++) r.push(code[i]); r.push(0x0b);
      f.remember?.(r);
      return r;
    });
    const ti = this.funcs.map(f => uleb(this.type(f.ps, f.rs)));
    sec(1, this.types.map(([p, r]) => [0x60, ...uleb(p.length), ...p, ...uleb(r.length), ...r]));
    sec(2, [...this.imports.map(m => [...str('env'), ...str(m.name), 0, ...uleb(m.t)]), ...(o.shared ? [[...str('env'), ...str('memory'), 2, 3, ...uleb(this.pages), ...uleb(this.pages)]] : [])]);
    sec(3, ti);
    sec(4, [[0x70, 0, ...uleb(Math.max(1, this.table.length))]]);
    if (!o.shared) sec(5, [[0, ...uleb(this.pages)]]);
    sec(7, [[...str('memory'), 2, 0], ...this.exports.map(([n, f]) => [...str(n), 0, ...uleb(f.i)])]);
    if (this.table.length) sec(9, [[0, ...O.i32(0), 0x0b, ...uleb(this.table.length), ...this.table.flatMap(f => uleb(f.i))]]);
    sec(10, bodies);
    if (o.data !== false) sec(11, this.data.map(([a, b]) => [0, ...O.i32(a), 0x0b, ...uleb(b.length), ...b]));
    return new Uint8Array(out);
  }
}
E.wasm = { I32, F64, O, Module, uleb, simd, doubleBlock, packDoubles, codeSize:code=>flatten(code).length };
})(globalThis.EID ??= {});
