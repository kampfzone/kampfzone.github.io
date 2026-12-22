'use strict';
/* ======================= HUD ======================= */
function updateSlots() {
  $('slots').innerHTML = WEAPONS.map((w, i) => {
    if (i >= BASE_WEAPONS && !me.owned[i]) return '';           // Ladenwaffen nur zeigen, wenn man sie hat
    const key = i >= BASE_WEAPONS ? 5 : i + 1;
    return `<span class="${i === me.weapon ? 'on' : (me.owned[i] ? '' : 'off')}">${key} ${w.short}</span>`;
  }).join('');
}
const pColor = p => p.team >= 0 ? TEAM_COLORS[p.team] : p.color;
function renderBoard() {
  const all = Object.values(world.players).sort((a, b) => b.k - a.k || a.d - b.d);
  const row = p => `<tr class="${p.id === myId ? 'me' : ''}"><td><span class="dot" style="background:${pColor(p)}"></span>${esc(p.name)}</td><td class="n">${p.k}</td><td class="n">${p.d}</td><td class="n">${p.d ? (p.k / p.d).toFixed(1) : p.k}</td></tr>`;
  if (world.mode === 'tdm') {
    let html = '';
    for (const t of [0, 1]) {
      const ps = all.filter(p => p.team === t), sc = ps.reduce((s, p) => s + p.k, 0);
      html += `<tr class="teamRow"><td colspan="4" style="color:${TEAM_COLORS[t]}">TEAM ${TEAM_NAMES[t]} · ${sc}</td></tr>` + ps.map(row).join('');
    }
    $('boardBody').innerHTML = html;
  } else $('boardBody').innerHTML = all.map(row).join('');
}
let hudT = 0;
// Anzeige nur ändern, wenn sich der Wert wirklich ändert (spart Rechenzeit)
const hudCache = {};
function hudSet(id, prop, val) {
  const key = id + prop;
  if (hudCache[key] === val) return;
  hudCache[key] = val;
  const el = $(id);
  if (prop === 'text') el.textContent = val; else if (prop === 'html') el.innerHTML = val; else el.style[prop] = val;
}
function updateHUD(dt) {
  const w = WEAPONS[me.weapon];
  const mine = world.players[myId];
  if (mine) me.hp = mine.hp;
  const hp = me.alive ? Math.max(0, Math.round(me.hp)) : 0;
  hudSet('hpText', 'text', String(hp));
  hudSet('hpFill', 'width', hp + '%');
  hudSet('hpFill', 'background', hp > 50 ? 'linear-gradient(90deg,#3ddc5a,#a8ff60)' : hp > 25 ? 'linear-gradient(90deg,#e6a020,#ffd040)' : 'linear-gradient(90deg,#d02020,#ff6040)');
  hudSet('lowHp', 'opacity', me.alive && hp < 35 ? String(0.25 + (35 - hp) / 60 + Math.sin(performance.now() / 180) * 0.08) : '0');
  hudSet('wName', 'text', w.name);
  hudSet('ammoText', 'html', `${me.ammo[me.weapon]} <small>/ ${w.mag}</small>`);
  hudSet('nadeHud', 'html', `<span class="nd">G</span> ${'●'.repeat(me.nades)}${'○'.repeat(MAX_NADES - me.nades)} &nbsp; <span class="nd">V</span> Messer`);
  hudSet('stance', 'text', !me.alive ? '' : me.slideT > 0 ? 'RUTSCHEN' : me.crouch ? 'GEDUCKT' : me.sneak ? 'SCHLEICHEN (lautlos)' : me.sprinting ? 'SPRINT' : '');
  hudSet('reloadMsg', 'text', me.reloading > 0 ? 'Nachladen …' : (me.alive && me.ammo[me.weapon] === 0 ? 'R zum Nachladen' : ''));
  const scoped = me.alive && me.scoped && w.scope && camera.fov < 40;
  hudSet('scope', 'display', scoped ? 'block' : 'none');
  // Fadenkreuz-Größe je nach Streuung
  const moving = Math.hypot(me.vel.x, me.vel.z) > 1.5;
  let spr = w.spread + (moving ? w.move : 0) + (me.onGround ? 0 : 0.04) + (me.sprinting ? 0.03 : 0);
  if (me.crouch) spr *= 0.65; else if (me.sneak) spr *= 0.85;
  const gap = Math.round(4 + spr * (me.scoped ? 0.5 : 1) * 260 + me.kick * 6);
  const show = me.alive && !scoped && !(me.scoped && !w.scope && me.adsT > 0.8);
  const c = [['c1', -1, 0], ['c2', 1, 0], ['c3', 0, -1], ['c4', 0, 1]];
  for (const [id, x, y] of c) {
    hudSet(id, 'display', show ? 'block' : 'none');
    if (x) { hudSet(id, 'width', '10px'); hudSet(id, 'height', '2px'); hudSet(id, 'left', (x < 0 ? -gap - 10 : gap) + 'px'); hudSet(id, 'top', '-1px'); }
    else { hudSet(id, 'width', '2px'); hudSet(id, 'height', '10px'); hudSet(id, 'top', (y < 0 ? -gap - 10 : gap) + 'px'); hudSet(id, 'left', '-1px'); }
  }
  hudT -= dt;
  if (hudT <= 0) {
    hudT = 0.25;
    const ps = Object.values(world.players);
    $('pCount').textContent = ps.filter(p => !p.bot).length;
    if (world.mode === 'tdm') {
      const s = [0, 1].map(t => ps.filter(p => p.team === t).reduce((a, p) => a + p.k, 0));
      const myT = mine ? mine.team : 0;
      $('topScore').innerHTML = `<b style="color:${TEAM_COLORS[0]}">ROT ${s[0]}</b> : <b style="color:${TEAM_COLORS[1]}">${s[1]} BLAU</b> <small>(bis ${TEAM_LIMIT}) · Dein Team: ${TEAM_NAMES[myT]}</small>`;
    } else {
      const lead = ps.slice().sort((a, b) => b.k - a.k)[0];
      $('topScore').textContent = lead ? `Führung: ${lead.name} (${lead.k}/${KILL_LIMIT})  ·  Du: ${mine ? mine.k : 0}` : '';
    }
    const tl = world.timeLeft;
    $('timer').textContent = tl === undefined ? '' : tl < 0 ? '∞' : `${Math.floor(tl / 60)}:${String(tl % 60).padStart(2, '0')}`;
    $('timer').classList.toggle('urgent', tl !== undefined && tl >= 0 && tl <= 30);
    if (!$('board').classList.contains('hidden')) renderBoard();
  }
  drawRadar(dt);
  // Handy: Fahrzeug-Knöpfe ein-/ausblenden (nur bei Wechsel)
  const vk = ride.v >= 0 ? ride.kind : '';
  { const aimV = ride.v >= 0 && riderAiming(); if (document.body.classList.contains('vAim') !== aimV) document.body.classList.toggle('vAim', aimV); }   // schießt gerade aus dem Fahrzeug
  if (document.body.dataset.vk !== vk) {
    document.body.dataset.vk = vk; const cl = document.body.classList;
    cl.toggle('inVeh', !!vk); cl.toggle('vCar', vk === 'car'); cl.toggle('vHeli', vk === 'heli' || vk === 'plane'); cl.toggle('vTank', vk === 'tank');
    const lbl = { car: 'HAND-<br>BREMSE', moped: 'WHEELIE', heli: '▲<br><small>HOCH</small>', plane: '▲<br><small>ZIEHEN</small>' }[vk]; if (lbl) $('tbVh').innerHTML = lbl;
    const rb = document.querySelector('.tb[data-t=ride]'); if (rb) rb.innerHTML = vk ? 'AUS-<br>STEIGEN' : 'EIN-<br>STEIGEN';
    if (!vk) for (const k of ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space', 'Handbrake', 'KeyC']) if (TOUCH) keys[k] = false;
  }
  // Moped: Hinweis zum Aufsteigen bzw. Tacho
  const near = me.alive && ride.v < 0 ? nearestFreeVehicle() : -1, gshop = ride.v < 0 ? nearGunShop() : null;
  if (gshop) { hudSet('rideHint', 'html', gshop.boerse ? boHint() : gunshopHint(gshop)); hudSet('rideHint', 'display', 'block'); hudSet('speedo', 'display', 'none'); return; }
  if (GS.aim) { GS.aim.scale.setScalar(GS.aim.userData.s0); GS.aim = null; }   // Laden verlassen: Hervorhebung weg
  if (ride.v >= 0 && (ride.kind === 'tank' || ride.kind === 'heli' || ride.kind === 'plane')) {
    const nowS = performance.now() / 1000;
    if (ride.kind === 'tank') {
      const rl = Math.max(0, tankReload() - (nowS - (ride.tankShot || -99)));
      if (ride.ctype === 'gustav') hudSet('rideHint', 'html', `💣 <b>Schwerer Gustav</b> · Maus = Rohr (höher = weiter) · <b>Linksklick</b> = Riesengranate ${rl > 0 ? `<span style="color:#ff9a3a">(lädt … ${rl.toFixed(1)} s)</span>` : '<span style="color:#7dff7a">(BEREIT)</span>'} · <b>${kbK('forward')}/${kbK('back')}</b> fahren · <b>${kbK('left')}/${kbK('right')}</b> lenken = Schienen legen ·<b>${kbK('ride')}</b> aussteigen`);
      else hudSet('rideHint', 'html', `🛡️ <b>Panzer</b> · Maus = Turm · <b>Linksklick</b> = Kanone ${rl > 0 ? `<span style="color:#ff9a3a">(lädt … ${rl.toFixed(1)} s)</span>` : '<span style="color:#7dff7a">(BEREIT)</span>'} · <b>${kbK('forward')}/${kbK('back')}</b> fahren · <b>${kbK('left')}/${kbK('right')}</b> drehen · <b>${kbK('ride')}</b> aussteigen`);
    } else hudSet('rideHint', 'html', ride.kind === 'plane' ? (ride.ctype === 'jet' ? jetHint() : planeHint()) : heliHint());
    hudSet('rideHint', 'display', 'block'); hudSet('speedo', 'display', 'block');
    hudSet('speedo', 'html', ride.kind === 'plane' ? `${Math.round((ride.planeV || 0) * 3.6)}<small>km/h · ${Math.max(0, Math.round(ride.pos.y - groundH(ride.pos.x, ride.pos.z, ride.pos.y)))} m Höhe</small>` : ride.kind === 'heli' ? `${Math.round(Math.hypot(ride.vel.x, ride.vel.z) * 3.6)}<small>km/h · ${Math.round(ride.pos.y)} m</small>` : `${Math.round(Math.abs(ride.speed) * 3.6)}<small>km/h</small>`);
    return;
  }
  hudSet('rideHint', 'html', ride.v >= 0 ? (ride.kind === 'car' ? (TOUCH ? `<b>AUSSTEIGEN</b> oben rechts` : `<b>${kbK('ride')}</b> aussteigen · <b>${kbK('gas')}</b> Gas · <b>${kbK('back')}</b> Bremse/rückwärts · <b>${kbK('left')}/${kbK('right')}</b> lenken · <b>${kbK('handbrake')}</b> Handbremse`) : TOUCH ? `<b>AUSSTEIGEN</b> oben rechts · <b>SPRUNG</b> Wheelie` : `<b>${kbK('ride')}</b> absteigen · <b>${kbK('gas')}</b> Gas · <b>${kbK('back')}</b> Bremse · <b>${kbK('left')}/${kbK('right')}</b> lenken · <b>${kbK('jump')}</b> Wheelie`)
    : seat.v >= 0 ? `<b>${TOUCH ? 'EINSTEIGEN' : kbK('ride')}</b> – aussteigen (du bist Beifahrer)`
    : near >= 0 && vehicles[near].d && vehicles[near].d !== myId ? `<b>${TOUCH ? 'EINSTEIGEN' : 'E'}</b> – als Beifahrer einsteigen`
    : near >= 0 ? `<b>${TOUCH ? 'EINSTEIGEN' : 'E'}</b> – ${({ car: 'ins Auto einsteigen', tank: 'in den Panzer steigen', heli: 'in den Helikopter steigen', plane: 'ins Flugzeug steigen' })[vehicles[near].kind] || 'auf das Moped steigen'}` : '');
  hudSet('rideHint', 'display', ride.v >= 0 || near >= 0 || seat.v >= 0 ? 'block' : 'none');
  hudSet('speedo', 'display', ride.v >= 0 ? 'block' : 'none');
  if (ride.v >= 0) {
    const nit = ride.kind === 'car' && tuneOf(ride.ctype).nitro ? (ride.nitroT > 0 ? ' <small style="color:#4aa8ff">🔥 NITRO!</small>' : ride.nitroCd > 0 ? ` <small style="opacity:.6">🔥 ${Math.ceil(ride.nitroCd)} s</small>` : ` <small style="color:#7dff7a">🔥 ${TOUCH ? 'bereit' : kbK('nitro')}</small>`) : '';
    let gb = '';
    if (ride.kind === 'car' && gbxActive()) {   // manuell: Gang + Drehzahlbalken
      const f = Math.max(0, Math.min(1, (ride.rpm || RPM_IDLE) / RPM_MAX)), col = f > 0.9 ? '#ff4a3a' : f > 0.75 ? '#ffcc33' : '#7dff7a';
      gb = ` <span style="display:inline-block;vertical-align:middle;margin-left:8px;text-align:center"><b style="font-size:1.1em;color:${ride.shiftT > 0 ? '#aaa' : '#fff'}">${gearName(ride.gear || 0)}</b>`
        + `<span style="display:block;width:70px;height:7px;background:rgba(255,255,255,.15);border-radius:4px;overflow:hidden"><span style="display:block;height:100%;width:${(f * 100).toFixed(0)}%;background:${col}"></span></span>`
        + `<small style="display:block;font-size:10px">${Math.round((ride.rpm || 0) / 100) * 100} U/min</small></span>`;
    }
    hudSet('speedo', 'html', `${Math.round(Math.abs(ride.speed) * 3.6)}<small>km/h</small>${gb}${nit}`);
  }
}

/* ---------- Radar (Minikarte): Teamkameraden immer, Gegner nur wenn sie schießen ---------- */
const RADAR = MAP_ID === 'hafen' ? { img: null, x0: -62, z0: -62, w: 118, h: 194, ppm: 4, t: 0 } : MAP_ID === 'welt' ? { img: null, x0: -444, z0: -444, w: 2208, h: WELT_ZS + 448, ppm: TOUCH ? 1 : 2, t: 0 }
  : KREP_MAP && KREPP.box ? { img: null, x0: KREPP.box[0] - 4, z0: KREPP.box[1] - 4, w: KREPP.box[2] - KREPP.box[0] + 8, h: KREPP.box[3] - KREPP.box[1] + 8, ppm: 0.4, t: 0 }   // Veitsbronn bis Langenzenn (Rechteck)
  : KREP_MAP ? { img: null, x0: -(KREPP.R + 4), z0: -(KREPP.R + 4), w: 2 * KREPP.R + 8, h: 2 * KREPP.R + 8, ppm: MAP_ID === 'veitsbronn' ? 0.5 : 2, t: 0 } : { img: null, x0: -102, z0: -102, w: 204, h: 204, ppm: 3, t: 0 };
(function buildRadarMap() {
  const c = document.createElement('canvas'); c.width = RADAR.w * RADAR.ppm; c.height = RADAR.h * RADAR.ppm;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(40,46,40,0.9)'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = 'rgba(78,82,78,0.95)';   // Straßen
  for (const [x0, z0, x1, z1] of window.MAP_STREETS || []) g.fillRect((x0 - RADAR.x0) * RADAR.ppm, (z0 - RADAR.z0) * RADAR.ppm, (x1 - x0) * RADAR.ppm, (z1 - z0) * RADAR.ppm);
  const seaX = MAP_ID === 'hafen' ? 55.5 : MAP_ID === 'welt' || KREP_MAP ? 9999 : 101;
  g.fillStyle = 'rgba(30,70,95,0.95)'; g.fillRect((seaX - RADAR.x0) * RADAR.ppm, 0, c.width, c.height);
  if (MAP_ID === 'hafen') { g.fillStyle = 'rgba(92,72,48,0.95)'; g.fillRect(0, (62 - RADAR.z0) * RADAR.ppm, (54 - RADAR.x0) * RADAR.ppm, 69 * RADAR.ppm); }   // Crosspark (Erde)
  if (typeof HILLS !== 'undefined') for (const H of HILLS) {   // Hügel/Berg: je höher, desto dunkler
    for (let x = H.x0; x < H.x1; x += 4) for (let z = H.z0; z < H.z1; z += 4) {
      const h = hillH(x + 2, z + 2); if (h < 1.5) continue;
      g.fillStyle = `rgba(40,70,35,${Math.min(0.65, h / 40).toFixed(2)})`; g.fillRect((x - RADAR.x0) * RADAR.ppm, (z - RADAR.z0) * RADAR.ppm, 4 * RADAR.ppm, 4 * RADAR.ppm);
    }
  }
  for (const T of window.DRIFT_TRACKS || []) {   // Drift-Strecken als Linie
    g.strokeStyle = 'rgba(70,70,74,0.95)'; g.lineWidth = T.W * RADAR.ppm; g.lineJoin = 'round'; g.beginPath();
    for (const [x, z] of T.pts) g.lineTo((x - RADAR.x0) * RADAR.ppm, (z - RADAR.z0) * RADAR.ppm);
    g.closePath(); g.stroke();
  }
  g.fillStyle = 'rgba(205,150,80,0.9)';   // Schanzen
  for (const r of RAMPS) g.fillRect((r.bx0 - RADAR.x0) * RADAR.ppm, (r.bz0 - RADAR.z0) * RADAR.ppm, (r.bx1 - r.bx0) * RADAR.ppm, (r.bz1 - r.bz0) * RADAR.ppm);
  const sorted = boxes.slice().sort((a, b) => a.max.y - b.max.y);
  for (const b of sorted) {
    if (b.max.y < 0.5 || b.max.x - b.min.x > 100 && b.max.y > 10) continue;
    const l = Math.min(1, b.max.y / 10);
    g.fillStyle = `rgb(${120 + l * 90 | 0},${125 + l * 90 | 0},${118 + l * 80 | 0})`;
    g.fillRect((b.min.x - RADAR.x0) * RADAR.ppm, (b.min.z - RADAR.z0) * RADAR.ppm, Math.max(1, (b.max.x - b.min.x) * RADAR.ppm), Math.max(1, (b.max.z - b.min.z) * RADAR.ppm));
  }
  RADAR.img = c;
})();
// Minikarte in drei Größen (Taste M / antippen): je größer, desto mehr Umgebung (70 m, 220 m, 520 m Durchmesser)
const RADAR_SIZES = TOUCH ? [[110, 70], [190, 220], [250, 520]] : [[170, 70], [300, 220], [430, 520]];
RADAR.size = 0; try { RADAR.size = Math.min(2, Math.max(0, +localStorage.getItem('kz_radar') || 0)); } catch (e) {}
function setRadarSize(n) {
  RADAR.size = (n + RADAR_SIZES.length) % RADAR_SIZES.length; try { localStorage.setItem('kz_radar', RADAR.size); } catch (e) {}
  const [px] = RADAR_SIZES[RADAR.size], cv = $('radar');
  cv.width = cv.height = px; cv.style.width = cv.style.height = px + 'px'; RADAR.t = 0;
}
setRadarSize(RADAR.size);
function drawRadar(dt) {
  RADAR.t -= dt; if (RADAR.t > 0) return; RADAR.t = 0.08;
  const cv = $('radar'), g = cv.getContext('2d'), S = cv.width, R = S / 2, span = RADAR_SIZES[RADAR.size][1], scale = S / span;   // Durchmesser in Metern je nach Größe
  g.clearRect(0, 0, S, S);
  g.save(); g.beginPath(); g.arc(R, R, R - 1, 0, 7); g.clip();
  g.fillStyle = 'rgba(10,14,12,0.75)'; g.fillRect(0, 0, S, S);
  g.translate(R, R); g.rotate(me.yaw); g.scale(scale / RADAR.ppm, scale / RADAR.ppm);
  g.drawImage(RADAR.img, -(me.pos.x - RADAR.x0) * RADAR.ppm, -(me.pos.z - RADAR.z0) * RADAR.ppm);
  g.restore();
  // Spieler-Punkte
  const now = performance.now(), mine = world.players[myId];
  const toR = (x, z) => {
    const dx = x - me.pos.x, dz = z - me.pos.z, c = Math.cos(me.yaw), s = Math.sin(me.yaw);
    return [R + (dx * c - dz * s) * scale, R + (dx * s + dz * c) * scale];
  };
  // alle Spieler: echte Mitspieler mit Namen (weiter weg: am Rand), Bots als kleine graue Punkte; wer schießt, blinkt
  g.font = `bold ${RADAR.size ? 11 : 10}px system-ui,sans-serif`; g.textAlign = 'center';
  for (const id in world.players) {
    if (id === myId) continue;
    const p = world.players[id]; if (!p.alive) continue;
    const bot = String(id).startsWith('bot'), mate = world.mode === 'tdm' && mine && p.team === mine.team;
    const shooting = now - (radarPing[id] || -1e9) < 2000;
    let [x, y] = toR(p.x, p.z);
    const d = Math.hypot(x - R, y - R), out = d > R - 6;
    if (out && bot) continue;
    if (out) { x = R + (x - R) / d * (R - 6); y = R + (y - R) / d * (R - 6); }
    g.fillStyle = mate ? '#4aa3ff' : bot ? '#cfcfcf' : '#ff3b30'; g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(x, y, bot ? 3 : 4.5, 0, 7); g.fill(); g.stroke();
    if (shooting && (now / 150 | 0) % 2) { g.strokeStyle = '#ffdd55'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.stroke(); }
    if (!bot) { const nm = String(p.name || '?').slice(0, 12), ty = y < 14 ? y + 15 : y - 7; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(nm, x, ty); g.fillStyle = '#fff'; g.fillText(nm, x, ty); }
  }
  // Waffen am Boden (kleine gelbe Punkte)
  for (let i = 0; i < PICKUPS.length; i++) if (pickActive[i]) {
    const [x, y] = toR(PICKUPS[i].x, PICKUPS[i].z);
    if (Math.hypot(x - R, y - R) < R - 4) { g.fillStyle = 'rgba(255,210,80,.8)'; g.fillRect(x - 1.5, y - 1.5, 3, 3); }
  }
  // Firmen mit Jobs (gelb) und aktuelles Job-Ziel (blau, am Rand wenn weiter weg)
  for (const T of window.DRIFT_TRACKS || []) { const [x, y] = toR(...T.start); if (Math.hypot(x - R, y - R) < R - 6) { g.font = '12px sans-serif'; g.textAlign = 'center'; g.fillText('🏁', x, y + 4); } }
  for (const s of window.MAP_POIS || []) { const [x, y] = toR(s.x, s.z); if (Math.hypot(x - R, y - R) < R - 6) { g.font = '13px sans-serif'; g.textAlign = 'center'; g.fillText(s.t, x, y + 4); } }
  for (const s of window.GUN_SHOPS || []) { const [x, y] = toR(s.x, s.z); if (Math.hypot(x - R, y - R) < R - 6) { g.font = '12px sans-serif'; g.textAlign = 'center'; g.fillText('🔫', x, y + 4); } }
  if (window.mapExtraMarks) { g.save(); try { mapExtraMarks(g, (x, z) => { const q = toR(x, z); return Math.hypot(q[0] - R, q[1] - R) < R - 6 ? q : null; }, false, 12); } catch (e) {} g.restore(); }   // Spedition (company.js)
  for (const c of window.MAP_JOBS || []) { const [x, y] = toR(c.x, c.z); if (Math.hypot(x - R, y - R) < R - 6) { g.fillStyle = '#ffcc33'; g.font = 'bold 11px sans-serif'; g.textAlign = 'center'; g.fillText('$', x, y + 4); } }
  if (window.JOB_TGT) {
    let [x, y] = toR(window.JOB_TGT.x, window.JOB_TGT.z); const d = Math.hypot(x - R, y - R); if (d > R - 7) { x = R + (x - R) / d * (R - 7); y = R + (y - R) / d * (R - 7); }
    g.fillStyle = '#37c8ff'; g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 6, y); g.lineTo(x, y + 6); g.lineTo(x - 6, y); g.closePath(); g.fill();
  }
  navUpdate(); navDrawRadar(g, toR, R);
  // Eigener Pfeil + Sichtkegel
  g.fillStyle = 'rgba(255,255,255,0.08)'; g.beginPath(); g.moveTo(R, R); g.arc(R, R, R, -Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6); g.fill();
  g.fillStyle = '#ffcc33'; g.beginPath(); g.moveTo(R, R - 7); g.lineTo(R - 5, R + 5); g.lineTo(R, R + 2); g.lineTo(R + 5, R + 5); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; g.beginPath(); g.arc(R, R, R - 1, 0, 7); g.stroke();
}

