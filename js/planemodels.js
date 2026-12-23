'use strict';
/* ======================= Außenmodelle: Kleinflugzeug, Passagierjet (p2), Militärtransporter (p4) =======================
   Nach den Vorlagen aus „KAMPFZONE-3-FLUGZEUGE“, angepasst: Größe passend zu Pisten und Parkplätzen, Räder bei y = 0,
   Teile zusammengefasst (schnell), Materialien geteilt. Vorne = +x. Wird VOR vehicles.js geladen.
   Der Maßstab steckt in den Teilen, NICHT in root (sonst würde das Cockpit aus planecockpit.js mit vergrößert). */
(function () {
  if (typeof THREE === 'undefined' || typeof partsToGroup !== 'function') return;
  const std = (color, roughness, metalness) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const X = Math.PI / 2;
  const M = {
    white: std(0xf4f3ee, 0.36, 0.2), navy: std(0x122b55, 0.42, 0.24), red: std(0xc8102e, 0.36, 0.18), grey: std(0x737b80, 0.72, 0.22), grey2: std(0x444b50, 0.6, 0.24),
    dark: std(0x2b3138, 0.6, 0.45), glass: std(0x152b3b, 0.12, 0.6), tire: std(0x111315, 0.94, 0), metal: std(0x858d94, 0.42, 0.72), tip: std(0xf4d35e, 0.5, 0.1),
    green: std(0x3f4b38, 0.78, 0.12), green2: std(0x2c3529, 0.8, 0.15), deck: std(0x4c5154, 0.85, 0.3), bay: new THREE.MeshStandardMaterial({ color: 0x8d9690, roughness: 0.85, metalness: 0.1, emissive: 0x2a302c, side: THREE.DoubleSide }), glass2: new THREE.MeshStandardMaterial({ color: 0x152b3b, roughness: 0.12, metalness: 0.6, side: THREE.DoubleSide }), lampW: new THREE.MeshBasicMaterial({ color: 0xfff2d0 }),
    lampR: new THREE.MeshBasicMaterial({ color: 0xff2020 }), lampG: new THREE.MeshBasicMaterial({ color: 0x20ff70 }),
  };

  function kit(k) {   // Baukasten im Maßstab k
    const root = new THREE.Group(); root.rotation.order = 'YXZ';
    const parts = [], props = [];
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, s = [1, 1, 1]) => parts.push({ geo, mat, p: [x * k, y * k, z * k], r: [rx, ry, rz], s: [s[0] * k, s[1] * k, s[2] * k] });
    const box = (w, h, d, mat, x, y, z, rx, ry, rz) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz);
    const cylX = (r, len, mat, x, y, z, r2 = r, seg = 22) => add(new THREE.CylinderGeometry(r2, r, len, seg), mat, x, y, z, 0, 0, -X);   // r = hinten, r2 = vorne
    const ball = (sx, sy, sz, mat, x, y, z) => add(new THREE.SphereGeometry(1, 22, 14), mat, x, y, z, 0, 0, 0, [sx, sy, sz]);
    const wheel = (x, z, r, w = 0.34) => { add(new THREE.CylinderGeometry(r, r, w, 18), M.tire, x, r, z, X); add(new THREE.CylinderGeometry(r * 0.42, r * 0.42, w + 0.02, 12), M.metal, x, r, z, X); };
    // Flügelhälfte: von Tiefe c0 (innen, bei z0) zu c1 (außen, bei z1), nach hinten gepfeilt (sweep) und leicht angehoben (up); Vorderkante gerundet
    const wing = (side, x, y, z0, z1, c0, c1, th, sweep, up, mat) => {
      const pr = [[0.5, 0], [0.42, 0.5], [0.15, 0.62], [-0.5, 0.06], [-0.5, -0.06], [0.15, -0.38], [0.42, -0.36]], pos = [], uv = [], idx = [], n = pr.length;
      const ring = (c, t, z, dx, dy) => pr.map(([a, b]) => [x + dx + a * c, y + dy + b * t, side * z]);
      const A = ring(c0, th, z0, 0, 0), B = ring(c1, th * (0.35 + 0.65 * c1 / c0), z1, -sweep, up);
      const quad = (a, b, c, d) => { const o = pos.length / 3; for (const p of side > 0 ? [a, b, c, d] : [a, d, c, b]) { pos.push(...p); uv.push(p[0] / 4, p[2] / 4); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; quad(A[i], A[j], B[j], B[i]); }
      for (let i = 1; i + 1 < n; i += 2) quad(B[0], B[i], B[i + 1], B[Math.min(i + 2, n - 1)]);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      add(g, mat, 0, 0, 0);
    };
    const fin = (x, y, root0, tip, h, sweep, d, mat) => {   // Seitenflosse
      const s = new THREE.Shape(); s.moveTo(root0 / 2, 0); s.lineTo(root0 / 2 - sweep, h); s.lineTo(root0 / 2 - sweep - tip, h); s.lineTo(-root0 / 2, 0); s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); add(g, mat, x, y, 0);
    };
    const pane = (x, y, R, len, t0, t1) => { for (let n = 0; n < 6; n++) add(new THREE.SphereGeometry(1.008, 6, 4, Math.PI - 1.2 + n * 0.405, 0.365, t0, t1 - t0), M.glass, x, y, 0, 0, 0, 0, [len, R, R]); };   // Cockpitscheiben: 6 Felder um die Nase
    const prop = (x, y, z, blades, R, w, hubMat) => {   // dreht sich um x
      const pp = [{ geo: new THREE.ConeGeometry(R * 0.16 * k, R * 0.42 * k, 16), mat: hubMat, p: [R * 0.14 * k, 0, 0], r: [0, 0, -X] }];
      for (let b = 0; b < blades; b++) { const a = b * 2 * Math.PI / blades, c = Math.cos(a), s = Math.sin(a);
        pp.push({ geo: new THREE.BoxGeometry(0.05 * k, R * 0.9 * k, w * k), mat: M.dark, p: [0, c * R * 0.46 * k, s * R * 0.46 * k], r: [a, 0, 0] }, { geo: new THREE.BoxGeometry(0.055 * k, R * 0.09 * k, w * 1.02 * k), mat: M.tip, p: [0, c * R * 0.95 * k, s * R * 0.95 * k], r: [a, 0, 0] }); }
      const g = new THREE.Group(); g.position.set(x * k, y * k, z * k); g.add(partsToGroup(pp, true)); root.add(g); props.push(g);
    };
    const done = () => { root.add(partsToGroup(parts, true)); scene.add(root); const dummy = new THREE.Group();
      return { root, spinners: [], fronts: [], prop: props[0] || dummy, props: props.slice(1), steer: dummy, stand: dummy, wf: dummy, wr: dummy, plane: true }; };
    return { add, box, cylX, ball, wheel, wing, fin, prop, pane, done };
  }

  /* --- 1) Passagierjet: langer weißer Rumpf, gepfeilte Flügel, zwei Turbofans, dunkelblaues Leitwerk --- */
  function airliner() {
    const K = kit(1.08), R = 1.38, y = 2.75, { add, box, cylX, ball, wheel, wing, fin, pane } = K;
    cylX(R, 17.5, M.white, 1.6, y, 0, R, 32); ball(2.6, R, R, M.white, 10.3, y, 0); pane(10.3, y, R, 2.6, 0.92, 1.2);
    add(new THREE.CylinderGeometry(R, 0.32, 6.6, 28), M.white, -10.4, y + 0.42, 0, 0, 0, -X - 0.13);   // Heck läuft nach oben spitz zu
    for (const s of [-1, 1]) {
      for (let n = 0; n < 27; n++) add(new THREE.SphereGeometry(0.12, 8, 6), M.glass, 8.4 - n * 0.58, y + 0.35, s * R * 0.965, 0, 0, 0, [1, 1.3, 0.2]);
      box(17.5, 0.13, 0.04, M.navy, 1.4, y - 0.3, s * R * 0.985);
      for (const x of [9.0, 1.4, -6.6]) box(0.75, 1.3, 0.04, M.metal, x, y + 0.1, s * R * 0.995);
      wing(s, 0.6, y - 0.85, 0.9, 14.2, 5.0, 1.5, 0.62, 5.2, 1.1, M.white);
      wing(s, -11.6, y + 0.7, 0.2, 5.0, 2.4, 1.1, 0.26, 1.9, 0.35, M.white);
      const ez = s * 5.0, ex = 1.9, ey = y - 1.45;   // Triebwerk
      cylX(0.62, 3.3, M.white, ex, ey, ez, 0.86); cylX(0.9, 0.24, M.metal, ex + 1.7, ey, ez); add(new THREE.CircleGeometry(0.76, 24), M.dark, ex + 1.83, ey, ez, 0, X);
      for (let b = 0; b < 12; b++) { const a = b * Math.PI / 6; box(0.03, 0.62, 0.1, M.metal, ex + 1.85, ey + Math.cos(a) * 0.42, ez + Math.sin(a) * 0.42, a); }
      add(new THREE.ConeGeometry(0.2, 0.36, 14), M.white, ex + 1.98, ey, ez, 0, 0, -X); cylX(0.3, 0.9, M.dark, ex - 1.9, ey, ez, 0.5);
      box(1.9, 0.95, 0.2, M.white, ex - 0.7, ey + 0.95, ez);
      box(0.2, 1.5, 0.2, M.metal, -0.7, 1.25, s * 2.1); for (const x of [-0.25, -1.15]) for (const d of [-0.22, 0.22]) wheel(x, s * 2.1 + d, 0.45, 0.26);
      add(new THREE.SphereGeometry(0.12, 8, 6), s < 0 ? M.lampR : M.lampG, -4.2, y + 0.27, s * 14.25);
    }
    fin(-10.9, y + 0.9, 3.6, 1.6, 4.6, 2.6, 0.26, M.navy);
    box(0.18, 1.4, 0.18, M.metal, 8.7, 1.0, 0); for (const d of [-0.2, 0.2]) wheel(8.7, d, 0.36, 0.22);
    return K.done();
  }

  /* --- 2) Militärtransporter: dunkelgrüner Hochdecker mit echtem Laderaum, T-Leitwerk, vier Propeller, bewegliche Heckklappe (cargobay.js) --- */
  // Rumpfschale aus Querschnitten [x, Mitte y, halbe Höhe, halbe Breite]; belly = unten offen lassen (Klappe), inner = Flächen nach innen
  function shell(st, { belly = false, inner = false, k = 1 } = {}) {
    const N = 44, pos = [], uv = [], idx = [], sg = (c, e) => Math.sign(c) * Math.pow(Math.abs(c), e);
    for (const [x, cy, hh, hw] of st) for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2 - X; pos.push(x / k, (cy + hh * sg(Math.sin(a), 0.5)) / k, hw * sg(Math.cos(a), 0.5) / k); uv.push(x / 4, i / N * 4); }
    for (let s = 0; s + 1 < st.length; s++) for (let i = 0; i < N; i++) {
      const f = Math.min(i, N - 1 - i); if (belly && f < 5) continue;   // Unterseite
      const a = s * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
      if (inner !== (st[s + 1][0] > st[s][0])) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  function transporter() {
    const k = 1.14, K = kit(k), y = 2.75, { add, box, cylX, ball, wheel, wing, fin, prop } = K, G = M.green, D = M.green2;
    const B = (x0, x1, y0, y1, z0, z1, mat) => box((x1 - x0) / k, (y1 - y0) / k, (z1 - z0) / k, mat, (x0 + x1) / 2 / k, (y0 + y1) / 2 / k, (z0 + z1) / 2 / k);   // Quader in Metern
    const S = (st, o, mat) => add(shell(st, Object.assign({ k }, o)), mat, 0, 0, 0);
    const C = 3.2, HH = 2.75, HW = 2.55;
    const nose = [0, 0.18, 0.36, 0.54, 0.7, 0.83, 0.93, 0.985, 1].map(t => { const q = Math.max(0.02, Math.sqrt(1 - t * t)); return [10 + 3.7 * t, C - 0.75 * t * t, HH * q, HW * q]; });
    S([[-7, C, HH, HW], [2, C, HH, HW], ...nose], {}, G);
    S([[-7, C, HH - 0.2, HW - 0.2], [8.6, C, HH - 0.2, HW - 0.2]], { inner: true }, M.bay);
    S([[-7, C, HH, HW], [-7.01, C, HH - 0.2, HW - 0.2]], {}, D);   // Rand der Öffnung
    // Heck: läuft nach oben spitz zu, Unterseite bis x = -13 offen (dort sitzt die Klappe)
    const tail = [[-7, C, HH, HW], [-9, 3.75, 2.2, 2.45], [-11, 4.35, 1.6, 2.28], [-13, 4.85, 1.1, 2.0]], end = [[-13, 4.85, 1.1, 2.0], [-15, 5.25, 0.72, 1.3], [-17, 5.6, 0.36, 0.5], [-17.4, 5.7, 0.05, 0.05]];
    S(tail, { belly: true }, G); S(tail.map(([x, c, h, w]) => [x, c, h - 0.06, w - 0.06]), { belly: true, inner: true }, M.bay); S(end, {}, G); S([[-13, 4.85, 1.1, 2.0], [-13.01, 4.85, 0.02, 0.02]], { inner: true }, M.bay);
    // Laderaum: Boden, Zurrschienen, Stirnwand, Spanten, Lampen
    B(-7, 8.6, 1.0, 1.17, -2.05, 2.05, M.deck); for (const z of [-1.5, 0, 1.5]) B(-6.9, 8.5, 1.17, 1.185, z - 0.05, z + 0.05, M.metal);
    B(-7.03, -6.9, 0.52, 1.1, -1.95, 1.95, G); B(8.5, 8.62, 1.1, 5.6, -2.2, 2.2, M.bay); for (const x of [-5, -2.5, 0, 2.5, 5, 7.5]) for (const s of [-1, 1]) B(x - 0.06, x + 0.06, 1.5, 4.7, s > 0 ? 2.2 : -2.34, s > 0 ? 2.34 : -2.2, M.metal);
    for (const x of [-4.5, 0, 4.5]) B(x - 0.5, x + 0.5, 5.66, 5.72, -0.12, 0.12, M.lampW);
    // Cockpitscheiben und Nase
    const glass = (x0, x1, y0, y1, a0, a1) => {   // Feld auf der gewölbten Nase, 8 x 6 Teilflächen, liegt 3 cm über der Außenhaut
      const pos = [], uv = [], idx = [], n = 8, r = 6;
      for (let j = 0; j <= r; j++) for (let i = 0; i <= n; i++) {
        const x = x0 + (x1 - x0) * j / r, yy = y0 + (y1 - y0) * j / r, f = a0 + (a1 - a0) * i / n; let lo = x, hi = 13.6;   // von vorne auf die Haut projizieren
        const w = 2.05 * f, hit = q => { const t = Math.max(0, (q - 10) / 3.7), s = Math.sqrt(Math.max(0, 1 - t * t)), cy = C - 0.75 * t * t; return Math.pow(Math.abs((yy - cy) / (HH * s + 1e-6)), 4) + Math.pow(Math.abs(w / (HW * s + 1e-6)), 4) < 1; };
        lo = 10; for (let it = 0; it < 22; it++) { const mid = (lo + hi) / 2; if (hit(mid)) lo = mid; else hi = mid; }
        pos.push((lo + 0.045) / k, (yy + 0.03) / k, w / k); uv.push(i, j);
      }
      for (let j = 0; j < r; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, d = a + n + 1; idx.push(a, d, a + 1, a + 1, d, d + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); add(g, M.glass2, 0, 0, 0);
    };
    for (const [a, b] of [[-0.98, -0.52], [-0.48, -0.02], [0.02, 0.48], [0.52, 0.98]]) glass(12.55, 11.7, 4.0, 4.95, a, b);
    for (const s of [-1, 1]) {
      B(10.3, 11.3, 4.1, 4.7, s * 2.5 - 0.06, s * 2.5 + 0.06, M.glass);
      B(6.4, 7.4, 1.35, 3.3, s * 2.56 - 0.03, s * 2.56 + 0.03, D);
      for (let n = 0; n < 5; n++) add(new THREE.SphereGeometry(0.17, 10, 8), M.glass, (5 - n * 2.4) / k, 3.9 / k, s * 2.54 / k, 0, 0, 0, [1, 1, 0.25]);
      wing(s, 0.6, y + 2.6, 0.2, 18.4, 4.3, 1.9, 0.62, 1.5, -0.45, G);
      for (const [z, r] of [[5.0, 0.8], [10.8, 0.72]]) {
        const ey = y + 2.35 - z * 0.022;
        cylX(r * 0.7, 3.4, D, 2.5, ey, s * z, r); add(new THREE.ConeGeometry(r * 0.7, 1.7, 18), D, -0.05, ey, s * z, 0, 0, X); cylX(r, 0.35, M.dark, 4.35, ey, s * z, r * 0.6);
        prop(4.6, ey, s * z, 8, 2.15, 0.3, M.dark);
      }
      ball(3.3, 0.85, 0.62, G, -0.9, 1.2, s * 2.74); for (const x of [0.7, -0.75, -2.2]) wheel(x, s * 2.68, 0.52, 0.5);   // Fahrwerksgondeln
      wing(s, -13.6, y + 6.6, 0, 5.4, 2.7, 1.3, 0.3, 1.3, 0, G);
      add(new THREE.SphereGeometry(0.13, 8, 6), s < 0 ? M.lampR : M.lampG, -0.3, y + 2.16, s * 18.45);
    }
    box(5.4, 0.7, 3.6, G, 0.6, y + 2.68, 0);   // Flügelkasten auf dem Rumpf
    fin(-11.6, y + 2.4, 4.6, 2.7, 4.5, 2.0, 0.36, G);
    box(0.22, 1.0, 0.22, M.metal, 8.6, 0.7, 0); for (const d of [-0.26, 0.26]) wheel(8.6, d, 0.42, 0.26);
    const m = K.done();
    // Heckklappe: dreht sich am Scharnier (x = -7), zeigt nach hinten
    const rp = [], rb = (w, h, d, mat, x, yy, z) => rp.push({ geo: new THREE.BoxGeometry(w, h, d), mat, p: [x, yy, z], r: [0, 0, 0] });
    rb(6.5, 0.1, 3.9, M.deck, -3.25, -0.05, 0); rb(6.4, 0.1, 3.9, G, -3.2, -0.15, 0);
    for (let n = 0; n < 11; n++) rb(0.06, 0.03, 3.6, M.metal, -0.5 - n * 0.57, 0.01, 0); for (const z of [-1.9, 1.9]) rb(6.4, 0.14, 0.08, M.tip, -3.2, 0.02, z);
    const ramp = new THREE.Group(); ramp.position.set(-7, 1.17, 0); ramp.rotation.z = -0.395; ramp.add(partsToGroup(rp, true)); m.root.add(ramp); m.ramp = ramp;
    return m;
  }

  /* --- 3) Kleinflugzeug: weiß-roter Hochdecker mit Streben, Propeller und festem Fahrwerk --- */
  function trainer() {
    const K = kit(1), { add, box, cylX, ball, wheel, wing, fin, prop, pane } = K;
    cylX(0.6, 2.9, M.white, 0.35, 1.25, 0, 0.6); add(new THREE.CylinderGeometry(0.6, 0.2, 4.0, 22), M.white, -3.05, 1.38, 0, 0, 0, -X - 0.065);
    cylX(0.6, 1.25, M.red, 2.4, 1.25, 0, 0.44); ball(0.42, 0.44, 0.44, M.white, 2.98, 1.25, 0);
    box(2.3, 0.72, 1.02, M.white, -0.15, 1.82, 0); box(0.07, 0.8, 0.98, M.glass, 1.2, 1.78, 0, 0, 0, 0.62); box(0.07, 0.66, 0.9, M.glass, -1.42, 1.8, 0, 0, 0, -0.75);
    for (const s of [-1, 1]) {
      box(0.95, 0.5, 0.04, M.glass, 0.4, 1.86, s * 0.515); box(0.85, 0.46, 0.04, M.glass, -0.65, 1.86, s * 0.515); box(5.2, 0.12, 0.05, M.red, -0.6, 1.28, s * 0.585);
      wing(s, 0.25, 2.27, 0, 5.4, 1.6, 1.15, 0.2, 0.1, 0.18, M.white); wing(s, 0.16, 2.44, 4.75, 5.45, 1.24, 1.1, 0.19, 0.03, 0.03, M.red);
      box(0.12, 2.35, 0.05, M.dark, 0.3, 1.62, s * 1.42, s * 0.98);           // Flügelstrebe
      box(0.1, 0.95, 0.08, M.white, -0.05, 0.68, s * 0.82, -s * 0.85);
      wheel(-0.05, s * 1.15, 0.3, 0.2); ball(0.46, 0.2, 0.17, M.red, -0.05, 0.42, s * 1.15);
      wing(s, -4.75, 1.52, 0.05, 1.7, 0.95, 0.7, 0.1, 0.12, 0, M.white);
      add(new THREE.SphereGeometry(0.07, 8, 6), s < 0 ? M.lampR : M.lampG, 0.2, 2.46, s * 5.5);
    }
    fin(-4.6, 1.5, 1.3, 0.65, 1.5, 0.75, 0.1, M.red);
    box(0.08, 0.75, 0.08, M.dark, 2.3, 0.62, 0); wheel(2.3, 0, 0.26, 0.18);
    prop(3.42, 1.25, 0, 2, 0.98, 0.17, M.red);
    return K.done();
  }

  window.makeSmallPlane = () => trainer();   // vehicles.js nimmt dieses Modell, wenn es da ist
  if (window.makeBigPlane) window.makeBigPlane = (i, type) => type === 'p4' ? transporter() : airliner();
})();