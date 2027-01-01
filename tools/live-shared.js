// Pieces used by the native runner, the web export and the live editor.
// The browser pages embed these functions by source text, so each must stand alone.
'use strict';

// Copy the keyboard into the game's `keys` array, which held, pressed and
// released read. Bit 1 is down, bit 2 went down this step, bit 4 came up.
function mirrorKeys(game, live, E) {
  const at = game?.c?.arrays?.keys;
  const codes = {
    left: 37, up: 38, right: 39, down: 40, space: 32, enter: 13, shift: 16, ctrl: 17, alt: 18,
    escape: 27, tab: 9, backspace: 8, minus: 189, equals: 187, comma: 188, period: 190,
    slash: 191, semicolon: 186, quote: 222
  };
  const codeOf = name => codes[name] ?? name.toUpperCase().charCodeAt(0);
  // The AOT packager embeds this same mapping in the game library.
  if (!game) return E.KEYS.slice(0,64).map(codeOf);
  if (!at || !E?.KEYS || !game.mem) return;
  const keys = new Int32Array(game.mem.buffer, at.a, 64);
  for (let i = 0; i < E.KEYS.length && i < 64; i++) {
    const name = E.KEYS[i];
    // Letters and digits use their upper-case character code.
    const code = codeOf(name);
    keys[i] = live.pressed.has(code) ? 3 : live.keys.has(code) ? 1 : keys[i] & 1 ? 4 : 0;
  }
}

// Match the shapes in film/src/LiveMeshes.cs. A person stands on the origin.
function makePreset(THREE, kind, a, b, c) {
  if (kind === 'sphere') return new THREE.SphereGeometry(a, Math.max(14, b | 0), Math.max(10, c | 0));
  if (kind === 'cyl') return new THREE.CylinderGeometry(a, a, b, Math.max(16, c | 0));
  if (kind === 'human') {
    const r = a * 0.146;
    return new THREE.CapsuleGeometry(r, a - 2 * r, 8, 16).translate(0, a / 2, 0);
  }
  if (kind === 'box' || kind === 'bevel_box') return new THREE.BoxGeometry(a, b, c);
  return new THREE.BoxGeometry(Math.max(0.1, a), Math.max(0.1, b), Math.max(0.1, c));
}

module.exports = { mirrorKeys, makePreset };
