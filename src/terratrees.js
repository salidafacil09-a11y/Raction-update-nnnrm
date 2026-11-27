// Los árboles y las rocas del mundo grande (2026-11): repartidos como en Limgrave (árboles sueltos por la llanura,
// arboledas, un bosque cerrado al este, pinos en las colinas del norte; por la guerra, muchos muertos en la tierra
// quemada) y rocas: cantos sueltos, pedregales, peñas en las laderas y en las orillas, y alguna roca enorme.
//   El tamaño depende de la zona: el bosque del este tiene árboles viejos y altos; los pinos de las colinas, altos y
//   flacos; en la costa, bajos y torcidos por el viento; en la montaña, achaparrados. Y unos pocos árboles gigantes
//   dorados que se ven desde lejos.
//   Por celdas de 64 m que se generan cuando entran en lo que se ve (lo que queda detrás de la niebla ni se
//   genera), unas pocas por fotograma (carga progresiva: lo de cerca primero). Se dibujan con 12 mallas instanciadas
//   (4 tipos de árbol y 2 de roca, cada uno con 2 niveles de detalle): 12 llamadas de dibujo, haya lo que haya.
//   Los troncos y las rocas chocan (MAPS.mundo.blockAt → hit).
//   Ojo (three.js r128): setColorAt crea el color de las instancias con el tamaño de m.count EN ESE MOMENTO; con
//   count = 0 queda vacío y todo sale negro. Por eso el color se crea a mano con la capacidad entera.
(function () {
  'use strict';
  const G = window.Game = window.Game || {};
  const T = () => G.Terra;
  const CELL = 64, NEAR = 170, ROCK_NEAR = 140, BUDGET_MS = 2.5;
  // (2026-11: la palmera, la de los mapas de la costa, por las playas del mundo)
  const KINDS = ['oro', 'verde', 'pino', 'muerto', 'mata', 'canto', 'pena', 'palma'];
  const ROCK = 5, MATA = 4, PALM = 7;              // (ROCK y ROCK + 1: rocas; MATA: matas bajas, se atraviesan)
  const isRock = (k) => k === ROCK || k === ROCK + 1;
  const CAP = [[900, 900, 900, 600, 1400, 700, 500, 500], [3200, 3200, 3200, 2000, 3000, 3600, 2600, 1800]];
  const TRUNK = [0.36, 0.36, 0.3, 0.26, 0, 0, 0, 0.22];          // radio del tronco (a escala 1)
  // los gigantes: árboles dorados enormes, uno por zona (se ven por encima de todo)
  const GIANTS = [[760, 930, 5.6], [1460, 880, 4.8], [2010, 560, 5.4], [960, 1560, 4.6], [1560, 300, 4.4], [1890, 1060, 4.8], [430, 1150, 4.2]];
  let scene = null, mats = null, meshes = null, cells = new Map(), last = { x: NaN, z: NaN, R: 0 }, giants = null;
  let stats = { cells: 0, near: 0, far: 0, rocks: 0, tris: 0 };

  // ---------- las formas ----------
  const lin = (hex) => new THREE.Color(hex).convertSRGBToLinear();
  function shapes() {
    const g = [[], []];
    const mk = (fn) => { const M = new G.Mesher(); fn(M); return M.build(); };
    // (las copas: icosaedros de 20 triángulos; la esfera de Mesher tiene 80)
    const ICO = new THREE.IcosahedronGeometry(1, 0), mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const blob = (M, x, y, z, sx, sy, sz, c, ry) => { q.setFromAxisAngle(v.set(0, 1, 0), ry || 0); mtx.compose(v.set(x, y, z), q, sc.set(sx, sy, sz)); M.add(ICO, mtx, c); };
    const BARK = 0x5c4a39;
    // dorado (los árboles de Limgrave) y verde oliva: tronco y copa de tres bolas
    for (const [i, c1, c2] of [[0, 0xc4a552, 0xae8f45], [1, 0x7f8a50, 0x6c7a47]]) {
      g[0][i] = mk((M) => {
        M.cyl(0, 1.7, 0, 0.2, 0.34, 3.4, BARK, 5);
        M.box(0.35, 3.1, 0, 0.12, 1.4, 0.12, BARK, 0, null, 0, -0.7);
        blob(M, 0, 4.7, 0, 2.4, 2.0, 2.4, c1, 0.3); blob(M, 1.15, 4.1, 0.6, 1.7, 1.4, 1.7, c2, 1.1); blob(M, -0.95, 4.2, -0.7, 1.6, 1.35, 1.6, c1, 2.0);
      });
      g[1][i] = mk((M) => { M.cone(0, 1.6, 0, 0.3, 3.2, BARK, 3); blob(M, 0, 4.6, 0, 2.7, 2.2, 2.7, c1, 0); });
    }
    // pino: tronco y tres conos
    g[0][2] = mk((M) => {
      M.cyl(0, 1.5, 0, 0.16, 0.28, 3.0, 0x4e3f30, 5);
      M.cone(0, 3.6, 0, 2.3, 3.2, 0x4d5d45, 6); M.cone(0, 5.4, 0, 1.75, 2.8, 0x56684c, 6); M.cone(0, 7.0, 0, 1.15, 2.4, 0x4b5a43, 6);
    });
    g[1][2] = mk((M) => { M.cone(0, 4.4, 0, 2.2, 8.0, 0x506048, 5); });
    // muerto: tronco pelado y ramas secas
    g[0][3] = mk((M) => {
      M.cyl(0, 2.4, 0, 0.13, 0.3, 4.8, 0x5e554b, 5);
      M.box(0.55, 3.6, 0, 0.1, 1.9, 0.1, 0x5e554b, 0, null, 0, -0.75); M.box(-0.5, 4.2, 0.2, 0.09, 1.6, 0.09, 0x564e45, 0.4, null, 0, 0.8);
      M.box(0.1, 4.6, -0.5, 0.08, 1.4, 0.08, 0x564e45, 0, null, 0.7, 0); M.box(0.35, 5.0, 0.35, 0.06, 1.0, 0.06, 0x5e554b, 0.8, null, -0.5, -0.4);
    });
    g[1][3] = mk((M) => { M.cone(0, 2.6, 0, 0.3, 5.2, 0x5e554b, 3); M.cone(0.5, 4.2, 0, 0.1, 1.8, 0x5e554b, 3, 0, 0, -0.75); });
    // rocas: un icosaedro deformado (siempre igual según la dirección, así el detalle bajo es el mismo bulto)
    // la mata: tres bultos bajos (de lejos, uno)
    g[0][4] = mk((M) => { blob(M, 0, 0.35, 0, 0.75, 0.5, 0.75, 0x7d8152, 0); blob(M, 0.45, 0.28, 0.2, 0.5, 0.38, 0.5, 0x6f744a, 1); blob(M, -0.35, 0.25, -0.3, 0.45, 0.35, 0.45, 0x858a58, 2); });
    g[1][4] = mk((M) => { blob(M, 0, 0.3, 0, 0.8, 0.5, 0.8, 0x7a7f50, 0); });
    g[0][5] = rockGeo(1, 0); g[1][5] = rockGeo(0, 0);
    g[0][6] = rockGeo(1, 1); g[1][6] = rockGeo(0, 1);
    // la palmera: la de los mapas de la costa (furniture.js: tronco anillado que se curva, hojas largas que cuelgan,
    // alguna seca, y los cocos), algo más ligera (aquí hay muchas); de lejos, tronco y seis hojas
    g[0][7] = mk((M) => {
      const n = 6, H = 6.4, segH = H / n, la = 0.6, lean = 0.2;
      let x = 0, z = 0, y = 0;
      const lx0 = Math.sin(la), lz0 = Math.cos(la);
      for (let i = 0; i < n; i++) {
        const k = i / n, r = 0.2 - k * 0.07, dx = lx0 * lean * (0.4 + k * 1.6) * segH, dz = lz0 * lean * (0.4 + k * 1.6) * segH;
        const tilt = Math.atan2(Math.hypot(dx, dz), segH);
        M.cyl(x + dx / 2, y + segH / 2, z + dz / 2, r, r * 0.94, segH * 1.06, i % 2 ? 0x8a7454 : 0x77644a, 5, undefined, tilt * lz0, 0, -tilt * lx0);
        x += dx; z += dz; y += segH;
      }
      const top = [x, y, z];
      blob(M, top[0], top[1] - 0.05, top[2], 0.32, 0.3, 0.32, 0x5a4c32, 0);
      const NF = 8;
      for (let k = 0; k < NF; k++) {
        const a = k / NF * Math.PI * 2 + (k % 3) * 0.13, dry = k === 3 || k === 6;
        const col = dry ? 0x9a8452 : (k % 2 ? 0x5c7436 : 0x6c7f3e);
        const L = 2.5 + (k % 3) * 0.3, ux = Math.sin(a), uz = Math.cos(a), px = -uz, pz = ux;
        const pts = [];
        for (let i = 0; i <= 3; i++) {
          const t = i / 3, d = t * L, h = 0.35 * Math.sin(t * Math.PI * 0.9) - t * t * (dry ? 1.6 : 1.05);
          pts.push([top[0] + ux * d, top[1] + h, top[2] + uz * d, 0.34 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.08))]);
        }
        for (let i = 0; i < 3; i++) {
          const A = pts[i], B = pts[i + 1];
          const a1 = [A[0] + px * A[3], A[1], A[2] + pz * A[3]], a2 = [A[0] - px * A[3], A[1], A[2] - pz * A[3]];
          const b1 = [B[0] + px * B[3], B[1] - 0.04, B[2] + pz * B[3]], b2 = [B[0] - px * B[3], B[1] - 0.04, B[2] - pz * B[3]];
          const ctr = [A[0], A[1] + 0.03, A[2]], ctrB = [B[0], B[1] + 0.03, B[2]];
          // (por las dos caras)
          M.tri(a1, ctr, b1, col); M.tri(a1, b1, ctr, col); M.tri(ctr, ctrB, b1, col); M.tri(ctr, b1, ctrB, col);
          const c2 = G.Util.shade(col, 0.88);
          M.tri(ctr, a2, b2, c2); M.tri(ctr, b2, a2, c2); M.tri(ctr, b2, ctrB, c2); M.tri(ctr, ctrB, b2, c2);
        }
      }
    });
    g[1][7] = mk((M) => {
      M.cone(0, 3.3, 0, 0.2, 6.6, 0x7a6648, 4);
      for (let k = 0; k < 6; k++) {
        const a = k / 6 * Math.PI * 2, ux = Math.sin(a), uz = Math.cos(a), px = -uz * 0.35, pz = ux * 0.35, top = [0, 6.6, 0];
        const tip = [ux * 2.6, 5.4, uz * 2.6], mid = [ux * 1.3, 6.75, uz * 1.3];
        const col = k % 3 ? 0x5c7436 : 0x6c7f3e;
        M.tri(top, [mid[0] + px, mid[1], mid[2] + pz], tip, col); M.tri(top, tip, [mid[0] + px, mid[1], mid[2] + pz], col);
        M.tri(top, [mid[0] - px, mid[1], mid[2] - pz], tip, col); M.tri(top, tip, [mid[0] - px, mid[1], mid[2] - pz], col);
      }
    });
    return g;
  }
  function rockGeo(detail, kind) {
    const geo = new THREE.IcosahedronGeometry(1, detail);
    const p = geo.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      let x = p[i], y = p[i + 1], z = p[i + 2];
      const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
      // bultos: senos cruzados de la dirección (sin costuras: el mismo vértice da siempre lo mismo)
      let r = 1 + 0.17 * Math.sin(3.1 * x + 1.7 * y + 0.3) * Math.cos(2.3 * z - 1.1 * y + 0.7) + 0.08 * Math.sin(6.3 * x + 4.9 * z + 2.1 * y);
      if (kind) r += 0.12 * Math.sin(9.0 * y + 2.0 * x) * (1 - Math.abs(y));         // (la peña: más tajos)
      if (y < -0.3) y = -0.3 + (y + 0.3) * 0.45;                                      // (la base, aplastada: va enterrada)
      p[i] = x * r; p[i + 1] = y * r; p[i + 2] = z * r;
    }
    geo.computeVertexNormals();
    // color por vértice: arriba más claro (y con musgo en los cantos), abajo más oscuro
    const n = geo.attributes.normal.array, cnt = p.length / 3, col = new Float32Array(cnt * 3);
    const base = lin(kind ? 0x7c776d : 0x847e72), moss = lin(0x6c7448), dark = 0.62;
    for (let i = 0; i < cnt; i++) {
      const ny = n[i * 3 + 1], up = Math.max(0, ny), k = ny < -0.2 ? dark : 0.86 + up * 0.22;
      let r = base.r * k, gg = base.g * k, b = base.b * k;
      if (!kind && ny > 0.55) { const m = (ny - 0.55) * 1.2; r += (moss.r - r) * m; gg += (moss.g - gg) * m; b += (moss.b - b) * m; }
      col[i * 3] = r; col[i * 3 + 1] = gg; col[i * 3 + 2] = b;
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return geo;
  }

  // ---------- dónde hay árboles y rocas ----------
  const hash = (a, b, s) => { let h = (a * 374761393 + b * 668265263 + s * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const gauss = (dx, dz) => Math.exp(-(dx * dx + dz * dz));
  function at(arr, x, z) {
    const t = T(), i = Math.max(0, Math.min(t.NX - 1, Math.round((x - t.X0) / t.STEP))), j = Math.max(0, Math.min(t.NZ - 1, Math.round((z - t.Z0) / t.STEP)));
    return arr ? arr[j * t.NX + i] : 0;
  }
  const BW = {};
  const forestK = (x, z) => gauss((x - 1980) / 330, (z - 640) / 280);
  const stormK = (x, z) => gauss((x - 640) / 340, (z - 430) / 270);
  // cuántos árboles (0..1 por cada hueco de 10,7 m)
  function density(x, z) {
    const t = T();
    if (!t.inMap(x, z)) return 0;
    const h = t.ground(x, z);
    if (h < t.water(x, z) + 0.5 || h > 170) return 0;
    if (at(t.sand, x, z) > 60) return 0;                              // (la playa)
    if (t.slope(x, z) > 0.55) return 0;                               // (la roca)
    if (t.RIVER.at(x, z).d < 18) return 0;                            // (el cauce)
    if (G.TerraRuins && G.TerraRuins.near(x, z, 3)) return 0;        // (dentro de las ruinas)
    if (t.cityDist && t.cityDist(x, z) < 14) return 0;              // (la ciudad)
    if (G.Ciudad && G.Ciudad.roadDist(x, z) < 7) return 0;          // (las rutas)
    if (G.Pegados && G.Pegados.near(x, z, 12)) return 0;            // (los mapas pegados: llevan los suyos)
    if (G.Hogueras && G.Hogueras.near(x, z, 6)) return 0;           // (las hogueras: despejadas)
    const B = t.biome ? t.biome(x, z, h, BW) : null;
    let d = 0.014 + 0.02;                                                            // (sueltos, y alguna mata)
    d += sm(0.15, 0.45, t.fbm(x / 210 + 11, z / 210 - 4, 2)) * 0.14;                 // arboledas
    if (B) {
      d *= 1 - B.paramo * 0.5 - B.nieve * 0.6 - B.arrasado * 0.5;
      d += B.bosque * 0.47 + B.pinar * 0.16 + B.otono * 0.16 + B.marisma * 0.1 + B.paramo * 0.16 + B.arrasado * 0.03 + B.nieve * 0.03;
    }
    return d;
  }
  // qué árbol (o mata) según el bioma
  function kindAt(x, z, h, r, B) {
    const t = T(), burn = at(t.burn, x, z) / 200;
    if (burn > 0.35 || B.arrasado > 0.5) return r < 0.72 ? 3 : (r < 0.9 ? 4 : 1);
    if (B.marisma > 0.5) return r < 0.4 ? 3 : (r < 0.8 ? 4 : 1);
    if (B.paramo > 0.5) return r < 0.72 ? 4 : (r < 0.92 ? 3 : 0);
    if (B.nieve > 0.4 || B.pinar > 0.5) return r < 0.82 ? 2 : (r < 0.92 ? 3 : 4);
    if (B.bosque > 0.5) return r < 0.5 ? 1 : (r < 0.82 ? 2 : (r < 0.92 ? 0 : 3));
    if (B.otono > 0.5) return r < 0.62 ? 1 : (r < 0.86 ? 0 : (r < 0.94 ? 4 : 3));
    if (r < 0.1) return 3;                                                           // (la guerra: alguno muerto en cualquier sitio)
    if (r < 0.32) return 4;                                                          // (matas sueltas por la llanura)
    if (h > 55 || z < 360) return r < 0.75 ? 2 : 0;
    return t.fbm(x / 420 - 3, z / 420 + 8, 2) > -0.08 ? 0 : 1;
  }
  // el color de cada uno según el bioma (multiplica sus colores: el otoño, rojos y naranjas; la nieve, blanco)
  const AUT = [[1.65, 0.8, 0.42], [1.6, 0.55, 0.38], [1.4, 1.02, 0.42]];
  function biomeTint(k, B, u, c) {
    if (k === 1 && B.otono > 0.4) return AUT[Math.floor(u * 3)].map((v) => v * (0.9 + u * 0.15));
    if (k === 1 && B.bosque > 0.4) return [c[0] * 0.78, c[1] * 0.9, c[2] * 0.76];
    if (k === 2 && B.nieve > 0.35) return [1.4, 1.45, 1.52];
    if (k === 2 && (B.pinar > 0.4 || B.bosque > 0.4)) return [c[0] * 0.8, c[1] * 0.93, c[2] * 0.88];
    if (k === 3 && B.arrasado > 0.4) return [c[0] * 0.5, c[1] * 0.48, c[2] * 0.46];
    if (k === 3 && B.marisma > 0.4) return [c[0] * 0.75, c[1] * 0.85, c[2] * 0.62];
    if (k === 4) {
      if (B.paramo > 0.4) return [c[0] * 1.35, c[1] * 1.05, c[2] * 0.68];
      if (B.marisma > 0.4) return [c[0] * 0.7, c[1] * 0.86, c[2] * 0.62];
      if (B.arrasado > 0.4) return [c[0] * 0.62, c[1] * 0.6, c[2] * 0.56];
      if (B.nieve > 0.35) return [1.25, 1.3, 1.35];
      if (B.otono > 0.4) return [c[0] * 1.35, c[1] * 0.9, c[2] * 0.55];
    }
    return c;
  }
  // el tamaño según la zona: [ancho, alto relativo, inclinación]
  function treeSize(x, z, h, k, u1, u2, u3) {
    const t = T();
    let s = 0.78 + u1 * 0.5, tall = 0.86 + u2 * 0.32, lean = u3 * 0.06;
    const B = t.biome(x, z, h, BW), f = Math.max(B.bosque, forestK(x, z) * 0.5), st = Math.max(B.pinar, stormK(x, z));
    s *= 1 + f * 0.6; tall *= 1 + f * 0.22;                                         // (el bosque del este: viejos y altos)
    if (k === 2) tall *= 1.04 + st * 0.35 + (z < 380 ? 0.2 : 0);                    // (los pinos de las colinas: flacos y altos)
    const coast = at(t.sand, x, z) > 3 || h < t.water(x, z) + 5;
    if (coast) { s *= 0.66; tall *= 0.82; lean = 0.06 + u3 * 0.12; }                // (la costa: bajos y torcidos)
    if (h > 55) s *= Math.max(0.55, 1 - (h - 55) / 160);                            // (la montaña: achaparrados)
    if (k === 3) s *= 0.9;
    if (k === 4) { s = 0.6 + u1 * 0.7 * (1 + B.marisma * 0.5); tall = 0.8 + u2 * 0.6; lean = 0; }   // (las matas)
    s *= 1 - B.paramo * 0.25 - B.nieve * 0.3;                                       // (el páramo y la nieve: más chicos)
    if (!coast && u2 > 0.965) { s *= 1.5; tall *= 1.08; }                           // (alguno grande, suelto)
    return [s, tall, lean];
  }
  // (2026-11) un árbol nunca a la altura de una persona: la costa, la montaña, el páramo y los de los mapas pegados se
  // multiplicaban hasta dejar alguno de 1,7 m. Ancho mínimo y alto mínimo (sobre los ~6,7 m del modelo: 5 m o más)
  function sizeFloor(k, s, tall) {
    if (k === MATA || k === PALM) return [s, tall];
    const minH = k === 2 ? 0.8 : k === 3 ? 0.9 : 0.78;
    s = Math.max(s, 0.66);
    if (s * tall < minH) tall = minH / s;
    return [s, tall];
  }
  // rocas: cuántas (0..1 por cada hueco de 16 m)
  function rockDensity(x, z, g, w, sl) {
    const t = T();
    if (!t.inMap(x, z) || g < w - 2.5 || g > 260) return 0;
    if (t.RIVER.at(x, z).d < 8) return 0;
    if (G.TerraRuins && G.TerraRuins.near(x, z, 4)) return 0;
    if (t.cityDist && t.cityDist(x, z) < 10) return 0;
    if (G.Ciudad && G.Ciudad.roadDist(x, z) < 6) return 0;
    if (G.Pegados && G.Pegados.near(x, z, 8)) return 0;
    if (G.Hogueras && G.Hogueras.near(x, z, 6)) return 0;
    let d = 0.006;
    d += sm(0.35, 1.3, sl) * 0.24;                                                   // laderas y paredes
    d += sm(45, 120, g) * 0.05;                                                      // la montaña
    d += sm(0.32, 0.62, t.fbm(x / 240 + 3.3, z / 240 + 17.1, 2)) * 0.22;             // pedregales
    const sd = at(t.sand, x, z);
    if (sd > 30) d *= 0.35;                                                          // (la playa: pocas)
    if (g < w + 2.5) d += sm(0.25, 0.55, t.fbm(x / 130 - 7, z / 130 + 2, 2)) * 0.32; // (las puntas de roca de la orilla)
    if (t.biome) { const B = t.biome(x, z, g, BW); d += B.paramo * 0.12 + B.nieve * 0.05 + B.arrasado * 0.05 + B.pinar * 0.04; d *= 1 - B.marisma * 0.6; }
    return d;
  }
  // los árboles y palmeras de los mapas pegados (G.Pegados), por celda
  let fixedIdx = null;
  function fixedIn(cx, cz) {
    if (!fixedIdx) {
      fixedIdx = new Map();
      const P = G.Pegados;
      if (P && P.ready && P.ptrees) {
        for (const f of P.trees) { const k = Math.floor(f.x / CELL) * 1000 + Math.floor(f.z / CELL); (fixedIdx.get(k) || fixedIdx.set(k, []).get(k)).push(f); }
        for (const f of P.palms) { const k = Math.floor(f.x / CELL) * 1000 + Math.floor(f.z / CELL); (fixedIdx.get(k) || fixedIdx.set(k, []).get(k)).push({ x: f.x, z: f.z, palm: true }); }
      }
    }
    return fixedIdx.get(cx * 1000 + cz) || [];
  }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  function mtx(x, y, z, sx, sy, sz, rx, ry, rz) {
    _e.set(rx, ry, rz); _q.setFromEuler(_e); _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    return Float32Array.from(_m.elements);
  }
  function tint(b, warm) { return [b * (warm ? 1.04 : 0.95), b, b * (warm ? 0.9 : 1.03)]; }
  function genCell(cx, cz) {
    const key = cx * 1000 + cz;
    let c = cells.get(key);
    if (c) return c;
    const t = T(), list = [], rocks = [];
    // árboles: 6 x 6 huecos
    let N = 6, st = CELL / N;
    for (let gz = 0; gz < N; gz++) for (let gx = 0; gx < N; gx++) {
      const a = cx * N + gx, b = cz * N + gz;
      const x = cx * CELL + (gx + 0.15 + hash(a, b, 1) * 0.7) * st, z = cz * CELL + (gz + 0.15 + hash(a, b, 2) * 0.7) * st;
      const dn = density(x, z);
      if (dn <= 0 || hash(a, b, 3) > dn) continue;
      const h = t.ground(x, z), B = t.biome(x, z, h, BW), k = kindAt(x, z, h, hash(a, b, 4), B);
      const [s0, tall, lean] = treeSize(x, z, h, k, hash(a, b, 5), hash(a, b, 8), hash(a, b, 9));
      const [s, tall2] = sizeFloor(k, (k === 2 ? 1.05 : (k === 3 ? 0.85 : 1)) * s0, tall), ry = hash(a, b, 6) * Math.PI * 2, la = hash(a, b, 10) * Math.PI * 2;
      const br = 0.86 + hash(a, b, 7) * 0.26;
      list.push({ x, z, k, s, m: mtx(x, h - (k === MATA ? 0.08 : 0.15) - lean * 2, z, s, s * tall2, s, Math.cos(la) * lean, ry, Math.sin(la) * lean), c: biomeTint(k, B, hash(a, b, 12), tint(br, hash(a, b, 11) > 0.5)), near: k === MATA ? 110 : NEAR });
    }
    // los árboles de los mapas pegados (los suyos, ya en 3D) y sus palmeras
    for (const f of fixedIn(cx, cz)) {
      const h = t.ground(f.x, f.z), a = Math.round(f.x * 7), b = Math.round(f.z * 7);
      if (f.palm) {
        const s = 0.9 + hash(a, b, 5) * 0.3, ry = hash(a, b, 6) * Math.PI * 2;
        list.push({ x: f.x, z: f.z, k: PALM, s, m: mtx(f.x, h - 0.1, f.z, s, s * (0.95 + hash(a, b, 8) * 0.15), s, 0, ry, 0), c: [0.96 + hash(a, b, 7) * 0.1, 1, 0.95], near: NEAR });
        continue;
      }
      const B = t.biome(f.x, f.z, h, BW);
      const k = f.o === 2 ? 2 : f.o === 4 ? MATA : (B.otono > 0.5 || f.site.m.autumn ? 1 : (t.fbm(f.x / 420 - 3, f.z / 420 + 8, 2) > -0.08 ? 0 : 1));
      const [s0, tall] = treeSize(f.x, f.z, h, k, hash(a, b, 5), hash(a, b, 8) * 0.9, 0);
      const [s, tall2] = sizeFloor(k, s0 * (k === MATA ? 1 : (k === 2 ? 0.78 : 0.72)), tall), ry = hash(a, b, 6) * Math.PI * 2, br = 0.86 + hash(a, b, 7) * 0.26;
      const autumn = f.site.m.autumn ? { otono: 1 } : B;
      list.push({ x: f.x, z: f.z, k, s, m: mtx(f.x, h - (k === MATA ? 0.08 : 0.15), f.z, s, s * tall2, s, 0, ry, 0), c: biomeTint(k, Object.assign({}, B, autumn.otono ? { otono: 1 } : {}), hash(a, b, 12), tint(br, hash(a, b, 11) > 0.5)), near: k === MATA ? 110 : NEAR });
    }
    // palmeras por las playas del mundo (en la arena alta, lejos del agua; en grupos; no en la nieve ni en el pinar)
    for (let gz = 0; gz < 4; gz++) for (let gx = 0; gx < 4; gx++) {
      const a = cx * 4 + gx + 3131, b = cz * 4 + gz - 1717;
      const x = cx * CELL + (gx + 0.15 + hash(a, b, 1) * 0.7) * 16, z = cz * CELL + (gz + 0.15 + hash(a, b, 2) * 0.7) * 16;
      const sd = at(t.sand, x, z);
      if (sd < 70 || sd > 235) continue;
      const h = t.ground(x, z);
      if (h < t.water(x, z) + 0.7 || h > 5 || t.slope(x, z) > 0.22) continue;
      if (G.Pegados && G.Pegados.near(x, z, 6)) continue;
      if (G.TerraRuins && G.TerraRuins.near(x, z, 2)) continue;
      if (G.Ciudad && G.Ciudad.roadDist(x, z) < 6) continue;
      const B = t.biome(x, z, h, BW);
      if (B.nieve > 0.2 || B.pinar > 0.4 || B.marisma > 0.5) continue;
      const grp = sm(0.0, 0.35, t.fbm(x / 150 + 21, z / 150 - 13, 2));
      if (hash(a, b, 3) > 0.12 + grp * 0.55) continue;
      const s = 0.82 + hash(a, b, 5) * 0.4, ry = hash(a, b, 6) * Math.PI * 2, la = hash(a, b, 10) * Math.PI * 2, lean = 0.03 + hash(a, b, 9) * 0.07;
      list.push({ x, z, k: PALM, s, m: mtx(x, h - 0.12, z, s, s * (0.9 + hash(a, b, 8) * 0.25), s, Math.cos(la) * lean, ry, Math.sin(la) * lean), c: [0.94 + hash(a, b, 7) * 0.12, 1, 0.94], near: NEAR });
    }
    // los gigantes de esta celda
    for (const gi of giants) if (Math.floor(gi.x / CELL) === cx && Math.floor(gi.z / CELL) === cz) {
      list.push({ x: gi.x, z: gi.z, k: 0, s: gi.s, m: mtx(gi.x, gi.y - 0.4, gi.z, gi.s, gi.s * 1.05, gi.s, 0, gi.ry, 0), c: [1.08, 1.04, 0.92], near: NEAR * 2.2 });
    }
    // rocas: 4 x 4 huecos
    N = 4; st = CELL / N;
    for (let gz = 0; gz < N; gz++) for (let gx = 0; gx < N; gx++) {
      const a = cx * N + gx + 7777, b = cz * N + gz - 5555;
      const x = cx * CELL + (gx + 0.1 + hash(a, b, 1) * 0.8) * st, z = cz * CELL + (gz + 0.1 + hash(a, b, 2) * 0.8) * st;
      const g = t.ground(x, z), w = t.water(x, z), sl = t.slope(x, z);
      const dn = rockDensity(x, z, g, w, sl);
      if (dn <= 0 || hash(a, b, 3) > dn) continue;
      const pena = sl > 0.6 ? hash(a, b, 4) < 0.6 : hash(a, b, 4) < 0.18;
      const u = hash(a, b, 5);
      let s = 0.7 + 4.0 * u * u;
      if (sl > 0.6) s *= 1.6;
      if (g > 60) s *= 1.25;
      if (at(t.sand, x, z) > 30) s *= 0.7;
      if (hash(a, b, 8) > 0.986) s = 8 + hash(a, b, 9) * 7;                              // (alguna enorme)
      const v1 = hash(a, b, 6), v2 = hash(a, b, 7);
      const sx = s * (pena ? 0.8 : 0.9 + v2 * 0.3), sz = s * (pena ? 0.7 : 0.8 + v1 * 0.3), sy = s * (pena ? 1.1 + v1 * 0.9 : 0.5 + v1 * 0.35);
      const y = g - sy * (pena ? 0.3 : 0.22) - Math.min(sl, 1.2) * Math.min(sx, sz) * 0.25;      // (en pendiente, más hundida)
      const burn = at(t.burn, x, z) / 200, br = (0.8 + hash(a, b, 10) * 0.35) * (burn > 0.4 ? 0.62 : 1);
      const RB = t.biome(x, z, g, BW);
      let rc = tint(br, hash(a, b, 14) > 0.45);
      if (RB.paramo > 0.4) rc = [rc[0] * 1.2, rc[1] * 0.9, rc[2] * 0.72];               // (el páramo: roca roja)
      else if (RB.nieve > 0.4) rc = [rc[0] * 1.25, rc[1] * 1.28, rc[2] * 1.32];         // (con nieve)
      else if (RB.arrasado > 0.4) rc = [rc[0] * 0.7, rc[1] * 0.68, rc[2] * 0.66];
      rocks.push({
        x, z, k: pena ? 6 : 5, s, r: Math.min(sx, sz) * 0.82, top: y + sy * 0.9 - g,
        m: mtx(x, y, z, sx, sy, sz, (hash(a, b, 11) - 0.5) * 0.4, hash(a, b, 12) * Math.PI * 2, (hash(a, b, 13) - 0.5) * 0.4),
        c: rc, near: ROCK_NEAR * Math.max(1, s / 3)
      });
    }
    c = { cx, cz, list, rocks };
    cells.set(key, c);
    stats.cells = cells.size;
    return c;
  }

  // ---------- dibujar ----------
  function build() {
    const g = shapes();
    mats = [new THREE.MeshLambertMaterial({ vertexColors: true })];
    meshes = [[], []];
    for (let L = 0; L < 2; L++) for (let k = 0; k < KINDS.length; k++) {
      const cap = CAP[L][k], m = new THREE.InstancedMesh(g[L][k], mats[0], cap);
      m.count = 0; m.frustumCulled = false; m.castShadow = L === 0; m.receiveShadow = true;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // (el color de cada instancia, con la capacidad entera: ver la nota de arriba)
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
      if (m.instanceColor.setUsage) m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      m.userData.tris = g[L][k].index ? g[L][k].index.count / 3 : g[L][k].attributes.position.count / 3;
      // (lo de cerca proyecta sombra; como no se mueve, va en la capa fija de G.ShadowCache)
      if (L === 0) m.userData.shStatic = true;
      m.name = 'terra_' + KINDS[k] + (L ? '_lejos' : '');
      scene.add(m);
      meshes[L][k] = m;
    }
  }
  function fill(px, pz, R) {
    const cnt = [KINDS.map(() => 0), KINDS.map(() => 0)], R2 = R * R, Rs2 = (R * 0.45) ** 2, Rm2 = Math.min(R2, 260 * 260);
    const c0 = Math.floor((px - R) / CELL), c1 = Math.floor((px + R) / CELL), r0 = Math.floor((pz - R) / CELL), r1 = Math.floor((pz + R) / CELL);
    const put = (it, d2) => {
      const L = d2 < it.near * it.near ? 0 : 1, m = meshes[L][it.k], n = cnt[L][it.k];
      if (n >= CAP[L][it.k]) return;
      m.instanceMatrix.array.set(it.m, n * 16);
      const ic = m.instanceColor.array, o = n * 3;
      ic[o] = it.c[0]; ic[o + 1] = it.c[1]; ic[o + 2] = it.c[2];
      cnt[L][it.k] = n + 1;
    };
    for (let cz = r0; cz <= r1; cz++) for (let cx = c0; cx <= c1; cx++) {
      const c = cells.get(cx * 1000 + cz);
      if (!c) continue;
      for (const tr of c.list) {
        const dx = tr.x - px, dz = tr.z - pz, d2 = dx * dx + dz * dz;
        if (d2 < (tr.k === MATA ? Rm2 : R2)) put(tr, d2);                              // (las matas no se ven de lejos)
      }
      for (const rk of c.rocks) {
        const dx = rk.x - px, dz = rk.z - pz, d2 = dx * dx + dz * dz;
        // (las piedras chicas no se ven de lejos: ni se ponen)
        if (d2 < R2 && (rk.s > 2.2 || d2 < Rs2)) put(rk, d2);
      }
    }
    stats.near = 0; stats.far = 0; stats.rocks = 0; stats.tris = 0;
    for (let L = 0; L < 2; L++) for (let k = 0; k < KINDS.length; k++) {
      const m = meshes[L][k];
      m.count = cnt[L][k]; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
      if (isRock(k)) stats.rocks += m.count; else if (L) stats.far += m.count; else stats.near += m.count;
      stats.tris += m.count * m.userData.tris;
    }
    if (G.ShadowCache && G.ShadowCache.dirty) G.ShadowCache.dirty();
  }

  const Trees = {
    get active() { return !!meshes; },
    get stats() { return stats; },
    init(sc) {
      Trees.dispose();
      scene = sc; cells = new Map(); last = { x: NaN, z: NaN, R: 0 }; fixedIdx = null;
      const t = T();
      giants = [];
      for (const [x, z, s] of GIANTS) {
        if (!t.inMap(x, z) || t.ground(x, z) < t.water(x, z) + 1 || t.slope(x, z) > 0.5) continue;
        giants.push({ x, z, s, y: t.ground(x, z), ry: hash(x, z, 3) * Math.PI * 2 });
      }
      build();
    },
    // hasta dónde llegan (por la niebla): lo que queda más allá de 3/4 de la niebla ya casi no se ve
    reach(fogNear, fogFar) { return Math.min(2400, fogNear + (fogFar - fogNear) * 0.75); },
    // cada fotograma: qué celdas faltan (unas pocas: lo de cerca primero) y, si cambió algo, qué se dibuja y con
    // qué detalle
    update(p, fogNear, fogFar, force) {
      if (!meshes) return;
      const t = T(), R = Trees.reach(fogNear, fogFar);
      const moved = Math.hypot(p.x - last.x, p.z - last.z) > 16 || Math.abs(R - last.R) > 60 || !(last.x === last.x);
      const t0 = performance.now(), budget = force ? Infinity : BUDGET_MS;
      let made = 0;
      if (moved || Trees._pending) {
        const want = [];
        const c0 = Math.max(0, Math.floor((p.x - R) / CELL)), c1 = Math.min(Math.floor(t.MAP.w / CELL), Math.floor((p.x + R) / CELL));
        const r0 = Math.max(0, Math.floor((p.z - R) / CELL)), r1 = Math.min(Math.floor(t.MAP.h / CELL), Math.floor((p.z + R) / CELL));
        for (let cz = r0; cz <= r1; cz++) for (let cx = c0; cx <= c1; cx++) {
          if (cells.has(cx * 1000 + cz)) continue;
          const dx = Math.max(cx * CELL - p.x, 0, p.x - (cx + 1) * CELL), dz = Math.max(cz * CELL - p.z, 0, p.z - (cz + 1) * CELL);
          const d = Math.hypot(dx, dz);
          if (d < R) want.push([d, cx, cz]);
        }
        want.sort((a, b) => a[0] - b[0]);
        for (const w of want) { if (performance.now() - t0 > budget) break; genCell(w[1], w[2]); made++; }
        Trees._pending = made < want.length;
      }
      if (moved || made) { fill(p.x, p.z, R); last = { x: p.x, z: p.z, R }; }
    },
    // ¿choca un círculo de radio r en (x, z) con algún tronco o roca?
    hit(x, z, r) {
      if (!meshes) return false;
      const rr0 = r || 0.3, cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const ccx = cx + dx, ccz = cz + dz;
        if (ccx < 0 || ccz < 0) continue;
        const c = genCell(ccx, ccz);
        for (const tr of c.list) {
          if (tr.k === MATA) continue;
          const rr = TRUNK[tr.k] * tr.s + rr0;
          if (Math.abs(tr.x - x) < rr && Math.abs(tr.z - z) < rr && (tr.x - x) ** 2 + (tr.z - z) ** 2 < rr * rr) return true;
        }
        for (const rk of c.rocks) {
          if (rk.top < 0.45) continue;                       // (las que asoman poco se pisan)
          const rr = rk.r + rr0;
          if (Math.abs(rk.x - x) < rr && Math.abs(rk.z - z) < rr && (rk.x - x) ** 2 + (rk.z - z) ** 2 < rr * rr) return true;
        }
      }
      return false;
    },
    dispose() {
      if (!meshes) return;
      for (const L of meshes) for (const m of L) { scene.remove(m); m.geometry.dispose(); m.dispose && m.dispose(); }
      if (mats) mats.forEach((m) => m.dispose());
      meshes = null; mats = null; cells = new Map(); fixedIdx = null;
    }
  };
  G.TerraTrees = Trees;
})();