/* ---------- Navi: Wegpunkt auf der großen Karte setzen, Route über die Straßen (A* auf einem Straßen-Raster) ----------
   Straßen = MAP_STREETS (auf Veitsbronn aus den OSM-Straßen gebaut). Abseits der Straßen geht es auch, kostet aber
   ein Vielfaches – so führt die Route über Straßen, wo es welche gibt, und sonst gerade aufs Ziel zu. */
const NAV = { tgt: null, route: null, grid: null, t: 0, calcT: -1e9, hint: '', el: null };
const navPos = () => { const p = ride.v >= 0 ? ride.pos : me.pos; return [p.x, p.z]; };
function navGrid() {
  if (NAV.grid) return NAV.grid;
  const cs = Math.max(3, Math.ceil(Math.max(RADAR.w, RADAR.h) / 1100)), nx = Math.ceil(RADAR.w / cs), nz = Math.ceil(RADAR.h / cs);
  const road = new Uint8Array(nx * nz);
  const mark = (x0, z0, x1, z1) => {
    const i0 = Math.max(0, Math.floor((x0 - RADAR.x0) / cs)), i1 = Math.min(nx - 1, Math.floor((x1 - RADAR.x0) / cs));
    const j0 = Math.max(0, Math.floor((z0 - RADAR.z0) / cs)), j1 = Math.min(nz - 1, Math.floor((z1 - RADAR.z0) / cs));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) road[j * nx + i] = 1;
  };
  for (const [x0, z0, x1, z1] of window.MAP_STREETS || []) mark(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1));
  for (const T of window.DRIFT_TRACKS || []) for (let i = 0; i < T.pts.length; i++) {
    const [ax, az] = T.pts[i], [bx, bz] = T.pts[(i + 1) % T.pts.length], L = Math.hypot(bx - ax, bz - az);
    for (let s = 0; s <= L; s += cs / 2) { const x = ax + (bx - ax) * s / (L || 1), z = az + (bz - az) * s / (L || 1); mark(x - 2, z - 2, x + 2, z + 2); }
  }
  const N = nx * nz;
  return NAV.grid = { cs, nx, nz, road, g: new Float32Array(N), from: new Int32Array(N), stamp: new Uint32Array(N), closed: new Uint32Array(N), run: 0 };
}
function navFindRoute(sx, sz, tx, tz) {
  const G = navGrid(), { cs, nx, nz, road } = G, OFF = 6;
  const cell = (x, z) => { const i = Math.max(0, Math.min(nx - 1, Math.floor((x - RADAR.x0) / cs))), j = Math.max(0, Math.min(nz - 1, Math.floor((z - RADAR.z0) / cs))); return j * nx + i; };
  const s = cell(sx, sz), t = cell(tx, tz), ti = t % nx, tj = (t / nx) | 0;
  const run = ++G.run, heap = [], hf = [];   // Binär-Heap
  const push = (n, f) => { let k = heap.length; heap.push(n); hf.push(f); while (k) { const p = (k - 1) >> 1; if (hf[p] <= f) break; heap[k] = heap[p]; hf[k] = hf[p]; k = p; } heap[k] = n; hf[k] = f; };
  const pop = () => { const top = heap[0], ln = heap.pop(), lf = hf.pop(); if (heap.length) { let k = 0; const L = heap.length; for (;;) { let c = 2 * k + 1; if (c >= L) break; if (c + 1 < L && hf[c + 1] < hf[c]) c++; if (hf[c] >= lf) break; heap[k] = heap[c]; hf[k] = hf[c]; k = c; } heap[k] = ln; hf[k] = lf; } return top; };
  const hH = n => { const dx = Math.abs(n % nx - ti), dz = Math.abs(((n / nx) | 0) - tj); return (Math.max(dx, dz) + 0.414 * Math.min(dx, dz)) * 1.15; };
  G.stamp[s] = run; G.g[s] = 0; G.from[s] = -1; push(s, hH(s));
  let found = false, it = 0;
  while (heap.length && it++ < 600000) {
    const n = pop(); if (G.closed[n] === run) continue; G.closed[n] = run;
    if (n === t) { found = true; break; }
    const i = n % nx, j = (n / nx) | 0, gn = G.g[n];
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
      const m = b * nx + a; if (G.closed[m] === run) continue;
      const c = gn + (di && dj ? 1.414 : 1) * (road[m] && road[n] ? 1 : OFF);
      if (G.stamp[m] !== run || c < G.g[m]) { G.stamp[m] = run; G.g[m] = c; G.from[m] = n; push(m, c + hH(m)); }
    }
  }
  if (!found) return [[sx, sz], [tx, tz]];   // keine Route gefunden: gerade Linie
  const pts = []; for (let n = t; n >= 0; n = G.from[n]) pts.push([RADAR.x0 + (n % nx + 0.5) * cs, RADAR.z0 + (((n / nx) | 0) + 0.5) * cs]);
  pts.reverse(); pts[0] = [sx, sz]; pts[pts.length - 1] = [tx, tz];
  // vereinfachen (Douglas-Peucker), damit die Linie glatt ist und Abbiegungen erkennbar sind
  const simp = (a, b, out) => {
    const [ax, az] = pts[a], [bx, bz] = pts[b], L = Math.hypot(bx - ax, bz - az) || 1; let md = 0, mi = -1;
    for (let k = a + 1; k < b; k++) { const d = Math.abs((bx - ax) * (az - pts[k][1]) - (ax - pts[k][0]) * (bz - az)) / L; if (d > md) { md = d; mi = k; } }
    if (md > cs * 0.6) { simp(a, mi, out); simp(mi, b, out); } else out.push(pts[b]);
  };
  const out = [pts[0]]; if (pts.length > 1) simp(0, pts.length - 1, out);
  return out;
}
// nächster Punkt der Route: Abstand, Segment, Strecke bis zum Ende ab dort
function navNearest(x, z) {
  const r = NAV.route; let best = 1e9, bi = 0, bt = 0;
  for (let i = 0; i + 1 < r.length; i++) {
    const [ax, az] = r[i], [bx, bz] = r[i + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)), d = Math.hypot(ax + dx * u - x, az + dz * u - z);
    if (d < best) { best = d; bi = i; bt = u; }
  }
  return { d: best, i: bi, u: bt };
}
function navSet(x, z) {
  if (x === null) { NAV.tgt = NAV.route = null; NAV.hint = ''; navHud(); return; }
  NAV.tgt = { x, z }; NAV.calcT = -1e9; NAV.route = null; navUpdate(true);
}
function navUpdate(force) {
  if (!NAV.tgt) { navHud(); return; }
  const [x, z] = navPos(), now = performance.now(), dT = Math.hypot(NAV.tgt.x - x, NAV.tgt.z - z);
  if (dT < (ride.v >= 0 ? 18 : 8)) { navSet(null); if (window.showMsg) showMsg('📍 Ziel erreicht!'); return; }
  const cs = navGrid().cs;
  let near = NAV.route && navNearest(x, z);
  if (force || !NAV.route || (near.d > Math.max(25, cs * 3) && now - NAV.calcT > 1500)) {
    NAV.calcT = now; NAV.route = navFindRoute(x, z, NAV.tgt.x, NAV.tgt.z); near = navNearest(x, z);
  }
  // gefahrene Teile abschneiden
  if (near.i > 0) { NAV.route = NAV.route.slice(near.i); near.i = 0; }
  NAV.route[0] = [x, z];
  // Hinweis: nächste Abbiegung (Richtungswechsel > 35°)
  const r = NAV.route; let dist = 0, hint = '';
  for (let i = 0; i + 1 < r.length; i++) {
    const [ax, az] = r[i], [bx, bz] = r[i + 1]; dist += Math.hypot(bx - ax, bz - az);
    if (i + 2 < r.length && !hint) {
      const [cx, cz] = r[i + 2], a1 = Math.atan2(bz - az, bx - ax), a2 = Math.atan2(cz - bz, cx - bx);
      let da = a2 - a1; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      if (Math.abs(da) > 0.6 && dist > 4) { const m = Math.round(dist / 10) * 10; hint = `${da > 0 ? '↱' : '↰'} in ${m < 10 ? 'wenigen' : m} m ${da > 0 ? 'rechts' : 'links'}`; }
    }
  }
  NAV.hint = (hint || '⬆ geradeaus') + ` · 📍 ${dist < 1000 ? Math.round(dist) + ' m' : (dist / 1000).toFixed(1) + ' km'}`;
  navHud();
}
function navHud() {
  if (!NAV.el) {
    NAV.el = document.createElement('div');
    NAV.el.style.cssText = 'position:fixed;z-index:12;pointer-events:none;background:rgba(10,14,12,.78);color:#fff;font:700 13px system-ui,sans-serif;padding:4px 9px;border-radius:8px;border:1px solid #37e07a;white-space:nowrap;display:none;transform:translateX(-50%)';
    document.body.appendChild(NAV.el);
  }
  const show = !!(NAV.tgt && NAV.hint && running);
  NAV.el.style.display = show ? 'block' : 'none';
  if (TOUCH && NAV.mapBtn) { const r = $('radar').getBoundingClientRect(); NAV.mapBtn.style.left = (r.left + r.width / 2 - 17) + 'px'; NAV.mapBtn.style.top = (r.bottom + (show ? 30 : 4)) + 'px'; NAV.mapBtn.style.display = running ? 'block' : 'none'; }
  if (!show) return;
  const r = $('radar').getBoundingClientRect();
  NAV.el.textContent = NAV.hint; NAV.el.style.left = (r.left + r.width / 2) + 'px'; NAV.el.style.top = (r.bottom + 4) + 'px';
}
function navDrawRadar(g, toR, R) {
  if (!NAV.tgt || !NAV.route) return;
  g.save(); g.beginPath(); g.arc(R, R, R - 2, 0, 7); g.clip();
  g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 7; g.lineJoin = g.lineCap = 'round'; g.beginPath();
  for (const [x, z] of NAV.route) g.lineTo(...toR(x, z)); g.stroke();
  g.strokeStyle = '#37e07a'; g.lineWidth = 4; g.stroke(); g.restore();
  let [x, y] = toR(NAV.tgt.x, NAV.tgt.z); const d = Math.hypot(x - R, y - R);
  if (d > R - 9) { x = R + (x - R) / d * (R - 9); y = R + (y - R) / d * (R - 9); }
  navPin(g, x, y, 0.8);
}
function navPin(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = '#ff3b6b'; g.strokeStyle = '#000'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-4, -8, -10, -12, -10, -18); g.arc(0, -18, 10, Math.PI, 0); g.bezierCurveTo(10, -12, 4, -8, 0, 0); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(0, -18, 4, 0, 7); g.fill(); g.restore();
}
window.navSet = navSet;
if (TOUCH) {   // Handy: Knopf unter der Minikarte öffnet die große Karte
  const b = NAV.mapBtn = document.createElement('div'); b.textContent = '🗺';
  b.style.cssText = 'position:fixed;z-index:12;width:34px;height:30px;line-height:30px;text-align:center;font-size:19px;background:rgba(10,14,12,.7);border-radius:8px;display:none';
  b.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); toggleBigMap(); });
  document.body.appendChild(b);
}

