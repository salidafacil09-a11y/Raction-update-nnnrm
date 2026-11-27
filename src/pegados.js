// Los mapas de antes, pegados en el mundo grande (2026-11): el pueblo de la costa (Oceanside, su puerto y el
// asentamiento de la playa, juntos en la costa del sureste), el faro (en la punta sur de la península) y los ocho
// descansos de Retorno, cada uno en su sitio (la granja en la llanura, la casa del pescador y la del lago en la orilla
// norte del lago, la ermita en el pinar, la gasolinera en la ruta del oeste, el apeadero en la vía del tren, el
// escondite en la costa de la marisma y el refugio en el bosque).
//   · Lo hecho a mano (casas, muros, muebles, coches, contenedores, calles y aceras) lo arma el mundo de baldosas, como
//     en su mapa (MAPS.mundo.build → prims). Los mapas no se giran: el mar de los de la costa queda al sur, como en el
//     mapa original, y cada uno va donde la costa del mundo mira al sur. Van alineados a los trozos de 32 m (ningún
//     edificio cruza un borde de trozo).
//   · El suelo de hierba, tierra y arena lo dibuja el terreno del mundo (G.TerraView), con la altura exacta del mapa
//     (de cerca, un vértice por metro): así no hay costura entre el mapa y el campo. Alrededor, en una franja ancha
//     (150 a 200 m), el relieve del mapa se va fundiendo con el del mundo (ver G.Terra.heightAt): la costa, la arena,
//     las lomas.
//   · Los árboles de láminas del mapa pasan a ser los del mundo abierto (G.TerraTrees: árboles, pinos y matas en 3D);
//     las palmeras se quedan (las mismas, instanciadas, y también por las playas del mundo).
//   · Banderas, fuegos, carteles pintados, el muelle, el faro y su luz, la grúa del andén, la campana de la ermita: aquí.
//   · De lejos (donde el mundo de baldosas no arma nada), una silueta sencilla de cada casa, cada muro y la torre del faro.
(function () {
  'use strict';
  const G = window.Game = window.Game || {};
  const smoother = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * t * (t * (t * 6 - 15) + 10); };
  // los sitios: dónde va la esquina (0, 0) del mapa (x, z, múltiplos de 32), a qué altura (y: la del agua del mapa
  // sobre la del mundo; 'auto': la media del terreno de ahí), qué parte del mapa se pega tal cual (core, en metros del
  // mapa), cuánto mide la franja de transición (B) y por dónde se entra (doors: [x, z, hacia fuera x, z])
  const SITES = [
    { id: 'oceanside', x: 1728, z: 1248, y: 0, core: [0, 0, 80, 80], B: 200, name: 'Oceanside', sea: 73.2,
      doors: [[-2, 12.5, -1, 0], [82, 12.5, 1, 0], [-2, 35, -1, 0, 'stub'], [82, 35, 1, 0, 'stub']] },
    { id: 'puerto', x: 1856, z: 1280, y: 0, core: [0, 0, 64, 64], B: 200, name: 'El puerto de Oceanside', sea: 59.0, doors: [[32, -2, 0, -1]] },
    { id: 'playa', x: 1952, z: 1248, y: 0, core: [0, 0, 96, 96], B: 200, name: 'El asentamiento de la playa', sea: 89.6, doors: [[-2, 22, -1, 0]] },
    { id: 'faro', x: 960, z: 1888, y: 0, core: [0, 0, 64, 64], B: 180, name: 'El faro de Oceanside', sea: 62.5, doors: [[16, -2, 0, -1]] },
    { id: 'calma_pescador', x: 1152, z: 416, y: 5.86, core: [4, 4, 52, 56], B: 150, name: 'La casa del pescador', sea: 46.0, doors: [[12.6, 2, 0, -1]] },
    { id: 'calma_lago', x: 1408, z: 448, y: 5.86, core: [4, 4, 52, 56], B: 150, name: 'La caseta del lago', sea: 45.5, doors: [[28, 2, 0, -1]] },
    { id: 'calma_escondite', x: 640, z: 1152, y: 0, core: [4, 4, 52, 56], B: 160, name: 'El escondite de la costa', sea: 46.0, doors: [[14.6, 2, 0, -1]] },
    { id: 'calma_estacion', x: 1568, z: 1088, y: 'auto', core: [4, 4, 52, 52], B: 160, name: 'El apeadero de Valdecina', doors: [[54, 23.4, 1, 0]], rail: 27.0 },
    { id: 'calma_gasolinera', x: 800, z: 832, y: 'auto', core: [4, 4, 52, 52], B: 150, name: 'La gasolinera', doors: [[-2, 36, -1, 0], [58, 36, 1, 0]], road: 36 },
    { id: 'calma_granja', x: 608, z: 1600, y: 'auto', core: [4, 4, 52, 52], B: 160, name: 'La granja del manzano', doors: [[28, 54, 0, 1]] },
    { id: 'calma_ermita', x: 448, z: 384, y: 'auto', core: [4, 4, 52, 52], B: 160, name: 'La ermita', doors: [[28, 54, 0, 1]] },
    { id: 'calma_refugio', x: 2048, z: 576, y: 'auto', core: [4, 4, 52, 52], B: 150, name: 'El refugio del bosque', doors: [[30, 2, 0, -1]] },
    // los que faltaban (2026-11): Valdecina, el pueblo grande al este del lago (maps.js PUEBLO), y dentro de él, en
    // sus huecos, la comisaría, el supermercado y el salón recreativo (nested: van antes que el pueblo y mandan en su
    // suelo; su altura, la del pueblo); la Red del Capitolio en la meseta del páramo; la terminal de carga junto a
    // la vía, al sur del pueblo; el aserradero en el pinar del norte; y la garita del depósito en la esquina suroeste
    // de la ciudad
    { id: 'comisaria', x: 1760, z: 704, y: 'pueblo', core: [0, 0, 64, 64], B: 40, name: 'La comisaría de Valdecina', doors: [], nested: true, flat: true },
    { id: 'super', x: 1696, z: 768, y: 'pueblo', core: [0, 0, 64, 64], B: 40, name: 'El supermercado de Valdecina', doors: [], nested: true, flat: true, noSnow: true },
    { id: 'arcade', x: 1824, z: 768, y: 'pueblo', core: [0, 0, 56, 56], B: 40, name: 'El salón recreativo', doors: [], nested: true, flat: true },
    { id: 'pueblo', x: 1600, z: 608, y: 'auto', core: [0, 0, 320, 320], B: 170, name: 'Valdecina', town: true, flat: true,
      doors: [[-2, 224, -1, 0], [322, 224, 1, 0], [160, -2, 0, -1], [160, 322, 0, 1], [322, 96, 1, 0], [96, 322, 0, 1]] },
    { id: 'capitolio', x: 2016, z: 1024, y: 'auto', core: [0, 0, 96, 96], B: 170, name: 'La Red del Capitolio', doors: [[48, 98, 0, 1]] },
    { id: 'terminal', x: 1760, z: 992, y: 'auto', core: [0, 0, 64, 64], B: 150, name: 'La terminal de carga', doors: [[66, 21.5, 1, 0], [-2, 21.5, -1, 0]] },
    { id: 'aserradero', x: 1568, z: 320, y: 'auto', core: [0, 0, 64, 64], B: 150, name: 'El aserradero Pino Alto', doors: [[32.5, 66, 0, 1]] },
    { id: 'sv_garita', x: 960, z: 1056, y: 'auto', core: [0, 0, 96, 96], B: 160, name: 'La garita del depósito', doors: [[-2, 28, -1, 0], [53, 98, 0, 1]] }
  ];
  const PLATEAU = 8;                  // (alrededor del mapa, una franja con su misma altura: de ahí en fuera, la mezcla)
  // los códigos del suelo de cada metro (para el color del terreno y para saber qué dibuja el mundo de baldosas)
  const PG = { NONE: 0, GRASS: 1, DIRT: 2, SAND: 3, ROAD: 4, PAVE: 5, CONC: 6, WOOD: 7, FLOOR: 8 };
  let ready = false, grid = null;
  const GC = 64;                      // (la rejilla de búsqueda: qué sitios tocan cada cuadro de 64 m)
  let GX0 = -512, GZ0 = -512, GNX = 0, GNZ = 0;

  // ---------------- preparar (antes de generar el terreno) ----------------
  function prepare(rawH) {
    if (ready) return;
    const W = G.World, F = W && W.F;
    if (!G.Maps || !G.Maps.get || !F) return;
    const out = [], later = [];
    // (los de dentro de otro, después de él: su altura es la suya)
    const defs = SITES.filter((d) => typeof d.y !== 'string' || d.y === 'auto').concat(SITES.filter((d) => typeof d.y === 'string' && d.y !== 'auto'));
    for (const def of defs) {
      const m = G.Maps.get(def.id);
      if (!m) continue;
      const s = Object.assign({}, def, { m, P: null });
      if (typeof s.y === 'string' && s.y !== 'auto') { const host = out.find((q) => q.id === s.y); s.y = host ? host.y : 'auto'; }
      const mhF = m.height ? (lx, lz) => m.height(lx, lz) : () => 0;
      const c = s.core, cw = c[2] - c[0], ch = c[3] - c[1];
      // la altura: la del mapa (más honda pasado su mar: si no, el agua queda a ras de la arena)
      const sea = s.sea;
      s.mh = (lx, lz) => {
        let h = mhF(lx, lz);
        if (sea != null && lz > sea - 1) h = Math.min(h, 0.12 - (lz - (sea - 1)) * 0.07);
        return h;
      };
      if (s.y === 'auto') {
        // (la media del terreno del mundo debajo, quitando lo que sobresale)
        const hs = [];
        for (let z = c[1]; z <= c[3]; z += 8) for (let x = c[0]; x <= c[2]; x += 8) hs.push(rawH(s.x + x, s.z + z) - s.mh(x, z));
        hs.sort((a, b) => a - b);
        s.y = hs[Math.floor(hs.length * 0.5)];
      }
      s.h = (lx, lz) => s.y + s.mh(lx, lz);
      // las primitivas del mapa (tal cual las arma)
      const P = G.Maps.source(def.id);
      s.P = P;
      // el suelo de cada metro del núcleo
      const gr = new Uint8Array(cw * ch);
      const sandDirt = !!m.sandDirt, sandFrom = sea != null ? sea - 34 : 1e9;
      for (const [x0, z0, x1, z1, g] of P.ground) {
        if (s.nested && (g === F.GRASS || g === F.DIRT)) continue;           // (dentro de otro: la hierba y la tierra, las suyas)
        for (let z = Math.max(z0, c[1]); z < Math.min(z1, c[3]); z++) for (let x = Math.max(x0, c[0]); x < Math.min(x1, c[2]); x++) {
          let code;
          if (g === F.GRASS) code = PG.GRASS;
          else if (g === F.DIRT) code = sandDirt && z >= sandFrom ? PG.SAND : PG.DIRT;
          else if (g === F.ROAD) code = PG.ROAD;
          else if (g === F.SIDEWALK) code = PG.PAVE;
          else if (g === F.CONCRETE) code = PG.CONC;
          else if (g === F.WOOD) code = PG.WOOD;
          else code = PG.FLOOR;
          gr[(z - c[1]) * cw + (x - c[0])] = code;
        }
      }
      // las casas (con su planta: el suelo de dentro)
      s.blds = [];
      for (const b of P.blds) {
        const d = (G.Buildings && G.Buildings.DEFS || []).find((q) => q.id === b.id) || {};
        const w = b.w || d.w || 8, h = b.h || d.h || 8;
        // (los colores, de su «post»: pintarla en falso para leerlos)
        const bb = {};
        try { if (b.post) b.post({ eN: new Uint8Array(4), eW: new Uint8Array(4), bld: new Uint8Array(4), rm: new Uint8Array(4) }, bb, () => 0, W.E); } catch (e) { /* (los que miran más cosas: sin color) */ }
        s.blds.push({ x0: b.ox, z0: b.oz, x1: b.ox + w, z1: b.oz + h, floors: d.floors || 1, roof: d.roof || 'flat', wall: bb.siding || 0xb8b0a0, roofCol: bb.roofColor || 0x5a5048 });
        for (let z = Math.max(b.oz, c[1]); z < Math.min(b.oz + h, c[3]); z++) for (let x = Math.max(b.ox, c[0]); x < Math.min(b.ox + w, c[2]); x++) gr[(z - c[1]) * cw + (x - c[0])] = PG.FLOOR;
      }
      // (las casas cerradas de los pueblos: también se ven de lejos)
      for (const f of P.furn) {
        if (f.type !== 'casa_ext') continue;
        s.blds.push({ x0: f.x0, z0: f.z0, x1: f.x1, z1: f.z1, floors: f.floors || 1, roof: 'gable', wall: f.col || 0xb8b0a0, roofCol: f.roof || 0x5a5048 });
      }
      s.gr = gr; s.cw = cw; s.ch = ch;
      s.code = (lx, lz) => {
        const ix = Math.floor(lx) - c[0], iz = Math.floor(lz) - c[1];
        return ix < 0 || iz < 0 || ix >= cw || iz >= ch ? 0 : gr[iz * cw + ix];
      };
      // la arena del mapa (para la orilla de alrededor): la de la playa
      s.sandAt = (lx, lz) => (s.code(Math.min(c[2] - 0.5, Math.max(c[0], lx)), Math.min(c[3] - 0.5, Math.max(c[1], lz))) === PG.SAND ? 1 : 0);
      // la caja de lo que toca (con su franja)
      s.box = [s.x + c[0] - s.B, s.z + c[1] - s.B, s.x + c[2] + s.B, s.z + c[3] + s.B];
      (s.nested ? later : out).push(s);
    }
    // (los de dentro, delante en las listas: mandan en su suelo y en su nombre)
    out.unshift(...later);
    // la rejilla de búsqueda
    GNX = Math.ceil(3600 / GC); GNZ = Math.ceil(3100 / GC);
    grid = new Array(GNX * GNZ).fill(null);
    out.forEach((s) => {
      for (let j = Math.floor((s.box[1] - GZ0) / GC); j <= Math.floor((s.box[3] - GZ0) / GC); j++) for (let i = Math.floor((s.box[0] - GX0) / GC); i <= Math.floor((s.box[2] - GX0) / GC); i++) {
        if (i < 0 || j < 0 || i >= GNX || j >= GNZ) continue;
        const k = j * GNX + i;
        (grid[k] || (grid[k] = [])).push(s);
      }
    });
    Peg.sites = out;
    ready = true;
  }
  const around = (x, z) => {
    if (!grid) return null;
    const i = Math.floor((x - GX0) / GC), j = Math.floor((z - GZ0) / GC);
    return i < 0 || j < 0 || i >= GNX || j >= GNZ ? null : grid[j * GNX + i];
  };
  // distancia de (x, z) al núcleo de un sitio (0 dentro) y el punto más cercano del núcleo, en metros del mapa
  // (fuera del núcleo, el punto del borde se corre un poco a lo largo del borde, más cuanto más lejos: así la costa
  // y las lomas que siguen al mapa ondulan, no salen rectas)
  const _cp = { d: 0, lx: 0, lz: 0, cx: 0, cz: 0 };
  const wig = (a, b) => Math.sin(a * 0.041 + b * 0.013) * 0.6 + Math.sin(a * 0.093 - b * 0.031 + 1.7) * 0.4;
  function coreDist(s, x, z) {
    const c = s.core, lx = x - s.x, lz = z - s.z;
    let cx = Math.max(c[0], Math.min(c[2], lx)), cz = Math.max(c[1], Math.min(c[3], lz));
    const d = Math.hypot(lx - cx, lz - cz);
    if (d > 6) {
      const k = Math.min(1, (d - 6) / 70) * 16;
      if (lx < c[0] || lx > c[2]) cz = Math.max(c[1], Math.min(c[3], cz + wig(z, x) * k));
      if (lz < c[1] || lz > c[3]) cx = Math.max(c[0], Math.min(c[2], cx + wig(x, z) * k));
    }
    _cp.lx = lx; _cp.lz = lz; _cp.cx = cx; _cp.cz = cz; _cp.d = d;
    return _cp;
  }

  // ---------------- las primitivas, en el mundo ----------------
  function prims(M) {
    if (!ready) return;
    const W = G.World, F = W.F, T = G.Furniture && G.Furniture.T;
    Peg.trees = []; Peg.palms = [];
    for (const s of Peg.sites) {
      const P = s.P, ox = s.x, oz = s.z, c = s.core, m = s.m;
      const inCore = (x, z, mg) => x >= c[0] - (mg || 0) && z >= c[1] - (mg || 0) && x <= c[2] + (mg || 0) && z <= c[3] + (mg || 0);
      for (const [x0, z0, x1, z1, g] of P.ground) { if (s.nested && (g === F.GRASS || g === F.DIRT)) continue; M.P.ground.push([x0 + ox, z0 + oz, x1 + ox, z1 + oz, g]); }
      for (const [o, x, z, e] of P.edges) if (inCore(x, z, 1)) M.P.edges.push([o, x + ox, z + oz, e]);
      for (const b of P.blds) {
        const post = b.post;
        M.P.blds.push({ id: b.id, ox: b.ox + ox, oz: b.oz + oz, w: b.w, h: b.h, front: b.front, escape2: !!m.escape2,
          // (lo que el mapa toca a mano va en sus coordenadas: se corren)
          post: post ? (cc, bb, li, E) => post(cc, bb, (x, z) => li(x + ox, z + oz), E) : null });
      }
      for (const f of P.furn) {
        const cx = (f.x0 + f.x1) / 2, cz = (f.z0 + f.z1) / 2;
        if (!inCore(cx, cz, 2)) continue;
        if (s.noSnow && (f.type === 'nieve' || f.type === 'monton_nieve')) continue;
        if (f.type === 'palmera') { Peg.palms.push({ x: cx + ox, z: cz + oz, seed: Math.round(cx * 31 + cz * 17 + ox) }); continue; }
        M.P.furn.push(Object.assign({}, f, { x0: f.x0 + ox, x1: f.x1 + ox, z0: f.z0 + oz, z1: f.z1 + oz }));
      }
      for (const k of P.conts) M.P.conts.push(Object.assign({}, k, { x: k.x + ox, z: k.z + oz }));
      for (const [x, z, o] of P.obj) {
        if (!inCore(x + 0.5, z + 0.5)) continue;
        if (o === 3) { M.P.obj.push([x + ox, z + oz, o]); continue; }               // (las farolas, tal cual)
        // (los árboles de láminas: los del mundo abierto; las matas, matas)
        Peg.trees.push({ x: x + ox + 0.5, z: z + oz + 0.5, o, site: s });
      }
      // (la hierba alta de láminas: no)
    }
    Peg.ptrees = true;
  }

  // ---------------- el decorado: banderas, fuego, carteles, el muelle, el faro y lo de los descansos ----------------
  let scene = null, decoG = [], anims = [], proxies = [], beamsLH = [];
  function decor(s) {
    const g = new THREE.Group(), m = s.m, ox = s.x, oz = s.z, parts = G.Maps.parts, Tr = G.Terra;
    g.name = 'pegado_' + s.id;
    const ground = (x, z) => Tr.ground(x, z);
    const near = [];                       // (lo que se anima: solo cerca)
    // banderas en sus mástiles
    if (m.flags && m.flags.length) {
      const tex = parts.scorpTex(256, 160, m.flagFade);
      const poleM = new THREE.MeshLambertMaterial({ color: 0x4a4440 }), flM = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide });
      for (const [lx, lz, face, off, half] of m.flags) {
        const x = lx + ox, z = lz + oz, gy = ground(x, z) + (off || 0) - (half ? 1.3 : 0);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 4.6, 6), poleM);
        pole.position.set(x, gy + 2.3 + (half ? 1.3 : 0), z); pole.castShadow = true; g.add(pole);
        const fg = new THREE.PlaneGeometry(1.7, 1.06, 12, 4); fg.translate(0.85, 0, 0);
        const fl = new THREE.Mesh(fg, flM);
        fl.position.set(x, gy + 3.95, z); fl.rotation.y = (face || 0) * 0.9 + 0.5; fl.castShadow = true; g.add(fl);
        const fb = Float32Array.from(fg.attributes.position.array), ph = Math.random() * 6;
        near.push((t) => {
          const P = fg.attributes.position;
          for (let i = 0; i < P.count; i++) { const u = fb[i * 3]; P.array[i * 3 + 2] = Math.sin(u * 3.2 - t * 4.2 + ph) * 0.13 * u; P.array[i * 3 + 1] = fb[i * 3 + 1] - u * u * 0.06; }
          P.needsUpdate = true; fg.computeVertexNormals();
        });
      }
    }
    // estandartes de la fachada del museo
    if (m.banners && m.banners.length) {
      const btex = parts.scorpTex(128, 256), bm = new THREE.MeshLambertMaterial({ map: btex }), rm = new THREE.MeshLambertMaterial({ color: 0x3a3430 });
      for (const [lx, lz] of m.banners) {
        const x = lx + ox, z = lz + oz;
        const b = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3.0, 2, 6), bm);
        b.position.set(x, ground(x, z + 1) + 3.1, z + 0.02); g.add(b);
        const rod = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 0.06), rm);
        rod.position.set(x, b.position.y + 1.53, z + 0.05); g.add(rod);
      }
    }
    // el fuego (sin luz: es de día; las llamas y el humo)
    if (m.fires && m.fires.length) {
      const smokeT = parts.softTex(120, 112, 104);
      const flameMat = (c) => { const mm = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }); mm.toneMapped = false; return mm; };
      const fm1 = flameMat(0xffb040), fm2 = flameMat(0xff6a1a);
      for (let [lx, lz, big] of m.fires) {
        const low = big === 2; big = big === 1;
        const x = lx + ox, z = lz + oz, gy = ground(x, z) + (big ? 0.12 : (low ? 0.06 : 0.98));
        const fg = new THREE.Group(); fg.position.set(x, gy, z); g.add(fg);
        const cones = [];
        for (let k = 0; k < (big ? 5 : 3); k++) {
          const cc = new THREE.Mesh(new THREE.ConeGeometry(big ? 0.22 : 0.15, big ? 0.9 : 0.55, 6), k % 2 ? fm1 : fm2);
          cc.position.set((Math.random() - 0.5) * (big ? 0.35 : 0.2), (big ? 0.4 : 0.25), (Math.random() - 0.5) * (big ? 0.35 : 0.2));
          fg.add(cc); cones.push({ c: cc, ph: Math.random() * 9 });
        }
        const puffs = [];
        for (let k = 0; k < 6; k++) {
          const sm = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeT, transparent: true, depthWrite: false, opacity: 0 }));
          g.add(sm); puffs.push({ sm, t: k / 6 });
        }
        near.push((t, dt) => {
          for (const q of cones) { const sc = 0.75 + 0.35 * Math.sin(t * 9 + q.ph) * Math.sin(t * 5.3 + q.ph * 2); q.c.scale.set(1, sc, 1); }
          for (const p of puffs) {
            p.t += (dt || 0.016) * 0.18; if (p.t > 1) p.t -= 1;
            p.sm.position.set(x + Math.sin(p.t * 5 + t * 0.3) * 0.3 + p.t * 0.8, gy + 0.8 + p.t * 4.5, z + p.t * 0.4);
            const sc = 0.5 + p.t * 2.2; p.sm.scale.set(sc, sc, 1);
            p.sm.material.opacity = 0.35 * Math.sin(Math.PI * p.t);
          }
        });
      }
    }
    // pintadas y tablones escritos
    for (const md0 of m.murals || []) {
      const md = Object.assign({}, md0, { x: md0.x + ox, z: md0.z + oz, at: md0.at ? [md0.at[0] + ox, md0.at[1] + oz] : null });
      const mat = new THREE.MeshLambertMaterial({ map: parts.muralTex(md0), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(md.w, md.h), mat);
      pl.position.set(md.x, (md.at ? ground(md.at[0], md.at[1]) : ground(md.x, md.z)) + md.y, md.z); pl.rotation.y = md.ry || 0;
      pl.renderOrder = 2; g.add(pl);
    }
    // el muelle largo (Oceanside y el puerto)
    if (m.dome && parts.domeMesh) {
      const dm = Object.assign({}, m, { dome: Object.assign({}, m.dome, { x: m.dome.x + ox, z: m.dome.z + oz }),
        portico: m.portico ? Object.assign({}, m.portico, { x0: m.portico.x0 + ox, x1: m.portico.x1 + ox, z: m.portico.z + oz }) : null });
      g.add(parts.domeMesh(dm, ground));
    }
    if (m.pier) g.add(parts.pierMesh(Object.assign({}, m.pier, { x: m.pier.x + ox, z0: m.pier.z0 + oz, z1: m.pier.z1 + oz }), ground));
    // la luz del faro: la linterna encendida y dos haces que giran (se ven desde lejos)
    if (m.lighthouse) {
      const L = m.lighthouse, x = L.x + ox, z = L.z + oz, ly = ground(x, z) + L.y;
      const lm = new THREE.MeshBasicMaterial({ color: 0xfff2c8 }); lm.toneMapped = false;
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 1.7, 12), lm); lamp.position.set(x, ly, z); g.add(lamp);
      const gcv = document.createElement('canvas'); gcv.width = 4; gcv.height = 128;
      const gx = gcv.getContext('2d');
      if (gx) {
        const gg = gx.createLinearGradient(0, 0, 0, 128);
        gg.addColorStop(0, 'rgba(255,242,205,0.95)'); gg.addColorStop(0.35, 'rgba(255,242,205,0.35)'); gg.addColorStop(1, 'rgba(255,242,205,0)');
        gx.fillStyle = gg; gx.fillRect(0, 0, 4, 128);
      }
      const gt = new THREE.CanvasTexture(gcv);
      const beams = new THREE.Group(); beams.position.set(x, ly, z);
      for (const s2 of [0, Math.PI]) {
        const bg = new THREE.ConeGeometry(3.4, 46, 12, 1, true); bg.translate(0, -23, 0); bg.rotateZ(Math.PI / 2);
        const bm = new THREE.MeshBasicMaterial({ map: gt, color: 0xffffff, transparent: true, opacity: 0.12, fog: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }); bm.toneMapped = false;
        const beam = new THREE.Mesh(bg, bm); beam.rotation.y = s2; beam.renderOrder = 3; beams.add(beam);
      }
      g.add(beams);
      beamsLH.push(beams);
    }
    // lo de los descansos: el muelle de tablas, la espadaña, la grúa de agua y el reloj del andén
    const dk = m.calm && m.calm.deco;
    if (dk && dk.length) {
      const M = new G.Mesher();
      for (const D of dk) {
        if (D.kind === 'dock') {
          const x = D.x + ox, z0 = D.z0 + oz, L = D.z1 - D.z0, y = s.y + D.y, wd = 0x7a6650, dkc = 0x4e4234;
          for (let zz = 0; zz <= L; zz += 2.4) for (const s2 of [-1, 1]) M.cyl(x + s2 * 1.05, y - 1.4 - D.y / 2, z0 + zz, 0.13, 0.12, 2.8 + D.y, dkc, 7);
          for (const s2 of [-0.6, 0.6]) M.box(x + s2, y - 0.18, z0 + L / 2, 0.16, 0.2, L, dkc);
          for (let zz = 0.2; zz < L; zz += 0.48) M.box(x, y, z0 + zz, 2.4, 0.07, 0.42, G.Util.shade(wd, 0.86 + ((zz * 7.3) % 1) * 0.28));
          for (let zz = 2; zz < L; zz += 4.8) M.box(x + 1.1, y + 0.2, z0 + zz, 0.14, 0.3, 0.14, dkc);
        } else if (D.kind === 'bell') {
          const x = D.x + ox, z = D.z + oz, y = ground(x, z), ry = D.ry || 0, cs = Math.cos(ry), sn = Math.sin(ry);
          const B = (lx, ly, lz, w, h, d, col) => M.box(x + lx * cs + lz * sn, y + ly, z - lx * sn + lz * cs, w, h, d, col, ry);
          B(0, D.h / 2, 0, 1.6, D.h, 0.36, 0xece6da); B(0, D.h + 0.5, 0, 1.2, 1.0, 0.36, 0xece6da); B(0, D.h + 1.1, 0, 0.5, 0.2, 0.36, 0xe2dccf);
          B(0, D.h + 0.45, 0, 0.62, 0.72, 0.4, 0x2a2622);
          M.cyl(x, y + D.h + 0.42, z, 0.12, 0.24, 0.42, 0x8a6a2a, 10);
          B(0, D.h + 1.4, 0, 0.05, 0.5, 0.05, 0x3a3632); B(0, D.h + 1.5, 0, 0.3, 0.05, 0.05, 0x3a3632);
        } else if (D.kind === 'crane') {
          const x = D.x + ox, z = D.z + oz, y = ground(x, z), ry = D.ry || 0, cs = Math.cos(ry), sn = Math.sin(ry);
          const P = (lx, lz) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs];
          M.cyl(x, y + 1.6, z, 0.16, 0.2, 3.2, 0x3a4a44, 10); M.cyl(x, y + 0.12, z, 0.36, 0.4, 0.24, 0x2e3a36, 10);
          let q = P(0, 1.2); M.box(q[0], y + 3.15, q[1], 0.18, 0.18, 2.6, 0x3a4a44, ry);
          q = P(0, 2.4); M.cyl(q[0], y + 2.85, q[1], 0.1, 0.12, 0.5, 0x3a4a44, 8);
          M.box(x, y + 3.3, z, 0.3, 0.16, 0.3, 0x2e3a36, ry);
          Peg.blockers.push([x, z, 0.45]);
        } else if (D.kind === 'clock') {
          const x = D.x + ox, z = D.z + oz, y = ground(x, z);
          M.cyl(x, y + 1.4, z, 0.06, 0.06, 2.8, 0x3a3632, 6); M.cyl(x, y + 2.95, z, 0.36, 0.36, 0.14, 0x2a2a28, 16, undefined, Math.PI / 2, 0, 0);
        }
      }
      if (M.count) { const mesh = new THREE.Mesh(M.build(), new THREE.MeshLambertMaterial({ vertexColors: true })); mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh); }
    }
    return { g, near };
  }
  // la silueta de lejos: cada casa (una caja con su tejado), los muros, los contenedores y las cosas grandes
  // (la torre del faro); una malla por trozo de 32 m, que se ve mientras ese trozo no esté armado
  function proxy(s) {
    const per = new Map(), W = G.World, E = W.E, ox = s.x, oz = s.z, Tr = G.Terra;
    const at = (x, z) => { const k = Math.floor(x / 32) * 8192 + Math.floor(z / 32); let q = per.get(k); if (!q) per.set(k, q = { M: new G.Mesher(), cx: Math.floor(x / 32), cz: Math.floor(z / 32) }); return q.M; };
    const lowest = (x0, z0, x1, z1) => Math.min(Tr.ground(x0, z0), Tr.ground(x1, z0), Tr.ground(x0, z1), Tr.ground(x1, z1), Tr.ground((x0 + x1) / 2, (z0 + z1) / 2));
    for (const b of s.blds) {
      const x0 = b.x0 + ox, z0 = b.z0 + oz, x1 = b.x1 + ox, z1 = b.z1 + oz, y0 = lowest(x0, z0, x1, z1) - 0.3, H = b.floors * 3.0 + 0.3;
      const M = at((x0 + x1) / 2, (z0 + z1) / 2), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      M.box(cx, y0 + H / 2, cz, x1 - x0, H, z1 - z0, b.wall);
      if (b.roof === 'gable') {
        // (el tejado a dos aguas, con sus dos hastiales)
        const along = (x1 - x0) >= (z1 - z0), rh = 1.6, y = y0 + H, rc = b.roofCol;
        if (along) {
          M.quad([x0, y, z0], [x1, y, z0], [x1, y + rh, cz], [x0, y + rh, cz], rc); M.quad([x0, y + rh, cz], [x1, y + rh, cz], [x1, y, z1], [x0, y, z1], rc);
          M.tri([x0, y, z0], [x0, y + rh, cz], [x0, y, z1], b.wall); M.tri([x1, y, z0], [x1, y, z1], [x1, y + rh, cz], b.wall);
        } else {
          M.quad([x0, y, z0], [cx, y + rh, z0], [cx, y + rh, z1], [x0, y, z1], rc); M.quad([cx, y + rh, z0], [x1, y, z0], [x1, y, z1], [cx, y + rh, z1], rc);
          M.tri([x0, y, z0], [x1, y, z0], [cx, y + rh, z0], b.wall); M.tri([x0, y, z1], [cx, y + rh, z1], [x1, y, z1], b.wall);
        }
      } else M.box(cx, y0 + H + 0.08, cz, x1 - x0 + 0.2, 0.16, z1 - z0 + 0.2, b.roofCol);
    }
    // los muros (de pared: las vallas no se ven de lejos), juntando los tramos seguidos
    const runs = new Map();
    for (const [o, x, z, e] of s.P.edges) {
      if (e !== E.WALL) continue;
      const k = o + ':' + (o === 'N' ? z : x);
      (runs.get(k) || runs.set(k, []).get(k)).push(o === 'N' ? x : z);
    }
    for (const [k, list] of runs) {
      list.sort((a, b) => a - b);
      const o = k[0], line = +k.slice(2);
      let a = list[0], prev = list[0];
      const flush = (a0, a1) => {
        const L = a1 + 1 - a0, mid = (a0 + a1 + 1) / 2;
        const x = o === 'N' ? mid + ox : line + ox, z = o === 'N' ? line + oz : mid + oz;
        const y0 = Tr.ground(x, z) - 0.2, H = 2.6;
        at(x, z).box(x, y0 + H / 2, z, o === 'N' ? L : 0.25, H, o === 'N' ? 0.25 : L, s.m.wallCol || 0x9a9484);
      };
      for (let i = 1; i <= list.length; i++) {
        if (i < list.length && list[i] === prev + 1) { prev = list[i]; continue; }
        flush(a, prev);
        if (i < list.length) { a = prev = list[i]; }
      }
    }
    for (const k of s.P.conts) {
      const x0 = k.x + ox, z0 = k.z + oz, x = x0 + k.w / 2, z = z0 + k.d / 2, y0 = Tr.ground(x, z) - 0.1, H = k.levels * 2.6;
      at(x, z).box(x, y0 + H / 2, z, k.w - 0.1, H, k.d - 0.1, (k.cols && k.cols[0]) || 0x6a5a4a);
    }
    // lo grande (la torre del faro, la marquesina de la gasolinera, el pesquero varado, los camiones): de verdad
    const BIG = { faro: 1, marquesina: 1, barco: 1, camion: 1 };
    for (const f of s.P.furn) {
      if (!BIG[f.type]) continue;
      const fc = [(f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2], c = s.core;
      if (fc[0] < c[0] || fc[1] < c[1] || fc[0] > c[2] || fc[1] > c[3]) continue;
      const ff = Object.assign({}, f, { x0: f.x0 + ox, x1: f.x1 + ox, z0: f.z0 + oz, z1: f.z1 + oz, seed: 7 });
      ff.y = Tr.ground((ff.x0 + ff.x1) / 2, (ff.z0 + ff.z1) / 2);
      try { G.Furniture.draw(at((ff.x0 + ff.x1) / 2, (ff.z0 + ff.z1) / 2), ff); } catch (e) { /* nada */ }
    }
    const mat = Peg._pmat || (Peg._pmat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    const out = [];
    for (const q of per.values()) {
      if (!q.M.count) continue;
      const mesh = new THREE.Mesh(q.M.build(), mat);
      mesh.castShadow = false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.visible = false;
      mesh.geometry.computeBoundingSphere();
      out.push({ mesh, cx: q.cx, cz: q.cz });
    }
    return out;
  }

  const Peg = {
    PG, sites: [], trees: [], palms: [], blockers: [],
    get ready() { return ready; },
    prepare,
    prims,
    // los sitios cuya franja toca (x, z) (o null)
    around,
    coreDist,
    // ¿dentro del núcleo de algún sitio, o a menos de mg m? (el sitio, o null)
    near(x, z, mg) {
      const L = around(x, z);
      if (!L) return null;
      for (const s of L) if (coreDist(s, x, z).d <= (mg || 0)) return s;
      return null;
    },
    // ¿dentro del núcleo de algún sitio? (el sitio, o null)
    inside(x, z) {
      const L = around(x, z);
      if (!L) return null;
      for (const s of L) { const lx = x - s.x, lz = z - s.z, c = s.core; if (lx >= c[0] && lz >= c[1] && lx <= c[2] && lz <= c[3]) return s; }
      return null;
    },
    // la altura exacta del mapa (en el núcleo y su meseta de PLATEAU m) o null
    exact(x, z) {
      const L = around(x, z);
      if (!L) return null;
      for (const s of L) { const q = coreDist(s, x, z); if (q.d <= PLATEAU) return s.h(q.cx, q.cz); }
      return null;
    },
    PLATEAU,
    // el código del suelo del mapa en (x, z) (0 fuera de los núcleos)
    groundAt(x, z) {
      const L = around(x, z);
      if (!L) return 0;
      let best = 0;
      for (const s of L) { const lx = x - s.x, lz = z - s.z, c = s.core; if (lx >= c[0] && lz >= c[1] && lx < c[2] && lz < c[3]) best = Math.max(best, s.code(lx, lz)); }
      return best;
    },
    // ¿hace falta detalle fino del terreno en este cuadro? (toca algún núcleo)
    fineBox(x0, z0, S) {
      for (const s of Peg.sites) {
        if (s.flat) continue;                    // (los llanos, como Valdecina: con el detalle de siempre basta)
        const c = s.core, m = PLATEAU + 4;
        if (x0 < s.x + c[2] + m && x0 + S > s.x + c[0] - m && z0 < s.z + c[3] + m && z0 + S > s.z + c[1] - m) return true;
      }
      return false;
    },
    // ¿el trozo de 32 m (cx, cz) toca un sitio? (entonces el mundo de baldosas dibuja su suelo hecho a mano)
    chunkHas(cx, cz) {
      if (!ready) return false;
      const x0 = cx * 32, z0 = cz * 32;
      for (const s of Peg.sites) { const c = s.core; if (x0 < s.x + c[2] && x0 + 32 > s.x + c[0] && z0 < s.z + c[3] && z0 + 32 > s.z + c[1]) return true; }
      return false;
    },
    // en esos trozos, lo que NO va en baldosas: la hierba y la tierra (fuera de la ciudad)
    skipGround(g, x, z) {
      const W = G.World, F = W.F;
      if (g !== F.GRASS && g !== F.DIRT) return false;
      const T = G.Terra;
      return !(T && T.cityDist && T.cityDist(x + 0.5, z + 0.5) <= 0);
    },
    // el nombre del sitio en el que estás (o null)
    zoneAt(x, z) {
      const L = around(x, z);
      if (!L) return null;
      let best = null, ba = Infinity;
      for (const s of L) { if (coreDist(s, x, z).d > 14) continue; const a = (s.core[2] - s.core[0]) * (s.core[3] - s.core[1]); if (a < ba) { ba = a; best = s; } }
      return best ? best.name : null;
    },
    // el sitio (el más chico) en el que está (x, z), con un margen
    siteAt(x, z, mg) {
      const L = around(x, z);
      if (!L) return null;
      let best = null, ba = Infinity;
      for (const s of L) { if (coreDist(s, x, z).d > (mg || 0)) continue; const a = (s.core[2] - s.core[0]) * (s.core[3] - s.core[1]); if (a < ba) { ba = a; best = s; } }
      return best;
    },
    byId: (id) => (Peg.sites || []).find((s) => s.id === id) || null,
    // ¿choca con algo del decorado? (la grúa del andén)
    hit(x, z, r) {
      for (const b of Peg.blockers) { const e = b[2] + (r || 0.3); if (Math.abs(b[0] - x) < e && Math.abs(b[1] - z) < e && (b[0] - x) ** 2 + (b[1] - z) ** 2 < e * e) return true; }
      return false;
    },
    // montar lo que se ve (con el terreno ya generado)
    init(sc) {
      Peg.dispose();
      if (!ready) return;
      scene = sc; Peg.blockers = [];
      for (const s of Peg.sites) {
        try {
          const d = decor(s);
          scene.add(d.g);
          decoG.push({ g: d.g, s, near: d.near, cx: s.x + (s.core[0] + s.core[2]) / 2, cz: s.z + (s.core[1] + s.core[3]) / 2 });
        } catch (e) { if (window.console) console.error('pegados decor ' + s.id, e); }
        try {
          for (const q of proxy(s)) { scene.add(q.mesh); proxies.push(q); }
        } catch (e) { if (window.console) console.error('pegados silueta ' + s.id, e); }
      }
    },
    // cada fotograma: lo que se anima (cerca), las siluetas (donde no hay nada armado) y la luz del faro
    update(cam, dt) {
      if (!scene) return;
      Peg.t = (Peg.t || 0) + (dt || 0.016);
      const t = Peg.t, p = cam.position;
      for (const d of decoG) {
        // (lo que se mueve, solo cerca; se ve siempre: es poco, y la luz del faro se ve de lejos)
        const dd = Math.hypot(d.cx - p.x, d.cz - p.z);
        if (dd < 220) for (const f of d.near) f(t, dt);
      }
      for (const b of beamsLH) b.rotation.y = t * 0.7;
      const W = G.World;
      for (const q of proxies) q.mesh.visible = !(W && W.chunkShown && W.chunkShown(q.cx, q.cz));
    },
    dispose() {
      if (!scene) return;
      for (const d of decoG) { scene.remove(d.g); d.g.traverse((o) => { if (o.isMesh || o.isSprite) { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } } }); }
      for (const q of proxies) { scene.remove(q.mesh); q.mesh.geometry.dispose(); }
      decoG = []; proxies = []; beamsLH = []; scene = null;
    }
  };
  G.Pegados = Peg;
})();
