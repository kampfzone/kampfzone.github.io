'use strict';
/* ======================= Boss-Modus: Weihnachtsmann =======================
   Host simuliert den Boss (wie die Bots), alle sehen ihn über den Snapshot (bs).
   Spieler = Team 0, Elfen (Helfer des Bosses) = Team 1. */
(function () {
  const BOSS_MIN = 10;            // Zeitlimit in Minuten
  const BOSS_H = 10;              // Höhe in Metern
  const isBoss = () => world.mode === 'boss';

  /* ---------- Modell ---------- */
  const M = {
    red: new THREE.MeshStandardMaterial({ color: 0xc8161e, roughness: 0.75 }),
    fur: new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.95 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xf0c3a0, roughness: 0.7 }),
    black: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.5 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xe8b83a, roughness: 0.3, metalness: 0.7 }),
    sack: new THREE.MeshStandardMaterial({ color: 0x7a5a32, roughness: 0.95 }),
    eye: new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x000000 }),
    nose: new THREE.MeshStandardMaterial({ color: 0xe0605a, roughness: 0.5 }),
  };
  const parts = [];
  function mesh(geo, mat, x, y, z, parent, head) {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true;
    m.userData = { pid: 'boss', head: !!head }; parent.add(m); parts.push(m); return m;
  }
  function buildSanta() {
    const g = new THREE.Group();
    const legs = [];
    for (const s of [-1, 1]) {
      const hip = new THREE.Group(); hip.position.set(s * 0.95, 3.4, 0); g.add(hip);
      mesh(new THREE.CylinderGeometry(0.75, 0.65, 2.4, 12), M.red, 0, -1.2, 0, hip);
      mesh(new THREE.BoxGeometry(1.4, 1.1, 2.0), M.black, 0, -2.85, 0.3, hip);
      mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.35, 12), M.fur, 0, -2.25, 0, hip);
      legs.push(hip);
    }
    mesh(new THREE.CylinderGeometry(2.0, 2.5, 4.2, 18), M.red, 0, 5.2, 0, g);           // Mantel
    mesh(new THREE.CylinderGeometry(2.55, 2.55, 0.5, 18), M.fur, 0, 3.15, 0, g);         // Fellsaum
    mesh(new THREE.BoxGeometry(0.5, 4.0, 0.25), M.fur, 0, 5.2, 2.25, g);                  // Knopfleiste
    mesh(new THREE.CylinderGeometry(2.45, 2.45, 0.5, 18), M.black, 0, 4.5, 0, g);        // Gürtel
    mesh(new THREE.BoxGeometry(1.0, 0.75, 0.3), M.gold, 0, 4.5, 2.45, g);                 // Schnalle
    mesh(new THREE.SphereGeometry(2.1, 18, 12), M.red, 0, 7.1, 0, g).scale.set(1, 0.55, 1); // Schultern
    const arms = [];
    for (const s of [-1, 1]) {
      const sh = new THREE.Group(); sh.position.set(s * 2.4, 6.9, 0); g.add(sh);
      mesh(new THREE.CylinderGeometry(0.6, 0.55, 3.2, 12), M.red, 0, -1.6, 0, sh);
      mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.4, 12), M.fur, 0, -3.2, 0, sh);
      mesh(new THREE.SphereGeometry(0.62, 12, 9), M.black, 0, -3.7, 0, sh);
      arms.push(sh);
    }
    // Kopf (Schwachstelle!)
    mesh(new THREE.SphereGeometry(1.15, 18, 14), M.skin, 0, 8.4, 0, g, true);
    mesh(new THREE.SphereGeometry(1.2, 16, 12), M.fur, 0, 7.75, 0.55, g, true).scale.set(1.05, 1.05, 0.8);   // Bart
    mesh(new THREE.SphereGeometry(0.28, 10, 8), M.nose, 0, 8.45, 1.12, g, true);
    const eyes = [mesh(new THREE.SphereGeometry(0.15, 8, 6), M.eye, -0.4, 8.75, 1.0, g, true), mesh(new THREE.SphereGeometry(0.15, 8, 6), M.eye, 0.4, 8.75, 1.0, g, true)];
    mesh(new THREE.BoxGeometry(0.6, 0.12, 0.1), M.fur, -0.4, 9.0, 1.0, g, true);         // Augenbrauen
    mesh(new THREE.BoxGeometry(0.6, 0.12, 0.1), M.fur, 0.4, 9.0, 1.0, g, true);
    mesh(new THREE.TorusGeometry(1.1, 0.32, 8, 18), M.fur, 0, 9.35, 0, g, true).rotation.x = Math.PI / 2;  // Mützenrand
    const hat = mesh(new THREE.ConeGeometry(1.05, 2.4, 16), M.red, 0, 10.5, -0.3, g, true); hat.rotation.x = -0.45;
    mesh(new THREE.SphereGeometry(0.4, 10, 8), M.fur, 0, 11.5, -0.9, g, true);
    // Sack auf dem Rücken
    const sack = mesh(new THREE.SphereGeometry(1.9, 14, 10), M.sack, 0.4, 6.8, -2.6, g); sack.scale.set(1, 1.2, 0.85);
    mesh(new THREE.CylinderGeometry(0.5, 0.9, 0.9, 10), M.sack, 0.6, 8.9, -2.8, g);
    g.scale.setScalar(BOSS_H / 11.9);
    return { g, legs, arms, eyes };
  }
  function giftMesh() {
    const g = new THREE.Group(), c = [0x2f9e44, 0xd62828, 0x1f6fd6, 0xf2c200][Math.floor(Math.random() * 4)];
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.74, 0.16), M.gold));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.74, 0.74), M.gold));
    return g;
  }

  let santa = null;
  window.bossParts = () => (isBoss() && santa && santa.g.visible && S.alive ? parts : []);

  /* ---------- Client-Zustand (aus dem Snapshot) ---------- */
  const S = { x: 0, y: 0, z: 0, ry: 0, hp: 1, max: 1, anim: 0, rage: 0, lives: 0, alive: 0, have: false, tx: 0, tz: 0, ty: 0 };
  window.bossRecv = bs => {
    if (!bs) return;
    S.tx = bs[0]; S.ty = bs[1]; S.tz = bs[2]; S.try = bs[3]; S.hp = bs[4]; S.max = bs[5]; S.anim = bs[6]; S.rage = bs[7]; S.lives = bs[8]; S.alive = bs[9];
    if (!S.have) { S.x = S.tx; S.y = S.ty; S.z = S.tz; S.ry = S.try; S.have = true; }
  };

  /* ---------- HUD: Boss-Lebensbalken ---------- */
  const css = document.createElement('style');
  css.textContent = `#bossBar{position:fixed;top:66px;left:50%;transform:translateX(-50%);width:min(620px,70vw);z-index:30;pointer-events:none;font:700 14px system-ui,sans-serif;color:#fff;text-align:center;text-shadow:0 1px 3px #000}
#bossBar .bn{margin-bottom:4px;letter-spacing:1px}#bossBar .bt{height:18px;border:2px solid #fff;border-radius:6px;background:#0008;overflow:hidden}
#bossBar .bf{height:100%;background:linear-gradient(#ff4a4a,#a50f15);transition:width .2s}#bossBar.rage .bf{background:linear-gradient(#ffb02e,#e0261b);animation:bossP .5s infinite alternate}
#bossBar .bi{margin-top:3px;font-size:12px;opacity:.9}@keyframes bossP{to{filter:brightness(1.5)}}
#bossEnd{position:fixed;inset:0;z-index:60;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#000a;color:#fff;font:700 18px system-ui,sans-serif;text-align:center}
#bossEnd h1{font-size:54px;margin:0 0 10px}#bossEnd .r{color:#ffd54a;font-size:24px;margin:8px}#bossEnd .t div{margin:3px}`;
  document.head.appendChild(css);
  const bar = document.createElement('div'); bar.id = 'bossBar'; bar.style.display = 'none';
  bar.innerHTML = '<div class="bn">🎅 WEIHNACHTSMANN</div><div class="bt"><div class="bf"></div></div><div class="bi"></div>';
  document.body.appendChild(bar);
  const endEl = document.createElement('div'); endEl.id = 'bossEnd'; endEl.style.display = 'none'; document.body.appendChild(endEl);

  /* ---------- Winter: Schnee + heller Nebel ---------- */
  let snow = null, winterOn = false;
  function winter() {
    if (winterOn) return; winterOn = true;
    const N = 2500, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { pos[i * 3] = rnd(-40, 40); pos[i * 3 + 1] = rnd(0, 30); pos[i * 3 + 2] = rnd(-40, 40); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    snow = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.14, transparent: true, opacity: 0.9, depthWrite: false }));
    snow.frustumCulled = false; scene.add(snow);
    try {
      const W = new THREE.Color(0xdde6ee);
      if (scene.fog) { scene.fog.color.lerp(W, 0.7); if (scene.fog.far) scene.fog.far = Math.min(scene.fog.far, 260); }
      if (scene.background && scene.background.isColor) scene.background.lerp(W, 0.6);
      // Boden etwas verschneit: große, flache, bodennahe Flächen weißlich einfärben
      scene.traverse(o => {
        if (!o.isMesh || !o.material || o.material._snowy || Array.isArray(o.material)) return;
        const gp = o.geometry && o.geometry.parameters;
        if (gp && gp.width > 60 && gp.height > 60 && o.material.color) { o.material.color.lerp(W, 0.55); o.material._snowy = 1; }
      });
    } catch (e) {}
  }

  /* ---------- Schneebälle (nur Optik) ---------- */
  const balls = [];
  const ballGeo = new THREE.SphereGeometry(0.22, 8, 6);
  function snowball(o, e) {
    const m = new THREE.Mesh(ballGeo, M.fur); m.position.set(...o); scene.add(m);
    const a = new THREE.Vector3(...o), b = new THREE.Vector3(...e);
    balls.push({ m, a, b, t: 0, T: Math.max(0.15, a.distanceTo(b) / 55) });
  }

  /* ---------- Effekte vom Host ---------- */
  window.bossFx = m => {
    if (m.k === 'gift') {
      fireRocket(new THREE.Vector3(...m.o), new THREE.Vector3(...m.v), false, BOMB_W);
      const r = rockets[rockets.length - 1];
      if (r) { scene.remove(r.m); r.m = giftMesh(); r.m.position.copy(r.pos); scene.add(r.m); }
      if (santa) santa.throwT = 0.6;
    } else if (m.k === 'stomp') {
      const o = new THREE.Vector3(...m.o);
      sndBoom(o); explosionFx(o.clone());
      for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; puff(o.clone().add(new THREE.Vector3(Math.cos(a) * 2, 0.3, Math.sin(a) * 2)), 0xf2f5f8, 1.0, 1.1, new THREE.Vector3(Math.cos(a) * 16, 1.5, Math.sin(a) * 16), { opacity: 0.8, grow: 2 }); }
      me.shake = Math.max(me.shake, Math.max(0, 1.4 - o.distanceTo(me.pos) / 30));
    } else if (m.k === 'sb') {
      snowball(m.o, m.e);
    } else if (m.k === 'out' && m.id === myId) {
      $('centerSmall').textContent = 'Keine Leben mehr – du schaust zu, bis der Kampf vorbei ist.';
    } else if (m.k === 'end') {
      showBossEnd(m);
    } else if (m.k === 'hide') {
      endEl.style.display = 'none';
    }
  };
  function showBossEnd(m) {
    const mine = (m.top || []).find(q => q.id === myId);
    let reward = 0;
    if (m.win) {
      reward = 1500 + Math.min(3000, Math.round((mine ? mine.d : 0) / 4));
      shopState.coins += reward; saveShop(); updateCoins(true);
    }
    endEl.innerHTML = `<h1>${m.win ? '🎄 SIEG! 🎄' : '❄ NIEDERLAGE ❄'}</h1>
      <div>${m.win ? 'Der Weihnachtsmann ist besiegt!' : m.why === 'time' ? 'Die Zeit ist abgelaufen.' : 'Alle Spieler sind gefallen.'}</div>
      ${m.win ? `<div class="r">+${fmt(reward)} Coins</div>` : ''}
      <div class="t" style="margin-top:14px">${(m.top || []).slice(0, 5).map((q, i) => `<div>${i + 1}. ${esc(q.n)} – ${fmt(q.d)} Schaden</div>`).join('')}</div>
      <div style="margin-top:16px;font-size:14px;opacity:.8">Neuer Kampf startet gleich …</div>`;
    endEl.style.display = 'flex';
    if (m.win) { sndBeep(660, 0.2, 0.15, 'triangle'); setTimeout(() => sndBeep(990, 0.3, 0.15, 'triangle'), 180); }
  }

  /* ---------- Client-Schleife: Modell bewegen, Balken, Schnee ---------- */
  let last = performance.now(), walkPh = 0;
  function loop() {
    requestAnimationFrame(loop);
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    const on = typeof running !== 'undefined' && running && isBoss() && S.have;
    bar.style.display = on ? '' : 'none';
    if (!on) { if (santa) santa.g.visible = false; return; }
    winter();
    if (!santa) { santa = buildSanta(); scene.add(santa.g); }
    santa.g.visible = !!S.alive;
    const k = Math.min(1, dt * 8), ox = S.x, oz = S.z;
    S.x += (S.tx - S.x) * k; S.y += (S.ty - S.y) * k; S.z += (S.tz - S.z) * k;
    let d = S.try - S.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); S.ry += d * k;
    santa.g.position.set(S.x, S.y, S.z); santa.g.rotation.y = S.ry;
    const sp = Math.hypot(S.x - ox, S.z - oz) / Math.max(dt, 1e-3);
    walkPh += dt * sp * 0.5;
    const sw = Math.min(1, sp / 2) * 0.45;
    santa.legs[0].rotation.x = Math.sin(walkPh) * sw; santa.legs[1].rotation.x = -Math.sin(walkPh) * sw;
    santa.throwT = Math.max(0, (santa.throwT || 0) - dt);
    const A = S.anim;
    santa.arms[0].rotation.x = A === 4 ? -1.4 : A === 3 ? -2.6 : -Math.sin(walkPh) * sw;
    santa.arms[1].rotation.x = santa.throwT > 0 || A === 1 ? -2.8 + santa.throwT * 2 : A === 3 ? -2.6 : A === 4 ? -1.4 : Math.sin(walkPh) * sw;
    santa.g.position.y += A === 2 ? Math.abs(Math.sin(now / 160)) * 1.2 : 0;
    M.eye.emissive.setHex(S.rage ? 0xff2200 : 0x000000);
    // Balken
    const f = Math.max(0, S.hp / S.max);
    bar.querySelector('.bf').style.width = (f * 100).toFixed(1) + '%';
    bar.classList.toggle('rage', !!S.rage);
    bar.querySelector('.bi').textContent = `${Math.ceil(S.hp)} / ${S.max} HP · Team-Leben: ${S.lives}` + (S.rage ? ' · 😡 WUTPHASE!' : '') + ' · Kopf = Schwachstelle';
    // Schnee um die Kamera
    if (snow) {
      const p = snow.geometry.attributes.position, c = camera.getWorldPosition(new THREE.Vector3());
      for (let i = 0; i < p.count; i++) {
        let y = p.getY(i) - dt * 2.2, x = p.getX(i) + Math.sin(now / 900 + i) * dt * 0.4, z = p.getZ(i);
        if (y < c.y - 6) y += 30;
        if (x - c.x > 40) x -= 80; else if (x - c.x < -40) x += 80;
        if (z - c.z > 40) z -= 80; else if (z - c.z < -40) z += 80;
        p.setXYZ(i, x, y, z);
      }
      p.needsUpdate = true;
    }
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i]; b.t += dt;
      const u = b.t / b.T; b.m.position.lerpVectors(b.a, b.b, Math.min(1, u)); b.m.position.y += Math.sin(Math.min(1, u) * Math.PI) * 0.4;
      if (u >= 1) { scene.remove(b.m); puff(b.b.clone(), 0xffffff, 0.3, 0.4, new THREE.Vector3(0, 1, 0), { opacity: 0.8, grow: 2 }); balls.splice(i, 1); }
    }
  }
  requestAnimationFrame(loop);

  /* ======================= Host-Simulation ======================= */
  const B = { init: false };
  const fx = m => { m.t = 'bx'; broadcast(m); };
  const humans = () => Object.values(H.players).filter(p => !p.bot);
  const heroes = () => Object.values(H.players).filter(p => p.team === 0);
  let elfN = 0;
  function bossReset() {
    const hs = humans().length, bs = H.bots.filter(b => H.players[b.id] && H.players[b.id].team === 0).length;
    B.max = 5000 + 3000 * Math.max(0, hs - 1) + 600 * bs; B.hp = B.max;
    const sp = SPAWNS[Math.floor(Math.random() * SPAWNS.length)];
    B.x = sp[0]; B.z = sp[1]; B.y = groundH(B.x, B.z); B.ry = 0;
    B.alive = true; B.rage = false; B.anim = 0; B.animT = 0; B.cd = 4; B.summonCd = 12; B.tgt = null; B.retarget = 0; B.dmg = {};
    B.lives = 3 * Math.max(1, hs); B.over = false; B.init = true;
    H.endAt = performance.now() + BOSS_MIN * 60000;
  }
  function removeElves() {
    for (const id in H.players) if (H.players[id].elf) delete H.players[id];
    for (let i = H.bots.length - 1; i >= 0; i--) if (H.bots[i].elf) H.bots.splice(i, 1);
  }
  function spawnElf() {
    const id = 'botelf' + (elfN++);   // „bot…“-Kennung: zählt überall als Bot
    const a = Math.random() * Math.PI * 2, x = B.x + Math.cos(a) * 5, z = B.z + Math.sin(a) * 5, y = groundH(x, z);
    H.players[id] = { id, name: '[ELF] ' + ['Flinki', 'Zipfel', 'Glöckchen', 'Pfeffer', 'Kringel', 'Lebkuchen', 'Sternchen', 'Zimti'][elfN % 8], color: '#2ecc71',
      team: 1, x, y, z, ry: 0, rx: 0, hp: 60, alive: true, k: 0, d: 0, bot: true, elf: true, w: 4, f: 0, lastHit: 0 };
    H.bots.push({ id, elf: true, gun: [4, 6, 0.22, 10], pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), onGround: false, yaw: 0, pitch: 0,
      wp: null, target: null, think: 0, nextShot: 0, strafe: 1, strafeT: 0, stuckT: 0, lastPos: new THREE.Vector3(x, y, z), crouchT: 0 });
  }
  function aoe(o, R, dm, w) {
    for (const p of heroes()) {
      if (!p.alive) continue;
      const d = Math.hypot(p.x - o.x, (p.y + 1) - o.y, p.z - o.z);
      if (d < R) applyDamage(p.id, Math.round(dm * (1 - d / R) + 5), 'boss', w, false);
    }
  }
  function damageBoss(from, dmg, head) {
    if (!B.alive || B.over || !(dmg > 0)) return;
    if (head) dmg *= 1.5;                          // Kopf = Schwachstelle
    B.hp -= dmg; B.dmg[from] = (B.dmg[from] || 0) + dmg;
    if (!B.rage && B.hp < B.max * 0.3) { B.rage = true; broadcast({ t: 'feed', msg: '😡 Der Weihnachtsmann wird WÜTEND!' }); }
    if (B.hp <= 0) { B.hp = 0; B.alive = false; finish(true); }
  }
  window.bossHit = (from, dmg, head) => damageBoss(from, Math.min(250, +dmg || 0), head);
  window.bossBoom = (o, R, DM, from) => {   // Explosion: Abstand zur Körperachse
    if (!B.init || !B.alive) return;
    const hd = Math.max(0, Math.hypot(o.x - B.x, o.z - B.z) - 2.5), vy = o.y < B.y ? B.y - o.y : o.y > B.y + BOSS_H ? o.y - B.y - BOSS_H : 0;
    const d = Math.hypot(hd, vy);
    if (d < R) damageBoss(from, DM * (1 - d / R) * 1.2, false);
  };
  window.bossCanRespawn = id => {
    if (H.mode !== 'boss') return true;
    const p = H.players[id]; if (!p) return false;
    if (p.elf) { delete H.players[id]; const i = H.bots.findIndex(b => b.id === id); if (i >= 0) H.bots.splice(i, 1); return false; }
    if (B.over) return false;
    if (p.bot) return true;
    if (B.lives > 0) { B.lives--; return true; }
    sendTo(id, { t: 'bx', k: 'out', id });
    if (humans().every(q => !q.alive)) finish(false, 'dead');
    return false;
  };
  function finish(win, why) {
    if (B.over) return;
    B.over = true; H.ended = true;
    const top = Object.keys(B.dmg).filter(id => H.players[id]).map(id => ({ id, n: H.players[id].name, d: Math.round(B.dmg[id]) })).sort((a, b) => b.d - a.d);
    fx({ k: 'end', win, why, top });
    setTimeout(() => {
      removeElves(); bossReset(); H.ended = false;
      for (const id in H.players) { const q = H.players[id]; q.k = 0; q.d = 0; hostRespawn(id); }
      B.lives = 3 * Math.max(1, humans().length);
      fx({ k: 'hide' }); broadcast({ t: 'reset' });
    }, 12000);
  }
  const _lt = (x1, y1, z1, x2, y2, z2) => lineOfSight(x1, y1, z1, x2, y2, z2);
  window.bossHostTick = (dt, t) => {
    if (H.mode !== 'boss') return null;
    if (!B.init) bossReset();
    if (!B.over && t > H.endAt) finish(false, 'time');
    if (B.alive && !B.over) simulate(dt, t / 1000);
    const bs = [+B.x.toFixed(2), +B.y.toFixed(2), +B.z.toFixed(2), +B.ry.toFixed(3), Math.round(B.hp), B.max, B.anim, B.rage ? 1 : 0, B.lives, B.alive ? 1 : 0];
    bossRecv(bs);
    return bs;
  };
  function simulate(dt, now) {
    const R = B.rage ? 1.6 : 1;
    // Ziel: nächster lebender Held
    B.retarget -= dt;
    if (B.retarget <= 0 || !B.tgt || !H.players[B.tgt] || !H.players[B.tgt].alive) {
      B.retarget = 1.5; let best = null, bd = 1e9;
      for (const p of heroes()) { if (!p.alive) continue; const d = Math.hypot(p.x - B.x, p.z - B.z); if (d < bd) { bd = d; best = p.id; } }
      B.tgt = best;
    }
    const T = B.tgt && H.players[B.tgt];
    if (!T) { B.anim = 0; return; }
    const dx = T.x - B.x, dz = T.z - B.z, dist = Math.hypot(dx, dz) || 1;
    B.ry = Math.atan2(dx, dz);
    // Laufen (bei Angriffen stehen bleiben)
    if (B.animT <= 0 && dist > 9) {
      const sp = 3.2 * R * dt; B.x += dx / dist * sp; B.z += dz / dist * sp;
    }
    B.y = groundH(B.x, B.z);
    // Angriffe
    if (B.animT > 0) {
      B.animT -= dt;
      if (B.anim === 4) {   // Schneeball-MG
        B.gunT -= dt;
        while (B.gunT <= 0) {
          B.gunT += B.rage ? 0.07 : 0.11;
          const hand = [B.x + Math.sin(B.ry) * 2.5 + Math.cos(B.ry) * 2, B.y + 5.8, B.z + Math.cos(B.ry) * 2.5 - Math.sin(B.ry) * 2];
          const hit = Math.random() < (B.rage ? 0.42 : 0.32) && _lt(hand[0], hand[1], hand[2], T.x, T.y + 1.2, T.z);
          const e = [T.x + (hit ? 0 : rnd(-2, 2)), T.y + 1.2 + (hit ? 0 : rnd(-0.5, 1.5)), T.z + (hit ? 0 : rnd(-2, 2))];
          fx({ k: 'sb', o: hand.map(v => +v.toFixed(2)), e: e.map(v => +v.toFixed(2)) });
          if (hit) applyDamage(T.id, B.rage ? 9 : 6, 'boss', 0, false);
        }
      }
      if (B.anim === 2 && !B.fired && B.animT < 0.35) {   // Stampfen
        B.fired = true; fx({ k: 'stomp', o: [B.x, B.y, B.z] });
        for (const p of heroes()) {
          if (!p.alive) continue;
          const d = Math.hypot(p.x - B.x, p.z - B.z), onGround = p.y < groundH(p.x, p.z, p.y + 1) + 1.2;
          if (d < 17 && onGround) applyDamage(p.id, Math.round((B.rage ? 75 : 55) * (1 - d / 17) + 10), 'boss', BOMB_W, false);
        }
      }
      if (B.animT <= 0) B.anim = 0;
      return;
    }
    B.cd -= dt; B.summonCd -= dt;
    if (B.cd > 0) return;
    const elves = H.bots.filter(b => b.elf).length;
    let pick;
    if (B.summonCd <= 0 && elves < 6) pick = 3;
    else if (dist < 14 && Math.random() < 0.6) pick = 2;
    else pick = Math.random() < 0.5 ? 1 : 4;
    B.anim = pick; B.fired = false; B.cd = (pick === 4 ? 2.5 : 1.8) / R + Math.random();
    if (pick === 1) {   // Geschenkbomben
      B.animT = 1.0;
      const n = B.rage ? 3 : 1;
      for (let i = 0; i < n; i++) {
        const tx = T.x + (i ? rnd(-6, 6) : 0), tz = T.z + (i ? rnd(-6, 6) : 0), ty = groundH(tx, tz, T.y + 1);
        const o = new THREE.Vector3(B.x + Math.cos(B.ry) * -2.2, B.y + 10.5, B.z - Math.sin(B.ry) * -2.2);
        const d = Math.hypot(tx - o.x, tz - o.z), Tt = 1.1 + d / 28, g = 9.81;
        const v = [(tx - o.x) / Tt, (ty - o.y + 0.5 * g * Tt * Tt) / Tt, (tz - o.z) / Tt];
        setTimeout(() => fx({ k: 'gift', o: [o.x, o.y, o.z], v }), i * 250);
        setTimeout(() => { if (!B.over) aoe(new THREE.Vector3(tx, ty + 0.5, tz), B.rage ? 10 : 8, B.rage ? 120 : 90, BOMB_W); }, i * 250 + Tt * 1000);
      }
    } else if (pick === 2) B.animT = 1.2;
    else if (pick === 3) {
      B.animT = 1.5; B.summonCd = B.rage ? 14 : 22;
      const n = B.rage ? 4 : 3;
      for (let i = 0; i < n; i++) spawnElf();
      broadcast({ t: 'feed', msg: '🎅 Der Weihnachtsmann ruft seine Elfen!' });
    } else { B.animT = B.rage ? 3 : 2.2; B.gunT = 0; }
  }
  // Freundliche Bots greifen den Boss an, wenn sie gerade keinen Elfen bekämpfen
  window.bossBots = (dt, t) => {
    if (H.mode !== 'boss' || !B.alive || B.over) return;
    for (const b of H.bots) {
      const p = H.players[b.id]; if (!p || !p.alive || p.team !== 0 || b.target) continue;
      const dx = B.x - b.pos.x, dz = B.z - b.pos.z, d = Math.hypot(dx, dz) || 1;
      if (d > 26) { const k = 18 / d; b.wp = [B.x - dx * k + rnd(-4, 4), B.z - dz * k + rnd(-4, 4)]; }
      if (d > 80 || t < (b.bossShot || 0)) continue;
      b.bossShot = t + b.gun[2] * 1.3 * (0.8 + Math.random() * 0.5);
      const hy = B.y + (Math.random() < 0.2 ? 8.3 : 5);
      if (!_lt(b.pos.x, b.pos.y + 1.5, b.pos.z, B.x, hy, B.z)) continue;
      b.yaw = Math.atan2(-dx, -dz); p.ry = b.yaw;
      broadcast({ t: 'shot', id: b.id, w: b.gun[0], o: [b.pos.x, b.pos.y + 1.3, b.pos.z], e: [[B.x + rnd(-1, 1), hy, B.z + rnd(-1, 1)]] });
      if (Math.random() < 0.75) damageBoss(b.id, b.gun[1], hy > B.y + 7);
    }
  };
})();
