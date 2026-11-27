// Las hogueras del mundo abierto (2026-11), como los sitios de gracia de Limgrave: repartidas por todo el mapa (en
// los caminos, a la entrada de los pueblos y de los mapas pegados, en las orillas, en lo alto), siempre encendidas.
//   · De lejos se ve su humo y su resplandor; se encuentra al sentarse junto a ella (no basta con pasar cerca).
//   · Descansar (el botón de recoger, a su lado): sentada junto al fuego, te curas del todo (la vida, las heridas,
//     la sangre y la infección, como en una gracia); los enemigos de alrededor vuelven (los
//     infectados, y las bases de los Escorpiones, enteras) y ahí despiertas si mueres.
//   · Desde una hoguera, viajar a cualquier otra que ya hayas encontrado (con la moto, si estaba cerca).
// Se guarda en 'ceniza.hogueras' (las encontradas y la última en la que descansaste).
(function () {
  'use strict';
  const G = window.Game = window.Game || {};
  const KEY = 'ceniza.hogueras';
  const TAU = Math.PI * 2;
  // [id, nombre, x, z] (el sitio exacto se busca alrededor: en tierra, sin árbol, roca ni pared encima)
  const LIST = [
    ['principio', 'La loma del principio', 548, 822],
    ['capilla', 'La capilla del camino', 700, 874],
    ['gasolinera', 'El cruce de la gasolinera', 866, 902],
    ['puertas', 'Las puertas de la ciudad', 1030, 974],
    ['plaza', 'La plaza de la ciudad', 1130, 950],
    ['garita', 'La garita del depósito', 1000, 1040],
    ['lago_sur', 'La orilla sur del lago', 1300, 882],
    ['pescador', 'La casa del pescador', 1170, 404],
    ['caseta', 'La caseta del lago', 1446, 436],
    ['valdecina', 'Valdecina, la plaza', 1720, 746],
    ['valdecina_o', 'La entrada de Valdecina', 1578, 852],
    ['bosque', 'El bosque de la niebla', 1962, 662],
    ['refugio', 'El refugio del bosque', 2086, 564],
    ['cerro', 'La torre del cerro', 1740, 502],
    ['aserradero', 'El aserradero Pino Alto', 1592, 400],
    ['ermita', 'La ermita del pinar', 468, 452],
    ['fuerte', 'El fuerte del norte', 926, 396],
    ['iglesia_n', 'La iglesia del norte', 1884, 294],
    ['cumbres', 'Las cumbres nevadas', 2330, 196],
    ['apeadero', 'El apeadero de Valdecina', 1636, 1104],
    ['terminal', 'La terminal de carga', 1840, 1022],
    ['costa', 'La carretera de la costa', 1690, 1230],
    ['playa', 'El asentamiento de la playa', 1932, 1256],
    ['meseta', 'La meseta del Capitolio', 1988, 1152],
    ['paramo', 'El páramo rojo', 2210, 1060],
    ['marisma', 'La marisma', 522, 1088],
    ['escondite', 'El escondite de la costa', 650, 1140],
    ['granja', 'La granja del manzano', 630, 1668],
    ['otono', 'La península de otoño', 1060, 1640],
    ['faro', 'El faro de Oceanside', 970, 1874]
  ];
  let on = false, scene = null, host = null, H = [], save = { found: {}, last: null }, prop = null, near = null, busyUI = false;
  let flames = [], glowTex = null, smokeTex = null, plumeTex = null, plumeGeo = null, t = 0, discT = 0;
  const load = () => { try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); return d && d.found ? d : { found: {}, last: null }; } catch (e) { return { found: {}, last: null }; } };
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* nada */ } };
  const snd = (n, o) => { if (G.Audio) G.Audio.play(n, o || {}); };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // dónde va (en tierra, sin nada encima: el árbol, la roca, la ruina, la pared del pueblo)
  function spot(x, z) {
    const T = G.Terra, gm = G.Maps && G.Maps.get('mundo');
    const ok = (a, b) => T.inMap(a, b) && T.ground(a, b) > T.water(a, b) + 0.5 && T.slope(a, b) < 0.35 && !(gm && gm.blockAt && gm.blockAt(a, b, 1.6));
    if (ok(x, z)) return { x, z };
    for (let r = 2; r < 40; r += 2) for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (ok(px, pz)) return { x: px, z: pz }; }
    return { x, z };
  }
  function texGlow() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const x = cv.getContext('2d');
    if (x) { const g = x.createRadialGradient(32, 32, 1, 32, 32, 31); g.addColorStop(0, 'rgba(255,236,180,1)'); g.addColorStop(0.25, 'rgba(255,190,90,0.7)'); g.addColorStop(0.6, 'rgba(255,140,50,0.22)'); g.addColorStop(1, 'rgba(255,120,40,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
    return new THREE.CanvasTexture(cv);
  }
  // la columna de humo (de lejos, de día, es lo que se ve: así se encuentran): una lámina alta que mira a la cámara
  function texPlume() {
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256;
    const x = cv.getContext('2d');
    if (x) {
      for (let i = 0; i < 70; i++) {
        const v = i / 70, y = 250 - v * 240, w = 6 + v * 22, cx = 32 + Math.sin(v * 7.5) * v * 9 + Math.sin(v * 19) * 2;
        const g = x.createRadialGradient(cx, y, 1, cx, y, w);
        const a = 0.6 * Math.pow(1 - v, 0.7) * Math.min(1, v * 5 + 0.4);
        g.addColorStop(0, 'rgba(92,88,84,' + a.toFixed(3) + ')'); g.addColorStop(0.6, 'rgba(110,106,100,' + (a * 0.5).toFixed(3) + ')'); g.addColorStop(1, 'rgba(120,116,110,0)');
        x.fillStyle = g; x.fillRect(0, 0, 64, 256);
      }
    }
    return new THREE.CanvasTexture(cv);
  }
  // la hoguera: el corro de piedras, la ceniza, los leños cruzados y unas ascuas (una malla); y el resplandor
  function build(h) {
    const M = new G.Mesher(), rnd = G.Util.mulberry32(h.seed), T = G.Terra, y = T.ground(h.x, h.z);
    M.cyl(h.x, y + 0.02, h.z, 0.62, 0.62, 0.04, 0x3a3634, 10);
    for (let k = 0; k < 9; k++) {
      const a = k / 9 * TAU + rnd() * 0.3, r = 0.72 + rnd() * 0.08, s = 0.17 + rnd() * 0.08;
      M.sphere(h.x + Math.sin(a) * r, y + s * 0.55, h.z + Math.cos(a) * r, s * 1.2, s * 0.85, s, G.Util.shade(0x8a8478, 0.75 + rnd() * 0.4), 0, 0);
    }
    for (let k = 0; k < 4; k++) {
      const a = k / 4 * Math.PI + rnd() * 0.4;
      M.cyl(h.x + Math.sin(a) * 0.05, y + 0.2, h.z + Math.cos(a) * 0.05, 0.06, 0.07, 1.0, k % 2 ? 0x4a3424 : 0x3a2a1e, 6, 0, 1.25, a, 0);
    }
    for (let k = 0; k < 5; k++) M.sphere(h.x + (rnd() - 0.5) * 0.5, y + 0.08, h.z + (rnd() - 0.5) * 0.5, 0.08, 0.05, 0.08, k % 2 ? 0xff7a2a : 0xd8461a, 0, 0);
    // (un tronco para sentarse, al lado)
    const sa = h.seed % 7, bx = h.x + Math.sin(sa) * 1.9, bz = h.z + Math.cos(sa) * 1.9;
    M.cyl(bx, y + 0.2, bz, 0.2, 0.2, 1.4, 0x5a4432, 7, 0, Math.PI / 2, sa + Math.PI / 2, 0);
    const mesh = new THREE.Mesh(M.build(), new THREE.MeshLambertMaterial({ vertexColors: true }));
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'hoguera_' + h.id;
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd8a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85 }));
    glow.material.toneMapped = false;
    glow.position.set(h.x, y + 0.75, h.z); glow.scale.set(2.4, 2.4, 1);
    const plume = new THREE.Mesh(plumeGeo, new THREE.MeshBasicMaterial({ map: plumeTex, color: 0x8a8580, transparent: true, depthWrite: false, opacity: 1, side: THREE.DoubleSide, fog: true }));
    plume.position.set(h.x, y + 1.2, h.z); plume.name = 'hoguera_humo';
    h.y = y; h.mesh = mesh; h.glow = glow; h.plume = plume;
    scene.add(mesh); scene.add(glow); scene.add(plume);
  }
  // las llamas y el humo (solo las hogueras de cerca: un juego que se pasa a la más cercana)
  function makeFlame() {
    const g = new THREE.Group(), cones = [], puffs = [];
    const fm = (c) => { const m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false }); m.toneMapped = false; return m; };
    const m1 = fm(0xffb040), m2 = fm(0xff6a1a), m3 = fm(0xfff0b0);
    for (let k = 0; k < 6; k++) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(k === 5 ? 0.13 : 0.24, k === 5 ? 0.6 : 1.0, 6), k === 5 ? m3 : (k % 2 ? m1 : m2));
      const a = k / 5 * TAU;
      c.position.set(k === 5 ? 0 : Math.sin(a) * 0.14, k === 5 ? 0.32 : 0.45, k === 5 ? 0 : Math.cos(a) * 0.14);
      g.add(c); cones.push({ c, ph: Math.random() * 9, y: c.position.y });
    }
    for (let k = 0; k < 6; k++) {
      const sm = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0 }));
      g.add(sm); puffs.push({ sm, t: k / 6 });
    }
    // (las chispas: unos puntos que suben)
    const sp = [];
    for (let k = 0; k < 6; k++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.03), m3); g.add(s); sp.push({ s, t: Math.random(), a: Math.random() * TAU }); }
    g.visible = false;
    scene.add(g);
    return { g, cones, puffs, sp, h: null };
  }
  function animFlame(F, dt) {
    for (const q of F.cones) { const k = 0.72 + 0.38 * Math.sin(t * 9 + q.ph) * Math.sin(t * 5.3 + q.ph * 2); q.c.scale.set(1, k, 1); q.c.position.y = q.y * k; }
    for (const p of F.puffs) {
      p.t += dt * 0.16; if (p.t > 1) p.t -= 1;
      p.sm.position.set(Math.sin(p.t * 5 + t * 0.3) * 0.3 + p.t * 0.7, 0.9 + p.t * 5, p.t * 0.35);
      const s = 0.5 + p.t * 2.4; p.sm.scale.set(s, s, 1);
      p.sm.material.opacity = 0.3 * Math.sin(Math.PI * p.t);
    }
    for (const q of F.sp) { q.t += dt * 0.7; if (q.t > 1) { q.t -= 1; q.a = Math.random() * TAU; } q.s.position.set(Math.sin(q.a) * 0.2 + Math.sin(t * 3 + q.a) * 0.1 * q.t, 0.4 + q.t * 2.4, Math.cos(q.a) * 0.2); q.s.visible = q.t < 0.85; }
  }

  // ---------------- descansar ----------------
  function chased(p) {
    for (const z of G.Population.list) {
      if (!z.alive || z.ally) continue;
      const d = Math.hypot(z.pos.x - p.pos.x, z.pos.z - p.pos.z);
      if (d > 30) continue;
      if (z.human ? (z.squad && z.squad.mode === 'combat') : (z.state === 'chase' || z.state === 'attack' || z.state === 'stalk' || z.state === 'combo' || z.state === 'runatk')) return true;
    }
    return false;
  }
  function find(h, p) {
    if (save.found[h.id]) return;
    save.found[h.id] = 1; store();
    if (G.Mundo && G.Mundo.title) G.Mundo.title('Hoguera encontrada · ' + esc(h.name));
    snd('uiOk');
  }
  function rest(h, p) {
    if (busyUI || p.dead) return;
    find(h, p);
    if (chased(p)) { if (host) host.toast('No puedes descansar con enemigos encima', 'warn'); return; }
    if (G.Moto && G.Moto.riding) return;
    // sentada junto al fuego, mirándolo
    let dx = p.pos.x - h.x, dz = p.pos.z - h.z, d = Math.hypot(dx, dz);
    if (d < 0.05) { dx = 0; dz = 1; d = 1; }
    let x = h.x + dx / d * 1.45, z = h.z + dz / d * 1.45;
    if (G.World.circleBlocked(x, z, 0.32, 0)) { x = p.pos.x; z = p.pos.z; }
    p.aiming = false;
    if (p.action && !p.action.done) p.action = null;
    p.sitDown({ x, z, face: Math.atan2(h.x - x, h.z - z), kind: 'ground' });
    snd('rustle', { vol: 0.35 });
    busyUI = true;
    setTimeout(() => {
      if (!on) { busyUI = false; return; }
      // curarse: toda la vida; la sangre se corta; lo demás, a medias
      p.health = 100; p.heal = 0;
      const B = G.Mundo && G.Mundo.body ? G.Mundo.body() : null;
      if (B) for (const k in B) Object.assign(B[k], { w: 0, bleed: 0, dirty: false, band: 0, inf: 0 });          // (como en una gracia: todo curado)
      p.svBleed = false; p.infected = false; p.limp = 0; p.svSlow = 0; p.armMul = 1;
      // los enemigos de alrededor vuelven
      if (G.Infectados) G.Infectados.clear();
      if (G.Escorpiones && G.Escorpiones.refresh) G.Escorpiones.refresh();
      save.last = h.id; store();
      if (G.Mundo && G.Mundo.saveNow) G.Mundo.saveNow();
      openMenu(h, 'Descansaste: te curaste por completo (heridas, sangre e infección). Los enemigos de la zona volvieron');
    }, 1000);
  }
  function stand(p) {
    if (p && p.sitting) p.standUp();
    busyUI = false;
  }
  // viajar a otra hoguera (a negro, y allí: la moto también, si estaba cerca de aquí)
  function travel(from, to, p) {
    const fade = host && host.fade;
    const go = () => {
      stand(p); if (p.sitting) p.standUp();
      p.sitting = null; p.sitOut = 0;
      const a = rnd2(to), st = spot(to.x + Math.sin(a) * 2.2, to.z + Math.cos(a) * 2.2);
      if (G.Moto && G.Moto.active && !G.Moto.riding && G.Moto.moveTo) {
        const ms = G.Moto.state;
        if (Math.hypot(ms.x - from.x, ms.z - from.z) < 120) { const mp = spot(to.x + Math.sin(a + 1.4) * 4.5, to.z + Math.cos(a + 1.4) * 4.5); G.Moto.moveTo(mp.x, mp.z, a + 1.4); }
      }
      if (G.Infectados) G.Infectados.clear();
      if (host) host.place(st.x, st.z, Math.atan2(to.x - st.x, to.z - st.z));
      save.last = to.id; store();
      if (G.Mundo && G.Mundo.saveNow) G.Mundo.saveNow();
      setTimeout(() => { if (G.Mundo && G.Mundo.title) G.Mundo.title(esc(to.name)); }, 700);
    };
    if (fade) { busyUI = true; fade(1, 0.45); setTimeout(() => { go(); busyUI = false; fade(0, 0.9); }, 520); } else go();
  }
  const rnd2 = (h) => (h.seed % 628) / 100;

  // ---------------- el menú (como el de los descansos del supervivencia: .gr-*) ----------------
  let root = null, ui = null, padPrev = {};
  function ensure() {
    if (root) return;
    root = document.createElement('div'); root.id = 'hg-ui'; root.className = 'hidden';
    document.body.appendChild(root);
    root.addEventListener('pointerdown', (e) => e.stopPropagation());
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-k]');
      if (!b || !ui) return;
      e.preventDefault();
      const fs = Array.from(root.querySelectorAll('[data-f]')), i = fs.indexOf(b);
      if (i >= 0) ui.sel = i;
      ui.key(b.dataset.k, b.dataset.d);
    });
    window.addEventListener('keydown', (e) => {
      if (!ui) return;
      const K = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Enter: 'ok', Space: 'ok', KeyE: 'ok', KeyF: 'ok', Escape: 'back', Backspace: 'back', KeyQ: 'back', KeyB: 'back' }[e.code];
      e.preventDefault(); e.stopPropagation();
      if (!K || e.repeat || performance.now() - ui.t0 < 220) return;
      ui.key(K);
    }, true);
  }
  const row = (k, d, name, right, desc, cls) => '<li><button type="button" data-f data-k="' + k + '" data-d="' + esc(d) + '" data-desc="' + esc(desc || '') + '" class="' + (cls || '') + '"><span>' + esc(name) + '</span>' + (right ? '<em>' + esc(right) + '</em>' : '') + '</button></li>';
  function focus() {
    const fs = root.querySelectorAll('[data-f]');
    if (!fs.length) return;
    ui.sel = Math.max(0, Math.min(ui.sel || 0, fs.length - 1));
    fs.forEach((b, i) => b.classList.toggle('foc', i === ui.sel));
    if (fs[ui.sel].scrollIntoView) fs[ui.sel].scrollIntoView({ block: 'nearest' });
    const dsc = root.querySelector('.gr-desc');
    if (dsc) dsc.textContent = fs[ui.sel].dataset.desc || '';
  }
  function openMenu(h, msg) {
    ensure();
    const p = host && host.player;
    const o = { view: 'root', sel: 0, msg: msg || '', t0: performance.now() };
    const others = () => H.filter((q) => q !== h && save.found[q.id]).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z));
    o.render = () => {
      let list = '', title = '';
      if (o.view === 'root') {
        list = row('open', 'viajar', 'Viajar', others().length + ' hogueras', 'A cualquier otra hoguera que ya hayas encontrado. La moto viene contigo si la dejaste cerca.') +
          (G.Viveres && G.Viveres.active ? row('sup', '', 'Reforzarse', G.Viveres.nextCost() == null ? 'al máximo' : G.Viveres.nextCost() + ' suplementos',
            'Tomar suplementos para que los golpes dejen menos heridas. Ahora: ' + Math.round(G.Viveres.woundChance() * 100) + ' % de los golpes dejan herida (llevas ' + ((G.Viveres.state.stock.sv_sup) || 0) + ' suplementos).') : '') +
          row('back', '', 'Levantarse', '', 'Seguir camino. Si caes, despertarás aquí.');
      } else {
        title = 'Viajar';
        const L = others();
        list = L.length ? L.map((q) => row('go', q.id, q.name, Math.round(Math.hypot(q.x - h.x, q.z - h.z) / 10) * 10 + ' m', 'Aparecer junto a esta hoguera.')).join('')
          : row('none', '', 'Ninguna otra hoguera encontrada', '', 'Recorre el mundo: de lejos se ve su resplandor. Al acercarte a una, queda encontrada.', 'no');
        list += row('back', '', 'Volver', '', 'Volver a la hoguera.');
      }
      root.innerHTML = '<div class="gr-panel"><div class="gr-head"><i class="gr-ic"></i><h3>' + esc(h.name) + '</h3></div>' +
        '<div class="gr-sub"><span>Hoguera</span><em>' + Object.keys(save.found).length + ' de ' + H.length + ' encontradas</em></div>' +
        (title ? '<div class="gr-title">' + esc(title) + '</div>' : '') +
        '<ul class="gr-list">' + list + '</ul><div class="gr-desc"></div>' + (o.msg ? '<p class="gr-msg">' + esc(o.msg) + '</p>' : '') + '</div>' +
        '<div class="gr-hint"><button type="button" data-k="ok"><i>' + (G.Input && G.Input.isTouch ? '✓' : 'Enter') + '</i>Aceptar</button><button type="button" data-k="back"><i>' + (G.Input && G.Input.isTouch ? '←' : 'Esc') + '</i>Volver</button></div>';
      focus();
    };
    o.key = (k, d) => {
      const fs = Array.from(root.querySelectorAll('[data-f]'));
      if (k === 'up' || k === 'down') { if (fs.length) { o.sel = (o.sel + (k === 'up' ? fs.length - 1 : 1)) % fs.length; focus(); snd('ui'); } return; }
      if (k === 'ok') { const b = fs[o.sel]; if (b) o.key(b.dataset.k, b.dataset.d); return; }
      if (k === 'back') {
        if (o.view !== 'root') { o.view = 'root'; o.sel = 0; o.msg = ''; snd('uiBack'); o.render(); return; }
        close(); stand(p); return;
      }
      if (k === 'open') { o.view = d; o.sel = 0; o.msg = ''; snd('uiOk'); o.render(); return; }
      if (k === 'sup' && G.Viveres) { const sl = o.sel; o.msg = G.Viveres.reinforce(); snd('uiOk'); o.render(); o.sel = sl; focus(); return; }
      if (k === 'go') { const to = H.find((q) => q.id === d); if (to) { close(); travel(h, to, p); } return; }
    };
    ui = o; padPrev = {};
    root.className = 'sv-rest';
    document.body.classList.add('sv-resting');
    o.render();
    snd('uiOk');
    if (G.Input && !G.Input.isTouch && G.Input.pointerLocked && document.exitPointerLock) document.exitPointerLock();
  }
  function close() {
    if (!ui) return;
    ui = null;
    root.className = 'hidden'; root.innerHTML = '';
    document.body.classList.remove('sv-resting');
    snd('uiBack');
    if (G.Input && !G.Input.isTouch && G.Input.enabled && G.Input.requestLock) G.Input.requestLock();
  }
  function padUI() {
    const ps = navigator.getGamepads ? navigator.getGamepads() : [];
    let pd = null; for (let i = 0; i < ps.length; i++) if (ps[i] && ps[i].connected) { pd = ps[i]; break; }
    if (!pd || !ui) return;
    const ax = pd.axes || [], bt = (i) => !!(pd.buttons[i] && pd.buttons[i].pressed);
    const now = { up: bt(12) || ax[1] < -0.6, down: bt(13) || ax[1] > 0.6, ok: bt(0), back: bt(1) };
    const prev = padPrev; padPrev = now;
    if (performance.now() - ui.t0 < 250) return;
    for (const k in now) if (now[k] && !prev[k]) { ui.key(k); return; }
  }

  const Hogueras = {
    LIST,
    get list() { return H; },
    get active() { return on; },
    // un menú abierto o sentándose: el juego no lee los mandos
    get busy() { return !!ui || busyUI; },
    get found() { return save.found; },
    // ¿hay una hoguera a menos de r m de (x, z)? (para que no crezcan árboles encima ni salgan infectados)
    near(x, z, r) { for (const h of H) if (Math.abs(h.x - x) < r && Math.abs(h.z - z) < r && Math.hypot(h.x - x, h.z - z) < r) return h; return null; },
    // los sitios (antes que los árboles: con el terreno y las ruinas ya hechos)
    place() {
      save = load();
      H = LIST.map(([id, name, x, z], i) => { const s = spot(x, z); return { id, name, x: s.x, z: s.z, seed: 1000 + i * 77, y: 0 }; });
    },
    init(sc, h) {
      Hogueras.dispose();
      scene = sc; host = h; on = true; t = 0;
      if (!H.length) Hogueras.place();
      glowTex = texGlow(); plumeTex = texPlume();
      plumeGeo = new THREE.PlaneGeometry(9, 34); plumeGeo.translate(0, 17, 0);
      smokeTex = G.Maps && G.Maps.parts ? G.Maps.parts.softTex(120, 112, 104) : glowTex;
      for (const q of H) build(q);
      flames = [makeFlame(), makeFlame(), makeFlame()];
      prop = { x: 0, z: 0, reach: 2.4, lv: 0, get label() { return near && !save.found[near.id] ? 'Sentarse junto a la hoguera' : 'Descansar en la hoguera'; }, use: (p) => { if (near) rest(near, p); }, off: () => !near || busyUI || !!ui || (G.Moto && G.Moto.riding) };
      if (G.Props) G.Props.add(prop);
    },
    // dónde despertar al caer: la última hoguera en la que descansaste (o null)
    respawnAt() {
      const h = save.last && H.find((q) => q.id === save.last);
      if (!h) return null;
      const a = rnd2(h);
      return Object.assign(spot(h.x + Math.sin(a) * 2.2, h.z + Math.cos(a) * 2.2), { face: Math.atan2(h.x, h.z), name: h.name, hx: h.x, hz: h.z });
    },
    update(dt, cam, p) {
      if (!on || !p) return;
      t += dt || 0;
      if (ui) padUI();
      if (prop && G.Props && G.Props.list.indexOf(prop) < 0) G.Props.list.push(prop);
      // la más cercana (para el botón) y encontrar las que se pisan
      near = null; let bd = 3.2;
      discT -= dt || 0;
      for (const h of H) {
        const d = Math.hypot(h.x - p.pos.x, h.z - p.pos.z);
        if (d < bd) { bd = d; near = h; }
      }
      if (discT <= 0) discT = 0.5;
      if (near) { prop.x = near.x; prop.z = near.z; }
      // el resplandor: de lejos se ve (más grande con la distancia, para que no se pierda); la malla, de cerca
      const cp = cam.position, order = [];
      for (const h of H) {
        const d = Math.hypot(h.x - cp.x, h.z - cp.z);
        h.mesh.visible = d < 260;
        h.glow.visible = d < 1100;
        // (el humo: de lejos; de cerca ya están las bocanadas que suben)
        h.plume.visible = d > 45 && d < 1300;
        if (h.plume.visible) { h.plume.rotation.y = Math.atan2(cp.x - h.x, cp.z - h.z); h.plume.material.opacity = Math.min(1, (d - 45) / 60) * (0.85 + 0.15 * Math.sin(t * 0.7 + h.seed)); }
        // (de cerca, poco: se ven las llamas; de lejos, más grande, para que no se pierda)
        const k = 1.5 + Math.max(0, d - 12) * 0.022, fl = 0.9 + 0.1 * Math.sin(t * 7 + h.seed) * Math.sin(t * 3.1 + h.seed * 0.3);
        h.glow.scale.set(k * fl, k * fl, 1);
        h.glow.material.opacity = d < 12 ? 0.4 : d < 40 ? 0.4 + (d - 12) * 0.016 : Math.max(0.35, 0.85 - (d - 40) * 0.0008);
        order.push([d, h]);
      }
      order.sort((a, b) => a[0] - b[0]);
      // las llamas: las tres más cercanas (a menos de 140 m)
      for (let i = 0; i < flames.length; i++) {
        const F = flames[i], e = order[i];
        if (!e || e[0] > 140) { F.g.visible = false; F.h = null; continue; }
        const h = e[1];
        if (F.h !== h) { F.h = h; F.g.position.set(h.x, h.y + 0.05, h.z); }
        F.g.visible = true;
        animFlame(F, dt || 0.016);
      }
    },
    dispose() {
      close();
      if (!on) return;
      for (const h of H) {
        if (h.mesh) { scene.remove(h.mesh); h.mesh.geometry.dispose(); h.mesh.material.dispose(); h.mesh = null; }
        if (h.glow) { scene.remove(h.glow); h.glow.material.dispose(); h.glow = null; }
        if (h.plume) { scene.remove(h.plume); h.plume.material.dispose(); h.plume = null; }
      }
      if (plumeGeo) plumeGeo.dispose();
      if (plumeTex) plumeTex.dispose();
      for (const F of flames) { scene.remove(F.g); F.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
      flames = [];
      if (glowTex) glowTex.dispose();
      if (prop && G.Props) G.Props.remove(prop);
      prop = null; near = null; busyUI = false; on = false; scene = null;
    },
    // (pruebas)
    _rest(id) { const h = H.find((q) => q.id === id); if (h && host) rest(h, host.player); },
    _key(k, d) { if (ui) ui.key(k, d); },
    _reset() { save = { found: {}, last: null }; store(); }
  };
  G.Hogueras = Hogueras;
})();
