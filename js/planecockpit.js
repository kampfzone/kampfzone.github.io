'use strict';
/* ======================= Cockpit-Ansicht in Propellerflugzeugen (Taste V / Controller: Ansicht) =======================
   Kamera sitzt im Cockpit und neigt/rollt mit dem Flugzeug, Maus schaut frei. Unten ein Instrumentenbrett mit allen Instrumenten:
   Fahrtmesser, künstlicher Horizont, Höhenmesser, Variometer, Kurskreisel, Drehzahl/Gas, Klappen, Strömungsabriss-Warnung, Fracht. */
(function () {
  if (typeof vehicles === 'undefined') return;
  const S = { on: false, pref: false, v: -1, rel: 0, py: null, vs: 0, tDraw: 0 };
  try { S.pref = localStorage.getItem('kz_planeEgo') === '1'; } catch (e) {}
  const BPL = () => window.BIGPLANE || {};
  const isPlane = () => ride.v >= 0 && ride.kind === 'plane' && ride.ctype !== 'jet';
  // Augenpunkt (Modell-Koordinaten: x vorne, y oben, z rechts)
  const EYE = { plane: [1.1, 1.95, -0.25], p2: [5.4, 2.25, -0.35], p4: [9.6, 4.35, -0.55] };
  const css = document.createElement('style');
  css.textContent = `body.kzPlaneEgo #cross,body.kzPlaneEgo #rideHint,body.kzPlaneEgo #speedo{display:none!important}
  #pcPanel{position:fixed;left:0;right:0;bottom:0;height:36vh;z-index:5;pointer-events:none;display:none}
  #pcFrame{position:fixed;inset:0;z-index:4;pointer-events:none;display:none}`;
  document.head.appendChild(css);
  const panel = document.createElement('canvas'); panel.id = 'pcPanel'; document.body.appendChild(panel);
  const frame = document.createElement('canvas'); frame.id = 'pcFrame'; document.body.appendChild(frame);
  const g = panel.getContext('2d');

  /* ---------- Instrumente ---------- */
  const deg = Math.PI / 180;
  function bezel(cx, cy, R, title) {
    g.fillStyle = '#101317'; g.beginPath(); g.arc(cx, cy, R + 6, 0, 7); g.fill();
    g.strokeStyle = '#3a4048'; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, R + 4, 0, 7); g.stroke();
    g.fillStyle = '#05070a'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
    if (title) { g.fillStyle = '#8fa3b5'; g.font = `bold ${Math.round(R * 0.16)}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(title, cx, cy + R * 0.42); }
  }
  function needle(cx, cy, a, L, col = '#f2f2f2', w = 4) {
    g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx - Math.cos(a) * L * 0.15, cy - Math.sin(a) * L * 0.15); g.lineTo(cx + Math.cos(a) * L, cy + Math.sin(a) * L); g.stroke();
    g.fillStyle = '#2a2f36'; g.beginPath(); g.arc(cx, cy, Math.max(4, L * 0.08), 0, 7); g.fill(); g.lineCap = 'butt';
  }
  function scale(cx, cy, R, a0, a1, max, step, label, fmt = x => x) {   // Skala im Uhrzeigersinn von a0 bis a1
    g.strokeStyle = '#e8edf2'; g.fillStyle = '#e8edf2'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${Math.round(R * 0.15)}px Arial`;
    for (let x = 0; x <= max + 1e-6; x += step / 2) {
      const a = a0 + (a1 - a0) * x / max, big = Math.abs(x / step - Math.round(x / step)) < 1e-6;
      g.lineWidth = big ? 3 : 1.5; g.beginPath(); g.moveTo(cx + Math.cos(a) * R * 0.92, cy + Math.sin(a) * R * 0.92); g.lineTo(cx + Math.cos(a) * R * (big ? 0.78 : 0.84), cy + Math.sin(a) * R * (big ? 0.78 : 0.84)); g.stroke();
      if (big && label) g.fillText(fmt(x), cx + Math.cos(a) * R * 0.62, cy + Math.sin(a) * R * 0.62);
    }
  }
  function arcBand(cx, cy, R, a0, a1, col) { g.strokeStyle = col; g.lineWidth = R * 0.07; g.beginPath(); g.arc(cx, cy, R * 0.95, a0, a1); g.stroke(); }

  function airspeed(cx, cy, R, kmh, P) {
    bezel(cx, cy, R, 'FAHRT km/h');
    const max = Math.ceil(P.vmax * 3.6 * 1.25 / 50) * 50, A0 = -Math.PI / 2 + 0.25, A1 = -Math.PI / 2 + Math.PI * 2 - 0.25, at = x => A0 + (A1 - A0) * Math.min(1, x / max);
    arcBand(cx, cy, R, at(P.stall * 3.6 * 0.9), at(P.vmax * 3.6), '#2fb04a');   // grüner Bereich
    arcBand(cx, cy, R, at(P.stall * 3.6 * 0.75), at(P.stall * 3.6 * 0.9), '#e8e8e8'); // weißer Bereich (Landung)
    arcBand(cx, cy, R, at(P.vmax * 3.6 * 1.1), at(max), '#e03a2a');
    scale(cx, cy, R, A0, A1, max, max > 300 ? 50 : 25, true);
    needle(cx, cy, at(kmh), R * 0.8);
  }
  function horizon(cx, cy, R, pitch, roll) {
    bezel(cx, cy, R, '');
    g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip();
    g.translate(cx, cy); g.rotate(roll); const off = Math.max(-R, Math.min(R, pitch / deg * R / 30));
    g.fillStyle = '#2f7fd0'; g.fillRect(-R * 2, -R * 2 + off, R * 4, R * 2); g.fillStyle = '#8a5a2a'; g.fillRect(-R * 2, off, R * 4, R * 2);
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(-R * 2, off); g.lineTo(R * 2, off); g.stroke();
    g.font = `${Math.round(R * 0.13)}px Arial`; g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle';
    for (const p of [-20, -10, 10, 20]) { const y = off - p * R / 30, w = R * (Math.abs(p) === 10 ? 0.28 : 0.42); g.beginPath(); g.moveTo(-w / 2, y); g.lineTo(w / 2, y); g.stroke(); g.fillText(String(Math.abs(p)), w / 2 + 4, y); }
    g.restore();
    // Rollskala oben + Flugzeugsymbol
    g.strokeStyle = '#fff'; g.lineWidth = 2;
    for (const a of [-60, -30, -20, -10, 0, 10, 20, 30, 60]) { const t = (a - 90) * deg; g.beginPath(); g.moveTo(cx + Math.cos(t) * R * 0.98, cy + Math.sin(t) * R * 0.98); g.lineTo(cx + Math.cos(t) * R * (a % 30 ? 0.9 : 0.84), cy + Math.sin(t) * R * (a % 30 ? 0.9 : 0.84)); g.stroke(); }
    const t = -Math.PI / 2 + roll; g.fillStyle = '#ffcc33'; g.beginPath(); g.moveTo(cx + Math.cos(t) * R * 0.82, cy + Math.sin(t) * R * 0.82);
    g.lineTo(cx + Math.cos(t - 0.07) * R * 0.7, cy + Math.sin(t - 0.07) * R * 0.7); g.lineTo(cx + Math.cos(t + 0.07) * R * 0.7, cy + Math.sin(t + 0.07) * R * 0.7); g.fill();
    g.strokeStyle = '#ffcc33'; g.lineWidth = 5; g.beginPath(); g.moveTo(cx - R * 0.5, cy); g.lineTo(cx - R * 0.15, cy); g.lineTo(cx, cy + R * 0.1); g.lineTo(cx + R * 0.15, cy); g.lineTo(cx + R * 0.5, cy); g.stroke();
    g.fillStyle = '#ffcc33'; g.beginPath(); g.arc(cx, cy, 4, 0, 7); g.fill();
  }
  function altimeter(cx, cy, R, alt, agl) {
    bezel(cx, cy, R, 'HÖHE m');
    const A0 = -Math.PI / 2;
    scale(cx, cy, R, A0, A0 + Math.PI * 2 - 0.0001, 100, 10, true, x => x === 100 ? '' : String(x / 10));
    needle(cx, cy, A0 + (alt % 1000) / 1000 * Math.PI * 2, R * 0.55, '#f2f2f2', 7);   // kurz: 1000er
    needle(cx, cy, A0 + (alt % 100) / 100 * Math.PI * 2, R * 0.82);                   // lang: 100er
    g.fillStyle = '#0d0f12'; g.fillRect(cx - R * 0.33, cy + R * 0.12, R * 0.66, R * 0.2);
    g.fillStyle = '#ffcc33'; g.font = `bold ${Math.round(R * 0.15)}px monospace`; g.textAlign = 'center'; g.fillText(String(Math.round(alt)).padStart(4, '0'), cx, cy + R * 0.23);
    g.fillStyle = '#8fa3b5'; g.font = `${Math.round(R * 0.12)}px Arial`; g.fillText(`Boden ${Math.round(agl)} m`, cx, cy - R * 0.32);
  }
  function vario(cx, cy, R, vs) {
    bezel(cx, cy, R, 'STEIGEN m/s');
    const at = x => Math.PI - Math.max(-10, Math.min(10, x)) / 10 * Math.PI * 0.85;   // 0 = links (9 Uhr), steigen = nach oben
    g.strokeStyle = '#e8edf2'; g.fillStyle = '#e8edf2'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${Math.round(R * 0.15)}px Arial`;
    for (let x = -10; x <= 10; x += 1) { const a = at(x), big = x % 5 === 0; g.lineWidth = big ? 3 : 1.5; g.beginPath(); g.moveTo(cx + Math.cos(a) * R * 0.92, cy + Math.sin(a) * R * 0.92); g.lineTo(cx + Math.cos(a) * R * (big ? 0.78 : 0.85), cy + Math.sin(a) * R * (big ? 0.78 : 0.85)); g.stroke();
      if (big) g.fillText(String(Math.abs(x)), cx + Math.cos(a) * R * 0.62, cy + Math.sin(a) * R * 0.62); }
    needle(cx, cy, at(vs), R * 0.8, vs < -5 ? '#ff5a4a' : '#f2f2f2');
  }
  function heading(cx, cy, R, hdg) {
    bezel(cx, cy, R, '');
    g.save(); g.translate(cx, cy); g.rotate(-hdg);
    g.strokeStyle = '#e8edf2'; g.fillStyle = '#e8edf2'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let d = 0; d < 360; d += 5) { const a = d * deg - Math.PI / 2, big = d % 30 === 0; g.lineWidth = big ? 3 : 1.2; g.beginPath(); g.moveTo(Math.cos(a) * R * 0.93, Math.sin(a) * R * 0.93); g.lineTo(Math.cos(a) * R * (big ? 0.8 : 0.87), Math.sin(a) * R * (big ? 0.8 : 0.87)); g.stroke();
      if (big) { const t = { 0: 'N', 90: 'O', 180: 'S', 270: 'W' }[d] || String(d / 10); g.save(); g.translate(Math.cos(a) * R * 0.65, Math.sin(a) * R * 0.65); g.rotate(a + Math.PI / 2); g.font = `bold ${Math.round(R * (t.length === 1 && isNaN(t) ? 0.2 : 0.14))}px Arial`; g.fillStyle = isNaN(t) ? '#ffcc33' : '#e8edf2'; g.fillText(t, 0, 0); g.restore(); } }
    g.restore();
    g.strokeStyle = '#ff8a30'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy - R * 0.98); g.lineTo(cx, cy - R * 0.72); g.stroke();
    g.fillStyle = '#ff8a30'; g.beginPath(); g.moveTo(cx, cy - R * 0.25); g.lineTo(cx - R * 0.1, cy + R * 0.12); g.lineTo(cx + R * 0.1, cy + R * 0.12); g.fill();   // Flugzeugsymbol
    g.fillStyle = '#ffcc33'; g.font = `bold ${Math.round(R * 0.15)}px monospace`; g.textAlign = 'center'; g.fillText(String(Math.round(((hdg / deg) % 360 + 360) % 360)).padStart(3, '0') + '°', cx, cy + R * 0.42);
  }
  function rpm(cx, cy, R, thr, on) {
    bezel(cx, cy, R, 'DREHZAHL ×100');
    const A0 = Math.PI * 0.75, A1 = Math.PI * 2.25, max = 30, at = x => A0 + (A1 - A0) * x / max;
    arcBand(cx, cy, R, at(21), at(27), '#2fb04a'); arcBand(cx, cy, R, at(27), at(30), '#e03a2a');
    scale(cx, cy, R, A0, A1, max, 5, true);
    needle(cx, cy, at(on ? 7 + thr * 20 + Math.sin(performance.now() / 70) * 0.15 : 0), R * 0.8);
  }
  function bar(x, y, w, h, val, col, label) {
    g.fillStyle = '#05070a'; g.fillRect(x, y, w, h); g.strokeStyle = '#3a4048'; g.lineWidth = 2; g.strokeRect(x, y, w, h);
    g.fillStyle = col; const hh = (h - 4) * Math.max(0, Math.min(1, val)); g.fillRect(x + 2, y + h - 2 - hh, w - 4, hh);
    g.fillStyle = '#8fa3b5'; g.font = `bold ${Math.round(w * 0.32)}px Arial`; g.textAlign = 'center'; g.fillText(label, x + w / 2, y + h + w * 0.35);
  }
  function lamp(x, y, r, on, col, label) {
    g.fillStyle = on ? col : '#1a1d22'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = '#3a4048'; g.lineWidth = 2; g.stroke();
    g.fillStyle = on ? '#fff' : '#6a7684'; g.font = `bold ${Math.round(r * 0.75)}px Arial`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(label, x + r * 1.5, y);
  }

  function drawPanel(st) {
    const W = panel.width = Math.max(320, Math.round(innerWidth * Math.min(2, devicePixelRatio || 1))), H = panel.height = Math.round(W * 0.36 * innerHeight / innerWidth);
    // Brett
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#2a2e34'); gr.addColorStop(0.08, '#1b1e22'); gr.addColorStop(1, '#0f1114');
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, H * 0.18); g.quadraticCurveTo(W / 2, -H * 0.06, W, H * 0.18); g.lineTo(W, H); g.lineTo(0, H); g.fill();
    g.strokeStyle = '#000'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, H * 0.18); g.quadraticCurveTo(W / 2, -H * 0.06, W, H * 0.18); g.stroke();
    for (let k = 0; k < 6; k++) { g.fillStyle = '#555b63'; g.beginPath(); g.arc(W * (0.05 + k * 0.18), H * 0.93, 3, 0, 7); g.fill(); }   // Schrauben
    const R = Math.min(H * 0.2, W * 0.062), y1 = H * 0.08 + R * 1.25, y2 = y1 + R * 2.2, cx0 = W / 2 - R * 1.2;
    // Sechserpack: oben Fahrt / Horizont / Höhe, unten Kurven-/Kurs / Variometer / Drehzahl
    airspeed(cx0 - R * 2.35, y1, R, st.kmh, st.P);
    horizon(cx0, y1, R, st.pitch, st.roll);
    altimeter(cx0 + R * 2.35, y1, R, st.alt, st.agl);
    heading(cx0, y2, R, st.hdg);
    vario(cx0 + R * 2.35, y2, R, st.vs);
    rpm(cx0 - R * 2.35, y2, R, st.thr, st.on);
    // rechts: Gas- und Klappenhebel, Warnlampen, Fracht
    const bx = cx0 + R * 4.1, bw = R * 0.45, bh = R * 2.4;
    bar(bx, y1 - R * 0.6, bw, bh, st.thr, '#ffcc33', 'GAS');
    bar(bx + bw * 1.8, y1 - R * 0.6, bw, bh, st.flaps, '#9fd8ff', 'KLAPPE');
    const lx = bx + bw * 4, lr = R * 0.17;
    lamp(lx, y1 - R * 0.4, lr, st.stall, '#e03a2a', 'ÜBERZOGEN');
    lamp(lx, y1 + R * 0.15, lr, st.gear, '#2fb04a', 'FAHRWERK');
    lamp(lx, y1 + R * 0.7, lr, st.low, '#ff8a00', 'BODENNÄHE');
    lamp(lx, y1 + R * 1.25, lr, st.brake, '#e03a2a', 'BREMSE');
    g.fillStyle = '#c8d6e2'; g.font = `bold ${Math.round(R * 0.2)}px Arial`; g.textAlign = 'left';
    g.fillText(st.name, lx - lr, y2 + R * 0.5);
    if (st.cargo) { g.fillStyle = '#ffcc33'; g.font = `${Math.round(R * 0.17)}px Arial`; g.fillText(st.cargo, lx - lr, y2 + R * 0.85); }
    // links: Uhr und Hinweis
    const ux = cx0 - R * 4.7;
    if (ux - R * 0.7 > 0) {
      bezel(ux, y1, R * 0.7, 'UHR'); const d = new Date(), m = d.getMinutes(), h = d.getHours() % 12 + m / 60;
      needle(ux, y1, -Math.PI / 2 + h / 12 * Math.PI * 2, R * 0.38, '#f2f2f2', 5); needle(ux, y1, -Math.PI / 2 + m / 60 * Math.PI * 2, R * 0.58);
      g.fillStyle = '#8fa3b5'; g.font = `${Math.round(R * 0.15)}px Arial`; g.textAlign = 'center';
      g.fillText('V = Ansicht', ux, y2 - R * 0.2); g.fillText('Maus = umschauen', ux, y2 + R * 0.1);
    }
  }
  // Fensterrahmen (Streben) – nur Umriss, Mitte bleibt frei
  function drawFrame() {
    const W = frame.width = innerWidth, H = frame.height = innerHeight, f = frame.getContext('2d');
    f.clearRect(0, 0, W, H); f.fillStyle = 'rgba(22,24,28,.96)';
    f.beginPath(); f.moveTo(0, 0); f.lineTo(W, 0); f.lineTo(W, H * 0.05); f.quadraticCurveTo(W / 2, H * 0.11, 0, H * 0.05); f.fill();   // Dachkante
    for (const s of [-1, 1]) { const x = W / 2 + s * W * 0.36; f.beginPath(); f.moveTo(x - s * 10, H * 0.06); f.lineTo(x + s * 14, H * 0.06); f.lineTo(x + s * 60, H * 0.75); f.lineTo(x + s * 30, H * 0.75); f.fill(); }   // A-Säulen
    f.fillRect(W / 2 - 4, H * 0.07, 8, H * 0.22);   // Mittelstrebe
  }

  const E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion(), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  function leave() {
    if (!S.on) return; S.on = false; panel.style.display = frame.style.display = 'none'; document.body.classList.remove('kzPlaneEgo');
  }
  addEventListener('keydown', e => {
    if (e.code !== 'KeyV' || e.repeat || !isPlane() || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) return;
    S.pref = !S.pref; try { localStorage.setItem('kz_planeEgo', S.pref ? '1' : '0'); } catch (err) {}
    showMsg(S.pref ? '👁️ Cockpit-Ansicht (V = von außen)' : '🎥 Ansicht von außen (V = Cockpit)');
  }, true);
  const prev = window.egoCam;
  window.egoCam = function (dt) {
    if (prev) prev(dt);
    if (!running || !isPlane() || !S.pref) return leave();
    const v = vehicles[ride.v], m = v.mesh; if (!m || !m.root) return leave();
    const bp = BPL()[ride.ctype], P = bp ? bp.P : (typeof PLANE !== 'undefined' ? PLANE : { stall: 24, vmax: 62 });
    if (!S.on || S.v !== ride.v) {
      Object.assign(S, { on: true, v: ride.v, rel: 0, py: ride.pos.y, vs: 0 }); me.pitch = -0.08;
      panel.style.display = frame.style.display = 'block'; document.body.classList.add('kzPlaneEgo'); drawFrame();
      showMsg('👁️ Cockpit-Ansicht · V = von außen');
    }
    // Blick: Maus frei, nach 2,5 s Ruhe zurück nach vorn
    let rel = wrap(me.yaw - (ride.yaw - Math.PI / 2));
    if (performance.now() - ride.lastMouse > 2500) { const k = 1 - Math.exp(-2 * dt); rel -= rel * k; me.pitch += (-0.08 - me.pitch) * k; }
    rel = Math.max(-2.6, Math.min(2.6, rel)); me.yaw = ride.yaw - Math.PI / 2 + rel; me.pitch = Math.max(-1.2, Math.min(1.1, me.pitch));
    const e = EYE[ride.ctype] || EYE.plane;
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
  };
  addEventListener('resize', () => { if (S.on) drawFrame(); });
  window.KZ_PLANE_EGO = S;
})();
