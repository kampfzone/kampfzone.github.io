'use strict';
/* ======================= Echte Läden: begehbar + ausraubbar (Karten Veitsbronn, Kreppendorf, Sonnenhof) =======================
   Nur Läden, die es wirklich gibt (js/laeden-data.js, aus OpenStreetMap; Haus + Straßenseite aus tools/laeden_bau.py).
   Wird nach core.js und VOR map-kreppendorf.js/map.js geladen. Die Kartendateien selbst bleiben unverändert:
   - Boden:     krepH() liefert im Laden eine ebene Bodenhöhe, vor der Tür läuft sie ins Gelände aus.
   - Kollision: buildRealShops() (aus map.js) schneidet den Raum aus den Haus-Kisten und setzt Wände/Theke/Regale.
   - Bild:      ein kleiner Shader-Zusatz lässt Hauswand und Gelände im Laden weg (nur die nächsten 8 Läden), der Raum selbst
                wird erst gebaut, wenn man in der Nähe ist, und weiter weg wieder weggeräumt.
   Laden-Koordinaten: u = seitlich, v = nach draußen (0 = Hausfront, -d = Rückwand), y ab Ladenboden. */
(function () {
  const RAW = window.krepH && window.LAEDEN && window.LAEDEN[MAP_ID]; if (!RAW) return;
  const DOOR = { auto: 3.4, markt: 2.4 }, N = 8, APRON = 1.8;
  const H0 = window.krepH;
  const SHOPS = window.REAL_SHOPS = RAW.filter(q => !window.veitsActive || window.veitsActive(q[2], q[3])).map(([name, kind, x, z, a, w, d, h]) => {
    const s = { name: name.split(' - ')[0].slice(0, 34), kind, x, z, a, w, d, h, c: Math.cos(a), s: Math.sin(a) };
    s.P = (u, v) => [x + s.c * u + s.s * v, z - s.s * u + s.c * v];
    s.L = (px, pz) => { const dx = px - x, dz = pz - z; return [dx * s.c - dz * s.s, dx * s.s + dz * s.c]; };
    s.Y = H0(...s.P(0, 0.8)) + 0.03;
    s.dw = Math.min(DOOR[kind] || 1.8, w * 0.42); s.du = Math.min(w * 0.15, w / 2 - s.dw / 2 - 0.4);   // Türbreite, Türmitte
    s.cu = -w / 2 + 1.9; s.cl = Math.min(3.2, d * 0.4); s.cv = -Math.min(d * 0.45, 4.2);   // Theke
    s.reach = Math.hypot(w / 2, d) + 3;
    return s;
  });
  /* --- Boden --- */
  const CELL = 32, NEAR = new Map(), key = (i, j) => i * 65536 + j;
  for (const s of SHOPS) for (let i = Math.floor((s.x - s.reach) / CELL); i <= Math.floor((s.x + s.reach) / CELL); i++)
    for (let j = Math.floor((s.z - s.reach) / CELL); j <= Math.floor((s.z + s.reach) / CELL); j++) { const k = key(i, j); if (!NEAR.has(k)) NEAR.set(k, []); NEAR.get(k).push(s); }
  const shopsAt = (x, z) => NEAR.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
  window.krepH = (x, z) => {
    const l = shopsAt(x, z);
    if (l) for (const s of l) {
      const [u, v] = s.L(x, z); if (Math.abs(u) > s.w / 2 || v < -s.d || v > APRON) continue;
      return v <= 0.3 ? s.Y : s.Y + (H0(x, z) - s.Y) * (v - 0.3) / (APRON - 0.3);
    }
    return H0(x, z);
  };
  window.shopAt = (x, z) => { const l = shopsAt(x, z); if (l) for (const s of l) { const [u, v] = s.L(x, z); if (Math.abs(u) < s.w / 2 && v < 0 && v > -s.d) return s; } return null; };

  /* --- Einrichtung: ein Bauplan für Bild UND Kollision. b(u, y, v, breit, hoch, tief, Farbe, fest?) – (u, v) Mitte, y Unterkante --- */
  const LOOK = {   // [Schild, Schrift, Wand, Boden]
    markt: ['#1d5fa8', '#ffffff', 0xe9e9e4, 0xb9b6ac], baecker: ['#8a5a24', '#fff3d8', 0xf0dfbf, 0xa98258], metzger: ['#a8202a', '#ffffff', 0xf2efea, 0xb7aaa4], friseur: ['#2b2b33', '#ffffff', 0xe6e0ea, 0x8d8a88],
    kleidung: ['#7a2a6a', '#ffffff', 0xf1ece6, 0xa58b6c], auto: ['#24323f', '#ffd21f', 0xc9ccce, 0x77797a], apotheke: ['#ffffff', '#c8102e', 0xf4f6f4, 0xc7cbc6], bank: ['#1f3f66', '#ffffff', 0xe4e8ec, 0x8e9296],
    tanke: ['#c23a1e', '#ffffff', 0xececec, 0xa5a7a8], post: ['#ffcc00', '#222222', 0xf3efe0, 0x9e9a90], imbiss: ['#c8641e', '#ffffff', 0xf1e4cf, 0x9b6f4d], laden: ['#2f6b4a', '#ffffff', 0xeeebe2, 0xa38e72],
  };
  const GOODS = { markt: [0xd23b2f, 0xf0b429, 0x2f8f4e, 0x2b6cb0, 0xf2f2ee, 0xe07b2a, 0x7a3b8f], metzger: [0xb5483f, 0xd98a7e, 0x8c2f2a], baecker: [0xc58a45, 0xa8672c, 0xe0b574], apotheke: [0xffffff, 0xdfeee2, 0x8ec6a0, 0x9fc4e0],
    auto: [0x2f3338, 0xb93a2a, 0x7c8288, 0xd8a020], kleidung: [0x2d3e60, 0x9b2f3c, 0xd9cbb2, 0x4f6f52, 0x222222, 0xc77a9b], tanke: [0xd23b2f, 0x2b6cb0, 0xf0b429, 0x2f8f4e], laden: [0x6b8fae, 0xc9a24a, 0x9b4f3f, 0x5f7f5a, 0xe5dfd0] };
  const WOOD = 0x8a6440, STEEL = 0x8b9197, DARK = 0x2b2f34, WHITE = 0xf0f0ec;
  function layout(s, b, g) {
    const { w, d, h, kind, du, dw, cu, cv, cl } = s, [, , wall, floor] = LOOK[kind], T = 0.12;
    let seed = Math.abs(Math.round(s.x * 31 + s.z * 17)) % 99991 + 7; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const goods = GOODS[kind] || GOODS.laden, pick = () => goods[Math.floor(R() * goods.length)];
    b(0, -0.25, (0.4 - d) / 2, w, 0.25, d + 0.4, floor);                                   // Boden
    b(0, h - 0.06, -d / 2, w, 0.06, d, 0xf5f5f2);                                          // Decke
    for (const q of [-1, 1]) b(q * (w / 2 - T / 2), 0, -d / 2, T, h, d, wall, 1);
    b(0, 0, -d + T / 2, w, h, T, wall, 1);
    // Front: Brüstung + Schaufenster links und rechts der offenen Tür, Schildband darüber
    const band = 0.72, gh = h - band, L = du - dw / 2, Rr = du + dw / 2;
    for (const [p, q] of [[-w / 2, L], [Rr, w / 2]]) if (q - p > 0.05) {
      const m = (p + q) / 2, l = q - p; b(m, 0, 0, l, 0.45, 0.16, wall, 1); b(m, 0.45, 0, l, gh - 0.45, 0.1, null, 2);
      if (g) { g(m, 0.45, 0, l, gh - 0.45); }
      const n = Math.max(1, Math.round(l / 2.4)); for (let k = 0; k <= n; k++) b(p + l * k / n + (k ? k === n ? -0.04 : 0 : 0.04), 0.45, 0, 0.08, gh - 0.45, 0.14, DARK);
    }
    b(0, gh, 0, w, band, 0.2, null, 2); b(0, gh, 0.02, w, band, 0.2, parseInt(LOOK[kind][0].slice(1), 16));
    b(du, 0, 0.7, dw - 0.2, 0.012, 1.0, 0x3a3a3a);                                         // Fußmatte
    for (let i = 0; i < Math.max(1, Math.round(w / 4)); i++) for (let j = 0; j < Math.max(1, Math.round(d / 4)); j++) {
      const n = Math.max(1, Math.round(w / 4)), m = Math.max(1, Math.round(d / 4)); b((i + 0.5) * w / n - w / 2, h - 0.1, -(j + 0.5) * d / m, 1.3, 0.05, 0.3, 'licht'); }
    // Theke (Kasse und Tresor kommen aus robbery.js)
    b(cu, 0, cv, 0.65, 1.0, cl, kind === 'bank' || kind === 'apotheke' ? WHITE : WOOD, 1); b(cu, 1.0, cv, 0.75, 0.05, cl + 0.1, DARK);
    // Regal mit Ware: along = 'v' läuft nach hinten, 'u' quer; side: 0 beidseitig
    const shelf = (u, v, len, along, tall = 1.75, dep = 0.45) => {
      const B = (o, y, a, l, hh, dd, col, f) => along === 'v' ? b(u + o, y, v + a, dd, hh, l, col, f) : b(u + a, y, v + o, l, hh, dd, col, f);
      B(0, 0, 0, len, tall, 0.06, STEEL); B(0, 0, 0, len, tall, dep, null, 2);
      for (let y = 0.12; y < tall - 0.2; y += 0.42) { B(0, y, 0, len, 0.03, dep, STEEL);
        for (let a = -len / 2 + 0.08; a < len / 2 - 0.2;) { const l = Math.min(len / 2 - a - 0.04, 0.25 + R() * 0.55); if (l < 0.1) break; B(0, y + 0.03, a + l / 2, l - 0.04, 0.16 + R() * 0.18, dep - 0.08, pick()); a += l; } }
    };
    const table = (u, v) => { b(u, 0.72, v, 0.8, 0.05, 0.8, WOOD); b(u, 0, v, 0.1, 0.72, 0.1, DARK); b(u, 0, v, 0.7, 0.75, 0.7, null, 2); for (const q of [-1, 1]) b(u, 0, v + q * 0.72, 0.42, 0.46, 0.4, DARK); };
    const right = w / 2 - 0.4, mid = -d / 2, inL = d - 2.6;
    // hinter der Theke: Regal an der linken Wand
    if (kind !== 'bank') for (let y = 1.1; y < 2.2; y += 0.45) { b(-w / 2 + 0.25, y, cv, 0.26, 0.03, cl, STEEL); for (let a = -cl / 2 + 0.2; a < cl / 2 - 0.1; a += 0.32) b(-w / 2 + 0.25, y + 0.03, cv + a, 0.2, 0.15 + R() * 0.15, 0.24, pick()); }
    if (kind === 'baecker' || kind === 'metzger' || kind === 'imbiss') {   // Glastheke mit Ware, Tische
      b(cu + 0.5, 0, cv, 0.4, 0.85, cl, WHITE, 1); for (let a = -cl / 2 + 0.2; a < cl / 2 - 0.1; a += 0.3) b(cu + 0.5, 0.85, cv + a, 0.3, 0.1 + R() * 0.08, 0.24, pick());
      if (g) g(cu + 0.72, 0.85, cv, 0, 0.4, cl);
      if (w > 5.5) for (let v = -1.7; v > -d + 2.4; v -= 2.3) table(w / 2 - 0.75, v);
    } else if (kind === 'friseur') {
      for (let v = -1.4; v > -d + 1.9; v -= 1.6) { b(w / 2 - 0.17, 0.8, v, 0.05, 1.3, 0.9, 'spiegel'); b(w / 2 - 0.3, 0.72, v, 0.35, 0.06, 1.0, WHITE); b(w / 2 - 1.0, 0.45, v, 0.55, 0.12, 0.55, DARK); b(w / 2 - 1.25, 0.57, v, 0.1, 0.6, 0.55, DARK); b(w / 2 - 1.0, 0, v, 0.5, 0.45, 0.5, STEEL, 1); }
    } else if (kind === 'bank') {
      for (let v = -1.5; v > -Math.min(d - 2, 5); v -= 1.3) { b(w / 2 - 0.45, 0, v, 0.6, 1.7, 0.8, 0x3b5573, 1); b(w / 2 - 0.76, 1.0, v, 0.03, 0.35, 0.45, 'licht'); }
    } else if (kind === 'kleidung') {
      for (let u = cu + 2.2; u < w / 2 - 0.7; u += 1.9) { const l = Math.max(1, d - 5.4), v = -2.8 - l / 2; b(u, 1.45, v, 0.05, 0.05, l, STEEL); b(u, 0, v, 0.4, 1.4, l, null, 2); for (const q of [-1, 1]) b(u, 0, v + q * (l / 2 - 0.05), 0.4, 1.5, 0.05, STEEL); for (let a = -l / 2 + 0.15; a < l / 2 - 0.1; a += 0.13) b(u, 0.45 + R() * 0.2, v + a, 0.42, 0.95, 0.07, pick()); }
    } else if (kind === 'auto') {
      shelf(right, mid - 0.4, inL - 0.6, 'v', 2.0);
      for (const v of [-d + 1.4]) for (let k = 0; k < 3; k++) b(cu + 0.2 + k * 0.05, k * 0.24, v, 0.7, 0.22, 0.7, 0x1c1c1e, k ? 0 : 1);   // Reifenstapel
    } else {
      shelf(right, mid - 0.3, inL, 'v');
      const g0 = cu + 2.5, g1 = w / 2 - 1.9, gl = d - 5.2;
      if (gl > 1.2) for (let u = g0; u <= g1 + 0.01; u += 2.3) shelf(u, -2.8 - gl / 2, gl, 'v', 1.5, 0.8);
    }
    const bl = w * 0.25 - 1.1 + w / 2 - 0.6; if (bl > 1.4 && kind !== 'auto' && kind !== 'bank') shelf(-w / 2 + 0.4 + bl / 2, -d + 0.4, bl, 'u', 1.9);   // Rückwand bis zum Tresor
  }

  /* --- Kollision: Raum aus den Haus-Kisten schneiden, eigene Wände/Möbel setzen; Überfall-Stellen eintragen --- */
  window.buildRealShops = function () {
    const out = [], ST = 0.5;
    for (const b of boxes) {
      let hit = null;
      const i0 = Math.floor(b.min.x / CELL), i1 = Math.floor(b.max.x / CELL), j0 = Math.floor(b.min.z / CELL), j1 = Math.floor(b.max.z / CELL);
      if ((i1 - i0 + 1) * (j1 - j0 + 1) < 60) for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const s of NEAR.get(key(i, j)) || []) {
        if (b.max.y <= s.Y + 0.05 || b.min.y >= s.Y + s.h) continue;
        const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, hx = (b.max.x - b.min.x) / 2, hz = (b.max.z - b.min.z) / 2, [u, v] = s.L(cx, cz), C = Math.abs(s.c), S = Math.abs(s.s);
        if (Math.abs(u) - hx * C - hz * S < s.w / 2 && v - hx * S - hz * C < 2.8 && v + hx * S + hz * C > -s.d) (hit = hit || new Set()).add(s);
      }
      if (!hit) { out.push(b); continue; }
      const free = (x, z) => { for (const s of hit) { const [u, v] = s.L(x, z); if (v > -s.d && (Math.abs(u) < s.w / 2 && v < 1.2 || Math.abs(u - s.du) < s.dw / 2 + 0.4 && v < 2.8)) return s; } return null; };
      const y1 = b.max.y, W = b.max.x - b.min.x, D = b.max.z - b.min.z, nx = Math.max(1, Math.round(W / ST)), nz = Math.max(1, Math.round(D / ST));
      for (let j = 0; j < nz; j++) {   // zeilenweise: gleiche Nachbarn zusammenfassen; über dem Laden bleibt das Haus stehen
        let run = null, from = 0; const z0 = b.min.z + D * j / nz, z1 = b.min.z + D * (j + 1) / nz;
        const flush = to => { const lo = run ? run.Y + run.h : b.min.y; if (to > from && y1 - lo > 0.05) out.push(Object.assign({}, b, { min: { x: b.min.x + W * from / nx, y: lo, z: z0 }, max: { x: b.min.x + W * to / nx, y: y1, z: z1 } })); };
        for (let i = 0; i <= nx; i++) { const f = i < nx ? free(b.min.x + W * (i + 0.5) / nx, (z0 + z1) / 2) : undefined; if (i && f !== run) { flush(i); from = i; } run = f; }
      }
    }
    boxes.length = 0; for (const b of out) boxes.push(b);
    for (const s of SHOPS) {
      const C = Math.abs(s.c), S = Math.abs(s.s), flat = Math.min(C, S) < 0.03;
      layout(s, (u, y, v, w, h, d, col, solid) => {
        if (!solid) return;
        if (flat) { const [x, z] = s.P(u, v); collider(x, s.Y + y, z, w * C + d * S, h, w * S + d * C); return; }
        const t = Math.max(0.3, Math.min(w, d)), nu = Math.max(1, Math.round(w / t)), nv = Math.max(1, Math.round(d / t)), e = Math.max(0.2, Math.min(w / nu, d / nv)) * 1.0;   // schräg: viele kleine Kisten
        for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const [x, z] = s.P(u - w / 2 + (i + 0.5) * w / nu, v - d / 2 + (j + 0.5) * d / nv); collider(x, s.Y + y, z, e, h, e); }
      });
      const spot = { name: s.name, x: s.P(0, -s.d / 2)[0], z: s.P(0, -s.d / 2)[1], w: s.w, d: s.d, reg: s.P(s.cu, s.cv), clerk: s.P(s.cu - 0.95, s.cv), safe: s.P(s.w * 0.25, -s.d + 0.55), yaw: s.a, near: Math.max(14, s.d * 0.5 + 10) };
      (window.ROB_SPOTS = window.ROB_SPOTS || []).push(spot);
      const [px, pz] = s.P(s.du, 2); (window.MAP_POIS = window.MAP_POIS || []).push({ x: px, z: pz, t: ICON[s.kind] });
    }
    if (MAP_ID !== 'veitsbronn') scene.traverse(o => { if (o.isMesh) [].concat(o.material).forEach(clip); });   // kleine Karten: Häuser stehen schon in der Szene
  };
  const ICON = { markt: '🛒', baecker: '🥨', metzger: '🥩', friseur: '💈', kleidung: '👕', auto: '🔧', apotheke: '💊', bank: '🏦', tanke: '⛽', post: '📮', imbiss: '🥙', laden: '🏪' };

  /* --- Shader-Zusatz: im Laden fallen Hauswand und Gelände weg --- */
  const UA = { value: Array.from({ length: N }, () => new THREE.Vector4(0, 1e9, 1, 0)) }, UB = { value: Array.from({ length: N }, () => new THREE.Vector4(0, 0, 0, 0)) }, CLIPPED = new WeakSet();
  function clip(m) {
    if (!m || CLIPPED.has(m) || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial)) return;
    CLIPPED.add(m); const inner = m.onBeforeCompile;
    if (inner === THREE.Material.prototype.onBeforeCompile) m.userData.shopClip = true;   // map.js (toLambert): darf für „Sehr niedrig“ trotzdem vereinfacht werden
    m.onBeforeCompile = function (sh, r) {
      inner.call(this, sh, r); sh.uniforms.uShA = UA; sh.uniforms.uShB = UB;
      sh.vertexShader = 'varying vec3 vShW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvShW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = `varying vec3 vShW; uniform vec4 uShA[${N}]; uniform vec4 uShB[${N}];\n` + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        for (int i = 0; i < ${N}; i++) { vec2 p = vShW.xz - uShA[i].xy; float u = p.x * uShA[i].z - p.y * uShA[i].w, v = p.x * uShA[i].w + p.y * uShA[i].z;
          if (abs(u) < uShB[i].x && v < 0.35 && v > -uShB[i].y && vShW.y > uShB[i].z && vShW.y < uShB[i].w) discard; }`);
    };
    m.customProgramCacheKey = () => 'laden|' + inner.toString();
    m.needsUpdate = true;
  }
  window.KZ_SHOPCLIP = clip;

  /* --- Bild: Raum + Schild bauen, wenn man in die Nähe kommt --- */
  let MV = null;
  const mats = () => {
    if (MV) return MV;
    const lit = k => sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${k};`); };
    const room = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }); room.onBeforeCompile = lit('0.34'); room.customProgramCacheKey = () => 'ladenraum';
    return MV = { room, licht: new THREE.MeshBasicMaterial({ color: 0xfffaf0 }), spiegel: new THREE.MeshStandardMaterial({ color: 0xc8d4dc, roughness: 0.05, metalness: 0.9 }),
      glas: new THREE.MeshStandardMaterial({ color: 0xa8c8d8, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }) };
  };
  const F6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], COL = new Map();
  function collect() {
    const P = [], Nn = [], C = [], I = [];
    return { box(x, y, z, w, h, d, c) {
      for (const [a, b, e] of F6) {
        const n = P.length / 3, U = a ? [0, 0, 1] : [1, 0, 0], V = b ? [0, 0, 1] : [0, 1, 0];
        for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x + (a + U[0] * p) * w / 2, y + (b + V[1] * q) * h / 2, z + (e + U[2] * p + V[2] * q) * d / 2); Nn.push(a, b, e); C.push(c.r, c.g, c.b); }
        const cr = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]], ok = cr[0] * a + cr[1] * b + cr[2] * e > 0;
        ok ? I.push(n, n + 1, n + 2, n, n + 2, n + 3) : I.push(n, n + 2, n + 1, n, n + 3, n + 2);
      } }, mesh(m) { if (!P.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return new THREE.Mesh(g, m); } };
  }
  function buildRoom(s) {
    const M = mats(), G = new THREE.Group(), S = { room: collect(), licht: collect(), spiegel: collect(), glas: collect() }, W1 = new THREE.Color(1, 1, 1);
    layout(s, (u, y, v, w, h, d, col) => {
      if (col === null) return; if (typeof col === 'string') return S[col].box(u, y + h / 2, v, w, h, d, W1);
      if (!COL.has(col)) COL.set(col, new THREE.Color(col)); S.room.box(u, y + h / 2, v, w, h, d, COL.get(col));
    }, (u, y, v, w, h, d = 0) => S.glas.box(u, y + h / 2, v, w || 0.02, h, d || 0.02, W1));
    for (const k in S) { const m = S[k].mesh(M[k]); if (m) { m.receiveShadow = k === 'room'; G.add(m); } }
    G.position.set(s.x, s.Y, s.z); G.rotation.y = s.a; scene.add(G); s.room = G;
  }
  function buildSign(s) {
    const [bg, fg] = LOOK[s.kind], w = Math.min(s.w - 0.3, 5.6), m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.66), tkSignMat(s.name, bg, fg, false, Math.round(128 * w / 0.66), 128));
    const [x, z] = s.P(0, 0.16); m.position.set(x, s.Y + s.h - 0.36, z); m.rotation.y = s.a; scene.add(m); s.sign = m;
  }
  const drop = o => { scene.remove(o); o.traverse(c => { if (c.isMesh) c.geometry.dispose(); }); };
  const SEEN = new WeakSet(); let inside = null;
  function tick() {
    if (!window.GRID_READY) return;
    const on = typeof running !== 'undefined' && running, p = on ? me.pos : camera.position;
    for (const t of (window.VEITS_STATE || { tiles: [] }).tiles) for (const o of [t.near, t.far]) if (o && !SEEN.has(o)) { SEEN.add(o); o.traverse(c => { if (c.isMesh) clip(c.material); }); }
    const near = [];
    for (const s of SHOPS) {
      const q = Math.hypot(s.x - p.x, s.z - p.z);
      if (q < 170 && !s.sign) buildSign(s); else if (q > 230 && s.sign) { s.sign.material.map.dispose(); s.sign.material.dispose(); drop(s.sign); s.sign = null; }
      if (q < 75) near.push([q, s]); else if (q > 120 && s.room) { drop(s.room); s.room = null; }
    }
    near.sort((a, b) => a[0] - b[0]); let made = 0;
    for (let i = 0; i < near.length; i++) { const s = near[i][1]; if (i < N && !s.room && made < 2) { buildRoom(s); made++; } if (s.room) s.room.visible = i < N; }
    for (let i = 0; i < N; i++) {
      const s = near[i] && near[i][1].room ? near[i][1] : null;
      if (s) { UA.value[i].set(s.x, s.z, s.c, s.s); UB.value[i].set(s.w / 2, s.d, s.Y - 0.12, s.Y + s.h); } else UB.value[i].set(0, 0, 0, 0);
    }
    const now = on && !(typeof ride !== 'undefined' && ride.v >= 0) ? window.shopAt(p.x, p.z) : null, ok = now && Math.abs(p.y - now.Y) < 2 ? now : null;
    if (ok && ok !== inside && typeof showMsg === 'function' && !(window.robChase && robChase())) showMsg(ICON[ok.kind] + ' ' + ok.name + ' – Kasse auf der Theke, Tresor hinten (H = ausrauben)');
    inside = ok;
  }
  window.REAL_SHOPS_TICK = tick;
  setInterval(tick, 300);
})();
