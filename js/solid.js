'use strict';
/* ======================= Feste Fahrzeuge =======================
   Niemand läuft oder fährt mehr durch Fahrzeuge: gedrehte Kästen um jedes Fahrzeug, geprüft nach jedem moveBody (map.js).
   Laufen: man rutscht an der Karosserie entlang und kann aufs Dach springen. Fahren: Anprall bremst (wie an einer Wand), Streifen rutscht.
   Kasten: [hinten, vorne, halbe Breite, Unterkante, Oberkante] in Fahrzeug-Richtung (vorne = +x). */
(function () {
  if (typeof vehicles === 'undefined' || typeof moveBody !== 'function') return;
  const CAR = [[-2.35, 2.35, 0.95, 0, 1.4]];
  const BOX = {
    car: CAR, f1: [[-2.6, 3.2, 0.95, 0, 1]], truck: [[-4.2, 3.05, 1.3, 0, 3.6]], moped: [[-0.95, 0.9, 0.28, 0, 1.05]],
    tank: [[-3.45, 3.65, 1.85, 0, 2.5]], gustav: [[-10, 10, 2.6, 0, 6]],
    heli: [[-2.1, 2.45, 1.15, 0, 2.9], [-6.2, -2.1, 0.35, 1.5, 3.2]],
    plane: [[-5.2, 3.3, 0.7, 0, 2.6]], jet: [[-7.5, 7.8, 1.3, 0, 3]], p2: [[-14.5, 13.7, 1.9, 0, 6]], p4: [[-7, 13.4, 2.4, 0, 6.5]],
  };
  const boxOf = v => BOX[v.ctype] || BOX[v.kind] || CAR;
  const TRAILER = [[-13, 1.2, 1.25, 0, 3.9]];
  const HALF = 2.35;   // Laderaum des Transporters (cargobay.js)

  /* ---------- Hindernisse in der Nähe: ruft fn(x, z, yaw, Kasten, y, vx, vz, Fahrzeug) ---------- */
  function each(x, z, R, skip, police, fn) {
    for (const v of vehicles) {
      if (v === skip || v.cargo || v.dead && !v.wreck || v.kind === 'moped' && v.wreck) continue;
      const own = v.i === ride.v, X = own ? ride.pos.x : v.x, Z = own ? ride.pos.z : v.z, L = v.kind === 'plane' || v.ctype === 'gustav' ? 16 : 7;
      if (Math.abs(X - x) > L + R || Math.abs(Z - z) > L + R) continue;
      const y = own ? ride.pos.y : v.y, yaw = own ? ride.yaw : v.yaw;
      for (const b of boxOf(v)) fn(X, Z, yaw, b, y, own ? ride.vel.x : v.d ? v.solVx || 0 : 0, own ? ride.vel.z : v.d ? v.solVz || 0 : 0, v);
    }
    const TR = window.KZ_TRUCK && KZ_TRUCK.TR;
    if (TR && TR.mesh && Math.abs(TR.x - x) < 16 + R && Math.abs(TR.z - z) < 16 + R && !(skip && skip.ctype === 'truck')) fn(TR.x, TR.z, TR.yaw, TRAILER[0], TR.mesh.root.position.y, 0, 0, null);
    const ch = police && window.robChase && robChase();
    if (ch) for (const c of ch.cars) {
      if (Math.abs(c.x - x) > 7 + R || Math.abs(c.z - z) > 7 + R || (!skip && c.sp > 4)) continue;   // zu Fuß: fahrende Streifenwagen rammen (robbery.js)
      fn(c.x, c.z, c.yaw, CAR[0], c.v.root.position.y, Math.cos(c.yaw) * c.sp, -Math.sin(c.yaw) * c.sp, null);
    }
  }
  /* ---------- Überlappung → [nx, nz, Tiefe] (Richtung: vom Hindernis weg) oder null ---------- */
  function round(px, pz, r, x, z, yaw, b) {
    const c = Math.cos(yaw), s = Math.sin(yaw), dx = px - x, dz = pz - z, lx = dx * c - dz * s, lz = dx * s + dz * c;
    const pf = b[1] + r - lx, pb = lx - b[0] + r, pr = b[2] + r - lz, pl = lz + b[2] + r;
    if (pf <= 0 || pb <= 0 || pr <= 0 || pl <= 0) return null;
    const m = Math.min(pf, pb, pr, pl);
    return m === pf ? [c, -s, m] : m === pb ? [-c, s, m] : m === pr ? [s, c, m] : [-s, -c, m];
  }
  function boxes2(ax, az, ayaw, a, x, z, yaw, b) {
    const c1 = Math.cos(ayaw), s1 = Math.sin(ayaw), c2 = Math.cos(yaw), s2 = Math.sin(yaw);
    const am = (a[0] + a[1]) / 2, ah = (a[1] - a[0]) / 2, bm = (b[0] + b[1]) / 2, bh = (b[1] - b[0]) / 2;
    const dx = ax + c1 * am - x - c2 * bm, dz = az - s1 * am - z + s2 * bm; let best = null;
    for (const [nx, nz] of [[c1, -s1], [s1, c1], [c2, -s2], [s2, c2]]) {
      const ra = ah * Math.abs(nx * c1 - nz * s1) + a[2] * Math.abs(nx * s1 + nz * c1), rb = bh * Math.abs(nx * c2 - nz * s2) + b[2] * Math.abs(nx * s2 + nz * c2);
      const d = dx * nx + dz * nz, p = ra + rb - Math.abs(d); if (p <= 0) return null;
      if (!best || p < best[2]) best = d < 0 ? [-nx, -nz, p] : [nx, nz, p];
    }
    return best;
  }
  // offene Heckklappe: auf der Rampe und im Laderaum gilt der Kasten des Transporters nicht
  const inBay = (v, px, pz) => { if (!v || !v.rampO) return false; const c = Math.cos(v.yaw), s = Math.sin(v.yaw), dx = px - v.x, dz = pz - v.z; return Math.abs(dx * s + dz * c) < HALF && dx * c - dz * s < 9; };

  /* ---------- moveBody: danach aus Fahrzeugen herausschieben ---------- */
  const base = moveBody, list = [];
  function shift(e, dx, dz) {   // über die normale Bewegung, damit niemand in eine Wand geschoben wird
    const g = e.onGround, vy = e.vel.y, bl = e.blocked; base(e, dx, 0, dz); e.onGround = g || e.onGround; e.vel.y = vy; e.blocked = bl;
  }
  window.moveBody = moveBody = function (e, dx, dy, dz) {
    const x0 = e.pos.x, y0 = e.pos.y, z0 = e.pos.z, isRide = e === ride;
    base(e, dx, dy, dz);
    const self = isRide ? vehicles[ride.v] : null; if (isRide && !self) return;
    const boxS = self ? boxOf(self)[0] : null, r = self ? 0 : e.r || PR, h = self ? boxS[4] : e.h || PH, far = self ? Math.max(-boxS[0], boxS[1]) + 1 : 1;
    const step = Math.hypot(e.pos.x - x0, e.pos.z - z0);
    list.length = 0;
    each(e.pos.x, e.pos.z, far + step, self, true, (...o) => list.push(o));
    if (!list.length) return;
    const flying = self && (self.kind === 'plane' || self.kind === 'heli');
    const test = (o, px, pz) => self ? boxes2(px, pz, ride.yaw, boxS, o[0], o[1], o[2], o[3]) : round(px, pz, r, o[0], o[1], o[2], o[3]);
    // schnell unterwegs: den Weg in Stücken prüfen, damit nichts übersprungen wird
    if (step > 0.5) {
      const n = Math.ceil(step / 0.5), x1 = e.pos.x, z1 = e.pos.z;
      out: for (let i = 1; i < n; i++) { const px = x0 + (x1 - x0) * i / n, pz = z0 + (z1 - z0) * i / n;
        for (const o of list) { if (e.pos.y > o[4] + o[3][4] - 0.05 || e.pos.y + h < o[4] + o[3][3] || inBay(o[7], px, pz)) continue; if (test(o, px, pz) && !test(o, x0, z0)) { e.pos.x = px; e.pos.z = pz; break out; } } }
    }
    for (let k = 0; k < 2; k++) for (const o of list) {
      const [, , , b, y, vx, vz, v] = o, top = y + b[4];
      if (e.pos.y >= top - 0.001 || e.pos.y + h < y + b[3] + 0.05 || inBay(v, e.pos.x, e.pos.z)) continue;
      const m = test(o, e.pos.x, e.pos.z); if (!m) continue;
      if (!flying && e.vel.y <= 0 && y0 >= top - (self ? 0.35 : 0.2)) { e.pos.y = top; e.vel.y = 0; e.onGround = true; continue; }   // von oben: auf dem Dach stehen
      if (!self) {
        if (v && v.d && Math.hypot(vx, vz) > 4) continue;   // fahrendes Fahrzeug: der Fahrer überfährt dich (vehicles.js)
        const q = Math.min(m[2] + 0.002, step + 0.15); shift(e, m[0] * q, m[1] * q); e.blocked = true; continue;
      }
      const into = -(ride.vel.x * m[0] + ride.vel.z * m[1]), rel = into + vx * m[0] + vz * m[1];   // Tempo ins Hindernis hinein (eigenes / gegenüber dem anderen)
      const q = Math.min(m[2] + 0.002, step + 0.2); shift(e, m[0] * q, m[1] * q);
      if (into > 0.05 && rel > 0) {
        if (Math.min(into, rel) > 3 || (self.kind === 'plane' && into > 1)) e.blocked = true;   // Anprall: Krach und Bremsen macht updateRide
        const cut = Math.min(into, rel);
        ride.vel.x += m[0] * cut; ride.vel.z += m[1] * cut;
        if (self.kind === 'car') { ride.cvx = (ride.cvx || 0) + m[0] * cut; ride.cvz = (ride.cvz || 0) + m[1] * cut; }
        ride.speed += cut * (m[0] * Math.cos(ride.yaw) - m[1] * Math.sin(ride.yaw));
      }
    }
  };

  /* ---------- Tempo fremder Fahrzeuge (für Anprall / Überfahren) ---------- */
  const up = window.updateVehicles;
  window.updateVehicles = function (dt) {
    for (const v of vehicles) {
      if (!v.d || v.i === ride.v) { v.solT = 0; continue; }
      const t = performance.now();
      if (!v.solT) { v.solT = t; v.solX = v.x; v.solZ = v.z; v.solVx = v.solVz = 0; }
      else if (t - v.solT > 150) { const q = (t - v.solT) / 1000; v.solVx = (v.x - v.solX) / q; v.solVz = (v.z - v.solZ) / q; v.solT = t; v.solX = v.x; v.solZ = v.z; }
    }
    return up(dt);
  };

  /* ---------- Streifenwagen (robbery.js): aus Fahrzeugen herausschieben. Rückgabe: 0 frei · 1 anderes Fahrzeug · 2 dein Fahrzeug ---------- */
  window.KZ_SOLID = {
    push(c) {
      let hit = 0; const y = c.v.root.position.y;
      each(c.x, c.z, 4, null, false, (x, z, yaw, b, oy, vx, vz, v) => {
        if (y > oy + b[4] || y + 1.4 < oy + b[3]) return;
        const m = boxes2(c.x, c.z, c.yaw, CAR[0], x, z, yaw, b); if (!m) return;
        c.x += m[0] * m[2]; c.z += m[1] * m[2];
        if (v && v.i === ride.v) { hit = 2; return; }
        hit = Math.max(hit, 1);   // geparktes Fahrzeug im Weg: seitlich vorbei
        const sx = -m[1], sz = m[0], side = Math.sign((c.x - x) * sx + (c.z - z) * sz) || 1; c.x += sx * side * 0.12; c.z += sz * side * 0.12;
      });
      return hit;
    }, boxOf, each,
  };
})();
