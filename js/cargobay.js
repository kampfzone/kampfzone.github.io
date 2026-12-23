'use strict';
/* ======================= Laderaum im Militärtransporter (p4) =======================
   Taste O (Aktion „ramp“): Heckklappe auf/zu. Offen = man fährt oder läuft selbst über die Rampe hinein (cargoGH hebt den Boden an).
   Klappe zu = alle Fahrzeuge drin werden festgezurrt und fliegen mit. Klappe auf = wieder losgemacht, herausfahren.
   Der Host entscheidet (hostHandle „ramp“) und schickt allen den Zustand („cg“); die Lage der Ladung rechnet jeder aus der Lage des Flugzeugs.
   Maße passen zum Modell in planemodels.js (transporter): vorne = +x, Klappenscharnier bei x = -7. */
(function () {
  if (typeof vehicles === 'undefined') return;
  const FLOOR = 1.17, HINGE = -7, REAR = -6.95, FRONT = 8.4, TIP = -13.4, HALF = 2.15, A_OPEN = 0.17, A_SHUT = -0.395, GAP = 0.12;
  const PL = vehicles.filter(v => v.ctype === 'p4' && v.mesh.ramp);
  if (!PL.length) return;
  for (const p of PL) { p.rampO = 0; p.rampA = 0; p.cargoL = []; }
  // Platzbedarf: [nach hinten, nach vorne, halbe Breite] – null = passt nicht hinein
  const size = v => v.ctype === 'gustav' || v.kind === 'plane' || v.kind === 'heli' ? null
    : v.kind === 'tank' ? [3.6, 5.9, 1.9] : v.ctype === 'truck' ? [4.35, 3.15, 1.35] : v.ctype === 'f1' ? [2.65, 3.3, 1.09] : v.kind === 'car' ? [2.45, 2.5, 1.08] : [1, 1, 0.35];
  const nameOf = v => v.ctype === 'truck' ? 'LKW' : VK[v.kind].name;
  const at = p => p.i === ride.v ? { x: ride.pos.x, y: ride.pos.y, z: ride.pos.z, yaw: ride.yaw } : p;
  const loc = (o, x, z) => { const c = Math.cos(o.yaw), s = Math.sin(o.yaw), dx = x - o.x, dz = z - o.z; return [dx * c - dz * s, dx * s + dz * c]; };
  const wor = (o, lx, lz) => { const c = Math.cos(o.yaw), s = Math.sin(o.yaw); return [o.x + lx * c + lz * s, o.z - lx * s + lz * c]; };
  const surf = lx => lx > HINGE ? FLOOR : FLOOR + (lx - HINGE) * FLOOR / (HINGE - TIP);

  /* ---------- begehbarer Boden (von groundH in map.js gefragt) ---------- */
  let OPEN = [], base = false;
  window.cargoGH = function (x, z, y) {
    if (!OPEN.length || base) return undefined;
    for (const p of OPEN) {
      if (Math.abs(x - p.x) > 16 || Math.abs(z - p.z) > 16) continue;
      const [lx, lz] = loc(p, x, z);
      if (lx < TIP || lx > FRONT + 0.2 || Math.abs(lz) > HALF) continue;
      let h = p.y + surf(lx);
      if (lx < TIP + 2.4) { base = true; const g = groundH(x, z, y); base = false; const t = (lx - TIP) / 2.4; h = g + (Math.max(g, h) - g) * t; }   // Rampenspitze geht ohne Stufe in den Boden über
      if (y > h - 0.55 && y < h + 4.5) return h;   // tiefer = unter dem Rumpf (dort gilt der normale Boden)
    }
    return undefined;
  };

  /* ---------- Host ---------- */
  function inBay(p) {   // Fahrzeuge auf Rampe oder im Laderaum
    const o = at(p), out = [];
    for (const v of vehicles) {
      if (v === p || v.dead || v.wreck || v.cargo) continue;
      const q = at(v); if (Math.abs(q.x - o.x) > 16 || Math.abs(q.z - o.z) > 16) continue;
      const [lx, lz] = loc(o, q.x, q.z);
      if (lx > TIP + 0.8 && lx < FRONT + 1 && Math.abs(lz) < HALF + 0.3 && q.y > o.y + 0.08 && q.y < o.y + 2.5 && size(v)) out.push({ v, lx, r: Math.cos(q.yaw - o.yaw) >= 0 ? 0 : 1 });
    }
    return out.sort((a, b) => b.lx - a.lx);
  }
  function pack(list) {   // von vorne nach hinten einreihen; so weit hinten lassen wie möglich, nötigenfalls nach vorne rücken
    let lim = FRONT; const ok = [], bad = [];
    const need = e => { const s = size(e.v); return e.r ? [s[1], s[0]] : [s[0], s[1]]; };
    for (const e of list) { const [b, f] = need(e); if (lim - f - b < REAR) { bad.push(e); continue; } e.x = lim - f; lim = e.x - b - GAP; ok.push(e); }
    return { ok, bad };
  }
  const state = p => ({ t: 'cg', v: p.i, o: p.rampO, c: p.cargoL });
  window.cargoHost = function (from, m) {
    const p = vehicles[m.v], P = H.players[from]; if (!p || !PL.includes(p) || !P || p.dead) return;
    if (p.d ? p.d !== from : Math.hypot(P.x - p.x, P.z - p.z) > 24) return sendTo(from, { t: 'cg', no: p.d ? 'Das macht der Pilot' : 'Zu weit weg vom Transporter' });
    if (m.o) {
      if (p.y - groundH(p.x, p.z, p.y) > 0.5) return sendTo(from, { t: 'cg', no: 'Klappe geht nur am Boden auf' });
      if (!p.d) p.y = groundH(p.x, p.z, p.y);   // geparkt: Räder genau auf den Boden
      return broadcast({ t: 'cg', v: p.i, o: 1, c: [] });
    }
    if (!p.rampO) return;
    const list = inBay(p), busy = list.find(e => e.v.d);
    if (busy && !m.f) return sendTo(from, { t: 'cg', no: 'Im Laderaum sitzt noch jemand in einem Fahrzeug – erst aussteigen' });
    const { ok, bad } = pack(list.filter(e => !e.v.d));
    if (bad.length && !m.f) return sendTo(from, { t: 'cg', no: `Laderaum zu voll: ${nameOf(bad[bad.length - 1].v)} passt nicht mehr hinein` });
    for (const e of bad) e.v.y = groundH(e.v.x, e.v.z, p.y + 0.1);   // losgerollt mit offener Klappe: was nicht passt, bleibt stehen
    broadcast({ t: 'cg', v: p.i, o: 0, c: ok.map(e => [e.v.i, +e.x.toFixed(2), e.r]) });
  };
  let resend = 0;
  function hostTick(now) {
    for (const p of PL) {
      if (p.dead && (p.rampO || p.cargoL.length)) broadcast({ t: 'cg', v: p.i, o: 0, c: [], g: 1 });   // Transporter zerstört: Ladung bleibt liegen
      else if (p.cargoL.some(c => vehicles[c[0]].dead)) broadcast({ t: 'cg', v: p.i, o: p.rampO, c: p.cargoL.filter(c => !vehicles[c[0]].dead) });
    }
    if (now - resend > 4000) { resend = now; for (const p of PL) if (p.rampO || p.cargoL.length) broadcast(state(p)); }   // für später Beigetretene
  }

  /* ---------- alle: Zustand übernehmen ---------- */
  window.cargoRecv = function (m) {
    if (m.no) { showMsg('📦 ' + m.no); return; }
    const p = vehicles[m.v]; if (!p || !p.mesh.ramp) return;
    const was = p.rampO, had = p.cargoL.length, keep = new Set(m.c.map(c => c[0]));
    for (const c of p.cargoL) { const v = vehicles[c[0]]; if (keep.has(c[0])) continue; place(p, v, c); v.cargo = undefined; v.lean = 0; if (m.g) v.y = groundH(v.x, v.z, v.y); }
    p.rampO = m.o ? 1 : 0; p.cargoL = m.c;
    for (const c of m.c) vehicles[c[0]].cargo = p;
    if (was !== p.rampO) {
      const near = Math.hypot(me.pos.x - p.x, me.pos.z - p.z) < 30;
      if (near && window.sndThud) sndThud(0.3);
      if (near) showMsg(p.rampO ? (had ? '📦 Klappe geht auf – Ladung ist los, rausfahren!' : '📦 Klappe geht auf – über die Rampe hineinfahren') : m.c.length ? `📦 Festgezurrt: ${m.c.map(c => nameOf(vehicles[c[0]])).join(', ')} – bereit zum Abflug` : '📦 Klappe geht zu (leer)');
    }
  };
  function place(p, v, c) {
    const o = at(p), [x, z] = wor(o, c[1], 0);
    v.x = x; v.z = z; v.y = o.y + FLOOR; v.yaw = o.yaw + (c[2] ? Math.PI : 0);
  }

  /* ---------- Taste / Knopf ---------- */
  const isP4 = () => ride.v >= 0 && PL.includes(vehicles[ride.v]);
  function target() {
    if (isP4()) return vehicles[ride.v];
    if (seat.v >= 0) return null;
    const q = ride.v >= 0 ? ride.pos : me.pos; let b = null, bd = 18;
    if (ride.v >= 0 && !size(vehicles[ride.v])) return null;
    for (const p of PL) { if (p.wreck) continue; const d = Math.hypot(p.x - q.x, p.z - q.z); if (d < bd && Math.abs(p.y - q.y) < 3) { bd = d; b = p; } }
    return b;
  }
  const still = () => !isP4() || (ride.onGround && (ride.planeV || 0) < 1);
  window.cargoPress = function () {
    if (!me.alive) return;
    const p = target(); if (!p) { showMsg('📦 Heckklappe: geh zum Militärtransporter'); return; }
    if (!still()) { showMsg('📦 Erst landen und ganz anhalten'); return; }
    const o = p.rampO ? 0 : 1;
    if (!o) {
      const TR = window.KZ_TRUCK && KZ_TRUCK.TR;
      if (TR && TR.mesh && TR.att >= 0 && inBay(p).some(e => e.v.i === TR.att)) { showMsg('📦 Der Auflieger passt nicht hinein – erst abkuppeln'); return; }
      if (ride.v >= 0 && !isP4() && inBay(p).some(e => e.v.i === ride.v)) { exitRide(true); setTimeout(() => net.send({ t: 'ramp', v: p.i, o }), 200); return; }   // sitzt noch drin: aussteigen, dann zu
    }
    net.send({ t: 'ramp', v: p.i, o });
  };
  const btn = document.createElement('button'); btn.id = 'rampBtn'; btn.type = 'button';
  btn.style.cssText = 'position:fixed;left:50%;bottom:172px;width:auto;transform:translateX(-50%);z-index:7;display:none;padding:9px 16px;border-radius:10px;border:1px solid #ffcc33;background:rgba(8,14,20,.82);color:#fff;font:600 14px/1.3 system-ui,Arial;pointer-events:auto;max-width:80vw';
  btn.onclick = e => { e.preventDefault(); btn.blur(); cargoPress(); }; document.body.appendChild(btn);
  let hudT = 0, txt = '';
  function hud(now) {
    if (now - hudT < 200) return; hudT = now;
    const p = running && me.alive ? target() : null;
    let t = '';
    if (p && still() && (!p.d || p.d === myId)) {
      const load = p.cargoL.map(c => nameOf(vehicles[c[0]])).join(', ');
      t = `📦 ${TOUCH ? '' : kbK('ramp') + ' = '}Heckklappe ${p.rampO ? 'schließen und Ladung festzurren' : 'öffnen'}${load ? ' · geladen: ' + load : ''}`;
    }
    if (t !== txt) { txt = t; btn.textContent = t; btn.style.display = t ? 'block' : 'none'; }
  }

  /* ---------- pro Bild ---------- */
  const Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3();
  let inside = null, autoT = 0;
  function walls() {   // drinnen: Seitenwände und Stirnwand halten auf
    const own = ride.v >= 0 ? vehicles[ride.v] : null, sz = own ? size(own) : [0.3, 0.3, 0.35];
    if (!sz || seat.v >= 0) { inside = null; return; }
    const q = own ? ride.pos : me.pos;
    if (inside && OPEN.includes(inside)) {
      const [lx, lz] = loc(inside, q.x, q.z), rev = own && Math.cos(ride.yaw - inside.yaw) < 0, f = rev ? sz[0] : sz[1], w = Math.max(0.15, HALF - 0.05 - sz[2]);
      if (lx > HINGE && lx < FRONT + 3 && Math.abs(lz) < HALF + 2 && q.y > inside.y + 0.3 && q.y < inside.y + 4) {
        const nx = Math.min(lx, FRONT - f), nz = Math.max(-w, Math.min(w, lz));
        if (nx !== lx || nz !== lz) { const [x, z] = wor(inside, nx, nz); q.x = x; q.z = z; if (nx !== lx) { if (own) { ride.speed = 0; ride.cvx = 0; ride.cvz = 0; } else { me.vel.x *= 0.2; me.vel.z *= 0.2; } } if (own) { own.x = x; own.z = z; } }
      }
    }
    inside = OPEN.find(p => { const [lx, lz] = loc(p, q.x, q.z); return lx > HINGE - 1.5 && lx < FRONT + 1 && Math.abs(lz) < HALF + 0.3 && q.y > p.y + 0.6 && q.y < p.y + 4; }) || null;
  }
  const prev = window.updateVehicles;
  window.updateVehicles = function (dt) {
    const now = performance.now();
    if (running) {
      if (isHost) hostTick(now);
      const own = isP4() ? vehicles[ride.v] : null;
      if (own && own.rampO && (ride.planeV || 0) > 1.5 && now - autoT > 1000) { autoT = now; net.send({ t: 'ramp', v: own.i, o: 0, f: 1 }); }   // losgerollt: Klappe schließt von selbst
      walls();
    }
    for (const p of PL) for (const c of p.cargoL) place(p, vehicles[c[0]], c);
    prev(dt);
    OPEN = [];
    for (const p of PL) {
      const r = p.mesh.root, a0 = p.rampA;
      p.rampA += Math.max(-dt / 2, Math.min(dt / 2, p.rampO - p.rampA));   // 2 Sekunden
      if (p.rampA !== a0) r.userData.still = 0;
      const e = p.rampA * p.rampA * (3 - 2 * p.rampA); p.mesh.ramp.rotation.z = A_SHUT + (A_OPEN - A_SHUT) * e;
      if (p.rampO && p.rampA > 0.95 && !p.wreck) OPEN.push(p);
      const ego = p.i === ride.v && window.KZ_PLANE_EGO && KZ_PLANE_EGO.on;
      for (const c of p.cargoL) {   // Ladung neigt sich genau mit dem Flugzeug
        const v = vehicles[c[0]], m = v.mesh.root;
        m.quaternion.copy(r.quaternion).multiply(Q.setFromAxisAngle(UP, c[2] ? Math.PI : 0));
        m.position.copy(V.set(c[1], FLOOR, 0).applyQuaternion(r.quaternion)).add(r.position);
        m.visible = r.visible && !ego; m.userData.still = 0; v.rx = v.x; v.rz = v.z; v.ry = v.y;
      }
    }
    hud(now);
  };
  window.KZ_CARGO = { PL, inBay, pack, loc, wor, get open() { return OPEN; } };
})();
