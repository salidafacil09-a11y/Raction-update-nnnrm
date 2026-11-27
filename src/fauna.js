// Los animales del mundo grande (2026-11): ciervos, caballos salvajes, conejos y cabras que huyen; jabalíes y osos que
// se defienden si te acercas demasiado o los hieres; lobos que cazan en manada en la nieve y el pinar; cocodrilos que
// esperan quietos en las orillas de la marisma, el lago y el río; y gaviotas y cuervos que vuelan en círculos.
//   · Cada especie es una malla instanciada (una llamada de dibujo) que se anima en el sombreador: cada vértice sabe a
//     qué parte pertenece (cuerpo, cuatro patas, cabeza, cola; o alas) y gira alrededor de su articulación según la
//     fase del paso, la amplitud, la cabeza (pastar, mirar, morder) y la cola de cada animal.
//   · Aparecen en grupos lejos de la vista (140 a 260 m), según la zona: el bioma, la altura, la pendiente y el agua;
//     se van cuando quedan lejos. Una sombra suave debajo de cada uno.
//   · Las balas, las flechas, los golpes y las explosiones les hacen daño (guns.js, combat.js, pickups.js: rayT, hit,
//     melee, blast); los disparos, la bocina y la moto los asustan. La moto los atropella (los grandes te tiran).
(function () {
  'use strict';
  const G = window.Game = window.Game || {};
  const U = () => G.Util;
  const TAU = Math.PI * 2, rnd = Math.random;
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const angD = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

  // ---------------- las especies ----------------
  // kind: presa (huye), brava (se defiende: si te acercas mucho o la hieres, embiste), cazador (en manada, te busca),
  // acecho (quieto en la orilla; si pasas cerca, se lanza). Vida en la escala de los infectados (un corredor: 2 a 2,8)
  const SP = {
    ciervo: { kind: 'presa', hp: 3, walk: 1.3, run: 10, flee: 34, grp: [2, 5], cap: 12, r: 0.45, len: 1.2, stride: 1.7, legA: 0.6, gait: 'gallop', bob: 0.06, graze: 0.95, cols: [0x7e5a3c, 0x72503a, 0x8a6444, 0x6a4c36], sc: [0.9, 1.08], name: 'un ciervo' },
    caballo: { kind: 'presa', hp: 5, walk: 1.5, run: 12, flee: 30, grp: [3, 6], cap: 10, r: 0.6, len: 1.6, stride: 2.4, legA: 0.55, gait: 'gallop', bob: 0.07, graze: 1.0, cols: [0x6a4028, 0x3a2a22, 0x2a2624, 0xb8a890, 0x8a6a48], sc: [0.92, 1.05], big: true, name: 'un caballo' },
    conejo: { kind: 'presa', hp: 0.5, walk: 0.7, run: 7, flee: 13, grp: [1, 3], cap: 8, r: 0.15, len: 0.35, stride: 0.6, legA: 0.8, gait: 'hop', bob: 0.12, graze: 0.4, cols: [0x8a7a64, 0xa89880, 0x6a5a48], sc: [0.9, 1.1], name: 'un conejo' },
    cabra: { kind: 'presa', hp: 2.2, walk: 0.9, run: 7.5, flee: 24, grp: [3, 6], cap: 12, r: 0.35, len: 0.8, stride: 1.0, legA: 0.7, gait: 'trot', bob: 0.05, graze: 0.8, climb: 1.8, cols: [0xd8d2c4, 0x9a9488, 0x6a5240, 0x3c3630], sc: [0.85, 1.05], name: 'una cabra' },
    jabali: { kind: 'brava', hp: 4, walk: 1.0, run: 7.8, aggro: 6, dmg: 13, reach: 1.35, wind: 0.32, cd: 1.3, grp: [2, 4], cap: 8, r: 0.4, len: 1.0, stride: 1.1, legA: 0.7, gait: 'trot', bob: 0.04, graze: 0.5, cols: [0x3a2e26, 0x4a3a2e, 0x2a2420], sc: [0.9, 1.1], name: 'un jabalí' },
    oso: { kind: 'brava', hp: 12, walk: 1.2, run: 8.2, aggro: 15, dmg: 26, reach: 2.1, wind: 0.45, cd: 1.6, grp: [1, 1], cap: 3, r: 0.8, len: 1.6, stride: 1.8, legA: 0.5, gait: 'gallop', bob: 0.06, graze: 0.55, cols: [0x4a3424, 0x3a2a1e, 0x2a221c], sc: [0.9, 1.1], big: true, name: 'un oso' },
    lobo: { kind: 'cazador', hp: 3, walk: 1.6, run: 8.8, aggro: 30, dmg: 9, reach: 1.5, wind: 0.28, cd: 1.2, grp: [3, 5], cap: 8, r: 0.35, len: 1.0, stride: 1.4, legA: 0.65, gait: 'gallop', bob: 0.05, graze: 0.5, cols: [0x8a8680, 0x6a6660, 0xb0aca4, 0x4a4642], sc: [0.92, 1.06], name: 'un lobo' },
    cocodrilo: { kind: 'acecho', hp: 10, walk: 0.55, run: 5.5, aggro: 7.5, dmg: 30, reach: 2.4, wind: 0.22, cd: 2.4, grp: [1, 3], cap: 5, r: 0.55, len: 2.6, stride: 0.9, legA: 0.55, gait: 'crawl', bob: 0, graze: 0, cols: [0x3c4630, 0x4a5236, 0x343c2c], sc: [0.85, 1.15], big: true, water: true, name: 'un cocodrilo' }
  };
  const IDS = Object.keys(SP);
  // (las patas: en qué fase va cada una; FL, FR, BL, BR)
  const GAIT = { trot: [0, Math.PI, Math.PI, 0], gallop: [0, 0.5, Math.PI, Math.PI + 0.5], hop: [0, 0, Math.PI, Math.PI], crawl: [0, Math.PI, Math.PI, 0] };

  // ---------------- las mallas (cada vértice con su parte: 0 cuerpo, 1-4 patas, 5 cabeza, 6 cola) ----------------
  // (con Mesher en modo «con huesos»: el número de hueso es la parte)
  function geo(id) {
    const M = new G.Mesher(true), piv = [];
    const P = (i, x, y, z) => { piv[i] = [x, y, z]; };
    for (let i = 0; i < 8; i++) piv[i] = [0, 0, 0];
    const leg = (i, x, y, z, w, h, d, c, hoof) => { P(i, x, y, z); M.box(x, y - h / 2, z, w, h, d, c, 0, i); if (hoof) M.box(x, 0.04, z + 0.01, w * 1.15, 0.08, d * 1.25, hoof, 0, i); };
    if (id === 'ciervo') {
      const C = 0x7e5a3c, L = 0xc8b098, D = 0x3a2a20;
      M.box(0, 1.0, 0, 0.42, 0.46, 1.05, C, 0, 0); M.box(0, 0.8, 0, 0.34, 0.1, 0.86, L, 0, 0); M.box(0, 1.02, -0.53, 0.3, 0.3, 0.03, 0xe8e2d6, 0, 0);
      P(5, 0, 1.1, 0.42);
      M.box(0, 1.34, 0.56, 0.19, 0.55, 0.22, C, 0, 5, 0.55); M.box(0, 1.6, 0.74, 0.17, 0.19, 0.32, C, 0, 5, 0.25); M.box(0, 1.54, 0.92, 0.11, 0.11, 0.12, D, 0, 5);
      for (const s of [-1, 1]) { M.box(s * 0.11, 1.72, 0.66, 0.05, 0.14, 0.03, C, s * 0.5, 5, 0, s * 0.6); M.cyl(s * 0.07, 1.86, 0.66, 0.018, 0.022, 0.32, 0xd8ccb0, 5, 5, -0.2, 0, s * 0.35); M.cyl(s * 0.15, 1.98, 0.62, 0.014, 0.016, 0.2, 0xd8ccb0, 5, 5, -0.5, 0, s * 0.9); }
      for (const [i, x, z] of [[1, 0.13, 0.38], [2, -0.13, 0.38], [3, 0.13, -0.38], [4, -0.13, -0.38]]) leg(i, x, 0.95, z, 0.08, 0.95, 0.09, C, D);
      P(6, 0, 1.18, -0.52); M.box(0, 1.1, -0.56, 0.09, 0.17, 0.06, 0xf0ece2, 0, 6);
    } else if (id === 'caballo') {
      const C = 0x6a4028, D = 0x2a2220;
      M.box(0, 1.25, 0, 0.5, 0.58, 1.45, C, 0, 0); M.box(0, 1.3, -0.62, 0.48, 0.52, 0.3, C, 0, 0);
      P(5, 0, 1.42, 0.6);
      M.box(0, 1.76, 0.82, 0.24, 0.82, 0.32, C, 0, 5, 0.6); M.box(0, 1.86, 0.68, 0.06, 0.82, 0.12, D, 0, 5, 0.6);
      M.box(0, 2.06, 1.1, 0.22, 0.24, 0.56, C, 0, 5, 0.75); M.box(0, 1.88, 1.3, 0.18, 0.16, 0.18, 0x3a2a20, 0, 5, 0.75);
      for (const s of [-1, 1]) M.box(s * 0.07, 2.27, 0.98, 0.05, 0.13, 0.05, C, 0, 5);
      for (const [i, x, z] of [[1, 0.16, 0.56], [2, -0.16, 0.56], [3, 0.16, -0.56], [4, -0.16, -0.56]]) leg(i, x, 1.15, z, 0.12, 1.15, 0.13, C, D);
      P(6, 0, 1.45, -0.75); M.box(0, 1.08, -0.86, 0.11, 0.78, 0.1, D, 0, 6, 0.25);
    } else if (id === 'conejo') {
      const C = 0x8a7a64, L = 0xe0d8c8;
      M.sphere(0, 0.17, 0, 0.13, 0.13, 0.18, C, 0, 0); M.sphere(0, 0.2, -0.17, 0.05, 0.05, 0.05, L, 0, 0);
      P(5, 0, 0.22, 0.1);
      M.sphere(0, 0.27, 0.15, 0.08, 0.08, 0.09, C, 0, 5);
      for (const s of [-1, 1]) M.box(s * 0.035, 0.42, 0.12, 0.035, 0.18, 0.02, C, 0, 5, -0.25, s * 0.15);
      for (const [i, x, z, h] of [[1, 0.05, 0.08, 0.1], [2, -0.05, 0.08, 0.1], [3, 0.07, -0.08, 0.13], [4, -0.07, -0.08, 0.13]]) leg(i, x, h, z, 0.04, h, i > 2 ? 0.12 : 0.04, C);
    } else if (id === 'cabra') {
      const C = 0xd8d2c4, D = 0x3a3430, H = 0x8a7a64;
      M.box(0, 0.62, 0, 0.34, 0.38, 0.72, C, 0, 0); M.box(0, 0.78, 0.0, 0.3, 0.06, 0.7, C, 0, 0);
      P(5, 0, 0.74, 0.3);
      M.box(0, 0.86, 0.4, 0.14, 0.3, 0.16, C, 0, 5, 0.35); M.box(0, 0.98, 0.52, 0.14, 0.15, 0.26, C, 0, 5, 0.3); M.box(0, 0.86, 0.6, 0.05, 0.14, 0.05, H, 0, 5);
      for (const s of [-1, 1]) { M.cone(s * 0.05, 1.14, 0.44, 0.03, 0.24, H, 5, -0.9, 0, s * 0.18, 5); M.box(s * 0.09, 1.02, 0.45, 0.08, 0.04, 0.03, C, 0, 5); }
      for (const [i, x, z] of [[1, 0.1, 0.25], [2, -0.1, 0.25], [3, 0.1, -0.25], [4, -0.1, -0.25]]) leg(i, x, 0.58, z, 0.07, 0.58, 0.07, C, D);
      P(6, 0, 0.78, -0.36); M.box(0, 0.84, -0.38, 0.06, 0.12, 0.05, C, 0, 6, -0.6);
    } else if (id === 'jabali') {
      const C = 0x3a2e26, D = 0x1e1a16;
      M.box(0, 0.58, 0, 0.42, 0.52, 0.95, C, 0, 0); M.box(0, 0.86, 0.1, 0.12, 0.1, 0.8, D, 0, 0);
      P(5, 0, 0.62, 0.42);
      M.box(0, 0.54, 0.62, 0.32, 0.34, 0.42, C, 0, 5, 0.3); M.box(0, 0.42, 0.86, 0.18, 0.14, 0.12, 0x5a4a40, 0, 5);
      for (const s of [-1, 1]) { M.cone(s * 0.1, 0.46, 0.86, 0.02, 0.1, 0xe8e0d0, 4, -1.2, 0, 0, 5); M.box(s * 0.12, 0.76, 0.52, 0.05, 0.1, 0.04, C, 0, 5); }
      for (const [i, x, z] of [[1, 0.13, 0.3], [2, -0.13, 0.3], [3, 0.13, -0.3], [4, -0.13, -0.3]]) leg(i, x, 0.42, z, 0.1, 0.42, 0.1, C, D);
      P(6, 0, 0.66, -0.48); M.box(0, 0.58, -0.5, 0.03, 0.16, 0.03, C, 0, 6);
    } else if (id === 'oso') {
      const C = 0x4a3424, L = 0x7a6048, D = 0x22201c;
      M.box(0, 0.95, 0, 0.8, 0.78, 1.55, C, 0, 0); M.box(0, 1.3, 0.38, 0.62, 0.32, 0.5, C, 0, 0);
      P(5, 0, 1.05, 0.72);
      M.box(0, 1.0, 0.98, 0.46, 0.42, 0.42, C, 0, 5); M.box(0, 0.92, 1.24, 0.22, 0.2, 0.2, L, 0, 5); M.box(0, 0.94, 1.35, 0.1, 0.08, 0.04, D, 0, 5);
      for (const s of [-1, 1]) M.box(s * 0.17, 1.25, 0.92, 0.1, 0.1, 0.06, C, 0, 5);
      for (const [i, x, z] of [[1, 0.26, 0.52], [2, -0.26, 0.52], [3, 0.26, -0.52], [4, -0.26, -0.52]]) leg(i, x, 0.78, z, 0.24, 0.78, 0.26, C, D);
      P(6, 0, 1.0, -0.78); M.box(0, 0.98, -0.8, 0.1, 0.1, 0.08, C, 0, 6);
    } else if (id === 'lobo') {
      const C = 0x8a8680, L = 0xc8c4bc, D = 0x2a2826;
      M.box(0, 0.62, 0, 0.3, 0.34, 0.9, C, 0, 0); M.box(0, 0.56, 0.1, 0.26, 0.1, 0.6, L, 0, 0); M.box(0, 0.68, 0.3, 0.34, 0.3, 0.3, C, 0, 0);
      P(5, 0, 0.72, 0.42);
      M.box(0, 0.78, 0.5, 0.2, 0.24, 0.22, C, 0, 5, 0.3); M.box(0, 0.8, 0.64, 0.22, 0.2, 0.24, C, 0, 5); M.box(0, 0.75, 0.82, 0.12, 0.11, 0.18, L, 0, 5); M.box(0, 0.77, 0.92, 0.06, 0.05, 0.03, D, 0, 5);
      for (const s of [-1, 1]) M.cone(s * 0.07, 0.96, 0.6, 0.045, 0.14, C, 4, 0, 0, 0, 5);
      for (const [i, x, z] of [[1, 0.1, 0.32], [2, -0.1, 0.32], [3, 0.1, -0.32], [4, -0.1, -0.32]]) leg(i, x, 0.55, z, 0.07, 0.55, 0.08, C, D);
      P(6, 0, 0.7, -0.45); M.box(0, 0.55, -0.64, 0.11, 0.11, 0.44, C, 0, 6, -0.65); M.box(0, 0.41, -0.84, 0.08, 0.08, 0.12, L, 0, 6, -0.65);
    } else if (id === 'cocodrilo') {
      const C = 0x3c4630, L = 0x7a7a58, D = 0x262c20;
      M.box(0, 0.24, 0, 0.62, 0.3, 1.5, C, 0, 0); M.box(0, 0.1, 0, 0.56, 0.08, 1.4, L, 0, 0);
      for (let k = -3; k <= 3; k++) for (const s of [-1, 1]) M.box(s * 0.14, 0.41, k * 0.2, 0.08, 0.06, 0.12, D, 0, 0);
      M.box(0, 0.12, 1.12, 0.32, 0.1, 0.72, C, 0, 0);                                   // (la mandíbula de abajo, quieta)
      P(5, 0, 0.24, 0.76);
      M.box(0, 0.25, 1.14, 0.36, 0.13, 0.82, C, 0, 5); for (const s of [-1, 1]) M.box(s * 0.11, 0.35, 0.86, 0.09, 0.07, 0.1, D, 0, 5);
      for (let k = 0; k < 6; k++) for (const s of [-1, 1]) M.box(s * 0.15, 0.17, 0.9 + k * 0.11, 0.015, 0.05, 0.02, 0xd8d0b8, 0, 5);
      for (const [i, x, z] of [[1, 0.3, 0.5], [2, -0.3, 0.5], [3, 0.3, -0.5], [4, -0.3, -0.5]]) { P(i, x, 0.2, z); M.box(x * 1.5, 0.13, z, 0.32, 0.11, 0.13, C, 0, i); M.box(x * 1.95, 0.04, z + 0.06, 0.14, 0.06, 0.18, D, 0, i); }
      P(6, 0, 0.22, -0.74);
      M.box(0, 0.2, -1.25, 0.42, 0.24, 1.05, C, 0, 6); M.box(0, 0.16, -2.1, 0.24, 0.16, 0.75, C, 0, 6); M.box(0, 0.33, -1.6, 0.06, 0.08, 1.4, D, 0, 6);
    }
    const g = M.build();
    // (la parte de cada vértice: del índice de hueso; los huesos de verdad no se usan)
    const si = g.attributes.skinIndex, n = si.count, part = new Float32Array(n);
    for (let i = 0; i < n; i++) part[i] = si.getX(i);
    g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight');
    g.setAttribute('apart', new THREE.BufferAttribute(part, 1));
    return { g, piv };
  }
  // las aves: el cuerpo y dos alas (partes 1 y 2, giran sobre el eje largo del cuerpo)
  function birdGeo(gull) {
    const M = new G.Mesher(true), piv = [];
    for (let i = 0; i < 8; i++) piv[i] = [0, 0, 0];
    const C = gull ? 0xe8e6e0 : 0x26262a, W = gull ? 0xb8bcc0 : 0x1e1e22, T = gull ? 0x3a3a3a : 0x1a1a1e;
    M.sphere(0, 0, 0, 0.08, 0.07, 0.2, C, 0, 0); M.sphere(0, 0.03, 0.17, 0.05, 0.05, 0.06, C, 0, 0); M.cone(0, 0.02, 0.25, 0.018, 0.07, gull ? 0xe0b040 : 0x2a2a2a, 4, Math.PI / 2, 0, 0, 0);
    M.box(0, 0, -0.2, 0.12, 0.015, 0.12, W, 0, 0);
    piv[1] = [0.05, 0.01, 0]; piv[2] = [-0.05, 0.01, 0];
    for (const [i, s] of [[1, 1], [2, -1]]) { M.box(s * 0.22, 0.01, 0.02, 0.36, 0.015, 0.16, W, 0, i); M.box(s * 0.43, 0.005, -0.01, 0.12, 0.012, 0.11, T, 0, i); }
    const g = M.build(), si = g.attributes.skinIndex, n = si.count, part = new Float32Array(n);
    for (let i = 0; i < n; i++) part[i] = si.getX(i);
    g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight');
    g.setAttribute('apart', new THREE.BufferAttribute(part, 1));
    return { g, piv };
  }

  // ---------------- el sombreador: cada parte gira en su articulación ----------------
  const VDECL = [
    'attribute float apart;', 'attribute vec4 aanim;',
    'uniform vec3 uPiv[7];', 'uniform vec4 uLegOff;', 'uniform float uLegA;', 'uniform float uLegAxis;', 'uniform float uTailA;',
    'mat3 faRX( float a ) { float c = cos( a ), s = sin( a ); return mat3( 1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c ); }',
    'mat3 faRY( float a ) { float c = cos( a ), s = sin( a ); return mat3( c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c ); }',
    'mat3 faRZ( float a ) { float c = cos( a ), s = sin( a ); return mat3( c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0 ); }'].join('\n');
  const VNORM = [
    'int faI = int( apart + 0.5 );',
    'mat3 faR = mat3( 1.0 );',
    'vec3 faP = vec3( 0.0 );',
    'if ( faI >= 1 && faI <= 4 ) {',
    '  float off = faI == 1 ? uLegOff.x : ( faI == 2 ? uLegOff.y : ( faI == 3 ? uLegOff.z : uLegOff.w ) );',
    '  float a = sin( aanim.x + off ) * aanim.y * uLegA;',
    '  faR = uLegAxis > 1.5 ? faRZ( a ) : ( uLegAxis > 0.5 ? faRY( a ) : faRX( a ) );',
    '  faP = faI == 1 ? uPiv[ 1 ] : ( faI == 2 ? uPiv[ 2 ] : ( faI == 3 ? uPiv[ 3 ] : uPiv[ 4 ] ) );',
    '} else if ( faI == 5 ) { faR = faRX( aanim.z ); faP = uPiv[ 5 ]; }',
    'else if ( faI == 6 ) { faR = faRY( sin( aanim.x * 0.5 ) * ( 0.2 + aanim.y * 0.25 ) * uTailA + aanim.w ); faP = uPiv[ 6 ]; }',
    'vec3 objectNormal = faR * vec3( normal );',
    '#ifdef USE_TANGENT', 'vec3 objectTangent = vec3( tangent.xyz );', '#endif'].join('\n');
  const VPOS = 'vec3 transformed = faR * ( vec3( position ) - faP ) + faP;';
  function material(s, piv) {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    const un = { uPiv: { value: piv.slice(0, 7).map((p) => new THREE.Vector3(p[0], p[1], p[2])) }, uLegOff: { value: s.bird ? new THREE.Vector4(0, Math.PI, 0, 0) : new THREE.Vector4(...(GAIT[s.gait] || GAIT.trot)) },
      uLegA: { value: s.legA }, uLegAxis: { value: s.gait === 'crawl' ? 1 : (s.bird ? 2 : 0) }, uTailA: { value: s.gait === 'crawl' ? 1.6 : 1 } };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, un);
      sh.vertexShader = VDECL + '\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', VNORM).replace('#include <begin_vertex>', VPOS);
      if (G.Flash && G.Flash.patch) G.Flash.patch(sh);
    };
    m.customProgramCacheKey = () => 'fauna' + (s.bird ? 'b' : '');
    return m;
  }
  function makeMesh(def, cap, s) {
    const g = def.g;
    const an = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    an.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aanim', an);
    const mesh = new THREE.InstancedMesh(g, material(s, def.piv), cap);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true;
    mesh.name = 'fauna_' + (s.id || 'ave');
    return { mesh, an };
  }

  // ---------------- el estado ----------------
  let scene = null, meshes = {}, shadow = null, groups = [], animals = [], birds = [], flocks = [], spawnT = 0, noiseHooked = false;
  const MAX_GROUPS = 9, DESPAWN = 360;
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
  const T = () => G.Terra;
  let curP = null;
  const player = () => curP || (G.debug && G.debug.player);

  // el nivel del agua (el mar, el lago o la cinta del río)
  function wat(x, z) {
    const t = T(), w = t.water(x, z), rv = t.RIVER && t.RIVER.at ? t.RIVER.at(x, z) : null;
    return rv && rv.d < 10 ? Math.max(w, rv.floor + 0.55) : w;
  }
  // dónde puede pisar (o nadar) cada uno (el río, poco hondo, se vadea)
  function okAt(s, x, z, r) {
    const t = T();
    if (!t.inMap(x, z)) return false;
    const h = t.ground(x, z), w = wat(x, z);
    if (h < w - 0.6 && !s.water) return false;
    if (h < w - 2.5) return false;
    if (t.slope(x, z) > (s.climb || 0.9)) return false;
    if (t.cityDist(x, z) < 30) return false;
    if (G.Pegados && G.Pegados.near(x, z, 2)) return false;
    if (G.TerraRuins && G.TerraRuins.hit && G.TerraRuins.hit(x, z, r)) return false;
    if (G.TerraTrees && G.TerraTrees.hit && G.TerraTrees.hit(x, z, r * 0.6)) return false;
    return true;
  }
  // qué especies caben en (x, z), con su peso
  function weights(x, z) {
    const t = T(), h = t.ground(x, z);
    const B = t.biome(x, z, h, {}), sl = t.slope(x, z);
    const llan = Math.max(0, 1 - (B.bosque + B.pinar + B.marisma + B.arrasado + B.paramo + B.otono + B.nieve));
    // ¿agua cerca? para los cocodrilos: el lago, el río o, en la marisma, los caños del mar
    let shore = 0;
    if (h < 14) for (let k = 0; k < 8 && !shore; k++) {
      const a = k / 8 * TAU, qx = x + Math.sin(a) * 18, qz = z + Math.cos(a) * 18, qw = wat(qx, qz);
      if (t.ground(qx, qz) < qw - 0.3 && (qw > 0.2 || B.marisma > 0.3)) shore = 1;
    }
    const out = {
      ciervo: llan * 0.8 + B.bosque * 1.2 + B.otono * 1.2 + B.pinar * 0.3,
      caballo: (llan * 1.1 + B.otono * 0.3) * (h < 45 && sl < 0.22 ? 1 : 0),
      conejo: llan * 0.8 + B.otono * 0.5 + B.paramo * 0.3,
      cabra: B.pinar * 0.8 + B.nieve * 1.1 + B.paramo * 0.5 + (sl > 0.3 || h > 55 ? 1.1 : 0),
      jabali: B.bosque * 1.0 + B.pinar * 0.5 + B.otono * 0.7,
      oso: B.bosque * 0.5 + B.pinar * 0.32 + B.nieve * 0.2,
      lobo: B.nieve * 1.5 + B.pinar * 0.8 + B.bosque * 0.2,
      cocodrilo: shore && h < 9 ? 1.2 + B.marisma * 1.5 : 0
    };
    if (B.arrasado > 0.5) { out.ciervo *= 0.2; out.caballo *= 0.2; out.cabra *= 0.3; }
    return out;
  }
  function pick(W) {
    let sum = 0;
    for (const k of IDS) { const cnt = animals.filter((a) => a.id === k && a.st !== 'dead').length; if (cnt >= SP[k].cap) W[k] = 0; sum += W[k] || 0; }
    if (sum <= 0.15) return null;
    let r = rnd() * Math.max(sum, 1.2);
    for (const k of IDS) { r -= W[k] || 0; if (r <= 0) return k; }
    return null;
  }
  function spawnGroup(px, pz, dMin, dMax) {
    const t = T();
    for (let tries = 0; tries < 6; tries++) {
      const a = rnd() * TAU, d = dMin + rnd() * (dMax - dMin), x = px + Math.sin(a) * d, z = pz + Math.cos(a) * d;
      if (!t.inMap(x, z) || t.cityDist(x, z) < 150 || (G.Pegados && G.Pegados.near(x, z, 30))) continue;
      const id = pick(weights(x, z));
      if (!id) continue;
      const s = SP[id];
      if (!okAt(s, x, z, s.r)) continue;
      const n = s.grp[0] + Math.floor(rnd() * (s.grp[1] - s.grp[0] + 1));
      const g = { id, s, cx: x, cz: z, tx: x, tz: z, wanderT: 4 + rnd() * 8, alarmT: 0, fx: 0, fz: 0, hunt: false, members: [] };
      const base = Math.floor(rnd() * s.cols.length);
      for (let i = 0; i < n; i++) {
        let ax = x, az = z, ok = i === 0;
        for (let k = 0; k < 6 && !ok; k++) { ax = x + (rnd() - 0.5) * 10; az = z + (rnd() - 0.5) * 10; ok = okAt(s, ax, az, s.r); }
        if (!ok) continue;
        const col = s.cols[(base + (rnd() < 0.7 ? 0 : 1 + Math.floor(rnd() * (s.cols.length - 1)))) % s.cols.length];
        const an = { id, s, g, x: ax, z: az, y: t.ground(ax, az), h: rnd() * TAU, ht: 0, v: 0, vt: 0, ph: rnd() * TAU, amp: 0, head: 0, headT: 0, tail: 0,
          hp: s.hp * (0.9 + rnd() * 0.2), st: 'idle', t: rnd() * 4, sc: s.sc[0] + rnd() * (s.sc[1] - s.sc[0]), col, atkT: 0, wind: -1, roll: 0, deadT: 0, hurtT: 0, blockT: 0, ox: (rnd() - 0.5) * 6, oz: (rnd() - 0.5) * 6, pitch: 0 };
        // (el cocodrilo, a veces ya en el agua)
        an.ht = an.h;
        g.members.push(an); animals.push(an);
      }
      if (g.members.length) { groups.push(g); return g; }
    }
    return null;
  }
  function removeGroup(g) {
    for (const a of g.members) { const i = animals.indexOf(a); if (i >= 0) animals.splice(i, 1); }
    groups.splice(groups.indexOf(g), 1);
  }

  // ---------------- los sustos y el daño ----------------
  function alarm(g, x, z, t) {
    if (g.s.kind === 'presa' || (g.s.kind !== 'cazador' && g.members.some((a) => a.hp < a.s.hp * 0.35))) { g.alarmT = Math.max(g.alarmT, t || 8); g.fx = x; g.fz = z; }
  }
  function anger(g) { if (g.s.kind !== 'presa') { g.hunt = true; g.huntT = 14; } }
  function kill(a) {
    a.st = 'dead'; a.v = 0; a.deadT = 0; a.rollDir = rnd() < 0.5 ? 1 : -1;
    const g = a.g;
    if (g.s.kind === 'presa') alarm(g, a.x, a.z, 10);
    // (la manada que pierde a la mitad, se va)
    if (g.s.kind === 'cazador' && g.members.filter((m) => m.st !== 'dead').length <= g.members.length / 2) { g.hunt = false; g.alarmT = 12; const P = player(); if (P) { g.fx = P.pos.x; g.fz = P.pos.z; } }
  }
  function hurt(a, dmg, fx, fz) {
    if (!a || a.st === 'dead') return false;
    a.hp -= dmg; a.hurtT = 0.35;
    const g = a.g;
    if (g.s.kind === 'presa') alarm(g, fx, fz, 10); else { anger(g); if (a.hp < a.s.hp * 0.35 && g.s.kind === 'brava') alarm(g, fx, fz, 9); }
    if (a.hp <= 0) { kill(a); return 'kill'; }
    return 'hit';
  }
  function scareAll(x, z, R) {
    for (const g of groups) { const d = Math.hypot(g.cx - x, g.cz - z); if (d < R) { if (g.s.kind === 'presa') alarm(g, x, z, 7 + rnd() * 5); else if (d < Math.min(18, R * 0.4)) anger(g); } }
    for (const f of flocks) if (Math.hypot(f.cx - x, f.cz - z) < R) f.scare = 6;
  }

  // ---------------- cada animal: qué hace ----------------
  function think(a, dt, P) {
    const s = a.s, g = a.g, px = P ? P.pos.x : 1e9, pz = P ? P.pos.z : 1e9;
    const dx = px - a.x, dz = pz - a.z, d = Math.hypot(dx, dz);
    const riding = !!(G.Moto && G.Moto.riding), crouch = P && P.stance === 'crouch', running = P && P.running;
    a.t -= dt; a.atkT -= dt; a.hurtT -= dt; a.blockT -= dt; a.ramT = (a.ramT || 0) - dt;
    // presas: te ven venir (agachada, de mucho más cerca; en la moto o corriendo, de más lejos)
    if (s.kind === 'presa' && P && !P.dead) {
      const fd = s.flee * (crouch ? 0.45 : 1) * (riding ? 1.6 : 1) * (running ? 1.3 : 1);
      if (d < fd) alarm(g, px, pz, 6 + rnd() * 4);
    }
    // los que se defienden y los que cazan: si te acercas demasiado, a por ti
    if ((s.kind === 'brava' || s.kind === 'cazador') && P && !P.dead && g.alarmT <= 0) {
      const ag = s.aggro * (crouch ? 0.6 : 1);
      if (d < ag) anger(g);
    }
    if (s.kind === 'acecho' && P && !P.dead && a.st !== 'lunge' && a.atkT <= 0 && d < s.aggro * (crouch ? 0.7 : 1)) { a.st = 'lunge'; a.t = 1.6; }
    // decidir
    if (g.alarmT > 0) {
      // huir: lejos de lo que asustó (todos juntos, cada uno con su desvío)
      const ax = a.x - g.fx, az = a.z - g.fz, L = Math.hypot(ax, az) || 1;
      a.ht = Math.atan2(ax / L + Math.sin(a.ph * 0.05 + a.ox) * 0.25, az / L + Math.cos(a.ph * 0.05 + a.oz) * 0.25);
      a.vt = s.run * (a.hp < s.hp * 0.35 ? 0.7 : 1); a.headT = -0.25; a.st = 'flee';
      return;
    }
    if (s.kind === 'acecho' && a.st === 'lunge') {
      a.ht = Math.atan2(dx, dz); a.vt = s.run; a.headT = -0.5;
      if (d < s.reach + 0.3 && a.atkT <= 0) bite(a, P, d);
      if (a.t <= 0 || d > s.aggro * 2.2) { a.st = 'idle'; a.t = 3 + rnd() * 4; a.atkT = 2; }
      return;
    }
    if (g.hunt && P && !P.dead) {
      g.huntT -= dt;
      if (g.huntT <= 0 || d > 55 || (riding && Math.abs(G.Moto.state.v) > 9 && d > 12)) { g.hunt = false; a.st = 'idle'; return; }
      // a por ti: los lobos te rodean un poco (cada uno por su lado); muy cerca, el ataque
      const side = s.kind === 'cazador' && d > 4 ? Math.sin(a.ox) * 0.6 : 0;
      a.ht = Math.atan2(dx, dz) + side;
      if (d < s.reach) { a.vt = 0; a.headT = -0.35; if (a.atkT <= 0 && a.wind < 0) { a.wind = s.wind; a.headT = -0.6; } }
      else { a.vt = Math.min(s.run, Math.max(0.6, (d - s.reach * 0.8) * 2.4)); a.headT = -0.15; }
      if (a.wind >= 0) { a.wind -= dt; if (a.wind < 0) { a.atkT = s.cd; if (d < s.reach + 0.6) bite(a, P, d); a.headT = 0.3; } }
      a.st = 'hunt';
      return;
    }
    // tranquilos: el grupo va de un sitio a otro sin prisa; cada uno pasta, mira o camina
    if (a.t <= 0) {
      const r = rnd();
      if (s.kind === 'acecho') { a.st = r < 0.75 ? 'idle' : 'walk'; a.t = 4 + rnd() * 10; }
      else if (r < 0.45) { a.st = 'graze'; a.t = 3 + rnd() * 7; }
      else if (r < 0.65) { a.st = 'idle'; a.t = 1.5 + rnd() * 3; }
      else { a.st = 'walk'; a.t = 3 + rnd() * 6; }
    }
    const gx = g.tx + a.ox - a.x, gz = g.tz + a.oz - a.z, gd = Math.hypot(gx, gz);
    if (a.st === 'walk' || gd > 14) { a.ht = Math.atan2(gx, gz); a.vt = gd > 1.2 ? (gd > 18 ? s.walk * 2.2 : s.walk) : 0; a.headT = 0; }
    else if (a.st === 'graze') { a.vt = 0; a.headT = s.graze; }
    else { a.vt = 0; a.headT = (s.kind === 'acecho') ? 0 : -0.1 + Math.sin(a.t * 0.7) * 0.15; }
  }
  // un ataque que llega: daño a la jugadora (y en la moto, igual)
  function bite(a, P, d) {
    if (!P || P.dead || d > a.s.reach + 0.8) return;
    a.atkT = a.s.cd;
    P.damage(a.s.dmg * (0.85 + rnd() * 0.3), 'Te mató ' + a.s.name + '.');
    if (G.Camera && G.Camera.shake) G.Camera.shake(Math.min(0.7, a.s.dmg / 40));
    if (G.Audio) G.Audio.play('hitPunch', { x: P.pos.x, z: P.pos.z, heavy: a.s.dmg > 15 });
    Snd.growl(a, true);
    // (un oso o un cocodrilo te tiran de la moto)
    if (G.Moto && G.Moto.riding && a.s.big && a.s.dmg > 20) G.Moto.dismount(P, true);
  }
  function move(a, dt) {
    const s = a.s;
    // girar hacia donde quiere (más despacio cuanto más rápido) y ajustar la velocidad
    const turn = (a.st === 'flee' || a.st === 'hunt' || a.st === 'lunge' ? 3.2 : 1.6) * (s.big ? 0.7 : 1);
    a.h += Math.max(-turn * dt, Math.min(turn * dt, angD(a.ht, a.h)));
    a.v += Math.max(-dt * 9, Math.min(dt * (s.run > 9 ? 7 : 5), a.vt - a.v));
    if (a.v > 0.01) {
      const fx = Math.sin(a.h), fz = Math.cos(a.h), nx = a.x + fx * a.v * dt, nz = a.z + fz * a.v * dt;
      if (okAt(s, nx + fx * s.len * 0.4, nz + fz * s.len * 0.4, s.r)) { a.x = nx; a.z = nz; }
      else { a.ht = a.h + (rnd() < 0.5 ? 1 : -1) * (1 + rnd()); a.h += Math.sign(angD(a.ht, a.h)) * 0.25; a.v *= 0.4; a.blockT = 0.5; }
    }
    // (no meterse dentro de la jugadora)
    const P = player();
    if (P) { const ex = a.x - P.pos.x, ez = a.z - P.pos.z, e = Math.hypot(ex, ez), m = Math.max(s.r + 0.35, s.len * 0.85 * a.sc); if (e < m && e > 0.01) { a.x += ex / e * (m - e); a.z += ez / e * (m - e); } }
    const t = T(), gy = t.ground(a.x, a.z), w = wat(a.x, a.z);
    // en el agua: nada (el cocodrilo, con solo los ojos y el lomo fuera); los demás vadean
    a.swim = !!s.water && gy < w - 0.3;
    const ty = a.swim ? w - 0.2 * a.sc : gy;
    a.y += (ty - a.y) * Math.min(1, dt * 12);
    // el paso
    a.ph += (a.v / (s.stride * a.sc)) * TAU * dt * (s.gait === 'hop' ? 0.8 : 1);
    a.amp += (Math.min(1.25, a.v / Math.max(0.5, s.walk) * (a.v > s.walk * 2 ? 0.55 : 0.75)) - a.amp) * Math.min(1, dt * 5);
    a.head += (a.headT - a.head) * Math.min(1, dt * 4);
    // la inclinación del suelo bajo él (morro arriba en las subidas)
    const L = s.len * a.sc * 0.5, fx = Math.sin(a.h), fz = Math.cos(a.h);
    const pt = Math.atan2(t.ground(a.x - fx * L, a.z - fz * L) - t.ground(a.x + fx * L, a.z + fz * L), 2 * L);
    a.pitch += (Math.max(-0.5, Math.min(0.5, a.swim ? 0 : pt)) - a.pitch) * Math.min(1, dt * 6);
  }

  // ---------------- las aves: bandadas que dan vueltas (gaviotas en la costa, cuervos en lo quemado y el llano) ----------------
  function spawnFlock(px, pz) {
    const t = T();
    for (let k = 0; k < 5; k++) {
      const a = rnd() * TAU, d = 60 + rnd() * 160, x = px + Math.sin(a) * d, z = pz + Math.cos(a) * d;
      if (!t.inMap(x, z)) continue;
      const h = t.ground(x, z), B = t.biome(x, z, Math.max(0, h), {});
      const i = Math.round((x - t.X0) / t.STEP), j = Math.round((z - t.Z0) / t.STEP), sand = t.sand ? t.sand[j * t.NX + i] || 0 : 0;
      const gull = sand > 40 || h < 0.5;
      if (!gull && !(B.arrasado > 0.3 || rnd() < 0.25)) continue;
      const dir = rnd() < 0.5 ? 1 : -1, n = 4 + Math.floor(rnd() * 6), f = { gull, cx: x, cz: z, y0: Math.max(0, h) + 14 + rnd() * 14, R: 10 + rnd() * 14, scare: 0, vx: (rnd() - 0.5) * 1.2, vz: (rnd() - 0.5) * 1.2, members: [] };
      for (let m = 0; m < n; m++) {
        const b = { f, ang: rnd() * TAU, w: (0.3 + rnd() * 0.25) * dir, r: f.R * (0.6 + rnd() * 0.6), dy: (rnd() - 0.5) * 6, ph: rnd() * TAU, glide: rnd() * 4, x, y: f.y0, z, h: 0, roll: 0, amp: 1 };
        f.members.push(b); birds.push(b);
      }
      flocks.push(f);
      return;
    }
  }
  function updateBirds(dt, P) {
    for (const f of flocks) {
      f.cx += f.vx * dt; f.cz += f.vz * dt;
      if (f.scare > 0) f.scare -= dt;
      const up = f.scare > 0 ? 12 : 0;
      for (const b of f.members) {
        b.ang += b.w * dt * (f.scare > 0 ? 1.8 : 1);
        b.glide -= dt;
        const flap = b.glide > 0 ? 0.15 : 1;
        if (b.glide < -2.5 - rnd()) b.glide = 2 + rnd() * 4;
        const x = f.cx + Math.sin(b.ang) * b.r, z = f.cz + Math.cos(b.ang) * b.r, y = f.y0 + b.dy + up + Math.sin(b.ang * 2 + b.ph) * 1.5;
        b.h = Math.atan2(x - b.x, z - b.z) || b.h;
        b.x = x; b.z = z; b.y += (y - b.y) * Math.min(1, dt * 2);
        b.ph += dt * (f.f || 11) * flap;
        b.amp = 0.15 + flap * 0.85;
        b.roll = -Math.sign(b.w) * 0.35;
      }
    }
  }

  // ---------------- los sonidos (sintetizados: un gruñido, un bufido, un balido corto) ----------------
  const Snd = {
    ok() { const A = G.Audio; return !!(A && A.ctx && A.busOf && A.busOf('fx')); },
    growl(a, hit) {
      if (!this.ok()) return;
      const P = player(); if (!P) return;
      const d = Math.hypot(a.x - P.pos.x, a.z - P.pos.z);
      if (d > 45) return;
      const A = G.Audio, ctx = A.ctx, out = A.busOf('fx'), t = ctx.currentTime, vol = Math.max(0, 1 - d / 45) * (hit ? 0.5 : 0.32);
      const big = a.s.big, f0 = a.id === 'lobo' ? 210 : a.id === 'jabali' ? 140 : big ? 70 : 120;
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0 * 1.3, t); o.frequency.exponentialRampToValueAtTime(f0, t + 0.5);
      const lfo = ctx.createOscillator(); lfo.frequency.value = 23; const lg = ctx.createGain(); lg.gain.value = f0 * 0.25; lfo.connect(lg); lg.connect(o.frequency);
      const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = big ? 520 : 900;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol + 0.001, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + (big ? 0.9 : 0.5));
      o.connect(fl); fl.connect(g); g.connect(out); o.start(t); lfo.start(t); o.stop(t + 1); lfo.stop(t + 1);
    }
  };

  // ---------------- dibujar ----------------
  function shadowMesh(cap) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const x = cv.getContext('2d');
    if (x) { const gr = x.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); }
    const tex = new THREE.CanvasTexture(cv);
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, color: 0xffffff }), cap);
    m.count = 0; m.frustumCulled = false; m.renderOrder = 1; m.name = 'fauna_sombras';
    m.userData.tex = tex;
    return m;
  }
  function draw(camP) {
    const cnt = {};
    for (const k in meshes) cnt[k] = 0;
    let ns = 0;
    for (const a of animals) {
      const M = meshes[a.id];
      if (!M || cnt[a.id] >= M.cap) continue;
      const dx = a.x - camP.x, dz = a.z - camP.z;
      if (dx * dx + dz * dz > 520 * 520) continue;
      const i = cnt[a.id]++, s = a.s;
      // (el paso sube y baja el cuerpo; muerto, se tumba de lado)
      let bob = 0;
      if (s.gait === 'hop') bob = Math.abs(Math.sin(a.ph * 0.5)) * s.bob * Math.min(1, a.amp);
      else bob = (a.v > s.walk * 2 ? Math.abs(Math.sin(a.ph)) : Math.sin(a.ph * 2) * 0.5 + 0.5) * s.bob * a.amp;
      const roll = a.st === 'dead' ? Math.min(1, a.deadT * 3) * 1.45 * a.rollDir : 0;
      const dropY = a.st === 'dead' ? -Math.min(1, a.deadT * 3) * (s.big ? 0.35 : 0.2) * a.sc * (s.gait === 'crawl' ? 0 : 1) : 0;
      _e.set(a.st === 'dead' ? 0 : a.pitch, a.h, roll);
      _q.setFromEuler(_e);
      _m.compose(_p.set(a.x, a.y + bob + dropY, a.z), _q, _s.set(a.sc, a.sc, a.sc));
      M.mesh.setMatrixAt(i, _m);
      const c = a.lin || (a.lin = G.Mesher.lin(a.col)), b = M.base;
      M.mesh.instanceColor.setXYZ(i, Math.min(3, c.r / b.r), Math.min(3, c.g / b.g), Math.min(3, c.b / b.b));
      const hurt = a.hurtT > 0 ? 1 : 0;
      M.an.setXYZW(i, a.ph, a.st === 'dead' ? 0 : a.amp, a.st === 'dead' ? 0.4 : a.head + hurt * -0.3, a.st === 'dead' ? 0 : Math.sin(a.ph * 0.13) * 0.1);
      // la sombra
      if (shadow && ns < shadow.userData.cap && !a.swim) {
        const r = (s.r * 2.6 + s.len * 0.6) * a.sc;
        _m.compose(_p.set(a.x, T().ground(a.x, a.z) + 0.05, a.z), _q.setFromAxisAngle(_s.set(0, 1, 0), a.h), _s.set(r * 0.75, 1, r * 1.1));
        shadow.setMatrixAt(ns++, _m);
      }
    }
    for (const k in meshes) {
      const M = meshes[k];
      M.mesh.count = cnt[k];
      M.mesh.instanceMatrix.needsUpdate = true; M.mesh.instanceColor.needsUpdate = true; M.an.needsUpdate = true;
    }
    if (shadow) { shadow.count = ns; shadow.instanceMatrix.needsUpdate = true; }
    // las aves
    const BM = meshes._gull, BC = meshes._crow, nb = { g: 0, c: 0 };
    for (const b of birds) {
      const M = b.f.gull ? BM : BC, key = b.f.gull ? 'g' : 'c';
      if (!M || nb[key] >= M.cap) continue;
      const i = nb[key]++;
      _e.set(0, b.h, b.roll); _q.setFromEuler(_e);
      const sc = b.f.gull ? 1.6 : 1.3;
      _m.compose(_p.set(b.x, b.y, b.z), _q, _s.set(sc, sc, sc));
      M.mesh.setMatrixAt(i, _m);
      M.an.setXYZW(i, b.ph, b.amp, 0, 0);
    }
    if (BM) { BM.mesh.count = nb.g; BM.mesh.instanceMatrix.needsUpdate = true; BM.an.needsUpdate = true; }
    if (BC) { BC.mesh.count = nb.c; BC.mesh.instanceMatrix.needsUpdate = true; BC.an.needsUpdate = true; }
  }

  // ---------------- la API ----------------
  const _o = new THREE.Vector3();
  const Fauna = {
    SP,
    get active() { return !!scene; },
    get animals() { return animals; },
    get groups() { return groups; },
    init(sc) {
      Fauna.dispose();
      scene = sc;
      for (const id of IDS) {
        const s = SP[id];
        s.id = id;
        const d = geo(id), cap = Math.min(24, s.cap + 4);
        const m = makeMesh(d, cap, s);
        m.cap = cap; m.base = G.Mesher.lin(s.cols[0]);
        meshes[id] = m; scene.add(m.mesh);
      }
      for (const [k, gull] of [['_gull', true], ['_crow', false]]) {
        // (las alas: abren y cierran a la vez, en espejo; giran sobre el eje largo del cuerpo)
        const d = birdGeo(gull), cap = 40, m = makeMesh(d, cap, { id: k, gait: 'trot', legA: 0.75, bird: true });
        m.cap = cap;
        meshes[k] = m; scene.add(m.mesh);
      }
      shadow = shadowMesh(64); shadow.userData.cap = 64; scene.add(shadow);
      groups = []; animals = []; birds = []; flocks = []; spawnT = 0;
      if (!noiseHooked && G.World && G.World.onNoise) {
        noiseHooked = true;
        // (los ruidos del mundo: lo que rompe, los golpes; los más fuertes asustan)
        G.World.onNoise((x, z, r) => { if (scene && r >= 12) scareAll(x, z, r * 2.2); });
      }
    },
    // cada fotograma (G.Mundo)
    update(dt, cam, pl) {
      if (!scene) return;
      if (pl) curP = pl;
      if (!(dt > 0)) return;                                               // (en pausa: todo quieto)
      dt = Math.min(dt, 0.05);
      const P = player(), px = P ? P.pos.x : cam.position.x, pz = P ? P.pos.z : cam.position.z;
      // que haya vida alrededor (lejos de la vista) y se vaya lo que queda atrás
      spawnT -= dt;
      if (spawnT <= 0) {
        spawnT = 0.8;
        if (groups.length < MAX_GROUPS) spawnGroup(px, pz, animals.length < 8 ? 90 : 150, 270);
        for (let i = groups.length - 1; i >= 0; i--) {
          const g = groups[i];
          if (Math.hypot(g.cx - px, g.cz - pz) > DESPAWN || g.members.every((a) => a.st === 'dead' && a.deadT > 120)) removeGroup(g);
        }
        if (flocks.length < 3 && rnd() < 0.3) spawnFlock(px, pz);
        for (let i = flocks.length - 1; i >= 0; i--) if (Math.hypot(flocks[i].cx - px, flocks[i].cz - pz) > 420) { for (const b of flocks[i].members) birds.splice(birds.indexOf(b), 1); flocks.splice(i, 1); }
      }
      // los grupos: el sitio al que van, el susto que se pasa
      for (const g of groups) {
        const live = g.members.filter((a) => a.st !== 'dead');
        if (live.length) { g.cx = live.reduce((s, a) => s + a.x, 0) / live.length; g.cz = live.reduce((s, a) => s + a.z, 0) / live.length; }
        if (g.alarmT > 0) g.alarmT -= dt;
        g.wanderT -= dt;
        if (g.wanderT <= 0) {
          g.wanderT = 12 + rnd() * 18;
          for (let k = 0; k < 4; k++) { const a = rnd() * TAU, d = 15 + rnd() * 45, x = g.cx + Math.sin(a) * d, z = g.cz + Math.cos(a) * d; if (okAt(g.s, x, z, g.s.r)) { g.tx = x; g.tz = z; break; } }
        }
        if (g.alarmT > 0) { g.tx = g.cx; g.tz = g.cz; }
      }
      // la moto asusta (el motor se oye) a las presas cercanas
      if (G.Moto && G.Moto.riding && Math.abs(G.Moto.state.v) > 4) for (const g of groups) if (g.s.kind === 'presa' && Math.hypot(g.cx - px, g.cz - pz) < 45) alarm(g, px, pz, 6);
      for (const a of animals) {
        if (a.st === 'dead') { a.deadT += dt; a.v = 0; continue; }
        const dd = Math.abs(a.x - px) + Math.abs(a.z - pz);
        if (dd > 300) continue;                                            // (lejos: quietos)
        think(a, dt, P);
        move(a, dt);
        if (a.st === 'hunt' && rnd() < dt * 0.25) Snd.growl(a, false);
      }
      updateBirds(dt, P);
      draw(cam.position);
    },
    // un disparo: asusta a todo lo de alrededor
    shot(x, z) { if (scene) scareAll(x, z, 130); },
    scare(x, z, R) { if (scene) scareAll(x, z, R || 60); },
    // el rayo de una bala o una flecha: el animal más cercano que corta entre t0 y t1 (el cuerpo y la cabeza, como
    // dos esferas). { t, a, part } o null
    rayT(o, d, t0, t1) {
      if (!scene) return null;
      let best = null;
      for (const a of animals) {
        if (a.st === 'dead') continue;
        const s = a.s, sc = a.sc, fx = Math.sin(a.h), fz = Math.cos(a.h);
        const hy = (s.gait === 'crawl' ? 0.25 : s.gait === 'hop' ? 0.17 : (s.big ? 1.0 : 0.6)) * sc;
        const parts = [[a.x, a.y + hy, a.z, (s.r + 0.08) * sc * 1.1, 'body'], [a.x + fx * s.len * 0.55 * sc, a.y + hy * (s.gait === 'crawl' ? 1 : 1.25), a.z + fz * s.len * 0.55 * sc, Math.max(0.12, s.r * 0.55) * sc, 'head']];
        if (s.len > 1.3) parts.push([a.x - fx * s.len * 0.3 * sc, a.y + hy, a.z - fz * s.len * 0.3 * sc, (s.r + 0.05) * sc, 'body']);
        for (const [cx, cy, cz, r, part] of parts) {
          const ox = o.x - cx, oy = o.y - cy, oz = o.z - cz;
          const b = ox * d.x + oy * d.y + oz * d.z, c = ox * ox + oy * oy + oz * oz - r * r, disc = b * b - c;
          if (disc < 0) continue;
          const t = -b - Math.sqrt(disc);
          if (t > t0 && t < t1 && (!best || t < best.t)) best = { t, a, part };
        }
      }
      return best;
    },
    // un golpe que le llega (bala, flecha, golpe): el daño, quién lo hizo (para que huya o vaya a por ti)
    hit(a, dmg, part, fx, fz) {
      const r = hurt(a, dmg * (part === 'head' ? 2.2 : 1), fx, fz);
      if (r) Snd.growl(a, true);
      return r;
    },
    // un golpe cuerpo a cuerpo (combat.js): lo que haya delante, al alcance
    melee(P, range, arc, dmg) {
      if (!scene || !P) return 0;
      let n = 0;
      const fx = Math.sin(P.facing), fz = Math.cos(P.facing);
      for (const a of animals) {
        if (a.st === 'dead') continue;
        const dx = a.x - P.pos.x, dz = a.z - P.pos.z, d = Math.hypot(dx, dz);
        if (d > range + a.s.r * a.sc + 0.3) continue;
        if ((dx * fx + dz * fz) / (d || 1) < Math.cos(arc)) continue;
        hurt(a, dmg, P.pos.x, P.pos.z); n++;
        if (G.Guns && G.Guns.burst) G.Guns.burst(_o.set(a.x, a.y + 0.6, a.z), _o.clone().set(dx / (d || 1), 0, dz / (d || 1)), true, 4);
      }
      return n;
    },
    // una explosión
    blast(x, z, R, dmg) {
      if (!scene) return;
      for (const a of animals) { if (a.st === 'dead') continue; const d = Math.hypot(a.x - x, a.z - z); if (d < R) hurt(a, dmg * (1 - d / R * 0.6), x, z); }
      scareAll(x, z, 160);
    },
    // la moto pasa por encima: los chicos se llevan el golpe; los grandes (oso, caballo, cocodrilo) la tiran
    ram(x, z, v, h) {
      if (!scene || Math.abs(v) < 2.5) return null;
      const fx = Math.sin(h), fz = Math.cos(h);
      let crash = false, any = false;
      for (const a of animals) {
        if (a.st === 'dead') continue;
        const cx = x + fx * 0.6 * Math.sign(v), cz = z + fz * 0.6 * Math.sign(v), dx = a.x - cx, dz = a.z - cz, d = Math.hypot(dx, dz), m = a.s.r * a.sc + 0.45;
        if (d > m) continue;
        const k = Math.abs(v);
        if (a.ramT > 0) continue;
        a.ramT = 0.6; any = true;
        hurt(a, k * 0.42, x, z);
        // (lo empuja a un lado)
        const sx = dx - fx * (dx * fx + dz * fz), sz = dz - fz * (dx * fx + dz * fz), sl = Math.hypot(sx, sz) || 1;
        a.x += sx / sl * (m - d + 0.3); a.z += sz / sl * (m - d + 0.3);
        if (a.s.big && k > 12 && a.st !== 'dead') crash = true;          // (2026-11: hace falta ir más rápido para caerse)
        if (G.Audio) G.Audio.play('hitPunch', { x: a.x, z: a.z, heavy: true });
      }
      return crash ? 'crash' : (any ? 'hit' : null);
    },
    // (pruebas) un grupo de una especie en (x, z), quietos
    _spawn(id, x, z, n, h) {
      const s = SP[id], t = T();
      if (!s || !scene) return null;
      const g = { id, s, cx: x, cz: z, tx: x, tz: z, wanderT: 1e9, alarmT: 0, fx: 0, fz: 0, hunt: false, members: [] };
      for (let i = 0; i < (n || 1); i++) {
        const ax = x + (i % 3) * s.len * 1.3 * (i % 2 ? 1 : -1), az = z + Math.floor(i / 3) * s.len * 1.4;
        const an = { id, s, g, x: ax, z: az, y: t.ground(ax, az), h: h || 0, ht: h || 0, v: 0, vt: 0, ph: rnd() * TAU, amp: 0, head: 0, headT: 0, tail: 0, hp: s.hp, st: 'idle', t: 1e9,
          sc: 1, col: s.cols[i % s.cols.length], atkT: 0, wind: -1, roll: 0, deadT: 0, hurtT: 0, blockT: 0, ox: 0, oz: 0, pitch: 0 };
        g.members.push(an); animals.push(an);
      }
      groups.push(g);
      return g;
    },
    _birds() { return birds.length + '/' + flocks.length; },
    _redraw(cam) { draw(cam.position); },
    _tris() { const o = {}; for (const k in meshes) { const g = meshes[k].mesh.geometry; o[k] = (g.index ? g.index.count : g.attributes.position.count) / 3; } return o; },
    dispose() {
      if (!scene) return;
      for (const k in meshes) { const M = meshes[k]; scene.remove(M.mesh); M.mesh.geometry.dispose(); M.mesh.material.dispose(); }
      if (shadow) { scene.remove(shadow); shadow.geometry.dispose(); shadow.material.dispose(); shadow.userData.tex.dispose(); }
      meshes = {}; shadow = null; groups = []; animals = []; birds = []; flocks = []; scene = null; curP = null;
    }
  };
  G.Fauna = Fauna;
})();
