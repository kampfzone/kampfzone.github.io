'use strict';
/* ======================= Flugnavi (Landehilfe) für Propellerflugzeuge =======================
   Wählt das Ziel-Flugfeld (Navi-Ziel auf der Karte → Luftfracht-Ziel → nächstes Flugfeld), sucht die passende Landerichtung,
   zeigt Kurs, Entfernung, Leitstrahl (links/rechts) und Gleitpfad (höher/tiefer), Soll-Höhe, Soll-Fahrt und Tipps.
   In der Welt: Anflug-Tore (Ringe) entlang des Gleitpfads, grün = gut, gelb/rot = daneben. Taste N wechselt das Flugfeld. */
(function () {
  if (typeof vehicles === 'undefined') return;
  const AF = window.AIRFIELDS || []; if (!AF.length) return;
  const SLOPE = Math.tan(4 * Math.PI / 180);   // 4°-Gleitpfad (etwas steiler als echt → kürzerer Anflug)
  const S = { on: false, pick: -1, fld: null, rw: null, vs: 0, py: null, tDraw: 0 };
  const isPlane = () => ride.v >= 0 && ride.kind === 'plane' && ride.ctype !== 'jet';
  const css = document.createElement('style');
  css.textContent = `#fnavi{position:fixed;right:12px;top:120px;width:300px;height:330px;z-index:6;pointer-events:none;display:none}
  body.kzPlaneEgo #fnavi{display:none!important}`;
  document.head.appendChild(css);
  const cv = document.createElement('canvas'); cv.id = 'fnavi'; cv.width = 600; cv.height = 660; document.body.appendChild(cv);
  const g = cv.getContext('2d');

  const gy = (x, z) => (typeof groundH === 'function' ? groundH(x, z, 9999) : 0);
  // Landerichtung: Schwelle T, Richtung d (über die Bahn), Bahnlänge L
  function runways(f) {
    const [ax, az] = f.a, [bx, bz] = f.b, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
    const th = Math.min(60, L * 0.12);   // Aufsetzpunkt etwas hinter der Schwelle
    return [
      { tx: ax + ux * th, tz: az + uz * th, dx: ux, dz: uz, L, ex: ax, ez: az },
      { tx: bx - ux * th, tz: bz - uz * th, dx: -ux, dz: -uz, L, ex: bx, ez: bz },
    ].map(r => (r.y = gy(r.tx, r.tz), r));
  }
  function chooseField() {
    const p = ride.pos;
    if (S.pick >= 0) return AF[S.pick % AF.length];
    let ref = null;
    if (window.NAV && NAV.tgt) ref = NAV.tgt;
    else if (window.KZ_AIR && KZ_AIR.job) { const id = KZ_AIR.job.phase === 'load' ? KZ_AIR.job.a : KZ_AIR.job.b, f = AF.find(q => q.id === id); if (f) return f; }
    const near = (x, z) => { let b = null, bd = 1e9; for (const f of AF) { const d = Math.hypot((f.a[0] + f.b[0]) / 2 - x, (f.a[1] + f.b[1]) / 2 - z); if (d < bd) { bd = d; b = f; } } return [b, bd]; };
    if (ref) { const rx = ref.x !== undefined ? ref.x : ref.load ? ref.load[0] : ref.a ? (ref.a[0] + ref.b[0]) / 2 : null, rz = ref.z !== undefined ? ref.z : ref.load ? ref.load[1] : ref.a ? (ref.a[1] + ref.b[1]) / 2 : null;
      if (rx !== null) { const [f, d] = near(rx, rz); if (f && d < 1500) return f; } }
    return near(p.x, p.z)[0];
  }
  // Hindernisse (Hügel, Häuser, Kartenrand) auf dem Gleitpfad zählen → Landerichtung mit freiem Anflug bevorzugen
  function obstacles(f) {
    if (f.obs) return f.obs;
    return f.obs = runways(f).map(r => {
      let n = 0;
      for (let d = 20; d <= 1200; d += 20) {
        const x = r.tx - r.dx * d, z = r.tz - r.dz * d; let h = gy(x, z);
        if (typeof nearBoxes === 'function') for (const b of nearBoxes(x, z, 6)) if (b.max.x > x - 4 && b.min.x < x + 4 && b.max.z > z - 4 && b.min.z < z + 4) h = Math.max(h, b.max.y);
        if (h > r.y + 2 + d * SLOPE) n += h > r.y + 140 && d < 500 ? 20 : 1;   // Kartenrand gleich vor der Bahn: von dort geht gar nichts
      }
      return n;
    });
  }
  function chooseRw(f) {
    const rws = runways(f), obs = obstacles(f), p = ride.pos, fx = Math.cos(ride.yaw), fz = -Math.sin(ride.yaw);
    // Bahn, deren Anflug-Startpunkt (2 km davor) näher liegt; bei Gleichstand die, die zur Flugrichtung passt
    let best = null, bs = 1e12;
    for (const [k, r] of rws.entries()) { const sx = r.tx - r.dx * 1800, sz = r.tz - r.dz * 1800; const sc = Math.hypot(p.x - sx, p.z - sz) - 300 * (fx * r.dx + fz * r.dz) + Math.min(20, obs[k]) * 1500; if (sc < bs) { bs = sc; best = r; } }
    return best;
  }

  /* ---------- Anflug-Tore (Ringe) ---------- */
  const RING_D = [1500, 1100, 750, 450, 220];
  const ringGeo = new THREE.TorusGeometry(14, 0.9, 6, 28);
  const rings = RING_D.map(() => { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x4cff6a, transparent: true, opacity: 0.75, fog: false })); m.visible = false; scene.add(m); return m; });
  // PAPI: 4 Lichter links neben dem Aufsetzpunkt – 2 weiß + 2 rot = richtiger Gleitpfad, mehr weiß = zu hoch, mehr rot = zu tief
  const papiGeo = new THREE.BoxGeometry(2.2, 1.2, 2.2);
  const papi = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(papiGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false })); m.visible = false; scene.add(m); return m; });
  const PAPI_T = [3.5, 3.83, 4.17, 4.5];   // Grad – außen nach innen
  function updPapi(r, f) {
    if (!r) { papi.forEach(m => m.visible = false); return; }
    const back = 4 / SLOPE, lx = r.dz, lz = -r.dx, off = (f.w || 26) / 2 + 10;
    papi.forEach((m, i) => { const o = off + (3 - i) * 9; m.position.set(r.tx + r.dx * back + lx * o, r.y + 0.8, r.tz + r.dz * back + lz * o); m.visible = true;
      const c = camera.position, h = Math.hypot(c.x - m.position.x, c.z - m.position.z), ang = Math.atan2(c.y - m.position.y, h) * 180 / Math.PI;
      m.material.color.setHex(ang > PAPI_T[i] ? 0xffffff : 0xff2020); m.scale.setScalar(Math.max(1, h / 350)); });
  }
  let ringKey = '';
  function placeRings(r) {
    const key = r ? r.tx + ',' + r.tz + ',' + r.dx : '';
    if (key === ringKey) return; ringKey = key;
    rings.forEach((m, i) => {
      if (!r) { m.visible = false; return; }
      const d = RING_D[i], x = r.tx - r.dx * d, z = r.tz - r.dz * d;
      m.position.set(x, r.y + 6 + d * SLOPE, z); m.rotation.set(0, Math.atan2(r.dx, r.dz), 0); m.visible = true;
    });
  }

  /* ---------- Zeichnen ---------- */
  const deg = a => ((Math.round(a * 180 / Math.PI) % 360) + 360) % 360;
  function draw(I) {
    const W = cv.width, H = cv.height; g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(4,10,20,0.9)'; g.strokeStyle = '#28baff'; g.lineWidth = 3;
    g.beginPath(); g.roundRect ? g.roundRect(2, 2, W - 4, H - 4, 18) : g.rect(2, 2, W - 4, H - 4); g.fill(); g.stroke();
    g.textAlign = 'left'; g.fillStyle = '#28baff'; g.font = 'bold 30px sans-serif'; g.fillText('✈ FLUGNAVI', 22, 44);
    g.fillStyle = '#9fb5ca'; g.font = '20px sans-serif'; g.textAlign = 'right'; g.fillText('N = anderes Flugfeld', W - 22, 42);
    g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = 'bold 25px sans-serif'; g.fillText(I.name, 22, 82);
    g.fillStyle = '#cfd6de'; g.font = '22px sans-serif';
    g.fillText(`Bahn ${String(Math.round(deg(I.rwHdg) / 10) || 36).padStart(2, '0')} · ${Math.round(I.L)} m`, 22, 112);
    g.textAlign = 'right'; g.fillText(I.dist > 1000 ? (I.dist / 1000).toFixed(1) + ' km' : Math.round(I.dist) + ' m', W - 22, 112);
    // Richtungspfeil zum Anflugpunkt
    const cx = 92, cy = 200, rr = 62;
    g.strokeStyle = '#25415d'; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, rr, 0, 7); g.stroke();
    g.save(); g.translate(cx, cy); g.rotate(I.turn); g.fillStyle = Math.abs(I.turn) < 0.12 ? '#65e6a8' : '#28baff';
    g.beginPath(); g.moveTo(0, -rr + 6); g.lineTo(22, -rr + 40); g.lineTo(8, -rr + 40); g.lineTo(8, rr - 14); g.lineTo(-8, rr - 14); g.lineTo(-8, -rr + 40); g.lineTo(-22, -rr + 40); g.closePath(); g.fill(); g.restore();
    g.textAlign = 'center'; g.fillStyle = '#cfd6de'; g.font = '20px sans-serif'; g.fillText('Kurs ' + String(deg(I.crs)).padStart(3, '0') + '°', cx, cy + rr + 28);
    // ILS: Leitstrahl + Gleitpfad
    const bx = 200, by = 140, bw = 230, bh = 140, mx = bx + bw / 2, my = by + bh / 2;
    g.fillStyle = '#071321'; g.fillRect(bx, by, bw, bh); g.strokeStyle = '#25415d'; g.lineWidth = 2; g.strokeRect(bx, by, bw, bh);
    g.fillStyle = '#56606c'; for (let k = -2; k <= 2; k++) { if (!k) continue; g.beginPath(); g.arc(mx + k * bw / 6, my, 4, 0, 7); g.fill(); g.beginPath(); g.arc(mx, my + k * bh / 6, 4, 0, 7); g.fill(); }
    g.strokeStyle = '#56606c'; g.beginPath(); g.moveTo(mx - 14, my); g.lineTo(mx + 14, my); g.moveTo(mx, my - 14); g.lineTo(mx, my + 14); g.stroke();
    if (I.ils) {
      const lx = mx + Math.max(-1, Math.min(1, -I.loc / 2.5)) * bw / 2 * 0.92, gyy = my + Math.max(-1, Math.min(1, -I.gs / 60)) * bh / 2 * 0.9;
      g.strokeStyle = Math.abs(I.loc) < 0.8 ? '#65e6a8' : '#62a8ff'; g.lineWidth = 5; g.beginPath(); g.moveTo(lx, by + 6); g.lineTo(lx, by + bh - 6); g.stroke();
      g.strokeStyle = Math.abs(I.gs) < 15 ? '#65e6a8' : '#62a8ff'; g.beginPath(); g.moveTo(bx + 6, gyy); g.lineTo(bx + bw - 6, gyy); g.stroke();
    } else { g.fillStyle = '#9fb5ca'; g.font = '19px sans-serif'; g.fillText('Leitstrahl ab 4 km', mx, my + 7); }
    g.fillStyle = '#9fb5ca'; g.font = '17px sans-serif'; g.fillText('Linie = wo die Bahn ist', mx, by + bh + 22);
    // Soll-Werte
    let y = 360; const row = (k, v, ok) => { g.textAlign = 'left'; g.fillStyle = '#9fb5ca'; g.font = '22px sans-serif'; g.fillText(k, 22, y); g.textAlign = 'right'; g.fillStyle = ok === undefined ? '#fff' : ok ? '#65e6a8' : '#28baff'; g.font = 'bold 23px sans-serif'; g.fillText(v, W - 22, y); y += 34; };
    row('Höhe über Bahn', Math.round(I.hRw) + ' m  (soll ' + Math.round(I.hSoll) + ')', Math.abs(I.hRw - I.hSoll) < Math.max(15, I.hSoll * 0.25));
    row('Fahrt', Math.round(I.kmh) + ' km/h  (soll ' + I.vSoll + ')', Math.abs(I.kmh - I.vSoll) < 25);
    row('Sinken', I.vs.toFixed(1) + ' m/s  (soll ' + I.vsSoll.toFixed(1) + ')', Math.abs(I.vs - I.vsSoll) < 1.6);
    // Tipp
    g.fillStyle = I.tipCol; g.fillRect(14, H - 140, W - 28, 124);
    g.fillStyle = '#0a0e14'; g.textAlign = 'center'; g.font = 'bold 27px sans-serif';
    const words = I.tip.split(' '); let line = '', lines = [];
    for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > W - 60) { lines.push(line); line = w; } else line = t; }
    lines.push(line); lines.slice(0, 3).forEach((l, i) => g.fillText(l, W / 2, H - 140 + 62 - (Math.min(3, lines.length) - 1) * 17 + i * 34));
  }

  addEventListener('keydown', e => {
    if (e.code !== 'KeyN' || !S.on || e.repeat) return;
    const tag = (document.activeElement && document.activeElement.tagName) || ''; if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const cur = AF.indexOf(S.fld); S.pick = (cur + 1) % AF.length; S.rw = null;
    if (typeof showMsg === 'function') showMsg('Flugnavi: ' + AF[S.pick].name);
  });

  function tick(dt) {
    if (!isPlane()) { if (S.on) { S.on = false; cv.style.display = 'none'; placeRings(null); updPapi(null); S.pick = -1; S.fld = null; } return; }
    if (!S.on) { S.on = true; cv.style.display = 'block'; S.py = ride.pos.y; S.vs = 0; }
    const p = ride.pos;
    S.vs += ((p.y - S.py) / Math.max(1e-3, dt) - S.vs) * Math.min(1, dt * 3); S.py = p.y;
    const f = chooseField(); if (f !== S.fld) { S.fld = f; S.rw = null; }
    const gnd = p.y - gy(p.x, p.z) < 0.6;
    // Landerichtung neu wählen, solange weit weg (sonst springt sie im Endanflug)
    if (!S.rw || (!gnd && Math.hypot(p.x - S.rw.tx, p.z - S.rw.tz) > 2600)) S.rw = chooseRw(f);
    const r = S.rw; placeRings(r);
    const rx = p.x - r.tx, rz = p.z - r.tz, along = -(rx * r.dx + rz * r.dz), cross = rx * -r.dz + rz * r.dx;   // along > 0: vor der Schwelle
    const BP = (window.BIGPLANE || {})[ride.ctype], stall = BP ? BP.P.stall : 24;
    const kmh = (ride.planeV || 0) * 3.6, vSoll = Math.round(stall * 1.3 * 3.6 / 5) * 5;
    const hRw = p.y - r.y, dist = Math.hypot(rx, rz);
    // Ziel für den Pfeil: im Anflugkorridor direkt zur Schwelle, sonst zu einem Punkt 1,8 km vor der Bahn
    const inCorr = along > 0 && along < 4500 && Math.abs(cross) < along * 0.35 + 60;
    let ax, az; if (inCorr) { const look = Math.max(120, along * 0.5); ax = r.tx - r.dx * (along - look); az = r.tz - r.dz * (along - look); ax += 0; } else { ax = r.tx - r.dx * 1800; az = r.tz - r.dz * 1800; }
    const fx = Math.cos(ride.yaw), fz = -Math.sin(ride.yaw);
    let turn = Math.atan2(ax - p.x, -(az - p.z)) - Math.atan2(fx, -fz); turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    const crs = Math.atan2(ax - p.x, -(az - p.z)), rwHdg = Math.atan2(r.dx, -r.dz);
    const ils = inCorr && along < 4000;
    const hSoll = inCorr ? Math.max(0, along * SLOPE + 4) : Math.max(120, Math.min(250, dist * SLOPE));
    const loc = Math.atan2(cross, Math.max(50, along)) * 180 / Math.PI;   // Grad neben dem Leitstrahl
    const gs = hRw - hSoll;
    const vsSoll = inCorr ? -(ride.planeV || 0) * SLOPE : 0;
    let tip, tipCol = '#28baff';
    const onRw = Math.abs(cross) < (f.w || 26) / 2 + 4 && along < 60 && along > -r.L;
    if (gnd && onRw && kmh > 15) { tip = kmh > 60 ? 'Gelandet! Gas weg, mit S bremsen' : 'Gut gelandet – langsam ausrollen'; tipCol = '#65e6a8'; }
    else if (gnd) { tip = dist < 400 ? 'Auf der Bahn ausrichten und Gas geben' : 'Am Boden – zum Start Gas geben'; tipCol = '#9fd3ff'; }
    else if (!inCorr) tip = Math.abs(turn) > 0.3 ? `Zum Anflugpunkt fliegen: ${turn > 0 ? 'rechts' : 'links'} drehen` : `Geradeaus – Anflugpunkt in ${(Math.hypot(ax - p.x, az - p.z) / 1000).toFixed(1)} km`;
    else if (along < 120 && hRw < 25) { tip = Math.abs(S.vs) > 2.2 ? 'Zu schnell runter! Nase leicht hoch (Abfangen)' : 'Abfangen – Nase leicht hoch, Gas weg'; tipCol = Math.abs(S.vs) > 2.2 ? '#ff5964' : '#65e6a8'; }
    else if (Math.abs(loc) > 2.5) tip = `Leitstrahl ist ${cross > 0 ? 'links' : 'rechts'} – ${cross > 0 ? 'links' : 'rechts'} drehen`;
    else if (gs > 40) tip = 'Viel zu hoch – Gas weg, Nase runter';
    else if (gs > 15) tip = 'Etwas zu hoch – weniger Gas';
    else if (gs < -25) { tip = 'Zu tief! Gas geben, Nase hoch'; tipCol = '#ff5964'; }
    else if (gs < -10) tip = 'Etwas zu tief – mehr Gas';
    else if (kmh > vSoll + 35) tip = 'Zu schnell – Gas weg';
    else if (kmh < vSoll - 20) { tip = 'Zu langsam! Gas geben'; tipCol = '#ff5964'; }
    else { tip = 'Perfekt – genau auf dem Gleitpfad'; tipCol = '#65e6a8'; }
    // Ringe einfärben
    const ok = Math.abs(loc) < 1.5 && Math.abs(gs) < 15 ? 0x4cff6a : Math.abs(loc) < 3 && Math.abs(gs) < 35 ? 0xffd040 : 0xff5050;
    for (const m of rings) { m.material.color.setHex(ok); const dd = Math.hypot(m.position.x - p.x, m.position.z - p.z); m.visible = !gnd && dd < 4500 && (m.position.x - p.x) * fx + (m.position.z - p.z) * fz > -10; }
    updPapi(r, f);
    S.I = { name: f.name, dist, crs, ils, loc, gs, hSoll, rwY: r.y, vSoll, rwName: String(Math.round(deg(rwHdg) / 10) || 36).padStart(2, '0'), tx: r.tx, tz: r.tz, dx: r.dx, dz: r.dz, inCorr, apx: r.tx - r.dx * 1800, apz: r.tz - r.dz * 1800, tip, tipCol };
    const now = performance.now(); if (now - S.tDraw < 120) return; S.tDraw = now;
    if (document.body.classList.contains('kzPlaneEgo')) return;
    draw({ name: f.name, L: r.L, dist, turn, crs, rwHdg, ils, loc, gs, hRw, hSoll, kmh, vSoll, vs: S.vs, vsSoll, tip, tipCol });
  }
  const prev = window.egoCam;
  window.egoCam = function (dt) { const res = prev ? prev.apply(this, arguments) : undefined; try { tick(dt || 1 / 60); } catch (e) { console.warn('Flugnavi', e); } return res; };
  window.KZ_FNAVI = S;
})();
