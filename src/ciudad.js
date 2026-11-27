// La ciudad del mundo grande (2026-11): la arma el mundo de baldosas (MAPS.mundo.build → buildBigCity, solo los
// trozos de alrededor de la protagonista), así que de lejos no estaría. Aquí:
//   · las siluetas: una caja por fachada y por edificio (sin detalle), una malla por trozo de 32 m. Se ve la de
//     cada trozo que todavía no está armado; si no hay ninguno armado (la ciudad, lejos), una sola malla con todo
//     (una llamada de dibujo).
//   · las afueras: las rutas que salen de la ciudad (cintas sobre el terreno) y los postes de la luz; las casas y
//     los coches de las afueras los pone G.TerraRuins (suburbs) junto a las rutas.
//   · la niebla: al acercarse, se cierra hasta parecerse a la de Retorno (algo más amplia), y desde dentro casi no
//     se ve el resto del mundo: la ciudad parece más grande de lo que es. Volando alto, se abre otra vez.
(function () {
  'use strict';
  const G = window.Game = window.Game || {};
  const WALL = [0x9a5a44, 0xb8b0a0, 0x7f8a8e, 0x8a7a62];          // (los colores de las fachadas, furniture.js)
  let scene = null, group = null, mat = null, all = null, parts = [], C = null, extra = null;
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // ---------------- las rutas que salen de la ciudad (y las afueras) ----------------
  // Cuatro rutas largas (al oeste hasta la capilla del inicio, al este hasta el pueblo quemado, al norte por el
  // valle hasta el fuerte y al sur hasta la playa) y un tramo corto en cada salida de calle que se pierde en tierra.
  // El trazado se busca por el terreno (A* en una rejilla de 8 m: cuesta la pendiente y el agua) y se suaviza.
  // (2026-11: la del oeste pasa por la gasolinera de Retorno, la del mismo nombre; y una nueva, la de la costa, va al
  // sureste hasta Oceanside. Los mapas pegados: G.Pegados)
  const MAIN = [
    { from: 'W', c: 96, to: [680, 846], name: 'oeste', via: [[862, 868], [794, 868]] }, { from: 'E', c: 96, to: [1599, 832], name: 'este' },
    { from: 'N', c: 64, to: [960, 420], name: 'norte' }, { from: 'S', c: 96, to: [1160, 1168], name: 'sur' },
    { from: 'S', c: 160, to: [1720, 1260.5], name: 'costa' }
  ];
  // la vía del tren: de la ciudad (lado sureste) al apeadero de Valdecina, a Oceanside y, por la costa, hasta cerca del
  // puerto del este (puntos de paso; se suaviza). Dentro de los mapas pegados va la suya (la de su mapa)
  const RAIL = [[1252, 1036], [1300, 1046], [1360, 1060], [1420, 1072], [1482, 1092], [1530, 1110], [1552, 1115], [1572, 1115],
    [1620, 1115], [1642, 1115], [1662, 1128], [1674, 1160], [1682, 1200], [1696, 1236], [1712, 1251], [1728, 1253],
    [1808, 1253], [1828, 1253], [1870, 1249], [1915, 1240], [1955, 1230], [2005, 1225], [2065, 1222], [2120, 1212], [2170, 1195], [2205, 1180]];
  let roads = null, rgrid = null, poles = [], rails = null;
  // (lo que cae dentro de un mapa pegado lo pone su mapa)
  const inPaste = (x, z, m) => !!(G.Pegados && G.Pegados.ready && G.Pegados.near(x, z, m || 0));
  const inCore = (x, z) => !!(G.Pegados && G.Pegados.ready && G.Pegados.inside(x, z));
  const exitAt = (from, c) => {
    const X = C.x0, Z = C.z0, S = C.w;
    return from === 'W' ? [[X, Z + c], [-1, 0]] : from === 'E' ? [[X + S, Z + c], [1, 0]] : from === 'N' ? [[X + c, Z], [0, -1]] : [[X + c, Z + S], [0, 1]];
  };
  function astar(a, b, avoidRuins) {
    const T = G.Terra, ST = 8, pad = 120;
    const x0 = Math.min(a[0], b[0]) - pad, z0 = Math.min(a[1], b[1]) - pad, nx = Math.ceil((Math.abs(a[0] - b[0]) + 2 * pad) / ST) + 1, nz = Math.ceil((Math.abs(a[1] - b[1]) + 2 * pad) / ST) + 1;
    const N = nx * nz, cost = new Float32Array(N), g = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * ST, z = z0 + j * ST;
      let c = 1;
      if (!T.inMap(x, z) || T.ground(x, z) < T.water(x, z) + 0.8) c = 60;
      else {
        const sl = T.slope(x, z); c += sl * sl * 40 + (sl > 0.45 ? 30 : 0); if (T.cityDist(x, z) <= 0) c = 30; if (avoidRuins && G.TerraRuins && G.TerraRuins.near(x, z, 1)) c += 25;
        if (inPaste(x, z, 4)) c += 60;                     // (los mapas pegados: se rodean)
      }
      cost[j * nx + i] = c;
    }
    const id = (x, z) => Math.max(0, Math.min(nz - 1, Math.round((z - z0) / ST))) * nx + Math.max(0, Math.min(nx - 1, Math.round((x - x0) / ST)));
    const s = id(a[0], a[1]), e = id(b[0], b[1]), ex = e % nx, ez = Math.floor(e / nx);
    // (montículo binario sencillo)
    const heap = [], push = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    g[s] = 0; push(s, 0);
    const D8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    while (heap.length) {
      const [, k] = pop();
      if (done[k]) continue;
      done[k] = 1;
      if (k === e) break;
      const i = k % nx, j = Math.floor(k / nx);
      for (const [di, dj, w] of D8) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
        const q = jj * nx + ii, ng = g[k] + w * (cost[k] + cost[q]) * 0.5;
        if (ng < g[q]) { g[q] = ng; from[q] = k; push(q, ng + Math.hypot(ii - ex, jj - ez) * 1.0); }
      }
    }
    const out = [];
    for (let k = e; k >= 0; k = from[k]) { out.push([x0 + (k % nx) * ST, z0 + Math.floor(k / nx) * ST]); if (k === s) break; }
    return out.reverse();
  }
  // suavizar (Chaikin) y repartir cada ~4 m
  function smoothLine(P, it) {
    for (let n = 0; n < it; n++) {
      const Q = [P[0]];
      for (let i = 0; i + 1 < P.length; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1]; Q.push([ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25], [ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75]); }
      Q.push(P[P.length - 1]); P = Q;
    }
    const R = [P[0]];
    let acc = 0;
    for (let i = 1; i < P.length; i++) {
      const [ax, az] = R[R.length - 1], [bx, bz] = P[i], d = Math.hypot(bx - ax, bz - az);
      acc = d;
      if (acc >= 4 || i === P.length - 1) R.push([bx, bz]);
    }
    return R;
  }
  function planRoads() {
    if (roads) return roads;
    const T = G.Terra, P = G.Maps && G.Maps.bigCity;
    C = T.CITY; roads = []; rgrid = new Map(); poles = [];
    if (!P) return roads;
    const rnd = G.Util.mulberry32(4411);
    for (const M of MAIN) {
      const [[ex, ez], [dx, dz]] = exitAt(M.from, M.c);
      // (sale recto 24 m y después busca el camino; si pasa por un sitio, de punto en punto, y por dentro, recta)
      const a = [ex + dx * 24, ez + dz * 24];
      let path;
      if (M.via) {
        path = astar(a, M.via[0]);
        for (let i = 1; i < M.via.length; i++) { const [p0, p1] = [M.via[i - 1], M.via[i]], L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); for (let s2 = 4; s2 < L; s2 += 4) path.push([p0[0] + (p1[0] - p0[0]) * s2 / L, p0[1] + (p1[1] - p0[1]) * s2 / L]); path.push(p1); }
        path = path.concat(astar(M.via[M.via.length - 1], M.to).slice(1));
      } else path = astar(a, M.to);
      roads.push({ pts: smoothLine([[ex, ez], [ex + dx * 10, ez + dz * 10]].concat(path), 3), w: 3.6, main: true, name: M.name });
    }
    siteRoads();
    // la vía del tren
    rails = smoothLine(RAIL.map((p) => p.slice()), 3);
    for (const c of P.streets) for (const from of ['W', 'E', 'N', 'S']) {
      if (MAIN.some((M) => M.from === from && M.c === c)) continue;
      const [[ex, ez], [dx, dz]] = exitAt(from, c), L = 22 + rnd() * 60, bend = (rnd() - 0.5) * 0.5;
      const pts = [];
      for (let s = 0; s <= L; s += 4) { const k = s / L, sx = -dz, sz = dx; pts.push([ex + dx * s + sx * bend * s * k * 0.5, ez + dz * s + sz * bend * s * k * 0.5]); }
      roads.push({ pts, w: 3.3, main: false });
    }
    for (const r of roads) for (const [x, z] of r.pts) {
      const k = Math.floor(x / 32) * 1000 + Math.floor(z / 32);
      let l = rgrid.get(k); if (!l) rgrid.set(k, l = []);
      l.push(x, z);
    }
    for (const [x, z] of rails) {
      const k = Math.floor(x / 32) * 1000 + Math.floor(z / 32);
      let l = rgrid.get(k); if (!l) rgrid.set(k, l = []);
      l.push(x, z);
    }
    // los postes de la luz a lo largo de las rutas largas (algunos caídos o torcidos), a 6 m del borde
    for (const r of roads) {
      if (!r.main) continue;
      let acc = 0, side = rnd() < 0.5 ? 1 : -1;
      for (let i = 1; i < r.pts.length; i++) {
        acc += Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]);
        if (acc < 34) continue;
        acc = 0;
        const [x, z] = r.pts[i], [px, pz] = r.pts[i - 1], l = Math.hypot(x - px, z - pz) || 1, nx = -(z - pz) / l, nz = (x - px) / l;
        const qx = x + nx * (r.w + 2.6) * side, qz = z + nz * (r.w + 2.6) * side;
        if (T.cityDist(qx, qz) < 2 || T.ground(qx, qz) < T.water(qx, qz) + 0.5 || inPaste(qx, qz, 3)) continue;
        const u = rnd();
        poles.push({ x: qx, z: qz, y: T.ground(qx, qz), a: Math.atan2(x - px, z - pz), fall: u < 0.12 ? 1 : 0, tilt: u < 0.35 ? (rnd() - 0.5) * 0.35 : (rnd() - 0.5) * 0.06, tz: (rnd() - 0.5) * 0.1 });
      }
    }
    return roads;
  }
  // los caminos de los mapas pegados: de cada entrada al camino más cercano (o al sitio vecino: el pueblo, el puerto y
  // el asentamiento de la playa, unidos por la carretera de la costa); los cabos de calle que salen de un mapa, un
  // tramo corto que se pierde en tierra
  const LINKS = [['oceanside', 1, 'puerto', 0], ['puerto', 0, 'playa', 0]];
  function siteRoads() {
    const PG = G.Pegados;
    if (!PG || !PG.ready) return;
    const T = G.Terra;
    const doorAt = (s, i, out) => { const d = s.doors[i]; return [s.x + d[0] + d[2] * (out || 0), s.z + d[1] + d[3] * (out || 0)]; };
    const byId = (id) => PG.sites.find((q) => q.id === id);
    const done = new Set();
    for (const [a, ia, b, ib] of LINKS) {
      const sa = byId(a), sb = byId(b);
      if (!sa || !sb) continue;
      const p0 = doorAt(sa, ia), p1 = doorAt(sb, ib), path = astar(doorAt(sa, ia, 10), doorAt(sb, ib, 10));
      roads.push({ pts: smoothLine([p0, doorAt(sa, ia, 5)].concat(path, [doorAt(sb, ib, 5), p1]), 2), w: 2.5, kind: 'enlace', site: true });
      done.add(a + ':' + ia); done.add(b + ':' + ib);
    }
    // (de lo más cercano a lo más lejano de la ciudad: así cada uno se engancha a lo que ya hay)
    const order = [];
    for (const s of PG.sites) s.doors.forEach((d, i) => { if (!done.has(s.id + ':' + i) && s.id !== 'calma_gasolinera') order.push([s, i]); });
    order.sort((p, q) => T.cityDist(...doorAt(p[0], p[1])) - T.cityDist(...doorAt(q[0], q[1])));
    for (const [s, i] of order) {
      // (sale recto unos 18 m, y después busca el camino)
      const d = s.doors[i], p0 = doorAt(s, i), from = doorAt(s, i, 18);
      if (d[4] === 'stub') {
        const pts = [p0];
        for (let k = 1; k <= 7; k++) pts.push([p0[0] + d[2] * k * 4, p0[1] + d[3] * k * 4]);
        roads.push({ pts, w: 2.6, kind: 'calle', rot0: 0.35 });
        continue;
      }
      // (si la ruta de la costa ya llega a esta puerta, nada)
      let best = null, bd = 1400 * 1400;
      for (const r of roads) for (let k = 0; k < r.pts.length; k += 2) { const q = r.pts[k], dd = (q[0] - from[0]) ** 2 + (q[1] - from[1]) ** 2; if (dd < bd) { bd = dd; best = q; } }
      if (!best || bd < 14 * 14) continue;
      const path = astar(from, best);
      // (a los descansos, un camino estrecho; al faro, algo más ancho)
      const wide = s.core[2] - s.core[0] > 60;
      if (path.length > 1) roads.push({ pts: smoothLine([p0, doorAt(s, i, 6), doorAt(s, i, 12)].concat(path), 2), w: wide ? 2.2 : 1.3, kind: 'enlace', site: true });
    }
  }
  // distancia a la ruta más cercana (para que no crezcan árboles ni caigan ruinas encima)
  function roadDist(x, z) {
    if (!rgrid) return Infinity;
    const cx = Math.floor(x / 32), cz = Math.floor(z / 32);
    let best = Infinity;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const l = rgrid.get((cx + dx) * 1000 + cz + dz);
      if (!l) continue;
      for (let i = 0; i < l.length; i += 2) { const d = (l[i] - x) ** 2 + (l[i + 1] - z) ** 2; if (d < best) best = d; }
    }
    return Math.sqrt(best);
  }
  const lin = (hex) => new THREE.Color(hex).convertSRGBToLinear();
  // las calles de las ruinas: la calle mayor de los pueblos, el paso por el portón del fuerte, la explanada de la
  // gasolinera; y un camino (asfalto viejo, a trozos) que los une con la ruta larga más cercana
  function ruinStreets() {
    const R = G.TerraRuins, T = G.Terra;
    if (!R || !R.sites || !roads) return;
    const mains = roads.filter((r) => r.main);
    const local = (s, lx, lz) => [s.x + lx * Math.cos(s.a) + lz * Math.sin(s.a), s.z - lx * Math.sin(s.a) + lz * Math.cos(s.a)];
    const line = (s, x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(L / 4)), out = []; for (let k = 0; k <= n; k++) out.push(local(s, x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n)); return out; };
    const link = (from) => {
      let best = null, bd = 460 * 460;
      for (const r of mains) for (let i = 0; i < r.pts.length; i += 3) { const q = r.pts[i], d = (q[0] - from[0]) ** 2 + (q[1] - from[1]) ** 2; if (d < bd) { bd = d; best = q; } }
      if (!best || bd < 30 * 30) return;
      const path = astar(from, best, true);
      if (path.length > 2) roads.push({ pts: smoothLine([from].concat(path), 2), w: 2.7, kind: 'enlace' });
    };
    const ends = (pts) => [pts[0], pts[pts.length - 1]];
    const nearEnd = (pts) => { const [a, b] = ends(pts); let da = Infinity, db = Infinity; for (const r of mains) for (const q of r.pts) { da = Math.min(da, (q[0] - a[0]) ** 2 + (q[1] - a[1]) ** 2); db = Math.min(db, (q[0] - b[0]) ** 2 + (q[1] - b[1]) ** 2); } return da < db ? a : b; };
    for (const s of R.sites) {
      if (T.cityDist(s.x, s.z) < 60) continue;                      // (las afueras ya tienen sus rutas)
      let pts = null, w = 3.2, rot0 = 0.2;
      if (s.kind === 'pueblo' || s.kind === 'pueblo_q') { pts = line(s, -44, 0, 44, 0); rot0 = s.kind === 'pueblo_q' ? 0.45 : 0.2; }
      else if (s.kind === 'gasolinera') { pts = line(s, -18, -4.5, 18, -4.5); w = 4.2; rot0 = 0.1; }
      else if (s.kind === 'fuerte') { pts = line(s, 0, -36, 0, 30); w = 2.6; rot0 = 0.55; }
      if (pts) { roads.push({ pts, w, kind: 'calle', rot0 }); link(nearEnd(pts)); }
      else if (s.kind === 'granja' || s.kind === 'iglesia') link(local(s, 0, -(s.rad0 * 0.7)));
    }
    for (const r of roads) if (r.kind) for (const [x, z] of r.pts) {
      const k = Math.floor(x / 32) * 1000 + Math.floor(z / 32);
      let l = rgrid.get(k); if (!l) rgrid.set(k, l = []);
      l.push(x, z);
    }
  }
  function roadMesh() {
    const T = G.Terra, pos = [], col = [], idx = [];
    const ASF = lin(0x4d4e50), ASF2 = lin(0x5b5a56), DIRT = lin(0x6f604a), SH = lin(0x6a5d48), LINE = lin(0xb9b49c);
    const rnd = G.Util.mulberry32(907);
    const vert = (x, z, c, lift) => { pos.push(x, T.ground(x, z) + (lift || 0.07), z); col.push(c.r, c.g, c.b); return pos.length / 3 - 1; };
    const tmp = new THREE.Color(), tmp2 = new THREE.Color();
    for (const r of roads) {
      const P = r.pts, n = P.length;
      let L = 0;
      for (let i = 1; i < n; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      let acc = 0, prev = null, crack = 0;
      for (let i = 0; i < n; i++) {
        if (i) acc += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
        const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
        // lo gastado: las rutas largas, a partir de 250 m; los tramos cortos, enseguida; las calles de las ruinas,
        // según el sitio (y en las puntas se pierden en tierra); los caminos de unión, a trozos
        const u = acc / L;
        let rot;
        if (r.main) rot = Math.max(0, Math.min(1, (acc - 250) / 500));
        else if (r.kind === 'calle') rot = Math.min(1, r.rot0 + Math.max(0, 1 - Math.min(acc, L - acc) / 10) * 0.7);
        else if (r.kind === 'enlace') rot = 0.45 + 0.35 * Math.sin(acc * 0.035 + L) * Math.sin(acc * 0.011);
        else rot = Math.min(1, u * 1.3);
        crack = rnd() < 0.2 ? rnd() : crack * 0.6;
        const k = Math.min(1, rot * 0.85 + crack * 0.45);
        tmp.copy(rnd() < 0.5 ? ASF : ASF2).lerp(DIRT, k);
        tmp2.copy(tmp).lerp(SH, 0.8);
        const w = r.w * (1 - rot * 0.35) * (0.94 + rnd() * 0.1) * (r.main || r.kind ? 1 : 1 - u * 0.3), j1 = (rnd() - 0.5) * 0.5, j2 = (rnd() - 0.5) * 0.5;
        const so = 1.1 + rnd() * 0.5;                                      // (el arcén de tierra: el borde no se corta de golpe)
        const [x, z] = P[i];
        if (inCore(x, z)) { prev = null; continue; }                   // (dentro de un mapa pegado va su calle)
        const o0 = vert(x - nx * (w + j1 + so), z - nz * (w + j1 + so), tmp2, 0.05), v0 = vert(x - nx * (w + j1), z - nz * (w + j1), tmp);
        const v1 = vert(x + nx * (w + j2), z + nz * (w + j2), tmp), o1 = vert(x + nx * (w + j2 + so), z + nz * (w + j2 + so), tmp2, 0.05);
        if (prev) {
          const [p0, p1, p2, p3] = prev;
          idx.push(p0, p1, o0, p1, v0, o0);        // (hacia arriba)
          idx.push(p1, p2, v0, p2, v1, v0);
          idx.push(p2, p3, v1, p3, o1, v1);
        }
        prev = [o0, v0, v1, o1];
        // la raya del medio (borrosa), en el asfalto que queda
        if (r.main && k < 0.35 && i % 3 === 0 && i + 1 < n) {
          const [x2, z2] = P[i + 1], hw = 0.08;
          const q0 = vert(x - nx * hw, z - nz * hw, LINE, 0.09), q1 = vert(x + nx * hw, z + nz * hw, LINE, 0.09), q2 = vert(x2 - nx * hw, z2 - nz * hw, LINE, 0.09), q3 = vert(x2 + nx * hw, z2 + nz * hw, LINE, 0.09);
          idx.push(q0, q1, q2, q1, q3, q2);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals(); geo.computeBoundingSphere();
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const mesh = new THREE.Mesh(geo, m);
    mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.name = 'ciudad_rutas';
    return mesh;
  }
  // la vía: el balasto (una cinta), los dos carriles y las traviesas (alguna que falta), siguiendo el terreno; por
  // trozos de unos 120 m (así lo que no se ve ni se dibuja)
  function railMesh() {
    const T = G.Terra, out = [];
    if (!rails || rails.length < 2) return out;
    // (un punto cada 1,5 m, para las traviesas)
    const P = [];
    for (let i = 1; i < rails.length; i++) {
      const [ax, az] = rails[i - 1], [bx, bz] = rails[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 1.5));
      for (let k = 0; k < n; k++) P.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
    }
    P.push(rails[rails.length - 1]);
    const rnd = G.Util.mulberry32(5150);
    const BAL = 0x6e675c, BAL2 = 0x5e584f, WOODC = 0x4e4032, STEEL = 0x5a5550;
    let M = null, acc = 0, prev = null;
    const flush = () => { if (M && M.count) { const mesh = new THREE.Mesh(M.build(), mat); mesh.receiveShadow = true; mesh.castShadow = false; mesh.matrixAutoUpdate = false; mesh.geometry.computeBoundingSphere(); mesh.name = 'ciudad_via'; out.push(mesh); } M = new G.Mesher(); acc = 0; };
    flush();
    for (let i = 0; i < P.length; i++) {
      const [x, z] = P[i];
      if (inCore(x, z) || T.ground(x, z) < T.water(x, z) + 0.2) { prev = null; continue; }
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l, nx = -tz, nz = tx, ry = Math.atan2(tx, tz);
      const y = T.ground(x, z);
      const cur = { x, z, y, nx, nz };
      if (prev) {
        // el balasto (un trapecio bajo) entre este punto y el anterior
        const W1 = 1.7, W2 = 2.3, col = rnd() < 0.5 ? BAL : BAL2;
        const pa = [prev.x - prev.nx * W1, prev.y + 0.12, prev.z - prev.nz * W1], pb = [prev.x + prev.nx * W1, prev.y + 0.12, prev.z + prev.nz * W1];
        const ca = [x - nx * W1, y + 0.12, z - nz * W1], cb = [x + nx * W1, y + 0.12, z + nz * W1];
        // (el orden de las esquinas da hacia dónde mira cada cara: hacia arriba y hacia fuera)
        M.quad(pa, pb, cb, ca, col);
        M.quad(pa, ca, [x - nx * W2, y - 0.08, z - nz * W2], [prev.x - prev.nx * W2, prev.y - 0.08, prev.z - prev.nz * W2], BAL2);
        M.quad([prev.x + prev.nx * W2, prev.y - 0.08, prev.z + prev.nz * W2], [x + nx * W2, y - 0.08, z + nz * W2], cb, pb, BAL2);
        // los carriles: la cara de arriba y la de dentro (lo que se ve)
        for (const sd of [-0.72, 0.72]) {
          const e = sd < 0 ? 0.04 : -0.04, yA = prev.y + 0.35, yB = y + 0.35;
          const a0 = [prev.x + prev.nx * (sd - 0.04), yA, prev.z + prev.nz * (sd - 0.04)], a1 = [prev.x + prev.nx * (sd + 0.04), yA, prev.z + prev.nz * (sd + 0.04)];
          const b0 = [x + nx * (sd - 0.04), yB, z + nz * (sd - 0.04)], b1 = [x + nx * (sd + 0.04), yB, z + nz * (sd + 0.04)];
          M.quad(a0, a1, b1, b0, 0x8a847c);
          const ai = [prev.x + prev.nx * (sd + e), yA, prev.z + prev.nz * (sd + e)], bi = [x + nx * (sd + e), yB, z + nz * (sd + e)];
          M.quad([ai[0], yA - 0.12, ai[2]], [bi[0], yB - 0.12, bi[2]], bi, ai, STEEL);
        }
        acc += 1.5;
      }
      // la traviesa (la cara de arriba y la de delante)
      if (rnd() > 0.06) {
        const col = rnd() < 0.2 ? 0x3e3428 : WOODC, hw = 1.15, hd = 0.12, ys = y + 0.24;
        const p = (u, v, yy) => [x + nx * u + tx * v, yy, z + nz * u + tz * v];
        M.quad(p(-hw, -hd, ys), p(hw, -hd, ys), p(hw, hd, ys), p(-hw, hd, ys), col);
        M.quad(p(-hw, hd, ys), p(hw, hd, ys), p(hw, hd, ys - 0.12), p(-hw, hd, ys - 0.12), col);
      }
      prev = cur;
      if (acc > 120) { flush(); prev = null; i--; }
    }
    flush();
    return out;
  }
  function poleMesh() {
    const M = new G.Mesher(), WOOD = 0x4f4134, q = new THREE.Quaternion(), e = new THREE.Euler(), m4 = new THREE.Matrix4(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const BOX = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), CYL = new THREE.CylinderGeometry(0.13, 0.17, 1, 6).toNonIndexed();
    for (const p of poles) {
      // de pie (algo torcido) o caído junto a la ruta
      if (p.fall) e.set(Math.PI / 2 - 0.05, p.a + Math.PI / 2, 0, 'YXZ'); else e.set(p.tilt, p.a, p.tz, 'YXZ');
      q.setFromEuler(e);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q), H = 8.5, base = new THREE.Vector3(p.x, p.y - (p.fall ? -0.15 : 0.4), p.z);
      m4.compose(v.copy(base).addScaledVector(up, H / 2), q, sc.set(1, H, 1)); M.add(CYL, m4, WOOD, 0, 0.1);
      m4.compose(v.copy(base).addScaledVector(up, H - 0.7), q, sc.set(1.9, 0.14, 0.14)); M.add(BOX, m4, WOOD, 0, 0.1);
    }
    BOX.dispose(); CYL.dispose();
    if (!M.count) return null;
    const mesh = new THREE.Mesh(M.build(), mat);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.name = 'ciudad_postes';
    mesh.geometry.computeBoundingSphere();
    return mesh;
  }

  function build() {
    const P = G.Maps && G.Maps.bigCity, T = G.Terra;
    if (!P || !T || !T.CITY) return;
    C = T.CITY;
    const N = P.N, CS = P.CS, y0 = C.y - 0.6;
    const per = [], whole = new G.Mesher();
    for (let i = 0; i < N * N; i++) per.push(new G.Mesher());
    const BOX = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), m4 = new THREE.Matrix4();
    const put = (x0, z0, x1, z1, top, hex) => {
      const cx = Math.min(N - 1, Math.floor((x0 + x1) / 2 / CS)), cz = Math.min(N - 1, Math.floor((z0 + z1) / 2 / CS));
      const w = x1 - x0, d = z1 - z0, h = top - y0, X = C.x0 + (x0 + x1) / 2, Z = C.z0 + (z0 + z1) / 2;
      m4.makeScale(w, h, d).setPosition(X, y0 + h / 2, Z);
      per[cz * N + cx].add(BOX, m4, hex, 0, 0.1);
      whole.add(BOX, m4, hex, 0, 0.1);
    };
    for (const f of P.facs) put(f.x0, f.z0, f.x1, f.z1, C.y + f.h, WALL[f.st % 4]);
    for (const b of P.blds) put(b.rect[0], b.rect[1], b.rect[2], b.rect[3], C.y + b.floors * 3.1 + 0.9, 0x8e877a);
    mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    group = new THREE.Group(); group.name = 'ciudad_siluetas';
    parts = [];
    for (let i = 0; i < N * N; i++) {
      if (!per[i].count) { parts.push(null); continue; }
      const m = new THREE.Mesh(per[i].build(), mat);
      m.matrixAutoUpdate = false; m.visible = false; m.geometry.computeBoundingSphere();
      parts.push({ m, cx: C.x0 / CS + (i % N), cz: C.z0 / CS + Math.floor(i / N) });
      group.add(m);
    }
    all = new THREE.Mesh(whole.build(), mat);
    all.matrixAutoUpdate = false; all.geometry.computeBoundingSphere();
    group.add(all);
    BOX.dispose();
    scene.add(group);
    // las rutas y los postes (siempre: son baratos)
    planRoads();
    ruinStreets();
    extra = new THREE.Group(); extra.name = 'ciudad_afueras'; extra.userData.shStatic = true;
    extra.add(roadMesh());
    const pm = poleMesh();
    if (pm) extra.add(pm);
    for (const rm of railMesh()) extra.add(rm);
    scene.add(extra);
  }

  const Ciudad = {
    get active() { return !!group; },
    init(sc) { Ciudad.dispose(); scene = sc; build(); },
    // 0 lejos (o en lo alto), 1 dentro: cuánto se cierra la niebla
    fogK(p) {
      const T = G.Terra;
      if (!T || !T.cityDist) return 0;
      const d = T.cityDist(p.x, p.z), alt = p.y - T.CITY.y;
      return (1 - sm(25, 420, d)) * (1 - sm(25, 140, alt));
    },
    // las rutas (se trazan una vez: las usan las ruinas y los árboles antes de que se arme nada)
    roads() { if (!G.Terra || !G.Terra.CITY) return []; C = G.Terra.CITY; return planRoads(); },
    roadDist(x, z) { return roadDist(x, z); },
    get rails() { return rails; },
    // ¿choca con un poste? (los de pie)
    hit(x, z, r) {
      for (const p of poles) { if (p.fall) continue; const e = 0.2 + (r || 0.3); if (Math.abs(p.x - x) < e && Math.abs(p.z - z) < e && (p.x - x) ** 2 + (p.z - z) ** 2 < e * e) return true; }
      return false;
    },
    // ¿está (x, z) dentro de la ciudad?
    inside(x, z) { const T = G.Terra; return !!(T && T.cityDist) && T.cityDist(x, z) <= 0; },
    // cada fotograma: qué siluetas se ven (las de los trozos que no están armados)
    update() {
      if (!group) return;
      const W = G.World;
      let any = false;
      for (const q of parts) if (q && W.chunkShown(q.cx, q.cz)) { any = true; break; }
      all.visible = !any;
      for (const q of parts) if (q) q.m.visible = any && !W.chunkShown(q.cx, q.cz);
    },
    dispose() {
      if (!group) return;
      scene.remove(group);
      group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      if (extra) { scene.remove(extra); extra.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material !== mat) o.material.dispose(); } }); }
      if (mat) mat.dispose();
      group = null; all = null; parts = []; mat = null; extra = null; roads = null; rgrid = null; poles = []; rails = null;
    }
  };
  G.Ciudad = Ciudad;
})();
