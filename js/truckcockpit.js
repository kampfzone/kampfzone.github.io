'use strict';
/* ======================= Super-realistisches, detailreiches 3D-LKW-Cockpit (Three.js) =======================
   - Unterstützt Fernverkehr / Sattelschlepper ('truck' / 'semi'), Schwerlast ('heavy') & Stadt-LKW ('box')
   - 3D-Kabine: gebogenes Armaturenbrett, Blendschutz, A-Säulen, Dachhimmel, Sonnenblenden, Seitenspiegel,
     Schlafkoje/Rückwand, Fahrersitz mit Kopfstütze, 4-Speichen-Lenkrad (lenkt & neigt), Blinker-/Retarder-Hebel,
     Gangwahlhebel, Pedale (Gas, Bremse, Kupplung), Mittelkonsole mit CB-Funk, Schalterwand & Becherhalter
   - Hochauflösendes Canvas-Kombiinstrument & Infotainment-Display (2048x768):
     * Analoger Tacho (km/h) + digitale Anzeige + Tempomat/Limiter
     * Analoger Drehzahlmesser (RPM x100) + Eco-Zone + Gang-Anzeige (A1..A12 / R)
     * Luftdruck (Kreis 1 & 2, bar), Tankfüllstand, AdBlue, Kühlwasser, Öldruck, Batteriespannung
     * Live-Navi-Minimap (Straßen/Ziele falls vorhanden), ETA, Verbrauch (l/100km), Gesamt-km
     * Warn- & Kontrollleuchten (ABS, ESP, Feststellbremse, Fernlicht, Blinker L/R, Retarder, Diff-Sperre, Motor)
   - Taste V oder C (Controller: Ducken): Cockpit <-> Außenansicht. Baut auf cockpit.js auf: dort laufen Blick, Kopfbewegung und
     Rückspiegel (ride.ego), hier kommen Kabine und Bildschirm dazu. Maße passen zum LKW-Modell in truck.js (Fahrer links, z = -0.6) */
