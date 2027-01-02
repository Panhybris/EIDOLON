// EIDOLON lexer + parser: source text -> syntax tree.
(function (E) {
'use strict';

class EidError extends Error {
  constructor(msg, tok, hint, details = {}) { super(msg);
    Object.assign(this, { code:'E1000', expected:null, actual:null, edits:[], related:[] }, details); this.line = tok?.line ?? 0; this.s = tok?.s ?? 0; this.e = tok?.e ?? this.s + 1; this.hint = hint; this.lib = tok?.lib; this.file = tok?.file; }
}
E.EidError = EidError;
E.diagnostic = (err, base = err.base || 0) => {
  const relative = ({s,e,...rest}) => ({...rest,s:s-base,e:e-base});
  return {code:err.code || 'E1000',message:err.message,line:err.line,file:err.file || err.lib || '',
    s:(err.s??base)-base,e:(err.e??base)-base,hint:err.hint,expected:err.expected,actual:err.actual,
    unit:err.unit,candidates:err.candidates,allowedEffects:err.allowedEffects,
    edits:(err.edits||[]).map(relative),related:(err.related||[]).map(relative)};
};

// ---------------------------------------------------------------- units
// Lengths are stored in pixels, times in seconds, angles in radians, everything else in SI.
// 1m = 16px unless the game says otherwise:  game "name" { metre 48 }
const UNITS = {
  px: ['len', 1], m: ['len', 16], cm: ['len', .16], mm: ['len', .016], km: ['len', 16000],
  s: ['time', 1], ms: ['time', .001], min: ['time', 60],
  deg: ['ang', Math.PI / 180], '°': ['ang', Math.PI / 180], rad: ['ang', 1],
  K: ['temp', 1], kg: ['mass', 1], g: ['mass', .001], t: ['mass', 1000], J: ['energy', 1], kJ: ['energy', 1e3], MJ: ['energy', 1e6], W: ['power', 1], kW: ['power', 1e3], N: ['force', 1], kN: ['force', 1e3],
  Pa: ['press', 1], kPa: ['press', 1e3], MPa: ['press', 1e6], GPa: ['press', 1e9], mol: ['mol', 1], mmol: ['mol', .001], L: ['litre', 1], mL: ['litre', .001],
  'kJ/mol': ['molar', 1e3], 'J/mol': ['molar', 1], 'kg/m3': ['dens', 1], 'kg/m³': ['dens', 1],
  hz: ['freq', 1], Hz: ['freq', 1], bpm: ['tempo', 1], x: ['times', 1], '%': ['frac', .01],
};
const OPS = ['?', '"""', '->', '=>', '..', '==', '!=', '<=', '>=', '+=', '-=', '*=', '/=', '<<', '>>', '+', '-', '*', '/', '%', '^', '<', '>', '=', '(', ')', '{', '}', '[', ']', ',', ':', '.', ';', '&', '|', '²', '³'];

const UNIT_RE = /^(kJ\/mol|J\/mol|kg\/m³|kg\/m3|kPa|MPa|GPa|mmol|px|cm|mm|km|ms|min|mol|deg|°C|°|rad|hz|Hz|bpm|kg|kJ|MJ|kW|kN|mL|Pa|m|s|x|K|g|J|W|N|L|t)(?![A-Za-z0-9_])/;
function lex(src, lib, file, base = 0) {
  const T = []; let i = 0, line = 1, sp = false;
  const n = src.length, idS = /[A-Za-z_\u0370-\u03ff]/, idC = /[A-Za-z0-9_\u0370-\u03ff]/;
  const push = (t, v, s, extra) => { T.push({ t, v, s: s + base, e: i + base, line, sp, lib, file, ...extra }); sp = false; };
  while (i < n) {
    const c = src[i], s = i;
    if (c === '\n') { i++; push('nl', '\n', s); line++; continue; }
    if (c === ' ' || c === '\t' || c === '\r') { i++; sp = true; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (src.startsWith('"""', i)) {
      const j = src.indexOf('"""', i + 3);
      if (j < 0) throw new EidError('This """ block is never closed', { line, s, e: s + 3, lib });
      const v = src.slice(i + 3, j), l0 = line; i = j + 3;
      T.push({ t: 'str', v, raw: true, s, e: i, line: l0, sp, lib }); sp = false;
      line += v.split('\n').length - 1; continue;
    }
    if (c === '"') {
      i++; while (i < n && src[i] !== '"' && src[i] !== '\n') i++;
      if (src[i] !== '"') throw new EidError('This text is missing its closing quote "', { line, s, e: i, lib });
      const v = src.slice(s + 1, i); i++; push('str', v, s); continue;
    }
    if (c === '#') {
      const m = /^#([0-9a-fA-F]{3,8})/.exec(src.slice(i, i + 9));
      if (!m || ![3, 4, 6, 8].includes(m[1].length)) throw new EidError('Colors look like #ff8800', { line, s, e: s + 1, lib });
      i += m[0].length; let h = m[1]; if (h.length < 6) h = [...h].map(x => x + x).join('');
      push('color', [0, 2, 4, 6].map(k => k < h.length ? parseInt(h.slice(k, k + 2), 16) / 255 : 1), s); continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || '') && src[i - 1] !== '.')) {
      const m = /^(\d+(\.\d+)?|\.\d+)(e[+-]?\d+)?/.exec(src.slice(i, i + 40));
      i += m[0].length; let v = +m[0], unit = null; const isInt = !/[.e]/.test(m[0]);
      const rest = src.slice(i, i + 10); let text;
      if (/^x\d/.test(rest)) { push('num', v, s, { isInt }); const q = i; i++; push('id', 'x', q); continue; }
      const u = UNIT_RE.exec(rest) || /^%(?!\s*[A-Za-z0-9_(])/.exec(rest);
      if (u) {
        i += u[0].length; const d = u[0] === '°C' ? ['temp', 1] : UNITS[u[0]]; v = u[0] === '°C' ? v + 273.15 : v * (d[0] === 'len' && u[0] !== 'px' ? d[1] / 16 * E.PPM : d[1]); unit = d[0];
        // 5m² is five square metres, not five metres squared. A lone "/m" is
        // still a division by a variable called m, so write 20N / 1m.
        const more = /^(?:[²³](?:\/s[²³]?(?![A-Za-z0-9_]))?|(?:\/(?:cm|mm|km|m|s)[²³])+)/.exec(src.slice(i, i + 16));
        if (more && E.units.parse(u[0] + more[0]) && (unit === 'len' || more[0][0] === '/') && !(unit === 'len' && /^\/s²/.test(more[0]))) {
          i += more[0].length; text = u[0] + more[0]; v = +m[0] * E.units.named(text).scale; unit = 'other';
        } else if (unit === 'len' || unit === 'ang') { const r = /^\/s(²|2|\^2)?(?![A-Za-z0-9_])/.exec(src.slice(i, i + 5)); if (r) { i += r[0].length; unit += r[1] ? '/s2' : '/s'; } }
      }
      push('num', v, s, { unit, text, isInt: isInt && !unit }); continue;
    }
    if (idS.test(c)) {
      while (i < n && idC.test(src[i])) i++;
      push('id', src.slice(s, i), s); continue;
    }
    const alt = { '≤': '<=', '≥': '>=', '≠': '!=', '×': '*', '·': '*', '→': '->', '÷': '/' }[c];
    if (alt) { i++; push('op', alt, s); continue; }
    if (c === '√') { i++; push('id', 'sqrt', s); continue; }
    const op = OPS.find(o => src.startsWith(o, i));
    if (!op) throw new EidError(`I don't know the character "${c}"`, { line, s, e: s + 1, lib }, c === '!' ? 'Write not instead of !, as in: if not ready' : c > '\x7f' ? 'Names use the letters a to z, digits and _. Other letters are fine inside "text"' : undefined);
    i += op.length; push('op', op, s);
  }
  T.push({ t: 'nl', v: '\n', s: n, e: n, line, lib }, { t: 'eof', v: 'end of file', s: n, e: n, line, lib });
  return T;
}
E.lex = lex;

const ENTITY = new Set(['object', 'character', 'creature', 'actor', 'thing']);
const COMMANDS = {
  // name: [positional parse mode, allowed options]
  circle: ['at', 'radius color glow angle size alpha fill'], box: ['at', 'size color glow angle round alpha fill outline'],
  ring: ['at', 'radius width color glow alpha arc angle'], glow: ['at', 'radius color strength alpha'],
  ngon: ['at', 'radius sides color glow angle alpha round'],
  line: ['fromto', 'width end color glow alpha'], limb: ['fromto', 'upper lower width end bend color glow alpha'],
  text: ['value', 'at size color glow alpha align font'], image: ['name', 'at frame color glow angle scale flip alpha size'],
  light: ['none', 'at radius color power angle cone flicker'],
};
const OPTWORDS = new Set('at radius color glow angle size alpha fill width arc sides end upper lower bend align font frame scale flip power cone flicker strength round outline to from over'.split(' '));

E.PPM = 16;
function parse(src, lib, file, base = 0, legacyWarnings) {
  const T = lex(src, lib, file, base); let p = 0, depth = 0;
  const peek = (k = 0) => { let q = p; if (depth) while (T[q].t === 'nl') q++; for (; k > 0; k--) { q++; if (depth) while (T[q].t === 'nl') q++; } return T[q]; };
  const next = () => { if (depth) while (T[p].t === 'nl') p++; return T[p++]; };
  const is = (v, k) => { const t = peek(k); return (t.t === 'op' || t.t === 'id') && t.v === v; };
  const eat = v => is(v) ? next() : null;
  const desc = t => t.t === 'nl' ? 'the end of the line' : t.t === 'eof' ? 'the end of the file' : `"${t.t === 'str' ? t.v.slice(0, 20) : src.slice(t.s - base, t.e - base)}"`;
  const fail = (m, t = peek(), h) => { throw new EidError(m, t, h); };
  const need = (v, why) => eat(v) || fail(`Expected "${v}"${why ? ' ' + why : ''}, but found ${desc(peek())}`);
  const ident = what => { const t = next(); if (t.t !== 'id') fail(`Expected ${what || 'a name'}, but found ${desc(t)}`, t); return t.v; };
  const nls = () => { while (T[p].t === 'nl' || (T[p].t === 'op' && T[p].v === ';')) p++; };
  const endStmt = () => { const t = peek(); if (t.t === 'nl' || is(';')) { nls(); return; } if (is('}') || t.t === 'eof' || ((t.t === 'id' || t.t === 'str') && t.sp)) return; fail(`I didn't expect ${desc(t)} here`, t); };
  const N = (k, tok, o) => ({ k, line: tok.line, s: tok.s, e: tok.e, lib, file, ...o });
  const paren = f => { need('('); depth++; const r = f(); need(')'); depth--; return r; };

  // ------------------------------------------------------------ expressions
  function expr() {
    if (is('if')) { const t = next(), c = expr(); need('then', 'in this inline if'); const a = expr(); need('else', 'in this inline if'); return N('cond', t, { c, a, b: expr() }); }
    return or();
  }
  function or() { let a = and(); while (is('or')) { const t = next(); a = N('logic', t, { op: 'or', a, b: and() }); } return a; }
  function and() { let a = not(); while (is('and')) { const t = next(); a = N('logic', t, { op: 'and', a, b: not() }); } return a; }
  function not() { if (is('not')) { const t = next(); return N('not', t, { a: not() }); } return cmp(); }
  function cmp() {
    const comparison = () => is('within') || (peek().t === 'op' && ['==','!=','<','>','<=','>='].includes(peek().v));
    const first = peek();
    let a = add(), count = 0;
    while (comparison()) {
      const t = next(), prev = a, b = add();
      if (++count === 2) {
        const edits = [];
        // Never duplicate a call, change its order or discard a comment.
        if (!comparison() && prev.k === 'bin' && ['<','<=','>','>='].includes(prev.op) &&
            ['<','<=','>','>='].includes(t.v) && prev.b.k === 'id' &&
            [prev.a,b].every(v => v.k === 'num' || v.k === 'id') && first.line === T[p-1].line) {
          const s = first.s, e = T[p-1].e;
          const left = src.slice(s-base,t.s-base).trimEnd(), right = src.slice(t.s-base,e-base);
          edits.push({s,e,text:'('+left+' and '+prev.b.n+' '+right+')'});
        }
        const hint = edits.length ? 'Use '+edits[0].text :
          'Evaluate operands once in order, bind the middle value to a local, then join the comparisons with and.';
        const err = new EidError('Chained comparisons are ambiguous',t,hint,{code:'E1002',edits});
        if (!legacyWarnings) throw err;
        legacyWarnings.push(E.diagnostic(err,base));
      }
      a = t.v === 'within' ? N('within', t, { a, r:b, of:eat('of') ? add() : null }) : N('bin', t, {op:t.v,a,b});
    }
    return a;
  }
  function add() { let a = mul(); while (is('+') || is('-') || is('|') || is('&') || is('<<') || is('>>')) { const t = next(); a = N('bin', t, { op: t.v, a, b: mul() }); } return a; }
  function mul() { let a = unary(); while (is('*') || is('/') || is('%')) { const t = next(); a = N('bin', t, { op: t.v, a, b: unary() }); } return a; }
  function unary() { if (is('-')) { const t = next(); const a = unary(); return a.k === 'num' ? { ...a, v: -a.v, s: t.s, neg: true } : N('neg', t, { a }); } return pow(); }
  function pow() { let a = post(); if (is('^')) { const t = next(); return N('call', t, { f: 'pow', args: [a, unary()] }); } return a; }
  function post() {
    let a = atom();
    for (;;) {
      const t = peek();
      if (is('.')) { next(); const n = ident('a property name'); if (is('(') && !peek().sp) a = N('method', t, { o: a, f: n, args: args() }); else a = N('get', t, { o: a, n, e: T[p - 1].e }); a.s = a.o.s; }
      else if (is('[') && !t.sp) { next(); depth++; const i = expr(); need(']'); depth--; a = N('index', t, { o: a, i }); }
      else if (is('²')) { next(); a = N('call', t, { f: 'sq', args: [a] }); }
      else if (is('³')) { next(); a = N('call', t, { f: 'cube', args: [a] }); }
      else return a;
    }
  }
  function args() {
    return paren(()=>{
      const r=[];
      while(!is(')')){
        const label=peek().t==='id' && is(':',1) ? next() : null;
        if(label) next();
        const value=expr();
        if(label)value.label=label;
        r.push(value);
        if(!eat(','))break;
      }
      return r;
    });
  }
  function interp(t) {
    // \n \t \{ \} mean a line break, a tab and the brackets themselves. Any other backslash stays,
    // and a path like C:\new keeps all of them.
    const plain = v => t.raw || legacyWarnings || /^([A-Za-z]:\\|\\\\)/.test(t.v) ? v : v.replace(/\\([nt{}])/g, (_, c) => c === 'n' ? '\n' : c === 't' ? '\t' : c);
    if (t.raw || !t.v.includes('{')) return N('str', t, { v: plain(t.v) });
    const parts = []; const re = plain('\\{') === '{' ? /\\[{}]|\{([^}:]+)(?::(\d))?\}/g : /\{([^}:]+)(?::(\d))?\}/g; let m, last = 0;
    while ((m = re.exec(t.v))) {
      if (m[1] === undefined) continue;
      if (m.index > last) parts.push({ v: plain(t.v.slice(last, m.index)) });
      let sub; try { sub = parse(`__x = ${m[1]}`, lib, file, 0, legacyWarnings); } catch (e) { if(e.code==="E1002") throw new EidError(e.message,t,e.hint,{code:e.code}); fail(`The part {${m[1]}} inside this text isn't right: ${e.message}`, t, e.hint); }
      const fix = o => { if (o && typeof o === 'object') { if (Array.isArray(o)) o.forEach(fix); else { if ('line' in o) { o.line = t.line; o.s = t.s; o.e = t.e; } Object.values(o).forEach(fix); } } };
      const x = sub[0].e2 ?? sub[0].v; fix(x);
      parts.push({ x, d: m[2] === undefined ? -1 : +m[2] }); last = re.lastIndex;
    }
    if (last < t.v.length) parts.push({ v: plain(t.v.slice(last)) });
    return N('interp', t, { parts });
  }
  let words = null, noBrace = false;
  function filmCall(t, spec) {
    const {full,fields,defaults,required}=spec;
    const values=Array(fields.length);
    let position=0,named=false;
    paren(()=>{
      while(!is(')')){
        const token=peek();
        let index;
        if(token.t==='id'&&is(':',1)){
          named=true;next();next();index=fields.indexOf(token.v);
          if(index<0) fail('Unknown option "'+token.v+'" for '+t.v,token,'Use '+fields.join(', '));
        }else{
          if(named)fail('Put unnamed values before the named options',token);
          index=position++;
          if(index>=fields.length)fail(t.v+' takes at most '+fields.length+' values',token);
        }
        if(values[index])fail('Repeated '+fields[index]+' in '+t.v,token);
        let value=expr();
        if(value.k==='color'&&/hex$/i.test(fields[index])){
          if(value.v[3]!==1)fail('Use an opaque color here',token);
          value=N('str',token,{v:value.v.slice(0,3).map(c=>Math.round(c*255).toString(16).padStart(2,'0')).join('')});
        }
        values[index]=value;
        if(!eat(','))break;
      }
    });
    for(let i=0;i<fields.length;i++)if(!values[i]){
      if(i<required)fail(t.v+' needs '+fields[i],t,t.v+'('+fields.join(', ')+')');
      const v=defaults[i-required];
      values[i]=typeof v==='string'?N('str',t,{v}):typeof v==='boolean'?N('bool',t,{v}):N('num',t,{v,isInt:Number.isInteger(v)});
    }
    return N('call',t,{f:full,args:values});
  }
  function atom() {
    const t = next();
    if (t.t==='op' && t.v==='?') return N('hole',t);
    if (t.t === 'num') return N('num', t, { v: t.v, unit: t.unit, text: t.text, isInt: t.isInt });
    if (t.t === 'color') return N('color', t, { v: t.v });
    if (t.t === 'str') return interp(t);
    if (t.t === 'op' && t.v === '(') {
      depth++; const a = [expr()]; while (eat(',')) a.push(expr()); need(')', 'to close this bracket'); depth--;
      return a.length === 1 ? a[0] : N('tuple', t, { a, e: T[p - 1].e });
    }
    if (t.t === 'id') {
      if (t.v === 'true' || t.v === 'false') return N('bool', t, { v: t.v === 'true' });
      if (t.v === 'spawn') return spawn(t);
      if (t.v === 'match') return matchExpr(t);
      if (words && words[t.v] && is('(')) return filmCall(t,words[t.v]);
      if (is('(') && !peek().sp) {
        const c = N('call', t, { f: t.v, args: args() });
        // A misspelt film word is compared with the film words first.
        if (words) Object.defineProperty(c, 'film', { value: words });
        return c;
      }
      if (!noBrace && is('{') && (is('}', 1) || (peek(1).t === 'id' && peek(2).t === 'op' && peek(2).v === ':'))) {
        next(); const sd = depth; depth = 0; nls(); const fields = [];
        while (!is('}')) {
          if (peek().t === 'eof') fail('This struct literal is missing its closing }');
          const ft = peek(), fn = ident('a field name'); need(':');
          fields.push({ n: fn, v: expr(), t: ft });
          if (!eat(',')) endStmt();
          nls();
        }
        next(); depth = sd;
        return N('struct_lit', t, { n: t.v, fields });
      }
      return N('id', t, { n: t.v });
    }
    const extraHint = t.v === '&' ? "Use 'and' instead of '&&'" : t.v === '|' ? "Use 'or' instead of '||'" : undefined;
    fail(`Expected a value, but found ${desc(t)}`, t, extraHint);
  }
  function spawn(t) {
    const kt = peek(), kind = ident('what to spawn'); let at = null, atTok = null, w = null;
    if (is('at')) { next(); atTok = peek(); at = expr(); }
    if (is('{') || (is('with') && next())) w = withBlock();
    return N('spawn', t, { kind, kt, at, atS: atTok?.s, atE: at ? T[p - 1].e : 0, w });
  }
  function withBlock() {
    need('{'); nls(); const r = [];
    while (!is('}')) { const t = peek(), n = ident('a property'); need('='); r.push({ n, v: expr(), t }); if (!eat(',')) endStmt(); nls(); }
    next(); return r;
  }
  function matchExpr(t) {
    const prev = noBrace; noBrace = true;
    const val = expr();
    noBrace = prev;
    need('{'); const sd = depth; depth = 0; nls(); const arms = [];
    while (!is('}')) {
      if (peek().t === 'eof') fail('This match block is missing its closing }');
      const pt = peek(); let pat;
      if (pt.t === 'id' && pt.v === '_') { next(); pat = { wild: true, t: pt }; }
      else {
        const a = ident('a variant or enum name');
        if (eat('.')) pat = { enumName: a, variant: ident('a variant name'), t: pt };
        else pat = { variant: a, t: pt };
      }
      need('=>', 'after this match pattern');
      const bodyNode = is('{') ? { blk: block() } : { expr: expr() };
      arms.push({ pat, ...bodyNode, t: pt });
      if (!eat(',')) endStmt();
      nls();
    }
    next(); depth = sd;
    return N('match', t, { v: val, arms });
  }
  function range() { const a = add(); if (eat('..')) return { a, b: add() }; return { a }; }
  const typeName = () => { const n = ident('a type'); return n; };
  // A unit can stand where a type stands: let h: m = 2, fn fall(h: m) -> s.
  // The compiler takes it back if the program has an object with that name.
  function quantityType(o) {
    const t = peek(); let n = ident('a type');
    if (E.units.parse(n)) {
      const powers = () => { if (is('²') || is('³')) n += next().v; else if (is('^')) { next(); n += '^' + next().v; } };
      powers();
      while (is('/') || is('*')) { n += next().v; n += ident('a unit'); powers(); }
      if (!E.units.parse(n)) fail(`I don't know the unit "${n}"`, t, 'Units look like m, kg, m/s, N, J or kg/m³');
      if (o) { o.u = n; o.was = t.v; } return 'num';
    }
    return n;
  }

  // ------------------------------------------------------------ statements
  function block() { need('{'); const sd = depth; depth = 0; nls(); const r = []; while (!is('}')) { if (peek().t === 'eof') fail('This block is missing its closing }'); r.push(stmt()); endStmt(); nls(); } next(); depth = sd; return r; }
  function easing() {
    const t = peek(); if (t.t !== 'id') return 'smooth';
    if (/^(linear|smooth|ease\w*|bounce|elastic|back|snap)$/.test(t.v)) { next(); let n = t.v.replace(/^ease_?/, '').toLowerCase(); if (n === '') { n = 'smooth'; if (is('in') || is('out')) { n = next().v; if (n === 'in' && eat('out')) n = 'inout'; } }      // "ease in out" and "ease_in_out" say the same
      n = n.replace('_', ''); if ((n === 'in' || n === 'out') && peek().t === 'id' && /^(bounce|elastic|back)$/.test(peek().v)) n = next().v; return n; }
    return 'smooth';
  }
  function command(t) {
    const [mode, allowed] = COMMANDS[t.v], o = {}, ok = allowed.split(' '); let a = null;
    if (mode === 'at' && eat('at')) o.at = expr();
    else if (mode === 'fromto') { eat('from'); o.from = expr(); need('to', `in "${t.v}"`); o.to = expr(); }
    else if (mode === 'value') a = expr();
    else if (mode === 'name') a = ident('a sprite name');
    while (peek().t === 'id' && !is('x')) {
      const ot = peek(), n = ot.v; if (!ok.includes(n)) fail(`"${t.v}" has no option "${n}"`, ot, `It understands: ${ok.join(', ')}`);
      next(); if (n === 'size' && t.v !== 'text') { const w = add(); o.size = [w, eat('x') ? add() : w]; }
      else if (n === 'fill') { o.fill = ident('a paint name'); o.fillTok = T[p - 1]; }
      else if (n === 'align' || n === 'font') o[n] = ident();
      else if (n === 'flicker' && (peek().t !== 'num')) o.flicker = N('num', ot, { v: .15 });
      else o[n] = n === 'at' ? expr() : add();
    }
    return N('draw', t, { cmd: t.v, a, o });
  }
  function relation() { // place A on B | left of B | at (x,y)
    const t = peek(); const r = {};
    if (eat('at')) { const q = peek(); r.at = expr(); r.atS = q.s; r.atE = T[p - 1].e; }
    else if (['on', 'under', 'above', 'inside'].includes(t.v)) { r.rel = next().v; r.of = post(); }
    else if (['left', 'right', 'beside'].includes(t.v)) { r.rel = next().v; if (r.rel === 'beside') r.rel = 'right'; eat('of'); r.of = post(); }
    else fail('Say where to put it: at (x, y), on, under, above, left of, right of', t);
    for (;;) { if (eat('gap')) r.gap = add(); else if (eat('shift')) r.shift = add(); else if (eat('keep')) r.keep = true; else break; }
    return r;
  }
  function stmt() {
    const t = peek();
    if (t.t === 'id') {
      const n1 = peek(1), assignish = n1.t === 'op' && ['=', '.', '+=', '-=', '*=', '/=', '->', '['].includes(n1.v) && !(n1.v === '[' && n1.sp);
      if (!assignish) switch (t.v) {
        case 'let': { next(); const n = ident(), o = {}; const ty = eat(':') ? quantityType(o) : null; need('='); return N('let', t, { n, ty, ...o, v: expr() }); }
        case 'if': { next(); const prev = noBrace; noBrace = true; const c = or(); noBrace = prev; if (is('then')) fail('Use { } for an if statement', peek()); const a = block(); let b = null; const q = p; nls(); if (eat('else')) b = is('if') ? [stmt()] : block(); else p = q; return N('if', t, { c, a, b }); }
        case 'match': { next(); return matchExpr(t); }
        case 'while': { next(); const prev = noBrace; noBrace = true; const c = expr(); noBrace = prev; return N('while', t, { c, b: block() }); }
        case 'together': { next(); if (!is('for')) fail('Write: together for ...', peek()); return N('together', t, { x: stmt() }); }
        case 'loop': next(); return N('while', t, { c: N('bool', t, { v: true }), b: block() });
        case 'repeat': { next(); const n = expr(); return N('for', t, { n: '_i', a: N('num', t, { v: 0, isInt: true }), z: n, b: block() }); }
        case 'for': {
          next(); const n = ident(); if (!eat('in')) fail('Write: for name in ...');
          const q = p; const a = add();
          if (eat('..')) { const z = add(); const by = eat('by') ? add() : null; return N('for', t, { n, a, z, by, b: block() }); }
          p = q; const kt = peek(), kind = ident('an object type, or a range like 0..10');
          const within = eat('within') ? add() : null, of = within && eat('of') ? add() : null, where = eat('where') ? expr() : null;
          return N('each', t, { n, kind, kt, within, of, where, b: block() });
        }
        case 'break': next(); return N('break', t); case 'continue': next(); return N('continue', t);
        case 'return': next(); return N('return', t, { v: peek().t === 'nl' || is('}') || is(';') ? null : expr() });
        case 'wait': { next(); if (eat('until')) return N('until', t, { c: expr() }); if (peek().t === 'nl') return N('wait', t, { d: N('num', t, { v: 0 }) }); return N('wait', t, { d: time(expr()) }); }
        case 'parallel': next(); return N('parallel', t, { b: block() });
        case 'background': next(); return N('background', t, { b: block() });
        case 'spring': { next(); const l = post(); need('to'); const to = add(); let st = null, da = null; for (;;) { if (eat('stiffness')) st = add(); else if (eat('damping')) da = add(); else break; } return N('spring', t, { l, to, st, da }); }
        case 'destroy': next(); return N('destroy', t, { a: peek().t === 'nl' || is('}') || is(';') ? N('id', t, { n: 'self' }) : expr() });
        case 'emit': { next(); const nt = peek(), n = ident('a particle name'), o = {}; for (;;) { const q = peek(); if (['count', 'at', 'toward', 'spread', 'color', 'speed', 'angle', 'along'].includes(q.v) && q.t === 'id') { next(); o[q.v] = q.v === 'at' ? expr() : add(); } else break; } return N('emit', t, { n, nt, o }); }
        case 'play': { next(); const nt = peek(), n = ident('a sound, music or animation name'), o = {}; for (;;) { const q = peek(); if (q.t === 'id' && ['volume', 'pitch'].includes(q.v)) { next(); o[q.v] = add(); } else break; } return N('play', t, { n, nt, o }); }
        case 'stop': next(); need('music'); return N('stopmusic', t);
        case 'shake': next(); return N('shake', t, { a: expr() });
        case 'restart': next(); return N('restart', t);
        case 'save': case 'load': if (!assignish && !(n1.t === 'op' && n1.v === '(' && !n1.sp) && (n1.t === 'str' || n1.t === 'id')) { next(); return N(t.v, t, { a: expr() }); } break;
        case 'assert': if (!(n1.v === '(' && !n1.sp)) { next(); return N('assert', t, { a: expr() }); } break;
        case 'log': next(); return N('log', t, { a: expr() });
        case 'pin': case 'rope': { next(); const a = post(); need('to'); const b = post(); let at = null, len = null; for (;;) { if (eat('at')) at = expr(); else if (eat('length')) len = add(); else break; } return N('joint', t, { type: t.v, a, b, at, len }); }
        case 'arch': case 'wall': { next(); const kt = peek(), kind = ident('what to build it from'); need('at'); const o = { at: expr() }; for (;;) { const q = peek(); if (t.v === 'arch' && ['span', 'thick', 'stones', 'mortar'].includes(q.v) || t.v === 'wall' && q.v === 'mortar') { next(); o[q.v] = add(); } else if (t.v === 'wall' && q.v === 'size') { next(); const w = add(); need('x'); o.size = [w, add()]; } else if (t.v === 'arch' && q.v === 'pointed') { next(); o.pointed = true; } else break; } return N('build', t, { what: t.v, kind, kt, o }); }
        case 'mortar': { next(); const kt = peek(), kind = ident('which stones to join'); need('strength'); return N('build', t, { what: 'mortar', kind, kt, o: { mortar: add() } }); }
        case 'weld': { next(); const a = post(); need('to'); const b = post(); need('strength'); return N('do', t, { v: N('call', t, { f: 'weld', args: [a, b, add()] }) }); }
        case 'place': { next(); const kt = peek(), kind = ident('what to place'); const as = eat('as') ? ident() : null; const r = relation(); const w = is('{') || (is('with') && next()) ? withBlock() : null; return N('place', t, { kind, kt, as, r, w }); }
        case 'scatter': { next(); const n = add(), kt = peek(), kind = ident('what to scatter'); need('across'); const r = range(); if (!r.b) fail('Write: across 0..800'); const o = {}; for (;;) { if (is('on')) { next(); need('ground'); o.ground = true; } else if (eat('y')) { const q = range(); o.y = q; } else if (eat('spacing')) o.spacing = add(); else break; } const w = is('{') ? withBlock() : null; return N('scatter', t, { n, kind, kt, r, o, w }); }
      }
      if (!assignish && COMMANDS[t.v] && !(is('(', 1) && !peek(1).sp)) { next(); return command(t); }
    }
    const l = post(), o = peek();
    if (o.t === 'op' && ['=', '+=', '-=', '*=', '/='].includes(o.v)) { next(); const v = expr(); return N('set', o, { l, op: o.v, v, end:T[p-1].e }); }
    if (is('->')) { next(); return tween(t, l, null); }
    if ((l.k === 'id' || l.k === 'get') && (o.t === 'num' || o.t === 'color' || (o.t === 'id' && o.v === 'from') || is('-'))) { eat('from'); const from = add(); need('->', 'in this animation, like: x 0 -> 100 over 2s'); return tween(t, l, from); }
    if (l.k === 'call' || l.k === 'method' || l.k === 'spawn') return N('do', t, { v: l });
    fail(`This line doesn't do anything. I don't know the command ${desc(t)}`, t, l.k === 'id' && o.t !== 'nl' ? `If "${t.v}" is a function, write ${t.v}(...)` : undefined);
  }
  const time = x => { if (x.k === 'num' && x.unit && x.unit !== 'time') fail(`This needs a time like 0.5s, not a ${{ len: 'distance', ang: 'angle' }[x.unit] || 'different unit'}`, x); return x; };
  function tween(t, l, from) { const to = add(); need('over', 'and a time, like: over 2s'); const d = time(add()); return N('tween', t, { l, from, to, d, ease: easing() }); }

  // ------------------------------------------------------------ declarations
  function fnDecl(t, foreign = false) {
    const nt = peek(), n = ident('a function name');
    let generic;
    if (!foreign && eat('<')) {
      generic=ident('a type parameter');
      if (!/^[A-Z][A-Za-z0-9_]*$/.test(generic)) fail('Use a capitalized type parameter',nt);
      need('>');
    }
    const parameterType=q=>foreign || generic && is(generic) ? typeName() : quantityType(q);
    need('('); depth++; const ps = [];
    while (!is(')')) {
      const pn = ident('a parameter name'), q = {}, ty = eat(':') ? parameterType(q) : null;
      let bounds = null;
      if (eat('[')) {
        if (foreign || ty !== 'int') fail('Only EIDOLON int parameters accept a range');
        const bound = () => {
          const sign = eat('-') ? -1 : 1, token = next();
          if (token.t !== 'num' || !token.isInt || Math.abs(token.v) >= 1e9) fail('Use a whole number under one billion', token);
          return sign * token.v;
        };
        const lo = bound(); need('..'); const hi = bound(); need(']');
        if (hi <= lo) fail('An integer range needs a larger upper limit', nt);
        bounds = [lo, hi];
      }
      if (ps.some(p => p.n === pn)) fail('Repeated parameter "' + pn + '"', nt);
      if (!foreign && eat('=')) {
        const value=expr();
        if (!['num','bool','str','color'].includes(value.k) && !(value.k==='neg' && value.a.k==='num'))
          fail('Use a literal default value',value);
        q.defaultValue=value;
      } else if (ps.at(-1)?.defaultValue) fail('Parameters after a default also need a default',nt);
      ps.push({ n: pn, ty, bounds, ...q });
      if (!eat(',')) break;
    }
    need(')'); depth--; const arrow = eat('->'), resultToken = arrow && peek();
    const rq = {}, ret = arrow ? parameterType(rq) : null;
    if(resultToken)resultToken.e=T[p-1].e;
    if (generic) {
      if (!ps.some(p=>p.ty===generic)) fail('A type parameter must appear in an argument',nt);
      if (ps.some(p=>!p.ty)) fail('Give every generic parameter a type',nt);
      rq.generic=generic;
    }
    if (foreign === true) return N('blood', t, { n, ps, ret, nt });
    if (foreign) {
      const symbol = eat('from') ? ident('the exported function name') : n;
      return N('external', t, { n, ps, ret, nt, provider: foreign, symbol });
    }
    const pure=!!eat('pure');
    let needs = null;
    if (eat('needs')) {
      needs = [];
      need('{'); nls();
      while (!is('}')) {
        const service = ident('a service name');
        if (needs.includes(service)) fail('Repeated service "' + service + '"', T[p - 1]);
        needs.push(service);
        if (!eat(',')) break;
        nls();
      }
      nls(); need('}');
    }
    let budget = null;
    if (eat('budget')) {
      const size = next();
      if (size.t !== 'num' || !size.isInt || size.v < 0 || size.v > 2147483647)
        fail('A loop budget needs a nonnegative 32-bit integer', size);
      budget = size.v;
    }
    return N('fn', t, { n, ps, ret, resultToken, ...rq, pure, needs, budget, b: block(), close:T[p-1], src: null, nt });
  }
  function handler(t) { // shared by object bodies and top level; returns node or null
    switch (t.v) {
      case 'when': next(); return N('when', t, { c: expr(), b: block() });
      case 'while': next(); return N('always', t, { c: expr(), b: block() });
      case 'always': next(); return N('always', t, { b: block() });
      case 'every': { next(); const d = time(add()); return N('every', t, { d, b: block() }); }
      case 'draw': next(); return N('drawblock', t, { b: block() });
      case 'keep': { next(); const l = post(); need('='); return N('keep', t, { l, v: expr() }); }
      case 'fn': next(); return fnDecl(t);
      case 'animation': if (peek(1).t !== 'id') return null; { next(); const nt = peek(), n = ident('a name for this animation'); return N('fn', t, { n, nt, ps: [], ret: null, b: block() }); }
      case 'on': {
        next(); const e = ident('an event: start, hit, press, release, click, destroy, break');
        if (e === 'hit') { let kind = null, as = 'other', kt = peek(); if (peek().t === 'id' && !is('as')) kind = ident(); if (eat('as')) as = ident(); return N('on', t, { ev: 'hit', kind, kt, as, b: block() }); }
        if (e === 'press' || e === 'release') { const keys = [ident('a key name')]; while (eat(',') || eat('or')) keys.push(ident('a key name')); return N('on', t, { ev: e, keys, b: block() }); }
        if (['start', 'click', 'destroy', 'break'].includes(e)) return N('on', t, { ev: e, b: block() });
        const evHint = e === 'update' ? "Use 'always { ... }' for per-frame loops" : 'Events: start, hit, press, release, click, destroy, break';
        fail(`There is no event called "${e}"`, t, evHint);
      }
    }
    if (t.v === 'at' && peek(1).t === 'num') { next(); const d = time(add()); return N('at', t, { d, b: block() }); }
    return null;
  }
  function kindBody(t, n, extra) {
    need('{'); nls(); const it = [];
    while (!is('}')) {
      const q = peek(); if (q.t !== 'id') fail(`Expected a property or behaviour, but found ${desc(q)}`, q);
      const sized = () => { const w = add(); return [w, eat('x') ? add() : w]; };
      const h = !(is('=', 1)) && handler(q);
      if (h) it.push(h);
      else if (q.v === 'shape' || (['box', 'circle', 'capsule', 'ngon', 'poly'].includes(q.v) && (['num', 'id'].includes(peek(1).t) || peek(1).v === '('))) { // "box 8 x 8" says the same as "shape box 8 x 8"
        if (q.v === 'shape') next(); const s = ident('box, circle, capsule, ngon or poly'), o = { s };
        if (s === 'box' || s === 'capsule') o.size = sized(); else if (s === 'circle') o.r = add(); else if (s === 'ngon') { o.r = add(); need('sides'); o.n = add(); } else if (s === 'poly') { o.pts = []; while (is('(')) o.pts.push(atom()); if (o.pts.length < 3 || o.pts.length > 8) fail('A poly needs 3 to 8 corners, like: shape poly (0, -10) (10, 10) (-10, 10)', q); }
        else if (s !== 'none') fail(`There is no shape called "${s}"`, q, 'Shapes: box, circle, capsule, ngon, poly');
        it.push(N('shape', q, o));
      }
      else if (q.v === 'size') { next(); it.push(N('shape', q, { s: 'none', size: sized() })); }
      else if (q.v === 'sprite') { next(); const nt = peek(); it.push(N('sprite', q, { n: ident('a sprite name'), nt })); }
      else if (q.v === 'fill') { next(); const nt = peek(); it.push(N('fill', q, { n: ident('a paint name'), nt })); }
      else if (q.v === 'material') { next(); const nt = peek(); it.push(N('material', q, { n: ident('a material'), nt })); }
      else if (q.v === 'holds') { next(); const st = peek(); const f = substance(); it.push(N('holds', q, { f, ft: st, v: add() })); }
      else if (q.v === 'light') { next(); it.push(N('kindlight', q, { d: command(q) })); }
      else if (q.v === 'control') { next(); const m = ident('platformer or topdown'), o = {}; while (peek().t === 'id') { const k = ident(); o[k] = add(); } it.push(N('control', q, { m, o })); }
      else if (q.v === 'chain') { next(); const o = {}; const cn = peek().t === 'id' && !['links', 'at'].includes(peek().v) ? ident() : null; while (peek().t === 'id') { const kt = peek(), k = ident(); if (!['links', 'length', 'at', 'width', 'end', 'color', 'weight', 'drag', 'tip', 'glow', 'wave', 'stiff', 'behind'].includes(k)) fail(`"chain" has no option "${k}"`, kt); o[k] = k === 'at' ? expr() : k === 'behind' ? true : add(); } it.push(N('chain', q, { cn, o })); }
      else if (['fixed', 'upright', 'sensor', 'floating', 'ghost', 'water', 'oneway', 'solid', 'shadow', 'shadowless', 'bullet', 'unlit'].includes(q.v) && !(['num', 'str', 'color'].includes(peek(1).t) || ['=', '(', '-', ':', 'true', 'false', 'if'].includes(peek(1).v))) { next(); it.push(N('flag', q, { n: q.v })); }
      else {
        const pn = ident(); const ty = eat(':') ? typeName() : null; eat('=');
        if (peek().t === 'nl') fail(`Give "${pn}" a starting value, like: ${pn} 100`, q);
        it.push(N('prop', q, { n: pn, ty, v: expr() }));
      }
      endStmt(); nls();
    }
    next(); return N('kind', t, { n, it, ...extra });
  }
  // chemical formulas are read straight from the text, so Ca(OH)2 and 2H2O look like they do on paper
  function substance() { const t = peek(); if (t.t === 'str') { next(); return t.v; } let s = ident('a substance, like NaOH'); return s; }
  function reaction(t) {
    const nt = peek(), n = ident('a name for this reaction'); need('{'); nls(); const a = peek().s - base; let e = src.indexOf('\n', a); if (e < 0) e = src.length; const cut = src.slice(a, e).search(/\s(rate|barrier|releases)\b|\/\/|\}/); if (cut >= 0) e = a + cut;
    const eq = src.slice(a, e), eqt = { ...peek(), s: a + base, e: a + base + eq.trimEnd().length }; while (peek().t !== 'eof' && T[p].s - base < e && T[p].t !== 'nl') p++;
    const [l, r, x] = eq.split(/->|→/); if (r === undefined || x !== undefined) fail('Write a reaction like: 2 H2 + O2 -> 2 H2O', eqt);
    const side = s => s.split(/\s\+\s/).map(q => { const m = /^\s*(\d+(?:\.\d+)?)?\s*([A-Z][A-Za-z0-9()]*?)(?:\((aq|s|l|g)\))?\s*$/.exec(q); if (!m) fail(`I can't read "${q.trim()}" as a substance`, eqt, 'Write formulas like H2O, NaOH or Ca(OH)2, with " + " between them'); return { c: +(m[1] || 1), f: m[2], ph: m[3] }; });
    const o = { n, nt, l: side(l), r: side(r), eqt, set: [] }; nls(); while (!is('}')) { const q = peek(), k = ident('rate, barrier or releases'); if (!['rate', 'barrier', 'releases'].includes(k)) fail(`A reaction has no setting "${k}"`, q, 'It has: rate, barrier, releases'); o.set.push({ n: k, v: add(), t: q }); endStmt(); nls(); } next(); return N('reaction', t, o);
  }
  function settings() { need('{'); nls(); const r = []; while (!is('}')) { const q = peek(), n = ident('a setting'); let v = null; if (peek().t !== 'nl' && !is('}') && !is(';')) { v = add(); if (eat('x')) v = [v, add()]; else if (eat('->')) v = { from: v, to: add() }; else if (eat('..')) v = { a: v, b: add() }; } r.push({ n, v, t: q }); endStmt(); nls(); } next(); return r; }

  function filmBlock(t){
    next();
    const title=peek().t==='str'?next().v:'';
    const duration=peek();
    if(duration.t!=='num'||duration.unit&&duration.unit!=='time'||!(duration.v>0))
      fail('Give the duration in seconds, like '+t.v+' "First light" 3s { ... }',duration);
    next();
    function integer(what,max){
      const token=peek();
      if(token.t!=='num'||!token.isInt||token.v<1||token.v>max)
        fail('Use a whole '+what+' between 1 and '+max,token);
      next();return token.v;
    }
    const movie=t.v==='film';
    let width=1920,height=1080,fps=60;
    if(eat('at')){ fps=integer('frame rate',movie?240:120);eat('fps'); }
    if(eat('size')){
      width=integer('width',8192);need('x');height=integer('height',8192);
      if(width%2||height%2)fail('Use even film dimensions',t);
    }
    const frames=duration.v*fps;
    if(!Number.isFinite(frames)||frames<1||Math.abs(frames-Math.round(frames))>1e-6||
       (movie?frames>1000000:duration.v>86400))fail('Choose a duration that fits a whole number of frames within the film limit',duration);
    const values=[width,height,fps,movie?Math.round(frames):duration.v];
    const init=N('call',t,{f:movie?'studio_begin':'film_begin',
      args:values.map(v=>N('num',t,{v,isInt:Number.isInteger(v)}))});
    words=E.filmWords[t.v];
    const body=block();
    words=null;
    if(title)out.push(N('game',t,{title,o:[]}));
    out.push(N('on',t,{ev:'start',b:[N('do',t,{v:init}),...body]}));
  }
  // photo "Name" { ... }: one picture and its edits. It has no length, so nothing stands before the brace.
  function photoBlock(t){
    next();
    const title=peek().t==='str'?next().v:'';
    words=E.filmWords.photo;
    const body=block();
    words=null;
    if(title)out.push(N('game',t,{title,o:[]}));
    out.push(N('on',t,{ev:'start',b:[N('do',t,{v:N('call',t,{f:'photo_begin',args:[N('str',t,{v:title})]})}),...body]}));
  }
  const out = []; nls();
  while (peek().t !== 'eof') {
    const t = peek(); if (t.t !== 'id') fail(`Expected a declaration, but found ${desc(t)}`, t);
    const decl = !(peek(1).t === 'op' && peek(1).v === '=');
    if (!decl) { next(); need('='); out.push(N('global', t, { n: t.v, v: expr() })); endStmt(); nls(); continue; }
    if (t.v === 'use' && peek(1).t === 'str') { next(); out.push(N('use', t, { n: next().v })); }
    else if (t.v === 'film'||t.v === 'edit') filmBlock(t);
    else if (t.v === 'photo' && (peek(1).t === 'str' || is('{',1))) photoBlock(t);
    else if (t.v === 'test' && peek(1).t === 'str') { next(); out.push(N('test', t, { n: next().v, b: block() })); }
    else if (t.v === 'extern' && is('fn', 2)) {
      next(); const provider = ident('a module name'); need('fn');
      out.push(fnDecl(t, provider));
    }
    else if (t.v === 'blood' && is('fn', 1)) { next(); next(); out.push(fnDecl(t, true)); }
    else if (ENTITY.has(t.v)) { next(); const nt = peek(), n = ident('a name'); out.push(kindBody(t, n, { nt })); }
    else if (t.v === 'struct') {
      next(); const nt = peek(), n = ident('a struct name'); need('{'); nls(); const fields = [];
      while (!is('}')) {
        if (peek().t === 'eof') fail('This struct is missing its closing }');
        const ft = peek(), fn = ident('a field name'); need(':'); const ty = typeName();
        const def = eat('=') ? expr() : null;
        fields.push({ n: fn, ty, def, t: ft });
        if (!eat(',')) endStmt();
        nls();
      }
      next(); out.push(N('struct', t, { n, nt, fields }));
    }
    else if (t.v === 'enum') {
      next(); const nt = peek(), n = ident('an enum name'); need('{'); nls(); const variants = [];
      while (!is('}')) {
        if (peek().t === 'eof') fail('This enum is missing its closing }');
        const vt = peek(), vn = ident('a variant name');
        variants.push({ n: vn, t: vt });
        if (!eat(',')) endStmt();
        nls();
      }
      next(); out.push(N('enum', t, { n, nt, variants }));
    }
    else if (t.v === 'law') { next(); const n = ident('a name for this law'); need('for', 'and what it applies to'); const f = ident(); out.push({ ...kindBody(t, n), k: 'law', target: f }); }
    else if (t.v === 'let') { next(); const n = ident(), q = {}; const ty = eat(':') ? quantityType(q) : null; let v = null; if (eat('=')) v = expr(); out.push(N('global', t, { n, ty, ...q, v })); }
    else if (t.v === 'const') { next(); const n = ident(); need('='); out.push(N('const', t, { n, v: expr() })); }
    else if (t.v === 'array' || t.v === 'scratch') { next(); const n = ident(), q = {}; need(':'); const ty = quantityType(q); need('['); const z = expr(); need(']'); if(t.v==='scratch') q.scratch=true; out.push(N('array', t, { n, ty, ...q, z })); }
    else if (t.v === 'list' && peek(1)?.t === 'id') { next(); const n = ident(), q = {}; need(':'); const ty = quantityType(q); if (is('[')) fail(`A list grows by itself and has no size. Write: list ${n}: ${ty}`, peek(), `Or, for a fixed size: array ${n}: ${ty}[...]`); out.push(N('list', t, { n, ty, ...q })); }
    else if (t.v === 'prop') { next(); const n = ident(); need(':'); const ty = typeName(); out.push(N('baseprop', t, { n, ty, v: eat('=') ? expr() : null })); }
    else if (t.v === 'game') { next(); const title = peek().t === 'str' ? next().v : ''; out.push(N('game', t, { title, o: is('{') ? settings() : [] })); }
    else if (t.v === 'world') { next(); if (peek().t === 'id') next(); out.push(N('world', t, { o: settings() })); }
    else if (t.v === 'material') { next(); const n = ident(); out.push(N('material', t, { n, o: settings() })); }
    else if (t.v === 'reaction') { next(); out.push(reaction(t)); }
    else if (t.v === 'particles') { next(); const n = ident(); out.push(N('particles', t, { n, o: settings() })); }
    else if (t.v === 'sound') { next(); const n = ident(); out.push(N('sound', t, { n, o: settings() })); }
    else if (t.v === 'music') {
      next(); const n = ident(); need('{'); nls(); const m = { tempo: 90, voices: [] };
      while (!is('}')) { const q = peek(), w = ident(); if (w === 'tempo') m.tempo = next().v; else if (w === 'voice') { const ins = ident('an instrument'); const v = { ins, notes: '', volume: 1 }; for (;;) { if (peek().t === 'str') v.notes += ' ' + next().v; else if (eat('volume')) v.volume = next().v; else break; } m.voices.push(v); } else fail(`"music" has tempo and voice, not "${w}"`, q); endStmt(); nls(); }
      next(); out.push(N('music', t, { n, m }));
    }
    else if (t.v === 'sprite') {
      next(); const n = ident(); const sp = { palette: {}, frames: [], clips: [] }; need('{'); nls();
      while (!is('}')) {
        const q = peek(), w = ident();
        if (w === 'palette') { need('{'); nls(); while (!is('}')) { const k = next(); if (k.t !== 'str' || k.v.length !== 1) fail('Palette entries look like: "k" #120b1c', k); const c = next(); if (c.t !== 'color') fail('Expected a color like #120b1c', c); sp.palette[k.v] = c.v; eat(','); nls(); } next(); }
        else if (w === 'frame') { const fnm = ident('a frame name'); const s = next(); if (s.t !== 'str') fail('Draw the frame between """ and """', s); sp.frames.push({ n: fnm, rows: s.v, t: s }); }
        else if (w === 'clip') { const cn = ident('an animation name'); let fps = 8, once = false; if (peek().t === 'num') fps = next().v; if (eat('once')) once = true; need('{'); nls(); const f = []; while (!is('}')) { f.push(ident('a frame name')); eat(','); nls(); } next(); sp.clips.push({ n: cn, fps, once, f, t: q }); }
        else fail(`A sprite has palette, frame and clip, not "${w}"`, q);
        endStmt(); nls();
      }
      next(); out.push(N('sprite', t, { n, sp }));
    }
    else if (t.v === 'map') {
      next(); const n = ident(); let tile = 16; if (eat('tile')) tile = next().v; need('{'); nls(); const legend = {}; let rows = null;
      while (!is('}')) { const q = next(); if (q.t === 'str' && q.raw) rows = q; else if (q.t === 'str' && q.v.length === 1) { eat('='); const kt = peek(); legend[q.v] = { kind: ident('an object type'), kt }; } else fail('A map has lines like "#" Stone, then the picture between """', q); endStmt(); nls(); }
      next(); if (!rows) fail('This map has no picture. Draw it between """ and """', t); out.push(N('map', t, { n, tile, legend, rows: rows.v, rt: rows }));
    }
    else if (t.v === 'paint') {
      next(); const nt = peek(), n = ident(); let ps = []; if (is('(')) { need('('); while (!is(')')) { ps.push({ n: ident() }); if (!eat(',')) break; } need(')'); }
      out.push(N('paint', t, { n, nt, ps, b: block() }));
    }
    else if (t.v === 'layer') { next(); const nt = peek(), n = ident('a paint name'), o = {}; while (peek().t === 'id') { const kt = peek(), k = ident(); if (!['parallax', 'detail', 'front'].includes(k)) fail(`"layer" has no option "${k}"`, kt, 'It understands: parallax, detail, front'); if (k === 'front') o.front = true; else o[k] = next().v; } out.push(N('layer', t, { n, nt, o })); }
    else if (t.v === 'post') { next(); const nt = peek(); out.push(N('post', t, { n: ident('a paint name'), nt })); }
    else if (t.v === 'input') { next(); const n = ident(); need('='); const keys = [ident()]; while (eat(',') || eat('or')) keys.push(ident()); out.push(N('input', t, { n, keys })); }
    else if (t.v === 'animation' || t.v === 'scene') { next(); const nt = peek(), n = ident(); out.push(N('fn', t, { n, nt, ps: [], ret: null, b: block(), scene: t.v === 'scene' })); }
    else if (t.v === 'hud') { next(); out.push(N('hud', t, { b: block() })); }
    else { const h = handler(t); if (!h) fail(`I don't know the word ${desc(t)} at the top level`, t, 'Start with: game, world, object, sprite, paint, scene, fn, let, on, when, every...'); out.push(h); }
    endStmt(); nls();
  }
  return out;
}
E.parse = parse;
E.OPTWORDS = OPTWORDS;
E.COMMANDS = COMMANDS;
})(globalThis.EID ??= {});
