// Las ruinas del mundo grande (2026-11): lo que quedó después de la guerra, repartido por toda la isla como las
// ruinas de Limgrave. Sitios con nombre (la capilla junto al inicio, el fuerte del paso norte, el pueblo quemado, las
// granjas, la gasolinera, las torres de vigía, el campamento militar, la línea de torres de alta tensión) y unas
// setenta ruinas sueltas (casas sin techo, paredes, coches quemados, columnas, arcos).
//   Cada sitio es un plan (piezas y paredes que chocan) que se calcula al empezar (es poco); la malla de cada uno se
//   arma cuando entra en lo que se ve (unas pocas por fotograma, lo de cerca primero) y se esconde detrás de la
//   niebla. Una malla por sitio (con G.Mesher: colores por vértice), así que pocas llamadas de dibujo. Desde lejos
//   solo se dibujan las piezas grandes (los escombros chicos van al final de la malla y se cortan).
//   Choques: rectángulos girados y círculos en una rejilla de 32 m (MAPS.mundo.blockAt → hit).
(function () {
  'use strict';
  const G = window.Game = window.Game || {};
  const T = () => G.Terra;
  const GCELL = 32, BUDGET_MS = 2.2, DETAIL = 320;
  // colores (sRGB; G.Mesher los pasa a lineal)
  const C = {
    stone: 0x8c8478, stone2: 0x7b7468, stoneD: 0x5b554d, brick: 0x84624f, brickD: 0x5c4538, plaster: 0xa29a8c, plasterD: 0x6d675e,
    wood: 0x66513d, woodD: 0x4a3c2f, metal: 0x74787b, rust: 0x74503a, burnt: 0x3f3934, sandbag: 0x8f8264, olive: 0x535a44, tile: 0x7e4c3b
  };
  const MATS = [[C.stone, C.stoneD], [C.brick, C.brickD], [C.plaster, C.plasterD], [C.stone2, C.stoneD]];
  let scene = null, group = null, mat = null, sites = [], grid = new Map(), cover = new Map(), last = { x: NaN, z: NaN, R: 0 }, pending = false;
  const stats = { sites: 0, built: 0, shown: 0, tris: 0, cols: 0 };

  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  // restar el hueco [a, b] de una lista de tramos
  function cut(parts, a, b) {
    const out = [];
    for (const [y0, y1] of parts) {
      if (b <= y0 || a >= y1) { out.push([y0, y1]); continue; }
      if (a > y0) out.push([y0, a]);
      if (b < y1) out.push([b, y1]);
    }
    return out;
  }

  // ---------------- el plan de un sitio ----------------
  // Un marco: origen (x, z) en el mundo y giro A (como rotation.y de three.js: el eje x local va a (cos A, -sin A)).
  // Todo lo que se pone va en coordenadas del marco; las alturas, sobre el suelo de cada punto (o absolutas).
  class Frame {
    constructor(plan, x, z, A) { this.p = plan; this.x = x; this.z = z; this.A = A; this.c = Math.cos(A); this.s = Math.sin(A); this.r = plan.r; }
    X(lx, lz) { return this.x + lx * this.c + lz * this.s; }
    Z(lx, lz) { return this.z - lx * this.s + lz * this.c; }
    G(lx, lz) { return T().ground(this.X(lx, lz), this.Z(lx, lz)); }
    P3(lx, y, lz) { return [this.X(lx, lz), y, this.Z(lx, lz)]; }
    sub(lx, lz, a) { return new Frame(this.p, this.X(lx, lz), this.Z(lx, lz), this.A + (a || 0)); }
    grow(x, z, e, y) { const d = Math.hypot(x - this.p.x, z - this.p.z) + e; if (d > this.p.rad) this.p.rad = d; if (y > this.p.top) this.p.top = y; }
    // caja de y0 a y1 (absolutas); small: escombro (no se dibuja de lejos)
    box(lx, lz, y0, y1, w, d, ry, c, rx, rz, small) {
      const x = this.X(lx, lz), z = this.Z(lx, lz);
      this.p.parts.push({ t: 0, x, y: (y0 + y1) / 2, z, w, h: y1 - y0, d, rx: rx || 0, ry: this.A + (ry || 0), rz: rz || 0, c, sm: !!small });
      this.grow(x, z, Math.max(w, d) / 2, y1);
    }
    boxG(lx, lz, h0, h1, w, d, ry, c, rx, rz, small) { const g = this.G(lx, lz); this.box(lx, lz, g + h0, g + h1, w, d, ry, c, rx, rz, small); }
    cylG(lx, lz, h0, h1, r0, r1, c, seg, rx, ry, rz, small) {
      const g = this.G(lx, lz), x = this.X(lx, lz), z = this.Z(lx, lz);
      this.p.parts.push({ t: 2, x, y: g + (h0 + h1) / 2, z, r0, r1, h: h1 - h0, c, seg: seg || 8, rx: rx || 0, ry: this.A + (ry || 0), rz: rz || 0, sm: !!small });
      this.grow(x, z, Math.max(r0, r1), g + h1);
    }
    cyl(lx, lz, y, r0, r1, h, c, seg, rx, ry, rz, small) {
      const x = this.X(lx, lz), z = this.Z(lx, lz);
      this.p.parts.push({ t: 2, x, y, z, r0, r1, h, c, seg: seg || 8, rx: rx || 0, ry: this.A + (ry || 0), rz: rz || 0, sm: !!small });
      this.grow(x, z, Math.max(r0, r1, h / 2), y + h / 2);
    }
    cone(lx, lz, y, r, h, c, seg) { const x = this.X(lx, lz), z = this.Z(lx, lz); this.p.parts.push({ t: 3, x, y, z, r, h, c, seg: seg || 8 }); this.grow(x, z, r, y + h / 2); }
    // viga entre dos puntos del mundo [x, y, z]
    beam(a, b, w, c, d, small) { this.p.parts.push({ t: 1, a, b, w, d: d || w, c, sm: !!small }); this.grow(a[0], a[2], w, a[1]); this.grow(b[0], b[2], w, b[1]); }
    // choques
    obb(lx, lz, hw, hd, ry) { this.p.cols.push({ k: 0, x: this.X(lx, lz), z: this.Z(lx, lz), hx: hw, hz: hd, a: this.A + (ry || 0) }); }
    circ(lx, lz, r) { this.p.cols.push({ k: 1, x: this.X(lx, lz), z: this.Z(lx, lz), r }); }
    // una pared de (ax, az) a (bx, bz), en columnas de ~1,2 m con el borde de arriba roto:
    //   o.h alto, o.th grueso, o.c color (o.c2 el quemado, o.soot cuánto), o.breaks/o.keep (derrumbes: cuántos y qué
    //   queda), o.jag (cuánto se mella), o.gable (hastial: más alta en el medio), o.cren (almenas),
    //   o.doors [[t, ancho, alto]], o.wins [[t, ancho, desde, hasta]] (t: 0..1 a lo largo)
    wall(ax, az, bx, bz, o) {
      const r = this.r, dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
      if (L < 0.3) return;
      const th = o.th || 0.42, H = o.h, ang = Math.atan2(-dz, dx);
      const n = Math.max(1, Math.round(L / (o.cw || 1.25))), cw = L / n;
      const nb = o.breaks != null ? o.breaks : (r() < 0.75 ? 1 : 0) + (r() < 0.3 ? 1 : 0);
      const br = [];
      for (let i = 0; i < nb; i++) br.push({ t: r(), w: 0.12 + r() * 0.3, k: o.keep != null ? o.keep * (0.7 + r() * 0.6) : 0.08 + r() * 0.45 });
      const jag = o.jag != null ? o.jag : 0.45;
      let run = null;
      const flush = () => {
        const sm = (run[0] + run[1]) / 2 / L;
        this.obb(ax + dx * sm, az + dz * sm, (run[1] - run[0]) / 2, th / 2 + 0.04, ang);
        run = null;
      };
      for (let i = 0; i < n; i++) {
        const s = (i + 0.5) * cw, t = s / L, lx = ax + dx * t, lz = az + dz * t, g = this.G(lx, lz);
        let m = 1;
        if (o.gable) m *= 1 + o.gable * (1 - Math.abs(2 * t - 1));
        for (const b of br) { const u = Math.abs(t - b.t) / b.w; if (u < 1) m = Math.min(m, b.k + (1 - b.k) * u * u); }
        let top = H * m - r() * jag;
        if (o.cren && i % 2 === 0 && m > 0.95) top += 0.75;
        top = Math.max(0.3, top);
        let parts = [[-0.6, top]], door = false;
        for (const d of (o.doors || [])) if (Math.abs(s - d[0] * L) < d[1] / 2) { parts = cut(parts, -1, d[2]); door = true; }
        for (const w of (o.wins || [])) if (Math.abs(s - w[0] * L) < w[1] / 2) parts = cut(parts, w[2], w[3]);
        const c = o.soot && r() < o.soot ? (o.c2 || C.burnt) : o.c;
        for (const [y0, y1] of parts) if (y1 - y0 > 0.25) { this.box(lx, lz, g + y0, g + y1, cw * 1.03, th, ang, c); if (y0 < -0.5) this.p.parts[this.p.parts.length - 1].nb = true; }
        if (!door && top > 0.5) { if (!run) run = [s - cw / 2, s + cw / 2]; else run[1] = s + cw / 2; }
        else if (run) flush();
      }
      if (run) flush();
    }
    // escombros: piedras y trozos de pared caídos alrededor de (lx, lz)
    rubble(lx, lz, rad, n, c, big) {
      const r = this.r;
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * rad, x = lx + Math.cos(a) * d, z = lz + Math.sin(a) * d;
        const s = (big ? 0.5 : 0.18) + r() * (big ? 0.9 : 0.5), g = this.G(x, z);
        this.box(x, z, g - s * 0.35, g + s * (0.35 + r() * 0.4), s * (1 + r()), s * (0.7 + r() * 0.8), r() * 3, r() < 0.2 ? C.stoneD : c, r() * 0.6, r() * 0.6, !big);
      }
      if (big && rad > 1.2) this.circ(lx, lz, rad * 0.55);
    }
  }
  function Plan(x, z, a, seed) { this.x = x; this.z = z; this.a = a; this.r = rng(seed); this.parts = []; this.cols = []; this.rad = 2; this.top = -Infinity; }

  // ---------------- lo que hay: generadores (cada uno en su marco, mirando a -z) ----------------
  function casa(F, o = {}) {
    const r = F.r, w = o.w || 6 + r() * 3.5, d = o.d || 5 + r() * 2.5;
    const two = o.two != null ? o.two : r() < 0.22;
    const H = (two ? 5.7 : 3.1) + r() * 0.5;
    const ruin = o.ruin != null ? o.ruin : r();
    const [c, c2] = o.mat || MATS[Math.floor(r() * 3)];
    const th = 0.4, e = th / 2, hk = 1 - ruin * 0.42, soot = o.soot != null ? o.soot : (r() < 0.4 ? 0.25 : 0);
    const keep = 0.06 + (1 - ruin) * 0.4;
    const wins = (n, skip) => {
      const a = [];
      for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; if (skip && Math.abs(t - skip) < 0.2) continue; a.push([t, 1.0, 0.95, 2.05]); if (two) a.push([t, 1.0, 3.75, 4.85]); }
      return a;
    };
    const dt = 0.5 + (r() - 0.5) * 0.3;
    const base = { h: H * hk, th, c, c2, soot, keep };
    const low = ruin > 0.82;
    F.wall(-w / 2 - e, -d / 2, w / 2 + e, -d / 2, Object.assign({}, base, { doors: [[dt, 1.25, 2.2]], wins: wins(Math.round(w / 3), dt) }));
    F.wall(-w / 2, -d / 2 + e, -w / 2, d / 2 - e, Object.assign({}, base, { wins: wins(Math.round(d / 3.2)) }));
    F.wall(w / 2 + e, d / 2, -w / 2 - e, d / 2, Object.assign({}, base, low ? { h: 0.7 + r() * 0.5, breaks: 0, jag: 0.3 } : { wins: wins(Math.round(w / 3)) }));
    F.wall(w / 2, d / 2 - e, w / 2, -d / 2 + e, Object.assign({}, base, low ? { h: 0.6 + r() * 0.5, breaks: 0, jag: 0.3 } : { wins: wins(Math.round(d / 3.2)), doors: r() < 0.3 ? [[0.5, 1.1, 2.1]] : [] }));
    const g0 = F.G(0, 0);
    // chimenea
    if (r() < 0.35) F.boxG(-w / 2 + 0.7, d / 4, -0.5, H * hk + 1.2 - r() * 1.5, 0.85, 0.85, 0, c);
    // lo que queda del techo: vigas (algunas caídas)
    if (ruin < 0.7 && r() < 0.65) {
      const nb = 2 + Math.floor(r() * 3), yt = g0 + H * hk - 0.1, wc = r() < 0.5 ? C.woodD : C.burnt;
      for (let k = 0; k < nb; k++) {
        const z = -d / 2 + 0.6 + k * (d - 1.2) / Math.max(1, nb - 1);
        if (r() < 0.35) F.beam(F.P3(-w / 2 + 0.2, yt, z), F.P3(-w * 0.1, F.G(-w * 0.1, z) + 0.1, z + (r() - 0.5) * 1.5), 0.18, wc);
        else { F.beam(F.P3(-w / 2 + 0.1, yt, z), F.P3(0, yt + 1.5, z), 0.17, wc); if (r() < 0.5) F.beam(F.P3(w / 2 - 0.1, yt, z), F.P3(0, yt + 1.5, z), 0.17, wc); }
      }
    }
    // el piso de arriba, a medias
    if (two && ruin < 0.6) F.box(-w / 4, -d / 4, g0 + 2.85, g0 + 3.1, w * 0.5, d * 0.5, 0, C.woodD);
    // escombros
    F.rubble(0, 0, Math.min(w, d) * 0.4, 6 + Math.round(ruin * 10), c);
    if (ruin > 0.45) F.rubble((r() - 0.5) * w * 0.4, (r() - 0.5) * d * 0.4, 1.4 + ruin, 4, c, true);
    F.rubble(0, -d / 2 - 1.2, w * 0.5, 4, c);
  }

  function iglesia(F) {
    const r = F.r, W = 9.5, D = 19 + r() * 4, H = 7.2 + r() * 1.2, th = 0.62, e = th / 2, c = C.stone;
    // la fachada (hastial, puerta grande y el rosetón) y los muros largos con ventanales
    F.wall(-W / 2 - e, -D / 2, W / 2 + e, -D / 2, { h: H, th: 0.75, c, gable: 0.4, doors: [[0.5, 2.6, 3.5]], wins: [[0.5, 1.4, 4.8, 6.4]], breaks: 1, keep: 0.45, jag: 0.35 });
    const nw = Math.floor(D / 3.4), wn = [];
    for (let k = 0; k < nw; k++) wn.push([(k + 0.5) / nw, 1.3, 2.3, 5.3]);
    F.wall(-W / 2, -D / 2 + e, -W / 2, D / 2, { h: H, th, c, wins: wn, breaks: 1 + (r() < 0.5 ? 1 : 0) });
    F.wall(W / 2, D / 2, W / 2, -D / 2 + e, { h: H, th, c, wins: wn, breaks: 1 });
    // el ábside: medio círculo detrás
    const NA = 5;
    for (let k = 0; k < NA; k++) {
      const a0 = k / NA * Math.PI, a1 = (k + 1) / NA * Math.PI;
      F.wall(W / 2 * Math.cos(a0), D / 2 + W / 2 * Math.sin(a0), W / 2 * Math.cos(a1), D / 2 + W / 2 * Math.sin(a1), { h: H * 0.85, th, c, breaks: r() < 0.4 ? 1 : 0, wins: k === 2 ? [[0.5, 1.0, 2.5, 5.0]] : [] });
    }
    // el campanario, pegado a la fachada
    const S = 4.4, tx = -W / 2 - S / 2 + 0.25, tz = -D / 2 + S / 2 - 0.4, HT = 13 + r() * 3.5, TF = F.sub(tx, tz, 0);
    const slit = [[0.5, 0.5, HT * 0.4, HT * 0.4 + 1.2], [0.5, 1.2, HT * 0.72, HT * 0.72 + 2.0]];
    TF.wall(-S / 2 - 0.35, -S / 2, S / 2 + 0.35, -S / 2, { h: HT, th: 0.7, c, doors: [[0.5, 1.2, 2.4]], wins: slit, breaks: 0, jag: 0.6 });
    TF.wall(-S / 2, -S / 2 + 0.35, -S / 2, S / 2 - 0.35, { h: HT, th: 0.7, c, wins: slit, breaks: 1, keep: 0.55 });
    TF.wall(S / 2 + 0.35, S / 2, -S / 2 - 0.35, S / 2, { h: HT, th: 0.7, c, wins: slit, breaks: 0, jag: 0.8 });
    TF.wall(S / 2, S / 2 - 0.35, S / 2, -S / 2 + 0.35, { h: HT * 0.8, th: 0.7, c, wins: slit, breaks: 1, keep: 0.4 });
    // las columnas de la nave (rotas a distintas alturas) y una caída
    for (const sx of [-2.7, 2.7]) for (let z = -D / 2 + 3.2; z < D / 2 - 1; z += 3.4) {
      if (r() < 0.15) continue;
      const full = r() < 0.3, h = full ? H - 0.4 : 0.8 + r() * 4;
      F.cylG(sx, z, -0.3, h, 0.44, 0.38, C.stone2, 8);
      if (full) F.boxG(sx, z, h, h + 0.4, 1.1, 1.1, 0, C.stone2);
      F.circ(sx, z, 0.5);
    }
    const fz = (r() - 0.5) * D * 0.4, fl = 4.5;
    F.cyl(0.4, fz, F.G(0.4, fz) + 0.3, 0.4, 0.4, fl, C.stone2, 8, 0, 0.4, Math.PI / 2);
    F.obb(0.4, fz, fl / 2, 0.45, 0.4);
    // el altar y los escombros del techo
    F.boxG(0, D / 2 - 0.8, -0.3, 1.05, 2.4, 1.0, 0, C.stone2); F.obb(0, D / 2 - 0.8, 1.25, 0.55, 0);
    F.rubble(-2, 1, 3, 14, c); F.rubble(2.5, -4, 2.2, 5, c, true); F.rubble(-W / 2 - 1.5, D * 0.2, 2, 8, c);
    for (let k = 0; k < 3; k++) { const z = -D / 4 + k * 3; F.beam(F.P3(-W / 2 + 0.3, F.G(-W / 2, z) + H - 0.3, z), F.P3(-0.5, F.G(-0.5, z + 1) + 0.15, z + 1.2), 0.24, C.burnt); }
  }

  function torre(F, o = {}) {
    const r = F.r, S = o.S || 5 + r() * 1.5, H = o.H || 11 + r() * 5, th = 0.75, e = th / 2, c = o.c || C.stone;
    const sl = [[0.5, 0.5, H * 0.35, H * 0.35 + 1.1], [0.5, 0.5, H * 0.68, H * 0.68 + 1.1]];
    const heavy = Math.floor(r() * 4), wo = (k) => ({ h: H, th, c, wins: sl, breaks: k === heavy ? 1 : (r() < 0.3 ? 1 : 0), keep: k === heavy ? 0.15 + r() * 0.3 : 0.75, jag: 0.6 });
    F.wall(-S / 2 - e, -S / 2, S / 2 + e, -S / 2, Object.assign(wo(0), { doors: [[0.5, 1.3, 2.4]] }));
    F.wall(-S / 2, -S / 2 + e, -S / 2, S / 2 - e, wo(1));
    F.wall(S / 2 + e, S / 2, -S / 2 - e, S / 2, wo(2));
    F.wall(S / 2, S / 2 - e, S / 2, -S / 2 + e, wo(3));
    const g0 = F.G(0, 0);
    for (let k = 0; k < 3; k++) if (r() < 0.6) F.box(-S / 2 + 0.9 + k * (S - 1.8) / 2, 0, g0 + H * 0.5, g0 + H * 0.5 + 0.22, 0.25, S - 0.3, 0, C.woodD);
    F.rubble(0, 0, S * 0.3, 8, c);
    const ra = heavy * Math.PI / 2;
    F.rubble(Math.sin(ra) * (S / 2 + 2), -Math.cos(ra) * (S / 2 + 2), 2.4, 6, c, true);
  }
  // torre redonda: 12 tramos alrededor, con un derrumbe hacia un lado
  function torreR(F, o = {}) {
    const r = F.r, R = o.R || 3.2 + r() * 0.8, H = o.H || 10 + r() * 5, th = 0.8, N = 12, c = o.c || C.stone2;
    const fb = r() * Math.PI * 2, keep = 0.2 + r() * 0.4, seg = 2 * R * Math.sin(Math.PI / N) * 1.1;
    for (let k = 0; k < N; k++) {
      const f = (k + 0.5) / N * Math.PI * 2, lx = R * Math.sin(f), lz = -R * Math.cos(f), ang = Math.atan2(-Math.sin(f), Math.cos(f));
      const m = 1 - (1 - keep) * Math.pow(Math.max(0, Math.cos(f - fb)), 3);
      const top = Math.max(0.4, H * m - r() * 0.7), g = F.G(lx, lz);
      let parts = [[-0.6, top]], door = false;
      if (k === 0 || k === N - 1) { if (k === 0) { parts = cut(parts, -1, 2.4); door = true; } }
      if (k % 3 === 1) parts = cut(parts, H * 0.55, H * 0.55 + 1.1);
      for (const [y0, y1] of parts) if (y1 - y0 > 0.25) F.box(lx, lz, g + y0, g + y1, seg, th, ang, c);
      if (!door) F.obb(lx, lz, seg / 2, th / 2 + 0.04, ang);
    }
    F.rubble(Math.sin(fb) * (R + 2.2), -Math.cos(fb) * (R + 2.2), 2.6, 6, c, true);
    F.rubble(0, 0, R * 0.5, 6, c);
  }

  function fuerte(F) {
    const r = F.r, L = 34, th = 1.8, H = 7 + r() * 1.5, c = C.stone2;
    F.wall(-L, 0, -6.6, 0, { h: H, th, c, cren: true, breaks: 1 + (r() < 0.5 ? 1 : 0), keep: 0.15, jag: 0.4 });
    F.wall(6.6, 0, L, 0, { h: H, th, c, cren: true, breaks: 1 + (r() < 0.5 ? 1 : 0), keep: 0.15, jag: 0.4 });
    // el portón: dinteles sobre la entrada (5 m de alto); a veces caído
    const gl = F.G(0, 0);
    if (r() < 0.6) F.box(0, 0, gl + 5.2, gl + H + 0.3, 6.8, th, 0, c);
    else F.rubble(0, 1.5, 2.2, 6, c, true);
    torreR(F.sub(-4.9, 0.4, Math.PI), { R: 3.2, H: H + 3, c });
    torreR(F.sub(4.9, 0.4, Math.PI), { R: 3.2, H: H + 2.5, c });
    torre(F.sub(-L - 2.4, 0, 0), { S: 5, H: H + 2, c });
    torre(F.sub(L + 2.4, 0, 0), { S: 5, H: H + 1.5, c });
    // el andamio de madera por dentro (quemado)
    for (let x = -L + 3; x < L - 2; x += 4.2) {
      if (Math.abs(x) < 9 || r() < 0.3) continue;
      const g = F.G(x, 2.2);
      F.beam(F.P3(x, g - 0.3, 2.2), F.P3(x, g + H - 2.2, 2.2), 0.22, C.burnt);
      if (r() < 0.6) F.beam(F.P3(x, g + H - 2.2, 2.2), F.P3(x + 4.2, F.G(x + 4.2, 2.2) + H - 2.2 - r() * 2.5, 2.2), 0.2, C.woodD);
    }
    F.rubble(-L / 2, 3, 4, 10, c); F.rubble(L / 2, -3, 4, 10, c);
  }

  function columnas(F) {
    const r = F.r, N = 8, R = 6.5;
    for (let k = 0; k < N; k++) {
      const a = k / N * Math.PI * 2, x = Math.sin(a) * R, z = -Math.cos(a) * R;
      F.boxG(x, z, -0.3, 0.08, 1.8, 1.8, a, C.stone2);
      if (r() < 0.2) continue;
      const full = r() < 0.35, h = full ? 5.4 : 0.8 + r() * 3.6;
      F.cylG(x, z, 0, h, 0.5, 0.42, C.stone, 8);
      if (full) F.boxG(x, z, h, h + 0.35, 1.25, 1.25, a, C.stone);
      F.circ(x, z, 0.55);
    }
    for (let k = 0; k < 12; k++) { const a = (k + 0.5) / 12 * Math.PI * 2, d = 2 + r() * 2.5; F.boxG(Math.sin(a) * d, -Math.cos(a) * d, -0.3, 0.06, 1.6, 1.4, a + r(), C.stoneD); }
    // el pedestal (y lo que quedó de la estatua)
    F.boxG(0, 0, -0.3, 1.35, 1.5, 1.5, 0, C.stone2); F.obb(0, 0, 0.8, 0.8, 0);
    if (r() < 0.6) F.boxG(0.1, 0, 1.35, 2.6, 0.7, 0.55, 0.3, C.stoneD, 0.15, 0.1);
    const fa = r() * Math.PI * 2;
    F.cyl(Math.cos(fa) * 9, Math.sin(fa) * 9, F.G(Math.cos(fa) * 9, Math.sin(fa) * 9) + 0.35, 0.46, 0.46, 4.4, C.stone, 8, 0, fa, Math.PI / 2);
    F.obb(Math.cos(fa) * 9, Math.sin(fa) * 9, 2.2, 0.5, fa);
    F.rubble(0, 0, 8, 10, C.stone);
  }

  function coche(F, lx, lz, ry, o = {}) {
    const r = F.r, K = F.sub(lx, lz, ry), burnt = o.burnt != null ? o.burnt : r() < 0.55;
    const body = burnt ? C.burnt : [C.rust, C.metal, 0x6b5a4a, 0x55606a, 0x7a4636][Math.floor(r() * 5)];
    const sink = burnt ? 0.14 : 0, flip = r() < 0.1, len = 4.2, wid = 1.75;
    if (flip) {
      K.boxG(0, 0, 0.05, 0.85, len, wid, 0, body, 0, 0, 0.08);
      K.boxG(0.25, 0, -0.25, 0.25, 2.3, 1.55, 0, body);
    } else {
      K.boxG(0, 0, 0.3 - sink, 1.05 - sink, len, wid, 0, body, 0, 0, (r() - 0.5) * 0.06);
      K.boxG(0.25, 0, 1.0 - sink, 1.6 - sink, 2.2, 1.55, 0, burnt ? C.burnt : body);
      if (!burnt) for (const [wx, wz] of [[1.35, 0.85], [1.35, -0.85], [-1.35, 0.85], [-1.35, -0.85]]) K.cylG(wx, wz, 0.21, 0.51, 0.36, 0.36, 0x262422, 8, 0, Math.PI / 2, Math.PI / 2, true);
    }
    K.obb(0, 0, len / 2 + 0.05, wid / 2 + 0.05, 0);
  }
  function camion(F, lx, lz, ry) {
    const K = F.sub(lx, lz, ry), r = F.r, c = r() < 0.5 ? C.olive : C.burnt;
    K.boxG(0, 0, 0.4, 1.3, 7, 2.3, 0, 0x2f2d2a);
    K.boxG(2.6, 0, 1.2, 2.9, 1.8, 2.3, 0, c);
    K.boxG(-0.9, 0, 1.3, 3.5, 4.8, 2.4, 0, c, 0, 0, r() < 0.4 ? 0.05 : 0);
    for (const wx of [2.6, -0.6, -2.4]) for (const wz of [1.05, -1.05]) K.cylG(wx, wz, 0.3, 0.7, 0.5, 0.5, 0x232120, 8, 0, Math.PI / 2, Math.PI / 2, true);
    K.obb(0, 0, 3.55, 1.25, 0);
  }

  function granja(F) {
    const r = F.r, W = 9, D = 13, H = 4.6, c = C.wood, e = 0.2;
    const o = { h: H, th: 0.35, c, c2: C.burnt, soot: 0.3, jag: 0.25, keep: 0.2 };
    F.wall(-W / 2 - e, -D / 2, W / 2 + e, -D / 2, Object.assign({}, o, { doors: [[0.5, 3.6, 3.6]], gable: 0.5 }));
    F.wall(-W / 2, -D / 2 + e, -W / 2, D / 2 - e, Object.assign({}, o, { wins: [[0.3, 1, 1.4, 2.3], [0.7, 1, 1.4, 2.3]] }));
    F.wall(W / 2 + e, D / 2, -W / 2 - e, D / 2, Object.assign({}, o, { gable: 0.5, breaks: 1, keep: 0.1 }));
    F.wall(W / 2, D / 2 - e, W / 2, -D / 2 + e, Object.assign({}, o, { breaks: 2 }));
    // el armazón del techo (a dos aguas, con huecos)
    const g0 = F.G(0, 0);
    for (let z = -D / 2 + 0.4; z <= D / 2 - 0.3; z += 2.2) {
      if (r() < 0.35) continue;
      const y = g0 + H - 0.15;
      F.beam(F.P3(-W / 2, y, z), F.P3(0, y + 3, z), 0.2, C.woodD);
      if (r() < 0.7) F.beam(F.P3(W / 2, y, z), F.P3(0, y + 3, z), 0.2, C.woodD);
    }
    if (r() < 0.7) F.beam(F.P3(0, g0 + H + 2.9, -D / 2), F.P3(0, g0 + H + 2.9 - r() * 2, D / 2 * (0.3 + r() * 0.7)), 0.22, C.woodD);
    // el silo
    const sx = W / 2 + 3.6, sz = -D / 4;
    F.cylG(sx, sz, -0.4, 9.5, 2.4, 2.4, C.metal, 10);
    F.cone(sx, sz, F.G(sx, sz) + 9.5 + 0.7, 2.5, 1.4, C.rust, 10);
    F.circ(sx, sz, 2.5);
    // el cerco
    for (let k = 0; k < 9; k++) {
      if (r() < 0.25) continue;
      const x = -W / 2 - 4 + k * 2.6, z = D / 2 + 4;
      F.boxG(x, z, -0.3, 1.3, 0.16, 0.16, 0, C.woodD, 0, 0, (r() - 0.5) * 0.3, true);
      if (r() < 0.7) F.beam(F.P3(x, F.G(x, z) + 1.0, z), F.P3(x + 2.6, F.G(x + 2.6, z) + 1.0 - r() * 0.8, z), 0.1, C.woodD, 0.1, true);
    }
    F.rubble(0, 0, 4, 8, C.woodD);
    if (r() < 0.6) coche(F, -W / 2 - 4, -D / 2 - 3, r() * 3);
  }

  function gasolinera(F) {
    const r = F.r, g0 = F.G(0, 0), broken = Math.floor(r() * 4);
    const P = [[-4.5, -2.5], [4.5, -2.5], [-4.5, 2.5], [4.5, 2.5]];
    // el techo, caído hacia el lado de la columna rota (las columnas llegan justo debajo)
    const side = P[broken][0] < 0 ? 1 : -1;
    P.forEach(([x, z], k) => { F.box(x, z, F.G(x, z) - 0.3, k === broken ? g0 + 1.6 + r() : g0 + 4.0 + side * 0.159 * x + 0.05, 0.5, 0.5, 0, C.plaster); F.circ(x, z, 0.4); });
    F.box(0, 0, g0 + 4.0, g0 + 4.5, 11.5, 7, 0, C.plasterD, 0, 0, side * 0.16);
    for (const x of [-1.6, 1.6]) { F.boxG(x, 0, -0.2, 1.6, 0.8, 0.5, 0, r() < 0.5 ? 0x8a3a30 : C.rust); F.obb(x, 0, 0.45, 0.3, 0); }
    // la tienda
    casa(F.sub(0, 10, 0), { w: 8, d: 6, two: false, mat: [C.plaster, C.plasterD], ruin: 0.5 + r() * 0.4 });
    // el cartel
    F.cylG(-7.5, -4.5, -0.3, 7, 0.16, 0.16, C.metal, 6); F.circ(-7.5, -4.5, 0.3);
    F.box(-7.5, -4.5, g0 + 6.3, g0 + 7.7, 2.4, 0.22, 0.2, 0x9a8f7a, 0, 0, r() < 0.5 ? 0.25 : 0);
    coche(F, 7.5, -5 + r() * 3, r() * 3); coche(F, -2.5, -7.5, 1.4 + r());
    F.rubble(0, 0, 6, 8, C.plaster);
  }

  function tanque(F) {
    const r = F.r, g0 = F.G(0, 0), H = 9;
    for (const [x, z] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) {
      F.beam(F.P3(x, F.G(x, z) - 0.4, z), F.P3(x * 0.7, g0 + H, z * 0.7), 0.22, C.rust);
      F.circ(x, z, 0.3);
    }
    for (const y of [3, 6]) { const k = 1 - y / H * 0.3; F.beam(F.P3(-1.7 * k, g0 + y, -1.7 * k), F.P3(1.7 * k, g0 + y, 1.7 * k), 0.1, C.rust); F.beam(F.P3(1.7 * k, g0 + y, -1.7 * k), F.P3(-1.7 * k, g0 + y, 1.7 * k), 0.1, C.rust); }
    const tilt = r() < 0.3 ? 0.12 : 0;
    F.cyl(0, 0, g0 + H + 1.7, 2.4, 2.4, 3.4, C.metal, 10, tilt, 0, 0);
    F.cone(0, 0, g0 + H + 4.0, 2.5, 1.3, C.rust, 10);
  }

  function pilon(F, o = {}) {
    const r = F.r, fallen = o.fallen, H = o.short ? 15.5 : 21, b = 3.0, tp = 0.85, g0 = F.G(0, 0) - 0.4;
    const fa = fallen ? 1.38 + r() * 0.12 : 0, cf = Math.cos(fa), sf = Math.sin(fa);
    // (caída: se gira alrededor del eje x local, sobre la base)
    const P = (x, y, z) => { const y2 = y * cf - z * sf, z2 = y * sf + z * cf; return F.P3(x, g0 + y2 + (fallen ? 0.5 : 0), z2); };
    const hw = (y) => y <= 15.5 ? b + (tp - b) * (y / 15.5) : tp;
    const lv = [0, 5, 10, 15.5].concat(o.short ? [] : [18, 21]);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i + 1 < lv.length; i++) {
      const y0 = lv[i], y1 = lv[i + 1], w0 = hw(y0), w1 = hw(y1);
      for (let k = 0; k < 4; k++) {
        const [ax, az] = corners[k], [bx, bz] = corners[(k + 1) % 4];
        F.beam(P(ax * w0, y0, az * w0), P(ax * w1, y1, az * w1), 0.22, C.metal);                         // la pata
        F.beam(P(ax * w1, y1, az * w1), P(bx * w1, y1, bz * w1), 0.12, C.metal, 0.12, true);            // el travesaño
        if (y1 <= 15.5) F.beam(P(ax * w0, y0, az * w0), P(bx * w1, y1, bz * w1), 0.1, C.metal, 0.1, true); // la diagonal
      }
    }
    if (!o.short) {
      F.beam(P(-5.5, 18, 0), P(5.5, 18, 0), 0.24, C.metal);
      F.beam(P(-3.6, 21, 0), P(3.6, 21, 0), 0.2, C.metal);
      F.beam(P(-5.5, 18, 0), P(-tp, 20, 0), 0.1, C.metal, 0.1, true); F.beam(P(5.5, 18, 0), P(tp, 20, 0), 0.1, C.metal, 0.1, true);
    }
    if (fallen) F.obb(0, H * sf * 0.5, b, H * 0.5, 0);
    else for (const [x, z] of corners) F.circ(x * b, z * b, 0.4);
  }

  // un cartel de carretera: dos postes y el tablero (algo caído)
  function cartel(F) {
    const r = F.r, g = F.G(0, 0), H = 4.2 + r() * 1.5, W = 6 + r() * 3, tilt = r() < 0.35 ? (r() - 0.5) * 0.5 : 0;
    for (const s of [-1, 1]) { F.boxG(s * W * 0.32, 0, -0.4, H, 0.22, 0.22, 0, C.woodD); F.circ(s * W * 0.32, 0, 0.25); }
    F.box(0, 0, g + H - 0.2, g + H + 2.6, W, 0.18, 0, [0xb7ab8c, 0x8f9a92, 0xa58a6a][Math.floor(r() * 3)], 0, 0, tilt);
    if (r() < 0.5) F.box(0.4, 0.1, g + H + 0.4, g + H + 1.6, W * 0.5, 0.2, 0, C.rust, 0, 0, tilt);
  }
  // un cerco de tablas roto
  function valla(F) {
    const r = F.r, L = 10 + r() * 14, n = Math.round(L / 2.4);
    for (let k = 0; k <= n; k++) {
      if (r() < 0.2) continue;
      const x = -L / 2 + k * L / n, h = 1.2 + r() * 0.5;
      F.boxG(x, 0, -0.3, h, 0.14, 0.14, 0, C.woodD, 0, 0, (r() - 0.5) * 0.25);
      if (k < n && r() < 0.75) { const g = F.G(x, 0), g2 = F.G(x + L / n, 0); F.beam(F.P3(x, g + 0.5, 0), F.P3(x + L / n, g2 + 0.5 - r() * 0.3, 0), 0.08, C.wood, 0.05, true); F.beam(F.P3(x, g + 1.0, 0), F.P3(x + L / n, g2 + 1.0 - r() * 0.6, 0), 0.08, C.wood, 0.05, true); }
    }
    F.obb(0, 0, L / 2, 0.15, 0);
  }

  function pared(F) {
    const r = F.r, L = 4 + r() * 6, H = 2 + r() * 2.5, [c, c2] = MATS[Math.floor(r() * 4)];
    F.wall(-L / 2, 0, L / 2, 0, { h: H, th: 0.45, c, c2, soot: 0.2, wins: r() < 0.5 ? [[0.5, 1, 0.9, 2.0]] : [] });
    if (r() < 0.5) F.wall(L / 2, 0.2, L / 2, 2 + r() * 4, { h: H * 0.8, th: 0.45, c, c2, soot: 0.2 });
    F.rubble(0, 1.5, L * 0.45, 6, c);
  }
  function arco(F) {
    const r = F.r, H = 4.6 + r() * 1.5, Wd = 2.3, c = C.stone, brk = r() < 0.4 ? (r() < 0.5 ? -1 : 1) : 0;
    for (const s of [-1, 1]) { const h = brk === s ? 1.2 + r() * 1.5 : H; F.boxG(s * Wd, 0, -0.4, h, 1.0, 1.0, 0, c); F.obb(s * Wd, 0, 0.55, 0.55, 0); }
    if (!brk) {
      const g = F.G(0, 0);
      for (let k = 0; k < 5; k++) {
        const a0 = Math.PI - k / 5 * Math.PI, a1 = Math.PI - (k + 1) / 5 * Math.PI;
        F.beam(F.P3(Math.cos(a0) * Wd, g + H + Math.sin(a0) * Wd * 0.8, 0), F.P3(Math.cos(a1) * Wd, g + H + Math.sin(a1) * Wd * 0.8, 0), 0.85, c, 1.0);
      }
    }
    F.rubble(0, 0, 3, 7, c);
  }

  function campamento(F) {
    const r = F.r, c = C.sandbag;
    const sb = { h: 1.0, th: 0.75, c, breaks: 0, jag: 0.15, cw: 1.0 };
    F.wall(-9, -7, 9, -7, Object.assign({}, sb, { doors: [[0.5, 2.6, 2]] }));
    F.wall(-9, -6.6, -9, 6, sb); F.wall(9, 6, 9, -6.6, Object.assign({}, sb, { breaks: 1, keep: 0.3 }));
    // las carpas: armazones caídos
    for (const [x, z] of [[-4.5, 1], [3, 2.5]]) {
      const g = F.G(x, z);
      for (const dz of [-2, 0, 2]) { F.beam(F.P3(x - 1.8, g - 0.2, z + dz), F.P3(x, g + 2.2, z + dz), 0.1, C.woodD, 0.1, true); F.beam(F.P3(x + 1.8, g - 0.2, z + dz), F.P3(x, g + 2.2, z + dz), 0.1, C.woodD, 0.1, true); }
      F.beam(F.P3(x, g + 2.2, z - 2), F.P3(x, g + 2.2 - (r() < 0.5 ? 1.5 : 0), z + 2), 0.1, C.woodD, 0.1, true);
      F.box(x + 0.3, z, g + 0.02, g + 0.12, 3.6, 4.4, r() * 0.4, C.olive, 0, 0, 0.1);
    }
    for (let k = 0; k < 6; k++) { const x = -6 + r() * 12, z = -4 + r() * 8, s = 0.6 + r() * 0.5, ry = r() * 3; F.boxG(x, z, 0, s, s * 1.3, s, ry, 0x5e5030); F.obb(x, z, s * 0.65, s * 0.5, ry); }
    for (let k = 0; k < 4; k++) { const x = 5 + r() * 3, z = -5 + r() * 3; F.cylG(x, z, 0, 0.9, 0.3, 0.3, r() < 0.5 ? C.olive : C.rust, 8, 0, 0, 0, true); }
    camion(F, 0, 9.5, 0.2 + r() * 0.4);
    // el mástil de la radio, caído
    F.beam(F.P3(6, F.G(6, 4), 4), F.P3(6 - 9, F.G(-3, 6) + 0.2, 6), 0.14, C.metal);
  }

  function pueblo(F, o = {}) {
    const r = F.r, n = o.n || 6, burnt = !!o.burnt;
    const slots = [];
    for (let x = -22; x <= 22; x += 11) for (const s of [-1, 1]) slots.push([x + (r() - 0.5) * 3, s * (8.5 + r() * 2), s]);
    slots.sort(() => r() - 0.5);
    for (let k = 0; k < Math.min(n, slots.length); k++) {
      const [x, z, s] = slots[k];
      casa(F.sub(x, z, s > 0 ? Math.PI : 0), { ruin: burnt ? 0.4 + r() * 0.55 : r() * 0.9, soot: burnt ? 0.55 : undefined, mat: burnt ? [C.stone, C.burnt] : undefined });
    }
    for (let k = 0; k < 3; k++) coche(F, -18 + r() * 36, (r() - 0.5) * 3, (r() - 0.5) * 0.6 + (r() < 0.5 ? 0 : Math.PI), { burnt: burnt || undefined });
    if (r() < 0.7) tanque(F.sub(30, 4, 0));
    F.rubble(0, 0, 18, 18, C.stone);
  }

  // ---------------- dónde va cada cosa ----------------
  const KIND = {
    casa: { f: casa, rad: 8, slope: 0.32 }, iglesia: { f: iglesia, rad: 17, slope: 0.28 }, torre: { f: torre, rad: 7, slope: 0.5 },
    torreR: { f: torreR, rad: 6, slope: 0.5 }, fuerte: { f: fuerte, rad: 42, slope: 0.38 }, columnas: { f: columnas, rad: 11, slope: 0.35 },
    granja: { f: granja, rad: 16, slope: 0.3 }, gasolinera: { f: gasolinera, rad: 16, slope: 0.28 }, tanque: { f: tanque, rad: 5, slope: 0.4 },
    pared: { f: pared, rad: 6, slope: 0.4 }, arco: { f: arco, rad: 5, slope: 0.4 }, campamento: { f: campamento, rad: 15, slope: 0.3 },
    pueblo: { f: pueblo, rad: 36, slope: 0.26 }, pueblo_q: { f: (F) => pueblo(F, { n: 7, burnt: true }), rad: 36, slope: 0.3 },
    coches: { f: (F) => { const r = F.r; coche(F, 0, 0, r() * 6); if (r() < 0.6) coche(F, 3 + r() * 3, 2 + r() * 3, r() * 6); }, rad: 6, slope: 0.35 },
    cartel: { f: cartel, rad: 5, slope: 0.5 }, valla: { f: valla, rad: 10, slope: 0.4 },
    pilon: { f: (F) => pilon(F, {}), rad: 5, slope: 0.6 }, pilon_c: { f: (F) => pilon(F, { fallen: true }), rad: 22, slope: 0.6 }, pilon_r: { f: (F) => pilon(F, { short: true }), rad: 5, slope: 0.6 }
  };
  // los sitios con nombre: [tipo, x, z, giro]. El sitio exacto se busca cerca (el llano más parejo)
  const NAMED = [
    ['iglesia', 700, 850, Math.PI / 2],           // la capilla de la loma, lo primero que se ve (la fachada, hacia el inicio)
    ['fuerte', 920, 330, 0],                      // el fuerte del paso norte
    ['pueblo_q', 1660, 820, 0.3],                 // el pueblo quemado
    ['pueblo', 760, 1110, -0.2],                  // el pueblo del oeste, cerca de la playa del sur
    ['pueblo', 1010, 840, 0.15],                  // el pueblo del llano
    ['granja', 960, 1060, 0.6], ['granja', 1420, 1110, -0.4],
    ['gasolinera', 1250, 965, 0.1],
    ['torre', 1760, 470, 0.2], ['torreR', 2060, 1010, 0], ['torre', 560, 1010, 0.8], ['torreR', 300, 760, 0], ['torreR', 1280, 1760, 0],
    ['columnas', 1300, 810, 0], ['columnas', 1880, 700, 0],
    ['iglesia', 910, 1610, 0.4],                  // la capilla de la península
    ['campamento', 760, 600, 0.5], ['campamento', 1550, 300, -0.3],
    ['pueblo', 2290, 1110, 1.2],                  // el puerto del este
    ['iglesia', 1900, 260, 0.2]
  ];
  // la línea de alta tensión: de oeste a este por la llanura (y un ramal a la península)
  const LINES = [[[260, 985], [2150, 860]], [[1000, 1000], [1120, 1640]]];
  const RANDOM_N = 72;
  const RANDOM_W = [['casa', 26], ['pared', 18], ['coches', 12], ['columnas', 6], ['arco', 6], ['torre', 4], ['torreR', 3], ['campamento', 6], ['granja', 5], ['tanque', 3], ['gasolinera', 2], ['iglesia', 2], ['pueblo', 4]];
  const SPAWN = { x: 540, z: 830 };

  // ¿se puede poner algo de radio rad en (x, z)? Devuelve lo desparejo (o Infinity)
  function flatness(x, z, rad, lim) {
    const t = T();
    if (!t.inMap(x - rad, z - rad) || !t.inMap(x + rad, z + rad)) return Infinity;
    if (t.RIVER.at(x, z).d < rad + 12) return Infinity;
    let lo = Infinity, hi = -Infinity, sl = 0;
    for (let k = 0; k < 9; k++) {
      const a = k / 8 * Math.PI * 2, d = k === 8 ? 0 : rad, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      const g = t.ground(px, pz);
      if (g < t.water(px, pz) + 1.2) return Infinity;
      lo = Math.min(lo, g); hi = Math.max(hi, g); sl = Math.max(sl, t.slope(px, pz));
    }
    const sd = t.sand[Math.round((z - t.Z0) / t.STEP) * t.NX + Math.round((x - t.X0) / t.STEP)];
    if (sd > 120) return Infinity;
    if (sl > lim || hi - lo > rad * 0.22 + 1) return Infinity;
    return sl + (hi - lo) / rad;
  }
  let suburb = false;
  function freeOf(x, z, rad) {
    if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < rad + 18) return false;
    if (T().cityDist && T().cityDist(x, z) < rad + (suburb ? 6 : 30)) return false;          // (la ciudad, y un margen)
    if (G.Ciudad && G.Ciudad.roadDist(x, z) < rad + 4) return false;           // (las rutas)
    if (G.Pegados && G.Pegados.near(x, z, rad + 36)) return false;              // (los mapas pegados y su orilla)
    for (const s of sites) if (Math.hypot(s.x - x, s.z - z) < s.rad0 + rad + 16) return false;
    return true;
  }
  function findSpot(x, z, rad, lim, far) {
    let best = null, bs = Infinity;
    for (let d = 0; d <= far; d += 8) {
      const n = d ? Math.max(6, Math.round(d / 6)) : 1;
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        if (!freeOf(px, pz, rad)) continue;
        const f = flatness(px, pz, rad, lim);
        if (f < bs) { bs = f; best = [px, pz]; }
      }
      if (best && bs < lim * 0.6) break;
    }
    return best;
  }
  function addSite(kind, x, z, a, seed) {
    const K = KIND[kind];
    const plan = new Plan(x, z, a, seed);
    K.f(new Frame(plan, x, z, a));
    // hasta dónde se ve: lo alto y lo grande, hasta el final de la niebla; una pared suelta o un coche, menos
    const top = Math.max(1, plan.top - T().ground(x, z));
    const s = { kind, x, z, a, rad0: K.rad, rad: plan.rad, top, see: 300 + plan.rad * 25 + top * 30, plan, mesh: null, cut: 0, used: 0, vis: false };
    sites.push(s);
    for (const c of plan.cols) {
      const e = (c.k ? c.r : Math.hypot(c.hx, c.hz)) + 1;
      for (let gz = Math.floor((c.z - e) / GCELL); gz <= Math.floor((c.z + e) / GCELL); gz++)
        for (let gx = Math.floor((c.x - e) / GCELL); gx <= Math.floor((c.x + e) / GCELL); gx++) {
          const k = gx * 1000 + gz;
          let l = grid.get(k); if (!l) grid.set(k, l = []);
          l.push(c);
        }
      stats.cols++;
    }
    const e = plan.rad + 6;
    for (let gz = Math.floor((z - e) / GCELL); gz <= Math.floor((z + e) / GCELL); gz++)
      for (let gx = Math.floor((x - e) / GCELL); gx <= Math.floor((x + e) / GCELL); gx++) {
        const k = gx * 1000 + gz;
        let l = cover.get(k); if (!l) cover.set(k, l = []);
        l.push(s);
      }
    return s;
  }
  function plan() {
    const t = T(), rnd = rng(9137);
    sites = []; grid = new Map(); cover = new Map(); stats.cols = 0;
    let seed = 100;
    for (const [kind, x, z, a] of NAMED) {
      const K = KIND[kind], at = findSpot(x, z, K.rad, K.slope, 160);
      if (at) addSite(kind, at[0], at[1], a, seed++);
    }
    // las afueras de la ciudad: casas bajas, coches, cercos y carteles junto a las rutas que salen de ella (más
    // cerca de la ciudad, más juntas), y alguna suelta alrededor. Así la ciudad no se corta de golpe en el campo
    const C0 = t.CITY, rds = G.Ciudad ? G.Ciudad.roads() : [];
    if (C0 && rds.length) {
      suburb = true;
      const SUB_W = [['casa', 40], ['coches', 14], ['pared', 10], ['valla', 10], ['cartel', 9], ['granja', 5], ['tanque', 5], ['campamento', 3]];
      const tw = SUB_W.reduce((a, w) => a + w[1], 0);
      const pick = () => { let u = rnd() * tw; for (const [k, w] of SUB_W) if ((u -= w) < 0) return k; return 'casa'; };
      for (const r of rds) {
        const P = r.pts;
        for (let i = 2; i < P.length - 1; i++) {
          const [x, z] = P[i], cd = t.cityDist(x, z);
          if (cd > (r.main ? 190 : 70)) break;
          // (cada ~14 m de ruta, con más probabilidad cerca de la ciudad)
          if (i % 3 || rnd() > 0.85 - cd / 260) continue;
          const [px, pz] = P[i - 1], l = Math.hypot(x - px, z - pz) || 1, nx = -(z - pz) / l, nz = (x - px) / l, sd = rnd() < 0.5 ? 1 : -1;
          let kind = pick();
          if (kind === 'coches' && rnd() < 0.5) {           // (en el arcén)
            const cx = x + nx * sd * (r.w - 0.8), cz = z + nz * sd * (r.w - 0.8);
            if (t.cityDist(cx, cz) > 3) addSite('coches', cx, cz, Math.atan2(x - px, z - pz) + (rnd() - 0.5) * 0.5, seed++);
            continue;
          }
          const K = KIND[kind], off = r.w + K.rad + 4 + rnd() * 10, sx = x + nx * sd * off, sz = z + nz * sd * off;
          const at = findSpot(sx, sz, K.rad, K.slope + 0.05, 14);
          if (!at) continue;
          // (de frente a la ruta)
          addSite(kind, at[0], at[1], Math.atan2(-nx * sd, -nz * sd) + Math.PI + (kind === 'casa' ? (rnd() - 0.5) * 0.3 : rnd() * 0.6), seed++);
        }
      }
      // alrededor, sin ruta
      for (let k = 0, tries = 0; k < 14 && tries < 200; tries++) {
        const side = Math.floor(rnd() * 4), u = rnd(), d = 14 + rnd() * 70;
        const x = side === 0 ? C0.x0 - d : side === 1 ? C0.x0 + C0.w + d : C0.x0 + u * C0.w, z = side === 2 ? C0.z0 - d : side === 3 ? C0.z0 + C0.h + d : C0.z0 + u * C0.h;
        const kind = pick(), K = KIND[kind], at = findSpot(x, z, K.rad, K.slope + 0.05, 16);
        if (!at) continue;
        addSite(kind, at[0], at[1], rnd() * Math.PI * 2, seed++); k++;
      }
      suburb = false;
    }
    // las torres de alta tensión, cada 140 m (una de cada cuatro, caída)
    for (const [[x0, z0], [x1, z1]] of LINES) {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(L / 140), ang = Math.atan2(-(z1 - z0), x1 - x0) + Math.PI / 2;
      for (let i = 0; i <= n; i++) {
        const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n, u = rnd();
        const kind = u < 0.22 ? 'pilon_c' : (u < 0.36 ? 'pilon_r' : 'pilon');
        const K = KIND[kind];
        if (!freeOf(x, z, 5) || flatness(x, z, 4, K.slope) === Infinity) continue;
        addSite(kind, x, z, ang, seed++);
      }
    }
    // las sueltas
    const tot = RANDOM_W.reduce((a, w) => a + w[1], 0);
    for (let i = 0, tries = 0; i < RANDOM_N && tries < RANDOM_N * 12; tries++) {
      let u = rnd() * tot, kind = RANDOM_W[0][0];
      for (const [k, w] of RANDOM_W) { if ((u -= w) < 0) { kind = k; break; } }
      const K = KIND[kind], x = 60 + rnd() * (t.MAP.w - 120), z = 60 + rnd() * (t.MAP.h - 120);
      const at = findSpot(x, z, K.rad, K.slope, 40);
      if (!at) continue;
      addSite(kind, at[0], at[1], rnd() * Math.PI * 2, seed++);
      i++;
    }
    stats.sites = sites.length;
  }

  // ---------------- dibujar ----------------
  let BOXG = null, BOXNB = null;
  // la caja sin la cara de abajo (las columnas de las paredes van enterradas: 10 triángulos en vez de 12)
  function bottomless(g) {
    const out = new THREE.BufferGeometry();
    for (const k of ['position', 'normal']) {
      const a = g.attributes[k].array, keep = [];
      for (let i = 0; i < a.length / 3; i++) if (Math.floor(i / 6) !== 3) keep.push(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]);
      out.setAttribute(k, new THREE.Float32BufferAttribute(keep, 3));
    }
    return out;
  }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _u = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
  function buildSite(s) {
    const M = new G.Mesher();
    // primero lo grande y después lo chico (de lejos se corta la malla donde empieza lo chico)
    const parts = s.plan.parts.slice().sort((a, b) => a.sm - b.sm);
    let big = 0;
    for (const p of parts) {
      if (!p.sm) big = M.count;
      if (p.t === 0) M.add(p.nb ? BOXNB : BOXG, M.mat(p.x, p.y, p.z, p.w, p.h, p.d, p.rx, p.ry, p.rz), p.c, 0, 0.08);
      else if (p.t === 1) {
        _d.set(p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]);
        const len = _d.length();
        if (len < 0.05) continue;
        _q.setFromUnitVectors(_u, _d.multiplyScalar(1 / len));
        _m.compose(_v.set((p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2, (p.a[2] + p.b[2]) / 2), _q, _s.set(p.w, len, p.d));
        M.add(BOXG, _m, p.c, 0, 0.1);
      } else if (p.t === 2) M.cyl(p.x, p.y, p.z, p.r0, p.r1, p.h, p.c, p.seg, 0, p.rx, p.ry, p.rz);
      else if (p.t === 3) M.cone(p.x, p.y, p.z, p.r, p.h, p.c, p.seg);
      if (!p.sm) big = M.count;
    }
    const geo = M.build();
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix();
    m.name = 'ruina_' + s.kind;
    const tri = geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
    // (dónde se corta de lejos: los vértices de lo grande, o los índices que les tocan)
    //  (G.Mesher, al juntar vértices repetidos, deja el índice en el mismo orden: el corte es el mismo número)
    s.cutAll = geo.index ? geo.index.count : geo.attributes.position.count;
    s.cutBig = big;
    s.tris = tri; s.trisBig = s.cutBig / 3;
    s.mesh = m; group.add(m);
    stats.built++;
  }

  const Ruins = {
    get active() { return !!group; },
    get stats() { return stats; },
    get sites() { return sites; },
    init(sc) {
      Ruins.dispose();
      scene = sc;
      BOXG = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(); BOXNB = bottomless(BOXG);
      mat = new THREE.MeshLambertMaterial({ vertexColors: true });
      group = new THREE.Group(); group.name = 'ruinas';
      group.userData.shStatic = true;              // (no se mueven: su sombra va en la capa fija)
      scene.add(group);
      last = { x: NaN, z: NaN, R: 0 }; stats.built = 0;
      plan();
    },
    // cada fotograma: qué sitios se ven (por la niebla), cuáles faltan armar y con cuánto detalle
    update(p, fogNear, fogFar, force) {
      if (!group) return;
      const R = Math.min(2600, fogNear + (fogFar - fogNear) * 0.8);
      const moved = Math.hypot(p.x - last.x, p.z - last.z) > 12 || Math.abs(R - last.R) > 50 || !(last.x === last.x);
      if (!moved && !pending) return;
      const t0 = performance.now(), budget = force ? Infinity : BUDGET_MS, want = [];
      let changed = false;
      stats.shown = 0; stats.tris = 0;
      for (const s of sites) {
        const d = Math.hypot(s.x - p.x, s.z - p.z) - s.rad;
        const on = d < Math.min(R, s.see * (R / 1180));
        if (on && !s.mesh) want.push([d, s]);
        if (s.mesh) {
          if (s.mesh.visible !== on) { s.mesh.visible = on; changed = true; }
          if (on) {
            const cut = d > DETAIL ? s.cutBig : s.cutAll;
            if (s.cut !== cut) { s.mesh.geometry.setDrawRange(0, cut); s.cut = cut; }
            stats.shown++; stats.tris += d > DETAIL ? s.trisBig : s.tris;
          } else if (d > R * 1.8) {                     // (muy lejos: fuera, para la memoria del teléfono)
            group.remove(s.mesh); s.mesh.geometry.dispose(); s.mesh = null; s.cut = 0;
          }
        }
      }
      want.sort((a, b) => a[0] - b[0]);
      let made = 0;
      for (const [d, s] of want) {
        if (performance.now() - t0 > budget) break;
        buildSite(s); made++; changed = true;
        const cut = d > DETAIL ? s.cutBig : s.cutAll;
        s.mesh.geometry.setDrawRange(0, cut); s.cut = cut;
        stats.shown++; stats.tris += d > DETAIL ? s.trisBig : s.tris;
      }
      pending = made < want.length;
      last = { x: p.x, z: p.z, R };
      if (changed && G.ShadowCache && G.ShadowCache.dirty) G.ShadowCache.dirty();
    },
    // ¿choca un círculo de radio r en (x, z) con alguna pared?
    hit(x, z, r) {
      const l = grid.get(Math.floor(x / GCELL) * 1000 + Math.floor(z / GCELL));
      if (!l) return false;
      const rr = r || 0.3;
      for (const c of l) {
        const dx = x - c.x, dz = z - c.z;
        if (c.k) { const e = c.r + rr; if (dx * dx + dz * dz < e * e) return true; continue; }
        const ca = Math.cos(c.a), sa = Math.sin(c.a);
        const u = dx * ca - dz * sa, v = dx * sa + dz * ca;
        const cu = Math.max(-c.hx, Math.min(c.hx, u)), cv = Math.max(-c.hz, Math.min(c.hz, v));
        if ((u - cu) ** 2 + (v - cv) ** 2 < rr * rr) return true;
      }
      return false;
    },
    // ¿cae (x, z) dentro de algún sitio (con un margen)? (ahí no crecen árboles ni hay rocas)
    near(x, z, pad) {
      const l = cover.get(Math.floor(x / GCELL) * 1000 + Math.floor(z / GCELL));
      if (!l) return false;
      for (const s of l) { const e = s.rad + (pad || 0); if ((x - s.x) ** 2 + (z - s.z) ** 2 < e * e) return true; }
      return false;
    },
    dispose() {
      if (!group) return;
      for (const s of sites) if (s.mesh) s.mesh.geometry.dispose();
      scene.remove(group);
      if (mat) mat.dispose();
      if (BOXG) { BOXG.dispose(); BOXNB.dispose(); }
      group = null; mat = null; BOXG = null; BOXNB = null; sites = []; grid = new Map(); cover = new Map();
    }
  };
  G.TerraRuins = Ruins;
})();
