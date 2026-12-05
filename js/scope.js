/* ======================= Zielfernrohre =======================
   Linsenbild beim Zielen: Scharfschützengewehr (Mil-Dot-Absehen), 4×-Zielfernrohr (rotes Chevron mit Fallmarken),
   8×-Zielfernrohr (feines Fadenkreuz mit Mil-Dots). Linse mit Randabdunklung, Farbsaum, Glanz; außen halbdunkel.
   Dazu leichtes Schwanken (geduckt ruhiger), Shift = Luft anhalten (max. 4 s, danach wackelt es kurz stärker). */
(function () {
  const css = document.createElement('style');
  css.textContent = `#scope{display:none!important}
  #scope2{position:absolute;inset:0;pointer-events:none;display:none;z-index:5}
  #scope2 .lens{position:absolute;left:50%;top:50%;border-radius:50%;transform:translate(-50%,-50%);
    box-shadow:0 0 0 2.2vmin #0a0a0a, 0 0 0 2.6vmin rgba(0,0,0,.5), 0 0 0 200vmax rgba(0,0,0,.18), inset 0 0 0 .9vmin #050505, inset 0 0 5vmin 2vmin rgba(0,0,0,.85), inset 0 0 1.2vmin .9vmin rgba(60,90,140,.35)}
  #scope2 .glare{position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle at 32% 28%,rgba(255,255,255,.07),transparent 38%)}
  #scope2 svg{position:absolute;inset:0;width:100%;height:100%}
  #scope2 .breath{position:absolute;left:50%;bottom:9vh;transform:translateX(-50%);color:#fff;font:600 14px sans-serif;text-shadow:0 1px 3px #000;opacity:.85}`;
  document.head.appendChild(css);
  const root = document.createElement('div'); root.id = 'scope2';
  root.innerHTML = '<div class="lens"><svg viewBox="-100 -100 200 200"></svg><div class="glare"></div></div><div class="breath"></div>';
  document.body.appendChild(root);
  const lens = root.querySelector('.lens'), svg = root.querySelector('svg'), breathEl = root.querySelector('.breath');
  // kleines Kreuz für 4×/8× (ohne Abdunkeln)
  const xh = document.createElement('div');
  xh.style.cssText = 'position:absolute;left:50%;top:50%;width:7vmin;height:7vmin;transform:translate(-50%,-50%);display:none';
  xh.innerHTML = '<svg viewBox="-10 -10 20 20" style="width:100%;height:100%"><path d="M-10 0H-1.5M1.5 0H10M0 -10V-1.5M0 1.5V10" stroke="#000" stroke-width="1.6" opacity=".55"/><path d="M-10 0H-1.5M1.5 0H10M0 -10V-1.5M0 1.5V10" stroke="#fff" stroke-width=".7"/></svg>';
  root.appendChild(xh);

  // Absehen (Koordinaten: Linse = Kreis mit Radius 100)
  const L = (x1, y1, x2, y2, w, c = '#000') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${w}"/>`;
  const D = (x, y, r, c = '#000') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  function milDot(thin) {
    let s = L(-100, 0, -14, 0, 2.2) + L(14, 0, 100, 0, 2.2) + L(0, -100, 0, -14, 2.2) + L(0, 14, 0, 100, 2.2)   // dicke Außenbalken
      + L(-14, 0, 14, 0, thin) + L(0, -14, 0, 14, thin);                                                     // feine Mitte
    for (let i = 1; i <= 8; i++) { const d = i * 10; s += D(d, 0, 1.3) + D(-d, 0, 1.3) + D(0, d, 1.3) + D(0, -d, 1.3); }
    return s + D(0, 0, 0.6, '#d22');
  }
  function chevron() {   // 4× (ACOG-Bauart): rotes Dreieck, darunter Fallmarken für Entfernungen
    let s = '<path d="M0 -1 L-6 9 L-4.2 9 L0 2.2 L4.2 9 L6 9 Z" fill="#ff3020" style="filter:drop-shadow(0 0 1.2px #ff3020)"/>'
      + L(0, 10, 0, 62, 0.8) + L(-100, 0, -40, 0, 1.6) + L(40, 0, 100, 0, 1.6);
    [[18, 13], [28, 10], [38, 8], [48, 6], [58, 4.5]].forEach(([y, w], i) => { s += L(-w, y, w, y, 0.8) + `<text x="${w + 2}" y="${y + 1.5}" font-size="4" fill="#000">${i + 4}</text>`; });
    return s;
  }
  const cross = () => L(-100, 0, 100, 0, 1.3) + L(0, -100, 0, 100, 1.3);   // nur ein schlichtes Kreuz
  const RET = { sniper: [cross(), 30], x4: [cross(), 24], x8: [cross(), 28] };   // Linsen-Radius in vmin: kleiner, drumherum bleibt das Bild sichtbar
  let cur = '';
  function setMode(m) {
    if (m === cur) return; cur = m;
    const ch = document.getElementById('cross'); if (ch) ch.style.visibility = m ? 'hidden' : '';   // beim Blick durchs Zielfernrohr: normales Zielkreuz weg
    if (!m) { root.style.display = 'none'; return; }
    root.style.display = 'block';
    if (m === 'xh') { lens.style.display = 'none'; xh.style.display = 'block'; return; }
    lens.style.display = ''; xh.style.display = 'none';
    svg.innerHTML = RET[m][0];
    const d = RET[m][1] * 2 + 'vmin'; lens.style.width = lens.style.height = d;
  }
  function mode() {
    if (typeof me === 'undefined' || !me.alive || !me.scoped || typeof WEAPONS === 'undefined') return '';
    if (typeof ride !== 'undefined' && ride.v >= 0) return '';
    const w = WEAPONS[me.weapon]; if (!w) return '';
    if (w.scope) return camera.fov < 40 ? 'sniper' : '';
    const o = typeof attOf === 'function' ? (attOf(me.weapon) || {}).opt : '';
    // 4×/8× aus der Werkstatt: kein Linsen-Bild, normales Zielen über die Waffe – nur ein kleines Kreuz in der Mitte
    if ((o === 'acog' || o === 'x8') && (me.adsT || 0) > 0.82 && !(me.reloading > 0)) return 'xh';
    return '';
  }

  // Schwanken + Luft anhalten
  let t = 0, breath = 4, held = false, shakeAfter = 0;
  const SW = [0, 0]; window.SCOPE_SWAY = SW;
  window.scopeSway = dt => {
    t += dt; const m = cur;
    const shift = typeof keys !== 'undefined' && !!(keys.ShiftLeft || keys.ShiftRight);
    held = !!m && shift && breath > 0;
    if (held) breath = Math.max(0, breath - dt); else { breath = Math.min(4, breath + dt * 0.8); }
    if (m && shift && breath <= 0 && !shakeAfter) shakeAfter = 1.2;
    if (shakeAfter > 0) shakeAfter = Math.max(0, shakeAfter - dt); if (!shift && breath > 1) shakeAfter = 0;
    let a = !m || m === 'xh' ? 0 : m === 'x4' ? 0.0014 : 0.0026;   // beim kleinen Kreuz kein Extra-Schwanken        // Grundschwanken (stärkere Vergrößerung = mehr)
    if (me.crouch) a *= 0.45;
    if (Math.hypot(me.vel.x, me.vel.z) > 1.5) a *= 2.2;
    if (held) a *= 0.12; else if (shakeAfter > 0) a *= 2.5;
    const tx = (Math.sin(t * 0.83) + Math.sin(t * 1.71) * 0.4) * a, ty = (Math.sin(t * 1.17 + 1) + Math.sin(t * 2.3) * 0.35) * a * 0.7;
    SW[0] += (ty - SW[0]) * Math.min(1, dt * 6); SW[1] += (tx - SW[1]) * Math.min(1, dt * 6);
    breathEl.textContent = m && m !== 'xh' ? (held ? '🫁 Luft angehalten' : breath < 4 ? '' : 'Shift = Luft anhalten') : '';
  };
  window.scopeOverlayOn = () => !!cur && cur !== 'xh';   // beim kleinen Kreuz bleibt die Waffe sichtbar
  (function loop() { setMode(mode()); requestAnimationFrame(loop); })();
})();
