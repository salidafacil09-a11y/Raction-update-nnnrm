// Los víveres del mundo abierto (2026-11): el hambre y la sed (como en el supervivencia de antes), la comida, el agua
// y los suplementos que se encuentran tirados, y las armas cuerpo a cuerpo repartidas por el mapa.
//   · Un solo botón (el rayito) con dos anillos: fuera el hambre (ámbar), dentro la sed (azul). Tocarlo: come o bebe
//     lo que más haga falta. Mantenerlo: se abre la cruz, como la de las armas (G.HUD), con la comida a la izquierda,
//     el agua a la derecha y arriba los suplementos; se elige deslizando y se toma al soltar. Teclado: H come, J bebe,
//     V mantenida abre la cruz (se elige con el ratón).
//   · Los suplementos: se gastan en las hogueras («Reforzarse»): cada nivel baja la probabilidad de que un golpe deje
//     herida (62 % de base; hasta 38 %). G.Mundo.onHurt la usa.
//   · Lo que se encuentra: por celdas de 48 m alrededor de la jugadora (en las casas de la ciudad, de Valdecina y de
//     los mapas pegados; algo en las ruinas; poco en el campo), siempre lo mismo en el mismo sitio; lo cogido no vuelve
//     hasta pasado un buen rato. Las armas cuerpo a cuerpo, en sitios fijos: una vez cogidas, no vuelven.
// Se guarda en 'ceniza.viveres'.
(function () {
  'use strict';
  const G = window.Game = window.Game || {};
  const KEY = 'ceniza.viveres';
  // [id, nombre, hambre, sed]
  const FOODS = [['sv_lata', 'Lata de judías', 40, 0], ['sv_atun', 'Lata de atún', 35, 0], ['sv_galletas', 'Galletas', 26, -4], ['sv_almibar', 'Melocotón en almíbar', 28, 12], ['sv_carne', 'Carne seca', 46, -8], ['sv_comida', 'Ración', 40, 0]];
  const WATERS = [['sv_agua', 'Agua', 0, 45], ['sv_sucia', 'Agua sin hervir', 0, 32]];
  const CAP = { food: 10, sv_agua: 8, sv_sucia: 6, sv_sup: 99 };
  const NEED = { hunger: 26 * 60, thirst: 16 * 60, floor: 10, drain: 0.3 };
  const WOUND = { base: 0.62, step: 0.06, max: 4, cost: [3, 4, 5, 6] };
  const CELL = 48, TAKEN_FOR = 40 * 60;
  // lo que sale tirado (peso)
  const LOOT = { sv_lata: 7, sv_atun: 5, sv_galletas: 6, sv_almibar: 4, sv_carne: 4, sv_comida: 3, sv_agua: 12, sv_sucia: 5, sv_sup: 7, venda: 6, alcohol: 4, trapo: 6 };
  // las armas cuerpo a cuerpo: [arma, x, z] (el sitio exacto, cerca: en tierra y libre)
  const WEAPONS = [
    ['tubo', 560, 836], ['machete', 712, 862], ['bate', 1046, 980], ['palanca', 1118, 930], ['hacha_mano', 1180, 1000],
    ['tabla_clavos', 1012, 1098], ['pala', 1300, 896], ['llave', 1442, 452], ['hacha_bombero', 1786, 760], ['bate_clavos', 1690, 870],
    ['martillo', 1650, 720], ['lanza', 1980, 670], ['hacha_grimes', 2092, 580], ['mazo', 1598, 392], ['katana', 1860, 1030],
    ['cuchillo_caza', 1700, 1236], ['golf', 640, 1676], ['porra', 980, 1870], ['sarten', 660, 1150], ['machete', 2205, 1070]
  ];
  let on = false, host = null, st = null, clock = 0, saveT = 0, warnT = 0, lootT = 0;
  const fresh = () => ({ v: 1, hunger: 100, thirst: 100, stock: { sv_lata: 1, sv_agua: 2 }, lvl: 0, taken: {}, wtaken: {}, clock: 0 });
  const load = () => { try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); return d && d.v === 1 ? Object.assign(fresh(), d) : fresh(); } catch (e) { return fresh(); } };
  const store = () => { try { if (st) { st.clock = clock; localStorage.setItem(KEY, JSON.stringify(st)); } } catch (e) { /* nada */ } };
  const snd = (n, o) => { if (G.Audio) G.Audio.play(n, o || {}); };
  const toast = (m, k) => { if (host && host.toast) host.toast(m, k || ''); };
  const isFood = (id) => FOODS.some((f) => f[0] === id);
  const foodCount = () => FOODS.reduce((s, f) => s + (st.stock[f[0]] || 0), 0);
  const nameOf = (id) => { const f = FOODS.concat(WATERS).find((q) => q[0] === id); return f ? f[1] : id === 'sv_sup' ? 'Suplementos' : id; };
  const hash = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  // ---------------- comer y beber ----------------
  function consume(id) {
    const p = host && host.player;
    if (!st || !p || p.dead) return false;
    if (id === 'sv_sup') { toast('Los suplementos se toman descansando en una hoguera (Reforzarse)', ''); return false; }
    if (!(st.stock[id] > 0)) { toast('No te queda ' + nameOf(id).toLowerCase(), 'warn'); return false; }
    const d = FOODS.concat(WATERS).find((q) => q[0] === id);
    if (!d) return false;
    if (d[2] > 0 && st.hunger >= 96 && d[3] <= 0) { toast('No tienes hambre', ''); return false; }
    if (d[3] > 0 && st.thirst >= 96 && d[2] <= 0) { toast('No tienes sed', ''); return false; }
    st.stock[id]--;
    st.hunger = Math.max(0, Math.min(100, st.hunger + d[2]));
    st.thirst = Math.max(0, Math.min(100, st.thirst + d[3]));
    snd('rustle', { vol: 0.5 });
    // (el agua sin hervir: a veces sienta mal)
    if (id === 'sv_sucia' && Math.random() < 0.35) { p.health = Math.max(5, p.health - 8); toast('El agua sin hervir te sentó mal', 'warn'); }
    else toast((d[2] > 0 ? 'Comes: ' : 'Bebes: ') + d[1].toLowerCase(), 'good');
    hud(); store();
    return true;
  }
  // tocar el botón: lo que más falta (y de eso, lo que más da)
  function quick() {
    if (!st) return;
    const wantFood = st.hunger <= st.thirst;
    const pickBest = (L, k) => { let b = null; for (const f of L) if ((st.stock[f[0]] || 0) > 0 && (!b || f[k] > b[k])) b = f; return b; };
    let f = wantFood ? pickBest(FOODS, 2) : (st.stock.sv_agua > 0 ? WATERS[0] : pickBest(WATERS, 3));
    if (!f) f = wantFood ? (st.stock.sv_agua > 0 ? WATERS[0] : pickBest(WATERS, 3)) : pickBest(FOODS, 2);
    if (!f) { toast('No llevas comida ni agua', 'warn'); return; }
    consume(f[0]);
  }
  function updateNeeds(dt, p) {
    if (!st || p.dead || p.sitting || (G.Hogueras && G.Hogueras.busy) || (G.Fly && G.Fly.on)) return;
    const run = p.running ? 1.5 : 1;
    st.hunger = Math.max(0, st.hunger - dt * run * 100 / NEED.hunger);
    st.thirst = Math.max(0, st.thirst - dt * run * 100 / NEED.thirst);
    const empty = (st.hunger <= 0 ? 1 : 0) + (st.thirst <= 0 ? 1 : 0);
    if (empty && p.health > NEED.floor) p.health = Math.max(NEED.floor, p.health - dt * NEED.drain * empty);
    warnT -= dt;
    if (warnT <= 0 && (st.hunger < 20 || st.thirst < 20)) { warnT = 90; toast(st.thirst < 20 ? 'Tienes mucha sed' : 'Tienes mucha hambre', 'warn'); }
  }

  // ---------------- el botón (el rayito y los dos anillos) y la cruz ----------------
  let btn = null, sel = null, cards = [], hl = null, start = null, timer = null, open = false, kbd = null, pid = null;
  const BOLT = '<svg viewBox="0 0 120 120" aria-hidden="true"><circle class="vv-bg" cx="60" cy="60" r="52"/><circle class="vv-h" cx="60" cy="60" r="52" pathLength="100"/>' +
    '<circle class="vv-bg" cx="60" cy="60" r="41"/><circle class="vv-t" cx="60" cy="60" r="41" pathLength="100"/>' +
    '<path class="vv-ic" d="M66 26 L42 64 L58 64 L52 94 L78 54 L62 54 Z"/></svg>';
  function build() {
    if (btn) return;
    btn = document.getElementById('vv-btn');
    if (!btn) { btn = document.createElement('div'); btn.id = 'vv-btn'; btn.className = 'hidden'; btn.setAttribute('aria-label', 'Víveres'); document.body.appendChild(btn); }
    btn.innerHTML = BOLT + '<span class="vv-n"></span>';
    sel = document.getElementById('vsel');
    if (!sel) { sel = document.createElement('div'); sel.id = 'vsel'; sel.className = 'hidden'; document.body.appendChild(sel); }
    btn.addEventListener('pointerdown', (e) => {
      if (G.Input && G.Input.editing) return;
      e.preventDefault(); e.stopPropagation();
      pid = e.pointerId;
      try { btn.setPointerCapture(pid); } catch (er) { /* nada */ }
      start = { x: e.clientX, y: e.clientY };
      clearTimeout(timer);
      timer = setTimeout(() => { timer = null; openCross(); }, 260);
    });
    btn.addEventListener('pointermove', (e) => { if (e.pointerId === pid && open) crossPick(e.clientX - start.x, e.clientY - start.y); });
    const up = (e) => {
      if (e.pointerId !== pid) return;
      pid = null;
      if (timer) { clearTimeout(timer); timer = null; quick(); return; }
      if (open) { pickNow(); closeCross(); }
    };
    btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up);
    window.addEventListener('keydown', (e) => {
      if (!on || e.repeat || (G.Hogueras && G.Hogueras.busy) || !host || !host.player || host.player.dead) return;
      const tag = e.target && e.target.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (document.body.classList.contains('paused') || (G.Input && !G.Input.enabled)) return;
      if (e.code === 'KeyH') { const f = FOODS.filter((q) => st.stock[q[0]] > 0).sort((a, b) => b[2] - a[2])[0]; if (f) consume(f[0]); else toast('No llevas comida', 'warn'); }
      else if (e.code === 'KeyJ') { const w = st.stock.sv_agua > 0 ? 'sv_agua' : (st.stock.sv_sucia > 0 ? 'sv_sucia' : null); if (w) consume(w); else toast('No llevas agua', 'warn'); }
      else if (e.code === 'KeyV') { kbd = { x: 0, y: 0 }; start = { x: 0, y: 0 }; openCross(); }
    });
    window.addEventListener('keyup', (e) => { if (e.code === 'KeyV' && open && kbd) { pickNow(); closeCross(); } });
    window.addEventListener('mousemove', (e) => { if (open && kbd) { kbd.x += e.movementX || 0; kbd.y += e.movementY || 0; crossPick(kbd.x * 0.6, kbd.y * 0.6); } });
  }
  const STEP_X = 60, STEP_Y = 50, DEAD = 12;
  let arms = null;
  function card(c, x, y) {
    const u = c.id && G.Icons ? G.Icons.white(c.id) : null;
    return '<div class="wx-card' + (c.empty ? ' empty' : '') + '" data-k="' + c.k + '" data-name="' + c.name + '" style="left:' + x + 'px;top:' + y + 'px">' +
      (u ? '<img alt="" src="' + u + '">' : '<b>' + (c.glyph || '') + '</b>') + '<span>' + (c.txt || '') + '</span></div>';
  }
  function openCross() {
    if (!st || open) return;
    const fc = (f) => ({ k: f[0], id: f[0], name: f[1], txt: String(st.stock[f[0]] || 0), empty: !(st.stock[f[0]] > 0) });
    // (la comida: las que llevas primero; como mucho 4 por brazo)
    const foods = FOODS.map(fc).sort((a, b) => (a.empty ? 1 : 0) - (b.empty ? 1 : 0));
    arms = { left: foods.slice(0, 4), right: WATERS.map(fc), up: [{ k: 'sv_sup', id: 'sv_sup', name: 'Suplementos · ' + Math.round(Viveres.woundChance() * 100) + ' % de herida', txt: String(st.stock.sv_sup || 0), empty: !(st.stock.sv_sup > 0) }], down: foods.slice(4) };
    const W2 = STEP_X * 4 + 30, Hup = STEP_Y * arms.up.length + 21 + 18, Hdn = STEP_Y * Math.max(1, arms.down.length) + 21 + 4;
    let h = '<div class="wx-label"></div><i class="wx-dot" style="top:' + Hup + 'px"></i>';
    arms.left.forEach((c, i) => { h += card(c, W2 - STEP_X * (i + 1), Hup); });
    arms.right.forEach((c, i) => { h += card(c, W2 + STEP_X * (i + 1), Hup); });
    arms.up.forEach((c, i) => { h += card(c, W2, Hup - STEP_Y * (i + 1)); });
    arms.down.forEach((c, i) => { h += card(c, W2, Hup + STEP_Y * (i + 1)); });
    sel.className = 'cross'; sel.innerHTML = h;
    sel.style.width = (W2 * 2) + 'px'; sel.style.height = (Hup + Hdn) + 'px';
    const Wd = window.innerWidth, H = window.innerHeight, k = Math.max(0.6, Math.min(1, (Wd - 8) / (W2 * 2), (H - 8) / (Hup + Hdn)));
    sel.style.transformOrigin = W2 + 'px ' + Hup + 'px';
    sel.style.transform = k < 1 ? 'scale(' + k.toFixed(3) + ')' : '';
    let cx = Wd * 0.5, cy = H * 0.45;
    cx = Math.max(W2 * k + 4, Math.min(Wd - W2 * k - 4, cx)); cy = Math.max(Hup * k + 4, Math.min(H - Hdn * k - 4, cy));
    sel.style.left = (cx - W2) + 'px'; sel.style.top = (cy - Hup) + 'px';
    cards = Array.from(sel.querySelectorAll('.wx-card'));
    open = true; hl = null;
    if (G.Input) G.Input.blockLook = true;
    snd('ui');
  }
  function setHl(c) {
    if (c === hl) return;
    if (hl) hl.classList.remove('hl');
    hl = c;
    if (hl) { hl.classList.add('hl'); snd('ui', { vol: 0.4 }); }
    const lb = sel.querySelector('.wx-label');
    if (lb) lb.textContent = hl ? hl.dataset.name : '';
  }
  function crossPick(dx, dy) {
    const d = Math.hypot(dx, dy);
    if (d < DEAD || !arms) { setHl(null); return; }
    const arm = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
    const L = arms[arm];
    if (!L || !L.length) { setHl(null); return; }
    const step = (arm === 'left' || arm === 'right' ? STEP_X : STEP_Y) * 0.45;
    const n = Math.min(L.length - 1, Math.floor((d - DEAD) / step));
    setHl(cards.find((e) => e.dataset.k === L[n].k) || null);
  }
  function pickNow() { if (hl) consume(hl.dataset.k); }
  function closeCross() {
    open = false; kbd = null; hl = null; arms = null;
    if (sel) { sel.classList.add('hidden'); sel.innerHTML = ''; }
    if (G.Input) G.Input.blockLook = false;
  }
  function hud() {
    if (!btn || !st) return;
    const h = btn.querySelector('.vv-h'), t = btn.querySelector('.vv-t'), n = btn.querySelector('.vv-n');
    if (h) h.style.strokeDasharray = Math.max(0.5, st.hunger).toFixed(1) + ' 100';
    if (t) t.style.strokeDasharray = Math.max(0.5, st.thirst).toFixed(1) + ' 100';
    btn.classList.toggle('low', st.hunger < 25 || st.thirst < 25);
    btn.classList.toggle('empty', st.hunger <= 0 || st.thirst <= 0);
    if (n) n.textContent = foodCount() + '·' + ((st.stock.sv_agua || 0) + (st.stock.sv_sucia || 0));
  }

  // ---------------- lo que se encuentra tirado ----------------
  const cells = new Map(), weap = [];
  function cellKind(x, z) {
    const T = G.Terra;
    if (T.cityDist(x, z) < 0) return 'urb';
    const PG = G.Pegados, s = PG && PG.siteAt ? PG.siteAt(x, z, 0) : null;
    if (s) return 'urb';
    if (G.TerraRuins && G.TerraRuins.near && G.TerraRuins.near(x, z, 6)) return 'ruina';
    return 'campo';
  }
  function pickLoot(r) { let s = 0; for (const k in LOOT) s += LOOT[k]; r *= s; for (const k in LOOT) { r -= LOOT[k]; if (r <= 0) return k; } return 'sv_agua'; }
  function okSpot(x, z) {
    const T = G.Terra, W = G.World;
    if (!T.inMap(x, z) || T.ground(x, z) < T.water(x, z) + 0.2) return false;
    return !W.circleBlocked(x, z, 0.35, 0);
  }
  function genCell(cx, cz) {
    const x0 = cx * CELL, z0 = cz * CELL, kind = cellKind(x0 + CELL / 2, z0 + CELL / 2);
    const n = kind === 'urb' ? 2 + Math.floor(hash(cx, cz, 1) * 3) : kind === 'ruina' ? (hash(cx, cz, 1) < 0.7 ? 1 : 2) : (hash(cx, cz, 1) < 0.14 ? 1 : 0);
    const c = { cx, cz, items: [] };
    for (let i = 0; i < n; i++) {
      const key = cx + ',' + cz + ',' + i, tk = st.taken[key];
      if (tk && clock - tk < TAKEN_FOR) continue;
      if (tk) delete st.taken[key];
      let pos = null;
      // (en la ciudad y los pueblos, mejor dentro de las casas)
      for (let t = 0; t < 14 && !pos; t++) {
        const x = x0 + 3 + hash(cx, cz, 10 + i * 31 + t) * (CELL - 6), z = z0 + 3 + hash(cx, cz, 20 + i * 31 + t) * (CELL - 6);
        if (!okSpot(x, z)) continue;
        if (kind === 'urb' && t < 10 && G.World.isIndoor && !G.World.isIndoor(Math.floor(x), Math.floor(z), 0)) continue;
        pos = { x, z };
      }
      if (!pos) continue;
      const id = pickLoot(hash(cx, cz, 50 + i));
      if (!G.Pickups.KINDS[id]) continue;
      const it = G.Pickups.add(id, id === 'trapo' ? 2 : 1, { x: pos.x, y: G.World.groundY(pos.x, pos.z, 0), z: pos.z, lv: 0 });
      if (it) { it.vvKey = key; c.items.push(it); }
    }
    return c;
  }
  function updateLoot(p) {
    const px = p.pos.x, pz = p.pos.z, R = 72, L = G.Pickups.list;
    // lo cogido: fuera de la lista de objetos → apuntado
    for (const [k, c] of cells) {
      for (let i = c.items.length - 1; i >= 0; i--) { const it = c.items[i]; if (L.indexOf(it) < 0) { st.taken[it.vvKey] = clock; c.items.splice(i, 1); } }
      const ccx = (c.cx + 0.5) * CELL, ccz = (c.cz + 0.5) * CELL;
      if (Math.hypot(ccx - px, ccz - pz) > R + CELL * 1.2) { for (const it of c.items) G.Pickups.take(it); cells.delete(k); }
    }
    const c0x = Math.floor((px - R) / CELL), c1x = Math.floor((px + R) / CELL), c0z = Math.floor((pz - R) / CELL), c1z = Math.floor((pz + R) / CELL);
    let made = 0;
    for (let cz = c0z; cz <= c1z && made < 2; cz++) for (let cx = c0x; cx <= c1x && made < 2; cx++) {
      const k = cx + ',' + cz;
      if (cells.has(k)) continue;
      if (Math.hypot((cx + 0.5) * CELL - px, (cz + 0.5) * CELL - pz) > R) continue;
      // (que el trozo del mundo exista: si no, las casas todavía no están)
      if (G.World.chunkShown && !G.World.chunkShown(Math.floor((cx + 0.5) * CELL / 32), Math.floor((cz + 0.5) * CELL / 32))) continue;
      cells.set(k, genCell(cx, cz)); made++;
    }
    // las armas
    for (const w of weap) {
      const d = Math.hypot(w.x - px, w.z - pz);
      if (w.it) {
        if (L.indexOf(w.it) < 0) { st.wtaken[w.key] = 1; w.it = null; store(); }
        else if (d > 120) { G.Pickups.take(w.it); w.it = null; }
      } else if (!st.wtaken[w.key] && d < 70 && okSpot(w.x, w.z) && G.Pickups.KINDS[w.id]) {
        const it = G.Pickups.add(w.id, 1, { x: w.x, y: G.World.groundY(w.x, w.z, 0), z: w.z, lv: 0 });
        if (it) { it.cond = 0.5 + hash(Math.round(w.x), Math.round(w.z), 7) * 0.4; w.it = it; }
      }
    }
  }
  function placeWeapons() {
    weap.length = 0;
    const T = G.Terra, gm = G.Maps && G.Maps.get('mundo');
    const ok = (a, b) => T.inMap(a, b) && T.ground(a, b) > T.water(a, b) + 0.4 && !(gm && gm.blockAt && gm.blockAt(a, b, 0.8));
    WEAPONS.forEach(([id, x, z], i) => {
      let at = null;
      for (let r = 0; r < 30 && !at; r += 2) for (let k = 0; k < 10 && !at; k++) { const a = k / 10 * Math.PI * 2, qx = x + Math.cos(a) * r, qz = z + Math.sin(a) * r; if (ok(qx, qz)) at = [qx, qz]; }
      if (at) weap.push({ id, x: at[0], z: at[1], key: id + '@' + i, it: null });
    });
  }

  const Viveres = {
    FOODS, WATERS, WOUND,
    get active() { return on; },
    get state() { return st; },
    get busy() { return open; },
    // la probabilidad de que un golpe deje herida (los suplementos la bajan)
    woundChance() { return st ? Math.max(WOUND.base - WOUND.max * WOUND.step, WOUND.base - (st.lvl || 0) * WOUND.step) : WOUND.base; },
    // reforzarse (en una hoguera): cuánto cuesta el siguiente nivel (o null si ya está al máximo)
    nextCost() { return st && st.lvl < WOUND.max ? WOUND.cost[st.lvl] : null; },
    reinforce() {
      const c = Viveres.nextCost();
      if (c == null) return 'Ya estás todo lo fuerte que se puede';
      if ((st.stock.sv_sup || 0) < c) return 'Necesitas ' + c + ' suplementos (llevas ' + (st.stock.sv_sup || 0) + ')';
      st.stock.sv_sup -= c; st.lvl++;
      store(); hud();
      return 'Te reforzaste: un golpe deja herida el ' + Math.round(Viveres.woundChance() * 100) + ' % de las veces';
    },
    // coger del suelo (player.takeItem, ids sv_): { msg, left }
    room(id) {
      if (!st) return 0;
      if (isFood(id)) return Math.max(0, CAP.food - foodCount());
      if (CAP[id] != null) return Math.max(0, CAP[id] - (st.stock[id] || 0));
      return 0;
    },
    take(id, n) {
      const r = Math.min(n, Viveres.room(id));
      if (r <= 0) return { msg: isFood(id) ? 'No te cabe más comida' : 'No te cabe más', left: n };
      st.stock[id] = (st.stock[id] || 0) + r;
      hud(); store();
      return { msg: nameOf(id) + (r > 1 ? ' x' + r : ''), left: n - r };
    },
    consume, quick,
    init(h) {
      Viveres.dispose();
      host = h; on = true; st = load(); clock = st.clock || 0; saveT = 0; warnT = 20;
      build();
      btn.classList.remove('hidden');
      document.body.classList.add('viveres');
      placeWeapons();
      hud();
      if (G.HudEdit && G.HudEdit.applyAll) G.HudEdit.applyAll();
    },
    update(dt, p) {
      if (!on || !p || !(dt > 0)) return;
      clock += dt;
      updateNeeds(dt, p);
      if ((lootT -= dt) <= 0) { lootT = 0.8; updateLoot(p); hud(); }
      if ((saveT -= dt) <= 0) { saveT = 6; store(); }
    },
    // al despertar tras caer: con algo de hambre y sed, lo de la mochila se conserva
    onRespawn() { if (!st) return; st.hunger = Math.max(st.hunger, 70); st.thirst = Math.max(st.thirst, 70); hud(); store(); },
    dispose() {
      if (!on) return;
      store();
      closeCross();
      for (const [, c] of cells) for (const it of c.items) if (G.Pickups) G.Pickups.take(it);
      cells.clear();
      for (const w of weap) if (w.it && G.Pickups) G.Pickups.take(w.it);
      weap.length = 0;
      if (btn) btn.classList.add('hidden');
      document.body.classList.remove('viveres');
      on = false; host = null;
    },
    _reset() { st = fresh(); store(); hud(); }
  };
  G.Viveres = Viveres;
})();
