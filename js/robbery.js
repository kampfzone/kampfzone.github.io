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
  const LOST_TIME = 120000, SIGHT = 85;   // die Polizei sucht 2 Minuten, bevor sie aufgibt
  function startChase(stars) {
    if (!host()) return showMsg('🚨 Alarm! (Polizei kommt nur, wenn du das Spiel gestartet hast)');
    if (!chase) { chase = { cops: [], cars: [], stars: 0, lost: 0, dead: new Set() }; showMsg('🚨 Alarm! Die Polizei ist unterwegs!'); }
    chase.lost = 0;
    setStars(Math.max(chase.stars, stars));
  }
  window.robWanted = startChase;   // zum Testen: robWanted(3)
  window.robEnd = msg => { if (chase) endChase(msg); };   // Spedition (company.js): LKW gestellt
  function setStars(n) {
    chase.stars = Math.min(5, n);
    while (chase.cars.length < chase.stars) addCar();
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
    let n = best[1]; for (let h = 0; h < 2; h++) { let m = null; for (const o of NET.at(n[0], n[1], 7.6)) if (D.has(o[2]) && D.get(o[2]) < D.get(n[2]) && (!m || D.get(o[2]) < D.get(m[2]))) m = o; if (!m) return [P.x, P.z]; n = m; }
    return [n[0], n[1]];
  }
  function steerTarget(c, P, d) {
    if (d < 30) return [P.x, P.z];   // nah dran: direkt drauf
    const D = flow(P); if (D && D.size) return steerNet(c, P, D);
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
  let lastT = performance.now();
  function driveCars() {
    const now = performance.now(), dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    if (!chase) return;
    const P = playerPos(), pSp = playerSpeed(), maxSp = 20 + chase.stars * 2.5;   // 25–32 m/s (90–115 km/h)
    let nearest = 1e9;
    for (const c of chase.cars) {
      const bl = Math.floor(now / 140 + c.ph * 4) % 2;
      c.l1.material = bl ? lbOn : lbOff; c.l2.material = bl ? lbOff : lbOn;
      const dx = P.x - c.x, dz = P.z - c.z, d = Math.hypot(dx, dz);
      nearest = Math.min(nearest, d);
      if (c.out) {   // Polizisten stehen draußen – fährt der Spieler weg, steigen sie wieder ein
        if (pSp > 7 && d > 28) {
          for (const id of c.crew) if (H.players[id] && H.players[id].alive) removeBot(id);
          chase.cops = chase.cops.filter(id => H.players[id]); c.crew = []; c.out = false; c.sp = 0;
        }
        continue;
      }
      if (d < 16 && pSp < 3) {   // Spieler steht: anhalten, 2 Polizisten steigen aus
        c.out = true; c.sp = 0;
        const sx = -Math.sin(c.yaw) * 2.3, sz = -Math.cos(c.yaw) * 2.3;
        c.crew = [spawnCop(c.x + sx, c.z + sz), spawnCop(c.x - sx, c.z - sz)];
        continue;
      }
      const [tx, tz] = steerTarget(c, P, d);
      const want = Math.atan2(-(tz - c.z), tx - c.x);
      let dy = want - c.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      c.yaw += Math.max(-1, Math.min(1, dy * 3)) * 2.2 * dt;
      const turnSlow = Math.abs(dy) > 1.2 ? 0.45 : 1;
      const target = Math.min(maxSp * turnSlow, d < 12 ? Math.max(pSp + 6, 8) : maxSp);
      c.sp += Math.max(-14, Math.min(9, target - c.sp)) * dt * 1.4;
      c.x += Math.cos(c.yaw) * c.sp * dt; c.z += -Math.sin(c.yaw) * c.sp * dt;
      // Rammen: Stoß + Schaden (Auto: schiebt es weg; zu Fuß: überfahren)
      if (d < 3.4 && now - c.ramT > 900 && c.sp > 5) {
        c.ramT = now;
        const nx = dx / (d || 1), nz = dz / (d || 1), hit = Math.round(4 + c.sp * (riding() ? 0.4 : 2));
        if (riding()) { ride.vel.x += nx * c.sp * 0.5; ride.vel.z += nz * c.sp * 0.5; ride.speed *= 0.7; }
        applyDamage(myId, hit, chase.cops[0] || 'police', typeof CAR_W !== 'undefined' ? CAR_W : 0, false);
        me.shake = Math.max(me.shake || 0, 0.5); sndThud(1); c.sp *= 0.5;
        showMsg('💥 Die Polizei rammt dich!');
      }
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
      chase.lost = near > SIGHT ? chase.lost + 50 : 0;
      if (!alive()) endChase('🚔 Erwischt! Die Polizei hat dich gestellt.');
      else if (chase.lost >= LOST_TIME) endChase('😎 Entkommen! Die Polizei hat dich verloren.');
      else if (!rob && tick % 20 === 0) {
        const st = '⭐'.repeat(chase.stars) + '☆'.repeat(5 - chase.stars);
        showMsg('🚨 ' + st + (chase.lost ? ' · außer Sicht – noch ' + Math.ceil((LOST_TIME - chase.lost) / 1000) + ' s versteckt bleiben!'
          : ' FAHNDUNG – hau ab! · 🚓 ' + chase.cars.length + ' Streifenwagen, nächster in ' + Math.round(near) + ' m'));
      }
    }
  }, 50);
})();
