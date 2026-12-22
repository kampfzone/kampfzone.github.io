'use strict';
/* ======================= Realistische, unterschiedliche Cockpits für alle 3 Propellerflugzeuge =======================
   - 'plane' (Kleinflugzeug): Klassisches Analog-Cockpit ("Six-Pack" Rundinstrumente, Kompass, Push-Pull-Knöpfe)
   - 'p2'    (Kranich):       Modernes Regional-Turboprop-Glascockpit (3 Displays, 2-Motor-Konsole, Overhead)
   - 'p4'    (Albatros):      Schweres Frachter-Cockpit (Oliv/Anthrazit, 4-Motor-EICAS, HUD-Rahmen, massives Overhead)
   Kamera sitzt im Cockpit und neigt/rollt mit dem Flugzeug, Maus schaut frei (V = Cockpit/Außen). */
(function () {
  if (typeof vehicles === 'undefined') return;
  const S = { on: false, pref: false, ent: -1, v: -1, rel: 0, py: null, vs: 0, tDraw: 0 };
  try { S.pref = localStorage.getItem('kz_planeEgo') === '1'; } catch (e) {}
  const BPL = () => window.BIGPLANE || {};
  const isPlane = () => ride.v >= 0 && ride.kind === 'plane' && ride.ctype !== 'jet';
  const EYE = { plane: [1.1, 1.95, -0.25], p2: [5.4, 2.25, -0.35], p4: [9.6, 4.35, -0.55] };

  const css = document.createElement('style');
  css.textContent = `body.kzPlaneEgo #cross,body.kzPlaneEgo #ammoBox,body.kzPlaneEgo #rideHint,body.kzPlaneEgo #speedo{display:none!important}`;
  document.head.appendChild(css);

  // Jedes Flugzeug bekommt sein eigenes Canvas + Textur + Material
  const CANVASES = {};
  function getPanelRes(type) {
    if (CANVASES[type]) return CANVASES[type];
    const c = document.createElement('canvas');
    c.width = type === 'p4' ? 1800 : 1600;
    c.height = type === 'plane' ? 620 : 600;
    const ctx = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    return (CANVASES[type] = { canvas: c, g: ctx, tex, mat });
  }

  // Prozedurale Oberflächen-Texturen (Metall, Leder, Overhead) für mehr Realismus
  function noiseTex(baseHex, grain, lines) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < grain; i++) {
      const a = Math.random() * 0.08;
      ctx.fillStyle = Math.random() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 1.4})`;
      ctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
    }
    if (lines) {
      ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1;
      for (let y = 0; y < 128; y += lines) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(128, y); ctx.stroke(); }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3);
    t.encoding = THREE.sRGBEncoding;
    return t;
  }

  const MATS = {
    leather: new THREE.MeshStandardMaterial({ map: noiseTex('#17191c', 1800, 0), roughness: 0.92, metalness: 0.05 }),
    beige:   new THREE.MeshStandardMaterial({ map: noiseTex('#4a463f', 900, 0), roughness: 0.78, metalness: 0.05 }),
    alu:     new THREE.MeshStandardMaterial({ map: noiseTex('#30363e', 1200, 16), roughness: 0.45, metalness: 0.55 }),
    darkAlu: new THREE.MeshStandardMaterial({ map: noiseTex('#1e2227', 1200, 32), roughness: 0.55, metalness: 0.45 }),
    olive:   new THREE.MeshStandardMaterial({ map: noiseTex('#2b312a', 1400, 24), roughness: 0.7, metalness: 0.3 }),
    chrome:  new THREE.MeshStandardMaterial({ color: 0xbec5cc, roughness: 0.2, metalness: 0.9 }),
    grip:    new THREE.MeshStandardMaterial({ color: 0x101113, roughness: 0.85, metalness: 0.1 }),
    hud:     new THREE.MeshBasicMaterial({ color: 0x20ff70, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }),
    hudRim:  new THREE.MeshStandardMaterial({ color: 0x1b2024, roughness: 0.5, metalness: 0.6 }),
  };

  const deg = Math.PI / 180;
  const MAG = '#ff4fe0', CY = '#3fe0ff', GRN = '#4cff6a', AMB = '#ffb020', RED = '#ff4030';

  function txt(g, t, x, y, col, size, align = 'center', bold = true) {
    g.fillStyle = col; g.font = `${bold ? 'bold ' : ''}${size}px Arial`;
    g.textAlign = align; g.textBaseline = 'middle'; g.fillText(t, x, y);
  }
  function screen(g, x, y, w, h, frameCol = '#2c3138') {
    g.fillStyle = '#090b0d'; g.fillRect(x - 14, y - 14, w + 28, h + 28);
    g.strokeStyle = frameCol; g.lineWidth = 4; g.strokeRect(x - 12, y - 12, w + 24, h + 24);
    g.fillStyle = '#030508'; g.fillRect(x, y, w, h);
    g.fillStyle = '#555c66';
    for (const [sx, sy] of [[x - 8, y - 8], [x + w + 8, y - 8], [x - 8, y + h + 8], [x + w + 8, y + h + 8]]) {
      g.beginPath(); g.arc(sx, sy, 3.2, 0, 7); g.fill();
    }
  }

  /* ========================================================================
     1) KLEINFLUGZEUG (Cessna-Stil): Klassische Rundinstrumente ("Six-Pack")
     ======================================================================== */
  function dialFrame(g, cx, cy, r, label) {
    g.fillStyle = 'rgba(0,0,0,0.6)'; g.beginPath(); g.arc(cx + 4, cy + 5, r + 6, 0, 7); g.fill();
    g.fillStyle = '#141618'; g.beginPath(); g.arc(cx, cy, r + 8, 0, 7); g.fill();
    g.strokeStyle = '#3a3f46'; g.lineWidth = 4; g.stroke();
    g.fillStyle = '#606670';
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      g.beginPath(); g.arc(cx + sx * r * 0.88, cy + sy * r * 0.88, 3.5, 0, 7); g.fill();
    }
    g.fillStyle = '#0f1215'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
    if (label) txt(g, label, cx, cy + r * 0.56, '#8d96a0', 14);
  }
  function dialGlass(g, cx, cy, r) {
    const gr = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    gr.addColorStop(0, 'rgba(255,255,255,0.12)');
    gr.addColorStop(0.45, 'rgba(255,255,255,0.01)');
    gr.addColorStop(1, 'rgba(0,0,0,0.25)');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
  }
  function needle(g, cx, cy, ang, len, col = '#ffffff', w = 4) {
    g.save(); g.translate(cx, cy); g.rotate(ang);
    g.fillStyle = col; g.beginPath(); g.moveTo(-w, 16); g.lineTo(0, -len); g.lineTo(w, 16); g.closePath(); g.fill();
    g.fillStyle = '#222'; g.beginPath(); g.arc(0, 0, w * 1.9, 0, 7); g.fill();
    g.restore();
  }

  function drawCessnaPanel(g, W, H, st, nav) {
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#323437'); bg.addColorStop(0.5, '#25272a'); bg.addColorStop(1, '#191b1d');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.fillStyle = '#141618'; g.fillRect(0, 0, W, 16);
    g.fillStyle = '#484c52'; g.fillRect(0, 16, W, 3);

    const r = 104, row1 = 175, row2 = 435;
    const cols = [230, 485, 740];

    {
      const cx = cols[0], cy = row1; dialFrame(g, cx, cy, r, 'KM/H');
      const vMin = 40, vMax = 260, a0 = -135 * deg, span = 270 * deg;
      const arc = (v1, v2, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.arc(cx, cy, r - 12, a0 + (v1 - vMin) / (vMax - vMin) * span - Math.PI / 2, a0 + (v2 - vMin) / (vMax - vMin) * span - Math.PI / 2); g.stroke(); };
      arc(st.P.stall * 3.6, st.P.stall * 1.55 * 3.6, '#eaeaea', 7);
      arc(st.P.stall * 1.2 * 3.6, st.P.vmax * 3.6, GRN, 7);
      arc(st.P.vmax * 3.6, 260, RED, 9);
      for (let v = 40; v <= 260; v += 10) {
        const a = a0 + (v - vMin) / (vMax - vMin) * span - Math.PI / 2, big = v % 40 === 0;
        g.strokeStyle = '#fff'; g.lineWidth = big ? 3 : 1.5;
        g.beginPath(); g.moveTo(cx + Math.cos(a) * (r - (big ? 24 : 18)), cy + Math.sin(a) * (r - (big ? 24 : 18))); g.lineTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6)); g.stroke();
        if (big) txt(g, String(v), cx + Math.cos(a) * (r - 38), cy + Math.sin(a) * (r - 38), '#eef', 17);
      }
      txt(g, 'AIRSPEED', cx, cy - 34, '#b8c0c8', 13);
      const vv = Math.max(vMin, Math.min(vMax, st.kmh));
      needle(g, cx, cy, a0 + (vv - vMin) / (vMax - vMin) * span, r - 22, st.stall ? RED : '#fff', 4);
      dialGlass(g, cx, cy, r);
    }

    {
      const cx = cols[1], cy = row1; dialFrame(g, cx, cy, r, '');
      g.save(); g.beginPath(); g.arc(cx, cy, r - 6, 0, 7); g.clip();
      g.translate(cx, cy); g.rotate(st.roll);
      const off = st.pitch / deg * 3.1;
      g.fillStyle = '#2570c9'; g.fillRect(-r * 2, -r * 2 + off, r * 4, r * 2);
      g.fillStyle = '#8b5222'; g.fillRect(-r * 2, off, r * 4, r * 2);
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(-r * 2, off); g.lineTo(r * 2, off); g.stroke();
      for (const p of [-20, -10, 10, 20]) {
        const y = off - p * 3.1, w = p % 20 === 0 ? 44 : 24;
        g.beginPath(); g.moveTo(-w, y); g.lineTo(w, y); g.stroke();
      }
      g.restore();
      g.strokeStyle = '#ff9810'; g.lineWidth = 6;
      g.beginPath(); g.moveTo(cx - 56, cy); g.lineTo(cx - 18, cy); g.moveTo(cx + 18, cy); g.lineTo(cx + 56, cy); g.stroke();
      g.fillStyle = '#ff9810'; g.beginPath(); g.arc(cx, cy, 5, 0, 7); g.fill();
      dialGlass(g, cx, cy, r);
    }

    {
      const cx = cols[2], cy = row1; dialFrame(g, cx, cy, r, 'METER');
      for (let i = 0; i < 50; i++) {
        const a = i / 50 * Math.PI * 2 - Math.PI / 2, big = i % 5 === 0;
        g.strokeStyle = '#fff'; g.lineWidth = big ? 3 : 1.5;
        g.beginPath(); g.moveTo(cx + Math.cos(a) * (r - (big ? 22 : 14)), cy + Math.sin(a) * (r - (big ? 22 : 14))); g.lineTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6)); g.stroke();
        if (big) txt(g, String(i / 5), cx + Math.cos(a) * (r - 36), cy + Math.sin(a) * (r - 36), '#fff', 19);
      }
      txt(g, 'ALT', cx, cy - 34, '#b8c0c8', 13);
      txt(g, Math.round(st.alt) + ' m', cx, cy + 32, '#cfd6de', 18);
      needle(g, cx, cy, (st.alt / 1000) * Math.PI * 2, r - 44, '#fff', 6);
      needle(g, cx, cy, ((st.alt % 100) / 100) * Math.PI * 2, r - 18, '#fff', 3);
      dialGlass(g, cx, cy, r);
    }

    {
      const cx = cols[0], cy = row2; dialFrame(g, cx, cy, r, 'TURN COORD');
      g.strokeStyle = '#fff'; g.lineWidth = 3;
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * 62, cy - 8); g.lineTo(cx + s * 78, cy - 8); g.stroke(); }
      txt(g, 'L', cx - 68, cy + 16, '#cfd6de', 16); txt(g, 'R', cx + 68, cy + 16, '#cfd6de', 16);
      g.fillStyle = '#d8e0e8'; g.fillRect(cx - 48, cy + 28, 96, 16);
      const ball = Math.max(-34, Math.min(34, st.roll * 18));
      g.fillStyle = '#111'; g.beginPath(); g.arc(cx + ball, cy + 36, 7.5, 0, 7); g.fill();
      g.strokeStyle = '#111'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - 9, cy + 28); g.lineTo(cx - 9, cy + 44); g.moveTo(cx + 9, cy + 28); g.lineTo(cx + 9, cy + 44); g.stroke();
      g.save(); g.translate(cx, cy - 10); g.rotate(-st.roll * 0.65);   // Flugzeugsymbol kippt mit dem Flugzeug (Gegenrichtung zum Horizont)
      g.fillStyle = '#fff'; g.fillRect(-46, -3, 92, 6); g.fillRect(-4, -18, 8, 18);
      g.restore();
      dialGlass(g, cx, cy, r);
    }

    {
      const cx = cols[1], cy = row2; dialFrame(g, cx, cy, r, '');
      const hdgDeg = ((st.hdg / deg) % 360 + 360) % 360;
      g.save(); g.translate(cx, cy); g.rotate(-st.hdg);
      for (let d = 0; d < 360; d += 10) {
        const a = d * deg - Math.PI / 2, big = d % 30 === 0;
        g.strokeStyle = '#fff'; g.lineWidth = big ? 3 : 1.5;
        g.beginPath(); g.moveTo(Math.cos(a) * (r - (big ? 22 : 14)), Math.sin(a) * (r - (big ? 22 : 14))); g.lineTo(Math.cos(a) * (r - 6), Math.sin(a) * (r - 6)); g.stroke();
        if (big) {
          g.save(); g.translate(Math.cos(a) * (r - 36), Math.sin(a) * (r - 36)); g.rotate(a + Math.PI / 2);
          txt(g, { 0: 'N', 90: 'O', 180: 'S', 270: 'W' }[d] || String(d / 10), 0, 0, d === 0 ? RED : '#fff', 19);
          g.restore();
        }
      }
      g.restore();
      if (nav) {
        const br = nav.crs - st.hdg;
        g.save(); g.translate(cx, cy); g.rotate(br);
        g.fillStyle = AMB; g.beginPath(); g.moveTo(0, -r + 12); g.lineTo(10, -r + 32); g.lineTo(-10, -r + 32); g.closePath(); g.fill();
        g.restore();
      }
      g.fillStyle = '#ff9810'; g.beginPath(); g.moveTo(cx, cy - 26); g.lineTo(cx + 8, cy + 14); g.lineTo(cx - 8, cy + 14); g.closePath(); g.fill();
      txt(g, String(Math.round(hdgDeg)).padStart(3, '0') + '°', cx, cy + 52, '#fff', 17);
      dialGlass(g, cx, cy, r);
    }

    {
      const cx = cols[2], cy = row2; dialFrame(g, cx, cy, r, 'M/S');
      for (let v = -10; v <= 10; v += 2) {
        const a = Math.PI + (v / 10) * (Math.PI * 0.8);
        g.strokeStyle = '#fff'; g.lineWidth = v === 0 ? 3 : 2;
        g.beginPath(); g.moveTo(cx + Math.cos(a) * (r - 22), cy + Math.sin(a) * (r - 22)); g.lineTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6)); g.stroke();
        if (v % 4 === 0) txt(g, String(Math.abs(v)), cx + Math.cos(a) * (r - 36), cy + Math.sin(a) * (r - 36), '#fff', 17);
      }
      txt(g, 'UP', cx - 32, cy - 42, '#9aa4b0', 13); txt(g, 'DN', cx - 32, cy + 42, '#9aa4b0', 13);
      const vs = Math.max(-10, Math.min(10, st.vs));
      needle(g, cx, cy, -Math.PI / 2 + (vs / 10) * (Math.PI * 0.8), r - 20, vs < -4.5 ? RED : '#fff', 4);
      dialGlass(g, cx, cy, r);
    }

    const rx = 900, rw = 370;
    g.fillStyle = '#101214'; g.fillRect(rx, 46, rw, H - 92);
    g.strokeStyle = '#383d45'; g.lineWidth = 3; g.strokeRect(rx, 46, rw, H - 92);
    const box = (y, h, title, val1, val2, col) => {
      g.fillStyle = '#1b1e22'; g.fillRect(rx + 12, y, rw - 24, h);
      g.strokeStyle = '#2d323a'; g.lineWidth = 2; g.strokeRect(rx + 12, y, rw - 24, h);
      txt(g, title, rx + 26, y + 20, '#8d96a0', 14, 'left');
      g.fillStyle = '#07090b'; g.fillRect(rx + 24, y + 34, rw - 48, 44);
      txt(g, val1, rx + 42, y + 56, col, 26, 'left');
      if (val2) txt(g, val2, rx + rw - 42, y + 56, '#ff9830', 22, 'right');
    };
    box(62, 92, 'COM 1 / NAV 1', '118.450', '121.500', '#ff6a30');
    box(168, 92, 'TRANSPONDER', 'SQUAWK 7000', 'ALT', '#ffaa20');
    g.fillStyle = '#0b1418'; g.fillRect(rx + 12, 276, rw - 24, 180);
    g.strokeStyle = '#3c4850'; g.lineWidth = 2; g.strokeRect(rx + 12, 276, rw - 24, 180);
    txt(g, 'GPS / FLUGNAVI', rx + 26, 298, CY, 15, 'left');
    if (nav) {
      txt(g, nav.name.slice(0, 22), rx + rw / 2, 332, '#fff', 19);
      txt(g, nav.dist > 1000 ? (nav.dist / 1000).toFixed(1) + ' km' : Math.round(nav.dist) + ' m', rx + rw / 2, 368, GRN, 28);
      txt(g, 'Kurs ' + String(Math.round(((nav.crs / deg) % 360 + 360) % 360)).padStart(3, '0') + '° · Bahn ' + nav.rwName, rx + rw / 2, 404, AMB, 17);
      txt(g, nav.tip.slice(0, 32), rx + rw / 2, 434, nav.tipCol, 14);
    } else {
      txt(g, 'KEIN FLUGFELD', rx + rw / 2, 366, '#6d7782', 20);
    }
    const swNames = ['BAT', 'ALT', 'AVION', 'NAV', 'STROBE', 'LAND'];
    for (let i = 0; i < swNames.length; i++) {
      const sx = rx + 28 + i * 56, sy = 490;
      g.fillStyle = '#25292e'; g.fillRect(sx - 12, sy - 10, 24, 38);
      g.fillStyle = i < 4 ? '#cfd6de' : '#80868e'; g.fillRect(sx - 5, sy - 6, 10, 18);
      txt(g, swNames[i], sx, sy + 44, '#9aa4b0', 12);
    }

    {
      const cx = 1435, cy = 190; dialFrame(g, cx, cy, 96, 'RPM');
      const rpm = st.on ? 700 + st.thr * 2000 : 0;
      for (let i = 0; i <= 30; i += 5) {
        const a = -135 * deg + (i / 30) * 270 * deg - Math.PI / 2;
        g.strokeStyle = i >= 26 ? RED : '#fff'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(cx + Math.cos(a) * 76, cy + Math.sin(a) * 76); g.lineTo(cx + Math.cos(a) * 88, cy + Math.sin(a) * 88); g.stroke();
        txt(g, String(i), cx + Math.cos(a) * 62, cy + Math.sin(a) * 62, '#fff', 16);
      }
      needle(g, cx, cy, -135 * deg + (Math.min(3000, rpm) / 3000) * 270 * deg, 74, '#fff', 4);
      txt(g, Math.round(rpm / 10) * 10, cx, cy + 30, '#cfd6de', 18);
      dialGlass(g, cx, cy, 96);
    }
    const lamp = (y, on, col, label) => {
      g.fillStyle = on ? col : '#181a1d'; g.fillRect(1320, y, 230, 42);
      g.strokeStyle = '#383e46'; g.lineWidth = 2; g.strokeRect(1320, y, 230, 42);
      txt(g, label, 1435, y + 21, on ? '#000' : '#555e68', 16);
    };
    lamp(335, st.stall, RED, 'STALL WARN');
    lamp(388, st.low, AMB, 'LOW ALTITUDE');
    lamp(441, st.brake, RED, 'PARKING BRAKE');
    lamp(494, true, GRN, 'GEAR DOWN');
    txt(g, 'V = Ansicht · Maus = umschauen', 1435, 565, '#6c7580', 14, 'center', false);
  }

  /* ========================================================================
     2) KRANICH (2-mot. Turboprop): Modernes Regional-Glascockpit (3 Displays)
     ======================================================================== */
  function pfd(g, x0, y0, W, H, st, nav, accent = '#2c3138') {
    screen(g, x0, y0, W, H, accent);
    const cx = x0 + W * 0.5, cy = y0 + H * 0.47, aw = W * 0.56, ah = H * 0.68, PPD = 7;
    g.save(); g.beginPath(); g.rect(cx - aw / 2, cy - ah / 2, aw, ah); g.clip();
    g.translate(cx, cy); g.rotate(st.roll); const off = st.pitch / deg * PPD;
    g.fillStyle = '#1d6ad6'; g.fillRect(-aw * 2, -aw * 2 + off, aw * 4, aw * 2);
    g.fillStyle = '#75461a'; g.fillRect(-aw * 2, off, aw * 4, aw * 2);
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(-aw * 2, off); g.lineTo(aw * 2, off); g.stroke();
    g.lineWidth = 2;
    for (let p = -30; p <= 30; p += 5) {
      if (!p) continue; const y = off - p * PPD, w = p % 10 ? 40 : 90;
      g.beginPath(); g.moveTo(-w / 2, y); g.lineTo(w / 2, y); g.stroke();
      if (!(p % 10)) { txt(g, String(Math.abs(p)), -w / 2 - 20, y, '#fff', 18); txt(g, String(Math.abs(p)), w / 2 + 20, y, '#fff', 18); }
    }
    g.restore();
    const rr = ah * 0.46; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, rr, -Math.PI / 2 - 60 * deg, -Math.PI / 2 + 60 * deg); g.stroke();
    const tri = -Math.PI / 2 + st.roll; g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(cx + Math.cos(tri) * (rr - 2), cy + Math.sin(tri) * (rr - 2)); g.lineTo(cx + Math.cos(tri - 0.06) * (rr - 22), cy + Math.sin(tri - 0.06) * (rr - 22)); g.lineTo(cx + Math.cos(tri + 0.06) * (rr - 22), cy + Math.sin(tri + 0.06) * (rr - 22)); g.fill();
    g.fillStyle = '#ffd23a'; g.strokeStyle = '#000'; g.lineWidth = 2;
    for (const s of [-1, 1]) { g.beginPath(); g.rect(cx + s * 40 - (s < 0 ? 70 : 0), cy - 5, 70, 10); g.fill(); g.stroke(); }
    g.beginPath(); g.rect(cx - 6, cy - 6, 12, 12); g.fill(); g.stroke();
    const tw = 92, tx = x0 + 12, PPK = 3.2;
    g.fillStyle = 'rgba(42,48,58,.88)'; g.fillRect(tx, cy - ah / 2, tw, ah);
    g.save(); g.beginPath(); g.rect(tx, cy - ah / 2, tw, ah); g.clip();
    const vs0 = st.P.stall * 3.6;
    g.fillStyle = '#e03a2a'; g.fillRect(tx + tw - 10, cy - (vs0 - st.kmh) * PPK, 10, 2000);
    g.fillStyle = '#ddd'; g.fillRect(tx + tw - 10, cy - (vs0 * 1.6 - st.kmh) * PPK, 10, vs0 * 0.6 * PPK);
    g.fillStyle = GRN; g.fillRect(tx + tw - 10, cy - (st.P.vmax * 3.6 - st.kmh) * PPK, 10, (st.P.vmax * 3.6 - vs0 * 1.6) * PPK);
    g.strokeStyle = '#fff'; g.lineWidth = 2;
    for (let v = Math.floor((st.kmh - 80) / 10) * 10; v < st.kmh + 80; v += 10) {
      if (v < 0) continue; const y = cy - (v - st.kmh) * PPK;
      g.beginPath(); g.moveTo(tx + tw - 24, y); g.lineTo(tx + tw - 10, y); g.stroke();
      if (!(v % 20)) txt(g, String(v), tx + tw - 32, y, '#fff', 20, 'right');
    }
    g.restore();
    g.fillStyle = '#000'; g.strokeStyle = '#fff'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(tx, cy - 20); g.lineTo(tx + tw - 8, cy - 20); g.lineTo(tx + tw + 4, cy); g.lineTo(tx + tw - 8, cy + 20); g.lineTo(tx, cy + 20); g.closePath(); g.fill(); g.stroke();
    txt(g, String(Math.round(st.kmh)), tx + tw / 2 - 4, cy, st.stall ? RED : '#fff', 28);
    txt(g, 'km/h', tx + tw / 2, cy - ah / 2 - 16, CY, 18);
    const ax = x0 + W - 12 - tw - 34, PPM = 1.6;
    g.fillStyle = 'rgba(42,48,58,.88)'; g.fillRect(ax, cy - ah / 2, tw, ah);
    g.save(); g.beginPath(); g.rect(ax, cy - ah / 2, tw, ah); g.clip(); g.strokeStyle = '#fff'; g.lineWidth = 2;
    for (let a = Math.floor((st.alt - 140) / 10) * 10; a < st.alt + 140; a += 10) {
      const y = cy - (a - st.alt) * PPM;
      g.beginPath(); g.moveTo(ax, y); g.lineTo(ax + (a % 50 ? 10 : 18), y); g.stroke();
      if (!(a % 50)) txt(g, String(a), ax + 24, y, '#fff', 20, 'left');
    }
    g.restore();
    g.fillStyle = '#000'; g.beginPath(); g.moveTo(ax + tw, cy - 20); g.lineTo(ax + 8, cy - 20); g.lineTo(ax - 4, cy); g.lineTo(ax + 8, cy + 20); g.lineTo(ax + tw, cy + 20); g.closePath(); g.fill(); g.stroke();
    txt(g, String(Math.round(st.alt)), ax + tw / 2 + 4, cy, '#fff', 26);
    txt(g, 'm', ax + tw / 2, cy - ah / 2 - 16, CY, 18);
    txt(g, 'Boden ' + Math.round(st.agl), ax + tw / 2, cy + ah / 2 + 18, st.agl < 30 ? AMB : '#9aa4b0', 18);
    const vx = x0 + W - 12 - 28; g.fillStyle = 'rgba(42,48,58,.6)'; g.fillRect(vx, cy - ah * 0.4, 28, ah * 0.8);
    const vy = cy - Math.max(-10, Math.min(10, st.vs)) / 10 * ah * 0.38;
    g.strokeStyle = st.vs < -5 ? RED : '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(vx + 28, cy); g.lineTo(vx + 2, vy); g.stroke();
    const hy = y0 + H - 40, hw2 = aw; g.fillStyle = 'rgba(42,48,58,.88)'; g.fillRect(cx - hw2 / 2, hy - 20, hw2, 44);
    g.save(); g.beginPath(); g.rect(cx - hw2 / 2, hy - 20, hw2, 44); g.clip(); const hd = st.hdg / deg, PPH = 5;
    g.strokeStyle = '#fff'; g.lineWidth = 2;
    for (let d = Math.floor((hd - 40) / 5) * 5; d < hd + 40; d += 5) {
      const x = cx + (d - hd) * PPH;
      g.beginPath(); g.moveTo(x, hy - 20); g.lineTo(x, hy - 20 + (d % 10 ? 7 : 13)); g.stroke();
      if (!(d % 10)) { const n = ((d % 360) + 360) % 360; txt(g, { 0: 'N', 90: 'O', 180: 'S', 270: 'W' }[n] || String(n / 10), x, hy + 8, '#fff', 18); }
    }
    g.restore();
    g.fillStyle = '#000'; g.fillRect(cx - 34, hy - 44, 68, 26); g.strokeStyle = '#fff'; g.strokeRect(cx - 34, hy - 44, 68, 26);
    txt(g, String(Math.round(((hd % 360) + 360) % 360)).padStart(3, '0'), cx, hy - 31, '#fff', 20);
    g.fillStyle = '#000'; g.fillRect(x0, y0, W, 34);
    txt(g, st.thr > 0.02 ? 'TQ ' + Math.round(st.thr * 100) + '%' : 'IDLE', x0 + W * 0.17, y0 + 18, GRN, 19);
    txt(g, nav ? (nav.ils ? 'ILS APPR' : 'NAV') : 'HDG', x0 + W * 0.5, y0 + 18, nav && nav.ils ? MAG : GRN, 19);
    txt(g, nav ? 'RWY ' + nav.rwName : '', x0 + W * 0.83, y0 + 18, CY, 19);
  }

  function nd(g, x0, y0, W, H, st, nav, accent = '#2c3138') {
    screen(g, x0, y0, W, H, accent);
    const cx = x0 + W / 2, cy = y0 + H * 0.74, R0 = H * 0.62;
    const dist = nav ? nav.dist : 0, RNG = dist > 9000 ? 20000 : dist > 4000 ? 10000 : dist > 1800 ? 5000 : 2500, k = R0 / RNG;
    const fx = Math.cos(ride.yaw), fz = -Math.sin(ride.yaw), rx = -fz, rz = fx, p = ride.pos;
    const P = (x, z) => { const dx = x - p.x, dz = z - p.z; return [cx + (dx * rx + dz * rz) * k, cy - (dx * fx + dz * fz) * k]; };
    g.save(); g.beginPath(); g.rect(x0, y0, W, H); g.clip();
    g.strokeStyle = '#313a46'; g.lineWidth = 2;
    for (const f of [0.5, 1]) { g.beginPath(); g.arc(cx, cy, R0 * f, Math.PI, 2 * Math.PI); g.stroke(); txt(g, (RNG * f / 1000).toFixed(RNG * f < 2000 ? 1 : 0) + ' km', cx - R0 * f + 8, cy - 14, '#7d8794', 16, 'left', false); }
    for (const f of (window.AIRFIELDS || [])) {
      const [a1, b1] = P(f.a[0], f.a[1]), [a2, b2] = P(f.b[0], f.b[1]);
      g.strokeStyle = nav && f.name === nav.name ? CY : '#c8d0da'; g.lineWidth = Math.max(4, (f.w || 26) * k); g.beginPath(); g.moveTo(a1, b1); g.lineTo(a2, b2); g.stroke();
    }
    if (nav) {
      const [tx, ty] = P(nav.tx, nav.tz);
      g.strokeStyle = MAG; g.lineWidth = 4; g.beginPath(); g.moveTo(cx, cy); g.lineTo(tx, ty); g.stroke();
    }
    g.restore();
    g.fillStyle = '#ffd23a'; g.beginPath(); g.moveTo(cx, cy - 18); g.lineTo(cx + 14, cy + 12); g.lineTo(cx, cy + 6); g.lineTo(cx - 14, cy + 12); g.closePath(); g.fill();
    g.fillStyle = 'rgba(0,0,0,.8)'; g.fillRect(x0, y0, W, 62);
    if (nav) {
      txt(g, nav.name, x0 + 14, y0 + 20, CY, 20, 'left');
      txt(g, nav.dist > 1000 ? (nav.dist / 1000).toFixed(1) + ' km' : Math.round(nav.dist) + ' m', x0 + W - 14, y0 + 20, '#fff', 20, 'right');
      txt(g, 'CRS ' + String(Math.round(((nav.crs / deg) % 360 + 360) % 360)).padStart(3, '0') + '°', x0 + 14, y0 + 46, MAG, 18, 'left');
    } else txt(g, 'NO ROUTE', x0 + W / 2, y0 + 30, '#7d8794', 20);
    if (nav && nav.tip) { g.fillStyle = nav.tipCol; g.fillRect(x0, y0 + H - 40, W, 40); txt(g, nav.tip, x0 + W / 2, y0 + H - 20, '#0a0e14', 19); }
  }

  function engDisplay(g, x0, y0, W, H, st, nEng, accent = '#2c3138') {
    screen(g, x0, y0, W, H, accent);
    txt(g, nEng === 4 ? 'EICAS · 4 TURBOPROPS' : 'EICAS · 2 TURBOPROPS', x0 + W / 2, y0 + 24, CY, 17);
    const gap = W / nEng;
    for (let i = 0; i < nEng; i++) {
      const cx = x0 + gap * (i + 0.5), jitter = Math.sin(performance.now() / 110 + i * 2.1) * 0.015;
      const tq = st.on ? Math.max(0, Math.min(1, st.thr + jitter)) : 0;
      const bw = nEng === 4 ? 38 : 56, bh = 180, by = y0 + 62;
      txt(g, 'ENG ' + (i + 1), cx, y0 + 46, '#c8d2dc', 15);
      g.fillStyle = '#11161c'; g.fillRect(cx - bw / 2, by, bw, bh);
      g.strokeStyle = '#3c4550'; g.lineWidth = 2; g.strokeRect(cx - bw / 2, by, bw, bh);
      const hh = (bh - 4) * tq;
      g.fillStyle = tq > 0.92 ? RED : GRN;
      g.fillRect(cx - bw / 2 + 2, by + bh - 2 - hh, bw - 4, hh);
      txt(g, Math.round(tq * 100) + '%', cx, by + bh + 20, '#fff', 17);
      txt(g, Math.round(320 + tq * 410) + '°C', cx, by + bh + 44, tq > 0.92 ? RED : '#9fb0c0', 14);
    }
    const ly = y0 + H - 185;
    const lamp = (colIdx, rowIdx, on, col, label) => {
      const lw = (W - 36) / 2, x = x0 + 12 + colIdx * (lw + 12), y = ly + rowIdx * 42;
      g.fillStyle = on ? col : '#181c22'; g.fillRect(x, y, lw, 34);
      g.strokeStyle = '#363d46'; g.lineWidth = 2; g.strokeRect(x, y, lw, 34);
      txt(g, label, x + lw / 2, y + 17, on ? '#000' : '#55606c', 14);
    };
    lamp(0, 0, st.stall, RED, 'STALL');
    lamp(1, 0, st.low, AMB, 'TERRAIN');
    lamp(0, 1, st.gear, GRN, 'GEAR DN');
    lamp(1, 1, st.brake, RED, 'BRAKE');
    txt(g, st.flaps > 0.66 ? 'FLAPS FULL' : st.flaps > 0.2 ? 'FLAPS 1/2' : 'FLAPS UP', x0 + W / 2, y0 + H - 72, '#9fd8ff', 17);
    if (st.cargo) txt(g, st.cargo, x0 + W / 2, y0 + H - 46, '#ffcc33', 15, 'center', false);
    txt(g, 'V = Ansicht · Maus = umschauen', x0 + W / 2, y0 + H - 20, '#6a7480', 14, 'center', false);
  }

  function drawPanel(type, st) {
    const res = getPanelRes(type), g = res.g, W = res.canvas.width, H = res.canvas.height;
    const nav = window.KZ_FNAVI && KZ_FNAVI.on ? KZ_FNAVI.I : null;
    if (type === 'plane') {
      drawCessnaPanel(g, W, H, st, nav);
    } else if (type === 'p2') {
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#2a3038'); gr.addColorStop(1, '#14171b');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      pfd(g, 28, 26, 560, H - 52, st, nav, '#3b434d');
      nd(g, 620, 26, 520, H - 52, st, nav, '#3b434d');
      engDisplay(g, 1172, 26, W - 1200, H - 52, st, 2, '#3b434d');
    } else {
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#262b24'); gr.addColorStop(1, '#111410');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      pfd(g, 28, 26, 610, H - 52, st, nav, '#40483d');
      nd(g, 670, 26, 560, H - 52, st, nav, '#40483d');
      engDisplay(g, 1262, 26, W - 1290, H - 52, st, 4, '#40483d');
    }
    res.tex.needsUpdate = true;
  }

  /* ========================================================================
     3D-COCKPIT-BAU (unterschiedliche Formen, Materialien & Elemente je Typ)
     ======================================================================== */
  const PIT = {
    plane: { hw: 0.56, s: 1,    matWall: MATS.beige,   matDash: MATS.darkAlu },
    p2:    { hw: 0.95, s: 1.15, matWall: MATS.alu,     matDash: MATS.darkAlu },
    p4:    { hw: 1.45, s: 1.35, matWall: MATS.olive,   matDash: MATS.olive   },
  };

  function buildPit(root, type, e) {
    const C = PIT[type] || PIT.plane, hw = C.hw, s = C.s, grp = new THREE.Group(); grp.visible = false;
    const [ex, ey] = e, px = ex + 0.8 * s;
    const res = getPanelRes(type);
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.userData.noShadow = true; grp.add(o); return o;
    };

    const ratio = res.canvas.height / res.canvas.width;
    const PW = Math.min(hw * 2 - 0.04, (type === 'p4' ? 1.42 : 1.25) * s), PH = PW * ratio;
    const pz = type === 'plane' ? 0 : e[2] * 0.6, py = ey - 0.14 * s - PH / 2;
    const pnl = add(new THREE.PlaneGeometry(PW, PH), res.mat, px, py, pz); pnl.rotation.set(0, -Math.PI / 2, 0);

    add(new THREE.BoxGeometry((type === 'p4' ? 0.58 : 0.45) * s, 0.032 * s, hw * 2 - 0.04), MATS.leather, px + 0.15 * s, py + PH / 2 + 0.016 * s, 0);
    add(new THREE.BoxGeometry(0.04, PH + 0.1, hw * 2 - 0.04), C.matDash, px + 0.03, py - 0.05, 0);
    add(new THREE.BoxGeometry(0.5 * s, 0.5 * s, hw * 2 - 0.04), C.matDash, px + 0.2 * s, py - PH / 2 - 0.25 * s, 0);

    for (const sd of [-1, 1]) {
      add(new THREE.BoxGeometry(2.4 * s, 0.9 * s, 0.05), C.matWall, ex - 0.3 * s, py - 0.25 * s, sd * hw);
      add(new THREE.BoxGeometry(2.4 * s, 0.04 * s, 0.05 * s), MATS.leather, ex - 0.3 * s, py + 0.2 * s, sd * (hw - 0.01 * s));   // schmal, sonst verdeckt sie den linken Bildschirm
    }
    add(new THREE.BoxGeometry(2.4 * s, 0.04, hw * 2), MATS.leather, ex - 0.3 * s, py - 0.7 * s, 0);

    const top = ey + 0.42 * s, beamT = (type === 'p4' ? 0.095 : 0.06) * s;
    for (const sd of [-1, 1]) {
      const a = new THREE.Vector3(px + 0.1 * s, py + PH / 2, sd * (hw - 0.04)), b = new THREE.Vector3(ex + 0.25 * s, top, sd * (hw - 0.1 * s)), d = b.clone().sub(a);
      const st = add(new THREE.BoxGeometry(beamT, d.length(), beamT), C.matWall, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      st.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      add(new THREE.BoxGeometry(1.6 * s, 0.06 * s, 0.08 * s), C.matWall, ex - 0.55 * s, top, sd * (hw - 0.1 * s));
    }
    add(new THREE.BoxGeometry(2.0 * s, 0.05, hw * 2), C.matWall, ex - 0.75 * s, top + 0.03, 0);
    {
      const a = new THREE.Vector3(px + 0.15 * s, py + PH / 2 + 0.03, 0), b = new THREE.Vector3(ex + 0.25 * s, top, 0), d = b.clone().sub(a);
      const st = add(new THREE.BoxGeometry(0.038 * s, d.length(), (type === 'p4' ? 0.065 : 0.035) * s), C.matWall, (a.x + b.x) / 2, (a.y + b.y) / 2, 0);
      st.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    }

    const U = grp.userData; U.yokes = []; U.thr = []; U.flap = null;
    for (const z of [e[2], -e[2]]) {
      add(new THREE.CylinderGeometry(0.025 * s, 0.025 * s, 0.32 * s, 8), MATS.chrome, px - 0.12 * s, py - 0.16 * s, z, 0, 0, Math.PI / 2);
      const yk = new THREE.Group(); yk.position.set(px - 0.28 * s, py - 0.14 * s, z); grp.add(yk); yk.userData.x0 = yk.position.x;
      const ya = (geo, mat, x, y, zz) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, zz); yk.add(o); };
      ya(new THREE.BoxGeometry(0.04 * s, 0.05 * s, 0.34 * s), MATS.grip, 0, 0, 0);
      for (const sd of [-1, 1]) ya(new THREE.BoxGeometry(0.04 * s, 0.14 * s, 0.045 * s), MATS.grip, 0, 0.05 * s, sd * 0.17 * s);
      U.yokes.push(yk);
    }

    const knob = col => new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 });
    if (type === 'plane') {
      for (const [z, col] of [[-0.06, 0x111111], [0.06, 0xc02020]]) {
        const k = new THREE.Group(); k.position.set(px - 0.02, py - PH / 2 + 0.04, z); grp.add(k);
        const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.12, 6), MATS.chrome); sh.rotation.z = Math.PI / 2; sh.position.x = -0.06; k.add(sh);
        const kn = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 12), knob(col)); kn.rotation.z = Math.PI / 2; kn.position.x = -0.12; k.add(kn);
        k.userData.x0 = k.position.x; if (col === 0x111111) U.push = k;
      }
      add(new THREE.CylinderGeometry(0.032, 0.032, 0.045, 12), MATS.grip, px + 0.02, py + PH / 2 + 0.14, 0, 0, 0, 0);
      add(new THREE.BoxGeometry(0.015, 0.09, 0.015), MATS.darkAlu, px + 0.02, py + PH / 2 + 0.075, 0);
    } else {
      const n = type === 'p4' ? 4 : 2, cw = (type === 'p4' ? 0.48 : 0.32) * s, cl = 0.78 * s, ch = 0.34 * s;
      const cx = px - 0.05 * s - cl / 2, cyy = py - PH / 2 - 0.12 * s;
      add(new THREE.BoxGeometry(cl, ch, cw), C.matDash, cx, cyy - ch / 2 + 0.02, 0);
      add(new THREE.BoxGeometry(cl * 0.92, 0.012, cw * 0.92), MATS.grip, cx, cyy + 0.03, 0);
      const lever = (x, z, col, h) => {
        const L = new THREE.Group(); L.position.set(x, cyy + 0.03, z);
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.018 * s, h, 0.018 * s), MATS.chrome); st.position.y = h / 2; L.add(st);
        const kn = new THREE.Mesh(new THREE.BoxGeometry(0.042 * s, 0.03 * s, 0.032 * s), knob(col)); kn.position.y = h; L.add(kn);
        grp.add(L); return L;
      };
      for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * (cw * 0.62 / n); U.thr.push(lever(cx + cl * 0.15, z, 0x111111, 0.17 * s)); }
      for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * (cw * 0.62 / n); lever(cx - cl * 0.12, z, 0x2050c0, 0.13 * s).rotation.z = 0.3; }
      U.flap = lever(cx - cl * 0.32, cw * 0.34, 0xdddddd, 0.1 * s);
      const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * s, 0.09 * s, 0.03 * s, 16), MATS.grip); tw.rotation.x = Math.PI / 2; tw.position.set(cx - cl * 0.3, cyy, -cw / 2 - 0.016 * s); grp.add(tw);

      if (type === 'p4') {
        add(new THREE.BoxGeometry(0.02, 0.02, 0.24 * s), MATS.hudRim, px + 0.05, py + PH / 2 + 0.04, e[2]);
        const glass = add(new THREE.PlaneGeometry(0.24 * s, 0.18 * s), MATS.hud, px + 0.08, py + PH / 2 + 0.15 * s, e[2]);
        glass.rotation.set(0, -Math.PI / 2, 0.32);
      }

      const oc = document.createElement('canvas'); oc.width = 512; oc.height = 256; const o = oc.getContext('2d');
      o.fillStyle = type === 'p4' ? '#232822' : '#262c34'; o.fillRect(0, 0, 512, 256);
      o.strokeStyle = '#111'; o.lineWidth = 3;
      const rows = type === 'p4' ? 4 : 3, cols = type === 'p4' ? 10 : 8;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const x = 34 + c * 46, y = 36 + r * 54;
        o.fillStyle = '#111'; o.fillRect(x - 12, y - 14, 24, 28);
        o.fillStyle = (r + c) % 3 ? '#cfd6de' : '#ffcc33'; o.fillRect(x - 4, y - 18, 8, 18);
      }
      o.fillStyle = '#ffd23a'; o.font = 'bold 14px Arial'; o.textAlign = 'left';
      o.fillText(n === 4 ? 'ENG 1   2   3   4   ·  HYDRAULICS  ·  FUEL' : 'ENG 1   2   ·  ELECTRICS  ·  ANTI-ICE', 12, 246);
      const ot = new THREE.CanvasTexture(oc); ot.encoding = THREE.sRGBEncoding; ot.wrapS = ot.wrapT = THREE.RepeatWrapping; ot.repeat.set(-1, -1); ot.offset.set(1, 1);   // Schrift richtig herum
      const ow = (type === 'p4' ? 0.92 : 0.6) * s;
      const ov = new THREE.Mesh(new THREE.PlaneGeometry(ow * 1.6, ow * 0.8), new THREE.MeshBasicMaterial({ map: ot }));
      ov.rotation.set(Math.PI / 2, 0, 0); ov.rotateZ(-Math.PI / 2); ov.rotateX(0.12);
      ov.position.set(ex + 0.15 * s, top - 0.06 * s, 0); grp.add(ov);
      add(new THREE.BoxGeometry(ow * 1.0, 0.04, ow * 1.7), C.matWall, ex + 0.15 * s, top + 0.01, 0);
    }

    root.add(grp);
    return grp;
  }

  const E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion(), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  function leave() {
    if (!S.on) return; S.on = false; document.body.classList.remove('kzPlaneEgo');
    const v = vehicles[S.v];
    if (v && v.mesh.pcPit) v.mesh.pcPit.visible = false;
    if (v && v.mesh.pcGlass) for (const o of v.mesh.pcGlass) o.visible = true;
    if (v) for (const o of v.mesh.root.children) if (o !== v.mesh.pcPit) o.visible = true;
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
    if (S.ent !== ride.v) { S.ent = ride.v; if (!TOUCH) S.pref = true; }
    if (!S.pref) return leave();
    const v = vehicles[ride.v], m = v.mesh; if (!m || !m.root) return leave();
    const type = ride.ctype || 'plane';
    const bp = BPL()[type], P = bp ? bp.P : (typeof PLANE !== 'undefined' ? PLANE : { stall: 24, vmax: 62 });
    if (S.on && S.v !== ride.v) leave();   // direkt umgestiegen: voriges Flugzeug wieder zeigen
    if (!S.on || S.v !== ride.v) {
      Object.assign(S, { on: true, v: ride.v, rel: 0, py: ride.pos.y, vs: 0 }); me.pitch = -0.08;
      document.body.classList.add('kzPlaneEgo');
      showMsg(ride.onGround !== false && (ride.planeV || 0) < 5 ? `👁️ Cockpit · ${kbK('forward')} = Gas · ab ~${Math.round((P.rot || 25) * 3.6)} km/h ${kbK('jump')} = abheben · V = von außen` : '👁️ Cockpit-Ansicht · V = von außen');
    }
    let rel = wrap(me.yaw - (ride.yaw - Math.PI / 2));
    if (performance.now() - ride.lastMouse > 2500) { const k = 1 - Math.exp(-2 * dt); rel -= rel * k; me.pitch += (-0.08 - me.pitch) * k; }
    rel = Math.max(-2.6, Math.min(2.6, rel)); me.yaw = ride.yaw - Math.PI / 2 + rel; me.pitch = Math.max(-1.2, Math.min(1.1, me.pitch));
    const e = EYE[type] || EYE.plane;
    if (!m.pcPit) m.pcPit = buildPit(m.root, type, e);
    m.pcPit.visible = true;
    if (!m.pcGlass) { m.pcGlass = []; m.root.traverse(o => { if (o.isMesh && o.material && (o.material === (typeof HELI_MAT !== 'undefined' && HELI_MAT.glass) || (o.material.color && o.material.color.getHex() === 0x1d2a36))) m.pcGlass.push(o); }); }
    for (const o of m.pcGlass) o.visible = false;
    for (const o of m.root.children) if (o !== m.pcPit && !(type === 'plane' && o === m.prop)) o.visible = false;   // Außenmodell aus, sonst ragt es ins Cockpit
    {
      const u = m.pcPit.userData, th = ride.thrl || 0, fl = Math.max(0, 0.35 - Math.min(0.35, th)) / 0.35;
      for (const L of u.thr || []) L.rotation.z = 0.5 - th * 1.0;
      if (u.flap) u.flap.rotation.z = -0.4 + fl * 0.8;
      if (u.push) u.push.position.x = u.push.userData.x0 + th * 0.06;
      const pin = Math.max(-1, Math.min(1, -(ride.pitch || 0) * 3));
      const right = touchIn.mx ? touchIn.mx : (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);   // rechts = +1; gleiche Eingabe wie planeRide
      S.wh = (S.wh || 0) + (Math.max(-1, Math.min(1, right)) - (S.wh || 0)) * (1 - Math.exp(-7 * dt));
      for (const y of u.yokes || []) { y.rotation.x = S.wh * 0.8; y.position.x = y.userData.x0 + pin * 0.05; }
    }
    m.root.updateMatrixWorld();
    camera.position.set(e[0], e[1], e[2]).applyQuaternion(m.root.quaternion).add(m.root.position);
    camera.quaternion.copy(m.root.quaternion).multiply(Q.setFromEuler(E.set(me.pitch, -Math.PI / 2 + rel, 0)));
    camera.updateMatrixWorld();

    const now = performance.now(), h = Math.max(dt, 1e-3);
    S.vs += (((ride.pos.y - S.py) / h) - S.vs) * Math.min(1, dt * 3); S.py = ride.pos.y;
    if (now - S.tDraw < 50) return; S.tDraw = now;
    const kmh = (ride.planeV || 0) * 3.6, gh = groundH(ride.pos.x, ride.pos.z, ride.pos.y), agl = Math.max(0, ride.pos.y - gh);
    const job = window.KZ_AIR && KZ_AIR.job;
    drawPanel(type, {
      kmh, P, pitch: ride.pitch || 0, roll: -(ride.lean || 0), alt: Math.max(0, ride.pos.y), agl, vs: S.vs,
      hdg: Math.PI / 2 - ride.yaw, thr: ride.thrl || 0, on: true, flaps: Math.max(0, 0.35 - Math.min(0.35, ride.thrl || 0)) / 0.35,
      stall: !ride.onGround && (ride.planeV || 0) < P.stall * 0.95, gear: true, low: !ride.onGround && agl < 25 && S.vs < -3, brake: ride.onGround && (keys.KeyS || false),
      name: bp ? bp.name : 'Kleinflugzeug', cargo: job ? `📦 ${job.t} t · ${job.phase === 'load' ? 'leer – zum Beladen' : 'beladen'}` : '',
    });
  };
  window.KZ_PLANE_EGO = S;
})();