/* ---------- Große Karte (Taste K): zoomen (Mausrad, +/−, zwei Finger), ziehen = verschieben, klicken = Ziel setzen ---------- */
const BIGMAP = { open: false, el: null, cv: null, timer: 0, zoom: 1, cx: 0, cz: 0, ptr: new Map(), pinch: 0, moved: 0, view: null };
window.BIGMAP = BIGMAP;
function toggleBigMap(force) {
  const was = BIGMAP.open;
  BIGMAP.open = force !== undefined ? force : !BIGMAP.open;
  if (!BIGMAP.el) {
    const el = BIGMAP.el = document.createElement('div'); el.id = 'bigMap';
    el.style.cssText = 'position:fixed;inset:0;z-index:10000;background:rgba(6,10,8,.82);display:none;align-items:center;justify-content:center;flex-direction:column;touch-action:none;user-select:none';
    const bs = 'pointer-events:auto;cursor:pointer;min-width:38px;height:38px;border:0;border-radius:9px;background:rgba(30,36,32,.92);color:#fff;font:800 20px system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.5);padding:0 9px';
    el.innerHTML = `<div style="color:#ffcc33;font:800 18px system-ui,sans-serif;margin:6px 0 8px;text-shadow:0 1px 3px #000;text-align:center;padding:0 8px">🗺 KARTE <span style="color:#cfd8cf;font-weight:600;font-size:13px">· ${TOUCH ? 'zwei Finger = zoomen · ziehen = verschieben · tippen = Ziel setzen' : 'Mausrad = zoomen · ziehen = verschieben · klicken = Ziel setzen/löschen · ' + kbK('bigmap') + ' = schließen'}</span></div>
      <div style="position:relative"><canvas style="display:block;border-radius:10px;box-shadow:0 4px 30px rgba(0,0,0,.6);cursor:crosshair;touch-action:none"></canvas>
      <div style="position:absolute;right:10px;top:10px;display:flex;flex-direction:column;gap:7px">
        <button data-a="close" style="${bs};background:#a33">✕</button><button data-a="in" style="${bs}">＋</button><button data-a="out" style="${bs}">−</button><button data-a="me" style="${bs}" title="zu mir">◎</button><button data-a="del" style="${bs};font-size:15px" title="Ziel löschen">📍✕</button>
      </div><div data-i="info" style="position:absolute;left:10px;bottom:10px;color:#fff;font:700 14px system-ui,sans-serif;background:rgba(0,0,0,.55);padding:4px 9px;border-radius:7px"></div></div>`;
    BIGMAP.cv = el.querySelector('canvas'); BIGMAP.info = el.querySelector('[data-i=info]');
    el.querySelectorAll('button').forEach(b => b.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); bigMapBtn(b.dataset.a); }));
    el.addEventListener('pointerdown', e => { e.stopPropagation(); if (e.target === el) toggleBigMap(false); });
    for (const ev of ['mousedown', 'mouseup', 'click', 'contextmenu', 'touchstart', 'touchmove']) el.addEventListener(ev, e => { e.stopPropagation(); if (ev === 'contextmenu' || ev === 'touchmove') e.preventDefault(); }, { passive: false });
    const cv = BIGMAP.cv;
    cv.addEventListener('wheel', e => { e.preventDefault(); e.stopPropagation(); const r = cv.getBoundingClientRect(); bigMapZoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    el.addEventListener('wheel', e => { e.preventDefault(); e.stopPropagation(); }, { passive: false });
    cv.addEventListener('pointerdown', e => { e.stopPropagation(); cv.setPointerCapture(e.pointerId); BIGMAP.ptr.set(e.pointerId, [e.clientX, e.clientY]); BIGMAP.moved = BIGMAP.ptr.size > 1 ? 99 : 0; BIGMAP.pinch = 0; });
    cv.addEventListener('pointermove', e => {
      const p = BIGMAP.ptr.get(e.pointerId); if (!p) return; const V = BIGMAP.view; if (!V) return;
      if (BIGMAP.ptr.size === 1) {
        const dx = e.clientX - p[0], dy = e.clientY - p[1]; BIGMAP.moved += Math.abs(dx) + Math.abs(dy);
        if (BIGMAP.moved > 6) { BIGMAP.cx -= dx / V.k; BIGMAP.cz -= dy / V.k; bigMapClamp(); drawBigMap(); }
        p[0] = e.clientX; p[1] = e.clientY;
      } else {
        p[0] = e.clientX; p[1] = e.clientY; const [a, b] = [...BIGMAP.ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = cv.getBoundingClientRect();
        if (BIGMAP.pinch) bigMapZoomAt(d / BIGMAP.pinch, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
        BIGMAP.pinch = d;
      }
    });
    const up = e => {
      if (!BIGMAP.ptr.has(e.pointerId)) return; BIGMAP.ptr.delete(e.pointerId); BIGMAP.pinch = 0;
      if (e.type === 'pointerup' && BIGMAP.moved <= 6 && !BIGMAP.ptr.size) { const r = cv.getBoundingClientRect(); bigMapTap(e.clientX - r.left, e.clientY - r.top); }
      if (BIGMAP.ptr.size) BIGMAP.moved = 99;
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    document.body.appendChild(el);
    window.addEventListener('keydown', e => {
      if (!BIGMAP.open) return;
      if (e.code === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); toggleBigMap(false); }
      else if (e.code === 'Equal' || e.code === 'NumpadAdd' || e.code === 'BracketRight') bigMapBtn('in');
      else if (e.code === 'Minus' || e.code === 'NumpadSubtract' || e.code === 'Slash') bigMapBtn('out');
    }, true);
  }
  BIGMAP.el.style.display = BIGMAP.open ? 'flex' : 'none';
  clearInterval(BIGMAP.timer);
  if (BIGMAP.open && !was) {
    const [x, z] = navPos(); BIGMAP.cx = x; BIGMAP.cz = z;   // beim Öffnen: auf mich zentriert, etwas hineingezoomt bei großen Karten
    BIGMAP.zoom = Math.max(1, Math.min(6, Math.max(RADAR.w, RADAR.h) / 900)); BIGMAP.ptr.clear();
    if (!TOUCH && document.pointerLockElement) document.exitPointerLock();   // Mauszeiger frei für die Karte
  }
  if (BIGMAP.open) { drawBigMap(); BIGMAP.timer = setInterval(() => { if (!running) toggleBigMap(false); else drawBigMap(); }, 120); }
  else if (was && running && !TOUCH && !document.pointerLockElement && typeof lockPointer === 'function') lockPointer();
}
function bigMapBase() {
  const W = Math.round(Math.max(300, Math.min(innerWidth * 0.96, 1600))), Hh = Math.round(Math.max(220, innerHeight - (TOUCH ? 60 : 80)));
  return { W, Hh, fit: Math.min(W / RADAR.w, Hh / RADAR.h) };
}
function bigMapClamp() {
  BIGMAP.zoom = Math.max(1, Math.min(BIGMAP.zoom, 60 / bigMapBase().fit));   // höchstens 60 Pixel pro Meter
  BIGMAP.cx = Math.max(RADAR.x0, Math.min(RADAR.x0 + RADAR.w, BIGMAP.cx)); BIGMAP.cz = Math.max(RADAR.z0, Math.min(RADAR.z0 + RADAR.h, BIGMAP.cz));
}
function bigMapZoomAt(f, px, py) {
  const V = BIGMAP.view; if (!V) return;
  const wx = BIGMAP.cx + (px - V.w / 2) / V.k, wz = BIGMAP.cz + (py - V.h / 2) / V.k;
  BIGMAP.zoom *= f; bigMapClamp();
  const k = bigMapBase().fit * BIGMAP.zoom; BIGMAP.cx = wx - (px - V.w / 2) / k; BIGMAP.cz = wz - (py - V.h / 2) / k; bigMapClamp(); drawBigMap();
}
function bigMapBtn(a) {
  const V = BIGMAP.view;
  if (a === 'close') toggleBigMap(false);
  else if (a === 'in' || a === 'out') { if (V) bigMapZoomAt(a === 'in' ? 1.6 : 1 / 1.6, V.w / 2, V.h / 2); }
  else if (a === 'me') { [BIGMAP.cx, BIGMAP.cz] = navPos(); drawBigMap(); }
  else if (a === 'del') { navSet(null); drawBigMap(); }
}
function bigMapTap(px, py) {
  const V = BIGMAP.view; if (!V) return;
  if (NAV.tgt) { const [x, y] = V.P(NAV.tgt.x, NAV.tgt.z); if (Math.hypot(px - x, py - (y - 14)) < 22) { navSet(null); drawBigMap(); return; } }
  const wx = BIGMAP.cx + (px - V.w / 2) / V.k, wz = BIGMAP.cz + (py - V.h / 2) / V.k;
  if (wx < RADAR.x0 || wz < RADAR.z0 || wx > RADAR.x0 + RADAR.w || wz > RADAR.z0 + RADAR.h) return;
  navSet(wx, wz); drawBigMap();
}
// Controller: L-Stick verschieben, RT/LT zoomen, A = Ziel in der Mitte setzen/löschen, B = schließen
function bigMapPad(gp, pressed, dt) {
  const V = BIGMAP.view; if (!V) return;
  const ax = i => { const v = gp.axes[i] || 0; return Math.abs(v) < 0.18 ? 0 : v; };
  const sx = ax(0) + ax(2), sy = ax(1) + ax(3);
  if (sx || sy) { BIGMAP.cx += sx * dt * 500 / V.k; BIGMAP.cz += sy * dt * 500 / V.k; bigMapClamp(); }
  const zt = (gp.buttons[7] ? gp.buttons[7].value : 0) - (gp.buttons[6] ? gp.buttons[6].value : 0);
  if (Math.abs(zt) > 0.1) { BIGMAP.zoom *= Math.exp(zt * dt * 2.2); bigMapClamp(); }
  if (pressed(0)) bigMapTap(V.w / 2, V.h / 2 + 0.01);
  if (pressed(1) || pressed(9)) { toggleBigMap(false); return; }
  if (sx || sy || Math.abs(zt) > 0.1) BIGMAP.padDraw = true;
}
function drawBigMap() {
  const cv = BIGMAP.cv, img = RADAR.img, { W, Hh, fit } = bigMapBase();
  if (cv.width !== W || cv.height !== Hh) { cv.width = W; cv.height = Hh; }
  bigMapClamp();
  const k = fit * BIGMAP.zoom, w = W, h = Hh, cx = BIGMAP.cx, cz = BIGMAP.cz;
  const P = (x, z) => [(x - cx) * k + w / 2, (z - cz) * k + h / 2];
  BIGMAP.view = { k, w, h, P };
  const g = cv.getContext('2d');
  g.fillStyle = '#0c100d'; g.fillRect(0, 0, w, h);
  const [ox, oy] = P(RADAR.x0, RADAR.z0);
  g.imageSmoothingEnabled = k < RADAR.ppm * 2;
  g.drawImage(img, ox, oy, RADAR.w * k, RADAR.h * k);
  // stark gezoomt: Straßen und Häuser scharf neu zeichnen (nur was im Bild ist)
  const vx0 = cx - w / 2 / k, vx1 = cx + w / 2 / k, vz0 = cz - h / 2 / k, vz1 = cz + h / 2 / k;
  if (k > RADAR.ppm * 0.9) {
    g.fillStyle = 'rgb(150,140,105)';
    for (const [x0, z0, x1, z1] of window.MAP_STREETS || []) if (x1 > vx0 && x0 < vx1 && z1 > vz0 && z0 < vz1) { const [a, b] = P(x0, z0); g.fillRect(a, b, (x1 - x0) * k + 0.5, (z1 - z0) * k + 0.5); }
    for (const b of boxes) {
      if (b.max.x < vx0 || b.min.x > vx1 || b.max.z < vz0 || b.min.z > vz1 || b.max.y < 0.5 || b.max.x - b.min.x > 100 && b.max.y > 10) continue;
      const l = Math.min(1, b.max.y / 10), [a, c] = P(b.min.x, b.min.z);
      g.fillStyle = `rgb(${120 + l * 90 | 0},${125 + l * 90 | 0},${118 + l * 80 | 0})`;
      g.fillRect(a, c, Math.max(1, (b.max.x - b.min.x) * k), Math.max(1, (b.max.z - b.min.z) * k));
    }
  }
  g.textAlign = 'center';
  // Orte
  const fs = Math.round(Math.max(13, Math.min(22, 10 + k * 2)));
  g.font = fs + 'px sans-serif'; g.fillStyle = '#fff';
  for (const s of window.MAP_POIS || []) { const [x, y] = P(s.x, s.z); g.fillText(s.t, x, y + 5); }
  for (const s of window.GUN_SHOPS || []) { const [x, y] = P(s.x, s.z); g.fillText('🔫', x, y + 5); }
  for (const T of window.DRIFT_TRACKS || []) { const [x, y] = P(...T.start); g.fillText('🏁', x, y + 5); }
  for (const c of window.MAP_JOBS || []) { const [x, y] = P(c.x, c.z); g.fillStyle = '#ffcc33'; g.font = 'bold 14px sans-serif'; g.fillText('$', x, y + 5); g.font = fs + 'px sans-serif'; }
  if (window.mapExtraMarks) { g.save(); try { mapExtraMarks(g, P, true, fs); } catch (e) {} g.restore(); g.textAlign = 'center'; g.font = fs + 'px sans-serif'; }   // Spedition (company.js)
  if (window.JOB_TGT) { const [x, y] = P(window.JOB_TGT.x, window.JOB_TGT.z); g.fillStyle = '#37c8ff'; g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x + 8, y); g.lineTo(x, y + 8); g.lineTo(x - 8, y); g.closePath(); g.fill(); }
  // Route + Ziel
  if (NAV.tgt) {
    if (NAV.route) {
      g.lineJoin = g.lineCap = 'round'; g.beginPath(); for (const [x, z] of NAV.route) g.lineTo(...P(x, z));
      g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 8; g.stroke(); g.strokeStyle = '#37e07a'; g.lineWidth = 5; g.stroke();
    }
    const [x, y] = P(NAV.tgt.x, NAV.tgt.z); navPin(g, x, y, 1.2);
  }
  // Spieler
  const mine = world.players[myId];
  g.font = 'bold 13px system-ui,sans-serif';
  for (const id in world.players) {
    if (id === myId) continue;
    const p = world.players[id]; if (!p.alive) continue;
    const [x, y] = P(p.x, p.z), bot = String(id).startsWith('bot');
    const col = world.mode === 'tdm' && mine ? (p.team === mine.team ? '#4aa3ff' : '#ff3b30') : bot ? '#d8d8d8' : '#ff3b30';
    g.fillStyle = col; g.strokeStyle = '#000'; g.lineWidth = 2;
    g.beginPath(); g.arc(x, y, bot ? 4 : 6, 0, 7); g.fill(); g.stroke();
    if (!bot) { const nm = String(p.name || '?'); g.lineWidth = 3; g.strokeText(nm, x, y - 10); g.fillStyle = '#fff'; g.fillText(nm, x, y - 10); }
  }
  // ich: Pfeil in Blickrichtung
  const [px, pz] = navPos(), [mx, my] = P(px, pz), yaw = me.yaw;
  g.save(); g.translate(mx, my); g.rotate(-yaw);
  g.fillStyle = '#ffcc33'; g.strokeStyle = '#000'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(0, -11); g.lineTo(-8, 8); g.lineTo(0, 4); g.lineTo(8, 8); g.closePath(); g.fill(); g.stroke();
  g.restore();
  // Fadenkreuz in der Mitte (für den Controller)
  if (typeof padRecent === 'function' && padRecent()) { g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2 - 10, h / 2); g.lineTo(w / 2 + 10, h / 2); g.moveTo(w / 2, h / 2 - 10); g.lineTo(w / 2, h / 2 + 10); g.stroke(); }
  // Maßstab + Info
  const mPer = 100 / k, nice = [5, 10, 20, 50, 100, 200, 500, 1000, 2000].find(v => v >= mPer) || 5000, bl = nice * k;
  g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(w - bl - 22, h - 30, bl + 14, 22); g.fillStyle = '#fff'; g.fillRect(w - bl - 15, h - 15, bl, 3);
  g.font = 'bold 12px system-ui,sans-serif'; g.fillText(nice >= 1000 ? nice / 1000 + ' km' : nice + ' m', w - bl / 2 - 15, h - 18);
  if (BIGMAP.info) {
    const d = NAV.tgt ? Math.hypot(NAV.tgt.x - px, NAV.tgt.z - pz) : 0;
    BIGMAP.info.textContent = NAV.tgt ? `📍 Ziel: ${d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(2) + ' km'} Luftlinie · ${NAV.hint}` : (TOUCH ? 'Tippe auf die Karte, um ein Ziel zu setzen' : 'Klicke auf die Karte, um ein Ziel zu setzen');
  }
}
$('radar').style.pointerEvents = 'auto'; $('radar').style.cursor = 'pointer';
$('radar').addEventListener('pointerdown', e => { e.stopPropagation(); setRadarSize(RADAR.size + 1); });   // antippen: Minikarte größer (3 Stufen, dann wieder klein)

