// El modo supervivencia, segunda vuelta (2026-11): el mundo grande (G.Terra / G.TerraView, 2,5 x 2 km con forma de
// Limgrave): terreno, árboles y rocas (terratrees.js) y ruinas (terraruins.js); de día y despejado. El supervivencia de antes (G.Surv) sigue
// en el código, dormido: Mundo.ON = false lo devuelve tal cual (y hay copia de seguridad del proyecto).
// G.Fly: volar en el modo desarrollador (Opciones > Volar): quieta, sin animación, hacia donde mira la cámara.
(function () {
  'use strict';
  const G = window.Game = window.Game || {};
  const KEY = 'ceniza.mundo';
  // dónde se empieza (como el primer paso de Limgrave: al oeste, en una loma mirando a la llanura)
  const SPAWN = { x: 540, z: 830, face: Math.PI * 0.5 };
  let host = null, saveT = 0;
  const zone = { cur: null, cand: null, t: 0 };            // (el bioma donde estás, para avisar al cambiar)
  // la niebla, como la de Retorno (tapa un poco lo de alrededor y se come lo lejano) pero con alcance de mundo
  // abierto: empieza a 120 m y a 1,45 km ya no se ve nada (desde arriba se aleja). Es la de MAPS.mundo.farView:
  // niebla cerca, lejos y el plano lejano (las cordilleras del horizonte están a 4,4 km)
  const FOG = [120, 1450, 5200];
  // en la ciudad: la niebla de Retorno (la de la calidad y la distancia de dibujado) por esto
  const CITY_FOG = [1.5, 1.6];

  // el nombre del sitio al entrar (como en los juegos de almas): grande, en el centro de arriba, y se desvanece
  let zoneEl = null, zoneTo = 0;
  function zoneTitle(text) {
    if (!text || typeof document === 'undefined') return;
    if (!zoneEl) {
      zoneEl = document.createElement('div');
      zoneEl.id = 'zone-title';
      // (chico, gris, arriba a la izquierda, debajo del estado: se nota sin molestar)
      zoneEl.style.cssText = 'position:fixed;left:calc(14px + env(safe-area-inset-left,0px));top:calc(54px + env(safe-area-inset-top,0px));text-align:left;pointer-events:none;z-index:40;color:rgba(205,202,194,0.86);font:500 13px/1.3 Georgia,"Times New Roman",serif;letter-spacing:0.06em;text-shadow:0 1px 4px rgba(0,0,0,0.7);opacity:0;transition:opacity 0.9s ease;max-width:46vw';
      document.body.appendChild(zoneEl);
    }
    zoneEl.innerHTML = '<span style="display:inline-block;padding:0 0.2em 0.15em;border-bottom:1px solid rgba(205,202,194,0.3)">' + text + '</span>';
    requestAnimationFrame(() => { zoneEl.style.opacity = '1'; });
    clearTimeout(zoneTo);
    zoneTo = setTimeout(() => { if (zoneEl) zoneEl.style.opacity = '0'; }, 3200);
  }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function save() {
    const p = host && host.player;
    if (!p || !Mundo.active) return;
    try { localStorage.setItem(KEY, JSON.stringify({ x: +p.pos.x.toFixed(1), z: +p.pos.z.toFixed(1), face: +p.facing.toFixed(2), moto: G.Moto ? G.Moto.save() : null, body, hp: Math.round(p.health) })); } catch (e) { /* nada */ }
  }
  // ---------------- el daño por partes (el del supervivencia de antes: G.SvBody) ----------------
  // cada golpe hiere una zona del cuerpo (la cabeza, el pecho, un brazo, una pierna): sangra, se ensucia y se
  // infecta; con las piernas heridas se cojea, con los brazos se apunta peor; no se recupera vida sola mientras
  // sangres o tengas fiebre. Se cura desde la mochila (la figura del cuerpo: desinfectar, vendar, cambiar la venda;
  // el botiquín completo, todo). Lo mismo que en supervivencia: player.damage → Mundo.onHurt, la mochila → onPack
  let body = null, dazeT = 0, hurtT = 0, bodyT = 0;
  const bodySay = (m, k) => { if (host && host.toast) host.toast(m, k || ''); };
  function updateBody(dt, p) {
    if (!G.SvBody) return;
    bodyT += dt;
    if (!body) body = G.SvBody.fresh();
    p.noRegen = true;
    const busy = (G.Fly && G.Fly.on) || p.dead;
    if (!busy) G.SvBody.tick(body, p, dt, bodySay);
    G.SvBody.update(dt, body, p, bodySay);
  }
  // lo mínimo para curarse al empezar (en el mundo todavía no se guarda la mochila)
  function kit(p) {
    const I = p.items;
    if (!I) return;
    I.venda = Math.max(I.venda || 0, 2); I.alcohol = Math.max(I.alcohol || 0, 1); I.trapo = Math.max(I.trapo || 0, 2);
  }
  function unBody(p) {
    if (!p) return;
    p.noRegen = false; p.svSlow = 0; p.armMul = 1; p.svBleed = false; p.infected = false; p.limp = 0;
    if (G.SvBody) G.SvBody.close();
  }
  // un sitio donde se pueda estar de pie (tierra, sin agua y sin pared de roca), cerca de (x, z)
  function standable(x, z) {
    const T = G.Terra;
    const gm = G.Maps && G.Maps.get && G.Maps.get('mundo');
    const ok = (a, b) => T.inMap(a, b) && T.ground(a, b) > T.water(a, b) + 0.6 && T.slope(a, b) < 0.5 && !(gm && gm.blockAt && gm.blockAt(a, b, 0.6));
    if (ok(x, z)) return { x, z };
    for (let r = 4; r < 400; r += 4) for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (ok(px, pz)) return { x: px, z: pz };
    }
    return { x, z };
  }

  const Mundo = {
    ON: true,                      // (false: el modo supervivencia de antes)
    active: false,
    init(h) { host = h; },
    // el nombre grande arriba (las hogueras también lo usan)
    title: (text) => zoneTitle(text),
    // las heridas de ahora (G.SvBody), para curarlas al descansar; guardar ya
    body: () => body,
    saveNow: () => save(),
    // un golpe (player.damage): la zona herida, el aviso y, si fue en la cabeza, el aturdimiento
    onHurt(p, amount) {
      if (!Mundo.active || !G.SvBody || p.dead) return;
      if (!body) body = G.SvBody.fresh();
      G.SvBody.lastPart = null;
      // (no todos los golpes dejan herida: 62 % de base; los suplementos, en las hogueras, lo bajan)
      const wc = G.Viveres && G.Viveres.active ? G.Viveres.woundChance() : 0.62;
      if (Math.random() > wc) return;
      const m = G.SvBody.hurt(body, p, amount);
      if (G.Daze && G.SvBody.lastPart === 'head' && amount >= 4 && dazeT < bodyT) { dazeT = bodyT + 1.2; G.Daze.start(Math.min(0.75, 0.22 + amount / 28)); }
      if (m && hurtT < bodyT) { hurtT = bodyT + 2.5; bodySay(m, 'bad'); }
    },
    // la mochila abierta: la figura de las heridas
    onPack(open, box, p) {
      if (!G.SvBody || !Mundo.active) return;
      if (open) { if (!body) body = G.SvBody.fresh(); G.SvBody.open(box, body, p, bodySay); }
      else G.SvBody.close();
    },
    // al morir (main.js retry): se despierta en la loma del principio, sin heridas y con lo mínimo para curarse; lo
    // que la perseguía, fuera
    respawn() {
      const p = host && host.player;
      if (!p || !Mundo.active) return;
      if (G.Infectados) G.Infectados.clear();
      if (G.Escorpiones) G.Escorpiones.clear();
      unBody(p);
      p.reset();
      body = G.SvBody ? G.SvBody.fresh() : null;
      kit(p);
      if (G.Viveres) G.Viveres.onRespawn();
      // (en la última hoguera en la que descansaste; si no, en la loma del principio)
      const hg = G.Hogueras && G.Hogueras.respawnAt ? G.Hogueras.respawnAt() : null;
      const at = hg || standable(SPAWN.x, SPAWN.z);
      host.place(at.x, at.z, hg ? Math.atan2(hg.hx - at.x, hg.hz - at.z) : SPAWN.face);
      setTimeout(() => bodySay('Despiertas en ' + (hg ? hg.name.charAt(0).toLowerCase() + hg.name.slice(1) : 'la loma del principio'), 'warn'), 600);
      save();
    },
    get saved() { return !!load(); },
    // empezar (detrás de la pantalla de carga): generar, montar, poner a la protagonista
    start(cont) {
      const T = G.Terra, t0 = performance.now();
      T.generateSync();
      const tGen = performance.now() - t0;
      host.map('mundo');
      G.TerraView.init(host.scene);
      if (G.Pegados) G.Pegados.init(host.scene);                // (los mapas pegados: su decorado y sus siluetas)
      if (G.TerraRuins) G.TerraRuins.init(host.scene);          // (antes que los árboles: no crecen dentro de las ruinas)
      if (G.Ciudad) G.Ciudad.init(host.scene);
      if (G.Hogueras) G.Hogueras.place();                       // (antes que los árboles: que no crezcan encima)
      if (G.TerraTrees) G.TerraTrees.init(host.scene);
      const sv = cont ? load() : null;
      if (!cont) { try { localStorage.removeItem(KEY); } catch (e) { /* nada */ } }
      const at = standable(sv ? sv.x : SPAWN.x, sv ? sv.z : SPAWN.z);
      Mundo.active = true;
      host.place(at.x, at.z, sv ? sv.face : SPAWN.face);
      // la moto: donde se dejó (o, al empezar, al lado del inicio, mirando a la capilla)
      if (G.Moto) {
        const mo = sv && sv.moto ? standable(sv.moto.x, sv.moto.z) : standable(SPAWN.x + 3.5, SPAWN.z - 2.6);
        G.Moto.init(host.scene, mo.x, mo.z, sv && sv.moto ? sv.moto.h : SPAWN.face + 0.25);
      }
      if (G.Fauna) G.Fauna.init(host.scene);                    // (los animales: aparecen alrededor, lejos de la vista)
      if (G.Infectados) G.Infectados.init(host.scene);          // (los infectados: según la zona, fuera de la vista)
      if (G.Escorpiones) G.Escorpiones.init();                  // (sus bases y las patrullas de saqueo)
      if (G.Hogueras) G.Hogueras.init(host.scene, host);       // (las hogueras, siempre encendidas)
      if (G.Viveres) G.Viveres.init(host);                      // (hambre, sed, lo que se encuentra y las armas)
      // el cuerpo (las heridas de la última vez) y lo mínimo para curarse
      body = sv && sv.body && G.SvBody ? sv.body : (G.SvBody ? G.SvBody.fresh() : null);
      if (sv && sv.hp > 0 && host.player) host.player.health = Math.min(100, Math.max(20, sv.hp));
      if (host.player) kit(host.player);
      if (G.Sky) { G.Sky.set(13.5, 'despejado'); G.Sky.fixHour(true); }
      // lo de alrededor, ya armado (la pantalla de carga sigue delante)
      const p = host.player;
      G.TerraView.update({ position: { x: p.pos.x, y: p.y + 2, z: p.pos.z } }, true);
      if (G.TerraTrees) G.TerraTrees.update({ x: p.pos.x, y: p.y, z: p.pos.z }, FOG[0], FOG[1], true);
      if (G.TerraRuins) G.TerraRuins.update({ x: p.pos.x, y: p.y, z: p.pos.z }, FOG[0], FOG[1], true);
      Mundo.tGen = tGen; Mundo.tAll = performance.now() - t0;
      saveT = 0; zone.cur = null; zone.cand = null; zone.t = 0;
      setTimeout(() => { if (Mundo.active && host.toast) host.toast('El mundo · 2,5 x 2 km' + (G.DEV ? ' · Opciones > Volar para verlo desde arriba' : ''), 'good'); }, 1200);
    },
    // cada fotograma (después de la cámara): el terreno al nivel que toca, y la posición guardada de vez en cuando
    update(dt, camera) {
      if (!Mundo.active) return;
      // desde arriba se ve más lejos: la niebla (y el plano lejano) se alejan con la altura sobre el suelo
      const T = G.Terra, cp = camera.position, alt = Math.max(0, cp.y - Math.max(T.SEA, T.ground(cp.x, cp.z)));
      // el bioma cambia la niebla (el bosque y la marisma, cerrada; el páramo, el aire limpio)
      // (volando alto, cada vez menos)
      const bf0 = T.biomeFog ? T.biomeFog(cp.x, cp.z, T.ground(cp.x, cp.z)) : 1, hk = Math.max(0, Math.min(1, (alt - 30) / 170));
      const bf = 1 + (bf0 - 1) * (1 - hk * hk * (3 - 2 * hk));
      let near = (FOG[0] + alt * 1.0) * bf, far = (FOG[1] + alt * 2.4) * bf;
      // cerca de la ciudad (y dentro), la niebla se cierra: como la de Retorno con la calidad y la distancia de
      // dibujado de cada uno, algo más amplia (así lo que no está armado ni se ve, y la ciudad parece más grande)
      const ck = G.Ciudad ? G.Ciudad.fogK(cp) : 0;
      if (ck > 0.001) {
        const q = (G.Quality && G.Quality.cur && G.Quality.cur.fog) || [15, 52];
        const lerpLog = (a, b) => Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * ck);
        near = lerpLog(near, q[0] * CITY_FOG[0]); far = lerpLog(far, q[1] * CITY_FOG[1]);
      }
      Mundo.cityK = ck;
      if (G.TerraView.haze) G.TerraView.haze(ck);
      if (G.Sky) G.Sky.setFogBase(near, far);
      const cf = Math.min(14000, Math.max(FOG[2], far + 900));
      if (Math.abs(camera.far - cf) > 50) { camera.far = cf; camera.updateProjectionMatrix(); }
      G.TerraView.update(camera);
      if (G.TerraTrees) G.TerraTrees.update(cp, near, far);
      if (G.TerraRuins) G.TerraRuins.update(cp, near, far);
      if (G.Ciudad) G.Ciudad.update();
      if (G.Pegados) G.Pegados.update(camera, dt);
      if (G.Moto) G.Moto.tick(dt);
      if (G.Fauna) G.Fauna.update(dt, camera, host.player);
      if (G.Infectados) G.Infectados.update(dt, camera, host.player);
      if (G.Escorpiones) G.Escorpiones.update(dt, camera, host.player);
      if (G.Hogueras) G.Hogueras.update(dt, camera, host.player);
      if (G.Viveres) G.Viveres.update(dt, host.player);
      if (host.player && dt > 0) updateBody(dt, host.player);
      // al entrar en otro bioma (o en la ciudad), su nombre (cuando lleva un momento dentro)
      const pl = host.player;
      if (pl && T.biomeName) {
        // (en un mapa pegado, su nombre: el faro, la gasolinera...)
        const pz = G.Pegados && G.Pegados.zoneAt(pl.pos.x, pl.pos.z);
        const nm = pz ? 'peg:' + pz : G.Ciudad && G.Ciudad.inside(pl.pos.x, pl.pos.z) ? 'ciudad' : T.biomeName(pl.pos.x, pl.pos.z, T.ground(pl.pos.x, pl.pos.z));
        if (nm !== zone.cand) { zone.cand = nm; zone.t = 0; }
        else if ((zone.t += dt) > 1.6 && nm !== zone.cur) {
          const first = zone.cur == null;
          zone.cur = nm;
          if (!first) zoneTitle(nm === 'ciudad' ? 'La ciudad' : nm.startsWith('peg:') ? nm.slice(4) : T.BNAME[nm]);
        }
      }
      if ((saveT += dt) > 5) { saveT = 0; save(); }
    },
    stop() {
      if (!Mundo.active) return;
      save();
      Mundo.active = false;
      G.TerraView.dispose();
      if (G.TerraTrees) G.TerraTrees.dispose();
      if (G.TerraRuins) G.TerraRuins.dispose();
      if (G.Ciudad) G.Ciudad.dispose();
      if (G.Pegados) G.Pegados.dispose();
      if (G.Moto) G.Moto.dispose();
      if (G.Fauna) G.Fauna.dispose();
      if (G.Infectados) G.Infectados.dispose();
      if (G.Escorpiones) G.Escorpiones.dispose();
      if (G.Hogueras) G.Hogueras.dispose();
      if (G.Viveres) G.Viveres.dispose();
      unBody(host.player);
      if (zoneEl) zoneEl.style.opacity = '0';
    },
    quit() { Mundo.stop(); }
  };

  // ---------------- Volar (modo desarrollador) ----------------
  const FLY_KEY = 'ceniza.volar';
  let flyPref = (() => { try { return localStorage.getItem(FLY_KEY) === '1'; } catch (e) { return false; } })();
  const vel = { x: 0, y: 0, z: 0 };
  const Fly = {
    get pref() { return flyPref; },
    set(on) { flyPref = !!on; try { localStorage.setItem(FLY_KEY, flyPref ? '1' : '0'); } catch (e) { /* nada */ } },
    // ¿se vuela ahora? (solo en el modo desarrollador)
    get on() { return flyPref && !!G.DEV; },
    speed: 0,
    // mover: el joystick, hacia donde mira la cámara (también hacia arriba o abajo); Correr, mucho más rápido
    update(dt, p, input, cam) {
      const d = cam.dir || { x: Math.sin(cam.yaw), y: 0, z: Math.cos(cam.yaw) };
      const hl = Math.hypot(d.x, d.z) || 1;
      const fx = d.x / hl, fz = d.z / hl, rx = -fz, rz = fx;
      const mx = input.move ? input.move.x : 0, my = input.move ? -input.move.y : 0;
      // (la cámara mira un poco hacia abajo siempre: un margen para que avanzar recto no baje)
      let dy = d.y; if (Math.abs(dy) < 0.12) dy = 0; else dy -= Math.sign(dy) * 0.12;
      const sp = input.run ? 190 : 45;
      const tx = (fx * my + rx * mx) * sp, tz = (fz * my + rz * mx) * sp, ty = dy * my * sp * 1.4;
      const k = Math.min(1, dt * 4);
      vel.x += (tx - vel.x) * k; vel.y += (ty - vel.y) * k; vel.z += (tz - vel.z) * k;
      p.pos.x += vel.x * dt; p.pos.z += vel.z * dt; p.y += vel.y * dt;
      // (dentro del mundo dibujado, y nunca bajo el suelo)
      const T = G.Terra;
      if (T && T.hm) {
        p.pos.x = Math.max(T.X0 + 40, Math.min(T.X0 + T.DW - 40, p.pos.x));
        p.pos.z = Math.max(T.Z0 + 40, Math.min(T.Z0 + T.DH - 40, p.pos.z));
        p.y = Math.max(T.ground(p.pos.x, p.pos.z) + 0.5, Math.min(1600, p.y));
      } else p.y = Math.max(0, p.y);
      if (Math.abs(mx) + Math.abs(my) > 0.1) p.facing = Math.atan2(fx, fz);
      if (p.vel) { p.vel.x = 0; p.vel.z = 0; }
      Fly.speed = Math.hypot(vel.x, vel.y, vel.z);
    },
    // la pose, quieta: solo se mueve el cuerpo entero
    pose(p) {
      const m = p.model;
      if (!m) return;
      m.root.position.set(p.pos.x, p.y, p.pos.z);
      m.root.rotation.y = p.facing;
    },
    // la lectura de arriba: dónde estás (en km) y a qué altura
    readout(p) {
      const T = G.Terra, g = T && T.hm ? T.ground(p.pos.x, p.pos.z) : 0;
      return 'Volando · x ' + (p.pos.x / 1000).toFixed(2) + ' km · z ' + (p.pos.z / 1000).toFixed(2) + ' km · altura ' + Math.round(p.y) + ' m (' + Math.round(p.y - g) + ' sobre el suelo) · ' + Math.round(Fly.speed * 3.6) + ' km/h';
    }
  };

  G.Mundo = Mundo;
  G.Fly = Fly;
})();
