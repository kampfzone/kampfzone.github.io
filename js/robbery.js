// Überfälle (Taste H): Kasse ausräumen oder Tresor knacken + Polizei mit Streifenwagen
(function () {
  const COOLDOWN = 300000, CHASE_TIME = 90000;
  const lastRob = {};
  let rob = null, chase = null;

  function places() {
    const out = [];
    for (const s of (window.GUN_SHOPS || [])) out.push({ id: 'gun' + s.cx + ',' + s.cz, x: s.cx, z: s.cz, gun: true, s, name: 'Waffenladen', safe: true });
    out.push({ id: 'tanke', x: 24, z: 33, r: 8, name: 'Tankstelle', safe: true });
    out.push({ id: 'tanke2', x: 40, z: 545, r: 12, name: 'Tankstelle', safe: true });
    out.push({ id: 'kiosk1', x: -13, z: -30, r: 4, name: 'Kiosk' }, { id: 'kiosk2', x: 2, z: 11, r: 4, name: 'Kiosk' });
    out.push({ id: 'mart', x: -88, z: -40, r: 9, name: 'MART 24', safe: true });
    for (const j of (window.MAP_JOBS || [])) out.push({ id: 'job' + j.id, x: j.x, z: j.z, r: 6, name: 'Firma', safe: true });
    for (const s of (window.ROB_SPOTS || [])) out.push({ id: 'sp' + Math.round(s.x) + ',' + Math.round(s.z), x: s.x, z: s.z, r: s.r, name: s.name, safe: s.kind === 'big' });
    return out;
  }
  function inside(p) {
    const dx = me.pos.x - p.x, dz = me.pos.z - p.z;
    if (p.gun) return Math.abs(dx) < p.s.W / 2 && Math.abs(dz) < p.s.D / 2;
    return dx * dx + dz * dz < p.r * p.r;
  }
  function alive() { const p = typeof H !== 'undefined' && H.players && H.players[myId]; return p ? p.alive !== false : true; }

  // 1. H = Kasse ausräumen (5 s, kleine Beute, stiller Alarm)
  // 2. nochmal H im selben Laden (wenn er einen Tresor hat) = Tresor aufbohren (12 s, große Beute, lauter Alarm)
  window.robPress = function () {
    if (typeof running !== 'undefined' && !running) return;
    if (rob) return showMsg('Überfall läuft schon …');
    const p = places().find(inside);
    if (!p) return showMsg('Hier gibt es nichts zum Ausrauben');
    const st = lastRob[p.id];
    if (st && Date.now() - st.t < COOLDOWN) {
      if (p.safe && !st.safe) { st.safe = true; startRob(p, 'safe'); return; }
      return showMsg(p.name + ' ist leer – komm in ' + Math.ceil((st.t + COOLDOWN - Date.now()) / 60000) + ' Min. wieder');
    }
    lastRob[p.id] = { t: Date.now() };
    startRob(p, 'kasse');
  };
  function startRob(p, kind) {
    const safe = kind === 'safe';
    rob = { p, safe, end: Date.now() + (safe ? 12000 : 5000), dur: safe ? 12000 : 5000 };
    if (safe) startChase(2, 6);   // Tresor-Alarm: Polizei kommt sofort, mehr Polizei
  }
  function bar(f) { const n = Math.round(f * 10); return '▰'.repeat(n) + '▱'.repeat(10 - n); }

  // ---- Streifenwagen ----
  let copPaint = null;
  function makePoliceCar(x, z) {
    if (!copPaint) copPaint = new THREE.MeshStandardMaterial({ color: 0xf2f4f7, roughness: 0.35, metalness: 0.4 });
    const v = makeCar(copPaint);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.18, 1.86), new THREE.MeshStandardMaterial({ color: 0x1f5fd1 }));
    stripe.position.set(0, 0.62, 0); v.root.add(stripe);
    const lb = new THREE.MeshBasicMaterial({ color: 0x2255ff }), lr = new THREE.MeshBasicMaterial({ color: 0xff2222 });
    const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.4), lb), l2 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.4), lr);
    l1.position.set(-0.2, 1.42, 0.25); l2.position.set(-0.2, 1.42, -0.25); v.root.add(l1, l2);
    v.root.position.set(x, groundH(x, z), z);
    return { v, x, z, l1, l2, lb, lr, out: false };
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
  }
  window.robChase = () => chase;
  function startChase(nCars, stars) {
    if (typeof isHost === 'undefined' || !isHost) return showMsg('🚨 Alarm! (Polizei kommt nur, wenn du das Spiel gestartet hast)');
    if (chase) { chase.end = Date.now() + CHASE_TIME; if (stars > chase.stars) { chase.stars = stars; addCars(nCars); } return; }
    chase = { end: Date.now() + CHASE_TIME, cops: [], cars: [], stars };
    addCars(nCars);
  }
  function addCars(n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, d = 45 + Math.random() * 15;
      chase.cars.push(makePoliceCar(me.pos.x + Math.cos(a) * d, me.pos.z + Math.sin(a) * d));
    }
  }
  function endChase(msg) {
    for (const id of chase.cops) {
      delete H.players[id];
      const i = H.bots.findIndex(b => b.id === id); if (i >= 0) H.bots.splice(i, 1);
    }
    for (const c of chase.cars) scene.remove(c.v.root);
    $('botCount').textContent = H.bots.length;
    chase = null; showMsg(msg);
  }
  let lastT = performance.now();
  function driveCars() {
    const now = performance.now(), dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
    const blink = Math.floor(now / 250) % 2;
    for (const c of chase.cars) {
      c.l1.material = blink ? c.lb : c.lr; c.l2.material = blink ? c.lr : c.lb;
      if (c.out) continue;
      const dx = me.pos.x - c.x, dz = me.pos.z - c.z, d = Math.hypot(dx, dz);
      if (d < 16) {   // anhalten, 2 Polizisten steigen aus
        c.out = true;
        const sx = -dz / d * 2.2, sz = dx / d * 2.2;
        spawnCop(c.x + sx, c.z + sz); spawnCop(c.x - sx, c.z - sz);
        continue;
      }
      const sp = Math.min(13, d) * dt;
      c.x += dx / d * sp; c.z += dz / d * sp;
      c.v.root.position.set(c.x, groundH(c.x, c.z), c.z);
      c.v.root.rotation.y = Math.atan2(-dz, dx);
      for (const s of c.v.spinners || []) s.rotation.z -= sp * 2;
    }
  }

  setInterval(() => {
    const now = Date.now();
    if (rob) {
      const dx = me.pos.x - rob.p.x, dz = me.pos.z - rob.p.z, lim = (rob.p.r || 6) + 4;
      if (!alive() || dx * dx + dz * dz > lim * lim) { rob = null; showMsg('❌ Überfall abgebrochen – du bist weggelaufen'); }
      else if (now >= rob.end) {
        const safe = rob.safe, p = rob.p;
        const gain = safe ? 800 + Math.floor(Math.random() * 1201) : (p.gun ? 300 : 120 + Math.floor(Math.random() * 231));
        rob = null;
        shopState.coins += gain; saveShop(); updateCoins(true);
        showMsg((safe ? '🔓 Tresor geknackt! +' : '💵 Kasse ausgeräumt! +') + gain + ' Münzen' + (!safe && p.safe ? ' – nochmal H: Tresor aufbohren' : ''));
        if (!safe) startChase(1, 2);   // stiller Alarm
      } else {
        const f = 1 - (rob.end - now) / rob.dur;
        showMsg((rob.safe ? '🔩 Tresor wird aufgebohrt ' : '💵 Kasse wird ausgeräumt ') + bar(f) + ' – bleib hier!');
      }
    }
    if (chase) {
      driveCars();
      const left = Math.ceil((chase.end - now) / 1000);
      if (!alive()) endChase('🚔 Erwischt! Die Polizei hat dich gestellt.');
      else if (now >= chase.end) endChase('😎 Entkommen! Die Polizei hat dich verloren.');
      else if (chase.cops.length && chase.cars.every(c => c.out) && chase.cops.every(id => !H.players[id] || !H.players[id].alive)) endChase('🚔 Polizei besiegt – entkommen!');
      else if (!rob && now % 1000 < 100) {
        const near = chase.cars.filter(c => !c.out).map(c => Math.hypot(me.pos.x - c.x, me.pos.z - c.z));
        showMsg('🚨 ' + '⭐'.repeat(Math.min(5, chase.stars)) + ' FAHNDUNG – entkomme der Polizei! ' + left + ' s' + (near.length ? ' · 🚓 Streifenwagen in ' + Math.round(Math.min(...near)) + ' m' : ''));
      }
    }
  }, 50);
})();
