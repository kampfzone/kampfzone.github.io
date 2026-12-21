'use strict';
/* ======================= Flugplätze + große Propellerflugzeuge (Karten „Welt“ und „Veitsbronn“) =======================
   Wird VOR core.js geladen (Daten + ebene Pisten im Gelände), gebaut wird nach map.js mit buildAirfields().
   - Pisten sind wirklich eben: auf Veitsbronn liefert krepH() auf der Piste eine feste Höhe (sanfte Böschung rundherum),
     darüber liegt ein eigenes Pistennetz. Die Kartendaten (veitsbronn-data, map-veitsbronn) bleiben unverändert.
   - Kleine Plätze: Kleinflugzeuge. Große Flughäfen: zusätzlich „Kranich“ (zweimotorig) und „Albatros“ (viermotoriger Frachter).
   - Alle Flugzeuge stehen in MAP_VEHICLES → für alle Spieler gleich. Keine Jets. Eigene Modelle aus einfachen Formen. */
(function () {
  let MID = 'tokio'; try { MID = new URLSearchParams(location.search).get('map') || 'tokio'; } catch (e) {}
  // a/b = Pistenenden [x, z], w = Pistenbreite, big = großer Flughafen (alle Flugzeuge), asph = Asphalt (sonst Gras)
  // ex = existiert schon in der Karte (nur Flugzeuge/Daten ergänzen), side = Vorfeld-Seite (+1/-1), planes = zusätzliche Flugzeuge
  const DATA = {
    welt: [
      { id: 'w_fh', name: 'Flughafen Kampfzone', a: [530, 300], b: [1015, 300], w: 45, big: 1, asph: 1, ex: 1, load: [600, 198],
        planes: [{ c: 'p4', x: 640, z: 312, yaw: 0 }, { c: 'p2', x: 900, z: 288, yaw: Math.PI }] },
      { id: 'w_mil', name: 'Frachtbasis (Militärflugplatz)', a: [1605, 300], b: [1605, -300], w: 40, big: 1, asph: 1, ex: 1, load: [1560, 120],
        planes: [{ c: 'p4', x: 1605, z: 190, yaw: Math.PI / 2 }, { c: 'p2', x: 1605, z: -250, yaw: -Math.PI / 2 }] },
      { id: 'w_sued', name: 'Flugfeld Südwiese', a: [565, 620], b: [875, 620], w: 26, side: 1, planes: 2 },
      { id: 'w_stadt', name: 'Flugplatz Südstadt', a: [485, 1140], b: [795, 1140], w: 26, side: -1, planes: 2 },
    ],
    veitsbronn: [
      { id: 'v_seck', name: 'Segelflugplatz Seckendorf', a: [-1452, 3733], b: [-2078, 3772], w: 30, ex: 1, load: [-1500, 3765], side: -1, apron: 12 },
      { id: 'v_zenn', name: 'Verkehrsflughafen Zenntal', a: [-2750, 900], b: [-1850, 900], w: 45, big: 1, asph: 1, side: 1, apron: 55,
        planes: [{ c: 'p4', s: 90, q: 1 }, { c: 'p2', s: 150, q: 1 }, { c: 'plane', s: 200, q: 1 }, { c: 'plane', s: 225, q: 1 }] },
      { id: 'v_lz', name: 'Flugplatz Langenzenn-West', a: [-7565, 2400], b: [-7235, 2400], w: 26, side: 1, planes: 2 },
      { id: 'v_cad', name: 'Flugplatz Cadolzburg-Süd', a: [-1465, 5000], b: [-1135, 5000], w: 26, side: -1, planes: 2 },
      { id: 'v_ost', name: 'Flugplatz Veitsbronn-Ost', a: [83, 2383], b: [317, 2617], w: 26, side: 1, planes: 2 },
    ],
  };
  const AF = DATA[MID] || [];
  window.AIRFIELDS = AF;
  for (const f of AF) {
    const dx = f.b[0] - f.a[0], dz = f.b[1] - f.a[1];
    f.L = Math.hypot(dx, dz); f.ux = dx / f.L; f.uz = dz / f.L; f.nx = -f.uz; f.nz = f.ux;
    f.side = f.side || 1; f.apron = f.apron || 32;
    f.hw = f.w / 2 + 6;                      // eben: Piste + Randstreifen
    f.yaw = Math.atan2(-f.uz, f.ux);         // Startrichtung a → b
    f.P = (s, q) => [f.a[0] + f.ux * s + f.nx * q, f.a[1] + f.uz * s + f.nz * q];
    f.loc = (x, z) => { const rx = x - f.a[0], rz = z - f.a[1]; return [rx * f.ux + rz * f.uz, rx * f.nx + rz * f.nz]; };
    if (!f.load) f.load = f.P(60, f.side * (f.w / 2 + f.apron * 0.55));
    f.cx = (f.a[0] + f.b[0]) / 2; f.cz = (f.a[1] + f.b[1]) / 2;
  }
  // Abstand außerhalb der ebenen Fläche (0 = drauf); Vorfeld liegt auf der Seite „side“
  const outside = (f, s, q) => {
    const ds = Math.max(-20 - s, s - f.L - 20, 0);
    const lo = f.side > 0 ? -f.hw : -(f.hw + f.apron), hi = f.side > 0 ? f.hw + f.apron : f.hw;
    const dq = Math.max(lo - q, q - hi, 0);
    return Math.hypot(ds, dq);
  };
  const BLEND = 30;
  const sst = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

  /* --- Veitsbronn: Gelände auf den neuen Plätzen einebnen (nur die Höhenabfrage, die Kartendaten bleiben unverändert) --- */
  if (MID === 'veitsbronn' && window.krepH) {
    const raw = window.krepH, NEW = AF;   // auch Seckendorf (war buckelig) wird eben
    for (const f of NEW) {   // feste Höhe = höchster Punkt der Fläche (nur auffüllen, nie abgraben → nichts schaut heraus)
      let mx = -1e9;
      for (let s = -20; s <= f.L + 20; s += 6) for (let q = -(f.hw + f.apron); q <= f.hw + f.apron; q += 4) mx = Math.max(mx, raw(...f.P(s, q)));
      f.Y = mx + 0.15;
      f.bx0 = Math.min(f.a[0], f.b[0]) - f.hw - f.apron - BLEND - 25; f.bx1 = Math.max(f.a[0], f.b[0]) + f.hw + f.apron + BLEND + 25;
      f.bz0 = Math.min(f.a[1], f.b[1]) - f.hw - f.apron - BLEND - 25; f.bz1 = Math.max(f.a[1], f.b[1]) + f.hw + f.apron + BLEND + 25;
    }
    const flatH = (x, z) => {
      const h = raw(x, z);
      for (const f of NEW) {
        if (x < f.bx0 || x > f.bx1 || z < f.bz0 || z > f.bz1) continue;
        const [s, q] = f.loc(x, z), d = outside(f, s, q);
        if (d < BLEND) { const t = sst(d / BLEND); return Math.max(h, f.Y * (1 - t) + h * t); }
      }
      return h;
    };
    window.krepH = flatH; window.krepHRaw = raw;
    // Bäume auf den Plätzen weg (nur im Speicher)
    const TRW = window.VEITS_TREES;
    if (TRW) for (let i = 0; i < TRW.length; i += 4) {
      const x = TRW[i] / 2, z = TRW[i + 1] / 2;
      for (const f of NEW) { if (x < f.bx0 || x > f.bx1 || z < f.bz0 || z > f.bz1) continue; const [s, q] = f.loc(x, z); if (outside(f, s, q) < BLEND + 4) { TRW[i + 3] = 0; break; } }
    }
    // Asphaltpiste = Straße (LKW/Autos fahren dort normal schnell)
    const onR = window.krepOnRoad;
    if (onR) window.krepOnRoad = (x, z) => {
      if (onR(x, z)) return true;
      for (const f of NEW) { if (!f.asph || x < f.bx0 || x > f.bx1 || z < f.bz0 || z > f.bz1) continue; const [s, q] = f.loc(x, z); if (outside(f, s, q) === 0) return true; }
      return false;
    };
  }

  /* --- große Flugzeuge: Flugwerte und Modell --- */
  // P: stall/rot = Abhebe-Tempo (m/s), vmax, thrust (Beschleunigung), agil = Wendigkeit, bank = max. Querlage, crashVy = härteste Landung
  window.BIGPLANE = {
    p2: { name: 'Kranich (zweimotorig)', short: 'Kranich', cls: 2, enter: 9, agil: 0.62, bank: 0.7, crashVy: -5,
      P: { stall: 30, rot: 32, vmax: 78, thrust: 3.6, ceil: 420 } },
    p4: { name: 'Albatros (viermotoriger Frachter)', short: 'Albatros', cls: 3, enter: 14, agil: 0.42, bank: 0.55, crashVy: -4.2,
      P: { stall: 34, rot: 37, vmax: 86, thrust: 3.15, ceil: 480 } },
  };
  for (const f of ['p2', 'p4']) { const bp = BIGPLANE[f]; let K = null;   // Kamera/Sitz: erst später (VK kommt aus vehicles.js)
    Object.defineProperty(bp, 'K', { get: () => K || (K = Object.assign({}, VK.plane, { name: bp.short, camD: f === 'p4' ? 36 : 22, camH: f === 'p4' ? 9 : 5.5, up: f === 'p4' ? 2.6 : 1.6, exitSide: f === 'p4' ? 6 : 4.5, farDraw: 700 })) }); }
  const FWD = new THREE.MeshStandardMaterial({ color: 0x4a4e54, roughness: 0.6, metalness: 0.4 });
  const GLASS = new THREE.MeshStandardMaterial({ color: 0x1d2a36, roughness: 0.1, metalness: 0.6 });
  const TIRE_M = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 });
  const BODY_COLS = { p2: [0xf2f2ee, 0x1f5fe0], p4: [0xd9dbd6, 0x2d5a3a] };
  window.makeBigPlane = function (i, type) {
    const big = type === 'p4', [cw, cs] = BODY_COLS[type];
    const W = new THREE.MeshStandardMaterial({ color: cw, roughness: 0.45, metalness: 0.25 }), C = new THREE.MeshStandardMaterial({ color: [cs, 0xc8102e, 0xffb300][i % 3], roughness: 0.4, metalness: 0.2 });
    const k = big ? 1.75 : 1;   // Maßstab
    const root = new THREE.Group(); root.rotation.order = 'YXZ';
    const parts = [];
    const add = (geo, mat, p, r = [0, 0, 0], s) => parts.push({ geo, mat, p, r, s });
    const box = (w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) => add(new THREE.BoxGeometry(w, h, d), mat, [x, y, z], [rx, ry, rz]);
    const R = 1.05 * k, Lf = 13 * k, yc = 1.6 * k + (big ? 0.6 : 0);
    // Rumpf (Zylinder), Nase (Halbkugel), Heck (Kegel nach oben gezogen)
    add(new THREE.CylinderGeometry(R, R, Lf, 18), W, [0, yc, 0], [0, 0, Math.PI / 2]);
    add(new THREE.SphereGeometry(R, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), W, [Lf / 2, yc, 0], [0, 0, -Math.PI / 2], [1.3, 1, 1]);
    add(new THREE.CylinderGeometry(R * 0.28, R, 7 * k, 18), W, [-Lf / 2 - 3.5 * k, yc + 0.55 * k, 0], [0, 0, Math.PI / 2 - 0.16]);
    box(Lf + 2 * k, 0.28 * k, 2 * R + 0.02, C, 0.5 * k, yc - 0.15 * k, 0);                                   // Zierstreifen
    box(1.3 * k, 0.55 * k, 1.4 * k, GLASS, Lf / 2 + 0.55 * k, yc + 0.45 * k, 0, 0, 0, -0.5);               // Cockpitscheibe
    for (let n = 0; n < (big ? 9 : 6); n++) for (const sd of [-1, 1]) box(0.45 * k, 0.4 * k, 0.05, GLASS, Lf / 2 - 2.6 * k - n * 1.25 * k, yc + 0.35 * k, sd * (R + 0.01));   // Fenster
    // Hochdecker-Flügel, Leitwerk (T-Leitwerk beim Frachter)
    const span = big ? 40 : 22, wy = yc + R * 0.95, chord = 2.6 * k;
    box(chord, 0.32 * k, span, W, 0.8 * k, wy, 0);
    for (const sd of [-1, 1]) box(chord + 0.02, 0.34 * k, 1.2 * k, C, 0.8 * k, wy, sd * (span / 2 - 0.6 * k));
    const tx = -Lf / 2 - 6.2 * k;
    box(2.4 * k, 3.4 * k, 0.28 * k, C, tx, yc + 2.4 * k, 0, 0, 0, 0.35);                                      // Seitenleitwerk
    box(2.2 * k, 0.22 * k, (big ? 6.4 : 7.5) * k, W, tx - 0.2 * k, big ? yc + 4.0 * k : yc + 0.9 * k, 0);    // Höhenleitwerk
    // Motoren mit Propellern
    const engZ = big ? [-12.5, -6.2, 6.2, 12.5] : [-3.6, 3.6], props = [];
    for (const z of engZ) {
      add(new THREE.CylinderGeometry(0.55 * k * (big ? 0.75 : 1), 0.45 * k * (big ? 0.75 : 1), 3 * k, 14), FWD, [1.6 * k, wy - 0.45 * k, z], [0, 0, Math.PI / 2]);
      add(new THREE.ConeGeometry(0.28 * k, 0.6 * k, 12), FWD, [3.35 * k, wy - 0.45 * k, z], [0, 0, -Math.PI / 2]);
      const pr = new THREE.Group(); pr.position.set(3.3 * k, wy - 0.45 * k, z); root.add(pr);
      const bl = (big ? 2.1 : 1.6) * k;
      pr.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, bl * 2, 0.22), FWD));
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, bl * 2), FWD); pr.add(b2);
      props.push(pr);
    }
    // Fahrwerk: Bugrad + Hauptfahrwerk in Gondeln am Rumpf (Räder berühren y = 0)
    const wr = (big ? 0.6 : 0.45) * k;
    add(new THREE.CylinderGeometry(wr, wr, 0.35 * k, 14), TIRE_M, [Lf / 2 - 1.2 * k, wr, 0], [Math.PI / 2, 0, 0]);
    box(0.18 * k, yc - R - wr + 0.4, 0.18 * k, FWD, Lf / 2 - 1.2 * k, wr + (yc - R - wr) / 2 + 0.2, 0);
    for (const sd of [-1, 1]) {
      for (const ax of big ? [-1.2, 0.6] : [-0.4]) add(new THREE.CylinderGeometry(wr, wr, 0.4 * k, 14), TIRE_M, [ax * k, wr, sd * (R + 0.35 * k)], [Math.PI / 2, 0, 0]);
      box((big ? 3.6 : 2.2) * k, 0.9 * k, 0.6 * k, W, -0.3 * k, yc - R + 0.2 * k, sd * (R + 0.2 * k));
    }
    if (big) box(4.4, 0.15, 3.2, FWD, -Lf / 2 - 2.6 * k, yc - R * 0.6, 0, 0, 0, 0.25);   // Heckrampe (Frachter)
    const g = (typeof partsToGroup === 'function') ? partsToGroup(parts, true) : (() => { const gg = new THREE.Group(); for (const p of parts) { const m = new THREE.Mesh(p.geo, p.mat); m.position.set(...p.p); m.rotation.set(...p.r); if (p.s) m.scale.set(...p.s); gg.add(m); } return gg; })();
    root.add(g);
    scene.add(root);
    const dummy = new THREE.Group();
    return { root, spinners: [], fronts: [], prop: props[0], props: props.slice(1), steer: dummy, stand: dummy, wf: dummy, wr: dummy, plane: true };
  };

  /* --- nach dem Kartenbau: Pisten, Gebäude, Flugzeuge --- */
  window.buildAirfields = function () {
    if (!AF.length || typeof scene === 'undefined') return;
    const GH = (x, z) => groundH(x, z, 500);

    // Pistenbild: Gras oder Asphalt mit Mittellinie (Kachel = 60 m Länge)
    const runwayTex = asph => {
      const c = document.createElement('canvas'); c.width = 128; c.height = 512; const g = c.getContext('2d');
      g.fillStyle = asph ? '#3f4245' : '#5f8a37'; g.fillRect(0, 0, 128, 512);
      for (let n = 0; n < 1400; n++) { const l = Math.random() * 40 - 20; g.fillStyle = asph ? `rgba(${120 + l},${120 + l},${120 + l},.25)` : `rgba(${70 + l},${110 + l},${40 + l},.5)`; g.fillRect(Math.random() * 128, Math.random() * 512, 2, 2); }
      if (asph) { g.fillStyle = '#eeeeea'; g.fillRect(62, 0, 4, 300); g.fillRect(3, 0, 3, 512); g.fillRect(122, 0, 3, 512); }
      else { g.fillStyle = 'rgba(140,180,90,.35)'; g.fillRect(0, 0, 64, 512); }   // Mähstreifen
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
    };
    const TEX = { a: runwayTex(true), g: runwayTex(false) };
    const MW = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.6 }), MO = new THREE.MeshStandardMaterial({ color: 0xf07020, roughness: 0.6 });
    const HALL = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.7, metalness: 0.3 }), DOOR = new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.8 });
    const APRON = new THREE.MeshStandardMaterial({ color: 0x8a8c88, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const signTex = (txt) => {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d');
      g.fillStyle = '#0d2b52'; g.fillRect(0, 0, 1024, 128); g.fillStyle = '#fff'; g.font = 'bold 64px Arial'; g.textAlign = 'center'; g.fillText('✈ ' + txt.toUpperCase().slice(0, 26), 512, 88);
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
    };
    const strip = (f, s0, s1, q0, q1, mat, lift, uvLen) => {   // Band entlang der Piste, folgt der (ebenen) Höhe
      const pos = [], uv = [], idx = [], ns = Math.max(1, Math.ceil((s1 - s0) / 8)), nq = Math.max(1, Math.ceil((q1 - q0) / 6));
      for (let i = 0; i <= ns; i++) for (let j = 0; j <= nq; j++) {
        const s = s0 + (s1 - s0) * i / ns, q = q0 + (q1 - q0) * j / nq, [x, z] = f.P(s, q);
        pos.push(x, GH(x, z) + lift, z); uv.push(j / nq, uvLen ? s / uvLen : s / 10);
      }
      for (let i = 0; i < ns; i++) for (let j = 0; j < nq; j++) { const a = i * (nq + 1) + j, b = a + nq + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const n = g.attributes.normal; if (n.getY(0) < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
      g.setAttribute('uv2', g.attributes.uv);
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m); return m;
    };
    const lowGfx = () => { try { return /kartoffel|low|niedrig/i.test(String(window.GFX && (GFX.level || GFX.q) || localStorage.getItem('kz_gfx') || '')); } catch (e) { return false; } };
    for (const f of AF) {
      if (MID === 'veitsbronn') {   // Böschung + Vorfeld (Gras) über dem eingeebneten Gelände
        const grass = new THREE.MeshStandardMaterial({ map: TEX.g, roughness: 0.95, color: 0xb8c8a8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
        {
          const qa = f.side > 0 ? -(f.hw + BLEND) : -(f.hw + f.apron + BLEND), qb = f.side > 0 ? f.hw + f.apron + BLEND : f.hw + BLEND;
          strip(f, -20 - BLEND, f.L + 20 + BLEND, qa, qb, grass, f.ex ? 0.01 : 0.06);   // Seckendorf: die alte gemähte Piste liegt darüber
        }
      }
      if (!f.ex) {
        const rw = new THREE.MeshStandardMaterial({ map: f.asph ? TEX.a : TEX.g, roughness: f.asph ? 0.85 : 0.95, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
        strip(f, 0, f.L, -f.w / 2, f.w / 2, rw, 0.1, 60);
        // Vorfeld (Beton) vor der Halle
        const q0 = f.side * (f.w / 2 + 6), q1 = f.side * (f.w / 2 + f.apron);
        strip(f, 20, f.big ? 260 : 110, Math.min(q0, q1), Math.max(q0, q1), APRON, 0.12, 0);
        // Randmarken alle 50 m, Schwellen
        for (let s = 0; s <= f.L; s += 50) for (const sd of [-1, 1]) {
          const [x, z] = f.P(s, sd * (f.w / 2 + 1)); const m = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.35, 0.5), (s / 50) % 2 ? MO : MW);
          m.position.set(x, GH(x, z) + 0.18, z); m.rotation.y = f.yaw; scene.add(m);
        }
        for (const s of [6, f.L - 6]) for (let q = -f.w / 2 + 3; q <= f.w / 2 - 3; q += 3) {
          const [x, z] = f.P(s, q); const m = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.05, 1.1), MW); m.position.set(x, GH(x, z) + 0.13, z); m.rotation.y = f.yaw; scene.add(m);
        }
        // Halle mit Namensschild, Windsack
        { const hw = f.big ? 46 : 22, hd = f.big ? 30 : 16, hh = f.big ? 12 : 7, [x, z] = f.P(f.big ? 320 : 150, f.side * (f.w / 2 + f.apron - hd / 2 - 2)), y = GH(x, z);
          const hall = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, hd), HALL); hall.position.set(x, y + hh / 2, z); hall.rotation.y = f.yaw; hall.castShadow = hall.receiveShadow = true; scene.add(hall);
          const door = new THREE.Mesh(new THREE.PlaneGeometry(hw * 0.8, hh * 0.75), DOOR); const [dx, dz] = f.P(f.big ? 320 : 150, f.side * (f.w / 2 + f.apron - hd - 2 - 0.05) + 0);
          door.position.set(dx, y + hh * 0.375, dz); door.rotation.y = f.yaw + (f.side > 0 ? Math.PI : 0); scene.add(door);
          const sg = new THREE.Mesh(new THREE.PlaneGeometry(hw * 0.9, hw * 0.11), new THREE.MeshBasicMaterial({ map: signTex(f.name) })); sg.position.set(dx, y + hh * 0.88, dz); sg.rotation.y = door.rotation.y; scene.add(sg);
          if (typeof boxes !== 'undefined') { const c = Math.abs(Math.cos(f.yaw)), sn = Math.abs(Math.sin(f.yaw)), ex = (hw * c + hd * sn) / 2 * (Math.min(c, sn) > 0.3 ? 0.75 : 1), ez = (hw * sn + hd * c) / 2 * (Math.min(c, sn) > 0.3 ? 0.75 : 1);
            boxes.push(new THREE.Box3(new THREE.Vector3(x - ex, y, z - ez), new THREE.Vector3(x + ex, y + hh, z + ez))); } }
        { const [x, z] = f.P(f.L * 0.5, -f.side * (f.w / 2 + 14)), y = GH(x, z);
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 6, 8), MW); pole.position.set(x, y + 3, z); scene.add(pole);
          const sock = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.6, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0xff6a00, roughness: 0.8, side: THREE.DoubleSide }));
          sock.rotation.z = Math.PI / 2 + 0.25; sock.position.set(x + 1.3, y + 5.6, z); scene.add(sock); }
        // Befeuerung nur bei guter Grafik
        if (f.asph && !lowGfx()) { const L = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2c0, emissiveIntensity: 1.2 });
          for (let s = 5; s <= f.L - 5; s += 45) for (const sd of [-1, 1]) { const [x, z] = f.P(s, sd * (f.w / 2 + 2)); const m = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.3, 0.35), L); m.position.set(x, GH(x, z) + 0.15, z); scene.add(m); } }
        // kleine Kisten (Bäume, Pfosten) auf der Fläche entfernen
        if (typeof boxes !== 'undefined') {
          const kill = b => { const x = (b.min.x + b.max.x) / 2, z = (b.min.z + b.max.z) / 2; if ((b.max.x - b.min.x) * (b.max.z - b.min.z) > 9) return false; const [s, q] = f.loc(x, z); return outside(f, s, q) < 4; };
          const keep = boxes.filter(b => !kill(b)); if (keep.length !== boxes.length) { boxes.length = 0; for (const b of keep) boxes.push(b); }
          if (typeof TREE_BOXES !== 'undefined') { const k2 = TREE_BOXES.filter(b => !kill(b)); TREE_BOXES.length = 0; for (const b of k2) TREE_BOXES.push(b); }
        }
        if (window.MAP_STREETS && f.asph) { const xs = [f.a[0], f.b[0]], zs = [f.a[1], f.b[1]]; MAP_STREETS.push([Math.min(...xs) - f.w / 2, Math.min(...zs) - f.w / 2, Math.max(...xs) + f.w / 2, Math.max(...zs) + f.w / 2]); }
      }
      // Flugzeuge
      const list = typeof f.planes === 'number' ? Array.from({ length: f.planes }, (_, k) => ({ c: 'plane', s: 40 + k * 22, q: 1 })) : (f.planes || []);
      for (const p of list) {
        let x = p.x, z = p.z, yaw = p.yaw;
        if (x === undefined) { const span = p.c === 'p4' ? 40 : p.c === 'p2' ? 22 : 11; [x, z] = f.P(p.s, f.side * (f.w / 2 + 6 + span / 2 + 2)); yaw = f.yaw; }
        const v = { x, z, y: GH(x, z) + 0.3, yaw, kind: 'plane' }; if (p.c !== 'plane') v.ctype = p.c;
        MAP_VEHICLES.push(v);
      }
    }
  };
})();
