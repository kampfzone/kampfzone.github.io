'use strict';
/* ======================= Cockpit-Ansicht in Propellerflugzeugen (Taste V / Controller: Ansicht) =======================
   Kamera sitzt im Cockpit und neigt/rollt mit dem Flugzeug, Maus schaut frei. Unten ein Instrumentenbrett mit allen Instrumenten:
   Fahrtmesser, künstlicher Horizont, Höhenmesser, Variometer, Kurskreisel, Drehzahl/Gas, Klappen, Strömungsabriss-Warnung, Fracht. */
(function () {
  if (typeof vehicles === 'undefined') return;
  const S = { on: false, pref: false, ent: -1, v: -1, rel: 0, py: null, vs: 0, tDraw: 0 };
  try { S.pref = localStorage.getItem('kz_planeEgo') === '1'; } catch (e) {}
  const BPL = () => window.BIGPLANE || {};
  const isPlane = () => ride.v >= 0 && ride.kind === 'plane' && ride.ctype !== 'jet';
  // Augenpunkt (Modell-Koordinaten: x vorne, y oben, z rechts)
  const EYE = { plane: [1.1, 1.95, -0.25], p2: [5.4, 2.25, -0.35], p4: [9.6, 4.35, -0.55] };
  const css = document.createElement('style');
  css.textContent = `body.kzPlaneEgo #cross,body.kzPlaneEgo #ammoBox,body.kzPlaneEgo #rideHint,body.kzPlaneEgo #speedo{display:none!important}
`;
  document.head.appendChild(css);
  const panel = document.createElement('canvas'); panel.width = 1600; panel.height = 600;
  const g = panel.getContext('2d');
  const panelTex = new THREE.CanvasTexture(panel); panelTex.encoding = THREE.sRGBEncoding; panelTex.anisotropy = 4;
  const panelMat = new THREE.MeshBasicMaterial({ map: panelTex, toneMapped: false });

  /* ---------- Glas-Cockpit: links Fluglage-Bildschirm (PFD), Mitte Navi-Karte (ND), rechts Motor/Hebel/Warnungen ---------- */
  const deg = Math.PI / 180;
  const MAG = '#62a8ff', CY = '#28baff', GRN = '#65e6a8', AMB = '#ffbd55', WHT = '#eef5ff';
  function screen(x, y, w, h) {
    g.fillStyle = '#080e18'; g.fillRect(x - 18, y - 18, w + 36, h + 36);
    g.strokeStyle = '#263d57'; g.lineWidth = 5; g.strokeRect(x - 16, y - 16, w + 32, h + 32);
    g.strokeStyle = '#168ed0'; g.lineWidth = 2; g.strokeRect(x - 8, y - 8, w + 16, h + 16);
    g.fillStyle = '#020811'; g.fillRect(x, y, w, h);
  }
  function txt(t, x, y, col, size, align = 'center', bold = true) { g.fillStyle = col; g.font = `${bold ? 'bold ' : ''}${size}px Arial`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(t, x, y); }
  function pfd(x0, y0, W, H, st, nav) {
    screen(x0, y0, W, H);
    const cx = x0 + W * 0.5, cy = y0 + H * 0.47, aw = W * 0.56, ah = H * 0.68, PPD = 7;   // Pixel pro Grad Neigung
    // Horizont
    g.save(); g.beginPath(); g.rect(cx - aw / 2, cy - ah / 2, aw, ah); g.clip();
    g.translate(cx, cy); g.rotate(st.roll); const off = st.pitch / deg * PPD;
    g.fillStyle = '#1f6fd8'; g.fillRect(-aw * 2, -aw * 2 + off, aw * 4, aw * 2);
    g.fillStyle = '#7a4a1c'; g.fillRect(-aw * 2, off, aw * 4, aw * 2);
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(-aw * 2, off); g.lineTo(aw * 2, off); g.stroke();
    g.lineWidth = 2;
    for (let p = -30; p <= 30; p += 5) { if (!p) continue; const y = off - p * PPD, w = p % 10 ? 40 : 90; g.beginPath(); g.moveTo(-w / 2, y); g.lineTo(w / 2, y); g.stroke(); if (!(p % 10)) { txt(String(Math.abs(p)), -w / 2 - 20, y, '#fff', 18); txt(String(Math.abs(p)), w / 2 + 20, y, '#fff', 18); } }
    g.restore();
    // Rollskala
    const rr = ah * 0.46; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, rr, -Math.PI / 2 - 60 * deg, -Math.PI / 2 + 60 * deg); g.stroke();
    for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) { const t = (a - 90) * deg, L = a % 30 ? 10 : 20; g.beginPath(); g.moveTo(cx + Math.cos(t) * rr, cy + Math.sin(t) * rr); g.lineTo(cx + Math.cos(t) * (rr + L), cy + Math.sin(t) * (rr + L)); g.stroke(); }
    { const t = -Math.PI / 2 + st.roll; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(cx + Math.cos(t) * (rr - 2), cy + Math.sin(t) * (rr - 2)); g.lineTo(cx + Math.cos(t - 0.06) * (rr - 22), cy + Math.sin(t - 0.06) * (rr - 22)); g.lineTo(cx + Math.cos(t + 0.06) * (rr - 22), cy + Math.sin(t + 0.06) * (rr - 22)); g.fill(); }
    // Flugzeugsymbol
    g.fillStyle = '#ffd23a'; g.strokeStyle = '#000'; g.lineWidth = 2;
    for (const s of [-1, 1]) { g.beginPath(); g.rect(cx + s * 40 - (s < 0 ? 70 : 0), cy - 5, 70, 10); g.fill(); g.stroke(); }
    g.beginPath(); g.rect(cx - 6, cy - 6, 12, 12); g.fill(); g.stroke();
    // Fahrtband (links)
    const tw = 92, tx = x0 + 12, PPK = 3.2;
    g.fillStyle = 'rgba(60,66,76,.85)'; g.fillRect(tx, cy - ah / 2, tw, ah);
    g.save(); g.beginPath(); g.rect(tx, cy - ah / 2, tw, ah); g.clip();
    const vs0 = st.P.stall * 3.6;
    g.fillStyle = '#e03a2a'; g.fillRect(tx + tw - 10, cy - (vs0 - st.kmh) * PPK, 10, 2000);           // unter Abriss: rot
    g.fillStyle = '#ddd'; g.fillRect(tx + tw - 10, cy - (vs0 * 1.6 - st.kmh) * PPK, 10, vs0 * 0.6 * PPK); // Landebereich: weiß
    g.fillStyle = GRN; g.fillRect(tx + tw - 10, cy - (st.P.vmax * 3.6 - st.kmh) * PPK, 10, (st.P.vmax * 3.6 - vs0 * 1.6) * PPK);
    g.strokeStyle = '#fff'; g.lineWidth = 2;
    for (let v = Math.floor((st.kmh - 80) / 10) * 10; v < st.kmh + 80; v += 10) { if (v < 0) continue; const y = cy - (v - st.kmh) * PPK; g.beginPath(); g.moveTo(tx + tw - 24, y); g.lineTo(tx + tw - 10, y); g.stroke(); if (!(v % 20)) txt(String(v), tx + tw - 32, y, '#fff', 20, 'right'); }
    if (nav && nav.vSoll) { const y = cy - (nav.vSoll - st.kmh) * PPK; g.fillStyle = MAG; g.beginPath(); g.moveTo(tx + tw, y); g.lineTo(tx + tw - 14, y - 9); g.lineTo(tx + tw - 14, y + 9); g.fill(); }
    g.restore();
    g.fillStyle = '#000'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(tx, cy - 20); g.lineTo(tx + tw - 8, cy - 20); g.lineTo(tx + tw + 4, cy); g.lineTo(tx + tw - 8, cy + 20); g.lineTo(tx, cy + 20); g.closePath(); g.fill(); g.stroke();
    txt(String(Math.round(st.kmh)), tx + tw / 2 - 4, cy, st.stall ? '#ff4a3a' : '#fff', 28);
    txt('km/h', tx + tw / 2, cy - ah / 2 - 16, CY, 18);
    // Höhenband (rechts)
    const ax = x0 + W - 12 - tw - 34, PPM = 1.6;
    g.fillStyle = 'rgba(60,66,76,.85)'; g.fillRect(ax, cy - ah / 2, tw, ah);
    g.save(); g.beginPath(); g.rect(ax, cy - ah / 2, tw, ah); g.clip(); g.strokeStyle = '#fff'; g.lineWidth = 2;
    for (let a = Math.floor((st.alt - 140) / 10) * 10; a < st.alt + 140; a += 10) { const y = cy - (a - st.alt) * PPM; g.beginPath(); g.moveTo(ax, y); g.lineTo(ax + (a % 50 ? 10 : 18), y); g.stroke(); if (!(a % 50)) txt(String(a), ax + 24, y, '#fff', 20, 'left'); }
    const gy0 = cy - (st.alt - st.agl - st.alt) * PPM; g.fillStyle = 'rgba(190,120,40,.6)'; g.fillRect(ax, gy0, tw, 600);   // Boden
    if (nav && nav.ils) { const y = cy - (nav.hSoll + nav.rwY - st.alt) * PPM; g.fillStyle = MAG; g.beginPath(); g.moveTo(ax, y); g.lineTo(ax + 14, y - 9); g.lineTo(ax + 14, y + 9); g.fill(); }
    g.restore();
    g.fillStyle = '#000'; g.beginPath(); g.moveTo(ax + tw, cy - 20); g.lineTo(ax + 8, cy - 20); g.lineTo(ax - 4, cy); g.lineTo(ax + 8, cy + 20); g.lineTo(ax + tw, cy + 20); g.closePath(); g.fill(); g.stroke();
    txt(String(Math.round(st.alt)), ax + tw / 2 + 4, cy, '#fff', 26);
    txt('m', ax + tw / 2, cy - ah / 2 - 16, CY, 18);
    txt('Boden ' + Math.round(st.agl), ax + tw / 2, cy + ah / 2 + 18, st.agl < 30 ? AMB : '#9aa4b0', 18);
    // Variometer (ganz rechts)
    const vx = x0 + W - 12 - 28; g.fillStyle = 'rgba(60,66,76,.6)'; g.fillRect(vx, cy - ah * 0.4, 28, ah * 0.8);
    const vy = cy - Math.max(-10, Math.min(10, st.vs)) / 10 * ah * 0.38;
    g.strokeStyle = st.vs < -5 ? '#ff4a3a' : '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(vx + 28, cy); g.lineTo(vx + 2, vy); g.stroke();
    txt(st.vs.toFixed(1), vx + 14, cy - ah * 0.4 - 14, st.vs < -5 ? '#ff4a3a' : '#fff', 17);
    // Kursband (unten)
    const hy = y0 + H - 40, hw2 = aw; g.fillStyle = 'rgba(60,66,76,.85)'; g.fillRect(cx - hw2 / 2, hy - 20, hw2, 44);
    g.save(); g.beginPath(); g.rect(cx - hw2 / 2, hy - 20, hw2, 44); g.clip(); const hd = st.hdg / deg, PPH = 5;
    g.strokeStyle = '#fff'; g.lineWidth = 2;
    for (let d = Math.floor((hd - 40) / 5) * 5; d < hd + 40; d += 5) { const x = cx + (d - hd) * PPH; g.beginPath(); g.moveTo(x, hy - 20); g.lineTo(x, hy - 20 + (d % 10 ? 7 : 13)); g.stroke(); if (!(d % 10)) { const n = ((d % 360) + 360) % 360; txt({ 0: 'N', 90: 'O', 180: 'S', 270: 'W' }[n] || String(n / 10), x, hy + 8, '#fff', 18); } }
    if (nav) { let b = nav.crs / deg - hd; b = ((b + 540) % 360) - 180; const x = cx + Math.max(-hw2 / 2 + 8, Math.min(hw2 / 2 - 8, b * PPH)); g.fillStyle = MAG; g.fillRect(x - 6, hy - 20, 12, 10); }
    g.restore();
    g.fillStyle = '#000'; g.fillRect(cx - 34, hy - 44, 68, 26); g.strokeStyle = '#fff'; g.strokeRect(cx - 34, hy - 44, 68, 26);
    txt(String(Math.round(((hd % 360) + 360) % 360)).padStart(3, '0'), cx, hy - 31, '#fff', 20);
    // ILS-Rauten
    if (nav && nav.ils) {
      const lx = cx - Math.max(-1, Math.min(1, nav.loc / 2.5)) * aw * 0.4, gyy = cy - Math.max(-1, Math.min(1, nav.gs / 40)) * ah * 0.4;
      g.strokeStyle = '#fff'; g.lineWidth = 2; for (let k = -2; k <= 2; k++) { if (!k) continue; g.beginPath(); g.arc(cx + k * aw * 0.2, cy + ah / 2 - 16, 5, 0, 7); g.stroke(); g.beginPath(); g.arc(cx + aw / 2 - 16, cy + k * ah * 0.2, 5, 0, 7); g.stroke(); }
      const dia = (x, y) => { g.fillStyle = MAG; g.beginPath(); g.moveTo(x, y - 12); g.lineTo(x + 10, y); g.lineTo(x, y + 12); g.lineTo(x - 10, y); g.closePath(); g.fill(); };
      dia(lx, cy + ah / 2 - 16); dia(cx + aw / 2 - 16, gyy);
    }
    // Modus-Zeile oben
    g.fillStyle = '#000'; g.fillRect(x0, y0, W, 34);
    txt(st.thr > 0.02 ? 'GAS ' + Math.round(st.thr * 100) + '%' : 'LEERLAUF', x0 + W * 0.17, y0 + 18, GRN, 19);
    txt(nav ? (nav.ils ? 'LANDEANFLUG' : 'NAVI') : '—', x0 + W * 0.5, y0 + 18, nav && nav.ils ? MAG : GRN, 19);
    txt(nav ? 'BAHN ' + nav.rwName : '', x0 + W * 0.83, y0 + 18, CY, 19);
  }
  function nd(x0, y0, W, H, st, nav) {
    screen(x0, y0, W, H);
    const cx = x0 + W / 2, cy = y0 + H * 0.74, R0 = H * 0.62;
    const dist = nav ? nav.dist : 0, RNG = dist > 9000 ? 20000 : dist > 4000 ? 10000 : dist > 1800 ? 5000 : 2500, k = R0 / RNG;
    const fx = Math.cos(ride.yaw), fz = -Math.sin(ride.yaw), rx = -fz, rz = fx, p = ride.pos;
    const P = (x, z) => { const dx = x - p.x, dz = z - p.z; return [cx + (dx * rx + dz * rz) * k, cy - (dx * fx + dz * fz) * k]; };
    g.save(); g.beginPath(); g.rect(x0, y0, W, H); g.clip();
    // Entfernungsbögen + Kursrose
    g.strokeStyle = '#3a4350'; g.lineWidth = 2;
    for (const f of [0.5, 1]) { g.beginPath(); g.arc(cx, cy, R0 * f, Math.PI, 2 * Math.PI); g.stroke(); txt((RNG * f / 1000).toFixed(RNG * f < 2000 ? 1 : 0) + ' km', cx - R0 * f + 8, cy - 14, '#7d8794', 16, 'left', false); }
    const hd = st.hdg / deg; g.strokeStyle = '#fff';
    for (let d = 0; d < 360; d += 10) { let a = (d - hd) * deg; if (Math.cos(a) < -0.1) continue; const t = a - Math.PI / 2; g.beginPath(); g.moveTo(cx + Math.cos(t) * R0, cy + Math.sin(t) * R0); g.lineTo(cx + Math.cos(t) * (R0 - (d % 30 ? 8 : 16)), cy + Math.sin(t) * (R0 - (d % 30 ? 8 : 16))); g.stroke();
      if (!(d % 30)) txt({ 0: 'N', 90: 'O', 180: 'S', 270: 'W' }[d] || String(d / 10), cx + Math.cos(t) * (R0 - 32), cy + Math.sin(t) * (R0 - 32), '#fff', 18); }
    // Straßen grob (nur wenige, damit es schnell bleibt)
    if (window.MAP_STREETS && RNG <= 10000) { g.fillStyle = 'rgba(120,130,145,.5)'; let n = 0;
      for (const r of MAP_STREETS) { if (!Array.isArray(r) || r.length < 4 || n > 1500) continue; if (r[2] < p.x - RNG * 1.3 || r[0] > p.x + RNG * 1.3 || r[3] < p.z - RNG * 1.3 || r[1] > p.z + RNG * 1.3) continue; n++;
        const c = [P(r[0], r[1]), P(r[2], r[1]), P(r[2], r[3]), P(r[0], r[3])]; g.beginPath(); g.moveTo(c[0][0], c[0][1]); for (let i = 1; i < 4; i++) g.lineTo(c[i][0], c[i][1]); g.closePath(); g.fill(); } }
    // Flugfelder
    for (const f of (window.AIRFIELDS || [])) {
      const [a1, b1] = P(f.a[0], f.a[1]), [a2, b2] = P(f.b[0], f.b[1]);
      g.strokeStyle = nav && f.name === nav.name ? CY : '#c8d0da'; g.lineWidth = Math.max(4, (f.w || 26) * k); g.beginPath(); g.moveTo(a1, b1); g.lineTo(a2, b2); g.stroke();
      const mx = (a1 + a2) / 2, my = (b1 + b2) / 2; if (mx > x0 && mx < x0 + W && my > y0 && my < y0 + H) txt(f.name.replace(/^(Flugplatz|Flugfeld|Flughafen|Verkehrsflughafen|Segelflugplatz) /, ''), mx, my + 18, nav && f.name === nav.name ? CY : '#9aa4b0', 16, 'center', false);
    }
    // Route: Flugzeug → Anflugpunkt → Schwelle, verlängerte Mittellinie gestrichelt
    if (nav) {
      const [tx, ty] = P(nav.tx, nav.tz), [ex, ey] = P(nav.tx - nav.dx * 6000, nav.tz - nav.dz * 6000);
      g.strokeStyle = MAG; g.lineWidth = 2; g.setLineDash([10, 8]); g.beginPath(); g.moveTo(ex, ey); g.lineTo(tx, ty); g.stroke(); g.setLineDash([]);
      g.lineWidth = 4; g.beginPath(); g.moveTo(cx, cy);
      if (!nav.inCorr) { const [qx, qy] = P(nav.apx, nav.apz); g.lineTo(qx, qy); g.stroke(); g.fillStyle = MAG; g.beginPath(); g.arc(qx, qy, 7, 0, 7); g.fill(); g.beginPath(); g.moveTo(qx, qy); }
      g.lineTo(tx, ty); g.stroke();
    }
    g.restore();
    // eigenes Flugzeug
    g.fillStyle = '#ffd23a'; g.beginPath(); g.moveTo(cx, cy - 18); g.lineTo(cx + 14, cy + 12); g.lineTo(cx, cy + 6); g.lineTo(cx - 14, cy + 12); g.closePath(); g.fill();
    // Kopfzeile
    g.fillStyle = 'rgba(0,0,0,.8)'; g.fillRect(x0, y0, W, 64);
    if (nav) {
      txt(nav.name, x0 + 14, y0 + 20, CY, 21, 'left');
      txt((nav.dist > 1000 ? (nav.dist / 1000).toFixed(1) + ' km' : Math.round(nav.dist) + ' m') + (st.kmh > 40 ? ' · ' + Math.max(0, Math.round(nav.dist / (st.kmh / 3.6) / 60 * 10) / 10) + ' min' : ''), x0 + W - 14, y0 + 20, '#fff', 21, 'right');
      txt('Kurs ' + String(Math.round(((nav.crs / deg) % 360 + 360) % 360)).padStart(3, '0') + '°', x0 + 14, y0 + 48, MAG, 19, 'left');
      txt('N = anderes Flugfeld', x0 + W - 14, y0 + 48, '#7d8794', 16, 'right', false);
    } else txt('KEIN ZIEL', x0 + W / 2, y0 + 30, '#7d8794', 21);
    // Tipp unten
    if (nav && nav.tip) { g.fillStyle = nav.tipCol; g.fillRect(x0, y0 + H - 42, W, 42); txt(nav.tip, x0 + W / 2, y0 + H - 21, '#0a0e14', 21); }
  }
  function side(x0, y0, W, H, st) {
    const bg = g.createLinearGradient(x0, y0, x0 + W, y0 + H); bg.addColorStop(0, '#101b2a'); bg.addColorStop(.55, '#080e18'); bg.addColorStop(1, '#14243a'); g.fillStyle = bg; g.fillRect(x0, y0, W, H); g.strokeStyle = '#1c8cc9'; g.lineWidth = 2; g.strokeRect(x0 + 5, y0 + 5, W - 10, H - 10);
    const bar = (x, label, val, col, txtv) => { const by = y0 + 50, bh = H * 0.42, bw = 46;
      g.fillStyle = '#000'; g.fillRect(x, by, bw, bh); g.strokeStyle = '#3a4048'; g.lineWidth = 2; g.strokeRect(x, by, bw, bh);
      const hh = (bh - 4) * Math.max(0, Math.min(1, val)); g.fillStyle = col; g.fillRect(x + 2, by + bh - 2 - hh, bw - 4, hh);
      txt(label, x + bw / 2, by - 20, '#9aa4b0', 17); txt(txtv, x + bw / 2, by + bh + 18, '#fff', 18); };
    const rpmV = st.on ? 700 + st.thr * 2000 + Math.sin(performance.now() / 70) * 8 : 0;
    bar(x0 + 18, 'U/min', rpmV / 2900, rpmV > 2600 ? '#ff5964' : GRN, String(Math.round(rpmV / 10) * 10));
    bar(x0 + 92, 'GAS', st.thr, CY, Math.round(st.thr * 100) + '%');
    bar(x0 + 166, 'KLAPPE', st.flaps, '#75baff', st.flaps > 0.66 ? 'VOLL' : st.flaps > 0.2 ? 'HALB' : 'EIN');
    const lamp = (i, on, col, label) => { const x = x0 + 252, y = y0 + 58 + i * 50; g.fillStyle = on ? col : '#1e2228'; g.fillRect(x, y, W - 266, 38); g.strokeStyle = '#3a4048'; g.strokeRect(x, y, W - 266, 38); txt(label, x + (W - 266) / 2, y + 19, on ? '#000' : '#5b6572', 15); };
    lamp(0, st.stall, '#ff5964', 'ÜBERZOGEN'); lamp(1, st.low, '#ffbd55', 'BODEN!'); lamp(2, st.gear, GRN, 'FAHRWERK'); lamp(3, st.brake, '#ff5964', 'BREMSE');
    const d = new Date(); txt(String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), x0 + W / 2, y0 + H * 0.66, GRN, 28);
    txt(st.name, x0 + W / 2, y0 + H * 0.77, '#c8d6e2', 19);
    if (st.cargo) txt(st.cargo, x0 + W / 2, y0 + H * 0.85, '#ffcc33', 16, 'center', false);
    txt('V = Ansicht · Maus = umschauen', x0 + W / 2, y0 + H * 0.94, '#6b7684', 15, 'center', false);
  }
  function drawPanel(st) {
    const W = panel.width, H = panel.height;
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#26384e'); gr.addColorStop(.18, '#101d2d'); gr.addColorStop(1, '#050a12');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#1d9fe8'; g.lineWidth = 5; g.strokeRect(4, 4, W - 8, H - 8);
    g.strokeStyle = 'rgba(95,180,235,.22)'; g.lineWidth = 2; g.strokeRect(13, 13, W - 26, H - 26);
    // Blue backlit aircraft systems strip and realistic panel fasteners
    g.fillStyle = 'rgba(25,145,220,.12)'; g.fillRect(18, 8, W - 36, 12);
    for (const [bx, by] of [[18,18],[W-18,18],[18,H-18],[W-18,H-18]]) { g.fillStyle='#8ca9c4'; g.beginPath(); g.arc(bx,by,4,0,Math.PI*2); g.fill(); g.fillStyle='#26384e'; g.beginPath(); g.arc(bx,by,1.5,0,Math.PI*2); g.fill(); }
    const nav = window.KZ_FNAVI && KZ_FNAVI.on ? KZ_FNAVI.I : null;
    pfd(28, 26, 600, H - 52, st, nav);
    nd(668, 26, 580, H - 52, st, nav);
    side(1276, 26, W - 1300, H - 52, st);
  }


  /* ---------- 3D-Cockpit (nur sichtbar, solange du drin sitzt): Brett mit Instrumenten, Blendschutz, Wände, Streben, Steuerhorn ---------- */
  const PIT = { plane: { hw: 0.56, s: 1 }, p2: { hw: 0.95, s: 1.15 }, p4: { hw: 1.45, s: 1.35 } };
  const MD = new THREE.MeshStandardMaterial({ color: 0x101b2a, roughness: 0.72, metalness: 0.42 });
  const MG = new THREE.MeshStandardMaterial({ color: 0x344b63, roughness: 0.48, metalness: 0.68 });
  const MB = new THREE.MeshStandardMaterial({ color: 0x050a12, roughness: 0.86, metalness: 0.18 });
  const BLUE = new THREE.MeshStandardMaterial({ color: 0x159ee8, emissive: 0x0878c5, emissiveIntensity: 1.15, roughness: 0.32 });
  function buildPit(root, type, e) {
    const C = PIT[type] || PIT.plane, hw = C.hw, s = C.s, grp = new THREE.Group(); grp.visible = false;
    const [ex, ey] = e, px = ex + 0.8 * s;   // Brett: vor dir, Oberkante knapp unter Augenhöhe
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.userData.noShadow = true; grp.add(o); return o; };
    const PW = Math.min(hw * 2 - 0.04, 1.25 * s), PH = PW * 0.375, pz = type === 'plane' ? 0 : e[2] * 0.6, py = ey - 0.14 * s - PH / 2;   // Instrumentenbrett (Bild 1600 × 600)
    const pnl = add(new THREE.PlaneGeometry(PW, PH), panelMat, px, py, pz); pnl.rotation.set(0, -Math.PI / 2, 0);
    add(new THREE.BoxGeometry(0.45 * s, 0.03 * s, hw * 2 - 0.04), MB, px + 0.15 * s, py + PH / 2 + 0.015 * s, 0);   // Blendschutz (ragt 8 cm über das Brett)
    add(new THREE.BoxGeometry(0.04, PH + 0.1, hw * 2 - 0.04), MD, px + 0.03, py - 0.05, 0);                                         // Rückwand hinter dem Brett
    add(new THREE.BoxGeometry(0.5 * s, 0.5 * s, hw * 2 - 0.04), MD, px + 0.2 * s, py - PH / 2 - 0.25 * s, 0);          // Unterbau
    // Seitenwände bis Fensterunterkante, Boden
    for (const sd of [-1, 1]) {
      add(new THREE.BoxGeometry(2.4 * s, 0.9 * s, 0.05), MD, ex - 0.3 * s, py - 0.25 * s, sd * hw);
      add(new THREE.BoxGeometry(2.4 * s, 0.06 * s, 0.14 * s), MG, ex - 0.3 * s, py + 0.2 * s, sd * (hw - 0.06 * s));   // Fensterbank
    }
    add(new THREE.BoxGeometry(2.4 * s, 0.04, hw * 2), MB, ex - 0.3 * s, py - 0.7 * s, 0);
    // Fensterstreben (A-Säulen), Dach, Mittelstrebe
    const top = ey + 0.42 * s;
    for (const sd of [-1, 1]) {
      const a = new THREE.Vector3(px + 0.1 * s, py + PH / 2, sd * (hw - 0.04)), b = new THREE.Vector3(ex + 0.25 * s, top, sd * (hw - 0.1 * s)), d = b.clone().sub(a), L = d.length();
      const st = add(new THREE.BoxGeometry(0.06 * s, L, 0.07 * s), MD, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      st.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      add(new THREE.BoxGeometry(1.6 * s, 0.06 * s, 0.07 * s), MD, ex - 0.55 * s, top, sd * (hw - 0.1 * s));   // Türrahmen oben
    }
    add(new THREE.BoxGeometry(2.0 * s, 0.05, hw * 2), MD, ex - 0.75 * s, top + 0.03, 0);                                   // Dach (hinter dir)
    { const a = new THREE.Vector3(px + 0.15 * s, py + PH / 2 + 0.03, 0), b = new THREE.Vector3(ex + 0.25 * s, top, 0), d = b.clone().sub(a);
      const st = add(new THREE.BoxGeometry(0.035 * s, d.length(), 0.035 * s), MD, (a.x + b.x) / 2, (a.y + b.y) / 2, 0); st.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); }
    // Steuerhorn vor dir (und beim Copiloten)
    grp.userData.yokes = [];
    for (const z of [e[2], -e[2]]) {
      add(new THREE.CylinderGeometry(0.025 * s, 0.025 * s, 0.3 * s, 8), MG, px - 0.12 * s, py - 0.16 * s, z, 0, 0, Math.PI / 2);
      const yk = new THREE.Group(); yk.position.set(px - 0.28 * s, py - 0.14 * s, z); grp.add(yk); yk.userData.x0 = yk.position.x;
      const ya = (geo, mat, x, y, zz) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, zz); yk.add(o); };
      ya(new THREE.BoxGeometry(0.04 * s, 0.05 * s, 0.34 * s), MB, 0, 0, 0);
      for (const sd of [-1, 1]) ya(new THREE.BoxGeometry(0.04 * s, 0.13 * s, 0.045 * s), MB, 0, 0.05 * s, sd * 0.17 * s);
      grp.userData.yokes.push(yk);
    }
    // Bedienelemente wie in echten Flugzeugen dieser Klasse:
    //  Kleinflugzeug: Gas-Zugknopf (schwarz) + Gemisch (rot) unten am Brett, Klappenschalter
    //  Kranich (2 Turboprops): Mittelkonsole zwischen den Sitzen mit 2 Leistungs- + 2 Propellerhebeln, Klappenhebel, Deckenpanel
    //  Albatros (4 Turboprops): breite Konsole mit 4 Leistungshebeln + 4 Propellerhebeln, Klappen, Trimmrad, großes Deckenpanel
    const U = grp.userData; U.thr = []; U.flap = null;
    const knob = (col) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 });
    if (type === 'plane') {
      for (const [z, col] of [[-0.06, 0x111111], [0.06, 0xc02020]]) {
        const k = new THREE.Group(); k.position.set(px - 0.02, py - PH / 2 + 0.04, z); grp.add(k);
        const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.12, 6), MG); sh.rotation.z = Math.PI / 2; sh.position.x = -0.06; k.add(sh);
        const kn = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 12), knob(col)); kn.rotation.z = Math.PI / 2; kn.position.x = -0.12; k.add(kn);
        k.userData.x0 = k.position.x; if (col === 0x111111) U.push = k;
      }
    } else {
      const n = type === 'p4' ? 4 : 2, cw = (type === 'p4' ? 0.42 : 0.3) * s, cl = 0.75 * s, ch = 0.32 * s;
      const cx = px - 0.05 * s - cl / 2, cyy = py - PH / 2 - 0.12 * s;
      add(new THREE.BoxGeometry(cl, ch, cw), MD, cx, cyy - ch / 2 + 0.02, 0);                                   // Mittelkonsole
      add(new THREE.BoxGeometry(cl * 0.9, 0.01, cw * 0.9), MB, cx, cyy + 0.03, 0);                              // Deckplatte
      const lever = (x, z, col, h) => { const L = new THREE.Group(); L.position.set(x, cyy + 0.03, z); const st = new THREE.Mesh(new THREE.BoxGeometry(0.018 * s, h, 0.018 * s), MG); st.position.y = h / 2; L.add(st);
        const kn = new THREE.Mesh(new THREE.BoxGeometry(0.04 * s, 0.03 * s, 0.03 * s), knob(col)); kn.position.y = h; L.add(kn); grp.add(L); return L; };
      for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * (cw * 0.6 / n); U.thr.push(lever(cx + cl * 0.15, z, 0x111111, 0.16 * s)); }             // Leistungshebel
      for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * (cw * 0.6 / n); lever(cx - cl * 0.12, z, 0x2050c0, 0.12 * s).rotation.z = 0.3; }           // Propellerhebel (blau)
      U.flap = lever(cx - cl * 0.32, cw * 0.32, 0xdddddd, 0.1 * s);                                                                                    // Klappen
      const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * s, 0.09 * s, 0.03 * s, 16), MB); tw.rotation.x = Math.PI / 2; tw.position.set(cx - cl * 0.3, cyy, -cw / 2 - 0.016 * s); grp.add(tw);   // Trimmrad
      // Deckenpanel mit Schaltern
      const oc = document.createElement('canvas'); oc.width = 512; oc.height = 256; const o = oc.getContext('2d');
      o.fillStyle = '#2a2f36'; o.fillRect(0, 0, 512, 256); o.strokeStyle = '#111'; o.lineWidth = 3;
      for (let r = 0; r < 4; r++) for (let c = 0; c < 10; c++) { const x = 30 + c * 48, y = 34 + r * 58; o.fillStyle = '#111'; o.fillRect(x - 12, y - 14, 24, 28); o.fillStyle = (r + c) % 3 ? '#cfd6de' : '#ffcc33'; o.fillRect(x - 4, y - 18, 8, 18);
        o.fillStyle = '#9aa4b0'; o.font = '10px Arial'; o.textAlign = 'center'; o.fillText(['LICHT', 'PUMPE', 'ZÜND', 'GEN', 'HEIZ'][(r * 10 + c) % 5], x, y + 24); }
      o.fillStyle = '#ffd23a'; o.font = 'bold 14px Arial'; o.textAlign = 'left'; o.fillText(n === 4 ? 'MOTOR 1   2   3   4' : 'MOTOR 1   2', 8, 250);
      const ot = new THREE.CanvasTexture(oc); ot.encoding = THREE.sRGBEncoding; ot.wrapS = THREE.RepeatWrapping; ot.wrapT = THREE.RepeatWrapping; ot.repeat.set(-1, -1); ot.offset.set(1, 1);
      const ow = (type === 'p4' ? 0.9 : 0.6) * s, ov = new THREE.Mesh(new THREE.PlaneGeometry(ow * 1.6, ow * 0.8), new THREE.MeshBasicMaterial({ map: ot }));
      ov.rotation.set(Math.PI / 2, 0, 0); ov.rotateZ(-Math.PI / 2); ov.rotateX(-0.35); ov.position.set(ex + 0.15 * s, top - 0.06 * s, 0); grp.add(ov);
      add(new THREE.BoxGeometry(ow * 1.0, 0.04, ow * 1.7), MD, ex + 0.15 * s, top + 0.01, 0);
    }
    // Zusätzliche echte Cockpit-Details: Radio-/Avionik-Stack, Schalterleisten, Statuslampen und blaue Instrumentenbeleuchtung.
    const stackW = Math.min(0.34 * s, hw * 0.42), stackH = 0.34 * s;
    const stackX = px - 0.065 * s, stackY = py - PH / 2 - 0.12 * s;   // unter dem Brett am Unterbau (vorher verdeckte der Block den linken Bildschirm)
    for (let r = 0; r < 3; r++) {
      const plate = add(new THREE.BoxGeometry(0.035 * s, 0.085 * s, stackW), MG, stackX, stackY - r * 0.105 * s, -hw * 0.52);
      const face = add(new THREE.BoxGeometry(0.012 * s, 0.062 * s, stackW * 0.78), MB, stackX - 0.022 * s, stackY - r * 0.105 * s, -hw * 0.52);
      const lamp = add(new THREE.BoxGeometry(0.008 * s, 0.012 * s, 0.035 * s), BLUE, stackX - 0.031 * s, stackY - r * 0.105 * s, -hw * 0.52 - stackW * 0.28);
    }
    // Schalterreihe auf der unteren Konsole (Licht, Avionik, Pumpe, Enteisung, Generator).
    for (let i = 0; i < 5; i++) {
      const z = (i - 2) * 0.075 * s;
      add(new THREE.BoxGeometry(0.055 * s, 0.025 * s, 0.052 * s), MB, px - 0.02 * s, py - PH / 2 - 0.075 * s, z);
      const toggle = add(new THREE.CylinderGeometry(0.008 * s, 0.008 * s, 0.055 * s, 8), MG, px - 0.045 * s, py - PH / 2 - 0.035 * s, z, 0, 0, 0.22);
      add(new THREE.BoxGeometry(0.018 * s, 0.008 * s, 0.018 * s), BLUE, px - 0.052 * s, py - PH / 2 - 0.012 * s, z);
    }
    // Leuchtstreifen an den Seiten und dezente Nieten am Instrumententräger.
    for (const sd of [-1, 1]) {
      add(new THREE.BoxGeometry(0.012 * s, 0.018 * s, 0.42 * s), BLUE, px + 0.02 * s, py + PH * 0.38, sd * (hw - 0.07 * s));
      for (let j = 0; j < 4; j++) add(new THREE.SphereGeometry(0.009 * s, 8, 6), MG, px + 0.025 * s, py - PH * 0.38 + j * 0.07 * s, sd * (hw - 0.045 * s));
    }
    root.add(grp); return grp;
  }
  const E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion(), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  function leave() {
    if (!S.on) return; S.on = false; document.body.classList.remove('kzPlaneEgo');
    const v = vehicles[S.v]; if (v && v.mesh.pcPit) v.mesh.pcPit.visible = false; if (v && v.mesh.pcGlass) for (const o of v.mesh.pcGlass) o.visible = true; if (v && v.ctype !== 'p2' && v.ctype !== 'p4') for (const o of v.mesh.root.children) if (o !== v.mesh.pcPit) o.visible = true;
  }
  addEventListener('keydown', e => {
    if (e.code !== 'KeyV' || e.repeat || !isPlane() || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) return;
    S.pref = !S.pref; try { localStorage.setItem('kz_planeEgo', S.pref ? '1' : '0'); } catch (err) {}
    showMsg(S.pref ? '👁️ Cockpit-Ansicht (V = von außen)' : '🎥 Ansicht von außen (V = Cockpit)');
  }, true);
  const prev = window.egoCam;
  window.egoCam = function (dt) {
    if (prev) prev(dt);
    if (!running || !isPlane()) { S.ent = -1; return leave(); }
    if (S.ent !== ride.v) { S.ent = ride.v; if (!TOUCH) S.pref = true; }   // Einsteigen: sofort ins Cockpit mit allen Anzeigen (Handy hat keine V-Taste, dort bleibt die Außenansicht mit Tacho + Navi)
    if (!S.pref) return leave();
    const v = vehicles[ride.v], m = v.mesh; if (!m || !m.root) return leave();
    const bp = BPL()[ride.ctype], P = bp ? bp.P : (typeof PLANE !== 'undefined' ? PLANE : { stall: 24, vmax: 62 });
    if (!S.on || S.v !== ride.v) {
      Object.assign(S, { on: true, v: ride.v, rel: 0, py: ride.pos.y, vs: 0 }); me.pitch = -0.08;
      document.body.classList.add('kzPlaneEgo');
      showMsg(ride.onGround !== false && (ride.planeV || 0) < 5 ? `👁️ Cockpit · ${kbK('forward')} = Gas · ab ~${Math.round((P.rot || 25) * 3.6)} km/h ${kbK('jump')} = abheben · V = von außen` : '👁️ Cockpit-Ansicht · V = von außen');
    }
    // Blick: Maus frei, nach 2,5 s Ruhe zurück nach vorn
    let rel = wrap(me.yaw - (ride.yaw - Math.PI / 2));
    if (performance.now() - ride.lastMouse > 2500) { const k = 1 - Math.exp(-2 * dt); rel -= rel * k; me.pitch += (-0.08 - me.pitch) * k; }
    rel = Math.max(-2.6, Math.min(2.6, rel)); me.yaw = ride.yaw - Math.PI / 2 + rel; me.pitch = Math.max(-1.2, Math.min(1.1, me.pitch));
    const e = EYE[ride.ctype] || EYE.plane;
    if (!m.pcPit) m.pcPit = buildPit(m.root, ride.ctype, e);
    m.pcPit.visible = true;
    if (!m.pcGlass) { m.pcGlass = []; m.root.traverse(o => { if (o.isMesh && o.material && (o.material === (typeof HELI_MAT !== 'undefined' && HELI_MAT.glass) || (o.material.color && o.material.color.getHex() === 0x1d2a36))) m.pcGlass.push(o); }); }
    for (const o of m.pcGlass) o.visible = false;
    if (ride.ctype === 'plane') for (const o of m.root.children) if (o !== m.pcPit && o !== m.prop) o.visible = false;   // Kleinflugzeug: Außenhülle (Nase, Rumpf) ausblenden, sonst verdeckt sie die Sicht
    { const u = m.pcPit.userData, th = ride.thrl || 0, fl = Math.max(0, 0.35 - Math.min(0.35, th)) / 0.35;
      for (const L of u.thr || []) L.rotation.z = 0.5 - th * 1.0; if (u.flap) u.flap.rotation.z = -0.4 + fl * 0.8;
      if (u.push) u.push.position.x = u.push.userData.x0 + th * 0.06;
      const pin = Math.max(-1, Math.min(1, -(ride.pitch || 0) * 3)), rin = ride.lean || 0;
      for (const y of u.yokes || []) { y.rotation.x = -rin * 1.6; y.position.x = y.userData.x0 + pin * 0.05; } }
    m.root.updateMatrixWorld();
    camera.position.set(e[0], e[1], e[2]).applyQuaternion(m.root.quaternion).add(m.root.position);
    camera.quaternion.copy(m.root.quaternion).multiply(Q.setFromEuler(E.set(me.pitch, -Math.PI / 2 + rel, 0)));
    camera.updateMatrixWorld();
    // Instrumentenwerte
    const now = performance.now(), h = Math.max(dt, 1e-3);
    S.vs += (((ride.pos.y - S.py) / h) - S.vs) * Math.min(1, dt * 3); S.py = ride.pos.y;
    if (now - S.tDraw < 50) return; S.tDraw = now;
    const kmh = (ride.planeV || 0) * 3.6, gh = groundH(ride.pos.x, ride.pos.z, ride.pos.y), agl = Math.max(0, ride.pos.y - gh);
    const job = window.KZ_AIR && KZ_AIR.job;
    drawPanel({
      kmh, P, pitch: ride.pitch || 0, roll: -(ride.lean || 0), alt: Math.max(0, ride.pos.y), agl, vs: S.vs,
      hdg: Math.PI / 2 - ride.yaw, thr: ride.thrl || 0, on: true, flaps: Math.max(0, 0.35 - Math.min(0.35, ride.thrl || 0)) / 0.35,
      stall: !ride.onGround && (ride.planeV || 0) < P.stall * 0.95, gear: true, low: !ride.onGround && agl < 25 && S.vs < -3, brake: ride.onGround && (keys.KeyS || false),
      name: bp ? bp.name : 'Kleinflugzeug', cargo: job ? `📦 ${job.t} t · ${job.phase === 'load' ? 'leer – zum Beladen' : 'beladen'}` : '',
    });
    panelTex.needsUpdate = true;
  };
  window.KZ_PLANE_EGO = S;
})();