/* ---------- Trefferrichtung, Killserien, Endbildschirm, Inventar ---------- */
function showDamageDir(ax, az) {
  const dx = ax - me.pos.x, dz = az - me.pos.z;
  const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
  const ang = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz) * 180 / Math.PI;
  const el = document.createElement('div'); el.className = 'dmgArc'; el.style.transform = `rotate(${ang}deg)`;
  $('dmgDir').appendChild(el);
  setTimeout(() => el.classList.add('fade'), 50); setTimeout(() => el.remove(), 1300);
}
function showStreak(text, sub) {
  const el = $('streakMsg'); el.innerHTML = `${text}${sub ? `<small>${sub}</small>` : ''}`;
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
}
function showEndScreen(m) {
  $('endName').textContent = '🏆 ' + m.name;
  $('endTop').innerHTML = (m.top || []).map((p, i) => `<div><b>${i + 1}.</b> ${esc(p.n)} <span>${p.k} Elim. · ${p.d} Tode</span></div>`).join('');
  $('endScreen').classList.remove('hidden');
}
function renderInventory() {
  const bar = (label, v) => `<div class="stat"><span>${label}</span><em><i style="width:${Math.round(Math.min(1, v) * 100)}%"></i></em></div>`;
  let html = '';
  WEAPONS.forEach((w, i) => {
    const inGame = running && me.owned[i], bought = i >= BASE_WEAPONS && shopState.bought.includes(i);
    const where = i < BASE_WEAPONS ? (i === START_WEAPON ? 'Startwaffe' : 'Auf der Karte finden') : bought ? (shopState.equip === i ? 'Gekauft · ausgerüstet' : 'Gekauft') : `Im Laden: ${fmt(w.price)} Coins`;
    const key = i < BASE_WEAPONS ? i + 1 : 5;
    html += `<div class="invItem ${inGame ? 'have' : ''} ${running && me.weapon === i ? 'cur' : ''}" data-w="${i}">
      <div class="invKey">${key}</div><div class="info"><div class="nm">${w.name} ${inGame ? '<span class="tag">dabei</span>' : ''}</div>
      <div class="ds">${where}${inGame ? ` · Munition ${me.ammo[i]}/${w.mag}` : ''}</div>
      ${bar('Schaden', w.dmg * w.pellets / 60)}${bar('Feuerrate', 0.065 / w.rate)}${bar('Magazin', w.mag / 80)}</div></div>`;
  });
  html += `<div class="invItem have"><div class="invKey">G</div><div class="info"><div class="nm">Splittergranate</div><div class="ds">${running ? me.nades : MAX_NADES} von ${MAX_NADES} · explodiert nach 2,4 s, Schaden im Umkreis von 7 m</div></div></div>`;
  html += `<div class="invItem have"><div class="invKey">V</div><div class="info"><div class="nm">Kampfmesser</div><div class="ds">Immer dabei · 60 Schaden, Kopf 100</div></div></div>`;
  $('invList').innerHTML = html;
}
function toggleInventory(force) {
  const el = $('inv'), show = force !== undefined ? force : el.classList.contains('hidden');
  if (show) renderInventory();
  el.classList.toggle('hidden', !show);
}
$('invList').addEventListener('click', e => {
  const it = e.target.closest('[data-w]'); if (!it || !running) return;
  const i = +it.dataset.w; if (me.owned[i]) { switchWeapon(i); renderInventory(); }
});
$('invClose').onclick = () => toggleInventory(false);
$('btnInv1').onclick = () => toggleInventory(true); $('btnInv2').onclick = () => toggleInventory(true);
$('btnSet1').onclick = () => $('settings').classList.remove('hidden'); $('btnSet2').onclick = () => $('settings').classList.remove('hidden');
$('setClose').onclick = () => $('settings').classList.add('hidden');

