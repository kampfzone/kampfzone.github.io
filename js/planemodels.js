'use strict';
/* ======================= Neue Außenmodelle: Kleinflugzeug, Kranich (p2), Albatros (p4) =======================
   Runder Rumpf, Flügel mit Tragflächenprofil, Winglets, Gondeln, Spinner, Positionslichter (vorne = +x, Räder bei y = 0).
   Wird VOR vehicles.js geladen (dort entstehen die Flugzeuge). Kampfjets behalten ihre eigenen Modelle. */
(function () {
  if (typeof THREE === 'undefined' || typeof partsToGroup !== 'function') return;
  const SPECS = {
    plane: { L: 7.8, rY: 0.8, rZ: 0.68, y: 1.25, span: 10.4, chord: 1.6, wx: 0.75, wy: 2.12, eng: [], pr: 1.0, blades: 2, gz: 1.15, wr: 0.32, gx: 0.1, nx: 2.3, paint: '#f4f6f9', trim: [0x1d5fa8, 0xc8102e, 0x0a7a4a, 0xff8000], accent: 0xe63946 },
    p2: { L: 19.5, rY: 1.4, rZ: 1.32, y: 1.85, span: 22, chord: 2.9, wx: 0.8, wy: 3.2, eng: [-3.9, 3.9], pr: 1.65, blades: 4, gz: 1.7, wr: 0.45, gx: -0.4, nx: 6.0, paint: '#eef2f6', trim: [0x0f4c81, 0xb3202c, 0x1d7a5a], accent: 0xf4a261 },
    p4: { L: 31, rY: 2.15, rZ: 2.05, y: 3.3, span: 38, chord: 4.6, wx: 1.2, wy: 5.3, eng: [-11.2, -5.6, 5.6, 11.2], pr: 2.3, blades: 4, gz: 2.4, wr: 0.85, gx: -0.4, nx: 10.0, paint: '#6d7866', trim: [0x2c3329, 0x3b4a5a, 0x5a4632], accent: 0xe9c46a },
  };
  const std = (color, roughness, metalness) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const GLASS = std(0x1d2a36, 0.1, 0.6);   // diese Farbe blendet planecockpit.js in der Cockpit-Ansicht aus
  const DARK = std(0x2a2f35, 0.6, 0.45), TIRE_P = std(0x17181a, 0.9, 0), TIP = std(0xf4d35e, 0.5, 0.1);
  const RED = new THREE.MeshBasicMaterial({ color: 0xff2e2e }), GRN = new THREE.MeshBasicMaterial({ color: 0x2eff6a });
  const HULL = {}, TRIM = {}, ACC = {};

  function hullMat(type) {   // Lack mit feinen Blechfugen
    if (HULL[type]) return HULL[type];
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    g.fillStyle = SPECS[type].paint; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.05)'; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
    g.strokeStyle = 'rgba(0,0,0,.13)'; g.lineWidth = 1;
    for (let k = 0; k < 256; k += 32) { g.beginPath(); g.moveTo(0, k + 0.5); g.lineTo(256, k + 0.5); g.moveTo(k + 0.5, 0); g.lineTo(k + 0.5, 256); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding;
    return HULL[type] = new THREE.MeshStandardMaterial({ map: t, roughness: 0.42, metalness: type === 'p4' ? 0.3 : 0.15 });
  }
  const hullR = t => t < 0.34 ? Math.pow(t / 0.34, 0.65) : t > 0.8 ? Math.pow(Math.max(0, (1 - t) / 0.2), 0.55) : 1;
  function fuselage(S) {   // Drehkörper, Heck leicht nach oben gezogen
    const pts = []; for (let i = 0; i <= 36; i++) { const t = i / 36; pts.push(new THREE.Vector2(Math.max(0.02, hullR(t) * S.rY), (t - 0.5) * S.L)); }
    const g = new THREE.LatheGeometry(pts, 28); g.rotateZ(-Math.PI / 2); g.scale(1, 1, S.rZ / S.rY);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getX(i) / S.L + 0.5; if (t < 0.34) p.setY(i, p.getY(i) + Math.pow(1 - t / 0.34, 1.6) * S.rY * 0.55); }
    g.computeVertexNormals(); return g;
  }
  function wing(chord, thick, span, taper) {   // Profil in x/y, Spannweite entlang z, zur Spitze schmaler
    const s = new THREE.Shape(); s.moveTo(-chord / 2, 0);
    s.bezierCurveTo(-chord * 0.1, thick * 0.7, chord * 0.42, thick * 1.1, chord / 2, 0);
    s.bezierCurveTo(chord * 0.42, -thick * 0.5, -chord * 0.1, -thick * 0.25, -chord / 2, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: span, steps: 8, bevelEnabled: false, curveSegments: 10 }); g.translate(0, 0, -span / 2);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 - taper * Math.abs(p.getZ(i)) / (span / 2); p.setX(i, p.getX(i) * k); p.setY(i, p.getY(i) * k + Math.abs(p.getZ(i)) * 0.02); }
    g.computeVertexNormals(); return g;
  }
  function finGeo(root, tip, h, sweep, d) {   // Seitenflosse: Trapez, nach hinten gepfeilt
    const s = new THREE.Shape(); s.moveTo(root / 2, 0); s.lineTo(root / 2 - sweep, h); s.lineTo(root / 2 - sweep - tip, h); s.lineTo(-root / 2, 0); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return g;
  }

  function build(i, type) {
    const S = SPECS[type], W = hullMat(type), hs = S.span / 2, X = Math.PI / 2;
    const tk = type + i % S.trim.length, C = TRIM[tk] || (TRIM[tk] = std(S.trim[i % S.trim.length], 0.45, 0.25)), A = ACC[type] || (ACC[type] = std(S.accent, 0.4, 0.2));
    const root = new THREE.Group(); root.rotation.order = 'YXZ';
    const parts = [], add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, s) => parts.push({ geo, mat, p: [x, y, z], r: [rx, ry, rz], s });
    const box = (w, h, d, m, x, y, z, rx, ry, rz) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, rx, ry, rz);
    const big = type !== 'plane';
    add(fuselage(S), W, 0, S.y, 0);
    // Cockpitscheiben + Seitenfenster
    const cx = S.L * (big ? 0.345 : 0.1);
    add(new THREE.SphereGeometry(S.rZ * 0.82, 20, 12), GLASS, cx, S.y + S.rY * (big ? 0.42 : 0.55), 0, 0, 0, big ? -0.25 : 0, [big ? 1.25 : 1.9, 0.78, 1.02]);
    for (const sd of [-1, 1]) {
      box(S.L * 0.4, S.rY * 0.13, 0.05, C, S.L * 0.04, S.y - S.rY * 0.05, sd * S.rZ);
      if (big) for (let n = 0; n < (type === 'p4' ? 4 : 7); n++) box(0.34 * S.rY, 0.32 * S.rY, 0.05, GLASS, S.L * 0.24 - n * S.L * 0.05, S.y + S.rY * 0.3, sd * S.rZ * 0.965, -sd * 0.28);
    }
    // Flügel, Winglets, Positionslichter (links rot, rechts grün)
    const th = S.chord * 0.15, ty = S.wy + hs * 0.02;
    add(wing(S.chord, th, S.span, 0.42), W, S.wx, S.wy, 0);
    if (big) box(S.chord * 1.15, S.wy - S.y - S.rY * 0.6, S.rZ * 1.3, W, S.wx, (S.wy + S.y + S.rY * 0.6) / 2, 0);
    for (const sd of [-1, 1]) {
      add(finGeo(S.chord * 0.56, S.chord * 0.3, S.chord * 0.3, S.chord * 0.2, 0.08), A, S.wx, ty, sd * hs);
      add(new THREE.SphereGeometry(big ? 0.13 : 0.07, 8, 6), sd < 0 ? RED : GRN, S.wx + S.chord * 0.27, ty, sd * hs);
      if (!big) box(0.07, 1.95, 0.07, DARK, S.wx, 1.45, sd * 1.35, sd * 0.88);   // Flügelstrebe
    }
    // Leitwerk (T-Leitwerk beim Frachter)
    const tx = -S.L * 0.42, tb = S.y + S.rY * 0.55, fh = S.rY * (big ? 2.15 : 1.7), fr = S.L * 0.17;
    add(finGeo(fr, fr * 0.55, fh, fr * 0.5, big ? 0.24 : 0.09), C, tx, tb, 0);
    const T = type === 'p4';
    add(wing(S.L * 0.1, S.L * 0.011, S.span * 0.33, 0.35), W, T ? tx - fr * 0.27 : tx - fr * 0.1, T ? tb + fh : S.y + S.rY * 0.5, 0);
    // Propeller: Spinner fest im Modell der Gondel, Blätter drehen sich
    const props = [], prop = (x, y, z) => {
      const R = S.pr, pp = [], a0 = Math.PI * 2 / S.blades;
      pp.push({ geo: new THREE.ConeGeometry(R * 0.17, R * 0.5, 16), mat: A, p: [R * 0.12, 0, 0], r: [0, 0, -X] });
      for (let b = 0; b < S.blades; b++) { const a = b * a0, c = Math.cos(a), s = Math.sin(a);
        pp.push({ geo: new THREE.BoxGeometry(0.05, R * 0.9, R * 0.13), mat: DARK, p: [0, c * R * 0.47, s * R * 0.47], r: [a, 0.35, 0] }, { geo: new THREE.BoxGeometry(0.055, R * 0.09, R * 0.135), mat: TIP, p: [0, c * R * 0.955, s * R * 0.955], r: [a, 0.35, 0] }); }
      const g = new THREE.Group(); g.position.set(x, y, z); g.add(partsToGroup(pp, true)); root.add(g); props.push(g);
    };
    if (!big) prop(S.L / 2 + 0.08, S.y, 0);
    for (const z of S.eng) {
      const r = S.rY * 0.36, ny = S.wy + Math.abs(z) * 0.02 - r * 0.7, len = S.chord * 1.15, nx = S.wx + S.chord * 0.35;
      add(new THREE.CylinderGeometry(r * 0.72, r, len, 18), W, nx, ny, z, 0, 0, -X);
      add(new THREE.CylinderGeometry(r * 0.5, r * 0.72, len * 0.1, 18), DARK, nx + len * 0.55, ny, z, 0, 0, -X);
      add(new THREE.ConeGeometry(r, len * 0.55, 18), W, nx - len * 0.775, ny, z, 0, 0, X);
      prop(nx + len * 0.62, ny, z);
    }
    // Fahrwerk: Räder berühren y = 0
    const wheel = (x, z, r) => add(new THREE.CylinderGeometry(r, r, r * 0.65, 16), TIRE_P, x, r, z, X);
    const nr = S.wr * 0.8; for (const q of big ? [-0.45, 0.45] : [0]) wheel(S.nx, q * nr, nr);
    box(0.14 * S.rY, S.y - S.rY * 0.55 - nr, 0.14 * S.rY, DARK, S.nx, (S.y - S.rY * 0.55 + nr) / 2, 0);
    for (const sd of [-1, 1]) {
      for (const ax of T ? [-1.1, 1.1] : [0]) wheel(S.gx + ax, sd * S.gz, S.wr);
      if (big) add(new THREE.SphereGeometry(1, 18, 12), W, S.gx, S.wr * 1.75, sd * (S.gz - S.wr * 0.35), 0, 0, 0, [T ? 3.4 : 1.7, S.wr * 0.85, S.wr * 1.05]);   // Fahrwerksgondel
      else { box(0.12, 0.08, 0.95, DARK, S.gx, 0.52, sd * 0.75, sd * 0.42); add(new THREE.SphereGeometry(1, 14, 10), C, S.gx, 0.42, sd * S.gz, 0, 0, 0, [0.46, 0.2, 0.17]); }
    }
    root.add(partsToGroup(parts, true)); scene.add(root);
    const dummy = new THREE.Group();
    return { root, spinners: [], fronts: [], prop: props[0], props: props.slice(1), steer: dummy, stand: dummy, wf: dummy, wr: dummy, plane: true };
  }
  window.makeSmallPlane = i => build(i, 'plane');   // vehicles.js nimmt dieses Modell, wenn es da ist
  if (window.makeBigPlane) window.makeBigPlane = (i, type) => build(i, type);
})();
