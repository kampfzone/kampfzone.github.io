'use strict';
/* ======================= Luftfracht (wie die Spedition, nur mit Flugzeugen) =======================
   P → „✈ Luftfracht“: Auftrag annehmen → zum Start-Flugplatz → im Flugzeug auf dem Vorfeld anhalten = beladen
   → fliegen → am Ziel-Flugplatz landen und auf dem Vorfeld anhalten = abliefern. Harte Landungen = Schaden = weniger Lohn.
   Größere Flugzeuge (Passagierjet, Transporter) tragen mehr und zahlen mehr; sie werden im Menü freigeschaltet (Fluglizenz).
   Alles nur bei dir (localStorage „kz_air“), Geld = deine Coins. */
(function () {
  const AF = window.AIRFIELDS || [], TK = window.KZ_TRUCK;
  if (AF.length < 2 || !TK || typeof vehicles === 'undefined') return;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const byId = id => AF.find(f => f.id === id);
  const BP = window.BIGPLANE || {};
  const CLS = { 1: { n: 'Kleinflugzeug', t: [0.4, 1.4], k: 1, ct: 'plane' }, 2: { n: 'Passagierjet', t: [3, 6], k: 2.3, ct: 'p2' }, 3: { n: 'Transporter', t: [10, 22], k: 4.6, ct: 'p4' } };
  const LIC_PRICE = { 2: 25000, 3: 90000 };
  const ST = { lic: { 2: false, 3: false }, jobs: 0, earned: 0, dmg: 0 };
  try { const s = JSON.parse(localStorage.getItem('kz_air') || 'null'); if (s) { Object.assign(ST, s); ST.lic = Object.assign({ 2: false, 3: false }, s.lic || {}); } } catch (e) {}
  const save = () => { try { localStorage.setItem('kz_air', JSON.stringify(ST)); } catch (e) {} };
  const maxCls = f => f.big ? 3 : 2;   // Transporter nur auf großen Flughäfen
  const planeCls = v => v && v.kind === 'plane' && v.ctype !== 'jet' ? (BP[v.ctype] ? BP[v.ctype].cls : 1) : 0;
  const inPlane = () => ride.v >= 0 && planeCls(vehicles[ride.v]) > 0;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  const CARGO = [
    { n: 'Post und Pakete', r: 1.0 }, { n: 'Medikamente', r: 1.5 }, { n: 'Ersatzteile', r: 1.15 }, { n: 'Schnittblumen', r: 1.2 },
    { n: 'Elektronik', r: 1.4 }, { n: 'Frischer Fisch', r: 1.3 }, { n: 'Maschinen', r: 1.1 }, { n: 'Hilfsgüter', r: 0.95 }, { n: 'Zeitungen', r: 0.85 },
  ];
  const MKT = { offers: [], t: 0 };
  function genOffers() {
    const out = [];
    for (let k = 0; k < 400 && out.length < 9; k++) {
      const cls = out.length < 4 ? 1 : out.length < 7 ? 2 : 3;
      const A = AF.filter(f => maxCls(f) >= cls); if (A.length < 2) continue;
      const a = A[Math.random() * A.length | 0], b = A[Math.random() * A.length | 0];
      if (a === b || out.some(o => o.a === a.id && o.b === b.id && o.cls === cls)) continue;
      const c = Math.random() * CARGO.length | 0, [t0, t1] = CLS[cls].t, t = Math.round((t0 + Math.random() * (t1 - t0)) * 10) / 10;
      const m = dist(a.load, b.load), km = m / 1000;
      const reward = Math.round((200 + km * 300) * CLS[cls].k * CARGO[c].r / 10) * 10;
      out.push({ c, cls, a: a.id, b: b.id, t, m, reward, time: Math.round(150 + m / 22) });
    }
    out.sort((x, y) => x.cls - y.cls || y.reward - x.reward);
    MKT.offers = out; MKT.t = performance.now();
  }
  let JOB = null;
  function accept(o) {
    if (JOB) { showMsg('Du hast schon einen Luftfracht-Auftrag'); return; }
    if (o.cls > 1 && !ST.lic[o.cls]) { showMsg(`Dafür brauchst du die Lizenz für den ${CLS[o.cls].n}`); return; }
    JOB = Object.assign({}, o, { phase: 'load', t0: performance.now(), dmg: 0, stopT: 0 });
    const a = byId(o.a); if (window.navSet) navSet(a.load[0], a.load[1]);
    TK.closeMenu(); showMsg(`✈ Auftrag angenommen: ${CARGO[o.c].n} – flieg/fahr zum ${a.name} (Navi ist gesetzt)`);
  }
  function cancel(msg) { if (!JOB) return; JOB = null; if (window.navSet) navSet(null); showMsg(msg || '✈ Luftfracht-Auftrag abgebrochen'); }
  document.addEventListener('kzaction', e => { if (e.detail === 'jobCancel' && JOB) cancel(); });
  function deliver() {
    const a = byId(JOB.a), b = byId(JOB.b), used = (performance.now() - JOB.t0) / 1000, onTime = used <= JOB.time, dmg = Math.min(1, JOB.dmg);
    let sum = JOB.reward; const cut = Math.round(sum * dmg), adj = onTime ? Math.round(sum * 0.15) : -Math.round(sum * 0.25), co = TK.CO.founded ? Math.round(sum * 0.1) : 0;
    sum = Math.max(20, sum - cut + adj + co);
    TK.earn(sum); ST.jobs++; ST.earned += sum; ST.dmg += dmg; save();
    const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const html = `<div class="jrT">✈ Luftfracht abgeliefert!</div><div class="jrS">${esc(CARGO[JOB.c].n)} (${JOB.t} t) · ${esc(a.name)} → ${esc(b.name)}</div>
      <table><tr><td>Frachtlohn (${(JOB.m / 1000).toFixed(1)} km, ${CLS[JOB.cls].n})</td><td>${fmt(JOB.reward)}</td></tr>
      <tr><td>Schaden ${Math.round(dmg * 100)} % (harte Landungen)</td><td>${cut ? '−' + fmt(cut) : '0'}</td></tr>
      <tr><td>${onTime ? 'Pünktlich' : 'Verspätet'} (${mmss(used)} / ${mmss(JOB.time)})</td><td>${adj >= 0 ? '+' : '−'}${fmt(Math.abs(adj))}</td></tr>
      ${co ? `<tr><td>Firmenbonus ${esc(TK.CO.name)}</td><td>+${fmt(co)}</td></tr>` : ''}
      <tr class="jrSum"><td>Gesamt</td><td>+${fmt(sum)} Coins</td></tr></table>`;
    if (typeof showReceipt === 'function') showReceipt(html); else showMsg(`✈ Geliefert! +${fmt(sum)} Coins`);
    if (window.initAudio) { initAudio(); sndBeep(660, 0.1, 0.12, 'triangle'); setTimeout(() => sndBeep(990, 0.18, 0.12, 'triangle'), 110); }
    JOB = null; if (window.navSet) navSet(null); genOffers();
  }

  /* ---------- Menü-Reiter (in company.js eingehängt) ---------- */
  const mmss = s => { s = Math.max(0, s); return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
  function html() {
    if (!MKT.offers.length || performance.now() - MKT.t > 300000) genOffers();
    let h = '';
    if (JOB) h += `<p>Aktueller Flug: <b>${esc(CARGO[JOB.c].n)}</b> (${JOB.t} t, ${CLS[JOB.cls].n}) · ${esc(byId(JOB.a).name)} → ${esc(byId(JOB.b).name)} · <span class="pay">${fmt(JOB.reward)} Coins</span>
      <button data-air="nav">📍 Navi</button> <button data-air="cancel">Abbrechen</button></p>`;
    h += `<table><tr><th>Fracht</th><th>Flugzeug</th><th>Von</th><th>Nach</th><th class="r">Flug</th><th class="r">Zeit</th><th class="r">Lohn</th><th></th></tr>`;
    MKT.offers.forEach((o, k) => {
      const a = byId(o.a), b = byId(o.b), ok = o.cls === 1 || ST.lic[o.cls];
      h += `<tr><td>📦 <b>${esc(CARGO[o.c].n)}</b><br><span class="note">${o.t} t</span></td><td>${o.cls === 1 ? '🛩' : o.cls === 2 ? '✈' : '🛫'} ${CLS[o.cls].n}${ok ? '' : '<br><span class="note">🔒 Lizenz fehlt</span>'}</td>
        <td>${esc(a.name)}<br><span class="note">${(dist([me.pos.x, me.pos.z], a.load) / 1000).toFixed(1)} km weg</span></td><td>${esc(b.name)}</td>
        <td class="r">${(o.m / 1000).toFixed(1)} km</td><td class="r">${mmss(o.time)}</td><td class="r pay">${fmt(o.reward)}</td>
        <td class="r"><button class="go" data-air="acc" data-k="${k}" ${JOB || !ok ? 'disabled' : ''}>Annehmen</button></td></tr>`;
    });
    h += `</table><p class="note">So geht's: ① Annehmen – Navi führt zum Start-Flugplatz · ② in ein passendes Flugzeug steigen und auf dem Vorfeld (grüner Kreis) anhalten = beladen ·
      ③ zum Ziel fliegen, landen, auf dem Vorfeld anhalten = abliefern. Harte Landungen machen Schaden (weniger Lohn), pünktlich = +15 %, verspätet = −25 %${TK.CO.founded ? ', Firmenbonus +10 %' : ''}.
      <button data-air="new">🔄 Neue Angebote</button></p>`;
    h += `<h3>🛫 Fluglizenzen (größere Flugzeuge = mehr Fracht, mehr Lohn)</h3><table><tr><th>Flugzeug</th><th>Fracht</th><th>Fliegt sich</th><th></th></tr>
      <tr><td>🛩 Kleinflugzeug</td><td>bis 1,4 t</td><td>wendig, kurze Piste</td><td class="r">frei</td></tr>`;
    for (const c of [2, 3]) {
      const bp = BP[CLS[c].ct];
      h += `<tr><td>${c === 2 ? '✈' : '🛫'} ${esc(bp ? bp.name : CLS[c].n)}</td><td>bis ${CLS[c].t[1]} t · Lohn ×${CLS[c].k}</td><td>${c === 2 ? 'schwerer, braucht ~300 m Piste' : 'sehr träge, braucht ~500 m Piste, nur große Flughäfen'}</td>
        <td class="r">${ST.lic[c] ? '✅ freigeschaltet' : `<button data-air="lic" data-k="${c}">Lizenz kaufen – ${fmt(LIC_PRICE[c])}</button>`}</td></tr>`;
    }
    h += `</table><h3>🗺 Flugplätze</h3><table><tr><th>Name</th><th>Piste</th><th></th></tr>`;
    AF.forEach(f => h += `<tr><td>${f.big ? '🛫' : '🛩'} ${esc(f.name)}</td><td>${Math.round(f.L)} m ${f.asph ? 'Asphalt' : 'Gras'}${f.big ? ' · großer Flughafen' : ''}</td>
      <td class="r"><button data-air="navf" data-k="${f.id}">📍 Navi</button></td></tr>`);
    h += `</table><p class="note">Bisher: ${ST.jobs} Flüge · ${fmt(Math.round(ST.earned))} Coins verdient · Ø Schaden ${ST.jobs ? Math.round(ST.dmg / ST.jobs * 100) : 0} %</p>`;
    return h;
  }
  function click(D) {
    if (D.air === 'acc') accept(MKT.offers[+D.k]);
    else if (D.air === 'cancel') cancel();
    else if (D.air === 'new') genOffers();
    else if (D.air === 'nav' && JOB) { const f = byId(JOB.phase === 'load' ? JOB.a : JOB.b); navSet(f.load[0], f.load[1]); TK.closeMenu(); }
    else if (D.air === 'navf') { const f = byId(D.k); navSet(f.load[0], f.load[1]); TK.closeMenu(); showMsg(`📍 Navi zum ${f.name}`); }
    else if (D.air === 'lic') { const c = +D.k; if (!ST.lic[c] && TK.pay(LIC_PRICE[c])) { ST.lic[c] = true; save(); showMsg(`🛫 Lizenz für den ${CLS[c].n} gekauft!`); } }
  }
  window.KZ_AIR = { html, click, AF, ST, get job() { return JOB; }, genOffers, accept, deliver };

  /* ---------- Zielmarke, HUD, Beladen/Abliefern, harte Landungen ---------- */
  const RING = new THREE.Mesh(new THREE.TorusGeometry(1, 0.02, 6, 64), new THREE.MeshBasicMaterial({ color: 0x3dff7a, transparent: true, opacity: 0.85 }));
  RING.rotation.x = Math.PI / 2; RING.visible = false; scene.add(RING);
  const BEAM = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 160, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0x3dff7a, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
  BEAM.visible = false; scene.add(BEAM);
  const hud = document.createElement('div');
  hud.style.cssText = 'position:fixed;left:12px;top:390px;z-index:6;background:rgba(8,14,20,.8);border:1px solid #3dff7a;border-radius:10px;padding:8px 12px;color:#fff;font:13px/1.35 system-ui,Arial;max-width:310px;display:none';
  document.body.appendChild(hud);
  const ZR = 45;   // Vorfeld-Radius
  let prevVyS = 0, prevY = null, prevV = 0, wasG = true, last = performance.now(), hudT = 0;
  (function loop() {
    requestAnimationFrame(loop);
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    try { tick(dt, now); } catch (e) { if (!loop.err) { loop.err = 1; console.error('Luftfracht:', e); } }
  })();
  function tick(dt, now) {
    {
      // Landungen messen (auch ohne Auftrag, damit Schaden fair zählt)
      if (inPlane()) {
        const y = ride.pos.y, vy = prevY === null ? 0 : (y - prevY) / Math.max(dt, 1e-3), g = !!ride.onGround, v = ride.planeV || 0;
        if (JOB && JOB.phase === 'fly') {
          if (!wasG && g) {   // aufgesetzt
            const hard = -Math.min(prevVyS, vy);
            if (hard > 2.2) { const d = Math.min(0.35, (hard - 2.2) * 0.09); JOB.dmg += d; showMsg(`💥 Harte Landung! Fracht beschädigt (+${Math.round(d * 100)} %)`); }
            else showMsg('✈ Sanfte Landung – gut gemacht!');
          }
          if (prevV > 12 && v < 0.5) { JOB.dmg += 0.5; showMsg('💥 Bruchlandung – die Fracht ist schwer beschädigt'); }
        }
        prevVyS = vy; prevY = y; wasG = g; prevV = v;
      } else { prevY = null; wasG = true; prevV = 0; }
      if (!JOB || !running) { RING.visible = BEAM.visible = false; hud.style.display = 'none'; return; }
      const f = byId(JOB.phase === 'load' ? JOB.a : JOB.b), [tx, tz] = f.load, gy = groundH(tx, tz, 500);
      RING.visible = BEAM.visible = true; RING.scale.setScalar(ZR); RING.position.set(tx, gy + 0.4, tz); BEAM.position.set(tx, gy + 80, tz);
      BEAM.material.opacity = 0.16 + 0.08 * Math.sin(now / 300);
      const px = ride.v >= 0 ? ride.pos.x : me.pos.x, pz = ride.v >= 0 ? ride.pos.z : me.pos.z, dd = Math.hypot(tx - px, tz - pz);
      let msg = '';
      if (dd < ZR) {
        const cls = inPlane() ? planeCls(vehicles[ride.v]) : 0, slow = inPlane() && ride.onGround && (ride.planeV || 0) < 1.5;
        if (!cls) msg = 'In ein Flugzeug steigen (E)';
        else if (cls < JOB.cls) msg = `Für ${JOB.t} t brauchst du den ${CLS[JOB.cls].n}`;
        else if (!slow) msg = 'Auf dem Vorfeld anhalten (S = bremsen)';
        else {
          JOB.stopT += dt; msg = JOB.phase === 'load' ? 'Wird beladen …' : 'Wird entladen …';
          if (JOB.stopT > 2) {
            JOB.stopT = 0;
            if (JOB.phase === 'load') { JOB.phase = 'fly'; const b = byId(JOB.b); navSet(b.load[0], b.load[1]); showMsg(`📦 Beladen! Ziel: ${b.name} – Navi ist gesetzt. Sanft landen!`); if (window.sndThud) sndThud(0.4); }
            else { deliver(); return; }
          }
        }
      } else JOB.stopT = 0;
      if (window.NAV && !NAV.tgt && dd > 80) navSet(tx, tz);
      if (now - hudT > 200) {
        hudT = now; const left = JOB.time - (now - JOB.t0) / 1000;
        hud.style.borderColor = left < 0 ? '#ff5a4a' : '#3dff7a';
        hud.innerHTML = `✈ <b style="color:#ffcc33">${esc(CARGO[JOB.c].n)}</b> · ${JOB.t} t · ${CLS[JOB.cls].n}<br><span style="color:#9fd8ff;font-size:12px">${JOB.phase === 'load' ? '① Beladen in: ' : '② Liefern nach: '}${esc(f.name)}</span><br>
          📍 ${dd > 1000 ? (dd / 1000).toFixed(1) + ' km' : Math.round(dd) + ' m'} · ⏱ ${left >= 0 ? mmss(left) : '−' + mmss(-left) + ' zu spät'} · 💥 ${Math.round(Math.min(1, JOB.dmg) * 100)} %
          ${msg ? `<br><b style="color:#ffcc33">${msg}</b>` : ''}<br><span style="color:#9fd8ff;font-size:12px">💰 ${fmt(JOB.reward)} Coins · P = Menü · J = abbrechen</span>`;
        hud.style.display = '';
      }
    }
  }
  window.KZ_AIR.tick = tick;


  /* ---------- Karte: Pisten + Namen, Ziel ---------- */
  const prevMarks = window.mapExtraMarks;
  window.mapExtraMarks = function (g, P, big, fs) {
    if (prevMarks) { g.save(); try { prevMarks(g, P, big, fs); } catch (e) {} g.restore(); }
    for (const f of AF) {
      const p = P(f.a[0], f.a[1]), q = P(f.b[0], f.b[1]);
      if (p && q) { g.strokeStyle = f.asph ? '#cfd3d6' : '#8fcf6a'; g.lineWidth = big ? (f.big ? 7 : 5) : (f.big ? 3 : 2); g.lineCap = 'butt'; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); }
      const c = P(f.load[0], f.load[1]); if (!c) continue;
      g.textAlign = 'center'; g.font = `${big ? Math.max(20, fs) : 11}px sans-serif`; g.fillStyle = '#fff'; g.fillText(f.big ? '🛫' : '🛩', c[0], c[1] + 4);
      if (big) { g.font = `bold ${Math.max(13, Math.round(fs * 0.7))}px system-ui,sans-serif`; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(f.name, c[0], c[1] + fs + 6); g.fillStyle = '#c8f0ff'; g.fillText(f.name, c[0], c[1] + fs + 6); }
    }
    if (JOB) { const f = byId(JOB.phase === 'load' ? JOB.a : JOB.b), c = P(f.load[0], f.load[1]); if (c) { g.strokeStyle = '#3dff7a'; g.lineWidth = big ? 4 : 2; g.beginPath(); g.arc(c[0], c[1], big ? 18 : 8, 0, 7); g.stroke(); } }
  };
})();
