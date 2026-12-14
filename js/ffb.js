'use strict';
/* ======================= Force Feedback =======================
   1) Normale Controller: Vibration im Fahrzeug (Motor/Straße nach Tempo, Bordstein/Gras, Crash, Landung), bei Explosionen in der Nähe.
      Schuss und Treffer vibrieren schon in gamepad.js. Stärke: Optionen → Controller anpassen → Vibrationsstärke.
   2) Selbstgebautes FFB-Lenkrad (Arduino Pro Micro + Hoverboard-Motor): Browser können keine DirectInput-Kräfte senden,
      darum geht die Kraft über WebSerial (Chrome/Edge) als Text „F<-100..100>\n“ ans Arduino (ffb-lenkrad/ffb_lenkrad.ino).
      ~40× pro Sekunde; kommt 200 ms nichts, schaltet das Arduino den Motor selbst ab (Wachhund).
      Vorzeichen: + = Lenkrad-Achse ins Plus (wie bei DirectInput). Falsche Richtung → „Richtung umdrehen“. */
(() => {
  const CFG = Object.assign({ str: 0.25, center: 0.6, max: 0.4, inv: false, auto: false }, (() => { try { return JSON.parse(localStorage.getItem('kz_ffb') || 'null'); } catch (e) { return null; } })() || {});
  const save = () => { try { localStorage.setItem('kz_ffb', JSON.stringify(CFG)); } catch (e) {} };
  const S = { port: null, writer: null, reader: null, busy: false, sendT: 0, f: 0, out: 0, jolts: [], crashSeen: 0, onRoad: true, land: 0, climb: 0,
    rumbleT: 0, testUntil: 0, testF: 0, msg: '', estop: false };
  const enc = new TextEncoder();
  const hasSerial = 'serial' in navigator && !window.KZ_PORTAL && !TOUCH;
  const el = id => document.getElementById(id);

  /* ---------- Einstellungs-Block (Optionen) ---------- */
  function render() {
    if (!el('ffbBox')) return;
    el('ffbBox').classList.toggle('hidden', !hasSerial);
    el('btnFfb').textContent = S.port ? '🛞 Lenkrad-FFB: VERBUNDEN (trennen)' : '🛞 Lenkrad-FFB verbinden (eigenes Arduino-Lenkrad)';
    el('ffbOpts').classList.toggle('hidden', !S.port);
    el('ffbStrIn').value = CFG.str; el('ffbStrVal').textContent = Math.round(CFG.str * 100) + ' %';
    el('ffbMaxIn').value = CFG.max; el('ffbMaxVal').textContent = Math.round(CFG.max * 100) + ' %';
    el('ffbCenIn').value = CFG.center; el('ffbCenVal').textContent = Math.round(CFG.center * 100) + ' %';
    el('ffbInv').textContent = 'Kraft-Richtung umdrehen: ' + (CFG.inv ? 'AN' : 'AUS');
    el('ffbStat').textContent = S.msg;
    el('ffbStat').classList.toggle('hidden', !S.msg);
  }
  const status = m => { S.msg = m; render(); };

  async function connect(port) {
    try {
      if (!port) port = await navigator.serial.requestPort({ filters: [{ usbVendorId: 0x2341 }, { usbVendorId: 0x1B4F }] });
      await port.open({ baudRate: 115200 });   // nie 1200 Baud: das startet beim Pro Micro den Bootloader
      S.port = port; S.writer = port.writable.getWriter(); S.estop = false;
      CFG.auto = true; save();
      status('✅ Verbunden. Kraft kommt nur beim Autofahren. Erst mit wenig Kraft probieren!');
      if (window.showPadToast) showPadToast('🛞 Lenkrad-FFB verbunden');
      readLoop(port);
    } catch (e) {
      if (e && e.name === 'NotFoundError') return status('');   // Auswahl abgebrochen
      status('❌ Nicht verbunden: ' + (e && e.message || e) + ' – ist das Lenkrad eingesteckt und kein anderes Programm (z. B. Cura, Arduino-Monitor) offen?');
      try { if (port && port.readable) await port.close(); } catch (e2) {}
    }
  }
  async function readLoop(port) {
    const dec = new TextDecoder(); let buf = '';
    try {
      S.reader = port.readable.getReader();
      for (;;) {
        const { value, done } = await S.reader.read(); if (done) break;
        buf += dec.decode(value); let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (/^FFB NOTAUS/.test(line)) { S.estop = true; status('⚠ Not-Aus-Schalter ist offen – Motor aus. Schalter schließen, dann geht die Kraft.'); }
          else if (/^FFB OK/.test(line) && S.estop) { S.estop = false; status('✅ Not-Aus geschlossen – Kraft ist an.'); }
        }
      }
    } catch (e) {} finally { try { S.reader.releaseLock(); } catch (e) {} S.reader = null; }
  }
  async function disconnect(msg) {
    const port = S.port; if (!port) return;
    S.port = null;
    try { if (S.writer) { await S.writer.write(enc.encode('F0\n')); S.writer.releaseLock(); } } catch (e) {}
    S.writer = null;
    try { if (S.reader) await S.reader.cancel(); } catch (e) {}
    try { await port.close(); } catch (e) {}
    status(msg || '');
  }
  function send(v) {
    if (!S.writer || S.busy) return;
    S.busy = true;
    S.writer.write(enc.encode('F' + v + '\n')).then(() => { S.busy = false; }, () => { S.busy = false; disconnect('❌ Verbindung zum Lenkrad verloren.'); });
  }

  /* ---------- Stöße (Bordstein, Crash, Explosion …): kurze Zusatzkraft, klingt ab ---------- */
  function jolt(sign, mag, ms) { S.jolts.push({ s: sign || (Math.random() < 0.5 ? -1 : 1), m: mag, t0: performance.now(), ms }); }
  function joltForce(t) {
    let f = 0;
    S.jolts = S.jolts.filter(j => t - j.t0 < j.ms);
    for (const j of S.jolts) f += j.s * j.m * (1 - (t - j.t0) / j.ms);
    return f;
  }
  const rmb = (ms, s, w) => { if (window.rumble) rumble(ms, s, w); };

  /* ---------- jedes Bild ---------- */
  function tick(dt) {
    const t = performance.now();
    const inVeh = running && locked && myId && me.alive && ride.v >= 0 && ride.kind !== 'heli' && ride.kind !== 'plane';
    const inCar = inVeh && ride.kind === 'car';
    let Fd = 0, FdFull = 0;   // Kraft im Lenk-Sinn des Spiels: + = nach links (wie ride.steerS)
    if (inVeh) {
      const sp = Math.hypot(ride.vel.x, ride.vel.z), spK = Math.min(1, sp / 18), road = ride.onRoad !== false;
      // Ereignisse
      if ((ride.crashT || 0) > S.crashSeen + 450) {
        S.crashSeen = ride.crashT;
        const k = Math.min(1, (ride.crashV || 0) / 22);
        if (k > 0.12) { rmb(250 + 350 * k, 0.5 + 0.5 * k, 0.4 + 0.6 * k); jolt(Math.sign(ride.yawRate || 0), 0.4 + 0.6 * k, 160 + 120 * k); }
      }
      if (inCar && ride.onGround && road !== S.onRoad && sp > 4) {   // Bordstein / Straße ↔ Gras
        rmb(120, 0.25 + 0.3 * spK, 0.5); jolt(-Math.sign(ride.steerS || 0), 0.12 + 0.25 * spK, 90);
      }
      S.onRoad = road;
      const land = ride.land || 0;
      if (land > S.land + 0.08) { rmb(160 + 200 * land, 0.3 + 0.7 * land, 0.3 + 0.4 * land); jolt(0, 0.2 + 0.5 * land, 120); }
      S.land = land;
      const climb = ride.climb || 0;
      if (ride.onGround && sp > 3 && Math.abs(climb - S.climb) > 2.5) { const b = Math.min(1, Math.abs(climb - S.climb) / 8); rmb(90, 0.2 + 0.4 * b, 0.3 * b); if (inCar) jolt(0, 0.1 + 0.25 * b, 70); }
      S.climb = climb;
      // Dauer-Brummen am Controller: Motor + Straße, auf Gras/Schotter rauer, Durchdrehen/Driften kribbelt
      if (t > S.rumbleT) {
        S.rumbleT = t + 100;
        const tank = ride.kind === 'tank', spin = Math.min(1, (ride.wspin || 0) + ((ride.slip || 0) > 0.25 && sp > 6 ? 0.35 : 0));
        const strong = tank ? 0.22 + 0.2 * spK : road ? 0.015 + 0.06 * spK : 0.1 + 0.3 * spK;
        const weak = 0.04 + 0.13 * spK + (road ? 0 : 0.12) + 0.3 * spin;
        if (ride.onGround) rumble(140, strong, weak, true);
      }
      // Lenkrad-Kraft (nur Auto): Rückstellmoment der Vorderreifen + Zentrierung, mit dem Tempo schwerer
      if (inCar) {
        // Zentrierkraft (Regler) wirkt schon im Stand, mit Tempo stärker; dazu das Rückstellmoment der Reifen
        // Reifen-Gefühl × Regler „Lenkrad-Kraft“; Feder zur Mitte × Regler „Zentrierkraft“ (direkt, nicht nochmal abgeschwächt)
        const tire = (ride.ffbSat || 0) * (0.3 + 0.7 * spK) * 0.85;
        const drift = Math.min(1, Math.max(0, ((ride.slip || 0) - 0.2) / 0.15)) * Math.min(1, sp / 6);   // nur im echten Drift Richtung Gegenlenken, sonst immer zur Mitte
        const spring = -((ride.steerS || 0) - (ride.ffbFree || 0) * drift) * 1.6;   // Feder zur Stellung, in die die Räder rollen wollen (gerade: Mitte, Drift: Gegenlenken)
        const surf = (road ? 1 : 0.6) * (ride.onGround ? 1 : 0.15);   // Gras: leichter · in der Luft: Räder hängen frei
        Fd = (tire * CFG.str + spring * CFG.center) * surf;
        FdFull = (tire * (CFG.str > 0 ? 1 : 0) + spring * (CFG.center > 0 ? 1 : 0)) * surf;   // gleiche Kraft in voller Stärke: entscheidet, OB Kraft kommt
      }
    } else { S.jolts.length = 0; S.onRoad = true; S.land = 0; S.climb = 0; }

    if (!S.port) return;
    if (t < S.testUntil) Fd = FdFull = S.testF;   // Test-Knopf
    const k = Math.min(1, dt * 25);             // glätten (~40 ms), damit der Motor nicht zittert
    S.f += (Fd - S.f) * k; S.fFull = (S.fFull || 0) + (FdFull - (S.fFull || 0)) * k;
    const jf = t < S.testUntil ? 0 : joltForce(t);
    let total = S.f + jf * CFG.str, totalFull = S.fFull + (CFG.str > 0 ? jf : 0);
    // Spiel-Lenkrichtung → Achse des Lenkrads (moveX ist beim Arduino-Lenkrad umgedreht eingerichtet)
    const ax = PCFG.axes && PCFG.axes.moveX;
    let raw = -total * (ax && ax.inv ? -1 : 1) * (CFG.inv ? -1 : 1);
    // Mindestkraft: der Motor zieht erst ab einer Schwelle – kleine Kräfte werden darauf angehoben, ganz nah an der Mitte = 0 (kein Zittern)
    const x = Math.max(-1, Math.min(1, raw));
    const top = t < S.testUntil ? 100 : Math.max(MIN_F, Math.round(CFG.max * 100));   // Regler „Max. Kraft“: Obergrenze
    // OB und WOHIN Kraft kommt, entscheidet die volle Kraft (Regler leise ≠ gar nichts); wie STARK, die Regler
    const rawFull = -totalFull * (ax && ax.inv ? -1 : 1) * (CFG.inv ? -1 : 1);
    S.out = Math.abs(rawFull) < 0.025 ? 0 : Math.round(Math.sign(rawFull) * (MIN_F + (top - MIN_F) * Math.min(1, Math.max(0, Math.sign(rawFull) * x))));
    S.lastTick = t;
  }

  /* ---------- Explosionen in der Nähe ---------- */
  if (typeof explosionFx === 'function') {
    const _ex = explosionFx;
    window.explosionFx = function (pos) {
      const r = _ex.apply(this, arguments);
      try {
        const d = camera.position.distanceTo(pos);
        if (d < 45) {
          const k = Math.pow(1 - d / 45, 1.5);
          rmb(250 + 450 * k, k, 0.7 * k);
          if (ride.v >= 0 && ride.kind === 'car') jolt(0, 0.6 * k, 150 + 150 * k);
        }
      } catch (e) {}
      return r;
    };
  }
  // Treffer im Auto: kurzer Ruck im Lenkrad
  if (typeof clientHandle === 'function') {
    const _ch = clientHandle;
    window.clientHandle = m => { if (m && m.t === 'dmg' && m.id === myId && ride.v >= 0 && ride.kind === 'car') jolt(0, 0.35, 100); return _ch(m); };
  }

  /* ---------- Einbinden ---------- */
  // gleichmäßig senden (30×/s), egal wie ruckelig die Bilder kommen; bleibt das Spiel >300 ms hängen → 0
  const MIN_F = 25;   // genug, dass das Rad zügig zur Mitte fährt (F40 ≈ voller Weg in 1,5 s)   // knapp über der Arduino-Schwelle; Stärke regelt das Arduino über die Einschaltdauer
  setInterval(() => { if (!S.port) return; send(performance.now() - (S.lastTick || 0) > 300 ? 0 : S.out); }, 33);
  const _pg = window.pollGamepad;
  window.pollGamepad = dt => { if (_pg) _pg(dt); try { tick(dt); } catch (e) {} };
  if (hasSerial) {
    el('btnFfb').onclick = () => S.port ? (CFG.auto = false, save(), disconnect('Getrennt.')) : connect();
    el('ffbMaxIn').oninput = e => { CFG.max = parseFloat(e.target.value); save(); el('ffbMaxVal').textContent = Math.round(CFG.max * 100) + ' %'; };
    el('ffbCenIn').oninput = e => { CFG.center = parseFloat(e.target.value); save(); el('ffbCenVal').textContent = Math.round(CFG.center * 100) + ' %'; };
    el('ffbStrIn').oninput = e => { CFG.str = parseFloat(e.target.value); save(); el('ffbStrVal').textContent = Math.round(CFG.str * 100) + ' %'; };
    el('ffbInv').onclick = () => { CFG.inv = !CFG.inv; save(); render(); };
    el('ffbTest').onclick = () => {
      if (!S.port) return;
      S.testF = -0.25; S.testUntil = performance.now() + 450;   // Spiel-Lenkrichtung RECHTS, kurz und schwach
      status('Test: Das Lenkrad sollte sich gerade kurz nach RECHTS gedreht haben. Ging es nach LINKS → „Kraft-Richtung umdrehen“ drücken.');
    };
    navigator.serial.addEventListener('disconnect', e => { if (e.target === S.port) disconnect('🔌 Lenkrad abgesteckt.'); });
    addEventListener('pagehide', () => { if (S.writer) try { S.writer.write(enc.encode('F0\n')); } catch (e) {} });
    // schon einmal erlaubt → beim Laden automatisch wieder verbinden
    if (CFG.auto) navigator.serial.getPorts().then(ps => { const p = ps.find(q => { const i = q.getInfo(); return i.usbVendorId === 0x2341 || i.usbVendorId === 0x1B4F; }); if (p && !S.port) connect(p); }).catch(() => {});
  }
  render();
  window.KZ_FFB = { S, CFG, jolt, connect, disconnect };   // zum Testen in der Konsole
})();
