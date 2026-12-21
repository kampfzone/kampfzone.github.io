'use strict';
/* ======================= Spedition, Teil 2: Auflieger, Frachtmarkt, eigene Firma =======================
   P = Spedition (Frachtmarkt + Firma) · Q = Auflieger an-/abkuppeln · J = Auftrag abbrechen
   Ablauf: Auftrag annehmen → Navi führt zum Auflieger → rückwärts ransetzen, Q → zum Ziel fahren → im Zielbereich anhalten, Q.
   Lohn nach Strecke, Fracht und Schaden, Bonus bei pünktlicher Lieferung. Firma: gründen, Garagen, LKW, Fahrer (verdienen nebenbei).
   Alles nur bei dir (localStorage „kz_company“), Geld = deine Coins. Auflieger sehen nur bei dir (nicht übers Netz). */
(function () {
  const DEP = window.TRUCK_DEPOTS || [];
  if (!DEP.length || typeof vehicles === 'undefined') return;   // Karte ohne Depots (Tokio, Hafen …)
  const $id = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const T = TRK_TYPES;
  const depById = id => DEP.find(d => d.id === id);

  /* ---------- LKW-Fahrverhalten (Auto-Physik, schwer, langsam, großer Wendekreis) ---------- */
  CAR_TYPES.truck = { name: 'Sattelzug', info: 'schwer, max. 90 km/h (Tuning bis 160) – Q = Auflieger an-/abkuppeln · P = Spedition',
    p: { m: 8000, a: 1.9, b: 1.9, h: 1.1, Iz: 32000, muF: 0.95, muR: 1.02, BF: 7, BR: 8, P: 300000, Fmax: 24000, drag: 3.6, roll: 900,
      brake: 0.55, maxSteer: 0.5, steerFade: 16, spinCap: 0.5, assist: 2, mw: 420, rev: 25, pull: 3, tc: 0.6 } };
  VK.truck = Object.assign({}, VK.car, { name: 'LKW', back: -1.55, up: 0, r: 1.6, h: 3.6, camD: 14, camH: 4.6, eyeUp: 2.98, eyeF: 0, eyeSide: -0.6,
    exitSide: 2.6, exitBack: 5.2, enter: 4.8, farDraw: 260 });
  const isTruckV = v => v && v.kind === 'car' && v.ctype === 'truck';
  const inTruck = () => ride.v >= 0 && isTruckV(vehicles[ride.v]);

  /* ---------- Firma (gespeichert) ---------- */
  const CO_KEY = 'kz_company';
  const CO = { founded: false, name: '', color: '#d81e2c', hq: null, garages: {}, trucks: 1, drivers: [], stats: { jobs: 0, km: 0, earned: 0, drv: 0, dmg: 0, late: 0 } };
  try { const s = JSON.parse(localStorage.getItem(CO_KEY) || 'null'); if (s) { Object.assign(CO, s); CO.stats = Object.assign({ jobs: 0, km: 0, earned: 0, drv: 0, dmg: 0, late: 0 }, s.stats || {}); } } catch (e) {}
  const coSave = () => { try { localStorage.setItem(CO_KEY, JSON.stringify(CO)); } catch (e) {} };
  const PRICE = { garages: [1000, 15000, 40000, 80000, 150000, 250000], up: [0, 6000, 15000], truck: 4000, hire: 1500 };
  const garagePrice = () => PRICE.garages[Math.min(PRICE.garages.length - 1, Object.keys(CO.garages).length)];
  const SLOTS = [0, 2, 4, 6];   // Stellplätze je Garagenstufe
  // Bauplätze für Garagen (an Gewerbegebieten)
  const GSPOTS = ({ veitsbronn: ['hof', 'get1', 'bau2', 'fab1', 'fab2', 'sup3'], welt: ['hof', 'get1', 'fab1', 'bau1'] }[MAP_ID] || []).filter(id => DEP.some(d => d.id === id));
  const slots = () => Object.values(CO.garages).reduce((a, l) => a + SLOTS[l], 0);
  const DRV_NAMES = ['Jonas', 'Mia', 'Hakan', 'Lea', 'Uwe', 'Sabine', 'Murat', 'Petra', 'Kevin', 'Anja', 'Dieter', 'Elif', 'Tobias', 'Nadine', 'Bernd', 'Svetlana', 'Ralf', 'Julia'];
  const pay = n => { if (shopState.coins < n) { showMsg(`Zu wenig Coins (${fmt(n)} nötig)`); if (window.sndBeep) sndBeep(220, 0.15, 0.1, 'square'); return false; }
    shopState.coins -= n; saveShop(); updateCoins(true); return true; };
  const earn = n => { shopState.coins += n; saveShop(); updateCoins(true); };
  function paintTrucks() {   // LKW in Firmenfarbe
    if (!CO.founded) return;
    for (const v of vehicles) if (isTruckV(v) && v.mesh.paint) v.mesh.paint.color.set(CO.color);
  }
  paintTrucks();

  /* ---------- Fracht ---------- */
  const CARGO = [
    { n: 'Getränkekisten', t: 14, r: 1.0, tr: 'box', src: ['getraenke'], dst: ['supermarkt', 'tankstelle'] },
    { n: 'Leergut', t: 7, r: 0.8, tr: 'box', src: ['supermarkt', 'tankstelle'], dst: ['getraenke'] },
    { n: 'Getreide', t: 22, r: 0.95, tr: 'box', src: ['bauer'], dst: ['fabrik', 'biogas'] },
    { n: 'Kartoffeln', t: 18, r: 0.95, tr: 'box', src: ['bauer'], dst: ['supermarkt', 'fabrik'] },
    { n: 'Milch', t: 20, r: 1.2, tr: 'tank', src: ['bauer'], dst: ['fabrik', 'supermarkt'] },
    { n: 'Zement', t: 24, r: 1.1, tr: 'box', src: ['baustoff'], dst: ['fabrik', 'bauer', 'saegewerk'] },
    { n: 'Ziegelsteine', t: 22, r: 1.05, tr: 'flat', src: ['baustoff'], dst: ['bauer', 'fabrik', 'supermarkt'] },
    { n: 'Maschinenteile', t: 11, r: 1.45, tr: 'flat', src: ['fabrik'], dst: ['baustoff', 'bauer', 'saegewerk', 'biogas'] },
    { n: 'Kühlware', t: 15, r: 1.35, tr: 'box', src: ['fabrik'], dst: ['supermarkt', 'tankstelle'] },
    { n: 'Diesel', t: 25, r: 1.55, tr: 'tank', src: ['fabrik', 'biogas'], dst: ['tankstelle', 'bauer'] },
    { n: 'Holzbretter', t: 20, r: 1.0, tr: 'flat', src: ['saegewerk'], dst: ['baustoff', 'fabrik'] },
    { n: 'Dünger', t: 19, r: 0.9, tr: 'box', src: ['biogas', 'fabrik'], dst: ['bauer'] },
    { n: 'Paletten (leer)', t: 6, r: 0.75, tr: 'flat', src: ['supermarkt', 'getraenke'], dst: ['fabrik', 'saegewerk'] },
    { n: 'Pakete', t: 9, r: 1.25, tr: 'box', src: ['spedition'], dst: ['supermarkt', 'tankstelle', 'fabrik', 'baustoff'] },
    { n: 'Möbel', t: 10, r: 1.3, tr: 'box', src: ['saegewerk', 'fabrik'], dst: ['spedition', 'supermarkt'] },
    { n: 'Kies und Sand', t: 26, r: 0.85, tr: 'flat', src: ['baustoff'], dst: ['bauer', 'fabrik', 'biogas'] },
    { n: 'Heu', t: 12, r: 0.8, tr: 'flat', src: ['bauer'], dst: ['bauer', 'biogas'] },
    { n: 'Rundholz', t: 24, r: 1.0, tr: 'flat', src: ['bauer'], dst: ['saegewerk'] },
    { n: 'Heizöl', t: 22, r: 1.4, tr: 'tank', src: ['tankstelle'], dst: ['bauer', 'supermarkt'] },
  ];
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const MKT = { offers: [], t: 0 };
  function genOffers() {
    const out = [], tries = 300;
    for (let k = 0; k < tries && out.length < 9; k++) {
      const c = CARGO[Math.random() * CARGO.length | 0];
      const S = DEP.filter(d => c.src.includes(d.type)), D = DEP.filter(d => c.dst.includes(d.type));
      if (!S.length || !D.length) continue;
      const a = S[Math.random() * S.length | 0], b = D[Math.random() * D.length | 0];
      if (a === b || dist(a, b) < 250 || out.some(o => o.a === a.id && o.b === b.id)) continue;
      const m = dist(a, b) * 1.3, km = m / 1000, t = Math.round(c.t * (0.8 + Math.random() * 0.4));
      const reward = Math.round((180 + km * 200) * c.r * (1 + t / 35) / 10) * 10;
      out.push({ c: CARGO.indexOf(c), a: a.id, b: b.id, t, m, reward, time: Math.round(120 + m / 9) });
    }
    out.sort((x, y) => y.reward - x.reward);
    MKT.offers = out; MKT.t = performance.now();
  }

  /* ---------- Auflieger (nur lokal) ---------- */
  const tex = (txt, sub, bg, fg) => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, 1024, 256);
    g.fillStyle = fg; g.font = 'bold 110px Arial'; g.textAlign = 'center'; g.fillText(txt, 512, 135);
    g.font = '52px Arial'; g.globalAlpha = 0.85; g.fillText(sub, 512, 215);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
  };
  const TR_L = 10.4;   // Königszapfen → mittlere Achse
  function makeTrailer(kind, color, label, sub) {
    const root = new THREE.Group(); root.rotation.order = 'YXZ';
    const body = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.2 });
    const P = [B(12.6, 0.3, 1.0, TRK_DARK, -6.1, 1.18, 0), B(0.2, 0.3, 2.4, TRK_DARK, -12.35, 0.85, 0)];
    for (const s of [-1, 1]) P.push(B(0.1, 0.8, 0.12, TRK_DARK, -2.6, 0.6, s * 0.8), B(0.25, 0.05, 0.25, TRK_DARK, -2.6, 0.2, s * 0.8),   // Stützen
      B(0.05, 0.14, 0.4, TRK_TAIL, -12.47, 0.95, s * 0.95), B(10.5, 0.03, 0.03, TRK_ORANGE, -6.4, 1.32, s * 1.26));
    let side = null;
    if (kind === 'tank') {
      P.push({ geo: new THREE.CylinderGeometry(1.15, 1.15, 11.4, 24), mat: body, p: [-6.3, 2.5, 0], r: [0, 0, Math.PI / 2] },
        { geo: new THREE.SphereGeometry(1.15, 18, 12), mat: body, p: [-0.6, 2.5, 0], r: [0, 0, 0], s: [0.25, 1, 1] },
        { geo: new THREE.SphereGeometry(1.15, 18, 12), mat: body, p: [-12.0, 2.5, 0], r: [0, 0, 0], s: [0.25, 1, 1] },
        B(9, 0.08, 0.5, TRK_DARK, -6.3, 3.7, 0));
    } else if (kind === 'flat') {
      P.push(B(13.0, 0.22, 2.5, TRK_DARK, -6.0, 1.42, 0));
      const crate = new THREE.MeshStandardMaterial({ color: 0xb08a55, roughness: 0.9 });
      for (let k = 0; k < 4; k++) P.push(B(2.4, 1.1, 2.2, k % 2 ? crate : body, -1.8 - k * 2.9, 2.1, 0));
    } else {
      P.push(B(13.2, 2.75, 2.5, body, -6.0, 2.85, 0), B(0.05, 2.6, 2.4, TRK_DARK, -12.62, 2.85, 0));
      side = new THREE.MeshStandardMaterial({ map: tex(label, sub, '#' + new THREE.Color(color).getHexString(), '#ffffff'), roughness: 0.6 });
    }
    const g = partsToGroup(P, true); root.add(g);
    if (side) for (const s of [-1, 1]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.2), side); pl.position.set(-6.0, 2.9, s * 1.262); if (s < 0) pl.rotation.y = Math.PI; root.add(pl); }
    const wheels = [];
    for (const ax of [-9.1, -10.4, -11.7]) for (const s of [-1, 1]) { const w = trkWheel(true); w.position.set(ax, TRK_WHEEL_R, s * 0.95); root.add(w); wheels.push(w); }
    const legs = g;   // (Stützen sind fest am Modell – reicht)
    scene.add(root);
    return { root, wheels, legs, body };
  }
  const TR = { mesh: null, x: 0, z: 0, yaw: 0, att: -1, spin: 0, dmg: 0, lastCrash: 0, mass: 0 };
  function dropTrailer() { if (TR.mesh) { scene.remove(TR.mesh.root); TR.mesh.root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); } TR.mesh = null; TR.att = -1; setTruckMass(); }
  function spawnTrailer(job) {
    dropTrailer();
    const c = CARGO[job.c], a = depById(job.a), col = CO.founded ? CO.color : '#e8e8e8';
    TR.mesh = makeTrailer(c.tr, new THREE.Color(col).getHex(), CO.founded ? CO.name.toUpperCase() : c.n.toUpperCase(), CO.founded ? c.n : 'Fracht');
    TR.yaw = a.yaw; TR.x = a.x + a.dx * 7; TR.z = a.z + a.dz * 7; TR.att = -1; TR.dmg = 0; TR.mass = 7000 + c.t * 1000 * 0;
    TR.mass = 7000 + job.t * 1000;
    placeTrailer(0);
  }
  const hitchOf = v => {
    if (v.i === ride.v) { const y = ride.yaw; return { x: ride.pos.x - Math.cos(y) * 2.2, z: ride.pos.z + Math.sin(y) * 2.2, y: ride.pos.y, yaw: y }; }
    const r = v.mesh.root, y = r.rotation.y; return { x: r.position.x - Math.cos(y) * 2.2, z: r.position.z + Math.sin(y) * 2.2, y: r.position.y, yaw: y }; };
  function placeTrailer(dt, moved) {
    const m = TR.mesh; if (!m) return;
    const fx = Math.cos(TR.yaw), fz = -Math.sin(TR.yaw);
    const ax = TR.x - fx * TR_L, az = TR.z - fz * TR_L;
    const yK = groundH(TR.x, TR.z, (m.root.position.y || 0) + 3), yA = groundH(ax, az, (m.root.position.y || 0) + 3);
    const pitch = Math.atan2(yK - yA, TR_L);
    m.root.position.set(TR.x, yK + (TR.att >= 0 ? 0 : 0.05), TR.z); m.root.rotation.set(0, TR.yaw, pitch);
    if (moved) { TR.spin += moved / TRK_WHEEL_R; for (const w of m.wheels) w.rotation.z = -TR.spin; }
  }
  /* ---------- Tuning (pro LKW, gespeichert): Motor-Stufen bis 160 km/h, Bremsen/Reifen wachsen mit ---------- */
  const TUNE = [ { n: 'Serie', v: 90, P: 1, c: 0 }, { n: 'Stufe 1', v: 105, P: 1.25, c: 3000 }, { n: 'Stufe 2', v: 120, P: 1.5, c: 7000 },
    { n: 'Stufe 3', v: 140, P: 1.85, c: 14000 }, { n: 'Stufe 4 (ohne Begrenzer)', v: 160, P: 2.3, c: 25000 } ];
  const TUNE_KEY = 'kz_trktune', TUNED = (() => { try { return JSON.parse(localStorage.getItem(TUNE_KEY)) || {}; } catch (e) { return {}; } })();
  const tuneOf = i => TUNE[Math.min(TUNE.length - 1, TUNED[i] || 0)];
  function buyTune(i) {
    const l = TUNED[i] || 0, nx = TUNE[l + 1]; if (!nx || !pay(nx.c)) return false;
    TUNED[i] = l + 1; localStorage.setItem(TUNE_KEY, JSON.stringify(TUNED)); if (ride.v === i) setTruckMass();
    showMsg(TUNED[i] >= 3 ? '🔧 ' + nx.n + ' – max. ' + nx.v + ' km/h · ⚠️ Achtung: ohne Begrenzer illegal – Blitzer und Polizei!' : '🔧 LKW getunt: ' + nx.n + ' – max. ' + nx.v + ' km/h'); return true;
  }
  /* ---------- Polizei: illegal getunte LKW (Stufe 3/4) zu schnell → Blitzer / Streife → Verfolgung ---------- */
  const COPS = { cams: [], t: 0, stopT: 0, on: false, flashT: 0 };
  try { const st = (window.MAP_STREETS || []).filter(s => Array.isArray(s) && Math.max(s[2] - s[0], s[3] - s[1]) > 30), n = st.length ? Math.min(8, Math.max(3, st.length / 40 | 0)) : 0;
    const POLE = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.6, roughness: 0.4 }), BOX = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.5 }), LENS = new THREE.MeshBasicMaterial({ color: 0x222831 });
    for (let k = 0; k < n * 5 && COPS.cams.length < n; k++) {
      const [x0, z0, x1, z1] = st[Math.random() * st.length | 0], alongX = x1 - x0 > z1 - z0;
      const x = alongX ? x0 + (x1 - x0) * (0.3 + Math.random() * 0.4) : (x0 + x1) / 2 + Math.max(4, (x1 - x0) / 2 + 1.5), z = alongX ? (z0 + z1) / 2 + Math.max(4, (z1 - z0) / 2 + 1.5) : z0 + (z1 - z0) * (0.3 + Math.random() * 0.4);
      if (COPS.cams.some(c => Math.hypot(c.x - x, c.z - z) < 300)) continue;
      const y = groundH(x, z, 200), g = new THREE.Group(); g.position.set(x, y, z);
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3, 8), POLE); p.position.y = 1.5; g.add(p);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.75, 0.55), BOX); b.position.y = 3.2; g.add(b);
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.22, 0.6), LENS); l.position.y = 3.25; g.add(l);
      const fl = new THREE.PointLight(0xffffff, 0, 30); fl.position.y = 3.3; g.add(fl);
      scene.add(g); COPS.cams.push({ x, z, fl, last: 0 });
    }
} catch (e) { console.warn('Blitzer:', e); }
  function copsTick(dt) {
    const now = performance.now();
    for (const c of COPS.cams) if (c.fl.intensity > 0) c.fl.intensity = Math.max(0, c.fl.intensity - dt * 20);
    const ch = window.robChase ? robChase() : null;
    if (COPS.on && !ch) {   // Verfolgung vorbei: tot = erwischt (Strafe), sonst entkommen
      const p = typeof H !== 'undefined' && H.players && H.players[myId];
      if (p && p.alive === false) bust(COPS.truck, TUNED[COPS.truck] || 0, true); else COPS.on = false;
    }
    if (!inTruck()) return;
    const stage = TUNED[ride.v] || 0, kmh = Math.hypot(ride.cvx || 0, ride.cvz || 0) * 3.6;
    if (COPS.on && ch) {   // gestellt: Streifenwagen direkt dran und du stehst
      const near = Math.min(1e9, ...ch.cars.map(c => Math.hypot(c.x - ride.pos.x, c.z - ride.pos.z)));
      COPS.stopT = near < 18 && kmh < 8 ? COPS.stopT + dt : 0;
      if (COPS.stopT > 1.2) bust(ride.v, stage);
      return;
    }
    if (stage < 3 || kmh < 100) return;
    const stars = kmh >= 155 ? 3 : kmh >= 135 ? 2 : 1;
    for (const c of COPS.cams) if (now - c.last > 15000 && Math.hypot(c.x - ride.pos.x, c.z - ride.pos.z) < 16) {   // Blitzer
      c.last = now; c.fl.intensity = 40; return wanted(stars, `📸 Geblitzt mit ${Math.round(kmh)} km/h! Die Polizei ist hinter dir her!`);
    }
    COPS.t += dt;
    if (COPS.t > 20) { COPS.t = 0; if (kmh > 115 && Math.random() < 0.3) wanted(stars, `🚔 Eine Streife hat dich mit ${Math.round(kmh)} km/h gesehen!`); }   // zufällige Streife
  }
  function wanted(stars, msg) {
    if (!window.robWanted) return;
    COPS.on = true; COPS.stopT = 0; COPS.truck = ride.v; robWanted(stars); showMsg(msg + ' (anhalten = Strafe · entkommen = nichts passiert)');
  }
  function bust(i, stage, ended) {
    COPS.on = false; COPS.stopT = 0;
    const fine = Math.min(Math.floor(shopState.coins), 2000 + stage * 2000), take = stage >= 3 && Math.random() < 0.4;
    shopState.coins -= fine; if (window.saveShop) saveShop(); if (window.updateCoins) updateCoins(true);
    if (take) { TUNED[i] = 0; localStorage.setItem(TUNE_KEY, JSON.stringify(TUNED)); setTruckMass(); }
    if (!ended && window.robEnd) robEnd(`🚔 Erwischt! Strafe: ${fmt(fine)} Coins`); else showMsg(`🚔 Erwischt! Strafe: ${fmt(fine)} Coins`);
    setTimeout(() => showMsg(take ? '🔧 Die Polizei hat dein Tuning beschlagnahmt – der LKW ist wieder Serie (90 km/h)!' : '🔧 Glück gehabt: Das Tuning darfst du behalten.'), 2500);
  }
  window.KZ_TRUCKTUNE = { TUNE, stage: i => TUNED[i] || 0, buy: i => buyTune(i), apply: () => setTruckMass() };
  function setTruckMass() {   // angehängter Auflieger macht den LKW schwerer (träger, längerer Bremsweg)
    if (!inTruck() || !ride.carK) return;
    const base = typeof carParams === 'function' ? carParams('truck') : CAR_TYPES.truck.p, add = TR.att === ride.v ? TR.mass * 0.55 : 0;   // inkl. Tuning aus Menü T
    ride.carK.m = base.m + add; ride.carK.Iz = base.Iz * (1 + add / base.m * 0.8); ride.carK.roll = base.roll * (1 + add / base.m); ride.carK.brake = base.brake * (1 - 0.35 * add / (base.m + add));
    const t = TUNED[ride.v] || 0, tu = TUNE[t];   // Tuning: mehr Leistung, bessere Bremsen + Reifen
    ride.carK.P = base.P * tu.P; ride.carK.Fmax = base.Fmax * (1 + (tu.P - 1) * 0.6); ride.carK.brake *= 1 + t * 0.12;
    ride.carK.muF = base.muF * (1 + t * 0.04); ride.carK.muR = base.muR * (1 + t * 0.04); ride.carK.drag = base.drag * (1 - t * 0.05); ride.carK.rev = base.rev * tu.v / 90 + (t ? 0.6 : 0);
  }
  function trailerTick(dt) {
    if (!TR.mesh) return;
    if (TR.att < 0) { placeTrailer(dt, 0); return; }
    const v = vehicles[TR.att]; if (!v) { TR.att = -1; return; }
    const h = hitchOf(v), ox = TR.x, oz = TR.z;
    const fx = Math.cos(TR.yaw), fz = -Math.sin(TR.yaw), ax = TR.x - fx * TR_L, az = TR.z - fz * TR_L;
    // Achse wird nachgezogen: neue Richtung = Achse → Königszapfen (echtes Knick-Verhalten, auch rückwärts)
    const nx = h.x - ax, nz = h.z - az, L = Math.hypot(nx, nz) || 1;
    let yaw = Math.atan2(-nz / L, nx / L), rel = Math.atan2(Math.sin(yaw - h.yaw), Math.cos(yaw - h.yaw));
    if (Math.abs(rel) > 1.35) {   // Klappmesser: Anschlag
      rel = Math.sign(rel) * 1.35; yaw = h.yaw + rel;
      if (performance.now() - TR.lastCrash > 1500 && Math.hypot(ride.cvx || 0, ride.cvz || 0) > 2) { TR.lastCrash = performance.now(); TR.dmg = Math.min(1, TR.dmg + 0.03); showMsg('⚠️ Auflieger eingeknickt! (Schaden)'); }
    }
    TR.yaw = yaw; TR.x = h.x; TR.z = h.z;
    placeTrailer(dt, Math.hypot(TR.x - ox, TR.z - oz));
    // Unfall mit dem LKW → Ladung beschädigt
    if (TR.att === ride.v && ride.crashT && ride.crashT !== TR.crashSeen) {
      TR.crashSeen = ride.crashT;
      if (ride.crashV > 3) { const d = Math.min(0.25, (ride.crashV - 3) * 0.018); TR.dmg = Math.min(1, TR.dmg + d); showMsg(`💥 Ladung beschädigt: ${Math.round(TR.dmg * 100)} %`); }
    }
    // Hinterteil des Aufliegers in einer Wand? → Schaden (langsam)
    const bx = TR.x - Math.cos(TR.yaw) * 12.4, bz = TR.z + Math.sin(TR.yaw) * 12.4, by = m0y();
    if (typeof nearBoxes === 'function') for (const b of nearBoxes(bx, bz, 1.5)) {
      if (bx > b.min.x && bx < b.max.x && bz > b.min.z && bz < b.max.z && b.max.y > by + 0.8 && b.min.y < by + 3) {
        if (performance.now() - TR.lastCrash > 1200) { TR.lastCrash = performance.now(); TR.dmg = Math.min(1, TR.dmg + 0.04); showMsg(`💥 Auflieger angeeckt: ${Math.round(TR.dmg * 100)} %`); }
        break;
      }
    }
  }
  const m0y = () => TR.mesh ? TR.mesh.root.position.y : 0;

  /* ---------- Auftrag ---------- */
  const JOB_KEY = 'kz_truckjob';
  let JOB = null;   // { c, a, b, t, m, reward, time, phase: 'pickup'|'deliver', t0 }
  function acceptJob(o) {
    if (JOB) { showMsg('Du hast schon einen Auftrag (J = abbrechen)'); return; }
    JOB = Object.assign({}, o, { phase: 'pickup', t0: performance.now() });
    MKT.offers = MKT.offers.filter(x => x !== o);
    spawnTrailer(JOB);
    const a = depById(JOB.a);
    if (window.navSet) navSet(TR.x, TR.z);
    showMsg(`🚛 Auftrag angenommen: ${CARGO[JOB.c].n} · Auflieger abholen bei ${a.name}`);
    closeMenu();
  }
  function cancelJob(msg) {
    if (!JOB) return;
    JOB = null; dropTrailer(); if (window.navSet) navSet(null);
    showMsg(msg || 'Auftrag abgebrochen');
  }
  document.addEventListener('kzaction', e => { if (e.detail === 'jobCancel' && JOB) cancelJob('🚛 Speditionsauftrag abgebrochen'); });
  function deliver() {
    const c = CARGO[JOB.c], a = depById(JOB.a), b = depById(JOB.b), used = (performance.now() - JOB.t0) / 1000;
    const onTime = used <= JOB.time, dmg = TR.dmg;
    let sum = JOB.reward;
    const dmgCut = Math.round(sum * dmg), timeAdj = onTime ? Math.round(sum * 0.15) : -Math.round(sum * 0.25), coBonus = CO.founded ? Math.round(sum * 0.1) : 0;
    sum = Math.max(20, sum - dmgCut + timeAdj + coBonus);
    earn(sum);
    CO.stats.jobs++; CO.stats.km += JOB.m / 1000; CO.stats.earned += sum; CO.stats.dmg += dmg; if (!onTime) CO.stats.late++; coSave();
    if (typeof JOBS !== 'undefined') { JOBS.done++; try { localStorage.setItem('kz_jobs', JOBS.done); } catch (e) {} }
    const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const html = `<div class="jrT">🚛 Lieferung angekommen!</div><div class="jrS">${esc(c.n)} (${JOB.t} t) · ${esc(a.name)} → ${esc(b.name)}</div>
      <table><tr><td>Frachtlohn (${(JOB.m / 1000).toFixed(1)} km)</td><td>${fmt(JOB.reward)}</td></tr>
      <tr><td>Schaden ${Math.round(dmg * 100)} %</td><td>${dmgCut ? '−' + fmt(dmgCut) : '0'}</td></tr>
      <tr><td>${onTime ? 'Pünktlich' : 'Verspätet'} (${mmss(used)} / ${mmss(JOB.time)})</td><td>${timeAdj >= 0 ? '+' : '−'}${fmt(Math.abs(timeAdj))}</td></tr>
      ${coBonus ? `<tr><td>Firmenbonus ${esc(CO.name)}</td><td>+${fmt(coBonus)}</td></tr>` : ''}
      <tr class="jrSum"><td>Gesamt</td><td>+${fmt(sum)} Coins</td></tr></table>`;
    if (typeof showReceipt === 'function') showReceipt(html); else showMsg(`🚛 Geliefert! +${fmt(sum)} Coins`);
    if (window.initAudio) { initAudio(); sndBeep(660, 0.1, 0.12, 'triangle'); setTimeout(() => sndBeep(990, 0.18, 0.12, 'triangle'), 110); }
    JOB = null; setTimeout(dropTrailer, 4000); TR.att = -1; setTruckMass();
    if (window.navSet) navSet(null);
    genOffers();
  }

  /* ---------- Q: an-/abkuppeln ---------- */
  function couplePress() {
    if (!inTruck()) { if (TR.mesh && JOB) showMsg('Erst in einen LKW steigen (E)'); return; }
    const sp = Math.hypot(ride.cvx || 0, ride.cvz || 0);
    if (TR.att === ride.v) {   // abkuppeln
      if (sp > 1.5) { showMsg('Erst anhalten, dann abkuppeln'); return; }
      if (JOB && JOB.phase === 'deliver') {
        const b = depById(JOB.b);
        if (Math.hypot(TR.x - b.x, TR.z - b.z) < 45) { TR.att = -1; deliver(); return; }
      }
      TR.att = -1; TR.noAuto = true; setTruckMass(); if (window.sndClick) sndClick(0.06, 0.9); showMsg('Auflieger abgekuppelt');
      if (JOB && JOB.phase === 'deliver') showMsg('Auflieger abgestellt – das ist noch nicht das Ziel!');
      return;
    }
    if (!TR.mesh || !JOB) { showMsg('Kein Auflieger – P = Frachtmarkt'); return; }
    const h = hitchOf(vehicles[ride.v]), d = Math.hypot(h.x - TR.x, h.z - TR.z);
    const rel = Math.abs(Math.atan2(Math.sin(TR.yaw - h.yaw), Math.cos(TR.yaw - h.yaw)));
    if (d > 4.5) { showMsg(d < 25 ? `Rückwärts an den Auflieger ranfahren (noch ${d.toFixed(1)} m)` : 'Kein Auflieger in der Nähe'); return; }
    if (rel > 1.2) { showMsg('Zu schräg – gerader ansetzen'); return; }
    if (sp > 1.5) { showMsg('Langsamer – erst fast anhalten'); return; }
    TR.att = ride.v; setTruckMass();
    if (window.sndThud) sndThud(0.5);
    if (JOB && JOB.phase === 'pickup') {
      JOB.phase = 'deliver'; const b = depById(JOB.b);
      if (window.navSet) navSet(b.x, b.z);
      showMsg(`🔗 Angekuppelt! Ziel: ${b.name} (${b.town}) – Navi ist gesetzt`);
    } else showMsg('🔗 Angekuppelt');
  }
  addEventListener('keydown', e => {
    if (e.repeat || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) return;
    if (typeof running === 'undefined' || !running) return;
    if (e.code === 'KeyQ' && (typeof locked === 'undefined' || locked)) couplePress();
    else if (e.code === 'KeyP') { if (MENU.open) closeMenu(); else openMenu(); }
    else if (e.code === 'Escape' && MENU.open) closeMenu();
  });
  // startRide/exitRide: LKW-Kollisionsgröße, Masse; Typ zurücksetzen beim Wechsel aufs Moped usw.
  { const sr = window.startRide, er = window.exitRide;
    window.startRide = startRide = function (i) {
      const r = sr.apply(this, arguments), v = vehicles[i];
      if (ride.v === i) {
        if (isTruckV(v)) { ride.r = VK.truck.r; ride.h = VK.truck.h; setTruckMass(); }
        else if (ride.ctype === 'truck') ride.ctype = v.ctype || null;
      }
      return r;
    };
    window.exitRide = exitRide = function () { return er.apply(this, arguments); };
  }

  /* ---------- Depots auf der Karte: Schild, Zielring + Lichtsäule ---------- */
  const signTex = d => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 160; const g = c.getContext('2d');
    g.fillStyle = '#103a5c'; g.fillRect(0, 0, 512, 160); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(6, 6, 500, 148);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = 'bold 40px Arial'; g.fillText(`${T[d.type].icon} ${d.name}`.slice(0, 30), 256, 72);
    g.font = '30px Arial'; g.fillStyle = '#9fd8ff'; g.fillText(`${T[d.type].n} · ${d.town}`, 256, 124);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
  };
  const POST = new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 0.5, metalness: 0.6 });
  for (const d of DEP) {
    const sx = -d.dz, sz = d.dx, px = d.x + sx * 8, pz = d.z + sz * 8, y = groundH(px, pz, 200);
    const g = new THREE.Group(); g.position.set(px, y, pz); g.rotation.y = Math.atan2(sx, sz);
    for (const o of [-1.5, 1.5]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.2, 8), POST); p.position.set(o, 2.1, 0); g.add(p); }
    const sm = new THREE.MeshStandardMaterial({ map: signTex(d), roughness: 0.6, side: THREE.DoubleSide });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.12), sm); s.position.y = 3.6; g.add(s);
    scene.add(g); d.sign = g;
  }
  const RING = new THREE.Mesh(new THREE.TorusGeometry(12, 0.22, 8, 64), new THREE.MeshBasicMaterial({ color: 0x37c8ff, transparent: true, opacity: 0.85 }));
  RING.rotation.x = Math.PI / 2; RING.visible = false; scene.add(RING);
  const BEAM = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 90, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x37c8ff, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  BEAM.visible = false; scene.add(BEAM);
  const ZONE = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3dff7a, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 }));
  ZONE.visible = false; scene.add(ZONE);
  // eigene Garagen: Halle in Firmenfarbe mit Firmenname
  const garageMeshes = {};
  function buildGarages() {
    for (const id in garageMeshes) { scene.remove(garageMeshes[id]); delete garageMeshes[id]; }
    if (!CO.founded) return;
    if (window.KZ_GARAGE) {   // echte begehbare Hallen (garage.js)
      for (const id in KZ_GARAGE.G) if (!CO.garages[id]) KZ_GARAGE.clear(id);
      for (const id in CO.garages) { const d = depById(id); if (d) KZ_GARAGE.build(id, d, CO.garages[id], CO); }
      const hq = CO.garages[CO.hq] ? CO.hq : Object.keys(CO.garages)[0];
      if (hq) KZ_GARAGE.parkTrucks(hq, CO, isTruckV);
      return;
    }
    for (const id in CO.garages) {
      const d = depById(id); if (!d) continue;
      const sx = -d.dz, sz = d.dx, px = d.x - sx * 20, pz = d.z - sz * 20, y = groundH(px, pz, 200), lvl = CO.garages[id];
      const g = new THREE.Group(); g.position.set(px, y, pz); g.rotation.y = Math.atan2(sx, sz);
      const W = 12 + lvl * 6, wall = new THREE.MeshStandardMaterial({ color: 0xd9d6cf, roughness: 0.8 }), col = new THREE.MeshStandardMaterial({ color: CO.color, roughness: 0.5 });
      const hall = new THREE.Mesh(new THREE.BoxGeometry(W, 6, 14), wall); hall.position.y = 3; g.add(hall);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 0.6, 0.5, 14.6), col); roof.position.y = 6.2; g.add(roof);
      for (let k = 0; k < lvl + 1; k++) { const door = new THREE.Mesh(new THREE.PlaneGeometry(4, 4.6), TRK_DARK); door.position.set(-W / 2 + 3 + k * ((W - 6) / Math.max(1, lvl)), 2.3, 7.02); g.add(door); }
      const sc = document.createElement('canvas'); sc.width = 1024; sc.height = 128; const sg = sc.getContext('2d');
      sg.fillStyle = CO.color; sg.fillRect(0, 0, 1024, 128); sg.fillStyle = '#fff'; sg.font = 'bold 80px Arial'; sg.textAlign = 'center'; sg.fillText(CO.name.toUpperCase().slice(0, 22), 512, 95);
      const st = new THREE.CanvasTexture(sc); st.encoding = THREE.sRGBEncoding;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.8, W * 0.1), new THREE.MeshStandardMaterial({ map: st })); sign.position.set(0, 5.4, 7.03); g.add(sign);
      g.rotation.y += Math.PI;   // Tor zur Straße
      scene.add(g); garageMeshes[id] = g;
    }
  }
  buildGarages();

  /* ---------- HUD ---------- */
  const css = document.createElement('style');
  css.textContent = `
  #trkHud{position:fixed;left:12px;top:285px;z-index:6;background:rgba(8,14,20,.8);border:1px solid #37c8ff;border-radius:10px;padding:8px 12px;color:#fff;font:13px/1.35 system-ui,Arial;max-width:300px;pointer-events:none}
  #trkHud b{color:#ffcc33} #trkHud .s{color:#9fd8ff;font-size:12px} #trkHud.late{border-color:#ff5a4a}
  #trkHint{position:fixed;left:50%;bottom:240px;transform:translateX(-50%);z-index:6;background:rgba(20,16,4,.85);border:1px solid #ffcc33;border-radius:8px;padding:6px 14px;color:#fff;font:14px system-ui,Arial;pointer-events:none}
  #trkMenu{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);font:14px/1.4 system-ui,Arial;color:#e8f1f8}
  #trkMenu .w{width:min(940px,96vw);max-height:90vh;overflow:auto;background:#0d1720;border:1px solid #2c4a60;border-radius:14px;box-shadow:0 10px 40px #000a}
  #trkMenu .hd{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid #22384a;position:sticky;top:0;background:#0d1720}
  #trkMenu .hd h2{margin:0;font-size:19px;flex:1} #trkMenu .co{font-weight:bold}
  #trkMenu button{width:auto;display:inline-block;flex:none;margin:0 2px;min-width:0;height:auto;text-transform:none;letter-spacing:0;font-size:14px;box-shadow:none;background:#1c3448;color:#fff;border:1px solid #37607e;border-radius:7px;padding:6px 11px;cursor:pointer;font:inherit}
  #trkMenu button:hover{background:#27506e} #trkMenu button.on{background:#ffcc33;color:#111;border-color:#ffcc33} #trkMenu button.go{background:#1f8a4a;border-color:#2fb865}
  #trkMenu button:disabled{opacity:.4;cursor:default}
  #trkMenu .bd{padding:12px 16px} #trkMenu table{width:100%;border-collapse:collapse} #trkMenu td,#trkMenu th{padding:6px 6px;border-bottom:1px solid #1b2d3b;text-align:left}
  #trkMenu th{color:#8fb3cc;font-weight:normal;font-size:12px} #trkMenu .r{text-align:right} #trkMenu .pay{color:#ffcc33;font-weight:bold}
  #trkMenu .cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:14px}
  #trkMenu .card{background:#132331;border:1px solid #22384a;border-radius:10px;padding:10px} #trkMenu .card .n{font-size:22px;font-weight:bold;color:#ffcc33}
  #trkMenu .card .l{font-size:12px;color:#8fb3cc} #trkMenu h3{margin:16px 0 8px;font-size:15px;color:#9fd8ff}
  #trkMenu input[type=text]{background:#0a121a;color:#fff;border:1px solid #37607e;border-radius:6px;padding:7px;font:inherit;width:240px}
  #trkMenu select{width:auto;max-width:100%;display:inline-block;background:#0a121a;color:#fff;border:1px solid #37607e;border-radius:6px;padding:6px;font:inherit}
  #trkMenu .sw{display:inline-block;width:26px;height:26px;border-radius:6px;border:2px solid transparent;cursor:pointer;margin-right:4px;vertical-align:middle}
  #trkMenu .sw.on{border-color:#fff} #trkMenu .note{color:#8fb3cc;font-size:12.5px}
  #trkMenu .logo{display:inline-flex;width:30px;height:30px;border-radius:7px;align-items:center;justify-content:center;font-weight:bold;color:#fff}`;
  document.head.appendChild(css);
  const hud = document.createElement('div'); hud.id = 'trkHud'; hud.style.display = 'none'; document.body.appendChild(hud);
  const hint = document.createElement('div'); hint.id = 'trkHint'; hint.style.display = 'none'; document.body.appendChild(hint);
  const mmss = s => { s = Math.max(0, s); return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
  let hudT = 0;
  function hudTick() {
    const now = performance.now(); if (now - hudT < 200) return; hudT = now;
    // Hinweis: am Auflieger / im Ziel
    let h = '';
    if (inTruck() && TR.mesh) {
      const v = vehicles[ride.v], hh = hitchOf(v), d = Math.hypot(hh.x - TR.x, hh.z - TR.z), sp = Math.hypot(ride.cvx || 0, ride.cvz || 0);
      if (TR.att === ride.v) {
        if (JOB && JOB.phase === 'deliver') { const b = depById(JOB.b), db = Math.hypot(TR.x - b.x, TR.z - b.z);
          if (db < 45) { h = '🏁 Im Ziel: <b>anhalten</b> = automatisch abliefern (oder <b>Q</b>)'; if (sp < 0.8) { JOB.stopT = (JOB.stopT || 0) + 0.2; if (JOB.stopT >= 1.5) { TR.att = -1; deliver(); return; } } else JOB.stopT = 0; } }
      } else if (JOB && TR.att < 0 && d < 25) {
        const rel = Math.abs(Math.atan2(Math.sin(TR.yaw - hh.yaw), Math.cos(TR.yaw - hh.yaw))), ok = rel < 1.2;
        h = d < 4.5 ? (ok ? (sp < 1.5 ? '<b>Q</b> ankuppeln' : 'Langsamer – dann <b>Q</b>') : 'Zu schräg – gerader ansetzen') : `Rückwärts (S) an den Auflieger · ${d.toFixed(1)} m · ${ok ? '✓ gerade' : '↺ zu schräg'}`;
        if (TR.noAuto) { if (d > 6) TR.noAuto = false; } else if (d < 2.6 && rel < 0.8 && sp < 2) { couplePress(); return; }   // automatisch ankuppeln (Tastatur-freundlich)
      }
    } else if (!inTruck() && JOB && ride.v < 0 && seat.v < 0) {
      const nt = vehicles.find(v => isTruckV(v) && Math.hypot(v.x - me.pos.x, v.z - me.pos.z) < 6);
      if (nt) h = '<b>E</b> in den LKW steigen';
    }
    if (!h && ride.v < 0 && window.KZ_GARAGE) for (const id in KZ_GARAGE.G) { const p = KZ_GARAGE.G[id].pc; if (Math.hypot(me.pos.x - p.x, me.pos.z - p.z) < 2.2) h = '<b>P</b> 💻 Firmencomputer'; }
    hint.innerHTML = h; hint.style.display = h && running ? '' : 'none';
    if (!JOB || !running) { hud.style.display = 'none'; return; }
    const c = CARGO[JOB.c], a = depById(JOB.a), b = depById(JOB.b), left = JOB.time - (now - JOB.t0) / 1000;
    const tgt = JOB.phase === 'pickup' ? { x: TR.x, z: TR.z } : b, [px, pz] = [me.pos.x, me.pos.z], dd = Math.hypot(tgt.x - px, tgt.z - pz);
    hud.className = left < 0 ? 'late' : '';
    hud.innerHTML = `🚛 <b>${esc(c.n)}</b> · ${JOB.t} t<br><span class="s">${JOB.phase === 'pickup' ? '① Auflieger holen: ' + esc(a.name) : '② Liefern an: ' + esc(b.name) + ' (' + esc(b.town) + ')'}</span><br>
      📍 ${dd > 1000 ? (dd / 1000).toFixed(1) + ' km' : Math.round(dd) + ' m'} · ⏱ ${left >= 0 ? mmss(left) : '−' + mmss(-left) + ' zu spät'} · 💥 ${Math.round(TR.dmg * 100)} %<br>
      <span class="s">💰 ${fmt(JOB.reward)} Coins · J = abbrechen</span>`;
    hud.style.display = '';
    // Zielring + Lichtsäule (Navi ging beim Ankommen aus → wieder setzen, solange weit weg)
    RING.visible = BEAM.visible = ZONE.visible = true;
    const zr = JOB.phase === 'pickup' ? 7 : 22; ZONE.scale.setScalar(zr); ZONE.material.opacity = 0.22 + 0.12 * Math.sin(now / 300);
    ZONE.material.color.setHex(JOB.phase === 'pickup' ? 0x37c8ff : 0x3dff7a); RING.material.color.setHex(JOB.phase === 'pickup' ? 0x37c8ff : 0x3dff7a);
    const gy = groundH(tgt.x, tgt.z, 300);
    RING.position.set(tgt.x, gy + 0.3, tgt.z); RING.scale.setScalar(zr / 12); ZONE.position.set(tgt.x, gy + 0.12, tgt.z);
    BEAM.position.set(tgt.x, gy + 45, tgt.z);
    if (window.NAV && !NAV.tgt && dd > 60) navSet(tgt.x, tgt.z);
  }

  /* ---------- KI-Fahrer: verdienen nebenbei (solange du spielst) ---------- */
  let drvAcc = 0, drvMsgAcc = 0;
  setInterval(() => {
    if (!CO.founded || !CO.drivers.length || typeof running === 'undefined' || !running) return;
    let sum = 0; const lv = Math.max(1, ...Object.values(CO.garages));
    for (const d of CO.drivers) {
      const inc = Math.round((22 + d.skill * 9) * (1 + (lv - 1) * 0.1) / 6);   // alle 10 s
      d.earned += inc; d.km += 0.25 + Math.random() * 0.3; d.skill = Math.min(6, d.skill + 0.004); sum += inc;
    }
    earn(sum); CO.stats.drv += sum; drvMsgAcc += sum; drvAcc++;
    if (drvAcc % 12 === 0) { showMsg(`🚛 ${CO.name}: deine Fahrer haben ${fmt(drvMsgAcc)} Coins verdient`); drvMsgAcc = 0; }
    coSave(); if (MENU.open && MENU.tab === 'firma') render();
  }, 10000);

  /* ---------- Menü (P) ---------- */
  const MENU = { open: false, tab: 'markt', el: null, lock: false, col: CO.color };
  const COLORS = ['#d81e2c', '#1f5fe0', '#1f8a4a', '#ff8a00', '#7b2ff7', '#e0b000', '#0bb3a6', '#2b2b30', '#e8e8e8', '#d4145a'];
  function openMenu() {
    if (!MENU.el) {
      MENU.el = document.createElement('div'); MENU.el.id = 'trkMenu'; document.body.appendChild(MENU.el);
      MENU.el.addEventListener('click', onClick);
      MENU.el.addEventListener('keydown', e => e.stopPropagation()); MENU.el.addEventListener('keyup', e => e.stopPropagation());
    }
    if (!MKT.offers.length || performance.now() - MKT.t > 300000) genOffers();
    MENU.open = true; MENU.lock = !!document.pointerLockElement; MENU.el.style.display = '';
    if (document.pointerLockElement) document.exitPointerLock();
    render();
  }
  function closeMenu() {
    if (!MENU.open) return; MENU.open = false; MENU.el.style.display = 'none';
    if (MENU.lock && running && !TOUCH && window.lockPointer) lockPointer();
  }
  window.openSpedition = openMenu;
  function render() {
    const tab = MENU.tab, logo = CO.founded ? `<span class="logo" style="background:${CO.color}">${esc(CO.name[0] || '?')}</span> <span class="co">${esc(CO.name)}</span>` : '';
    let h = `<div class="w"><div class="hd"><h2>🚛 Spedition</h2>${logo}
      <button data-tab="markt" class="${tab === 'markt' ? 'on' : ''}">📋 Frachtmarkt</button><button data-tab="firma" class="${tab === 'firma' ? 'on' : ''}">🏢 Meine Firma</button>${window.KZ_AIR ? `<button data-tab="luft" class="${tab === 'luft' ? 'on' : ''}">✈ Luftfracht</button>` : ''}
      <span class="pay">🪙 ${fmt(Math.floor(shopState.coins))}</span><button data-x="1">✕</button></div><div class="bd"><p><button class="go" data-navt="1">📍 Navi zum LKW</button> <button data-navj="1" ${JOB ? '' : 'disabled'}>📍 Navi zum Auftrag</button> <span class="note">Auf der Karte (K): 🚛 = LKW · 🏭 = Firmen · 🏠 = deine Garage</span></p>`;
    if (tab === 'luft' && window.KZ_AIR) h += KZ_AIR.html();   // Luftfracht (airfreight.js)
    else if (tab === 'markt') {
      if (JOB) {
        const c = CARGO[JOB.c];
        h += `<p>Aktueller Auftrag: <b>${esc(c.n)}</b> (${JOB.t} t) · ${esc(depById(JOB.a).name)} → ${esc(depById(JOB.b).name)} · <span class="pay">${fmt(JOB.reward)} Coins</span> <button data-cancel="1">Abbrechen</button></p>`;
      }
      h += `<table><tr><th>Fracht</th><th>Von</th><th>Nach</th><th class="r">bis Abholung</th><th class="r">Strecke</th><th class="r">Zeit</th><th class="r">Lohn</th><th></th></tr>`;
      MKT.offers.forEach((o, k) => {
        const c = CARGO[o.c], a = depById(o.a), b = depById(o.b);
        h += `<tr><td>${{ box: '📦', tank: '🛢️', flat: '🪵' }[c.tr]} <b>${esc(c.n)}</b><br><span class="note">${o.t} t</span></td>
          <td>${T[a.type].icon} ${esc(a.name)}<br><span class="note">${esc(a.town)}</span></td><td>${T[b.type].icon} ${esc(b.name)}<br><span class="note">${esc(b.town)}</span></td>
          <td class="r note">${(dist(me.pos, a) / 1000).toFixed(1)} km</td><td class="r">${(o.m / 1000).toFixed(1)} km</td><td class="r">${mmss(o.time)}</td><td class="r pay">${fmt(o.reward)}</td>
          <td class="r"><button class="go" data-acc="${k}" ${JOB ? 'disabled' : ''}>Annehmen</button></td></tr>`;
      });
      h += `</table><p class="note">So geht's: ① Annehmen – das Navi führt zum Auflieger (blaue Zone) · ② rückwärts ranfahren, nah genug kuppelt er automatisch an (oder <b>Q</b>) · ③ Navi zum Ziel (grüne Zone 🏁) · ④ dort anhalten = automatisch abliefern.<br>
        Lohn nach Strecke, Gewicht und Fracht. Schaden wird abgezogen, pünktlich = +15 %, verspätet = −25 %${CO.founded ? ', Firmenbonus +10 %' : ' · mit eigener Firma +10 %'}.
        <button data-new="1">🔄 Neue Angebote</button></p>`;
    } else if (!CO.founded) {
      h += `<h3>🏠 Erste Garage kaufen = eigene Spedition gründen</h3><p class="note">Ohne Garage keine eigene Firma. Die erste Garage kostet nur ${fmt(PRICE.garages[0])} Coins: echte Halle mit Rolltoren, Stellplätzen für deine LKW und Büro mit Firmencomputer. Mit Firma: +10 % auf jeden Auftrag, mehr LKW, Fahrer, die für dich verdienen.</p>
        <p>Name: <input type="text" id="trkName" maxlength="22" placeholder="z. B. Zenntal-Transporte" value="${esc(CO.name || '')}"></p>
        <p>Logo-Farbe: ${COLORS.map(c => `<span class="sw ${MENU.col === c ? 'on' : ''}" data-col="${c}" style="background:${c}"></span>`).join('')}</p>
        <p>Garage bauen bei: <select id="trkHq">${GSPOTS.map(id => depById(id)).map(d => `<option value="${d.id}">${esc(d.town)} – bei ${esc(d.name)}</option>`).join('')}</select></p>
        <p><button class="go" data-found="1">Garage kaufen + Firma gründen – ${fmt(PRICE.garages[0])} Coins</button></p>`;
    } else {
      const S = CO.stats, idle = CO.trucks - 1 - CO.drivers.length;
      h += `<div class="cards"><div class="card"><div class="n">${fmt(Math.floor(shopState.coins))}</div><div class="l">Geld (Coins)</div></div>
        <div class="card"><div class="n">${CO.trucks}</div><div class="l">LKW (Plätze: ${slots()})</div></div>
        <div class="card"><div class="n">${CO.drivers.length}</div><div class="l">Fahrer angestellt</div></div>
        <div class="card"><div class="n">${S.jobs}</div><div class="l">eigene Lieferungen</div></div>
        <div class="card"><div class="n">${S.km.toFixed(1)}</div><div class="l">km gefahren (du)</div></div>
        <div class="card"><div class="n">${fmt(Math.round(S.earned))}</div><div class="l">verdient (du)</div></div>
        <div class="card"><div class="n">${fmt(Math.round(S.drv))}</div><div class="l">verdient (Fahrer)</div></div>
        <div class="card"><div class="n">${S.jobs ? Math.round(S.dmg / S.jobs * 100) : 0} %</div><div class="l">Ø Schaden · ${S.late} verspätet</div></div></div>`;
      h += `<h3>🏠 Garagen</h3><table><tr><th>Ort</th><th>Stufe</th><th>LKW-Plätze</th><th></th></tr>`;
      const hqNow = CO.garages[CO.hq] ? CO.hq : Object.keys(CO.garages)[0];
      for (const id in CO.garages) {
        const d = depById(id), l = CO.garages[id]; if (!d) continue;
        h += `<tr><td>${esc(d.name)} <span class="note">${esc(d.town)}${id === hqNow ? ' · <b style="color:#ffcc33">⭐ Hauptgarage</b>' : ''}</span></td><td>${'★'.repeat(l)}${'☆'.repeat(3 - l)}</td><td>${SLOTS[l]}</td>
          <td class="r">${id === hqNow ? '' : `<button data-hq="${id}">⭐ Als Hauptgarage</button> `}${l < 3 ? `<button data-up="${id}">Ausbauen – ${fmt(PRICE.up[l])}</button>` : 'max.'}</td></tr>`;
      }
      const free = GSPOTS.filter(id => !CO.garages[id]).map(depById);
      h += `</table><p><select id="trkGar">${free.map(d => `<option value="${d.id}">${esc(d.town)} – bei ${esc(d.name)}</option>`).join('')}</select>
        <button data-gar="1" ${free.length ? '' : 'disabled'}>Neue Garage kaufen – ${fmt(garagePrice())}</button> <button data-navg="1">📍 Navi zur Garage</button></p>`;
      h += `<h3>🚛 LKW</h3><p>${CO.trucks} LKW (1 fährst du selbst, ${CO.drivers.length} mit Fahrer, ${Math.max(0, idle)} frei) ·
        <button data-truck="1" ${CO.trucks >= slots() ? 'disabled' : ''}>LKW kaufen – ${fmt(PRICE.truck)}</button>
        ${CO.trucks >= slots() ? '<span class="note">Garage voll – ausbauen oder neue kaufen</span>' : ''}</p>`;
      h += `<h3>🔧 Tuning</h3><p class="note">Mehr Motorleistung und höhere Höchstgeschwindigkeit, Bremsen und Reifen werden mit verbessert. Stufe 4: bis 160 km/h.</p><table>`;
      vehicles.filter(isTruckV).forEach((v, n) => {
        const l = TUNED[v.i] || 0, nx = TUNE[l + 1];
        h += `<tr><td>🚛 LKW ${n + 1}${v.i === ride.v ? ' <span class="note">(fährst du gerade)</span>' : ''}</td><td>${TUNE[l].n} · max. ${TUNE[l].v} km/h</td>
          <td class="r">${nx ? `<button data-tune="${v.i}">${nx.n} → ${nx.v} km/h – ${fmt(nx.c)}</button>` : 'max.'}</td></tr>`;
      });
      h += `</table>`;
      h += `<h3>👷 Fahrer</h3><p class="note">Fahrer brauchen einen freien LKW und verdienen dir laufend Coins, solange du spielst. Mit der Zeit werden sie besser.</p>
        <table><tr><th>Name</th><th>Können</th><th class="r">km</th><th class="r">verdient</th><th></th></tr>`;
      CO.drivers.forEach((d, k) => h += `<tr><td>${esc(d.n)}</td><td>${'★'.repeat(Math.floor(d.skill))}${'☆'.repeat(6 - Math.floor(d.skill))}</td><td class="r">${Math.round(d.km)}</td>
        <td class="r pay">${fmt(d.earned)}</td><td class="r"><button data-fire="${k}">Entlassen</button></td></tr>`);
      h += `</table><p><button class="go" data-hire="1" ${idle > 0 ? '' : 'disabled'}>Fahrer einstellen – ${fmt(PRICE.hire)}</button> ${idle > 0 ? '' : '<span class="note">erst einen LKW kaufen</span>'}</p>
        <h3>🎨 Firma</h3><p>Farbe: ${COLORS.map(c => `<span class="sw ${CO.color === c ? 'on' : ''}" data-recol="${c}" style="background:${c}"></span>`).join('')}</p>`;
    }
    MENU.el.innerHTML = h + '</div></div>';
  }
  function onClick(e) {
    if (e.target === MENU.el) { closeMenu(); return; }
    const b = e.target.closest('[data-tune],[data-navg],[data-navt],[data-navj],[data-tab],[data-x],[data-acc],[data-cancel],[data-new],[data-col],[data-found],[data-up],[data-gar],[data-truck],[data-hire],[data-fire],[data-recol],[data-hq],[data-air]');
    if (!b) return; const D = b.dataset;
    if (D.air && window.KZ_AIR) { if (window.sndClick) sndClick(0.03, 2.2); KZ_AIR.click(D); if (MENU.open) render(); return; }
    if (window.sndClick) sndClick(0.03, 2.2);
    if (D.tune) { if (buyTune(+D.tune)) render(); } else if (D.navg) { const g = window.KZ_GARAGE && KZ_GARAGE.G[CO.garages[CO.hq] ? CO.hq : Object.keys(CO.garages)[0]]; if (g) { navSet(g.entry.x, g.entry.z); closeMenu(); showMsg('📍 Navi zur Garage gesetzt'); } } else if (D.navt) navToTruck(); else if (D.navj) navToJob(); else if (D.tab) { MENU.tab = D.tab; render(); }
    else if (D.x) closeMenu();
    else if (D.acc !== undefined) acceptJob(MKT.offers[+D.acc]);
    else if (D.cancel) { cancelJob(); render(); }
    else if (D.new) { genOffers(); render(); }
    else if (D.col) { MENU.col = D.col; CO.name = ($id('trkName') || {}).value || CO.name; render(); }
    else if (D.found) {
      const name = (($id('trkName') || {}).value || '').trim();
      if (name.length < 2) { showMsg('Bitte einen Firmennamen eingeben'); return; }
      if (!pay(PRICE.garages[0])) return;
      Object.assign(CO, { founded: true, name, color: MENU.col, hq: $id('trkHq').value, garages: { [$id('trkHq').value]: 1 }, trucks: 1, drivers: [] });
      coSave(); paintTrucks(); buildGarages(); showMsg(`🏢 ${name} gegründet!`); render();
    } else if (D.up) { const l = CO.garages[D.up]; if (l < 3 && pay(PRICE.up[l])) { CO.garages[D.up] = l + 1; coSave(); buildGarages(); render(); } }
    else if (D.gar) { const id = $id('trkGar').value; if (id && pay(garagePrice())) { CO.garages[id] = 1; coSave(); buildGarages(); showMsg(`🏠 Garage gekauft: ${depById(id).name}`); render(); } }
    else if (D.truck) { if (CO.trucks < slots() && pay(PRICE.truck)) { CO.trucks++; coSave(); render(); } }
    else if (D.hire) {
      if (CO.trucks - 1 - CO.drivers.length <= 0 || !pay(PRICE.hire)) return;
      const n = DRV_NAMES.filter(x => !CO.drivers.some(d => d.n === x)); CO.drivers.push({ n: n[Math.random() * n.length | 0] || 'Fahrer', skill: 1 + Math.random(), earned: 0, km: 0 });
      coSave(); render();
    } else if (D.fire !== undefined) { CO.drivers.splice(+D.fire, 1); coSave(); render(); }
    else if (D.hq) { if (CO.garages[D.hq]) { CO.hq = D.hq; coSave(); buildGarages(); showMsg(`⭐ Hauptgarage: ${depById(D.hq).name} – deine LKW stehen jetzt dort`); render(); } }
    else if (D.recol) { CO.color = D.recol; coSave(); paintTrucks(); buildGarages(); render(); }
  }

  /* ---------- Symbole auf großer Karte (K) und Minikarte: 🏭 Depots, 🏠 eigene Garagen, 🚛 freie LKW, Auflieger ---------- */
  const freeTrucks = () => vehicles.filter(v => isTruckV(v) && !v.wreck && (!v.d || v.i === ride.v));
  window.mapExtraMarks = function (g, P, big, fs) {
    g.textAlign = 'center'; if (big) fs = Math.max(22, fs);
    const lab = (txt, x, y, col) => { g.font = `bold ${Math.max(13, Math.round(fs * 0.7))}px system-ui,sans-serif`; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(txt, x, y); g.fillStyle = col; g.fillText(txt, x, y); };
    for (const d of DEP) {
      const q = P(d.x, d.z); if (!q) continue;
      const own = CO.founded && CO.garages[d.id], ic = own ? '🏠' : d.type === 'spedition' ? '🚛' : '🏭';
      g.font = `${big ? fs : 11}px sans-serif`; g.fillText(ic, q[0], q[1] + (big ? 5 : 4));
      if (own && d.id === (CO.garages[CO.hq] ? CO.hq : Object.keys(CO.garages)[0])) { g.font = `${big ? Math.round(fs * 0.7) : 9}px sans-serif`; g.fillText('⭐', q[0] + (big ? fs * 0.6 : 7), q[1] - (big ? fs * 0.4 : 5)); }
      if (big) lab(own ? `${CO.name} · ${d.name}` : d.name, q[0], q[1] + fs + 6, d.type === 'spedition' || own ? '#ffcc33' : '#9fd8ff');
    }
    for (const v of freeTrucks()) {
      const q = P(v.i === ride.v ? ride.pos.x : v.x, v.i === ride.v ? ride.pos.z : v.z); if (!q) continue;
      g.fillStyle = '#ffcc33'; g.beginPath(); g.arc(q[0], q[1], big ? 14 : 6, 0, 7); g.fill();
      g.font = `${big ? 18 : 9}px sans-serif`; g.fillText('🚛', q[0], q[1] + (big ? 5 : 3));
      if (big) lab('LKW', q[0], q[1] - 18, '#ffcc33');
    }
    if (JOB && JOB.phase === 'deliver') { const b = depById(JOB.b), q = P(b.x, b.z); if (q) { g.fillStyle = '#3dff7a'; g.beginPath(); g.arc(q[0], q[1], big ? 16 : 7, 0, 7); g.fill(); g.font = `px sans-serif`; g.fillText('🏁', q[0], q[1] + (big ? 6 : 3)); if (big) lab('Ziel: ' + b.name, q[0], q[1] - 20, '#3dff7a'); } }
    if (TR.mesh && TR.att < 0) { const q = P(TR.x, TR.z); if (q) { g.font = `${big ? fs : 11}px sans-serif`; g.fillText('📦', q[0], q[1] + 4); if (big) lab('Auflieger', q[0], q[1] - 12, '#37c8ff'); } }
  };
  function navToTruck() {
    const p = me.pos; let best = null, bd = 1e9;
    for (const v of freeTrucks()) { const d = Math.hypot(v.x - p.x, v.z - p.z); if (d < bd) { bd = d; best = v; } }
    if (!best) { showMsg('Gerade ist kein LKW frei'); return; }
    navSet(best.x, best.z); closeMenu(); showMsg(`📍 Navi zum LKW gesetzt (${bd > 1000 ? (bd / 1000).toFixed(1) + ' km' : Math.round(bd) + ' m'}) – dort E drücken`);
  }
  function navToJob() {
    if (!JOB) { showMsg('Kein Auftrag – erst einen annehmen'); return; }
    const t = JOB.phase === 'pickup' ? { x: TR.x, z: TR.z } : depById(JOB.b);
    navSet(t.x, t.z); closeMenu(); showMsg(JOB.phase === 'pickup' ? '📍 Navi zum Auflieger gesetzt' : '📍 Navi zum Ziel gesetzt');
  }

  /* ---------- Schleife ---------- */
  let last = performance.now();
  (function loop() {
    requestAnimationFrame(loop);
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    try { if (window.KZ_GARAGE) KZ_GARAGE.tick(dt); copsTick(dt);
      if (inTruck()) {   // Tempobegrenzer je Tuning-Stufe
        const vm = tuneOf(ride.v).v / 3.6, sp = Math.hypot(ride.cvx || 0, ride.cvz || 0);
        if (sp > vm) { const k = Math.max(vm / sp, 1 - dt * 1.5); ride.cvx *= k; ride.cvz *= k; }
      }
      for (const v of vehicles) if (v.mesh.swSpin) v.mesh.swSpin.rotation.x = v.i === ride.v ? -(ride.steerS || 0) * 2.4 : 0;   // Lenkrad dreht mit
      trailerTick(dt); if (!JOB) { RING.visible = BEAM.visible = ZONE.visible = false; } hudTick(); }
    catch (e) { if (!loop.err) { loop.err = 1; console.error('Spedition:', e); } }
  })();
  window.KZ_TRUCK = { CO, TR, MKT, get job() { return JOB; }, genOffers, acceptJob, couplePress, depots: DEP, pay, earn, coSave, render, closeMenu, MENU };
})();