/* ======================= Atmosphäre: Sonnenblendung, Staub, Feuer ======================= */
const glare = sprite(GLOW_TEX, 0xfff0d0, 140, true, 0.55); glare.material.fog = false; scene.add(glare);
const dust = (() => {
  const N = 260, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = rnd(-15, 15); pos[i * 3 + 1] = rnd(0, 8); pos[i * 3 + 2] = rnd(-15, 15); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ map: GLOW_TEX, size: 0.06, transparent: true, opacity: 0.45, depthWrite: false, color: 0xfff3dd, blending: THREE.AdditiveBlending }));
  p.frustumCulled = false; scene.add(p); return p;
})();
let fireT = 0;
function updateAtmosphere(dt) {
  glare.position.copy(camera.position).addScaledVector(SUN_DIR, 450);
  // Staubteilchen schweben um die Kamera
  const a = dust.geometry.attributes.position, c = camera.position;
  for (let i = 0; i < a.count; i++) {
    let x = a.getX(i) + Math.sin(performance.now() / 3000 + i) * 0.003, y = a.getY(i) + 0.004 * Math.sin(i), z = a.getZ(i) + 0.002;
    if (x - c.x > 15) x -= 30; if (x - c.x < -15) x += 30; if (z - c.z > 15) z -= 30; if (z - c.z < -15) z += 30;
    if (y > c.y + 6) y -= 9; if (y < c.y - 3) y += 9;
    a.setXYZ(i, x, y, z);
  }
  a.needsUpdate = true;
  dust.visible = !gfxLow() && gfx !== 'clean';
  // Brennender Bus auf der Hauptstraße + Schornstein des Schiffs
  fireT -= dt;
  if (fireT <= 0) {
    fireT = 0.07;
    const [fx, fz] = window.FIRE_POS || [38, -1], [sx, sy, sz] = window.SHIP_SMOKE || [92, 16, 34];
    if (camera.position.distanceTo(new THREE.Vector3(fx, 2, fz)) < 90) {
      const f = sprite(FIRE_TEX, 0xffffff, rnd(0.8, 1.4), true); f.position.set(fx + rnd(-3, 3), 3.0, fz + rnd(-0.6, 0.6));
      addFx(f, rnd(0.4, 0.7), { vel: new THREE.Vector3(rnd(-0.2, 0.2), rnd(1.5, 2.5), rnd(-0.2, 0.2)), grow: 0.4, fadeIn: 0.08 });
      if (Math.random() < 0.6) puff(new THREE.Vector3(fx + rnd(-2.5, 2.5), 3.6, fz + rnd(-0.4, 0.4)), 0x2b2724, rnd(1, 1.8), rnd(3, 4.5),
        new THREE.Vector3(rnd(0.3, 0.8), rnd(1.8, 2.6), rnd(-0.2, 0.2)), { opacity: 0.55, grow: 0.45, fadeIn: 0.4 });
    }
    if (Math.random() < 0.35) puff(new THREE.Vector3(sx, sy, sz), 0x6b6b6b, rnd(2, 3), 6, new THREE.Vector3(rnd(0.8, 1.4), rnd(1.5, 2.2), 0), { opacity: 0.5, grow: 0.3, fadeIn: 0.5 });
  }
}

