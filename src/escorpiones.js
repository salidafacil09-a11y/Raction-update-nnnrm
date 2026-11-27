// Los Escorpiones en el mundo abierto (2026-11).
//   · Sus bases: la Red del Capitolio (en la meseta del páramo: la guarnición del mapa, repartida por grupos y
//     alrededor de los fuegos) y el asentamiento de Oceanside (el cuartel de los bomberos, el patio comunal, la
//     carretera y las casas). Salen cuando la jugadora se acerca (a unos 170 m) y se guardan cuando se aleja (a 235 m),
//     con los que sigan vivos: lo que mates no vuelve hasta pasado un buen rato (15 minutos).
//   · Las patrullas de saqueo: grupos de 6 que exploran la ciudad, Valdecina y los mapas pegados (la terminal, la
//     garita, el aserradero, los descansos...) buscando recursos: entran en las casas y se llevan lo que hay. Una a la
//     vez; sale (a veces) al acercarte a uno de esos sitios, fuera de la vista, y se va cuando quedas lejos.
//   · Como en todos los modos: solo atacan si te vieron; si no, se organizan y saquean (humans.js: sweep/houseOrders).
//     Siempre con una zona pequeña (la base, la manzana): con la del mapa entero, el reparto en sectores congelaría
//     el juego (2,5 x 2 km). Los humanos no se duermen (population.js): por eso se quitan a mano al quedar lejos.
(function () {
  'use strict';
  const G = window.Game = window.Game || {};
  const rnd = Math.random, rr = (a, b) => a + rnd() * (b - a);
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const NEAR = 170, FAR = 235, BACK = 900;
  // las bases (zonas y fuegos en metros del mapa; del Capitolio, los de su guarnición)
  const BASES = [
    { site: 'capitolio', groups: null },
    { site: 'oceanside', groups: [
      { zone: [4, 16, 30, 33], roles: ['lider', 'pistolero', 'escopetero'], fire: [10.4, 28.6, 1] },   // el patio comunal y el cuartel
      { zone: [30, 9, 77, 38], roles: ['tirador', 'explorador'] },                                    // la carretera y las tiendas
      { zone: [4, 37, 77, 64], roles: ['pistolero', 'saqueador', 'carronero'] }                       // las casas del sur y el paseo
    ] }
  ];
  // dónde saquean las patrullas (además de la ciudad y Valdecina)
  const LOOT_SITES = ['terminal', 'sv_garita', 'aserradero', 'puerto', 'faro', 'calma_gasolinera', 'calma_granja', 'calma_estacion', 'calma_ermita', 'calma_pescador', 'calma_lago', 'super', 'comisaria'];
  const PATROL = ['lider', 'pistolero', 'escopetero', 'saqueador', 'explorador', 'tirador', 'carronero', 'arquero', 'bruto'];
  let on = false, clock = 0, checkT = 0, state = null;

  // un escuadrón fuera (de la escena y de la lista)
  function drop(sq) {
    const L = G.Population.list;
    for (const m of sq.members) { const i = L.indexOf(m); if (i >= 0) L.splice(i, 1); try { m.dispose(); } catch (e) { /* nada */ } }
    const H = G.Humans && G.Humans.squads;
    if (H) { const k = H.indexOf(sq); if (k >= 0) H.splice(k, 1); }
  }
  const alive = (sq) => sq.members.filter((m) => m.alive && !m.gone && !m.spared && m.state !== 'beg');
  const busy = (sq) => sq.mode === 'combat' || sq.mode === 'search';
  // un punto libre cerca de (x, z)
  function freeNear(x, z, r) {
    const W = G.World;
    for (let k = 0; k < 30; k++) { const a = rnd() * Math.PI * 2, d = k ? rr(0, r) : 0, qx = x + Math.sin(a) * d, qz = z + Math.cos(a) * d; if (!W.circleBlocked(qx, qz, 0.5, 0)) return { x: qx, z: qz }; }
    return null;
  }
  function squad(roles, at, zone, extra) {
    const sq = G.Humans.spawnSquad(Object.assign({ roles, at, zone, active: true, diff: 0.86, noRetreat: true }, extra || {}));
    sq.mode = 'sweep'; sq.brainT = rr(1, 4); sq.mundo = true;
    return sq;
  }

  // ---------------- las bases ----------------
  function baseGroups(b, s) {
    if (b.groups) return b.groups;
    const m = s.m || (G.Maps && G.Maps.get(b.site));
    const fires = (m && m.fires) || [];
    return ((m && m.garrison) || []).map((g, i) => ({ zone: g.zone, roles: g.roles.slice(), fire: fires[i] || null }));
  }
  function openBase(b, s) {
    const W = G.World;
    b.sq = [];
    const gs = baseGroups(b, s);
    gs.forEach((g, i) => {
      const roles = b.left ? b.left[i] : g.roles;
      if (!roles || !roles.length) { b.sq.push(null); return; }
      const z = g.zone, zone = { x0: s.x + z[0], z0: s.z + z[1], x1: s.x + z[2], z1: s.z + z[3] };
      let at = g.fire ? freeNear(s.x + g.fire[0], s.z + g.fire[1], 3) : null;
      for (let t = 0; t < 40 && !at; t++) { const x = rr(zone.x0 + 2, zone.x1 - 2), q = rr(zone.z0 + 2, zone.z1 - 2); if (!W.circleBlocked(x, q, 0.5, 0)) at = { x, z: q }; }
      if (!at) { b.sq.push(null); return; }
      const sq = squad(roles.slice(), at, zone, { diff: 0.9 });
      if (g.fire) { sq.fire = { x: s.x + g.fire[0], z: s.z + g.fire[1], r: g.fire[2] === 1 ? 1.9 : 1.45, a0: rnd() * Math.PI * 2 }; sq.brainT = 0.2; sq.banterT = rr(3, 7); }
      sq.base = b.site;
      b.sq.push(sq);
    });
  }
  function closeBase(b) {
    b.left = b.sq.map((sq) => (sq ? alive(sq).map((m) => m.role) : []));
    for (const sq of b.sq) if (sq) drop(sq);
    b.sq = null;
    if (!b.left.some((l) => l.length)) { b.left = null; b.backT = clock + BACK; }
  }

  // ---------------- las patrullas de saqueo ----------------
  // el sitio a saquear más cercano a la jugadora (dentro de 240 m, sin estar ya encima)
  function lootTarget(px, pz) {
    const T = G.Terra, PG = G.Pegados, out = [];
    if (T && T.CITY) { const C = T.CITY; out.push({ id: 'ciudad', cx: C.x0 + C.w / 2, cz: C.z0 + C.h / 2, rect: [C.x0, C.z0, C.x0 + C.w, C.z0 + C.h] }); }
    if (PG && PG.sites) for (const s of PG.sites) {
      if (s.id !== 'pueblo' && LOOT_SITES.indexOf(s.id) < 0) continue;
      const c = s.core;
      out.push({ id: s.id, cx: s.x + (c[0] + c[2]) / 2, cz: s.z + (c[1] + c[3]) / 2, rect: [s.x + c[0], s.z + c[1], s.x + c[2], s.z + c[3]] });
    }
    let best = null, bd = Infinity;
    for (const t of out) {
      const dx = Math.max(t.rect[0] - px, 0, px - t.rect[2]), dz = Math.max(t.rect[1] - pz, 0, pz - t.rect[3]), d = Math.hypot(dx, dz);
      if (d < 240 && d < bd) { bd = d; best = t; }
    }
    return best;
  }
  function openPatrol(P, cam) {
    const t = lootTarget(P.pos.x, P.pos.z);
    if (!t) return false;
    const W = G.World;
    // (una manzana del sitio: en los grandes, la que queda entre la jugadora y el centro, a 70-130 m de ella)
    const big = t.rect[2] - t.rect[0] > 120;
    for (let k = 0; k < 24; k++) {
      let x, z;
      if (big) { const a = rnd() * Math.PI * 2, d = rr(70, 130); x = P.pos.x + Math.sin(a) * d; z = P.pos.z + Math.cos(a) * d; if (x < t.rect[0] + 10 || x > t.rect[2] - 10 || z < t.rect[1] + 10 || z > t.rect[3] - 10) continue; }
      else { x = rr(t.rect[0] + 6, t.rect[2] - 6); z = rr(t.rect[1] + 6, t.rect[3] - 6); if (Math.hypot(x - P.pos.x, z - P.pos.z) < 60) continue; }
      if (W.circleBlocked(x, z, 0.6, 0)) continue;
      if (W.hasLOS(P.pos.x, P.pos.z, x, z, 0) && Math.hypot(x - P.pos.x, z - P.pos.z) < 90) continue;
      const roles = ['lider'].concat(shuffle(PATROL.filter((r) => r !== 'lider')).slice(0, 5));
      const h = big ? 46 : Math.max(26, (t.rect[2] - t.rect[0]) / 2 + 8);
      const zone = { x0: x - h, z0: z - h, x1: x + h, z1: z + h };
      state.patrol = squad(roles, { x, z }, zone, { diff: 0.84 });
      state.patrol.site = t.id;
      return true;
    }
    return false;
  }

  const Esc = {
    get active() { return on; },
    get state() { return state; },
    init() {
      Esc.dispose();
      on = true; clock = 0; checkT = 3;
      state = { bases: BASES.map((b) => ({ site: b.site, groups: b.groups, sq: null, left: null, backT: 0 })), patrol: null, patrolT: rr(40, 90) };
      // (los cuerpos de una patrulla, listos de antemano)
      if (G.Humans && G.Humans.prepare) G.Humans.prepare(['lider', 'pistolero', 'escopetero', 'saqueador', 'explorador', 'tirador']);
    },
    update(dt, cam, P) {
      if (!on || !P || !(dt > 0) || !G.Humans || !G.Pegados || !G.Pegados.ready) return;
      clock += dt;
      checkT -= dt;
      if (checkT > 0) return;
      checkT = 1.5;
      const px = P.pos.x, pz = P.pos.z;
      // las bases: abrir al acercarse, guardar al alejarse (si no están peleando)
      for (const b of state.bases) {
        const s = G.Pegados.byId(b.site);
        if (!s) continue;
        const d = G.Pegados.coreDist(s, px, pz).d;
        if (!b.sq) { if (d < NEAR && clock >= b.backT && !P.dead) openBase(b, s); }
        else if (d > FAR && !b.sq.some((q) => q && busy(q))) closeBase(b);
        else if (b.sq.every((q) => !q || !alive(q).length)) { for (const q of b.sq) if (q) drop(q); b.sq = null; b.left = null; b.backT = clock + BACK; }
      }
      // la patrulla de saqueo
      const pt = state.patrol;
      if (pt) {
        const L = alive(pt), c = L.length ? L[0].pos : null;
        const far = !c || Math.hypot(c.x - px, c.z - pz) > FAR + 40;
        if (!L.length || (far && !busy(pt))) { drop(pt); state.patrol = null; state.patrolT = clock + rr(240, 420); }
      } else if (clock >= state.patrolT && !P.dead && !(G.Moto && G.Moto.riding && Math.abs(G.Moto.state.v) > 12)) {
        state.patrolT = clock + rr(25, 50);
        if (rnd() < 0.45) openPatrol(P, cam);
      }
    },
    // descansar en una hoguera: las bases vuelven enteras (y la patrulla se va)
    refresh() {
      if (!state) return;
      for (const b of state.bases) { if (b.sq) { for (const q of b.sq) if (q) drop(q); b.sq = null; } b.left = null; b.backT = 0; }
      if (state.patrol) { drop(state.patrol); state.patrol = null; state.patrolT = clock + rr(120, 240); }
    },
    // todos fuera (al salir del mundo)
    clear() {
      if (!state) return;
      for (const b of state.bases) if (b.sq) { for (const q of b.sq) if (q) drop(q); b.sq = null; }
      if (state.patrol) { drop(state.patrol); state.patrol = null; }
    },
    dispose() {
      if (!on) return;
      Esc.clear();
      on = false; state = null;
    },
    // (pruebas) una patrulla ya, cerca de lo más cercano
    _patrol(P) { return openPatrol(P || (G.debug && G.debug.player), null); }
  };
  G.Escorpiones = Esc;
})();