(function () {
  if (typeof THREE === 'undefined' || typeof vehicles === 'undefined') return;

  const deg = Math.PI / 180;
  const isTruck = () => ride.v >= 0 && ride.kind === 'car' && ride.ctype === 'truck';

  const VARIANTS = {
    truck: {
      name: 'Fernverkehr', eye: [1.75, 2.95, -0.6], hw: 1.18, len: 2.35, h: 1.58,
      dashHex: '#1d2126', trimHex: '#374151', seatHex: '#252930', accent: '#38bdf8',
      hasBunk: true, gears: 12, maxKmh: 180, maxRpm: 2500
    },
    heavy: {
      name: 'Schwerlast', eye: [1.75, 2.95, -0.6], hw: 1.24, len: 2.45, h: 1.66,
      dashHex: '#1b201c', trimHex: '#4b5548', seatHex: '#272c26', accent: '#f59e0b',
      hasBunk: true, gears: 16, maxKmh: 110, maxRpm: 2400
    },
    box: {
      name: 'Verteiler-LKW', eye: [1.75, 2.95, -0.6], hw: 1.12, len: 2.10, h: 1.48,
      dashHex: '#22262c', trimHex: '#475569', seatHex: '#2d333b', accent: '#34d399',
      hasBunk: false, gears: 8, maxKmh: 120, maxRpm: 2600
    }
  };

  const S = {
    on: false, ent: -1, v: -1,
    lastPos: null, speedMs: 0, odoKm: 148230.4, tripKm: 0,
    fuel: 0.82, adblue: 0.74, air1: 8.6, air2: 8.5, temp: 86, oil: 4.2, volt: 28.4,
    tDraw: 0, blinker: 0, retarder: 0, diffLock: false, highBeam: false
  };

  const css = document.createElement('style');
  css.textContent = 'body.kzEgoTruck.kzTruckPit #speedo{display:block!important}';   // Tempo-Anzeige bleibt sichtbar, auch wenn der Blick auf der Strasse ist
  document.head.appendChild(css);

  function noiseTex(hex, grain = 1800, lines = 0, repeat = 3) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = hex; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < grain; i++) {
      const a = Math.random() * 0.09;
      g.fillStyle = Math.random() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 1.5})`;
      g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
    }
    if (lines) {
      g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 1;
      for (let y = 0; y < 128; y += lines) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
    t.encoding = THREE.sRGBEncoding;
    return t;
  }

  const PANEL_RES = {};
  function getPanelRes(key) {
    if (PANEL_RES[key]) return PANEL_RES[key];
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 768;
    const g = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 8;
    const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    return (PANEL_RES[key] = { canvas, g, tex, mat });
  }

  function txt(g, t, x, y, col, size, align = 'center', weight = '700') {
    g.fillStyle = col;
    g.font = `${weight} ${size}px "Segoe UI", Arial, sans-serif`;
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.fillText(t, x, y);
  }

  function drawGauge(g, cx, cy, r, minV, maxV, val, label, unit, accent, redFrom) {
    // Äußerer Ring + Glas-Schatten
    const rim = g.createRadialGradient(cx, cy, r * 0.72, cx, cy, r * 1.08);
    rim.addColorStop(0, '#0c1015');
    rim.addColorStop(0.85, '#1e2630');
    rim.addColorStop(1, '#475569');
    g.fillStyle = rim;
    g.beginPath(); g.arc(cx, cy, r * 1.05, 0, Math.PI * 2); g.fill();

    g.fillStyle = '#070a0e';
    g.beginPath(); g.arc(cx, cy, r * 0.94, 0, Math.PI * 2); g.fill();

    const a0 = 135 * deg, span = 270 * deg;
    const ratio = Math.max(0, Math.min(1, (val - minV) / (maxV - minV)));

    // Skala & Tick-Marks
    const steps = 10;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = a0 + t * span;
      const v = minV + t * (maxV - minV);
      const isRed = redFrom != null && v >= redFrom;
      g.strokeStyle = isRed ? '#ef4444' : '#cbd5e1';
      g.lineWidth = i % 2 === 0 ? 5 : 2.5;
      const rIn = r * (i % 2 === 0 ? 0.70 : 0.79);
      const rOut = r * 0.90;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
      g.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
      g.stroke();

      if (i % 2 === 0) {
        const lr = r * 0.54;
        const disp = maxV >= 1000 ? String(Math.round(v / 100)) : String(Math.round(v));
        txt(g, disp, cx + Math.cos(a) * lr, cy + Math.sin(a) * lr, isRed ? '#f87171' : '#e2e8f0', 24);
      }
    }

    // Aktiver Bogen
    g.strokeStyle = ratio > 0.88 && redFrom != null ? '#ef4444' : accent;
    g.lineWidth = 8;
    g.beginPath();
    g.arc(cx, cy, r * 0.85, a0, a0 + ratio * span);
    g.stroke();

    // Zeiger
    const na = a0 + ratio * span;
    g.save();
    g.translate(cx, cy);
    g.rotate(na);
    g.fillStyle = '#f8fafc';
    g.beginPath();
    g.moveTo(-14, -6); g.lineTo(r * 0.82, 0); g.lineTo(-14, 6);
    g.closePath();
    g.fill();
    g.restore();

    g.fillStyle = '#1e293b';
    g.beginPath(); g.arc(cx, cy, 18, 0, Math.PI * 2); g.fill();
    g.strokeStyle = accent; g.lineWidth = 3; g.stroke();

    txt(g, label, cx, cy - r * 0.24, '#94a3b8', 20);
    txt(g, String(Math.round(val)), cx, cy + r * 0.42, '#ffffff', 36);
    txt(g, unit, cx, cy + r * 0.68, accent, 18);
  }

  function drawBar(g, x, y, w, h, ratio, label, valText, col) {
    g.fillStyle = '#0f172a';
    g.fillRect(x, y, w, h);
    g.strokeStyle = '#334155'; g.lineWidth = 2;
    g.strokeRect(x, y, w, h);
    const r = Math.max(0, Math.min(1, ratio));
    g.fillStyle = r < 0.18 ? '#ef4444' : col;
    g.fillRect(x + 2, y + 2, (w - 4) * r, h - 4);
    txt(g, label, x + 8, y - 14, '#94a3b8', 16, 'left');
    txt(g, valText, x + w - 8, y - 14, '#e2e8f0', 16, 'right');
  }

  function drawLamp(g, x, y, w, h, on, col, text) {
    g.fillStyle = on ? col : '#111827';
    g.fillRect(x, y, w, h);
    g.strokeStyle = on ? '#ffffff' : '#334155';
    g.lineWidth = on ? 2.5 : 1.5;
    g.strokeRect(x, y, w, h);
    txt(g, text, x + w * 0.5, y + h * 0.5, on ? '#05080d' : '#64748b', 16);
  }

  // Karte im Bildschirm: Straßen in der Nähe, Route und Ziel; Fahrtrichtung ist oben (1 km hoch)
  function drawNavMap(g, x, y, w, h) {
    const cx = x + w * 0.5, cy = y + h * 0.72, k = h / 700, p = ride.pos, fx = Math.cos(ride.yaw), fz = -Math.sin(ride.yaw), R = 620;
    const P = (px, pz) => { const dx = px - p.x, dz = pz - p.z; return [cx + (-dx * fz + dz * fx) * k, cy - (dx * fx + dz * fz) * k]; };
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.fillStyle = '#64748b'; let n = 0;
    for (const r of window.MAP_STREETS || []) {
      if (n > 700) break; if (r[2] < p.x - R || r[0] > p.x + R || r[3] < p.z - R || r[1] > p.z + R) continue; n++;
      g.beginPath(); g.moveTo(...P(r[0], r[1])); g.lineTo(...P(r[2], r[1])); g.lineTo(...P(r[2], r[3])); g.lineTo(...P(r[0], r[3])); g.closePath(); g.fill();
    }
    if (typeof NAV !== 'undefined' && NAV.tgt) {
      if (NAV.route) { g.strokeStyle = '#38bdf8'; g.lineWidth = 7; g.lineJoin = 'round'; g.beginPath(); for (const q of NAV.route) g.lineTo(...P(q[0], q[1])); g.stroke(); }
      const [zx, zy] = P(NAV.tgt.x, NAV.tgt.z); g.fillStyle = '#ef4444'; g.beginPath(); g.arc(Math.max(x + 12, Math.min(x + w - 12, zx)), Math.max(y + 44, Math.min(y + h - 12, zy)), 10, 0, 7); g.fill();
    }
    g.fillStyle = 'rgba(5,8,13,.8)'; g.fillRect(x, y, w, 38); g.restore();
  }

  function drawTruckDashboard(variantKey, st) {
    const V = VARIANTS[variantKey] || VARIANTS.truck;
    const res = getPanelRes(variantKey);
    const g = res.g, W = res.canvas.width, H = res.canvas.height;

    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0b111a');
    bg.addColorStop(0.5, '#111927');
    bg.addColorStop(1, '#070b11');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    // Obere Statusleiste (Blinker, Zeit, Tempomat, AdBlue/Tank)
    g.fillStyle = '#06090f';
    g.fillRect(0, 0, W, 64);
    txt(g, st.blinker > 0 ? '◀◀ BLINKER L' : '', 180, 32, '#22c55e', 24, 'left');
    txt(g, `${V.name.toUpperCase()} · DIGITAL COCKPIT`, W * 0.5, 32, V.accent, 24);
    txt(g, st.blinker < 0 ? 'BLINKER R ▶▶' : '', W - 180, 32, '#22c55e', 24, 'right');

    // Linkes Rundinstrument: Tacho
    drawGauge(g, 330, 385, 225, 0, V.maxKmh, st.kmh, 'MAX ' + st.lim, 'KM/H', V.accent, st.lim);

    // Rechtes Rundinstrument: Drehzahlmesser
    drawGauge(g, 1718, 385, 225, 0, V.maxRpm, st.rpm, 'ENGINE', 'RPM', '#22c55e', V.maxRpm * 0.86);

    // Mittleres Multifunktions-Display (MFD / Infotainment + Navi)
    const mx = 620, my = 96, mw = 808, mh = 560;
    g.fillStyle = '#05080d'; g.fillRect(mx, my, mw, mh);
    g.strokeStyle = '#334155'; g.lineWidth = 4; g.strokeRect(mx, my, mw, mh);

    // Gang-Badge + Verbrauch + Odometer
    g.fillStyle = '#0f172a'; g.fillRect(mx + 24, my + 22, 180, 118);
    txt(g, 'GEAR', mx + 114, my + 48, '#94a3b8', 18);
    txt(g, st.gearLabel, mx + 114, my + 98, '#f8fafc', 58);

    g.fillStyle = '#0f172a'; g.fillRect(mx + 220, my + 22, 368, 118);
    txt(g, 'CONSUMPTION', mx + 240, my + 48, '#94a3b8', 17, 'left');
    txt(g, `${st.fuelRate.toFixed(1)} l/100km`, mx + 240, my + 96, '#38bdf8', 38, 'left');

    g.fillStyle = '#0f172a'; g.fillRect(mx + 604, my + 22, 180, 118);
    txt(g, 'ODO', mx + 694, my + 48, '#94a3b8', 18);
    txt(g, `${Math.round(st.odoKm)} km`, mx + 694, my + 98, '#e2e8f0', 28);

    // Navi-Radar / Route links im MFD
    const nx = mx + 24, ny = my + 162, nw = 430, nh = 260;
    g.fillStyle = '#071324'; g.fillRect(nx, ny, nw, nh);
    g.strokeStyle = '#1e3a5f'; g.lineWidth = 2; g.strokeRect(nx, ny, nw, nh);
    g.strokeStyle = '#172554'; g.lineWidth = 1.5;
    for (let i = 1; i < 6; i++) {
      g.beginPath(); g.moveTo(nx, ny + i * (nh / 6)); g.lineTo(nx + nw, ny + i * (nh / 6)); g.stroke();
      g.beginPath(); g.moveTo(nx + i * (nw / 6), ny); g.lineTo(nx + i * (nw / 6), ny + nh); g.stroke();
    }
    drawNavMap(g, nx, ny, nw, nh);
    // LKW-Pfeil + Zielvektor
    const pxc = nx + nw * 0.5, pyc = ny + nh * 0.72;
    g.fillStyle = '#facc15';
    g.beginPath(); g.moveTo(pxc, pyc - 22); g.lineTo(pxc + 16, pyc + 16); g.lineTo(pxc, pyc + 8); g.lineTo(pxc - 16, pyc + 16); g.closePath(); g.fill();
    txt(g, (typeof NAV !== 'undefined' && NAV.tgt && NAV.hint) || 'KEIN ZIEL', nx + 16, ny + 22, '#38bdf8', 19, 'left');

    // Fahrzeug-Telemetrie (Tank, AdBlue, Luftdruck 1 & 2, Kühlwasser, Öl, Volt)
    const tx = mx + 474, ty = my + 166, tw = 310;
    drawBar(g, tx, ty + 18, tw, 24, st.fuel, 'DIESEL', `${Math.round(st.fuel * 100)}%`, '#38bdf8');
    drawBar(g, tx, ty + 74, tw, 24, st.adblue, 'ADBLUE', `${Math.round(st.adblue * 100)}%`, '#60a5fa');
    drawBar(g, tx, ty + 130, tw * 0.48, 22, st.air1 / 12, 'AIR 1', `${st.air1.toFixed(1)}b`, '#22c55e');
    drawBar(g, tx + tw * 0.52, ty + 130, tw * 0.48, 22, st.air2 / 12, 'AIR 2', `${st.air2.toFixed(1)}b`, '#22c55e');
    drawBar(g, tx, ty + 184, tw * 0.48, 22, st.temp / 130, 'TEMP', `${Math.round(st.temp)}°C`, '#f59e0b');
    drawBar(g, tx + tw * 0.52, ty + 184, tw * 0.48, 22, st.volt / 32, 'BATT', `${st.volt.toFixed(1)}V`, '#a78bfa');

    // Kontrollleuchten-Zeile
    const ly = my + 448;
    drawLamp(g, mx + 24, ly, 120, 44, st.brake, '#ef4444', 'PARK');
    drawLamp(g, mx + 154, ly, 120, 44, st.abs, '#f59e0b', 'ABS');
    drawLamp(g, mx + 284, ly, 120, 44, st.esp, '#f59e0b', 'ESP');
    drawLamp(g, mx + 414, ly, 120, 44, st.retarder > 0, '#38bdf8', 'RETARD');
    drawLamp(g, mx + 544, ly, 120, 44, st.diffLock, '#ef4444', 'DIFF');
    drawLamp(g, mx + 674, ly, 110, 44, st.highBeam, '#3b82f6', 'BEAM');

    txt(g, 'V = Außenansicht · Maus = Umschauen · ' + st.trailer, W * 0.5, H - 36, '#94a3b8', 22);

    res.tex.needsUpdate = true;
  }

  function buildTruckCabin(root, variantKey) {
    const V = VARIANTS[variantKey] || VARIANTS.truck;
    const grp = new THREE.Group();
    grp.visible = false;

    const dashTex = noiseTex(V.dashHex, 2400, 12, 4);
    const trimTex = noiseTex(V.trimHex, 1200, 0, 2);
    const seatTex = noiseTex(V.seatHex, 1600, 18, 2);

    const dashMat = new THREE.MeshStandardMaterial({ map: dashTex, roughness: 0.78, metalness: 0.18 });
    const trimMat = new THREE.MeshStandardMaterial({ map: trimTex, roughness: 0.55, metalness: 0.35 });
    const seatMat = new THREE.MeshStandardMaterial({ map: seatTex, roughness: 0.88, metalness: 0.05 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.9 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x93c5fd, roughness: 0.08, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide });

    const [ex, ey, ez] = V.eye;
    const hw = V.hw;
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.userData.noShadow = true;
      grp.add(m);
      return m;
    };

    // Boden, Seitenwände, Dachhimmel & Rückwand/Schlafkoje
    add(new THREE.BoxGeometry(V.len, 0.08, hw * 2), dashMat, ex - 0.35, ey - 1.32, 0);
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(V.len, 0.86, 0.07), dashMat, ex - 0.1, ey - 0.88, s * hw);   // Tür bis zur Fensterkante
      // Seitenspiegel-Halter & Glas
      add(new THREE.BoxGeometry(0.06, 0.64, 0.4), trimMat, 2.76, 2.95, s * 1.5, 0, -s * 0.35, 0);   // Gehäuse hinter dem Spiegelglas aus cockpit.js
      add(new THREE.BoxGeometry(0.6, 0.04, 0.04), trimMat, 2.55, 3.15, s * 1.38);
    }
    add(new THREE.BoxGeometry(V.len * 0.95, 0.07, hw * 2), trimMat, ex - 0.45, ey + 0.68, 0);
    add(new THREE.BoxGeometry(0.12, V.h, hw * 2), dashMat, ex - V.len * 0.55, ey - 0.15, 0);
    if (V.hasBunk) {
      add(new THREE.BoxGeometry(0.75, 0.18, hw * 1.72), seatMat, ex - V.len * 0.42, ey - 0.95, 0);
    }

    // Windschutzscheibe & A-Säulen
    const frontX = ex + 1.05;
    add(new THREE.PlaneGeometry(hw * 1.94, 1.18), glassMat, frontX, ey + 0.14, 0, 0, -Math.PI / 2, 0);
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(0.11, 1.35, 0.11), dashMat, frontX - 0.04, ey + 0.14, s * (hw - 0.04), 0, 0, 0.12);
    }

    // Armaturenbrett + Blendschutz + hochauflösendes Kombiinstrument
    const dashY = ey - 0.42;
    add(new THREE.BoxGeometry(0.44, 0.62, hw * 1.96), dashMat, frontX - 0.12, dashY - 0.27, 0);
    add(new THREE.BoxGeometry(0.54, 0.04, hw * 1.92), trimMat, frontX - 0.15, dashY + 0.06, 0);

    const res = getPanelRes(variantKey);
    const panelW = 1.5, panelH = panelW * (res.canvas.height / res.canvas.width);
    const panel = add(new THREE.PlaneGeometry(panelW, panelH), res.mat, frontX - 0.35, dashY - 0.25, -0.09);   // Tacho genau hinter dem Lenkrad
    panel.rotation.y = -Math.PI / 2;

    // Mittelkonsole mit Schalterwand & CB-Funk
    add(new THREE.BoxGeometry(0.6, 0.36, 0.4), trimMat, frontX - 0.6, ey - 1.12, 0);
    const cb = add(new THREE.BoxGeometry(0.24, 0.09, 0.22), dashMat, frontX - 0.4, ey - 0.89, 0);
    cb.userData.cb = true;

    // Fahrersitz mit Rückenlehne & Kopfstütze
    const seatX = ex - 0.48, seatZ = ez;
    add(new THREE.BoxGeometry(0.56, 0.14, 0.58), seatMat, seatX, ey - 0.72, seatZ);
    add(new THREE.BoxGeometry(0.14, 0.72, 0.56), seatMat, seatX - 0.25, ey - 0.36, seatZ, 0, 0, -0.14);
    add(new THREE.BoxGeometry(0.12, 0.22, 0.32), trimMat, seatX - 0.28, ey + 0.08, seatZ);

    // Lenksäule & 4-Speichen-Lenkrad (wird animiert)
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(ex + 0.5, ey - 0.66, ez);
    wheelGroup.rotation.z = -0.36;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.032, 12, 28), dashMat);
    rim.rotation.y = Math.PI / 2;
    wheelGroup.add(rim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.06, 16), trimMat);
    hub.rotation.z = Math.PI / 2;
    wheelGroup.add(hub);
    for (const ang of [0.35, -0.35, 2.75, -2.75]) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.045, 0.22), chromeMat);
      spoke.position.set(0, Math.sin(ang) * 0.12, Math.cos(ang) * 0.12);
      spoke.rotation.x = -ang;
      wheelGroup.add(spoke);
    }
    const wheelTilt = wheelGroup, spin = new THREE.Group(); while (wheelTilt.children.length) spin.add(wheelTilt.children[0]); wheelTilt.add(spin); grp.add(wheelTilt);   // dreht um die geneigte Lenksäule

    // Pedale (Gas, Bremse, Kupplung)
    for (const [pz, pName] of [[ez + 0.16, 'gas'], [ez + 0.02, 'brake'], [ez - 0.12, 'clutch']]) {
      add(new THREE.BoxGeometry(0.05, 0.16, 0.09), chromeMat, ex + 0.72, ey - 1.08, pz, 0, 0, 0.45);
    }

    grp.userData.wheel = spin;
    root.add(grp);
    return grp;
  }

  // Außenteile und alten Innenraum verstecken bzw. genau so wiederherstellen, wie sie waren (Spiegelgläser und Räder bleiben)
  function showPit(m, on) {
    m.tkPit.visible = on;
    if (on && !m.tkHidden) { m.tkHidden = []; for (const o of m.root.children) if (o !== m.tkPit && !(m.mirs || []).includes(o) && o.visible) { o.visible = false; m.tkHidden.push(o); } }
    else if (!on && m.tkHidden) { for (const o of m.tkHidden) o.visible = true; m.tkHidden = null; }
  }
  function leaveTruckPit() {
    if (!S.on) return;
    S.on = false; document.body.classList.remove('kzTruckPit');
    const v = vehicles[S.v];
    if (v && v.mesh.tkPit) { showPit(v.mesh, false); if (v.mesh.dash) v.mesh.dash.visible = false; }
  }

  addEventListener('keydown', e => {
    if (e.code !== 'KeyV' || !isTruck() || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) return;
    e.stopPropagation(); if (!e.repeat && window.egoToggle) egoToggle();   // V = gleiche Umschaltung wie C (nicht zugleich Messer)
  }, true);

  const prevEgo = window.egoCam;
  window.egoCam = function (dt) {
    if (S.on) { const o = vehicles[S.v]; if (o && o.mesh.tkPit) showPit(o.mesh, false); }   // solange cockpit.js die Spiegel zeichnet: LKW von außen sichtbar
    if (running && isTruck()) { if (S.ent !== ride.v) { S.ent = ride.v; if (!TOUCH) ride.ego = true; } }   // Einsteigen: gleich ins Cockpit (Handy: Außenansicht)
    else S.ent = -1;
    if (prevEgo) prevEgo(dt);
    const v = vehicles[ride.v], m = v && v.mesh;
    if (!running || !isTruck() || !ride.ego || !m || !m.root || v.wreck) return leaveTruckPit();
    if (S.on && S.v !== ride.v) leaveTruckPit();

    const variantKey = 'truck', V = VARIANTS[variantKey];
    if (!S.on) { S.on = true; document.body.classList.add('kzTruckPit'); S.v = ride.v; S.lastPos = ride.pos.clone(); showMsg('🚛 LKW-Cockpit · V = Außenansicht'); }
    if (!m.tkPit) m.tkPit = buildTruckCabin(m.root, variantKey);
    showPit(m, true);
    if (typeof riderAiming !== 'function' || !riderAiming()) camera.position.add(EYE.set(V.eye[0] - 1.55, V.eye[1] - 2.98, 0).applyQuaternion(m.root.quaternion));   // Sitz etwas weiter vorne als die alte Ansicht
    camera.updateMatrixWorld();
    m.tkPit.userData.wheel.rotation.x = -(ride.steerS || 0) * 2.4;

    // Kilometerstand, Tank, AdBlue
    const dKm = Math.min(5, ride.pos.distanceTo(S.lastPos)) / 1000; S.lastPos.copy(ride.pos);
    S.odoKm += dKm; S.tripKm += dKm; S.fuel = Math.max(0.04, S.fuel - dKm * 0.00032); S.adblue = Math.max(0.08, S.adblue - dKm * 0.00014);

    const now = performance.now();
    if (now - S.tDraw < 125) return;
    S.tDraw = now;
    const sp = ride.speed || 0, kmh = Math.abs(sp) * 3.6, thr = ride.thr || 0, st = ride.steerS || 0, k = kmh / 13.5;
    const man = typeof gbxActive === 'function' && gbxActive(), TT = window.KZ_TRUCKTUNE, lim = TT ? TT.TUNE[TT.stage(ride.v)].v : 90;
    const rpm = man ? 600 + ((ride.rpm || 900) - 900) / 6300 * 1700 : kmh < 2 ? 600 + Math.max(0, thr) * 500 : 950 + (k % 1) * 750 + (kmh < 13.5 ? -200 : 0);
    const gearLabel = man ? (ride.gear < 0 ? 'R' : ride.gear ? String(ride.gear) : 'N') : sp < -0.4 ? 'R' : kmh < 2 ? 'N' : 'A' + Math.min(12, 1 + Math.floor(k));
    const tr = window.KZ_TRUCK && KZ_TRUCK.TR, hang = tr && tr.att === ride.v, blink = Math.abs(st) > 0.45 && kmh > 2 && kmh < 50 && now % 800 < 450;
    drawTruckDashboard(variantKey, {
      kmh, rpm, gearLabel, lim, trailer: hang ? 'Auflieger ' + Math.round((1 - tr.dmg) * 100) + ' %' : 'ohne Auflieger',
      fuelRate: kmh < 2 ? 1.4 : 20 + kmh / V.maxKmh * 14 + Math.max(0, thr) * 10 + (hang ? 6 : 0),
      odoKm: S.odoKm, fuel: S.fuel, adblue: S.adblue, air1: S.air1, air2: S.air2, temp: S.temp, volt: S.volt,
      brake: kmh < 1 && thr <= 0, abs: thr < 0 && kmh > 60, esp: (ride.slip || 0) > 0.2,
      retarder: thr < 0 && kmh > 25 ? 1 : 0, diffLock: S.diffLock, highBeam: S.highBeam, blinker: blink ? Math.sign(st) : 0
    });
  };
  const EYE = new THREE.Vector3();
  window.KZ_TRUCK_COCKPIT = S;
})();
