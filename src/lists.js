// Lists that grow: "list names: text", then add, count, remove, clear and names[i].
// A list is an array with more room than it needs and a number that says how much of it is in
// use. This file turns the words into those before anything else looks at the program, so saving,
// rewinding, tracing and units know lists already. When the room is used up, lib/core.eid says so
// and the host starts the same moment again in a larger world, as it does for objects (src/keep.js).
(function (E) {
'use strict';
const WORDS = { add: [2, 'value'], count: [1, ''], remove: [2, 'position'], clear: [1, ''] };
const used = n => n + '.count';
// user: the declarations of the game's own files. They are changed in place. Gives back the lists.
E.growLists = (user, die) => {
  const lists = new Map();
  for (const d of user) if (d.k === 'list') {
    if (lists.has(d.n)) die(`"${d.n}" is already used as a list`, d);
    lists.set(d.n, d);
  }
  if (!lists.size) return lists;
  const structs = new Map(user.filter(d => d.k === 'struct').map(d => [d.n, d]));
  let turn = 0;
  const at = (x, k, more) => ({ k, line: x.line, s: x.s, file: x.file, ...more });
  const id = (x, n) => at(x, 'id', { n }), int = (x, v) => at(x, 'num', { v, isInt: true }), set = (x, l, v, op = '=') => at(x, 'set', { l, op, v });
  const size = (x, n) => id(x, used(n)), less = (x, n) => at(x, 'bin', { op: '-', a: size(x, n), b: int(x, 1) }), place = (x, n, i) => at(x, 'index', { o: id(x, n), i });
  const word = x => x?.k === 'call' && Object.hasOwn(WORDS, x.f) && x.args?.[0]?.k === 'id' && lists.has(x.args[0].n) ? x.f : null;
  const many = (x, f) => { const [n, what] = WORDS[f], l = x.args[0].n; if (x.args.length !== n) die(`Write it like: ${f}(${[l, what].filter(Boolean).join(', ')})`, x); return l; };
  // One place of a list takes what another one holds. A struct goes over field by field.
  const type = n => ({ byte: 'int', f32: 'num' })[lists.get(n).ty] || lists.get(n).ty, units = n => lists.get(n).u && { u: lists.get(n).u };
  const fields = n => structs.get(lists.get(n).ty)?.fields.map(f => f.n) || [null];
  const move = (x, n, to, from) => { const part = (i, f) => f ? at(x, 'get', { o: place(x, n, i), n: f }) : place(x, n, i); return fields(n).map(f => set(x, part(to(), f), part(from(), f))); };
  const empty = (x, n) => { // texts that nobody can reach any more are let go
    const d = lists.get(n), s = structs.get(d.ty), texts = s ? s.fields.filter(f => f.ty === 'text').map(f => f.n) : d.ty === 'text' ? [null] : [];
    if (!texts.length) return [];
    const i = '·i' + turn++; return [at(x, 'for', { n: i, a: int(x, 0), z: size(x, n), by: null, b: texts.map(f => set(x, f ? at(x, 'get', { o: place(x, n, id(x, i)), n: f }) : place(x, n, id(x, i)), at(x, 'str', { v: '' }))) })];
  };
  const write = { // what each word does, in simple statements
    add(x, n) {
      // The name is only ever seen in a message about a wrong value.
      const v = `a new value of ${n}`;
      return [at(x, 'if', { c: at(x, 'bool', { v: true }), b: null, a: [at(x, 'let', { n: v, ty: type(n), ...units(n), v: x.args[1] }),
        at(x, 'if', { c: at(x, 'bin', { op: '<', a: size(x, n), b: id(x, 'ROOM_LIST') }), a: [set(x, size(x, n), int(x, 1), '+='), ...fields(n).map(f => set(x, f ? at(x, 'get', { o: place(x, n, less(x, n)), n: f }) : place(x, n, less(x, n)), f ? at(x, 'get', { o: id(x, v), n: f }) : id(x, v)))], b: [at(x, 'do', { v: at(x, 'call', { f: 'list_full', args: [] }) })] })] })];
    },
    remove(x, n) {
      const i = '·i' + turn++, j = '·j' + turn, next = () => at(x, 'bin', { op: '+', a: id(x, j), b: int(x, 1) });
      const inside = at(x, 'logic', { op: 'and', a: at(x, 'bin', { op: '>=', a: id(x, i), b: int(x, 0) }), b: at(x, 'bin', { op: '<', a: id(x, i), b: size(x, n) }) });
      return [at(x, 'let', { n: i, ty: 'int', v: x.args[1] }),
        // Outside the list the plain assignment says what is wrong, and changes nothing.
        at(x, 'if', { c: inside, a: [at(x, 'for', { n: j, a: id(x, i), z: less(x, n), by: null, b: move(x, n, () => id(x, j), next) }), set(x, size(x, n), int(x, 1), '-=')], b: move(x, n, () => id(x, i), () => id(x, i)).slice(0, 1) })];
    },
    // for item in names: a struct is the place itself, so item.price = 3 changes the list. Anything else is its value.
    // What the body removes is not visited again, and what it adds waits for the next loop.
    each(x, n) {
      const i = '·i' + turn++, here = () => place(x, n, id(x, i)), s = structs.has(lists.get(n).ty);
      if (x.within || x.of) die(`"within" and "of" are for objects. A list has neither`, x);
      const swap = o => { if (!o || typeof o !== 'object') return; for (const [k, v] of Object.entries(o)) { if (v?.k === 'id' && v.n === x.n) o[k] = { ...here(), line: v.line, s: v.s }; else swap(v); } };
      let body = x.b; if (x.where) body = [at(x, 'if', { c: x.where, a: body, b: null })];
      if (s) swap(body); else body = [at(x, 'let', { n: x.n, ty: type(n), ...units(n), v: here() }), ...body];
      return [at(x, 'for', { n: i, a: int(x, 0), z: size(x, n), by: null, b: [at(x, 'if', { c: at(x, 'bin', { op: '<', a: id(x, i), b: size(x, n) }), a: body, b: null })] })];
    },
    clear: (x, n) => [...empty(x, n), set(x, size(x, n), int(x, 0))],
  };
  const bound = (x, n) => { if (lists.has(n)) die(`"${n}" is a list. Give this another name`, x); };
  const walk = (x, up, key) => {
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x)) {
      for (let i = 0; i < x.length; i++) {
        const s = x[i], f = s?.k === 'do' ? word(s.v) : null;
        if (f && f !== 'count') { const n = many(s.v, f); const rest = s.v.args.slice(1); walk(rest); s.v.args.splice(1, rest.length, ...rest); const r = write[f](s.v, n); x.splice(i, 1, ...r); i += r.length - 1; }
        else if (s?.k === 'each' && lists.has(s.kind)) { bound(s, s.n); const hold = [s.where]; walk(hold); s.where = hold[0]; walk(s.b); x.splice(i, 1, ...write.each(s, s.kind)); }
        else if (word(s) === 'count') x[i] = size(s, many(s, 'count'));
        else walk(s, x, i);
      }
      return;
    }
    // In a match, "Calm => add(names, ...)" means the same as with { } around it.
    if (x.k === 'match') for (const arm of x.arms) { const f = word(arm.expr); if (f && f !== 'count') { arm.blk = [at(arm.expr, 'do', { v: arm.expr })]; delete arm.expr; } }
    if (['let', 'for', 'each'].includes(x.k) && typeof x.n === 'string') bound(x, x.n);
    if (Array.isArray(x.ps)) for (const p of x.ps) if (p?.n) bound(x, p.n);
    for (const [k, v] of Object.entries(x)) {
      if (!v || typeof v !== 'object') continue;
      const f = word(v);
      if (f === 'count') { x[k] = size(v, many(v, f)); continue; }
      if (f) die(`"${f}" changes a list and gives nothing back. Write it on a line of its own`, v);
      if (v.k === 'id' && lists.has(v.n) && !(x.k === 'index' && k === 'o')) die(`"${v.n}" is a whole list. Take one place of it, like ${v.n}[0]`, v);
      walk(v, x, k);
    }
  };
  for (const d of user) if (d.k !== 'list') walk(d);
  user.splice(0, user.length, ...user.flatMap(d => d.k !== 'list' ? [d] : [{ ...d, k: 'array', list: used(d.n), z: id(d, 'ROOM_LIST') }, at(d, 'global', { n: used(d.n), ty: 'int', v: int(d, 0) })]));
  return lists;
};
})(globalThis.EID ??= {});
