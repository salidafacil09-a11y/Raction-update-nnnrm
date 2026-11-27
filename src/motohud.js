// Los mandos de la moto en la pantalla táctil (2026-11), como en los juegos de móvil: a la izquierda, acelerar (↑) y
// frenar o marcha atrás (↓); a la derecha, girar (← →) y, encima, inclinarse: «Abajo» (el cuerpo hacia delante: en el
// aire baja el morro) y «Arriba» (hacia atrás: un tirón del manillar, salta un poco; mantenido, caballito y en el
// aire sube el morro). Además: Bajar, la bocina, A tope y la velocidad. La cámara: arrastrando en cualquier sitio
// libre de la pantalla. Se ven solo yendo en la moto (body.moto). Se mueven y se cambian de tamaño desde
// Opciones > Controles > «HUD de la moto» (G.HudEdit, juego 'moto').
// G.Moto lee el estado con G.MotoHUD.read(): lo mantenido (gas, freno, izquierda, derecha, arriba, abajo, a tope,
// bocina) y lo pulsado en este fotograma (bajar).
(function () {
  'use strict';
  const G = window.Game = window.Game || {};
  const SVG = (p) => '<svg viewBox="0 0 48 48" aria-hidden="true">' + p + '</svg>';
  const ARROW = (r) => SVG('<path d="M24 9 L39 30 L29 30 L29 40 L19 40 L19 30 L9 30 Z" fill="#fff" fill-opacity=".9" stroke="none" transform="rotate(' + r + ' 24 24)"/>');
  // (una moto de perfil, inclinada: con el morro abajo o arriba)
  const BIKE = (r, arrow) => SVG('<g transform="rotate(' + r + ' 24 26)" fill="none" stroke-width="2.6"><circle cx="13" cy="31" r="6"/><circle cx="35" cy="31" r="6"/>' +
    '<path d="M13 31 L20 22 L29 22 L35 31 M20 22 L17 17 M29 22 L32 15 L36 15 M23 22 L25 17 L30 17"/></g>' + arrow);
  const BTNS = [
    ['mh-gas', 'gas', ARROW(0), ''],
    ['mh-brake', 'brake', ARROW(180), ''],
    ['mh-left', 'left', ARROW(-90), ''],
    ['mh-right', 'right', ARROW(90), ''],
    ['mh-down', 'down', BIKE(18, '<path d="M24 44 L24 37 M20 40 L24 44 L28 40" stroke-width="2.4" fill="none"/>'), 'Abajo'],
    ['mh-up', 'up', BIKE(-18, '<path d="M24 4 L24 11 M20 8 L24 4 L28 8" stroke-width="2.4" fill="none"/>'), 'Arriba'],
    ['mh-turbo', 'turbo', SVG('<path d="M12 16 L22 24 L12 32 M24 16 L34 24 L24 32" fill="none" stroke-width="3.4"/>'), 'A tope'],
    ['mh-horn', 'horn', SVG('<path d="M8 20 L16 20 L30 11 L30 37 L16 28 L8 28 Z" fill="none" stroke-width="2.6" stroke-linejoin="round"/><path d="M35 18 Q39 24 35 30 M39 14 Q45 24 39 34" fill="none" stroke-width="2.2"/>'), ''],
    ['mh-exit', 'exit', SVG('<path d="M14 9 L32 9 L32 39 L14 39" fill="none" stroke-width="2.6"/><path d="M22 24 L42 24 M36 18 L42 24 L36 30" fill="none" stroke-width="2.8"/>'), 'Bajar']
  ];
  // los que se mantienen (y se pasa el dedo de uno a otro: el gas y el freno; la izquierda y la derecha)
  const PAIRS = { gas: 'brake', brake: 'gas', left: 'right', right: 'left' };
  const held = { gas: false, brake: false, left: false, right: false, up: false, down: false, turbo: false, horn: false };
  let exitQ = false, root = null, speedEl = null, on = false;

  function build() {
    const ui = document.getElementById('touch-ui');
    if (!ui || document.getElementById('moto-hud')) return;
    root = document.createElement('div');
    root.id = 'moto-hud';
    root.innerHTML = BTNS.map(([id, , ic, lbl]) => '<button id="' + id + '" class="tbtn mbtn" type="button" aria-label="' + (lbl || id) + '">' + ic + (lbl ? '<span class="lbl">' + lbl + '</span>' : '') + '</button>').join('') +
      '<div id="mh-speed" class="mh-speed"><b>0</b><small>km/h</small></div>';
    ui.appendChild(root);
    speedEl = root.querySelector('#mh-speed b');
    const els = {};
    for (const [id, k] of BTNS) els[k] = document.getElementById(id);
    const rectHas = (el, x, y) => { const r = el.getBoundingClientRect(); return x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 6 && y <= r.bottom + 6; };
    for (const [id, k] of BTNS) {
      const el = els[k];
      let pid = null, cur = k;
      const set = (key, v) => { held[key] = v; els[key].classList.toggle('down', v); if (key === 'horn') Horn.set(v); };
      el.addEventListener('pointerdown', (e) => {
        if (G.Input && G.Input.editing) return;
        e.preventDefault(); e.stopPropagation();
        if (k === 'exit') { exitQ = true; el.classList.add('down'); setTimeout(() => el.classList.remove('down'), 140); return; }
        pid = e.pointerId; cur = k;
        try { el.setPointerCapture(pid); } catch (er) { /* nada */ }
        set(k, true);
      });
      el.addEventListener('pointermove', (e) => {
        if (e.pointerId !== pid || !PAIRS[k]) return;
        // (deslizar el dedo al otro: girar de un lado al otro, o del gas al freno, sin levantarlo)
        const o = PAIRS[k], now = rectHas(els[o], e.clientX, e.clientY) ? o : (rectHas(el, e.clientX, e.clientY) ? k : cur);
        if (now !== cur) { set(cur, false); set(now, true); cur = now; }
      });
      const up = (e) => {
        if (e.pointerId !== pid) return;
        pid = null;
        set(cur, false);
        cur = k;
      };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    }
  }
  // la bocina de la moto (fina y nasal, la de una de cross; suena mientras se mantiene)
  const Horn = {
    n: null,
    set(v) { if (v) this.on(); else this.off(); },
    on() {
      const A = G.Audio;
      if (this.n || !A || !A.ctx || !A.busOf || !A.busOf('fx')) return;
      const ctx = A.ctx, out = A.busOf('fx'), t = ctx.currentTime;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.26, t + 0.02);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.9;
      const os = [];
      for (const fr of [415, 431]) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = fr; o.connect(f); o.start(t); os.push(o); }
      f.connect(g); g.connect(out);
      this.n = { g, os };
      // (a los animales y a los infectados de cerca les llega)
      if (G.Moto && G.Moto.honk) G.Moto.honk();
    },
    off() {
      if (!this.n) return;
      const ctx = G.Audio.ctx, t = ctx.currentTime, n = this.n;
      n.g.gain.cancelScheduledValues(t); n.g.gain.setValueAtTime(Math.max(0.0001, n.g.gain.value), t); n.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      for (const o of n.os) o.stop(t + 0.08);
      this.n = null;
    }
  };

  const MotoHUD = {
    BTNS,
    Horn,
    init() { build(); },
    // yendo en la moto: estos mandos en vez de los de a pie
    show(v) {
      v = !!v;
      if (!root) build();
      if (v === on) return;
      on = v;
      document.body.classList.toggle('moto', v);
      if (G.HudEdit && G.HudEdit.applyAll) G.HudEdit.applyAll();          // (la pausa: en su sitio de la moto, si lo tiene)
      if (!v) { for (const k in held) held[k] = false; if (root) root.querySelectorAll('.down').forEach((e) => e.classList.remove('down')); Horn.off(); }
    },
    // lo de este fotograma (G.Moto.grab)
    read() {
      const o = Object.assign({}, held, { exit: exitQ });
      exitQ = false;
      return o;
    },
    speed(kmh) { if (speedEl) { const s = String(Math.round(kmh)); if (speedEl.textContent !== s) speedEl.textContent = s; } }
  };
  G.MotoHUD = MotoHUD;
})();
