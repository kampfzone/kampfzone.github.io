// Läden ausrauben (Taste H) + Polizei-Fahndung
(function () {
  const COOLDOWN = 300000, ROB_TIME = 6000, CHASE_TIME = 90000;
  const lastRob = {};
  let rob = null, chase = null;

  function places() {
    const out = [];
    for (const s of (window.GUN_SHOPS || [])) out.push({ id: 'gun' + s.cx + ',' + s.cz, x: s.cx, z: s.cz, gun: true, s });
    out.push({ id: 'tanke', x: 24, z: 33, r: 8 });
    for (const j of (window.MAP_JOBS || [])) out.push({ id: 'job' + j.id, x: j.x, z: j.z, r: 6 });
    return out;
  }
  function inside(p) {
    const dx = me.pos.x - p.x, dz = me.pos.z - p.z;
    if (p.gun) return Math.abs(dx) < p.s.W / 2 && Math.abs(dz) < p.s.D / 2;
    return dx * dx + dz * dz < p.r * p.r;
  }
  function alive() { const p = typeof H !== 'undefined' && H.players && H.players[myId]; return p ? p.alive !== false : true; }

  window.robPress = function () {
    if (typeof running !== 'undefined' && !running) return;
    if (rob) return showMsg('💰 Raub läuft schon …');
    const p = places().find(inside);
    if (!p) return showMsg('Hier gibt es nichts zum Ausrauben');
    const left = (lastRob[p.id] || 0) + COOLDOWN - Date.now();
    if (left > 0) return showMsg('Dieser Laden wurde gerade ausgeraubt – noch ' + Math.ceil(left / 60000) + ' Min.');
    rob = { p, end: Date.now() + ROB_TIME };
  };

  function startChase() {
    if (typeof isHost === 'undefined' || !isHost || chase) return;
    chase = { end: Date.now() + CHASE_TIME, cops: [] };
    for (let i = 0; i < 3; i++) {
      const id = 'cop' + (botN++);
      const a = Math.random() * Math.PI * 2, d = 50 + Math.random() * 20;
      const x = me.pos.x + Math.cos(a) * d, z = me.pos.z + Math.sin(a) * d, y = groundH(x, z);
      const g = BOT_GUNS[i % BOT_GUNS.length];
      H.players[id] = { id, name: '[POLIZEI] ' + BOT_NAMES[botN % BOT_NAMES.length], color: '#1f5fd1', team: -1,
        x, y, z, ry: 0, rx: 0, hp: 100, alive: true, k: 0, d: 0, bot: true, w: g[0], f: 0, lastHit: 0 };
      H.bots.push({ id, cop: myId, gun: g, pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), onGround: false, yaw: 0, pitch: 0,
        wp: null, target: null, think: 0, nextShot: 0, strafe: 1, strafeT: 0, stuckT: 0, lastPos: new THREE.Vector3(x, y, z), crouchT: 0 });
      chase.cops.push(id);
    }
    $('botCount').textContent = H.bots.length;
  }
  function endChase(msg) {
    for (const id of chase.cops) {
      delete H.players[id];
      const i = H.bots.findIndex(b => b.id === id); if (i >= 0) H.bots.splice(i, 1);
    }
    $('botCount').textContent = H.bots.length;
    chase = null; showMsg(msg);
  }

  setInterval(() => {
    const now = Date.now();
    if (rob) {
      const dx = me.pos.x - rob.p.x, dz = me.pos.z - rob.p.z;
      if (!alive() || dx * dx + dz * dz > 100) { rob = null; showMsg('❌ Raub abgebrochen'); }
      else if (now >= rob.end) {
        const gain = rob.p.gun ? 500 : 200 + Math.floor(Math.random() * 301);
        lastRob[rob.p.id] = now; rob = null;
        shopState.coins += gain; saveShop(); updateCoins(true);
        showMsg('💰 Beute: +' + gain + ' Münzen!');
        startChase();
      } else showMsg('💰 Raub läuft … bleib im Laden (' + Math.ceil((rob.end - now) / 1000) + ' s)');
    }
    if (chase) {
      if (!alive()) endChase('🚔 Erwischt!');
      else if (now >= chase.end) endChase('😎 Entkommen!');
      else if (chase.cops.every(id => !H.players[id] || !H.players[id].alive)) endChase('🚔 Polizei besiegt – entkommen!');
      else if (now % 1000 < 100) showMsg('🚨 FAHNDUNG – entkomme der Polizei! ' + Math.ceil((chase.end - now) / 1000) + ' s');
    }
  }, 100);
})();
