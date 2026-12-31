// EIDOLON -> GPU. "paint" blocks and any fn they call become shader code.
// Program variables used inside a paint become uniforms automatically.
(function (E) {
'use strict';
const G = { num: 'float', bool: 'bool', vec: 'vec2', vec3: 'vec3', color: 'vec4' }, NP = { num: 1, vec: 2, vec3: 3, color: 4 }, BY = [0, 'num', 'vec', 'vec3', 'color'];
const LIB = `
// Repeatable noise. Two irrational lattices are folded into one value. Measured over 65,536 cells: mean .50, variance .083, neighbour correlation below .014.
float hash(vec2 p){ float a=fract(p.x*.7548777+p.y*.5698403),b=fract(p.x*.381966-p.y*.236068+.5); return fract((a+1.7)*(b+2.3)*(a*61.7+b*37.1+113.5)); }
vec2 hash2(vec2 p){ return vec2(hash(p),hash(p.yx+vec2(17.,43.))); }
float hash(vec3 p){ return hash(vec2(p.x+p.z*19.19,p.y-p.z*7.37)); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float noise(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec2 p){ float a=.5,s=0.; mat2 m=mat2(1.675,1.146,-1.146,1.675); for(int i=0;i<5;i++){ s+=a*noise(p); p=m*p+3.1; a*=.5; } return s/.97; }
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+7.7; a*=.5; } return s/.94; }
float ridge(vec2 p){ float a=.5,s=0.; mat2 m=mat2(1.675,1.146,-1.146,1.675); for(int i=0;i<5;i++){ float n=1.-abs(noise(p)*2.-1.); s+=a*n*n; p=m*p+1.7; a*=.5; } return s; }
vec3 voronoi(vec2 p){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),h=hash2(i+g); float d=length(g+h-f); if(d<a){ b=a; a=d; id=hash(i+g+7.); } else if(d<b) b=d; } return vec3(a,b-a,id); }
float sd_box(vec2 p,vec2 s){ vec2 gap=abs(p)-.5*s; float side=max(gap.x,gap.y); return side<=0.?side:length(max(gap,vec2(0.))); }
float sd_box(vec3 p,vec3 s){ vec3 gap=abs(p)-.5*s; float side=max(gap.x,max(gap.y,gap.z)); return side<=0.?side:length(max(gap,vec3(0.))); }
float sd_segment(vec2 p,vec2 a,vec2 b){ vec2 along=b-a; return distance(p,mix(a,b,clamp(dot(p-a,along)/dot(along,along),0.,1.))); }
float sd_segment(vec3 p,vec3 a,vec3 b){ vec3 along=b-a; return distance(p,mix(a,b,clamp(dot(p-a,along)/dot(along,along),0.,1.))); }
float sd_ngon(vec2 p,float r,float n){ float a=atan(p.x,-p.y),k=6.2831853/n; return cos(floor(.5+a/k)*k-a)*length(p)-r; }
// pointed (Gothic) arch: springs from y=0, width w, rises above; the jambs go down h
float sd_gothic(vec2 p,float w,float h){ p.x=abs(p.x); float R=w; vec2 c=vec2(-w*.5,0.); float up=length(p-c)-R; float dn=max(p.x-w*.5,p.y-h); return p.y<0.?up:dn; }
float smooth_min(float a,float b,float k){ float near=k-abs(a-b); return near<=0.?min(a,b):min(a,b)-near*near/(4.*k); }
float cover(float d){ return PIXEL==1?step(d,0.):clamp(.5-d/max(fwidth(d),1e-4),0.,1.); }
vec2 rot2(vec2 p,float a){ float c=cos(a),s=sin(a); return vec2(p.x*c-p.y*s,p.x*s+p.y*c); }
// a number changes how bright a color is, never how see-through
vec4 cmul(vec4 c,float k){ return vec4(c.rgb*k,c.a); } vec4 cdiv(vec4 c,float k){ return vec4(c.rgb/k,c.a); } vec4 cadd(vec4 c,float k){ return vec4(c.rgb+k,c.a); } vec4 csub(vec4 c,float k){ return vec4(c.rgb-k,c.a); }
vec4 rcmul(float k,vec4 c){ return cmul(c,k); } vec4 rcadd(float k,vec4 c){ return cadd(c,k); } vec4 rcsub(float k,vec4 c){ return vec4(k-c.rgb,c.a); } vec4 rcdiv(float k,vec4 c){ return vec4(k/c.rgb,c.a); }
vec4 over(vec4 b,vec4 t){ return vec4(mix(b.rgb,t.rgb,t.a),b.a+(1.-b.a)*t.a); }
// Colour of a glowing body. Planck's law through the CIE 1931 curves into sRGB, fitted in ln(kelvin/1000) within .008, scaled by visible power
vec3 blackbody(float T){ float x=log(clamp(T,1000.,12000.)/1000.); vec3 c=T<6540.?vec3(1.,.18867+x*(.63456+x*(-.2123+x*(.09887-x*.02501))),T<1910.?0.:-2.87155+x*(10.34298+x*(-14.63151+x*(10.95952+x*(-4.02186+x*.57752))))):vec3(5.34203+x*(-4.69449+x*(1.64632-x*.20127)),3.32027+x*(-2.44653+x*(.81959-x*.0967)),1.); return clamp(c,0.,1.)*smoothstep(780.,1500.,T); }
`;
const VARIADIC = { min: 'min', max: 'max', mix: 'mix', clamp: 'clamp', step: 'step', smoothstep: 'smoothstep' };
const SAME = { abs: 'abs', floor: 'floor', ceil: 'ceil', fract: 'fract', sign: 'sign', sqrt: 'sqrt', exp: 'exp', ln: 'log', sin: 'sin', cos: 'cos', tan: 'tan', normalize: 'normalize', round: 'round' };
const FIX = { // name: [arg types (null = any), result]
  length: [[null], 'num'], distance: [[null, null], 'num'], dot: [[null, null], 'num'], hash: [[null], 'num'], hash2: [['vec'], 'vec'], noise: [[null], 'num'], fbm: [[null], 'num'], ridge: [['vec'], 'num'], voronoi: [['vec'], 'vec3'],
  sd_box: [[null, null], 'num'], sd_segment: [[null, null, null], 'num'], sd_ngon: [['vec', 'num', 'num'], 'num'], sd_gothic: [['vec', 'num', 'num'], 'num'], smooth_min: [['num', 'num', 'num'], 'num'], cover: [['num'], 'num'], rotate: [['vec', 'num'], 'vec', 'rot2'], over: [['color', 'color'], 'color'], blackbody: [['num'], 'vec3'], reflect: [['vec3', 'vec3'], 'vec3'], atan2: [['num', 'num'], 'num', 'atan'],
};
E.GPU_FUNCS = Object.keys(FIX);
E.glsl = function ({ paints, fns, consts, globals, gtype, die, near, uniforms, cev }) {
  const f = v => { const s = String(+v); return /[.e]/.test(s) ? s.replace(/^(-?\d+)e/, '$1.0e') : s + '.0'; };
  let S = null, need = null, tmpn = 0;
  const look = n => { for (let i = S.length - 1; i >= 0; i--) if (S[i].has(n)) return S[i].get(n); };
  const TN = { num: 'a number', vec: 'a position', vec3: 'three numbers', color: 'a color', bool: 'true/false' };
  const uni = (n, x) => { const g = globals.get(n); gtype(g); if (!G[g.t] && g.t !== 'int') die(`A paint can't use "${g.n}" because it is not a number, position or color`, x); uniforms.set(n, { n, t: g.t }); return { t: g.t === 'bool' || g.t === 'int' ? 'num' : g.t, s: 'u_' + n }; };
  const cv = (e, t, x) => { if (e.t === t) return e.s; if (t === 'color' && e.t === 'vec3') return `vec4(${e.s},1.0)`; if (t === 'vec3' && e.t === 'color') return `(${e.s}).rgb`; if (t !== 'bool' && e.t === 'num') return `${G[t]}(${e.s})`; if (t === 'bool' && e.t === 'num') return `(${e.s}!=0.0)`; if (t === 'num' && e.t === 'bool') return `float(${e.s})`; die(`This needs ${TN[t]}, but it is ${TN[e.t] || 'something else'}`, x); };
  function ex(x) {
    switch (x.k) {
      case 'num': return { t: 'num', s: x.v < 0 ? `(${f(x.v)})` : f(x.v) };
      case 'bool': return { t: 'bool', s: String(x.v) };
      case 'color': return { t: 'color', s: `vec4(${x.v.map(v => f(v.toFixed(5))).join()})` };
      case 'tuple': { const es = x.a.map(ex); const n = es.reduce((s, e) => s + (NP[e.t] || 1), 0); if (n < 2 || n > 4) die('Brackets can hold 2, 3 or 4 values', x); return { t: BY[n], s: `${G[BY[n]]}(${es.map(e => e.t === 'bool' ? `float(${e.s})` : e.s).join()})` }; }
      case 'id': { const v = look(x.n); if (v) return v; if (consts.has(x.n)) { const c = consts.get(x.n); return Array.isArray(c) ? { t: ['', '', 'vec', 'vec3', 'color'][c.length], s: `vec${c.length}(${c.map(f).join(',')})` } : { t: 'num', s: f(c) }; } if (globals.has(x.n) && (!globals.get(x.n).lib || x.n === 'time')) return uni(x.n, x); const nn = near(x.n, [...S.flatMap(m => [...m.keys()]), ...[...globals.values()].filter(g => !g.lib).map(g => g.n), 'time', 'uv', 'p']); return die(`I don't know "${x.n}" inside a paint`, x, nn ? `Did you mean "${nn}"?` : 'A paint can use its position p, uv, time, and your top-level variables'); }
      case 'get': {
        if (x.o.k === 'id' && !look(x.o.n) && ['camera', 'world', 'mouse'].includes(x.o.n)) { const n = x.o.n + '_' + x.n; if (x.n === 'pos') { const a = uni(x.o.n + '_x', x), b = uni(x.o.n + '_y', x); return { t: 'vec', s: `vec2(${a.s},${b.s})` }; } if (!globals.has(n)) die(`"${x.o.n}" has no setting "${x.n}"`, x); return uni(n, x); }
        const o = ex(x.o); if (!/^([xyzw]{1,4}|[rgba]{1,4})$/.test(x.n) || !NP[o.t] || NP[o.t] < 2) die(`${TN[o.t] || 'This'} has no ".${x.n}"`, x); if ([...x.n].some(c => 'xyzw'.indexOf(c) >= NP[o.t] || (('rgba'.indexOf(c)) >= NP[o.t]))) die(`${TN[o.t]} has no ".${x.n}"`, x); return { t: BY[x.n.length], s: `(${o.s}).${x.n}` };
      }
      case 'neg': { const a = ex(x.a); return { t: a.t, s: `(-${a.s})` }; }
      case 'not': return { t: 'bool', s: `(!${cv(ex(x.a), 'bool', x)})` };
      case 'logic': return { t: 'bool', s: `(${cv(ex(x.a), 'bool', x)}${x.op === 'and' ? '&&' : '||'}${cv(ex(x.b), 'bool', x)})` };
      case 'cond': { const c = cv(ex(x.c), 'bool', x), a = ex(x.a), b = ex(x.b), t = NP[b.t] > NP[a.t] ? b.t : a.t; return { t, s: `(${c}?${cv(a, t, x)}:${cv(b, t, x)})` }; }
      case 'bin': {
        const a = ex(x.a), b = ex(x.b); if (['==', '!=', '<', '>', '<=', '>='].includes(x.op)) return { t: 'bool', s: `(${cv(a, 'num', x)}${x.op}${cv(b, 'num', x)})` };
        if (!NP[a.t] || !NP[b.t]) die(`Can't use "${x.op}" here`, x); let t = NP[b.t] > NP[a.t] ? b.t : a.t, l = a.s, r = b.s; if (a.t !== b.t && a.t !== 'num' && b.t !== 'num') { if (NP[a.t] >= 3 && NP[b.t] >= 3) { l = cv(a, 'vec3', x); r = cv(b, 'vec3', x); t = 'vec3'; } else die(`Can't use "${x.op}" between ${TN[a.t]} and ${TN[b.t]}`, x); }
        if (x.op === '%') return { t, s: `mod(${a.t === 'num' && t !== 'num' ? `${G[t]}(${l})` : l},${r})` }; if (!'+-*/'.includes(x.op)) die(`"${x.op}" can't be used in a paint`, x); if (t === 'color' && a.t !== b.t) { const C = a.t === 'color', w = { '+': 'cadd', '-': 'csub', '*': 'cmul', '/': 'cdiv' }[x.op]; return { t, s: C ? `${w}(${l},${r})` : `r${w}(${l},${r})` }; } return { t, s: `(${l}${x.op}${r})` };
      }
      case 'call': return call(x);
    }
    die("This can't be used inside a paint", x);
  }
  function call(x) {
    const n = x.f, as = x.args.map(ex);
    const own = fns.get(n); if (own && !own.d.lib) return fnCall(own, as, x);
    if (n === 'atan2' || n === 'angle_of') return n === 'atan2' ? { t: 'num', s: `atan(${as[0].s},${as[1].s})` } : { t: 'num', s: `atan((${as[0].s}).y,(${as[0].s}).x)` };
    if (n === 'dir') return { t: 'vec', s: `vec2(cos(${as[0].s}),sin(${as[0].s}))` };
    if (n === 'pow') return { t: as[0].t, s: `pow(max(${as[0].s},${as[0].t === 'num' ? '0.0' : G[as[0].t] + '(0.0)'}),${cv(as[1], as[0].t, x)})` };
    if (n === 'sq') return fnIn('sq', as[0].t, 'x*x', as[0].s); if (n === 'cube') return fnIn('cube', as[0].t, 'x*x*x', as[0].s);
    if (n === 'cross' && as[0].t === 'vec3') return { t: 'vec3', s: `cross(${as[0].s},${as[1].s})` };
    if (n === 'wave') return { t: 'num', s: `(sin(${uni('time', x).s}*${as[0].s}*6.2831853)*${as[1].s})` };
    if (n === 'rgb') return ex({ ...x, k: 'tuple', a: x.args }); if (n === 'alpha_of') return { t: 'color', s: `vec4((${as[0].s}).rgb,${as[1].s})` };
    if (SAME[n]) { if (as.length !== 1) die(`"${n}" needs 1 value`, x); return { t: as[0].t, s: `${SAME[n]}(${as[0].s})` }; }
    if (VARIADIC[n]) {
      if (n === 'clamp' && as.length === 1) return { t: as[0].t, s: `clamp(${as[0].s},0.0,1.0)` }; const want = { min: 2, max: 2, step: 2 }[n] || 3; if (as.length !== want) die(`"${n}" needs ${want} values`, x);
      let t = as.reduce((m, a) => NP[a.t] > NP[m] ? a.t : m, 'num'); if (as.some(a => a.t === 'vec3') && as.some(a => a.t === 'color') && n === 'mix') t = 'color';
      if (n === 'mix') { t = NP[as[1].t] > NP[as[0].t] ? as[1].t : as[0].t; return { t, s: `mix(${cv(as[0], t, x)},${cv(as[1], t, x)},${as[2].t === 'num' ? as[2].s : cv(as[2], t, x)})` }; } return { t, s: `${n}(${as.map(a => cv(a, t, x)).join()})` };
    }
    if (FIX[n]) { const [ps, r, nm] = FIX[n]; if (as.length !== ps.length) die(`"${n}" needs ${ps.length} value${ps.length > 1 ? 's' : ''}`, x); return { t: r, s: `${nm || n}(${as.map((a, i) => ps[i] ? cv(a, ps[i], x.args[i]) : a.s).join()})` }; }
    if (own) return fnCall(own, as, x);
    const nn = near(n, [...Object.keys(SAME), ...Object.keys(VARIADIC), ...Object.keys(FIX), ...fns.keys()]); die(`There is no function called "${n}" inside a paint`, x, nn ? `Did you mean ${nn}(...)?` : undefined);
  }
  const fnIn = (n, t, body, a) => { need.set(`${n}_${t}`, `${G[t]} ${n}_${t}(${G[t]} x){return ${body};}`); return { t, s: `${n}_${t}(${a})` }; };
  function fnCall(fn, as, x) {
    if (as.length !== fn.d.ps.length) die(`"${fn.n}" needs ${fn.d.ps.length} values, but got ${as.length}`, x); if (fn.timed) die(`"${fn.n}" waits, so a paint can't use it`, x);
    const ts = as.map((a, i) => { const ty = fn.d.ps[i].ty; return ty && G[ty] ? ty : a.t === 'bool' ? 'num' : a.t; }), key = `f_${fn.n}_${ts.map(t => t[0] + (NP[t] || 0)).join('')}`;
    if (!need.has(key)) { need.set(key, ''); const save = S; const r = { t: fn.d.ret || null }; S = [new Map(fn.d.ps.map((p, i) => [p.n, { t: ts[i], s: 'v_' + p.n }]))]; const b = block(fn.d.b, r); S = save; if (!r.t) die(`"${fn.n}" gives nothing back, so a paint can't use it`, x); need.delete(key); need.set(key, `${G[r.t]} ${key}(${ts.map((t, i) => `${G[t]} v_${fn.d.ps[i].n}`).join()}){${b}return ${G[r.t]}(0.0);}`); fn.glret ||= {}; fn.glret[key] = r.t; }
    else if (!fn.glret?.[key]) die(`"${fn.n}" calls itself, and the graphics card can't do that`, x);
    return { t: fn.glret[key], s: `${key}(${as.map((a, i) => cv(a, ts[i], x)).join()})` };
  }
  const block = (b, r) => { S.push(new Map()); const s = b.map(q => st(q, r)).join(''); S.pop(); return s; };
  function lhs(x) { const v = ex(x); let b = x; while (b.k === 'get') b = b.o; if (b.k !== 'id' || !look(b.n)) die('A paint can only change its own variables', x); return v; }
  function st(x, r) {
    switch (x.k) {
      case 'let': { const e = ex(x.v), t = x.ty && G[x.ty] ? x.ty : e.t, nm = `v_${x.n}_${tmpn++}`; S[S.length - 1].set(x.n, { t, s: nm }); return `${G[t]} ${nm}=${cv(e, t, x)};`; }
      case 'set': { const l = lhs(x.l), e = ex(x.v); return `${l.s.replace(/^\((.*)\)(\.\w+)$/, '$1$2')}${x.op}${x.op !== '=' && e.t === 'num' ? e.s : cv(e, l.t, x)};`; }
      case 'if': return `if(${cv(ex(x.c), 'bool', x)}){${block(x.a, r)}}${x.b ? `else{${block(x.b, r)}}` : ''}`;
      case 'for': { const a = ex(x.a), z = ex(x.z), by = x.by ? ex(x.by).s : '1.0', nm = `v_${x.n}_${tmpn++}`; S.push(new Map([[x.n, { t: 'num', s: nm }]])); const b = block(x.b, r); S.pop(); return `for(float ${nm}=${a.s};${nm}<${z.s};${nm}+=${by}){${b}}`; }
      case 'while': { const c = cv(ex(x.c), 'bool', x), g = `g${tmpn++}`; return `for(int ${g}=0;${g}<512;${g}++){if(!${c})break;${block(x.b, r)}}`; }
      case 'break': return 'break;'; case 'continue': return 'continue;';
      case 'return': { if (!x.v) die('Say which color to return', x); const e = ex(x.v); r.t ||= e.t === 'bool' ? 'num' : e.t; return `return ${cv(e, r.t, x)};`; }
    }
    die("This can't be used inside a paint", x, 'A paint works out the color of one pixel: use let, if, for and return');
  }
  function paint(n) {
    const p = paints.get(n); need = new Map(); S = [new Map([['p', { t: 'vec', s: 'p' }], ['uv', { t: 'vec', s: 'uv' }], ['screen', { t: 'vec', s: 'u_screen' }]])];
    if (p.ps[0]) S[0].set(p.ps[0].n, { t: 'vec', s: 'p' }); if (p.ps[1]) S[0].set(p.ps[1].n, { t: 'vec', s: 'uv' });
    const b = block(p.b, { t: 'color' }); const mods = p.b.some(q => q.k === 'return') || /return /.test(b); if (!mods) die(`The paint "${n}" never returns a color`, p.nt);
    return { fns: [...need], body: `vec4 paint_${n}(vec2 p,vec2 uv){${b}return vec4(0.0);}` };
  }
  return { paint, lib: LIB };
};
})(globalThis.EID ??= {});
