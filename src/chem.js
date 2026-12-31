// Chemistry data and bookkeeping for the compiler: atom balance, molar mass, heat of reaction (Hess's law).
(function (E) {
'use strict';
// Standard formation enthalpies in kJ/mol at 25 C. Sources in docs/SCIENCE.md.
const HF = {
  'Al2O3(s)': -1675.5, 'CaCO3(s)': -1206.9, 'CaCl2(aq)': -877.3, 'CaCl2(s)': -795.8, 'CaO2H2(aq)': -1002.82, 'CaO2H2(s)': -986.09, 'CaO(s)': -635.09, 'CO2(g)': -393.509, 'CO(g)': -110.525,
  'CuO(s)': -155.2, 'CuSO4(aq)': -769.98, 'H2O(l)': -285.8, 'H2O(g)': -241.818, 'H2O2(l)': -187.8, 'HCl(aq)': -167.2, 'HCl(g)': -92.30, 'Fe2O3(s)': -824.2, 'Fe3O4(s)': -1118.4, 'FeO(s)': -272, 'FeSO4(s)': -929, 'FeS(s)': -102,
  'MgO(s)': -601.6, 'NH3(g)': -46.1, 'NH3(aq)': -80.8, 'NO2(g)': 33.2, 'KNO3(s)': -494.5, 'NaCl(aq)': -407.27, 'NaCl(s)': -411.12, 'NaOH(aq)': -469.15, 'NaOH(s)': -425.93, 'H2S(g)': -20.63, 'SO2(g)': -296.84, 'H2SO4(l)': -814,
  'ZnCl2(s)': -415.1, 'ZnO(s)': -348.0, 'ZnSO4(s)': -980.14, 'CH4(g)': -74.9, 'C3H8(g)': -104.6, 'C2H6O(l)': -277.0, 'C2H6O(g)': -235.3, 'C6H12O6(s)': -1271, 'CH4O(l)': -238.4, 'C6H10O5(s)': -978.5,
};
const ELEMENTS = new Set(['H2', 'O2', 'N2', 'Cl2', 'F2', 'C', 'S', 'Fe', 'Al', 'Cu', 'Zn', 'Mg', 'Ca', 'Na', 'K', 'Ag', 'Au', 'Pb', 'Ti', 'Si']); // zero by definition
const MASS = { H: 1.008, C: 12.011, N: 14.007, O: 15.999, F: 18.998, Na: 22.990, Mg: 24.305, Al: 26.982, Si: 28.085, P: 30.974, S: 32.06, Cl: 35.45, K: 39.098, Ca: 40.078, Ti: 47.867, Fe: 55.845, Cu: 63.546, Zn: 65.38, Br: 79.904, Ag: 107.87, I: 126.90, Au: 196.97, Pb: 207.2 };
const ACID = { HCl: 1, HNO3: 1, HBr: 1, H2SO4: 2, NaOH: -1, KOH: -1, 'Ca(OH)2': -2 };
function atoms(f) { // "Ca(OH)2" -> {Ca:1,O:2,H:2}
  let i = 0; const go = () => { const r = {}; const add = (o, k) => { for (const e in o) r[e] = (r[e] || 0) + o[e] * k; }; while (i < f.length && f[i] !== ')') { let o; if (f[i] === '(') { i++; o = go(); if (f[i] !== ')') return null; i++; if (!o) return null; } else { const m = /^[A-Z][a-z]?/.exec(f.slice(i)); if (!m) return null; const e = MASS[m[0]] ? m[0] : MASS[m[0][0]] ? m[0][0] : null; if (!e) return null; i += e.length; o = { [e]: 1 }; } const n = /^\d+/.exec(f.slice(i)); if (n) i += n[0].length; add(o, n ? +n[0] : 1); } return r; };
  const r = go(); return i === f.length ? r : null;
}
const hill = a => ['C', 'H', ...Object.keys(a).filter(k => k !== 'C' && k !== 'H').sort()].filter(k => a[k]).map(k => k + (a[k] > 1 ? a[k] : '')).join('');
const byAtoms = new Map(); for (const k of Object.keys(HF)) { const m = /^(.*)\((\w+)\)$/.exec(k), h = hill(atoms(m[1])); if (!byAtoms.has(h)) byAtoms.set(h, {}); const o = byAtoms.get(h); o[m[2]] = HF[k]; o.first ??= m[2]; }
const formation = (f, ph) => { if (ELEMENTS.has(f)) return 0; const o = byAtoms.get(hill(atoms(f))); if (!o) return undefined; return o[ph] ?? (ph ? undefined : o[o.first]); };
const molar = f => { const a = atoms(f); return Object.entries(a).reduce((s, [e, n]) => s + MASS[e] * n, 0) / 1000; }; // kg/mol
const total = side => { const r = {}; for (const q of side) { const a = atoms(q.f); for (const e in a) r[e] = (r[e] || 0) + a[e] * q.c; } return r; };
function balance(l, r) { // smallest whole numbers that conserve every atom
  const all = [...l, ...r], as = all.map(q => atoms(q.f)), els = [...new Set(as.flatMap(a => Object.keys(a)))], n = all.length, c = Array(n).fill(1), max = n > 4 ? 13 : 13; if (n > 5) return null;
  const ok = () => els.every(e => all.reduce((s, _, i) => s + (i < l.length ? 1 : -1) * c[i] * (as[i][e] || 0), 0) === 0); let best = null, bs = 1e9;
  (function go(i, s) { if (s >= bs) return; if (i === n) { if (ok()) { best = c.slice(); bs = s; } return; } for (let k = 1; k <= max; k++) { c[i] = k; go(i + 1, s + k); } })(0, 0); return best;
}
const show = (l, r, c) => [l, r].map((s, j) => s.map((q, i) => { const k = c[i + (j ? l.length : 0)]; return (k > 1 ? k + ' ' : '') + q.f; }).join(' + ')).join(' -> ');
function check(d, die) { // returns heat of reaction in J per mole of the equation as written
  for (const q of [...d.l, ...d.r]) if (!atoms(q.f)) die(`I don't know a substance called "${q.f}"`, d.eqt, 'Formulas use the symbols of the periodic table, like H2O or Ca(OH)2');
  const a = total(d.l), b = total(d.r); for (const e of new Set([...Object.keys(a), ...Object.keys(b)])) if (Math.abs((a[e] || 0) - (b[e] || 0)) > 1e-9) { const c = balance(d.l, d.r); die(`This reaction isn't balanced: ${a[e] || 0} ${e} on the left, ${b[e] || 0} on the right`, d.eqt, c ? `Balanced, it is: ${show(d.l, d.r, c)}` : 'Atoms are never created or lost'); }
  const gives = d.set.find(s => s.n === 'releases'); if (gives) return null;
  let h = 0; for (const [s, k] of [[d.l, -1], [d.r, 1]]) for (const q of s) { const f = formation(q.f, q.ph); if (f === undefined) die(`I have no measured formation energy for ${q.f}${q.ph ? `(${q.ph})` : ''}`, d.eqt, 'Say how much heat it gives, like: releases 57kJ/mol'); h += k * q.c * f; } return h * 1000;
}
function burn(f) { // complete combustion of CxHyOz to CO2 and water vapour, per kg of fuel
  const a = atoms(f); if (!a || Object.keys(a).some(e => !'CHO'.includes(e))) return null; const C = a.C || 0, H = a.H || 0, O = a.O || 0, hf = formation(f); if (hf === undefined) return null; const o2 = C + H / 4 - O / 2, m = molar(f);
  return { joules: -(C * HF['CO2(g)'] + H / 2 * HF['H2O(g)'] - hf) * 1000 / m, oxygen: o2 * molar('O2') / m, o2 };
}
E.chem = { atoms, molar, formation, check, burn, balance, ACID, HF };
})(globalThis.EID ??= {});
