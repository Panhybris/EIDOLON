// Units of measurement: what a number means, worked out while compiling.
// A program that names no units is checked exactly as loosely as before.
(function (E) {
'use strict';
// Powers of metre, kilogram, second, kelvin, mole. The sixth counts radians.
// They are only used to turn radians into degrees, never to refuse a program.
const ATOMS = {
  m: [[1], 1], cm: [[1], .01], mm: [[1], .001], km: [[1], 1000],
  kg: [[0, 1], 1], g: [[0, 1], .001], t: [[0, 1], 1000],
  s: [[0, 0, 1], 1], ms: [[0, 0, 1], .001], min: [[0, 0, 1], 60],
  K: [[0, 0, 0, 1], 1], mol: [[0, 0, 0, 0, 1], 1], mmol: [[0, 0, 0, 0, 1], .001],
  rad: [[0, 0, 0, 0, 0, 1], 1], deg: [[0, 0, 0, 0, 0, 1], Math.PI / 180],
  Hz: [[0, 0, -1], 1], hz: [[0, 0, -1], 1],
  N: [[1, 1, -2], 1], kN: [[1, 1, -2], 1e3],
  J: [[2, 1, -2], 1], kJ: [[2, 1, -2], 1e3], MJ: [[2, 1, -2], 1e6],
  W: [[2, 1, -3], 1], kW: [[2, 1, -3], 1e3],
  Pa: [[-1, 1, -2], 1], kPa: [[-1, 1, -2], 1e3], MPa: [[-1, 1, -2], 1e6], GPa: [[-1, 1, -2], 1e9],
};
const NAMES = {
  m: 'a distance', 'm/s': 'a speed', 'm/s²': 'an acceleration', s: 'a time', kg: 'a mass', K: 'a temperature', mol: 'an amount of substance',
  J: 'an energy', W: 'a power', N: 'a force', Pa: 'a pressure', 'kg/m³': 'a density', 'J/mol': 'an energy per mole', 'm²': 'an area', 'm³': 'a volume',
  'kg·m/s': 'a momentum', Hz: 'a frequency', 'm³/s': 'a flow',
};
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const pad = d => Array.from({ length: 6 }, (_, i) => d[i] || 0);
const key = d => d.slice(0, 5).map(v => +v.toFixed(6)).join();

// "kg/m³" -> powers and size in SI. Null when it is not a unit.
function parse(text) {
  const d = pad([]); let si = 1;
  const parts = text.split(/([\/·*])/);
  for (let i = 0; i < parts.length; i += 2) {
    const m = /^([A-Za-z]+)(?:([²³])|\^?([23]))?$/.exec(parts[i]), a = m && Object.hasOwn(ATOMS, m[1]) && ATOMS[m[1]];
    if (!a) return null;
    const p = (m[2] ? '²³'.indexOf(m[2]) + 2 : +(m[3] || 1)) * (parts[i - 1] === '/' ? -1 : 1);
    pad(a[0]).forEach((v, k) => { d[k] += v * p; }); si *= a[1] ** p;
  }
  return { d, si };
}
// Memory holds lengths in points and everything else in SI. `f` is how many
// memory units one SI unit has, so quantities can be converted exactly.
const inPoints = d => !d[1] && !d[3] && !d[4] && d[0] ? E.PPM ** d[0] : 1;
const quantity = (d, f = inPoints(d), more) => ({ d, f, hard: true, ...more });
function named(text) { const u = parse(text); if (!u) return null; const f = inPoints(u.d); return quantity(u.d, f, { unit: text, scale: u.si * f }); }

const LITERAL = { len: 'm', 'len/s': 'm/s', 'len/s2': 'm/s²', time: 's', temp: 'K', mass: 'kg', dens: 'kg/m³', energy: 'J', power: 'W', force: 'N', press: 'Pa', mol: 'mol', molar: 'J/mol', ang: 'rad', 'ang/s': 'rad/s', freq: 'Hz' };
function literal(unit, text) {
  if (text) return quantity(parse(text).d);
  if (unit === 'litre') return quantity(pad([3]), 1000);
  return LITERAL[unit] ? quantity(parse(LITERAL[unit]).d) : null;
}
const BARE = { bare: true };
const known = q => q && !q.bare ? q : null;
const same = (a, b) => key(a.d) === key(b.d);
const plain = q => key(q.d) === '0,0,0,0,0';
const byKey = new Map(Object.entries(NAMES).map(([u, n]) => [key(u === 'kg·m/s' ? pad([1, 1, -1]) : parse(u).d), n]));
function name(q) {
  if (plain(q)) return q.d[5] ? 'an angle' : 'a plain number';
  const n = byKey.get(key(q.d)); if (n) return n;
  const show = (s, i) => { const v = Math.abs(q.d[i]); return s + (v === 1 ? '' : Number.isInteger(v) && v < 10 ? SUP[v] : '^' + v); };
  const up = [], down = []; ['m', 'kg', 's', 'K', 'mol'].forEach((s, i) => { if (q.d[i] > 0) up.push(show(s, i)); else if (q.d[i] < 0) down.push(show(s, i)); });
  return 'a quantity in ' + (up.join('·') || '1') + (down.length ? '/' + down.join('/') : '');
}
const power = (q, p) => !q || q.bare ? q : !q.hard ? null : { d: q.d.map(v => v * p), f: q.f ** p, hard: true, loose: q.loose };
const M = 'a distance', V = 'a speed', A = 'an acceleration', T = 'a time';
const SOFT = new Set([[V, '*', T], [T, '*', V], [T, '*', A], [A, '*', T], [M, '/', T], [V, '/', T], [M, '/', V]].map(String));
// A soft quantity comes from an engine name such as `x` or `dt`; a hard one
// from a unit in the program; a loose one was also scaled by a bare number.
function times(a, b, op) {
  if (!a || !b) return null; if (a.bare && b.bare) return a;
  const s = op === '/' ? -1 : 1;
  if (a.bare || b.bare) { const q = b.bare ? a : power(b, s); return q && q.hard ? { d: q.d, f: q.f, hard: true, loose: true } : null; }
  if (!a.hard && !b.hard && !SOFT.has(String([name(a), op, name(b)]))) return null;
  return { d: a.d.map((v, i) => v + s * b.d[i]), f: a.f * b.f ** s, hard: a.hard || b.hard, loose: a.loose || b.loose };
}
function plus(a, b) {
  if (a && a.bare && b && b.bare) return a; const p = known(a), q = known(b);
  if (p && q) return { d: p.d, f: p.f, hard: p.hard || q.hard, loose: p.loose && q.loose };
  const r = p || q; return r && r.hard ? { d: r.d, f: r.f, hard: true, loose: true } : null;
}
// Old point-based programs may write x += 50 * t. That stays allowed.
const clash = (a, b) => !same(a, b) && !(a.loose && !b.hard) && !(b.loose && !a.hard);

// What the values of a film command mean. Memory of a film holds these.
const LABELS = { };
const label = (unit, names, f = 1, deg) => { for (const n of names.split(' ')) LABELS[n] = { ...quantity(parse(unit).d, f), deg }; };
label('m', 'x y z eyeX eyeY eyeZ targetX targetY targetZ radius width height depth bevel ax ay az bx by bz cx cy cz x2 y2 z2 amplitude wavelength focusMetres apertureRadiusMetres tubeRadius brickLength brickHeight clearance beam localX localY localZ tintDistance handle1Radius handle1Height handle2Radius handle2Height frontZ backZ centerX centerY');
label('mm', 'focalMm sensorHeightMm', 1000); label('m', 'nanometres', 1e9);
label('s', 'seconds second atSeconds durationSeconds offsetSeconds responseSeconds decaySeconds impactSeconds enterSeconds inSeconds outSeconds');
label('m/s', 'metresPerSecX metresPerSecY metresPerSecZ windX windZ ejectSpeed'); label('m/s²', 'gravity'); label('kg/m³', 'density');
label('Hz', 'hertz'); label('W', 'redWatts greenWatts blueWatts');
label('rad', 'degreesX degreesY degreesZ rotateX rotateY rotateZ headingDeg phaseDeg pitchDeg widthDeg leanDegrees verticalDegrees angleDegrees sunHeightDeg bearingDegrees', 1, 180 / Math.PI);
label('rad/s', 'radPerSecX radPerSecY radPerSecZ'); label('rad/s', 'degreesPerSecond', 1, 180 / Math.PI);
const SCREEN = new Set('x y width height'.split(' '));
function wants(fn, l) {
  if (l === 'length') return fn === 'studio_buoy' ? LABELS.x : fn === 'studio_sound' ? LABELS.seconds : null;
  if (fn === 'studio_begin' || fn.startsWith('film_') && SCREEN.has(l)) return null; // pixels
  return Object.hasOwn(LABELS, l) ? LABELS[l] : null;
}
E.units = { parse, named, literal, known, same, plain, name, power, times, plus, clash, wants, quantity, pad, BARE };
})(globalThis.EID ??= {});