/* ======================= Hauptschleife ======================= */
const SHADOW = { t: 0 };
// FPS-Anzeige oben rechts (2× pro Sekunde aktualisiert; grün ≥ 55, gelb ≥ 30, rot darunter)
const FPS = { n: 0, t0: performance.now(), on: true };
try { FPS.on = localStorage.getItem('kz_fps') !== '0'; } catch (e) {}
const fpsLabel = () => { $('btnFps').textContent = '📊 FPS-Anzeige: ' + (FPS.on ? 'AN' : 'AUS'); $('fpsBox').classList.toggle('off', !FPS.on); };
$('btnFps').onclick = () => { FPS.on = !FPS.on; try { localStorage.setItem('kz_fps', FPS.on ? '1' : '0'); } catch (e) {} fpsLabel(); };
fpsLabel();
// Flugzeug/Jet: Gas „bleibt“ (W/S stellen den Schubhebel, er bleibt stehen) oder „nur solange gedrückt“
const thrLabel = () => { $('btnThr').textContent = '✈️ Flugzeug-Gas: ' + (THR_HOLD.on ? 'bleibt stehen (W mehr, S weniger)' : 'nur solange gedrückt'); };
$('btnThr').onclick = () => { THR_HOLD.on = !THR_HOLD.on; try { localStorage.setItem('kz_thrhold', THR_HOLD.on ? '1' : '0'); } catch (e) {} thrLabel(); };
thrLabel();
function fpsTick(t) {
  FPS.n++;
  if (t - FPS.t0 < 500) return;
  const fps = Math.round(FPS.n * 1000 / (t - FPS.t0)); FPS.n = 0; FPS.t0 = t;
  if (!FPS.on) return;
  const el = $('fpsBox'); el.textContent = fps + ' FPS';
  el.classList.toggle('mid', fps < 55 && fps >= 30); el.classList.toggle('bad', fps < 30);
}
let last = performance.now();
camera.position.set(0, 18, 34); camera.lookAt(0, 0, 0);
function frame(t) {
  requestAnimationFrame(frame);
  if (window.KZ_FPSCAP && t - last < 1000 / KZ_FPSCAP - 2) return;   // FPS-Grenze (Grafikmenü; „Kartoffel“: 30)
  const dt =Math.min(0.05, (t - last) / 1000); last = t;
  const now = t / 1000;
  if (window.pollGamepad) pollGamepad(dt);   // Controller (gamepad.js)
  if (window.cullChunks) cullChunks(dt);     // große Karte: ferne Stücke ausblenden
  if (running && myId) {
    updateLocal(dt, now);
    netTick(now);
    updateAvatars(dt);
    updatePickups(now);
    updateHUD(dt);
    if (window.updateJobs) updateJobs(dt);   // Jobs (jobs.js)
  } else if (!running) {
    // Kamerafahrt im Menü: langsamer Flug über das Hafenviertel
    const a = now * 0.05;
    const hf = MAP_ID === 'hafen', wl = MAP_ID === 'welt', cx = hf ? -3 : wl ? 120 : 0, R = hf ? 58 : wl ? 150 : 75;
    camera.position.set(cx + Math.sin(a) * R, (hf ? 24 : 32) + Math.sin(now * 0.13) * 5, Math.cos(a) * R);
    camera.lookAt(cx + Math.sin(a + 1.2) * 13, hf ? 3 : 6, Math.cos(a + 1.2) * 13);
  }
  updateEffects(dt);
  updateVehicles(dt);
  if (window.egoCam) egoCam(dt);   // Ego-Ansicht: Kamera fest im Führerhaus (cockpit.js) – nach dem Bewegen der Fahrzeuge
  updateAtmosphere(dt);
  if (window.grassTick) grassTick(dt);       // stehendes Gras um den Spieler (grass.js) – nach dem Bewegen, damit es zur Kamera passt
  // Umgebungsgeräusche (Wind, Vögel, Stadtrauschen) sind aus – sie klangen wie ein ständiges Rauschen/Quietschen
  const sunMoved = followSun(camera.position.x, camera.position.z);
  // Grafik „Leistung“: Schatten nur ~10× pro Sekunde neu zeichnen (und sofort, wenn der Schattenbereich mitwandert)
  // („Klar & schnell“: nur ~4× pro Sekunde – Schatten bewegen sich kaum, spart viel Grafikleistung)
  if (gfx === 'perf' || gfx === 'clean') { SHADOW.t -= dt; if (sunMoved || SHADOW.t <= 0) { renderer.shadowMap.needsUpdate = true; SHADOW.t = gfx === 'clean' ? 0.25 : 0.1; } }
  if (window.waterNormal) { window.waterNormal.offset.x += dt * 0.004; window.waterNormal.offset.y += dt * 0.0025; }
  skyMesh.position.copy(camera.position);
  // Tiefen-Genauigkeit: im Flugzeug/Heli (Kamera hinter dem Fahrzeug) und im Menü die nahe Schnittebene je nach Höhe weiter weg
  // → Boden, Straßen und Markierungen flimmern aus der Luft nicht mehr streifig. Zu Fuß bleibt sie bei 5 cm (Waffe in der Hand).
  { const air = !running || (ride.v >= 0 && (ride.kind === 'plane' || ride.kind === 'heli'));
    const agl = camera.position.y - Math.max(0, hillH(camera.position.x, camera.position.z));
    const vd = running ? camera.position.distanceTo(ride.pos) : 99;   // Abstand zum eigenen Fahrzeug (darf nicht abgeschnitten werden)
    const nr = air ? (window.KZ_PLANE_EGO && KZ_PLANE_EGO.on ? 0.18 : Math.max(0.05, Math.min(3, agl * 0.04, vd * 0.3))) : 0.05;   // Cockpit-Ansicht: Brett ist nah
    if (Math.abs(nr - camera.near) > 0.004) { camera.near = nr; camera.updateProjectionMatrix(); } }
  if (window.postRender) postRender(); else renderer.render(scene, camera);   // Kino-Look (postfx.js)
  if (window.recFrame) recFrame();   // Videoaufnahme (record.js)
  fpsTick(t);
}
requestAnimationFrame(frame);

