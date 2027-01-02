// EIDOLON remembers: saves, bigger worlds and rewinding all use one thing, a copy of the whole game found by name.
//  * a save holds every value under its own name, so it still fits after the game's code has changed
//  * texts are saved as texts, not as addresses, because addresses move when the code changes
//  * code that was in the middle of waiting goes on where it was, unless that very piece of code was rewritten
(function (E) {
'use strict';
const SZ = { num: 8, int: 4, bool: 4, text: 4, entity: 4, f32: 4, byte: 1, vec: 16, vec3: 24, color: 32 }, MAGIC = 'EIDSAVE1';
for(const [name,base] of Object.entries(E.nominal||{})) SZ[name]=SZ[base];
const sizeOf = E.storageSize = t => t.startsWith('enum:') ? 4 : SZ[t];
// what belongs to the moment and the machine, not to the game: the keys held now, the size of the window, sounds under way
const NOW = new Set('keys screen_w screen_h pixel_mode dt base_dt mouse_x mouse_y mouse_sx mouse_sy mouse_down mouse_pressed mouse_released snd_n want_restart full_said room_said str_heap heap_p str_n str_to root_p inst_n light_n poly_n hud_at free_n top_slot ent_n dead_n dead_i klist klist_n free_list dead_q mat_def ps_def rx_def rx_sub sp_def clip_def clip_frames'.split(' ')); // the last ones are written in the game's own text, so the newest text wins
const CACHE = /^(k_key|k_touch|k_id|k_jn|k_jt|c_\w+|half)$/; // last step's contacts: only a head start for the next step, and only valid at the same size
// Lists that a game fills by itself: how many are in use, an array of the same size, and its places that belong to nobody
const COUNTED = [['hm_next_id','hm_used',1],['cw_count','cw_x',1],['gp_acount','gp_hp',1],['nav_acount','nav_ax',1],['nav_ocount','nav_obx',0],['g3d_bcount','g3d_bx',1],['g3d_ccount','g3d_cx',1]];
const i32 = (G, n) => new Int32Array(G.mem.buffer, G.c.globals[n].a, 1), arr = (G, n) => new Int32Array(G.mem.buffer, G.c.arrays[n].a, G.c.arrays[n].n);
const hash = b => { let h = 0x811c9dc5; for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 0x01000193); return h >>> 0; };
const enc = new TextEncoder(), dec = new TextDecoder();

const utf8=new TextDecoder('utf-8',{ignoreBOM:true});
E.textAt = (G, p) => { if (!p) return ''; const b = new Uint8Array(G.mem.buffer), n = new Int32Array(G.mem.buffer, p, 1)[0];
  if(G.c.textLayout===2)return utf8.decode(b.subarray(p+4,p+4+n));
  let s = ''; for (let i = 0; i < n; i++) { const k = b[p + 4 + i]; s += k < 128 ? String.fromCharCode(k) : G.c.letters[k - 128] ?? '?'; } return s; };
E.storeText = (G, text) => {
  if (typeof text !== 'string') throw Error('Expected text from the host');
  const s = text.normalize('NFC');
  if(G.c.textLayout!==2){
    const extra=new Set([...s].filter(ch=>ch.codePointAt(0)>=128&&!G.c.letters.includes(ch)));
    if(extra.size+G.c.letters.length>128)throw Error('Legacy character table is full');
    G.c.letters.push(...extra);
  }
  const b = bytesOf(G,s);
  // Inside a call the program itself makes room, and may move its texts.
  const p = G.x?.text_room ? G.x.text_room(b.length) : room(G,b.length);
  if (!p) throw Error('Text storage is full');
  new Uint8Array(G.mem.buffer).set(b,p+4);
  return p;
};
const bytesOf = (G, s) => G.c.textLayout===2 ? enc.encode(s.normalize('NFC')) : [...s.normalize('NFC')].map(c => { const k = c.codePointAt(0); if (k < 128) return k; const i = G.c.letters.indexOf(c); return i < 0 ? 63 : 128 + i; });
// room for one more text behind all others, or 0. Nothing moves here
function room(G, n) {
  const H = G.c.arrays.str_heap, hp = i32(G, 'heap_p'), at = H.a + hp[0];
  if (hp[0] + n + 8 > H.n) return 0;
  new Int32Array(G.mem.buffer, at, 1)[0] = n;
  hp[0] = (hp[0] + n + 7) & ~3;
  return at;
}
function put(G, s) { const b = bytesOf(G, s), p = room(G, b.length); if (!p) throw Error('Text storage is full'); new Uint8Array(G.mem.buffer).set(b, p + 4); return p; }
const trim = u => { let n = u.length; if (n > 64) { const w = new Uint32Array(u.buffer, u.byteOffset, n >> 2); let k = n % 4 ? -1 : w.length; if (k >= 0) { while (k > 0 && !w[k - 1]) k--; return u.subarray(0, k * 4); } } while (n && !u[n - 1]) n--; return u.subarray(0, n); };

// a game's memory is mostly empty: pieces of 64 bytes that hold nothing are only marked, not written
const squeeze = u => {
  // The input is an owned, aligned save image. Scan words directly and
  // keep one bit per non-empty 64-byte block in the existing EIDSAVE1 map.
  const n=Math.ceil(u.length/64), map=new Uint8Array(Math.ceil(n/8));
  const words=new Uint32Array(u.buffer,u.byteOffset,Math.floor(u.length/4));
  let bytes=0;
  for (let i=0;i<n;i++) {
    const stop=Math.min(words.length,(i+1)*16);
    let at=i*16;
    while (at<stop && words[at]===0) at++;
    if (at===stop) {
      let tail=at*4;
      const end=Math.min(u.length,(i+1)*64);
      while (tail<end && !u[tail]) tail++;
      if (tail===end) continue;
    }
    map[i>>3] |= 1<<(i&7);
    bytes+=Math.min(64,u.length-i*64);
  }
  const r=new Uint8Array(4+map.length+bytes);
  new DataView(r.buffer).setUint32(0,u.length,true);
  r.set(map,4);
  let offset=4+map.length;
  for (let i=0;i<n;i++) {
    if (!(map[i>>3] & (1<<(i&7)))) continue;
    const start=i;
    while (i+1<n && (map[(i+1)>>3] & (1<<((i+1)&7)))) i++;
    const chunk=u.subarray(start*64,(i+1)*64);
    r.set(chunk,offset);
    offset+=chunk.length;
  }
  return r;
};
const swell = r => { const len = new DataView(r.buffer, r.byteOffset).getUint32(0, true), n = len + 63 >> 6, u = new Uint8Array(len); let o = 4 + (n + 7 >> 3); for (let i = 0; i < n; i++) if (r[4 + (i >> 3)] >> (i & 7) & 1) { const k = Math.min(64, len - i * 64); u.set(r.subarray(o, o + k), i * 64); o += k; } return u; };
// IDs are globally unique across the three storage namespaces. Only saves
// without an ID may use a legacy name. Never infer a rename from its type.
E.validateSchema = (schema, tables) => {
  if (!schema) return;
  const {version=1,fields={},retired=[]}=schema;
  const validID=id=>typeof id==='string' && /^[\w.-]+$/.test(id);
  if (!Number.isSafeInteger(version) || version<1 || !Array.isArray(retired) || !retired.every(validID) || new Set(retired).size!==retired.length)
    throw Error('Invalid save schema version or retired list');
  const ids=new Set(), aliases=new Set();
  for (const [key,field] of Object.entries(fields)) {
    const [group,name,extra]=key.split('.');
    const d=Object.hasOwn(tables,group) && Object.hasOwn(tables[group],name) && tables[group][name];
    if (extra!==undefined || !d || d.lib || NOW.has(name) || !field || !Array.isArray(field.aliases||[])) throw Error('Invalid saved field '+key);
    const {id}=field;
    if (!validID(id)) throw Error('Invalid persistent ID for '+key);
    if (retired.includes(id)) throw Error('Cannot reuse retired save ID '+id);
    if (ids.has(id)) throw Error('Duplicate save ID '+id);
    ids.add(id);
    for(const alias of field.aliases||[]) {
      const old=group+'.'+alias;
      if (typeof alias!=='string' || !alias || aliases.has(old) || (tables[group][alias] && alias!==name)) throw Error('Duplicate or ambiguous save alias '+old);
      aliases.add(old);
    }
  }
};
function convertFields(G, H, body, lost) {
  const {c}=G, fields=c.saveSchema?.fields||{}, tables={g:c.globals,p:c.props,a:c.arrays};
  const ids=new Map(), legacy=new Map();
  for(const [key,f] of Object.entries(fields)) {
    if(H.retired?.includes(f.id))throw Error('Cannot reuse retired save ID '+f.id);
    ids.set(f.id,key);
    for(const alias of f.aliases||[]) legacy.set(key[0]+'.'+alias,key);
  }
  const dir={g:Object.create(null),p:Object.create(null),a:Object.create(null)};
  function place(group,name,d) {
    if (dir[group][name]) throw Error('Ambiguous save data for '+name);
    dir[group][name]=d;
  }
  for(const [group,entries] of Object.entries(H.dir)) for(const [old,d] of Object.entries(entries)) {
    // Older builds omitted enum storage. Keep the initialized value and
    // report the missing data instead of treating an empty slot as a tag.
    if(d.t?.startsWith('enum:') && d.z===undefined){lost.push(old);continue;}
    const oldKey=group+'.'+old;
    const target=d.id ? ids.get(d.id) : legacy.get(oldKey) || (fields[oldKey] ? null : oldKey);
    if (!target || target[0]!==group) { lost.push(old); continue; }
    const name=target.slice(2), to=tables[group][name];
    if (!fields[target]) {
      // Old builds called a balance assigned on start an unchanged default.
      // Adding engine columns alone must not make that stored value disappear.
      if(!H.textLayout && group==='g' && to && !to.lib)d.same=0;
      place(group,name,d);
      continue;
    }
    const id=fields[target].id, migration=G.migrations?.[id];
    if (d.t===to.t && !(migration && migration.version===(H.saveVersion??1) && migration.version!==(c.saveSchema.version??1))) {
      place(group,name,{...d,same:0});
      continue;
    }
    // Only trusted host functions can convert a scalar to one or more
    // typed globals. Validate every destination before touching game memory.
    const types={int:Int32Array,num:Float64Array,bool:Int32Array};
    if (group!=='g' || !migration || migration.from!==d.t || !Object.hasOwn(types,d.t) || !Object.hasOwn(migration.to,name))
      throw Error('Migration required for '+id+' from '+d.t+' to '+to.t);
    const value=new types[d.t](1);
    new Uint8Array(value.buffer).set(body.subarray(d.o,d.o+d.n));
    const result=migration.convert(d.t==='bool'?!!value[0]:value[0]);
    for (const [dest,type] of Object.entries(migration.to)) {
      const v=result[dest], field=c.globals[dest];
      if (!field || field.lib || field.t!==type || !Object.hasOwn(types,type) ||
          !(type==='bool' ? typeof v==='boolean' : type==='int' ? (v|0)===v : Number.isFinite(v)))
        throw Error('Wrong migration output for '+dest+' (expected '+type+')');
      place('g',dest,{t:type,converted:new Uint8Array(new types[type]([v]).buffer)});
    }
  }
  H.dir=dir;
}
E.pack = function (G, first) {
  const c = G.c, B = new Uint8Array(G.mem.buffer), top = i32(G, 'top_slot')[0], parts = [], dir = { g: {}, p: {}, a: {} }, texts = [], tix = new Map(); let at = 0;
  const tx = p => { if (!p) return 0; if (!tix.has(p)) { const t = E.textAt(G, p); if (!tix.has(t)) { texts.push(t); tix.set(t, texts.length); } tix.set(p, tix.get(t)); } return tix.get(p); }; // the same letters are saved once
  const put = (o, n, t, a, bytes, more) => { let u = B.subarray(a, a + bytes); if (t === 'text') u = new Uint8Array(new Int32Array(G.mem.buffer, a, bytes >> 2).slice().map(tx).buffer); u = trim(u); o[n] = { t, o: at, n: u.length, z: bytes, ...more }; parts.push(u); at += u.length; };
  for (const [n, d] of Object.entries(c.globals)) if (!NOW.has(n)) { const z = sizeOf(d.t), same = first && first[n] && first[n].every((v, i) => v === B[d.a + i]); put(dir.g, n, d.t, d.a, z, same ? { same: 1 } : undefined); }
  for (const [n, d] of Object.entries(c.props)) put(dir.p, n, d.t, d.a, sizeOf(d.t) * top);
  for (const [n, d] of Object.entries(c.arrays)) if (d.a >= c.stateStart && !NOW.has(n)) { if (n === 'fib_frame') { const f = B.slice(d.a, d.a + i32(G, 'fib_hi')[0] * 256), fn = arr(G, 'fib_fn'), on = arr(G, 'fib_act'), w = new Int32Array(f.buffer); for (let s = 0; s * 256 < f.length; s++) if (on[s]) for (const q of c.waits[fn[s]]?.texts || []) w[s * 64 + q * 2] = tx(w[s * 64 + q * 2]); dir.a[n] = { t: 'byte', o: at, n: f.length, z: f.length }; parts.push(f); at += f.length; } else put(dir.a, n, d.t, d.a, sizeOf(d.t) * d.n); }
  const lists = {}; for (const [n, d] of Object.entries(c.lists || {})) { const [a, many] = new Int32Array(G.mem.buffer, d.a, 2); put(lists, n, d.t, a, sizeOf(d.t) * many, { many }); }
  const kn = arr(G, 'klist_n'), kl = arr(G, 'klist'), order = c.kinds.map(k => Array.from(kl.subarray(k.id * c.max, k.id * c.max + kn[k.id])));
  for (const [key,field] of Object.entries(c.saveSchema?.fields||{})) {
    const [group,name]=key.split('.');
    if(dir[group][name]) dir[group][name].id=field.id;
  }
  const head = enc.encode(JSON.stringify({ propertyLayout:2, textLayout:c.textLayout??1, retired:c.saveSchema?.retired||[], saveVersion:c.saveSchema?.version??1, title: c.title, max: c.max, top, sig: c.sig, dir, ...(c.lists && { lists }), texts, order, free: Array.from(arr(G, 'free_list').subarray(0, i32(G, 'free_n')[0])), kinds: c.kinds, waits: c.waits, names: c.names2, species: c.species, tick: i32(G, 'tick')[0] }));
  const raw = new Uint8Array(at); { let o = 0; for (const p of parts) { raw.set(p, o); o += p.length; } } const body = squeeze(raw);
  const r = new Uint8Array(20 + head.length + 3 + body.length & ~3), v = new DataView(r.buffer); r.set(enc.encode(MAGIC)); v.setUint32(8, head.length, true); v.setUint32(12, body.length, true); r.set(head, 20); r.set(body, 20 + head.length); v.setUint32(16, hash(r.subarray(20)), true); return r;
};
E.peek = function (r) { // reads and checks a save; says in plain words what is wrong with it
  if (!r || r.length < 24 || dec.decode(r.subarray(0, 8)) !== MAGIC) return { why: 'it is not an EIDOLON save' }; const v = new DataView(r.buffer, r.byteOffset); const n = v.getUint32(8, true), m = v.getUint32(12, true); if (r.length !== (20 + n + 3 + m & ~3)) return { why: 'a part of it is missing' }; if (hash(r.subarray(20)) !== v.getUint32(16, true)) return { why: 'it was damaged' };
  try { return { head: JSON.parse(dec.decode(r.subarray(20, 20 + n))), body: swell(r.slice(20 + n, 20 + n + m)) }; } catch { return { why: 'it was damaged' }; }
};
E.unpack = function (G, r) { // puts a copy into a game that has just been started. Gives back what did not fit
  const s = E.peek(r); if (s.why) return s; const { head: H, body } = s, c = G.c, B = new Uint8Array(G.mem.buffer), same = H.sig === c.sig && H.max === c.max, lost = [], fresh = []; if (H.top > c.max) return { why: `it holds ${H.top - 1} objects, and this game has room for ${c.max - 1}` };
  // Both save layouts carry JSON strings. Decode old saves by interning
  // their Unicode values into the target layout, never copying text addresses.
  if(![1,2].includes(H.textLayout??1))return {why:'Unknown text layout'};
  if(![1,2].includes(H.propertyLayout??1))return {why:'Unknown property layout'};
  if([...new Set(H.texts)].reduce((n,s)=>n+bytesOf(G,s).length+8,0)>c.arrays.str_heap.n)return {why:'its texts need more room than this game has'};
  // Check live counts before mutating the destination, including when a
  // smaller budget is selected for hot reload. Trimmed integer tails are zero.
  for (const [name,capacity] of [['_sparse_top',(c.arrays._sparse_owner?.n??1)-1],['p_n',c.arrays.p_x.n],['j_n',c.arrays.j_a?.n??0],['wv_n',c.arrays.wv_ent?.n??0],...COUNTED.map(([n,of,spare])=>[n,(c.arrays[of]?.n??spare)-spare]),['fib_hi',c.arrays.fib_fn.n-1],['fib_hint',c.arrays.fib_fn.n-1]]) {
    const d = H.dir.g[name];
    if (!d || !d.n) continue;
    const bytes = new Uint8Array(4);
    bytes.set(body.subarray(d.o,d.o+Math.min(d.n,4)));
    const value = new DataView(bytes.buffer).getInt32(0,true);
    if (value < 0 || value > capacity) return {why: name + ' exceeds the new capacity of ' + capacity};
  }
  try { convertFields(G,H,body,lost); }
  catch(e) { return {why:e.message}; }
  const kindTo = new Map(H.kinds.map(k => [k.id, c.kinds.find(q => q.n === k.n)?.id ?? 0])), gone = H.kinds.filter(k => !kindTo.get(k.id)).map(k => k.n);
  // properties this version has and the save does not: a newly made object of each kind tells what they start as
  const start = new Map(); for (const k of c.kinds) { if (!kindTo.size || ![...kindTo.values()].includes(k.id)) continue; const miss = k.own.filter(n => c.props[n] && !(H.dir.p[n] && H.dir.p[n].t === c.props[n].t)); if (!miss.length) continue; const e = G.x.fresh(k.id); if (e) start.set(k.id, miss.map(n => { const z = sizeOf(c.props[n].t); return [n, B.slice(c.props[n].a + e * z, c.props[n].a + e * z + z), c.props[n].t === 'text' ? E.textAt(G, new Int32Array(G.mem.buffer, c.props[n].a + e * 4, 1)[0]) : null]; })); }
  const held = {}; for (const [n, d] of Object.entries(c.globals)) if (d.t === 'text') held[n] = E.textAt(G, new Int32Array(G.mem.buffer, d.a, 1)[0]); const heldA = {}; for (const [n, d] of Object.entries(c.arrays)) if (d.t === 'text' && d.a >= c.stateStart) heldA[n] = Array.from(new Int32Array(G.mem.buffer, d.a, d.n), p => p ? E.textAt(G, p) : null);
  const spot = d => new Int32Array(G.mem.buffer, d.a, 2), heldL = {}; for (const [n, d] of Object.entries(c.lists || {})) if (d.t === 'text') heldL[n] = Array.from(new Int32Array(G.mem.buffer, ...spot(d)), p => p ? E.textAt(G, p) : null);
  i32(G, 'heap_p')[0] = 0; const T = new Map(), one = s => { if (!T.has(s)) T.set(s, put(G, s)); return T.get(s); }, tx = i => i ? one(H.texts[i - 1] ?? '') : 0;
  const get = d => { if (d.converted) return d.converted; const u = new Uint8Array(d.z); u.set(body.subarray(d.o, d.o + d.n)); if (d.t === 'text') { const w = new Int32Array(u.buffer); for (let i = 0; i < w.length; i++) w[i] = tx(w[i]); } return u; };
  for (const [n, d] of Object.entries(c.globals)) { if (NOW.has(n)) continue; const o = H.dir.g[n]; if (!same && CACHE.test(n)) { B.fill(0, d.a, d.a + sizeOf(d.t)); continue; } if (o && o.t === d.t && !(o.same && !same)) B.set(get(o), d.a); else { if (!o && !d.lib) fresh.push(n); if (d.t === 'text') new Int32Array(G.mem.buffer, d.a, 1)[0] = one(held[n]); } }
  for (const n of Object.keys(H.dir.g)) if (!c.globals[n] && !/^_|^world_/.test(n)) lost.push(n);
  for (const [n, d] of Object.entries(c.props)) {
    const o = H.dir.p[n], z = sizeOf(d.t);
    B.fill(0, d.a, d.a + z * c.max);
    if (!o || o.t !== d.t) continue;
    const values=get(o);
    if(z===24 && (H.propertyLayout??1)===1) {
      // Old Wasm addressed vec3 at 16*i. Copy exactly the components
      // visible to each actor then, including any previously shared value.
      for(let i=0;i<H.top;i++) B.set(values.subarray(i*16,i*16+z),d.a+i*z);
    } else B.set(values, d.a);
  }
  for (const [n, d] of Object.entries(c.arrays)) { if (d.a < c.stateStart || NOW.has(n) || n === 'amt') continue; const o = H.dir.a[n], z = sizeOf(d.t) * d.n; if (!same && CACHE.test(n)) { B.fill(0, d.a, d.a + z); continue; } if (o && o.t === d.t) { const u = get(o); if (u.length < z && !d.lib && !same && d.t === 'text') new Int32Array(G.mem.buffer, d.a, d.n).set(heldA[n].map(t => t === null ? 0 : one(t))); else if (d.lib || same) B.fill(0, d.a, d.a + z); B.set(u.subarray(0, Math.min(u.length, z)), d.a); if (u.length > z && !d.lib) lost.push(`${n} from place ${d.n} on`); } else if (d.t === 'text') new Int32Array(G.mem.buffer, d.a, d.n).set(heldA[n].map(t => t === null ? 0 : one(t))); }
  if (c.arrays.amt && H.dir.a.amt && c.species.length) { const u = new Float64Array(get(H.dir.a.amt).buffer), A = new Float64Array(G.mem.buffer, c.arrays.amt.a, c.arrays.amt.n), k = H.species.length; A.fill(0); c.species.forEach((f, j) => { const q = H.species.indexOf(f); if (q >= 0) for (let i = 0; i < H.top; i++) A[i * c.species.length + j] = u[i * k + q]; }); }
  // the lists of who is alive
  const P = n => new Int32Array(G.mem.buffer, c.props[n].a, c.max), kind = P('kind'), alive = P('alive'), kl = arr(G, 'klist'), kn = arr(G, 'klist_n'), fl = arr(G, 'free_list'); kn.fill(0); let live = 0, nf = 0; const freed = [];
  H.kinds.forEach((k, j) => { const to = kindTo.get(k.id); for (const i of H.order[j]) { if (!to) { alive[i] = 0; P('gen')[i] = P('gen')[i] + 1 & 32767; freed.push(i); continue; } kind[i] = to; kl[to * c.max + kn[to]++] = i; live++; for (const [n, b, t] of start.get(to) || []) { const z = sizeOf(c.props[n].t), a = c.props[n].a + i * z; if (t !== null) new Int32Array(G.mem.buffer, a, 1)[0] = one(t); else B.set(b, a); } } });
  for (const i of [...H.free, ...freed]) fl[nf++] = i; i32(G, 'free_n')[0] = nf; i32(G, 'top_slot')[0] = H.top; i32(G, 'ent_n')[0] = live; i32(G, 'dead_n')[0] = 0; i32(G, 'dead_i')[0] = 0;
  // numbers that stand for a name: materials, paints, drawings
  if (JSON.stringify(H.names) !== JSON.stringify(c.names2)) for (const [p, off] of [['mat', 0], ['fill', 1], ['frame', 0], ['clip', 0]]) { const a = P(p), from = H.names[p], to = c.names2[p]; for (let i = 1; i < H.top; i++) if (alive[i] && a[i] - off >= 0 && (off === 0 || a[i])) { const q = to.indexOf(from[a[i] - off]); a[i] = q < 0 ? (p === 'clip' ? -1 : 0) : q + off; } }
  // code that was waiting
  let cut = 0; const fn = arr(G, 'fib_fn'), on = arr(G, 'fib_act'), F = new Int32Array(G.mem.buffer, c.arrays.fib_frame.a, c.arrays.fib_frame.n >> 2), hi = i32(G, 'fib_hi')[0], where = {}; for (const [i, w] of Object.entries(c.waits)) (where[w.key] ??= []).push(+i);
  const seen = {}, move = {}; for (const [i, w] of Object.entries(H.waits)) { const k = seen[w.key] = (seen[w.key] ?? -1) + 1; move[i] = where[w.key]?.[k]; }
  for (let f = 0; f < hi; f++) if (on[f]) { const w = H.waits[fn[f]], to = move[fn[f]]; if (to === undefined) { on[f] = 0; const p = arr(G, 'fib_parent')[f]; if (p >= 0 && on[p]) arr(G, 'fib_pending')[p]--; cut++; continue; } for (const q of w.texts) F[f * 64 + q * 2] = tx(F[f * 64 + q * 2]); fn[f] = to; }
  // Lists that grow come last: they can make the memory longer, and every view from before is gone then.
  for (const [n, d] of Object.entries(c.lists || {})) {
    const o = H.lists?.[n];
    if (!o || o.t !== d.t) { if (!o) fresh.push(n); if (heldL[n]) { const v = heldL[n].map(t => t === null ? 0 : one(t)); new Int32Array(G.mem.buffer, ...spot(d)).set(v); } continue; }
    const u = get(o); G.x.list_fit(0, d.a, sizeOf(d.t), o.many, c.listHome); spot(d)[1] = o.many; new Uint8Array(G.mem.buffer).set(u, spot(d)[0]);
  }
  for (const [n, o] of Object.entries(H.lists || {})) if (c.lists?.[n]?.t !== o.t) lost.push(n);
  return { ok: true, lost, fresh, gone, cut, live, tick: H.tick, same: H.sig === c.sig };
};
E.fits = r => { const p = []; if (r.gone?.length) p.push(`objects that no longer exist: ${r.gone.join(', ')}`); if (r.lost?.length) p.push(`values that no longer exist: ${r.lost.join(', ')}`); if (r.cut) p.push(`${r.cut} piece${r.cut > 1 ? 's' : ''} of waiting code that was rewritten`); return p.length ? 'This save is from another version of the game. Left out: ' + p.join('; ') : ''; };

// a fast copy for rewinding inside one running game: only the part of each column that is in use
const USED = G => { // for each big table: which parts of it hold something. The rest of the memory is small and is looked through
  const c = G.c, CM = c.max * 4, r = new Map(), put = (n, f) => { const d = c.arrays[n]; if (d) r.set(d.a, [sizeOf(d.t) * d.n, f, sizeOf(d.t)]); };
  for (const d of Object.values(c.props)) r.set(d.a, [sizeOf(d.t) * c.max, u => [[0, u.top]], sizeOf(d.t)]);
  for (const n of ['k_key', 'k_touch']) put(n, u => [[0, u.hits], [CM, u.hits]]); for (const n of ['k_id', 'k_jn', 'k_jt']) put(n, u => [[0, u.hits * 2], [CM * 2, u.hits * 2]]); for (const n in c.arrays) if (/^c_/.test(n) && c.arrays[n].n === CM) put(n, u => [[0, u.hits]]);
  for (const n of ['poly_x', 'poly_y']) put(n, u => [[0, u.top * 8]]); put('amt', u => [[0, u.top * Math.max(1, c.species.length)]]); put('fib_frame', u => [[0, u.waits * 256]]);
  for (const n of ['x','y','vx','vy','t','life','rot','rnd','id','to','tint']) put('p_'+n, u => [[0, u.dust]]);
  for (const n in c.arrays) { if (/^[jw]_/.test(n) && c.arrays[n].lib) put(n, u => [[0, u.joints]]); if (/^wv_[hv]$/.test(n)) put(n, u => [[0, u.waters * 128]]); }
  put('klist', u => c.kinds.map(k => [k.id * c.max, u.top])); put('free_list', u => [[0, u.top]]); put('dead_q', u => [[0, u.top]]);
  const out = []; let at = c.stateStart; for (const [a, [z, f, w]] of [...r].sort((x, y) => x[0] - y[0])) { if (a < c.stateStart) continue; if (a > at) out.push([at, a - at, null, 1]); out.push([a, z, f, w]); at = a + z; } if (at < c.stateEnd) out.push([at, c.stateEnd - at, null, 1]); return out;
};
const counts = G => { const v = n => G.c.globals[n] ? i32(G, n)[0] : 0; return { top: v('top_slot'), hits: G.hits = Math.max(G.hits || 0, v('c_count'), v('c_old')), waits: v('fib_hi'), dust: v('p_n'), joints: v('j_n'), waters: v('wv_n') }; };
// An escaping public snapshot owns its contents. Only the keeper supplies
// an arena, after its previous six-input replay window has expired.
E.shot = (G, arena) => {
  const B = new Uint8Array(G.mem.buffer), u = counts(G), o = [];
  let bytes = 0;
  const add = (a,q) => { if (q.length) { o.push([a,q]); bytes += q.length; } };
  for (const [a,z,f,w] of G.plan ||= USED(G)) {
    if (f) {
      for (const [i,n] of f(u)) if (n) add(a+i*w,B.subarray(a+i*w,a+(i+n)*w));
    } else if (arena && G.c.memory?.budgetBytes && z >= 16384 && !(a & 3)) {
      // Cold component tables and text pools can have a small live tail
      // far beyond a large untouched span. Never infer dirtiness from the
      // last checkpoint: host writes and transitions back to zero matter.
      const words = new Uint32Array(B.buffer,a,Math.floor(z/4));
      for (let k=0;k<words.length;k+=1024) {
        const end = Math.min(k+1024,words.length);
        let last = end;
        while (last > k && !words[last-1]) last--;
        if (last > k) add(a+k*4,B.subarray(a+k*4,a+last*4));
      }
      if (z & 3) add(a+z-(z&3),B.subarray(a+z-(z&3),a+z));
    } else add(a,trim(B.subarray(a,a+z)));
  }
  // The blocks of lists that grow lie behind everything else. What a block holds now is enough.
  for (const d of Object.values(G.c.lists || {})) { const [a, many] = new Int32Array(G.mem.buffer,d.a,2); if (many) add(a,B.subarray(a,a+many*sizeOf(d.t))); }
  // So do the free blocks, which are tied together by their first word.
  if (G.c.lists) for (const first of new Int32Array(G.mem.buffer,G.c.listHome+8,32)) for (let at=first;at;at=new Int32Array(G.mem.buffer,at,1)[0]) add(at,B.subarray(at,at+4));
  if (!arena) {
    for (const row of o) row[1] = row[1].slice();
  } else {
    if (!arena.data || arena.data.length < bytes) {
      arena.data = new Uint8Array(Math.ceil(bytes/65536)*65536);
      arena.stats.allocations++;
      arena.stats.capacityBytes = arena.data.length;
    } else arena.stats.reuses++;
    let at = 0;
    for (const row of o) {
      const end = at + row[1].length;
      arena.data.set(row[1],at);
      row[1] = arena.data.subarray(at,end);
      at = end;
    }
    G.rewindStats = arena.stats;
  }
  return {u,o,bytes};
};
E.unshot = (G, s) => { const B = new Uint8Array(G.mem.buffer), n = counts(G), u = Object.fromEntries(Object.keys(n).map(k => [k, Math.max(n[k], s.u[k])])); for (const [a, z, f, w] of G.plan ||= USED(G)) if (!f) B.fill(0, a, a + z); else for (const [i, m] of f(u)) B.fill(0, a + i * w, a + (i + m) * w); for (const [a, q] of s.o) B.set(q, a); };

// what a running game asks of the machine it runs on. make(src, room) starts a game and gives back { c, mem, x }
E.keeper = function (H) { // H: { game(), make(room), swap(G), store, say(text) }
  const asked = []; let since = [], last = null; const inputs = 'mouse_x mouse_y mouse_sx mouse_sy mouse_down mouse_pressed mouse_released'.split(' ');
  const firstOf = G => { const B = new Uint8Array(G.mem.buffer), o = {}; for (const [n, d] of Object.entries(G.c.globals)) if (d.t !== 'text' && !d.lib || n.startsWith('world_')) o[n] = B.slice(d.a, d.a + sizeOf(d.t)); return o; };
  const grow = (G, bytes) => { const N = H.make(Math.min(65000, G.c.max * 4)); N.x.init(); const r = E.unpack(N, bytes); if (r.why) throw new Error('The world could not be made bigger: ' + r.why); arr(N, 'keys').set(arr(G, 'keys')); for (const n of [...inputs, 'screen_w', 'screen_h', 'pixel_mode']) { const a = G.c.globals[n], b = N.c.globals[n]; new Uint8Array(N.mem.buffer, b.a, sizeOf(b.t)).set(new Uint8Array(G.mem.buffer, a.a, sizeOf(a.t))); } N.first = G.first; N.quiet = false; H.swap(N); last = null; since = []; return N; };
  // Does this world need more room? G.stuck: it cannot be made bigger, so a full list only says so and the game goes on
  const said = (G, n) => G.c.globals[n] ? i32(G, n)[0] : 0, needs = G => G.c.max < 65000 && (said(G, 'full_said') || said(G, 'room_said') && !G.stuck);
  const bigger = (G, must, make) => { try { return make(); } catch (e) { if (must) throw e; G.stuck = true; return G; } };
  const told = G => { const h = G.hold; G.hold = null; for (const t of h || []) H.say(t); };
  const arena = {stats:{allocations:0,reuses:0,capacityBytes:0}}, pool = [];
  const K = {
    ask: (what, name) => { if (H.game()?.presenting) throw Error('Cannot '+what+' during presentation'); if (H.game()?.quiet) return; asked.push([what, name]); }, has: name => { try { return !E.peek(H.store.get(H.game().c.title, name)).why; } catch { return false; } },
    begin(G) { // the first moment. If the start alone makes more objects than fit, it starts again with more room
      G.hold = []; G.x.init(); while (needs(G)) { const N = bigger(G, said(G, 'full_said'), () => H.make(Math.min(65000, G.c.max * 4))); if (N === G) break; asked.length = 0; G = N; G.hold = []; G.x.init(); } told(G); G.first = firstOf(G); last = null; since = []; return G; },
    step(G) {
      if (!last || since.length >= 6) { last = E.shot(G,arena); since.length = 0; }
      const c = G.c, keys = arr(G,'keys');
      const slot = pool[since.length] ||= [new Int32Array(keys.length),inputs.map(n=>new Uint8Array(sizeOf(c.globals[n].t)))];
      slot[0].set(keys);
      inputs.forEach((n,i)=>slot[1][i].set(new Uint8Array(G.mem.buffer,c.globals[n].a,slot[1][i].length)));
      since.push(slot);
      const before = asked.length; G.hold = []; G.x.step(); G.hits = Math.max(G.hits || 0, c.globals.c_count ? i32(G, 'c_count')[0] : 0); const full = needs(G); if (!full) told(G);
      if (full) { // no room: go back a moment, make the world bigger, and do the moment again, until it fits
        const redo = since; let must = said(G, 'full_said'), done = false; G.hold = null; E.unshot(G, last); i32(G, 'full_said')[0] = 0;
        const then = E.pack(G, G.first);
        for (;;) {
          const N = bigger(G, must, () => grow(G, then)); if (N === G && done) break;
          G = N; asked.length = before; done = true;
          try { for (const [j, [k, m]] of redo.entries()) { G.quiet = j < redo.length - 1; G.hold = G.quiet ? null : []; arr(G, 'keys').set(k); inputs.forEach((n, i) => new Uint8Array(G.mem.buffer, G.c.globals[n].a, m[i].length).set(m[i])); G.x.step(); } } finally { G.quiet = false; }
          if (!needs(G)) break; must = said(G, 'full_said');
        }
        told(G); last = null; since = [];
      }
      else if (i32(G, 'ent_n')[0] > c.max * .75 && c.max < 65000) G = grow(G, E.pack(G, G.first));
      while (asked.length) { const [what, name] = asked.shift(); if (what === 'save') { try { H.store.put(G.c.title, name, E.pack(G, G.first)); } catch (e) { H.say(`"${name}" could not be saved: ${e.message}`); } } else { let b = null; try { b = H.store.get(G.c.title, name); } catch { } if (!b) { H.say(`There is no save called "${name}"`); continue; } const p = E.peek(b); if (p.why) { H.say(`The save "${name}" cannot be used: ${p.why}. The game goes on as it was`); continue; } let N = G; if (p.head.top > G.c.max || p.head.sig !== G.c.sig) { N = H.make(Math.min(65000, Math.max(G.c.max, p.head.max))); N.x.init(); N.first = firstOf(N); } const k = arr(G, 'keys').slice(), r = E.unpack(N, b); if (r.why) { H.say(`The save "${name}" cannot be used: ${r.why}. The game goes on as it was`); continue; } arr(N, 'keys').set(k); if (N !== G) { N.first ||= G.first; H.swap(N); G = N; } last = null; since = []; const w = E.fits(r); if (w) H.say(w); } }
      return G;
    },
  }; return K;
};
E.memoryStore = () => { const m = new Map(); return { put: (t, n, b) => m.set(t + '\n' + n, b.slice()), get: (t, n) => m.get(t + '\n' + n) || null, names: t => [...m.keys()].filter(k => k.startsWith(t + '\n')).map(k => k.slice(t.length + 1)) }; };
})(globalThis.EID ??= {});
