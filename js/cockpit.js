'use strict';
/* ======================= Ego-Ansicht in Auto und LKW (Taste C / Controller „Ducken“) =======================
   Die Kamera hängt fest am Fahrzeug-Modell (nach updateVehicles gesetzt, ui.js): Sie neigt sich am Berg mit, zittert nicht
   gegen das Führerhaus und dreht sich beim Lenken mit. Dazu Kombi-Instrument und Rückspiegel im LKW. */
(function () {
  const S = { on: false, yaw: 0, v: -1, sp: 0, hx: 0, hz: 0, look: 0, tDash: 0, tMir: 0, side: 0, slow: 0, mirOff: false };
  const isEgo = () => ride.v >= 0 && ride.kind === 'car' && !!ride.ego;
  const css = document.createElement('style');
  css.textContent = 'body.kzEgo #cross,body.kzEgo #ammoBox,body.kzEgo #rideHint{display:none!important} body.kzEgoTruck #speedo{display:none!important}';
  document.head.appendChild(css);

  /* ---------- Kombi-Instrument: Tacho, Drehzahl, Gang, Begrenzer ---------- */
  const cv = document.createElement('canvas'); cv.width = 640; cv.height = 256; const g = cv.getContext('2d');
  const dashTex = new THREE.CanvasTexture(cv); dashTex.encoding = THREE.sRGBEncoding;
  const dashMat = new THREE.MeshBasicMaterial({ map: dashTex, toneMapped: false, fog: false });
  function dial(cx, val, max, step, red, unit) {
    const cy = 132, R = 108, a0 = Math.PI * 0.78, a1 = Math.PI * 2.22, at = x => a0 + (a1 - a0) * Math.max(0, Math.min(1, x / max));
    g.lineWidth = 5; g.strokeStyle = '#55657a'; g.beginPath(); g.arc(cx, cy, R, a0, a1); g.stroke();
    if (red < max) { g.strokeStyle = '#ff4a3a'; g.beginPath(); g.arc(cx, cy, R, at(red), a1); g.stroke(); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 21px Arial'; g.fillStyle = '#eaf2fa'; g.strokeStyle = '#eaf2fa'; g.lineWidth = 3;
    for (let x = 0; x <= max + 0.01; x += step) {
      const a = at(x), c = Math.cos(a), s = Math.sin(a);
      g.beginPath(); g.moveTo(cx + c * R, cy + s * R); g.lineTo(cx + c * (R - 13), cy + s * (R - 13)); g.stroke(); g.fillText(String(x), cx + c * (R - 32), cy + s * (R - 32));
    }
    g.font = '17px Arial'; g.fillStyle = '#9fb4c8'; g.fillText(unit, cx, cy + 62);
    const a = at(val); g.strokeStyle = '#ff6a3a'; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx - Math.cos(a) * 14, cy - Math.sin(a) * 14); g.lineTo(cx + Math.cos(a) * (R - 18), cy + Math.sin(a) * (R - 18)); g.stroke(); g.lineCap = 'butt';
    g.fillStyle = '#222a33'; g.beginPath(); g.arc(cx, cy, 13, 0, 7); g.fill();
  }
  function drawDash(kmh) {
    g.fillStyle = '#0a0e13'; g.fillRect(0, 0, 640, 256);
    const man = typeof gbxActive === 'function' && gbxActive(), k = kmh / 13.5, back = S.sp < -0.4;
    const rpm = man ? 600 + ((ride.rpm || 900) - 900) / 6300 * 1700 : kmh < 2 ? 600 + Math.max(0, ride.thr || 0) * 500 : 950 + (k % 1) * 750 + (kmh < 13.5 ? -200 : 0);
    const gear = man ? (ride.gear < 0 ? 'R' : ride.gear || 'N') : back ? 'R' : kmh < 2 ? 'N' : 'D' + Math.min(12, 1 + Math.floor(k));
    const TT = window.KZ_TRUCKTUNE, lim = TT ? TT.TUNE[TT.stage(ride.v)].v : 90;
    dial(122, kmh, 180, 30, lim, 'km/h'); dial(518, rpm / 100, 25, 5, 21, 'U/min x100');
    g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = 'bold 66px Arial'; g.fillText(String(Math.round(kmh)), 320, 78);
    g.font = 'bold 40px Arial'; g.fillStyle = back ? '#ffb13a' : '#7dff9a'; g.fillText(String(gear), 320, 140);
    g.font = '20px Arial'; g.fillStyle = kmh > lim - 2 ? '#ff6a5a' : '#9fb4c8'; g.fillText('max. ' + lim, 320, 184);
    const tr = window.KZ_TRUCK && KZ_TRUCK.TR, hang = tr && tr.att === ride.v;
    g.fillStyle = hang ? '#7dd0ff' : '#5a6878'; g.fillText(hang ? 'Auflieger ' + Math.round((1 - tr.dmg) * 100) + ' %' : 'ohne Auflieger', 320, 218);
    dashTex.needsUpdate = true;
  }

  /* ---------- Rückspiegel: kleine Bilder nach hinten, abwechselnd links/rechts; aus bei wenig Grafikleistung ---------- */
  const mirDark = new THREE.MeshStandardMaterial({ color: 0x8fa3b3, roughness: 0.15, metalness: 0.8 });
  const mirs = [], mcam = new THREE.PerspectiveCamera(42, 0.6, 0.3, 260), _c = new THREE.Color(), _q = new THREE.Quaternion();
  const mirror = k => {
    if (mirs[k]) return mirs[k];
    const rt = new THREE.WebGLRenderTarget(192, 320); rt.texture.encoding = THREE.sRGBEncoding;
    return (mirs[k] = { rt, drawn: false, mat: new THREE.MeshBasicMaterial({ map: rt.texture, toneMapped: false, fog: false }) });
  };
  function mirrorsWanted() { return !S.mirOff && gfx !== 'perf' && gfx !== 'clean'; }
  function drawMirror(m, k) {
    const M = mirror(k), side = k ? 1 : -1;
    mcam.position.set(2.55, 2.95, side * 1.62).applyQuaternion(m.root.quaternion).add(m.root.position);
    mcam.quaternion.copy(m.root.quaternion).multiply(_q.setFromEuler(new THREE.Euler(-0.06, Math.PI / 2 + side * 0.1, 0, 'YXZ')));
    const sm = renderer.shadowMap, au = sm.autoUpdate, nu = sm.needsUpdate, rt0 = renderer.getRenderTarget(), al = renderer.getClearAlpha(); renderer.getClearColor(_c);
    const c0 = _c.getHex(), vis = m.mirs.map(x => x.visible);
    sm.autoUpdate = false; sm.needsUpdate = false; for (const x of m.mirs) x.visible = false;   // Spiegel darf sich nicht selbst zeigen
    try { renderer.setClearColor(scene.fog ? scene.fog.color : 0xa8c4dc, 1); renderer.setRenderTarget(M.rt); renderer.clear(true, true, true); renderer.render(scene, mcam); M.drawn = true; }
    finally { renderer.setRenderTarget(rt0); renderer.setClearColor(c0, al); sm.autoUpdate = au; sm.needsUpdate = nu; m.mirs.forEach((x, i) => { x.visible = vis[i]; }); }
  }

  /* ---------- Teile im Führerhaus (truck.js ruft das beim Bauen auf) ---------- */
  window.cockpitParts = function (root) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.216), dashMat); dash.position.set(2.505, 2.68, -0.6); dash.rotation.set(0, -Math.PI / 2, 0); dash.visible = false; root.add(dash);
    const out = [];
    for (const s of [-1, 1]) {
      const geo = new THREE.PlaneGeometry(0.36, 0.6), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));   // Spiegelbild: seitenverkehrt
      const p = new THREE.Mesh(geo, mirDark); p.position.set(2.7, 2.95, s * 1.5); p.rotation.y = -Math.PI / 2 - s * 0.35; root.add(p); out.push(p);
    }
    for (const x of [dash, ...out]) x.userData.noShadow = true;
    return { dash, mirs: out };
  };

  window.egoToggle = function () {
    if (typeof ride === 'undefined' || ride.v < 0 || ride.kind !== 'car') return false;
    ride.ego = !ride.ego; if (window.egoSave) egoSave(); if (!ride.ego) ride.fp = 0;
    showMsg(ride.ego ? '👁️ Ego-Ansicht (C = zurück)' : '🎥 Ansicht von hinten (C = Ego)'); return true;
  };

  function leave() {
    if (!S.on) return; S.on = false; document.body.classList.remove('kzEgo', 'kzEgoTruck');
    const v = vehicles[S.v]; if (v && v.mesh.dash) { v.mesh.dash.visible = false; for (const p of v.mesh.mirs) p.material = mirDark; }
  }
  const E = new THREE.Euler(0, 0, 0, 'YXZ'), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (x, a) => Math.max(-a, Math.min(a, x));
  window.egoCam = function (dt) {
    if (!running || !isEgo()) return leave();
    if (S.on && S.v !== ride.v) leave();
    const v = vehicles[ride.v], m = v.mesh, truck = ride.ctype === 'truck', K = (truck && VK.truck) || VK.car;
    const sp = (ride.cvx || 0) * Math.cos(ride.yaw) - (ride.cvz || 0) * Math.sin(ride.yaw);
    if (!S.on) {   // gerade eingeschaltet: geradeaus schauen
      Object.assign(S, { on: true, v: ride.v, yaw: ride.yaw, sp, hx: 0, hz: 0, look: 0, slow: 0, mirOff: false });
      me.yaw = ride.yaw - Math.PI / 2; me.pitch = truck ? -0.1 : -0.06; for (const M of mirs) if (M) M.drawn = false;
    }
    const dy = wrap(ride.yaw - S.yaw); me.yaw += dy; S.yaw = ride.yaw;   // Blick dreht sich mit dem Fahrzeug
    const aim = riderAiming();
    document.body.classList.toggle('kzEgo', !aim); document.body.classList.toggle('kzEgoTruck', truck);
    let rel = wrap(me.yaw - (ride.yaw - Math.PI / 2));
    if (!aim && performance.now() - ride.lastMouse > 2500 && Math.abs(sp) > 2) {   // Maus ruht: langsam wieder nach vorne
      const k = 1 - Math.exp(-2 * dt); rel -= rel * k; me.pitch += ((truck ? -0.1 : -0.06) - me.pitch) * k;
    }
    rel = clamp(rel, 2.5); me.yaw = ride.yaw - Math.PI / 2 + rel;
    // Kopf: kleine, weiche Bewegung beim Beschleunigen, Bremsen und in Kurven
    const h = Math.max(dt, 1e-3), ax = clamp((sp - S.sp) / h, 10), az = clamp(dy / h * sp, 8), s4 = 1 - Math.exp(-4 * dt); S.sp = sp;
    S.hx += (-ax * 0.005 - S.hx) * s4; S.hz += (az * 0.005 - S.hz) * s4; S.look += ((aim ? 0 : (ride.steerS || 0) * 0.1 * Math.min(1, Math.abs(sp) / 5)) - S.look) * s4;
    camera.position.set(-K.back + K.eyeF + S.hx, K.eyeUp, K.eyeSide + S.hz).applyQuaternion(m.root.quaternion).add(m.root.position);
    camera.quaternion.copy(m.root.quaternion).multiply(_q.setFromEuler(E.set(me.pitch + (me.recoilP || 0), -Math.PI / 2 + rel + S.look + (me.recoilY || 0), 0)));
    camera.updateMatrixWorld();
    if (!truck || !m.dash) return;
    m.dash.visible = true;
    const now = performance.now();
    if (now - S.tDash > 60) { S.tDash = now; drawDash(Math.abs(sp) * 3.6); }
    S.slow = dt > 0.03 ? S.slow + dt : Math.max(0, S.slow - dt * 2); if (S.slow > 4) S.mirOff = true;   // zu langsam: Spiegelbilder aus
    const want = mirrorsWanted();
    if (want && now - S.tMir > 33) { S.tMir = now; S.side ^= 1; m.root.updateMatrixWorld(); try { drawMirror(m, S.side); } catch (e) { S.mirOff = true; console.warn('Spiegel:', e); } }
    m.mirs.forEach((p, k) => { p.material = want && mirs[k] && mirs[k].drawn ? mirs[k].mat : mirDark; });
  };
  window.KZ_COCKPIT = S;
})();