/* ======================= Neues Startmenü (Dez. 2026): Reiter, Spieler-Karte, Karten-Kacheln, Neuigkeiten ======================= */
(function () {
  const MAPS = {   // Kachel-Bild: Farbverlauf + Symbol
    tokio: ['Tokio', 'Große Stadt mit Hochstraße', '🗼', 'linear-gradient(160deg,#3a1d5c,#d2386c 60%,#ff9a3c)'],
    hafen: ['Hafenviertel', 'Klassisch, mit Simson-Crosspark', '⚓', 'linear-gradient(160deg,#0d2a44,#1f6f8b 55%,#c9a46a)'],
    welt: ['Welt', 'Riesig: Stadt, Dorf, Wald, Jobs', '🌍', 'linear-gradient(160deg,#0f3d2a,#2f8f4e 55%,#8fd0ff)'],
    kreppendorf: ['Kreppendorf', 'Echtes Dorf an der Zenn', '🏡', 'linear-gradient(160deg,#27401c,#6b9a3a 55%,#e8d58a)'],
    sonnenhof: ['Sonnenhof', 'Echtes Wohngebiet in Veitsbronn', '🏘️', 'linear-gradient(160deg,#4a2a14,#c0702a 55%,#ffd27a)'],
    veitsbronn: ['Veitsbronn', 'Groß: mit Langenzenn, Cadolzburg', '🗺️', 'linear-gradient(160deg,#16324a,#2f7f8b 55%,#cfe39a)'] };
  const sel = $('mapIn'), box = $('mapCards');
  if (sel && box) {
    for (const o of sel.options) {
      const m = MAPS[o.value] || [o.textContent, '', '🗺️', 'linear-gradient(160deg,#1a2230,#3a4a60)'];
      const c = document.createElement('div'); c.className = 'mapCard'; c.dataset.map = o.value; c.tabIndex = 0;
      c.innerHTML = `<div class="mcArt" style="background:${m[3]}">${m[2]}</div><div class="mcName">${m[0]}<small>${m[1]}</small></div>`;
      c.onclick = () => { if (sel.value === o.value) return; sel.value = o.value; sel.dispatchEvent(new Event('change')); mark(); };
      box.appendChild(c);
    }
    const mark = () => { for (const c of box.children) c.classList.toggle('on', c.dataset.map === sel.value); };
    mark(); sel.addEventListener('change', mark);
  }
  // Reiter: „Spielen“ schließt alle Fenster, Werkstatt öffnet die Waffen-Werkstatt
  const tabs = document.querySelectorAll('#menuTabs .mTab');
  for (const t of tabs) t.addEventListener('click', () => { for (const x of tabs) x.classList.toggle('on', x === t); });
  $('tabPlay').onclick = () => { for (const id of ['shop', 'settings', 'inv', 'boerse', 'attach']) { const e = $(id); if (e) e.classList.add('hidden'); } $('menuNews').classList.add('closed'); };
  $('btnWerk1').onclick = () => { if (window.openAttach) openAttach(); else if (typeof openShop === 'function') openShop(); };
  // nach dem Schließen eines Fensters wieder „Spielen“ markieren
  new MutationObserver(() => {
    const open = ['shop', 'settings', 'inv', 'boerse', 'attach'].some(id => $(id) && !$(id).classList.contains('hidden'));
    if (!open) for (const x of tabs) x.classList.toggle('on', x.id === 'tabPlay');
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
  // Neuigkeiten-Schublade und Steuerungs-Hilfe
  $('btnNews').onclick = () => $('menuNews').classList.toggle('closed');
  $('newsClose').onclick = () => $('menuNews').classList.add('closed');
  $('btnHelp').onclick = () => $('menuHelp').classList.toggle('hidden');
  if (window.LANG === 'en') $('btnNews').classList.add('hidden');   // Neuigkeiten gibt es nur auf Deutsch
  // Spieler-Karte: Name, Level (Erfahrung = verdiente Coins), Coins
  const nameIn = $('nameIn');
  const upName = () => { const n = (nameIn.value || '').trim() || 'Spieler'; $('pcName').textContent = n; $('pcAva').textContent = n[0].toUpperCase(); };
  nameIn.addEventListener('input', upName); setTimeout(upName, 0);
  let last = null;
  const upLv = () => {
    const c = parseInt(String($('menuCoins').textContent).replace(/\D/g, ''), 10) || 0;
    let xp = 0; try { xp = +localStorage.getItem('kz_xp') || 0; } catch (e) {}
    if (last !== null && c > last) { xp += c - last; try { localStorage.setItem('kz_xp', String(xp)); } catch (e) {} }
    last = c;
    const lv = Math.floor(Math.sqrt(xp / 250)) + 1, a = 250 * (lv - 1) ** 2, b = 250 * lv ** 2;
    $('pcLevel').textContent = lv; $('pcXp').style.width = Math.round((xp - a) / (b - a) * 100) + '%';
  };
  new MutationObserver(upLv).observe($('menuCoins'), { childList: true, characterData: true, subtree: true }); upLv();
})();
