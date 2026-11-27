// Los infectados del mundo abierto (2026-11). Aparecen alrededor de la jugadora, donde no se ve (detrás de una pared,
// de una loma o a su espalda), según la zona en la que está:
//   · la ciudad grande: corredores en grupos, chasqueados, algún acechador y, muy de vez en cuando, un temblante
//     (uno a la vez);
//   · los pueblos y asentamientos (Valdecina, Oceanside, el puerto, la terminal, la garita, los descansos...):
//     corredores en grupos (alguno de guardia, quieto), chasqueados y algún acechador;
//   · los bosques y el pinar: acechadores (se esconden y te siguen) y chasqueados;
//   · el campo abierto: sobre todo chasqueados (los que más duran: andan sueltos por todas partes) y, rara vez, un
//     corredor solo.
// Solo existen a menos de ~50 m (aparecen a 24-46 m; a más de 52 se van) y, dentro de una ciudad, un pueblo o un mapa
// pegado, solo los de ese sitio. Un ruido no se oye a más de 40 m (zombie.js). Los que se necesiten vuelven a salir. En las bases de los Escorpiones (el Capitolio, Oceanside) no salen: ahí mandan ellos.
(function () {
  'use strict';
  const G = window.Game = window.Game || {};
  const TAU = Math.PI * 2, rnd = Math.random;
  const pickW = (W) => { let s = 0; for (const k in W) s += W[k]; let r = rnd() * s; for (const k in W) { r -= W[k]; if (r <= 0) return k; } return null; };
  // por zona: cuántos a la vez (de los de aquí) y qué sale (peso de cada tipo); los grupos [mín, máx]
  const ZONE = {
    ciudad: { want: 11, W: { corredor: 0.58, chasq: 0.26, acech: 0.1, temb: 0.06 } },
    pueblo: { want: 9, W: { corredor: 0.64, chasq: 0.28, acech: 0.08 } },
    bosque: { want: 5, W: { acech: 0.48, chasq: 0.44, corredor: 0.08 } },
    campo: { want: 5, W: { chasq: 0.84, corredor: 0.08, acech: 0.08 } }
  };
  const GROUP = { corredor: [2, 4], chasq: [1, 3], acech: [1, 2], temb: [1, 1] };
  const MAX = 13;                          // (los nuestros despiertos a la vez, como mucho)
  const R0 = 24, R1 = 46;                  // (dónde aparecen: entre R0 y R1 m)
  // (2026-11) a más de FAR m no existen: ni persiguen ni oyen; se van y salen otros cerca. Y en una ciudad, un pueblo
  // o un mapa pegado (una «estructura») solo están los de dentro: los del campo de alrededor se van
  const FAR = 52;
  const CHASING = { chase: 1, runatk: 1, grapple: 1, grabbed: 1, held: 1, tdash: 1, tcharge: 1, tthrow: 1, troar: 1 };
  const BASES = { capitolio: 1, oceanside: 1 };
  let on = false, scene = null, spawnT = 0, tembT = 0, clock = 0, zoneNow = 'campo';

  // la zona de (x, z)
  function zoneAt(x, z) {
    const T = G.Terra;
    if (!T) return 'campo';
    if (T.cityDist(x, z) < 24) return 'ciudad';
    const PG = G.Pegados, s = PG && PG.siteAt ? PG.siteAt(x, z, 26) : null;
    if (s) return BASES[s.id] ? 'base' : 'pueblo';
    const B = T.biome(x, z, T.ground(x, z), {});
    if (B.bosque > 0.5 || B.pinar > 0.5) return 'bosque';
    return 'campo';
  }
  const mine = () => G.Population.list.filter((z) => z.mundo && z.alive);
  // a qué sitio pertenece (x, z): la ciudad, un mapa pegado (los de dentro de Valdecina cuentan como Valdecina) o el
  // campo (null)
  function siteKey(x, z) {
    const T = G.Terra;
    if (T && T.cityDist(x, z) < 12) return 'ciudad';
    const PG = G.Pegados, s = PG && PG.siteAt ? PG.siteAt(x, z, 10) : null;
    return s ? (s.nested ? 'peg:pueblo' : 'peg:' + s.id) : null;
  }
  // fuera los lejanos y, si la jugadora está dentro de un sitio, los de fuera de él (salvo los que ya la persiguen)
  function cull(P) {
    const L = G.Population.list, here = siteKey(P.pos.x, P.pos.z);
    for (let i = L.length - 1; i >= 0; i--) {
      const z = L[i];
      if (!z.mundo) continue;
      const d = Math.hypot(z.pos.x - P.pos.x, z.pos.z - P.pos.z);
      let out = d > FAR + (z.alive && CHASING[z.state] ? 14 : 0);
      if (!out && here && z.alive && !CHASING[z.state] && siteKey(z.pos.x, z.pos.z) !== here) out = true;
      if (out) { try { z.dispose(); } catch (e) { /* nada */ } L.splice(i, 1); }
    }
  }

  // ¿se ve (x, z) desde la jugadora? (paredes, la loma de en medio y hacia dónde mira la cámara)
  function hidden(P, cam, x, z) {
    const W = G.World, gy = W.groundY(x, z, 0);
    if (!W.hasLOS(P.pos.x, P.pos.z, x, z, 0)) return true;
    if (W.terrainBlocks && W.terrainBlocks(P.pos.x, P.pos.z, P.y + 1.6, x, z, gy + 1.6)) return true;
    if (cam) {
      const f = cam.getWorldDirection(_f), dx = x - cam.position.x, dz = z - cam.position.z, L = Math.hypot(dx, dz) || 1;
      const fl = Math.hypot(f.x, f.z) || 1;
      if ((dx * f.x + dz * f.z) / (L * fl) < 0.2) return true;          // (detrás o muy a un lado)
    }
    return false;
  }
  const _f = new THREE.Vector3();
  // un sitio donde puede estar uno (andable, en tierra, dentro del mapa; no en una base)
  function okSpot(x, z) {
    const T = G.Terra, W = G.World;
    if (!T.inMap(x, z) || T.ground(x, z) < T.water(x, z) - 0.3) return false;
    if (W.circleBlocked(x, z, 0.45, 0)) return false;
    if (G.Hogueras && G.Hogueras.near(x, z, 22)) return false;          // (junto a las hogueras, no)
    const PG = G.Pegados, s = PG && PG.siteAt ? PG.siteAt(x, z, 20) : null;
    if (s && BASES[s.id]) return false;
    return true;
  }

  function spawnOne(kind, x, z, face, guard) {
    const W = G.World, indoor = W.isIndoor && W.isIndoor(Math.floor(x), Math.floor(z), 0);
    const zb = new G.Zombie(scene, x, z, null, face, {
      lv: 0, blind: kind === 'chasq', stalker: kind === 'acech', temb: kind === 'temb',
      homebound: !!indoor && !!W.roomAt, watchPost: guard ? { x, z } : null
    });
    zb.mundo = true;
    // (en el mundo abierto: no saben dónde estás si no te ven, y el acechador caza solo, no espera a que no quede nadie)
    zb.hunter = false; zb.observer = false; zb.obsFree = true;
    zb.state = 'idle'; zb.timer = 1 + rnd() * 5; zb.target = null; zb.notice = 0;
    G.Population.list.push(zb);
    return zb;
  }
  function trySpawn(P, cam) {
    const Z = ZONE[zoneNow];
    if (!Z) return;
    const live = mine();
    if (live.length >= Math.min(MAX, Z.want)) return;
    let kind = pickW(Z.W);
    if (kind === 'temb' && (tembT > clock || live.some((q) => q.temb))) kind = 'corredor';
    const [g0, g1] = GROUP[kind], n = zoneNow === 'campo' && kind === 'corredor' ? 1 : Math.min(g0 + Math.floor(rnd() * (g1 - g0 + 1)), MAX - live.length);          // (en el campo, el corredor va solo)
    for (let t = 0; t < 14; t++) {
      const a = rnd() * TAU, d = R0 + rnd() * (R1 - R0), x = P.pos.x + Math.sin(a) * d, z = P.pos.z + Math.cos(a) * d;
      if (!okSpot(x, z) || !hidden(P, cam, x, z)) continue;
      // (que el sitio sea de la misma clase de zona: los del pueblo, en el pueblo)
      const zk = zoneAt(x, z);
      if (zk === 'base' || (zoneNow !== 'campo' && zk !== zoneNow && rnd() < 0.7)) continue;
      // (dentro de un sitio, solo dentro de ese mismo sitio)
      const hk = siteKey(P.pos.x, P.pos.z);
      if (hk && siteKey(x, z) !== hk) continue;
      const face = rnd() * TAU, guard = kind === 'corredor' && zk !== 'campo' && rnd() < 0.22;
      let made = 0;
      for (let i = 0; i < n; i++) {
        let qx = x, qz = z;
        if (i) { let ok = false; for (let k = 0; k < 8 && !ok; k++) { qx = x + (rnd() - 0.5) * 8; qz = z + (rnd() - 0.5) * 8; ok = okSpot(qx, qz); } if (!ok) continue; }
        spawnOne(kind, qx, qz, face + (rnd() - 0.5) * 1.5, guard && i === 0);
        made++;
      }
      if (made && kind === 'temb') tembT = clock + 150;
      return;
    }
  }

  const Infectados = {
    get active() { return on; },
    ZONE,
    // la zona en la que está la jugadora ahora ('ciudad', 'pueblo', 'bosque', 'campo' o 'base')
    get zone() { return zoneNow; },
    zoneAt,
    init(sc) {
      Infectados.dispose();
      scene = sc; on = true; spawnT = 2; tembT = 60; clock = 0;
      // (cuerpos listos de antemano: así no hay un tirón cada vez que sale uno)
      if (G.Zombie && G.Zombie.pool && G.Zombie.pool.need) G.Zombie.pool.need({ z: 10, blind: 5, stalker: 3, temb: 1 });
    },
    update(dt, cam, P) {
      if (!on || !P || !(dt > 0)) return;
      clock += dt;
      // los que caen: a veces llevaban algo para curarse (una venda, alcohol, un trapo)
      for (const z of G.Population.list) {
        if (!z.mundo || z.alive || z.mDrop) continue;
        z.mDrop = true;
        const r = rnd(), id = r < 0.1 ? 'venda' : r < 0.18 ? 'alcohol' : r < 0.28 ? 'trapo' : r < 0.35 ? 'sv_lata' : r < 0.42 ? 'sv_agua' : r < 0.48 ? 'sv_sup' : null;
        if (id && G.Pickups && G.Pickups.KINDS[id]) G.Pickups.add(id, 1, { x: z.pos.x, y: G.World.groundY(z.pos.x, z.pos.z, 0), z: z.pos.z, lv: 0 });
      }
      spawnT -= dt;
      if (spawnT > 0) return;
      spawnT = 1.1 + rnd() * 0.8;
      zoneNow = zoneAt(P.pos.x, P.pos.z);
      cull(P);
      if (P.dead || (G.Fly && G.Fly.on)) return;
      // (en la moto, deprisa: menos, y más lejos)
      trySpawn(P, cam);
    },
    // fuera todos los nuestros (al salir del mundo)
    clear() {
      const L = G.Population ? G.Population.list : [];
      for (let i = L.length - 1; i >= 0; i--) if (L[i].mundo) { try { L[i].dispose(); } catch (e) { /* nada */ } L.splice(i, 1); }
    },
    dispose() {
      if (!on) return;
      Infectados.clear();
      on = false; scene = null;
    },
    // (pruebas) uno de cada tipo cerca de (x, z)
    _spawn(kind, x, z, face) { return spawnOne(kind, x, z, face || 0, false); }
  };
  G.Infectados = Infectados;
})();
