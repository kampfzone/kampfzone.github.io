// Überfälle: in den Laden gehen, Verkäufer ausschalten, Kasse aufbrechen (H), Tresor aufbohren (H) – dann kommt die Polizei
(function () {
  const COOLDOWN = 300000;
  let rob = null, chase = null;
  const spots = () => window.ROB_SPOTS || [];
  const dist = (a, b) => Math.hypot(me.pos.x - a, me.pos.z - b);
  function alive() { const p = typeof H !== 'undefined' && H.players && H.players[myId]; return p ? p.alive !== false : true; }
  const host = () => typeof isHost !== 'undefined' && isHost;

  // ---- Kasse + Tresor als 3D-Teile (erst gebaut, wenn man in der Nähe ist) ----
  const M = {};
  function mats() {
    if (M.reg) return;
    M.reg = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.5, metalness: 0.4 });
    M.scr = new THREE.MeshBasicMaterial({ color: 0x38e07b });
    M.safe = new THREE.MeshStandardMaterial({ color: 0x4a4f57, roughness: 0.35, metalness: 0.8 });
    M.gold = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.3, metalness: 0.9 });
    M.cash = new THREE.MeshStandardMaterial({ color: 0x5fae5a, roughness: 0.8 });
  }
  function box(w, h, d, m, x, y, z, parent) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); parent.add(o); return o; }
  function build(s) {
    mats(); s.built = true;
    const gr = groundH(s.reg[0], s.reg[1]);
    const r = new THREE.Group(); r.position.set(s.reg[0], gr + 1.05, s.reg[1]); scene.add(r);
    box(0.45, 0.18, 0.4, M.reg, 0, 0.09, 0, r); const scr = box(0.05, 0.22, 0.3, M.scr, 0.15, 0.3, 0, r); scr.rotation.z = 0.3;
    s.drawer = box(0.4, 0.07, 0.36, M.reg, 0, 0.03, 0, r);
    const sg = groundH(s.safe[0], s.safe[1]);
    const sf = new THREE.Group(); sf.position.set(s.safe[0], sg, s.safe[1]); scene.add(sf);
    box(0.9, 1.0, 0.7, M.safe, 0, 0.5, 0, sf);
    box(0.85, 0.06, 0.62, M.cash, 0, 0.55, 0, sf); box(0.3, 0.12, 0.2, M.gold, 0.2, 0.62, 0, sf);
    if (s.yaw !== undefined) { r.rotation.y = s.yaw + Math.PI; sf.rotation.y = s.yaw; }   // echte Läden stehen schräg (laeden.js)
    const front = s.yaw === undefined && s.safe[1] > s.z ? -1 : 1;   // Tür zeigt in den Laden
    s.door = new THREE.Group(); s.door.position.set(-0.45, 0.5, front * 0.36); sf.add(s.door);
    box(0.9, 0.95, 0.06, M.safe, 0.45, 0, 0, s.door); box(0.12, 0.12, 0.08, M.gold, 0.7, 0, front * 0.05, s.door);
    s.front = front;
  }

  // ---- Verkäufer: steht hinter der Theke (ein stiller Bot) ----
  const CLERK_NAMES = ['Herr Yilmaz', 'Frau Becker', 'Herr Schulz', 'Frau Nowak', 'Herr Weber', 'Frau Klein', 'Herr Popescu', 'Frau Wagner'];
  function spawnClerk(s) {
    const id = 'clerk' + (botN++), x = s.clerk[0], z = s.clerk[1], y = groundH(x, z);
    H.players[id] = { id, name: '[VERKÄUFER] ' + CLERK_NAMES[botN % CLERK_NAMES.length], color: '#e8e8e8', team: -1, clerk: true,
      x, y, z, ry: Math.atan2(s.reg[0] - x, s.reg[1] - z), rx: 0, hp: 60, alive: true, k: 0, d: 0, bot: true, w: 3, f: 0, lastHit: 0 };
    H.bots.push({ id, clerk: true, gun: BOT_GUNS[0], pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), onGround: true, yaw: 0, pitch: 0,
      wp: null, target: null, think: 0, nextShot: 0, strafe: 1, strafeT: 0, stuckT: 0, lastPos: new THREE.Vector3(x, y, z), crouchT: 0 });
    s.clerkId = id;
  }
  function removeBot(id) {
    delete H.players[id];
    const i = H.bots.findIndex(b => b.id === id); if (i >= 0) H.bots.splice(i, 1);
    $('botCount').textContent = H.bots.length;
  }
  function clerkAlive(s) { const p = s.clerkId && H.players[s.clerkId]; return !!(p && p.alive); }

  function refill(s) {   // nach 5 Minuten ist der Laden wieder voll
    s.regDone = s.safeDone = false; s.robbedAt = 0;
    if (s.drawer) s.drawer.position.x = 0;
    if (s.door) s.door.rotation.y = 0;
  }

  window.robPress = function () {
    if (typeof running !== 'undefined' && !running) return;
    if (rob) return showMsg('Überfall läuft schon …');
    for (const s of spots()) {
      const atReg = dist(s.reg[0], s.reg[1]) < 2.0, atSafe = dist(s.safe[0], s.safe[1]) < 1.9;
      if (!atReg && !atSafe) continue;
      if (clerkAlive(s)) return showMsg('👤 Der Verkäufer passt auf – schalte ihn erst aus!');
      if (atSafe) {
        if (s.safeDone) return showMsg('Der Tresor ist leer');
        rob = { s, safe: true, end: Date.now() + 12000, dur: 12000 }; startChase(4); return;
      }
      if (s.regDone) return showMsg('Die Kasse ist leer');
      rob = { s, safe: false, end: Date.now() + 5000, dur: 5000 }; return;
    }
    showMsg('Geh in einen Laden: zur Kasse auf der Theke oder zum Tresor hinten an der Wand');
  };
  function bar(f) { const n = Math.round(f * 10); return '▰'.repeat(n) + '▱'.repeat(10 - n); }

  // ---- Polizei mit Streifenwagen: fahren auf den Straßen hinterher, rammen, steigen aus ----
  let copPaint = null, lbOn = null, lbOff = null;
  function makePoliceCar(x, z, yaw) {
    if (!copPaint) {
      copPaint = new THREE.MeshStandardMaterial({ color: 0xf2f4f7, roughness: 0.35, metalness: 0.4 });
      lbOn = new THREE.MeshBasicMaterial({ color: 0x3a6bff }); lbOff = new THREE.MeshBasicMaterial({ color: 0x0a1440 });
    }
    const v = makeCar(copPaint);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.18, 1.86), new THREE.MeshStandardMaterial({ color: 0x1f8a4c }));
    stripe.position.set(0, 0.62, 0); v.root.add(stripe);
    const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.4), lbOn), l2 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.4), lbOff);
    l1.position.set(-0.2, 1.42, 0.25); l2.position.set(-0.2, 1.42, -0.25); v.root.add(l1, l2);
    v.root.position.set(x, groundH(x, z), z); v.root.rotation.y = yaw;
    return { v, x, z, yaw, sp: 0, l1, l2, out: false, crew: [], ramT: 0, ph: Math.random() };
  }
  function spawnCop(x, z) {
    const id = 'cop' + (botN++), y = groundH(x, z);
    const g = BOT_GUNS[botN % BOT_GUNS.length];
    H.players[id] = { id, name: '[POLIZEI] ' + BOT_NAMES[botN % BOT_NAMES.length], color: '#1f5fd1', team: -1,
      x, y, z, ry: 0, rx: 0, hp: 100, alive: true, k: 0, d: 0, bot: true, w: g[0], f: 0, lastHit: 0 };
    H.bots.push({ id, cop: myId, gun: g, pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), onGround: false, yaw: 0, pitch: 0,
      wp: null, target: null, think: 0, nextShot: 0, strafe: 1, strafeT: 0, stuckT: 0, lastPos: new THREE.Vector3(x, y, z), crouchT: 0 });
    chase.cops.push(id);
    $('botCount').textContent = H.bots.length;
    return id;
  }
  window.robChase = () => chase;
  // Sterne: 1 Stern = 1 Streifenwagen (max. 5). Mehr Sterne durch Tresor, erschossene Polizisten.
  const LOST_TIME = 120000, GRACE = 6000;   // 6 s ohne Sicht wissen sie noch, wo du bist, dann suchen sie 2 Minuten
  function startChase(stars) {
    if (!host()) return showMsg('🚨 Alarm! (Polizei kommt nur, wenn du das Spiel gestartet hast)');
    if (!chase) { const P = playerPos(); chase = { cops: [], cars: [], stars: 0, lost: 0, hid: 0, seen: true, K: { x: P.x, y: P.y, z: P.z }, S: null, sT: 0, heli: null, dead: new Set() }; showMsg('🚨 Alarm! Die Polizei ist unterwegs!'); }
    chase.lost = chase.hid = 0; const Q = playerPos(); chase.K = { x: Q.x, y: Q.y, z: Q.z };
    setStars(Math.max(chase.stars, stars));
  }
  window.robWanted = startChase;   // zum Testen: robWanted(3)
  window.robEnd = msg => { if (chase) endChase(msg); };   // Spedition (company.js): LKW gestellt
  function setStars(n) {
    chase.stars = Math.min(5, n);
    while (chase.cars.length < chase.stars + 1) addCar();   // immer ein Wagen mehr als Sterne
    if (chase.stars >= 2 && !chase.heli) chase.heli = makeCopHeli();
  }
  // Startpunkt auf einer Straße, 60–100 m weg (sonst irgendwo im Kreis)
  function addCar() {
    const P = playerPos(), streets = window.MAP_STREETS || [], D = flow(P);
    if (D && D.size) {   // Veitsbronn: Straßenfeld, von dem ein Weg zum Spieler führt
      const c = NET.at(P.x, P.z, 110).filter(n => D.has(n[2]) && Math.hypot(n[0] - P.x, n[1] - P.z) > 60), n = c[Math.floor(Math.random() * c.length)];
      if (n) return chase.cars.push(makePoliceCar(n[0], n[1], Math.atan2(-(P.z - n[1]), P.x - n[0])));
    }
    for (let k = 0; k < 40 && streets.length; k++) {
      const [x0, z0, x1, z1] = streets[Math.floor(Math.random() * streets.length)];
      const x = x0 + Math.random() * (x1 - x0), z = z0 + Math.random() * (z1 - z0), d = Math.hypot(x - P.x, z - P.z);
      if (d > 60 && d < 100) return chase.cars.push(makePoliceCar(x, z, Math.atan2(-(P.z - z), P.x - x)));
    }
    const a = Math.random() * Math.PI * 2, x = P.x + Math.cos(a) * 70, z = P.z + Math.sin(a) * 70;
    chase.cars.push(makePoliceCar(x, z, a + Math.PI));
  }
  function endChase(msg) {
    for (const id of chase.cops) removeBot(id);
    for (const c of chase.cars) scene.remove(c.v.root);
    if (chase.heli) scene.remove(chase.heli.v.root, chase.heli.cone);
    chase = null; siren(0); showMsg(msg);
  }
  const riding = () => typeof ride !== 'undefined' && ride.v >= 0;
  function playerPos() { return riding() ? ride.pos : me.pos; }
  function playerSpeed() {
    if (!riding()) return Math.hypot(me.vel.x, me.vel.z);
    return ride.kind === 'car' ? Math.hypot(ride.vel.x, ride.vel.z) : Math.abs(ride.speed);
  }
  // Straßen-Navigation: auf einer Straße fährt der Wagen an ihr entlang, an Kreuzungen biegt er ab
  function streetsAt(x, z) { return (window.MAP_STREETS || []).filter(([x0, z0, x1, z1]) => x > x0 - 1 && x < x1 + 1 && z > z0 - 1 && z < z1 + 1); }
  /* Karten mit vielen kurzen Straßenstücken (Veitsbronn: alle 5 m ein Feld): Weg über die Straßen zum Spieler suchen.
     Vom Spieler aus wird die Entfernung über die Straßenfelder verteilt (250 m Umkreis, höchstens alle 1,5 s neu). */
  let NET = null, FLOW = null;
  function flow(P) {
    const S = window.MAP_STREETS || []; if (S.length < 3000) return null;
    const C = 8, k = (i, j) => i * 65536 + j;
    if (!NET || NET.n !== S.length) { NET = { n: S.length, g: new Map() }; S.forEach(([x0, z0, x1, z1], id) => { if (x1 - x0 > 12 || z1 - z0 > 12) return; const x = (x0 + x1) / 2, z = (z0 + z1) / 2, q = k(Math.floor(x / C), Math.floor(z / C)); let a = NET.g.get(q); if (!a) NET.g.set(q, a = []); a.push([x, z, id]); }); }
    NET.at = NET.at || ((x, z, r) => { const o = []; for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) for (const n of NET.g.get(k(i, j)) || []) if (Math.hypot(n[0] - x, n[1] - z) < r) o.push(n); return o; });
    const now = performance.now();
    if (!FLOW || now - FLOW.t > 1500) {
      const D = new Map(); let front = NET.at(P.x, P.z, 40); const d0 = Math.min(...front.map(n => Math.hypot(n[0] - P.x, n[1] - P.z)));
      front = front.filter(n => Math.hypot(n[0] - P.x, n[1] - P.z) < d0 + 3); front.forEach(n => D.set(n[2], 0));
      for (let step = 1; front.length && step < 120; step++) { const nx = []; for (const n of front) for (const m of NET.at(n[0], n[1], 7.6)) if (!D.has(m[2]) && Math.hypot(m[0] - P.x, m[1] - P.z) < 250) { D.set(m[2], step); nx.push(m); } front = nx; }
      FLOW = { t: now, D };
    }
    return FLOW.D;
  }
  function steerNet(c, P, D) {
    let best = null; for (const n of NET.at(c.x, c.z, 25)) if (D.has(n[2])) { const q = Math.hypot(n[0] - c.x, n[1] - c.z); if (!best || q < best[0]) best = [q, n]; }
    if (!best) return [P.x, P.z];
    let n = best[1]; for (let h = 0, m2 = 2 + Math.floor((c.sp || 0) / 14); h < m2; h++) { let m = null; for (const o of NET.at(n[0], n[1], 7.6)) if (D.has(o[2]) && D.get(o[2]) < D.get(n[2]) && (!m || D.get(o[2]) < D.get(m[2]))) m = o; if (!m) return [P.x, P.z]; n = m; }
    return [n[0], n[1]];
  }
  function steerTarget(c, P, d) {
    if (d < 30) return [P.x, P.z];   // nah dran: direkt drauf
    const D = flow(P); if (D) return D.size ? steerNet(c, P, D) : [P.x, P.z];   // abseits aller Straßen: direkt
    const on = streetsAt(c.x, c.z);
    if (!on.length) {   // abseits: zur nächsten Straße oder direkt
      let best = null, bd = 1e9;
      for (const [x0, z0, x1, z1] of window.MAP_STREETS || []) {
        const qx = Math.max(x0, Math.min(x1, c.x)), qz = Math.max(z0, Math.min(z1, c.z)), q = Math.hypot(qx - c.x, qz - c.z);
        if (q < bd) { bd = q; best = [qx, qz]; }
      }
      return best && bd < 25 && bd < d * 0.5 ? best : [P.x, P.z];
    }
    // Ziel liegt auf derselben Straße? → hinfahren. Sonst die Achse nehmen, die mehr Strecke gutmacht
    for (const [x0, z0, x1, z1] of on) if (P.x > x0 - 2 && P.x < x1 + 2 && P.z > z0 - 2 && P.z < z1 + 2) return [P.x, P.z];
    const dx = P.x - c.x, dz = P.z - c.z;
    let tx = c.x, tz = c.z, bestGain = -1;
    for (const [x0, z0, x1, z1] of on) {
      const alongX = x1 - x0 > z1 - z0, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      const gain = alongX ? Math.abs(dx) : Math.abs(dz);
      if (gain > bestGain) {
        bestGain = gain;
        if (alongX) { tx = c.x + Math.sign(dx) * 25; tz = mz + (Math.sign(dz) || 1) * Math.min(2.5, (z1 - z0) / 4); tx = Math.max(x0, Math.min(x1, tx)); }
        else { tz = c.z + Math.sign(dz) * 25; tx = mx + (Math.sign(dx) || 1) * Math.min(2.5, (x1 - x0) / 4); tz = Math.max(z0, Math.min(z1, tz)); }
      }
    }
    return [tx, tz];
  }
  // Sirene (Tatütata) – lauter, je näher der nächste Streifenwagen
  let sirO = null, sirG = null;
  function siren(vol) {
    if (typeof actx === 'undefined' || !actx || !master) return;
    if (!sirO && vol > 0) {
      sirO = actx.createOscillator(); sirO.type = 'square'; sirG = actx.createGain(); sirG.gain.value = 0;
      const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800;
      sirO.connect(f); f.connect(sirG); sirG.connect(master); sirO.start();
    }
    if (!sirO) return;
    sirG.gain.setTargetAtTime(vol * 0.09, actx.currentTime, 0.1);
    sirO.frequency.setValueAtTime(Math.floor(performance.now() / 650) % 2 ? 466 : 622, actx.currentTime);
    if (vol <= 0) { const o = sirO; sirO = null; setTimeout(() => { try { o.stop(); } catch (e) {} }, 400); }
  }
  /* ---------- Hartnäckige Verfolgung: Sicht, Hubschrauber, Wagen, die wieder vor dir auftauchen ---------- */
  let heliPaint = null, coneMat = null, coneGeo = null;
  function makeCopHeli() {
    if (!heliPaint) {
      heliPaint = new THREE.MeshStandardMaterial({ color: 0x1b4f9c, roughness: 0.4, metalness: 0.35 });
      coneMat = new THREE.MeshBasicMaterial({ color: 0xfff6d0, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
      coneGeo = new THREE.ConeGeometry(1, 1, 20, 1, true); coneGeo.translate(0, -0.5, 0); coneGeo.rotateX(-Math.PI / 2);
    }
    const old = HELI_MAT.body; let v;
    HELI_MAT.body = heliPaint; try { v = makeHeli(); } finally { HELI_MAT.body = old; }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), lbOn); lamp.position.set(-0.4, 0.75, 0); v.root.add(lamp);
    const cone = new THREE.Mesh(coneGeo, coneMat); cone.frustumCulled = false; scene.add(cone);
    const P = playerPos(), a = Math.random() * 6.28;
    return { v, cone, lamp, x: P.x + Math.cos(a) * 220, z: P.z + Math.sin(a) * 220, y: P.y + 60, vx: 0, vz: 0, a };
  }
  const known = () => chase.hid < GRACE;   // wissen sie gerade, wo du bist?
  function goal() { return known() || !chase.S ? chase.K : chase.S; }
  // Alle 0,25 s: Sieht dich ein Wagen, ein Polizist oder der Hubschrauber?
  let sightT = 0;
  function sight(now) {
    if (now - sightT < 250) return;
    const step = Math.min(500, now - sightT); sightT = now;
    const P = playerPos(), py = P.y + 1.3, sees = (x, y, z, r) => Math.hypot(x - P.x, z - P.z) < r && lineOfSight(x, y, z, P.x, py, P.z), h = chase.heli;
    chase.seen = !!(h && sees(h.x, h.y, h.z, 320)) || chase.cars.some(c => sees(c.x, c.v.root.position.y + 1.5, c.z, 130))
      || chase.cops.some(id => { const p = H.players[id]; return p && p.alive && sees(p.x, p.y + 1.6, p.z, 130); });
    chase.hid = chase.seen ? 0 : chase.hid + step;
    if (known()) { chase.K = { x: P.x, y: P.y, z: P.z }; chase.S = null; }
    else if (now - chase.sT > 7000 || !chase.S) {   // Suche: immer größere Kreise um die letzte bekannte Stelle
      chase.sT = now; const R = Math.min(90, 12 + (chase.hid - GRACE) / 900), a = Math.random() * 6.28, q = R * Math.sqrt(Math.random());
      chase.S = { x: chase.K.x + Math.cos(a) * q, y: chase.K.y, z: chase.K.z + Math.sin(a) * q };
    }
  }
  function flyHeli(h, dt, now, pSp) {
    const G = goal(); h.a += dt * 0.3;
    if (known() && Math.hypot(G.x - h.x, G.z - h.z) > 700) { h.x = G.x + Math.cos(h.a) * 330; h.z = G.z + Math.sin(h.a) * 330; h.y = G.y + 70; h.vx = h.vz = 0; }   // viel zu weit weg: neuer Hubschrauber kommt
    const tx = G.x + Math.cos(h.a) * 26, tz = G.z + Math.sin(h.a) * 26, dx = tx - h.x, dz = tz - h.z, d = Math.hypot(dx, dz) || 1;
    const sp = Math.min(d * 0.9, Math.min(110, Math.max(45, pSp * 1.2 + 12))), k = 1 - Math.exp(-2.2 * dt);
    const lead = known() && riding() && ride.vel ? 1 : 0, lx = lead * (ride.vel.x || 0), lz = lead * (ride.vel.z || 0), lq = Math.min(1, 100 / (Math.hypot(lx, lz) || 1));
    h.vx += (dx / d * sp + lx * lq - h.vx) * k; h.vz += (dz / d * sp + lz * lq - h.vz) * k;
    h.x += h.vx * dt; h.z += h.vz * dt;
    const ty = Math.max(groundH(h.x, h.z) + 24, G.y + 36); h.y += (ty - h.y) * (1 - Math.exp(-1.6 * dt));
    const v = Math.hypot(h.vx, h.vz), r = h.v.root, want = v > 4 ? Math.atan2(-h.vz, h.vx) : Math.atan2(-(G.z - h.z), G.x - h.x);
    let dy = want - r.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    r.rotation.y += dy * Math.min(1, dt * 2.5); r.rotation.z = -Math.min(0.28, v * 0.006); r.position.set(h.x, h.y, h.z);
    h.v.rotor.rotation.y += dt * 32; h.v.tail.rotation.z += dt * 50; h.lamp.material = Math.floor(now / 180) % 2 ? lbOn : lbOff;
    const gy = known() ? G.y : groundH(G.x, G.z), L = Math.hypot(G.x - h.x, G.z - h.z, gy - h.y);
    h.cone.visible = L < 160; h.cone.position.set(h.x, h.y + 0.6, h.z); h.cone.lookAt(G.x, gy, G.z); h.cone.scale.set(4.5, 4.5, L + 1);
  }
  // Abgehängter Wagen: kommt ungesehen auf einer Straße in deiner Nähe wieder (am liebsten vor dir)
  const _pv = new THREE.Vector3();
  function hidden(x, z) {
    const y = groundH(x, z) + 1; _pv.set(x, y, z).project(camera);
    if (_pv.z > 1 || Math.abs(_pv.x) > 1.15 || Math.abs(_pv.y) > 1.3) return true;
    return !lineOfSight(camera.position.x, camera.position.y, camera.position.z, x, y, z);
  }
  function comeBack(c, P, pSp) {
    const v = riding() ? ride.vel : me.vel, vx = v ? v.x : 0, vz = v ? v.z : 0, D = flow(P), S = window.MAP_STREETS || []; let pts = [];
    if (D) pts = D.size ? NET.at(P.x, P.z, 120).filter(n => D.has(n[2])) : [];
    else for (let k = 0; k < 400 && S.length; k++) { const s = S[Math.floor(Math.random() * S.length)]; pts.push([s[0] + Math.random() * (s[2] - s[0]), s[1] + Math.random() * (s[3] - s[1])]); }
    pts = pts.filter(n => { const d = Math.hypot(n[0] - P.x, n[1] - P.z); return d > 45 && d < 120 && !chase.cars.some(o => o !== c && Math.hypot(o.x - n[0], o.z - n[1]) < 9); });
    if (!pts.length) for (let k = 0; k < 24; k++) { const a = Math.random() * 6.28, q = 65 + Math.random() * 45; pts.push([P.x + Math.cos(a) * q, P.z + Math.sin(a) * q]); }   // querfeldein
    for (let i = pts.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pts[i], pts[j]] = [pts[j], pts[i]]; }
    const ahead = n => (n[0] - P.x) * vx + (n[1] - P.z) * vz > 0;
    if (pSp > 8) pts = pts.filter(ahead).slice(0, 20).concat(pts.filter(n => !ahead(n)).slice(0, 20));
    const n = pts.slice(0, 40).find(q => hidden(q[0], q[1])); if (!n) return false;
    c.x = n[0]; c.z = n[1]; c.yaw = Math.atan2(-(P.z - c.z), P.x - c.x); c.sp = ahead(n) ? 8 : Math.min(60, pSp + 6); c.best = 1e9; c.bestT = c.farT = 0;
    return true;
  }
  // Polizist zu Fuß ohne Sicht: läuft zu deiner letzten Stelle, in echten Läden durch die Tür, um Hindernisse herum
  window.copWaypoint = function (b) {
    if (!chase) return null;
    const now = performance.now(), x = b.pos.x, z = b.pos.z;
    if (b.detT > now) return b.det;
    if (!b.mT || now - b.mT > 900) {
      if (b.mT && now - b.mT < 1500 && Math.hypot(x - b.mx, z - b.mz) < 1.2) {   // hängt fest: seitlich vorbei
        const G = goal(), a = Math.atan2(G.z - z, G.x - x) + (Math.random() < 0.5 ? -1 : 1) * (1.2 + Math.random() * 0.8), q = 6 + Math.random() * 9;
        b.det = [x + Math.cos(a) * q, z + Math.sin(a) * q]; b.detT = now + 1100 + Math.random() * 900; b.mT = 0; return b.det;
      }
      b.mT = now; b.mx = x; b.mz = z;
    }
    const G = goal(), in1 = window.shopAt && shopAt(x, z), in2 = window.shopAt && shopAt(G.x, G.z);
    if (in1 !== in2) {
      const s = in2 || in1, [u, v] = s.L(x, z), door = Math.abs(u - s.du) < 0.7 && v < 2.4 && v > -2.2;
      if (in1 && in1 !== in2) { const [p, q] = in1.L(x, z); return in1.P(in1.du, Math.abs(p - in1.du) < 0.7 && q > -2.2 ? 2.2 : -1.4); }
      return s.P(s.du, door ? -1.8 : 1.7);
    }
    return [G.x, G.z];
  };
  window.copSpeed = (b, base) => { const P = chase ? chase.K : null, d = P ? Math.hypot(P.x - b.pos.x, P.z - b.pos.z) : 0; return d > 30 ? 11.5 : d > 12 ? 9.5 : Math.max(base, 6.5); };

  let lastT = performance.now(), ramAll = 0;
  function driveCars() {
    const now = performance.now(), dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    if (!chase) return;
    sight(now);
    const P = playerPos(), pSp = playerSpeed(), kn = known(), G = goal(), maxSp = 28 + chase.stars * 3;   // 31–43 m/s, beim Aufholen mehr
    if (chase.heli) flyHeli(chase.heli, dt, now, pSp);
    let nearest = 1e9;
    for (const c of chase.cars) {
      const bl = Math.floor(now / 140 + c.ph * 4) % 2;
      c.l1.material = bl ? lbOn : lbOff; c.l2.material = bl ? lbOff : lbOn;
      const dx = P.x - c.x, dz = P.z - c.z, d = Math.hypot(dx, dz), g = Math.hypot(G.x - c.x, G.z - c.z);
      nearest = Math.min(nearest, d);
      if (c.out) {   // Polizisten stehen draußen – bist du weg, steigen sie wieder ein
        if (kn && ((pSp > 6 && d > 24) || d > 50) && c.crew.every(id => !H.players[id] || Math.hypot(H.players[id].x - P.x, H.players[id].z - P.z) > 24)) {
          for (const id of c.crew) if (H.players[id] && H.players[id].alive) removeBot(id);
          chase.cops = chase.cops.filter(id => H.players[id]); c.crew = []; c.out = false; c.sp = 0; c.footT = 0; c.best = 1e9; c.bestT = 0;
        }
        continue;
      }
      c.footT = kn && !riding() && d < 18 ? (c.footT || 0) + dt : 0;
      // Du stehst, läufst schon länger um den Wagen herum oder sie suchen dich hier: 2 Polizisten steigen aus
      if (kn ? (d < 16 && pSp < 3) || c.footT > 1.8 : Math.hypot(chase.K.x - c.x, chase.K.z - c.z) < 20) {
        c.out = true; c.sp = 0;
        const sx = -Math.sin(c.yaw) * 2.3, sz = -Math.cos(c.yaw) * 2.3;
        c.crew = [spawnCop(c.x + sx, c.z + sz), spawnCop(c.x - sx, c.z - sz)];
        continue;
      }
      // Abgehängt (weit weg) oder kommt seit 7 s nicht näher: an anderer Stelle wieder auftauchen
      if (kn) {
        c.farT = d > 165 ? (c.farT || 0) + dt : 0;
        if (!c.bestT || d < (c.best || 1e9) - 4) { c.best = d; c.bestT = now; }
        if ((c.farT > 1 || (d > 40 && now - c.bestT > 7000)) && now > (c.backT || 0) && hidden(c.x, c.z)) { c.backT = now + 1200; comeBack(c, P, pSp); continue; }
      }
      const [tx, tz] = kn && d > 30 && now - c.bestT > 3500 ? [P.x, P.z] : steerTarget(c, G, g);   // kommt auf der Straße nicht näher: direkt
      const want = Math.atan2(-(tz - c.z), tx - c.x);
      let dy = want - c.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      c.yaw += Math.max(-1, Math.min(1, dy * 3)) * 2.7 * dt;
      const turnSlow = Math.abs(dy) > 1.2 ? 0.35 : Math.abs(dy) > 0.45 ? 0.65 : 1;
      const run = !kn ? Math.min(maxSp, 22) : d > 45 ? Math.min(95, Math.max(maxSp, pSp + 12 + (d - 45) * 0.12)) : Math.max(Math.min(maxSp, pSp + 14), pSp + 8);
      const target = kn && d < 12 ? Math.max(pSp + 6, 8) : run * turnSlow;
      c.sp += Math.max(-16, Math.min(12, target - c.sp)) * dt * 1.6;
      c.x += Math.cos(c.yaw) * c.sp * dt; c.z += -Math.sin(c.yaw) * c.sp * dt;
      for (const o of chase.cars) if (o !== c) {   // Wagen fahren nicht ineinander
        const ox = c.x - o.x, oz = c.z - o.z, q = Math.hypot(ox, oz); if (q < 4 && q > 0.01) { c.x += ox / q * (4 - q) * 0.5; c.z += oz / q * (4 - q) * 0.5; }
      }
      const hit2 = window.KZ_SOLID ? KZ_SOLID.push(c) : 0;   // nicht durch Fahrzeuge fahren (solid.js)
      if (hit2 === 1) c.sp *= 1 - Math.min(0.9, dt * 3);
      // Rammen: Stoß + Schaden nach Tempo-Unterschied (Auto: schiebt es weg; zu Fuß: überfahren)
      if ((d < 3.4 || hit2 === 2) && Math.abs(P.y - c.v.root.position.y) < 3 && now - c.ramT > 900 && now - ramAll > (riding() ? 1400 : 900) && c.sp > 5) {
        c.ramT = ramAll = now;
        const rel = riding() ? Math.max(5, Math.min(25, c.sp - pSp * 0.8)) : Math.min(22, c.sp), nx = dx / (d || 1), nz = dz / (d || 1), hit = Math.round(2 + rel * (riding() ? 0.25 : 0.85));
        if (riding()) { ride.vel.x += nx * rel * 0.5; ride.vel.z += nz * rel * 0.5; ride.speed *= 0.8; }
        applyDamage(myId, hit, chase.cops[0] || 'police', typeof CAR_W !== 'undefined' ? CAR_W : 0, false);
        me.shake = Math.max(me.shake || 0, 0.5); sndThud(1); c.sp *= 0.6;
        showMsg('💥 Die Polizei rammt dich!');
      }
      if (hit2 === 2) c.sp = Math.min(c.sp, pSp + 3);
      c.v.root.position.set(c.x, groundH(c.x, c.z), c.z);
      c.v.root.rotation.y = c.yaw;
      for (const s of c.v.spinners || []) s.rotation.z -= c.sp * dt * 2.5;
    }
    siren(nearest < 150 ? Math.max(0.1, 1 - nearest / 150) : 0);
  }
  (function loop() { requestAnimationFrame(loop); if (chase) driveCars(); else lastT = performance.now(); })();

  let tick = 0;
  setInterval(() => {
    if (typeof running !== 'undefined' && !running) return;
    const now = Date.now();
    // Läden in der Nähe: Kasse/Tresor bauen, Verkäufer hinstellen oder wegräumen
    if (++tick % 10 === 0) for (const s of spots()) {
      const d = dist(s.x, s.z);
      if (d < 45 && !s.built) build(s);
      if (s.robbedAt && now - s.robbedAt > COOLDOWN && d > 40) refill(s);
      if (!host()) continue;
      if (s.clerkId && !H.players[s.clerkId]) s.clerkId = null;
      if (d < (s.near || 35) && !s.clerkId && !s.robbedAt) spawnClerk(s);
      else if (s.clerkId && d > 60 && clerkAlive(s)) { removeBot(s.clerkId); s.clerkId = null; }
    }
    // Verkäufer erschossen → Alarm
    for (const s of spots()) if (s.clerkId && H.players[s.clerkId] && !H.players[s.clerkId].alive) {
      removeBot(s.clerkId); s.clerkId = null; s.robbedAt = s.robbedAt || now;
      showMsg('💀 Verkäufer ausgeschaltet – schnell zur Kasse (H)!'); startChase(2);
    }
    if (rob) {
      const s = rob.s, t = rob.safe ? s.safe : s.reg;
      if (!alive() || dist(t[0], t[1]) > 2.8) { rob = null; showMsg('❌ Abgebrochen – bleib an der ' + (t === s.safe ? 'Tresor' : 'Kasse') + '!'); }
      else if (now >= rob.end) {
        const safe = rob.safe;
        const gain = safe ? 800 + Math.floor(Math.random() * 1201) : 150 + Math.floor(Math.random() * 251);
        rob = null; s.robbedAt = s.robbedAt || now;
        if (safe) { s.safeDone = true; if (s.door) s.door.rotation.y = s.front * -1.7; }
        else { s.regDone = true; if (s.drawer) s.drawer.position.x = -0.3; }
        shopState.coins += gain; saveShop(); updateCoins(true);
        showMsg((safe ? '🔓 Tresor geknackt! +' : '💵 Kasse aufgebrochen! +') + gain + ' Münzen' + (safe ? '' : ' – hinten steht noch ein Tresor (H)'));
        startChase(2);
      } else {
        const f = 1 - (rob.end - now) / rob.dur;
        showMsg((rob.safe ? '🔩 Tresor wird aufgebohrt ' : '🔨 Kasse wird aufgebrochen ') + bar(f) + ' – bleib hier!');
      }
    }
    if (chase) {
      // Streife komplett ausgeschaltet → Wagen bleibt weg, dafür ein Stern mehr (und Verstärkung)
      for (const c of chase.cars.slice()) if (c.out && c.crew.length && c.crew.every(id => !H.players[id] || !H.players[id].alive)) {
        for (const id of c.crew) if (H.players[id]) removeBot(id);
        chase.cops = chase.cops.filter(id => H.players[id]);
        scene.remove(c.v.root); chase.cars.splice(chase.cars.indexOf(c), 1);
        if (chase.stars < 5) showMsg('⭐ Polizei ausgeschaltet – Fahndung verschärft!');
        setStars(chase.stars + 1);
      }
      const P = playerPos();
      const near = Math.min(1e9, ...chase.cars.map(c => Math.hypot(c.x - P.x, c.z - P.z)),
        ...chase.cops.filter(id => H.players[id] && H.players[id].alive).map(id => Math.hypot(H.players[id].x - P.x, H.players[id].z - P.z)));
      chase.lost = Math.max(0, chase.hid - GRACE);   // nur wer 6 s von niemandem gesehen wird, ist außer Sicht
      if (!alive()) endChase('🚔 Erwischt! Die Polizei hat dich gestellt.');
      else if (chase.lost >= LOST_TIME) endChase('😎 Entkommen! Die Polizei hat dich verloren.');
      else if (!rob && tick % 20 === 0) {
        const st = '⭐'.repeat(chase.stars) + '☆'.repeat(5 - chase.stars);
        showMsg('🚨 ' + st + (chase.lost ? ' · außer Sicht – noch ' + Math.ceil((LOST_TIME - chase.lost) / 1000) + ' s versteckt bleiben!'
          : ' FAHNDUNG – hau ab! · 🚓 ' + chase.cars.length + ' Streifenwagen' + (chase.heli ? ' + 🚁' : '') + ', nächster in ' + Math.round(near) + ' m'));
      }
    }
  }, 50);
})();
