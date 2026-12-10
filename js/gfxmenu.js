'use strict';
/* ======================= Grafik-Menü: Voreinstellungen + jede Einstellung einzeln =======================
   Gespeichert in localStorage „kz_gfxc“ (Einzelwerte, „auto“ = wie die Voreinstellung) und „kz_gfx2“ (Voreinstellung).
   Wird nach jeder Grafikstufe (applyGfx in map.js) obendrauf angewendet. Erreichbar über Optionen (auch im Pause-Menü). */
(function () {
  const A = 'auto', AUTO = ['auto', 'Automatisch (wie Voreinstellung)'];
  const ON_OFF = [AUTO, ['on', 'An'], ['off', 'Aus']];
  // [Schlüssel, Bereich, Name, Optionen, braucht Neuladen?, Erklärung]
  const S = [
    ['scale', 'Bild', 'Auflösung (Render-Skalierung)', [AUTO, ['0.35', '35 % (Kartoffel)'], ['0.5', '50 %'], ['0.7', '70 %'], ['0.85', '85 %'], ['1', '100 %'], ['1.25', '125 %'], ['1.5', '150 % (sehr scharf)']], false, 'Weniger = verschwommener, aber viel mehr FPS'],
    ['fps', 'Bild', 'FPS-Grenze', [AUTO, ['0', 'Unbegrenzt'], ['30', '30'], ['45', '45'], ['60', '60'], ['90', '90'], ['120', '120']], false, 'Spart Strom und hält den PC kühler'],
    ['aa', 'Bild', 'Kantenglättung', [AUTO, ['off', 'Aus'], ['fxaa', 'FXAA (günstig)'], ['msaa', 'MSAA 4× (teuer)']], false, ''],
    ['fpsbox', 'Bild', 'FPS-Anzeige', [['on', 'An'], ['off', 'Aus']], false, ''],
    ['view', 'Welt', 'Sichtweite / Nebel', [AUTO, ['0.35', 'Sehr kurz'], ['0.55', 'Kurz'], ['0.8', 'Mittel'], ['1', 'Normal'], ['1.3', 'Weit']], false, 'Kürzer = weniger Häuser zu zeichnen'],
    ['shadow', 'Welt', 'Schatten', [AUTO, ['off', 'Aus'], ['512', 'Sehr niedrig (512)'], ['1024', 'Niedrig (1024)'], ['2048', 'Hoch (2048)'], ['4096', 'Ultra (4096)']], false, 'Schatten kosten am meisten Leistung'],
    ['tex', 'Welt', 'Texturschärfe (schräg)', [AUTO, ['1', 'Niedrig'], ['4', 'Mittel'], ['16', 'Hoch']], false, ''],
    ['relief', 'Welt', 'Relief-Texturen (Normal Maps)', ON_OFF, false, 'Unebenheiten auf Wänden und Boden'],
    ['grass', 'Welt', 'Gras', [AUTO, ['off', 'Aus'], ['low', 'Wenig'], ['perf', 'Mittel'], ['medium', 'Viel'], ['high', 'Sehr viel']], false, ''],
    ['trees', 'Welt', 'Bäume und Deko', [AUTO, ['all', 'Alle, schöne Form'], ['simple', 'Alle, einfache Form'], ['none', 'Keine Bäume/Büsche']], false, 'Ohne Bäume läuft man durch ihre Stellen'],
    ['blender', 'Welt', 'Blender-Fichten (Karte Welt)', [['on', 'An'], ['off', 'Aus (einfache Bäume)']], true, 'Lädt die Karte Welt viel schneller'],
    ['sky', 'Welt', 'Foto-Himmel (HDR) + Spiegelungen', ON_OFF, false, 'Aus = einfarbiger Himmel'],
    ['bloom', 'Effekte', 'Leuchten (Bloom)', ON_OFF, false, ''],
    ['ssao', 'Effekte', 'Umgebungsverdeckung (SSAO)', ON_OFF, false, 'Dunkle Ecken – sehr teuer'],
    ['grade', 'Effekte', 'Farblook (Kino-Farben)', ON_OFF, false, ''],
    ['fx', 'Effekte', 'Partikel (Funken, Rauch)', ON_OFF, false, ''],
    ['char', 'Effekte', 'Spielfiguren', [AUTO, ['glb', '3D-Soldat (schön)'], ['simple', 'Einfache Figur (schnell)']], true, ''],
  ];
  const PRESETS = [['kartoffel', 'Kartoffel 🥔'], ['low', 'Niedrig'], ['medium', 'Mittel'], ['high', 'Hoch'], ['ultra', 'Ultra']];
  let C = {}; try { C = JSON.parse(localStorage.getItem('kz_gfxc') || '{}') || {}; } catch (e) {}
  const save = () => { try { localStorage.setItem('kz_gfxc', JSON.stringify(C)); } catch (e) {} };
  const get = k => C[k] || (k === 'fpsbox' ? (localStorage.getItem('kz_fps') === '0' ? 'off' : 'on') : k === 'blender' ? 'on' : A);
  const bool = k => get(k) === A ? null : get(k) === 'on';
  const loadedAt = { blender: get('blender'), char: get('char') };

  let VB = null;
  /* ---------- Anwenden (nach jeder Grafikstufe) ---------- */
  window.applyGfxCustom = function () {
    if (typeof renderer === 'undefined' || typeof scene === 'undefined' || !scene.fog) return;
    const v = k => get(k);
    if (v('scale') !== A) renderer.setPixelRatio(+v('scale'));
    if (v('fps') !== A) window.KZ_FPSCAP = +v('fps');
    // Sichtweite: Werte der Stufe malnehmen
    if (v('view') !== A && typeof CULL_DIST !== 'undefined') {
      // Grundwerte der Stufe merken, damit zweimaliges Anwenden nicht doppelt verkleinert
      const cur = [scene.fog.near, scene.fog.far, camera.far, CULL_DIST];
      const base = VB && cur.every((x, i) => x === VB.set[i]) ? VB.base : cur, f = +v('view');
      const set = [base[0] * f, base[1] * f, Math.max(60, base[2] * f), Math.max(60, base[3] * f)];
      [scene.fog.near, scene.fog.far, camera.far, CULL_DIST] = set; camera.updateProjectionMatrix(); VB = { base, set };
    }
    if (v('shadow') === 'off') sun.castShadow = false;
    else if (v('shadow') !== A) {
      const n = +v('shadow'); sun.castShadow = true; renderer.shadowMap.autoUpdate = true;
      if (sun.shadow.mapSize.x !== n) { sun.shadow.mapSize.set(n, n); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    }
    if (v('relief') !== A && typeof setRelief === 'function') setRelief(v('relief') === 'off');
    if (v('tex') !== A) {
      const a = Math.min(+v('tex'), renderer.capabilities.getMaxAnisotropy()), seen = new Set();
      scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) for (const t of [m.map, m.normalMap]) if (t && !seen.has(t) && t.anisotropy !== a) { seen.add(t); t.anisotropy = a; t.needsUpdate = true; } });
    }
    window.KZ_GRASS = v('grass') === A ? undefined : v('grass');
    if (window.grassI) {
      const g = window.grassI; if (g.userData.n0 === undefined) g.userData.n0 = g.count;
      const d = { off: 0, low: 0.25, perf: 0.5, medium: 0.8, high: 1 }[v('grass')];
      if (d !== undefined) { g.count = Math.round(g.userData.n0 * d); g.visible = d > 0; } else g.count = g.userData.n0;
    }
    // Bäume: undefined = wie die Stufe
    const t = v('trees');
    window.KZ_NOTREES = t === A ? undefined : t === 'none';
    if (typeof foliageList === 'function' && typeof gfxClean === 'function') {
      const hide = gfxClean();
      if (t !== A || hide) { for (const o of foliageList()) o.visible = !hide; if (typeof setTreeBoxes === 'function') setTreeBoxes(!hide); }
      if (t !== A && window.setTreeLOD) setTreeLOD(t === 'simple');
    }
    if (bool('sky') !== null && typeof setSkyOn === 'function') setSkyOn(bool('sky'));
    window.KZ_PFX = { bloom: bool('bloom'), ssao: bool('ssao'), grade: bool('grade'), aa: v('aa') === A ? null : v('aa') };
    if (bool('fx') !== null) window.KZ_NOFX = !bool('fx');
    if (v('char') !== A) window.KZ_SIMPLECHAR = v('char') === 'simple';
  };
  function applyAll() {
    const p = $('gfxIn').value;
    if (typeof applyGfxU === 'function') { applyGfxU(p); applyGfxCustom(); }
    else try { localStorage.setItem('kz_gfx2', p); } catch (e) {}
  }

  /* ---------- Menü ---------- */
  const css = document.createElement('style');
  css.textContent = `#gfxMenu{position:fixed;inset:0;z-index:100000;background:rgba(4,7,12,.82);display:flex;align-items:center;justify-content:center;font-family:Rajdhani,system-ui,sans-serif}
  #gfxMenu.hidden{display:none}
  #gfxMenu .gm{background:#121821;border:1px solid #2c3644;border-top:3px solid #ffb020;border-radius:6px;width:min(720px,calc(100vw - 32px));max-height:calc(100vh - 40px);display:flex;flex-direction:column;color:#e8edf3}
  #gfxMenu .gmh{display:flex;align-items:center;gap:10px;padding:14px 18px 8px}
  #gfxMenu h2{margin:0;font-size:24px;letter-spacing:2px;flex:1}
  #gfxMenu .gmx{background:none;border:1px solid #3a4656;color:#e8edf3;font-size:18px;width:36px;height:36px;border-radius:4px;cursor:pointer}
  #gfxMenu .gmp{display:flex;flex-wrap:wrap;gap:6px;padding:0 18px 10px}
  #gfxMenu .gmp button{flex:1;min-width:96px;padding:9px 6px;background:#1d2633;border:1px solid #344152;color:#e8edf3;font:700 15px Rajdhani,system-ui,sans-serif;border-radius:4px;cursor:pointer}
  #gfxMenu .gmp button.on{background:#ffb020;color:#111;border-color:#ffb020}
  #gfxMenu .gmb{overflow:auto;padding:0 18px 8px}
  #gfxMenu h3{font-size:13px;letter-spacing:2px;color:#ffb020;margin:12px 0 4px;text-transform:uppercase}
  #gfxMenu .gr{display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid #1f2834}
  #gfxMenu .gr label{flex:1;font-size:15px;font-weight:600}
  #gfxMenu .gr small{display:block;font-size:12px;color:#8b98a8;font-weight:500}
  #gfxMenu .gr select{width:230px;max-width:48vw;background:#0c1118;color:#e8edf3;border:1px solid #344152;border-radius:4px;padding:6px;font:600 14px Rajdhani,system-ui,sans-serif}
  #gfxMenu .gr select.cus{border-color:#ffb020}
  #gfxMenu .gmf{display:flex;gap:8px;align-items:center;padding:10px 18px 14px;border-top:1px solid #222c38}
  #gfxMenu .gmf{flex-wrap:wrap}
  #gfxMenu .gmf span{flex:1 1 220px;font-size:13px;color:#ffd27a}
  #gfxMenu .gmf button{padding:9px 14px;border-radius:4px;border:1px solid #344152;background:#1d2633;color:#e8edf3;font:700 14px Rajdhani,system-ui,sans-serif;cursor:pointer}
  #gfxMenu .gmf button.pri{background:#ffb020;color:#111;border-color:#ffb020}`;
  document.head.appendChild(css);
  const wrap = document.createElement('div'); wrap.id = 'gfxMenu'; wrap.className = 'hidden';
  let html = '<div class="gm"><div class="gmh"><h2>GRAFIK</h2><button class="gmx" data-x>✕</button></div><div class="gmp">';
  for (const [k, n] of PRESETS) html += `<button data-p="${k}">${n}</button>`;
  html += '</div><div class="gmb">';
  let sec = '';
  for (const [k, s, n, opts, rl, hint] of S) {
    if (s !== sec) { html += `<h3>${s}</h3>`; sec = s; }
    html += `<div class="gr"><label for="gm_${k}">${n}${rl ? ' ⟳' : ''}${hint ? `<small>${hint}</small>` : ''}</label><select id="gm_${k}">${opts.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div>`;
  }
  html += '</div><div class="gmf"><span id="gmNote">⟳ = wirkt erst nach Neuladen</span><button data-r>Alles zurücksetzen</button><button class="pri" data-x>Fertig</button></div></div>';
  wrap.innerHTML = html; document.body.appendChild(wrap);
  const note = wrap.querySelector('#gmNote');
  function refresh() {
    const p = $('gfxIn').value;
    for (const b of wrap.querySelectorAll('[data-p]')) b.classList.toggle('on', b.dataset.p === p);
    for (const [k] of S) { const el = $('gm_' + k); el.value = get(k); el.classList.toggle('cus', !!C[k] && C[k] !== A); }
    const need = loadedAt.blender !== get('blender') || loadedAt.char !== get('char');
    note.innerHTML = need ? '⟳ Neu laden nötig, damit alles wirkt – <a href="#" id="gmReload" style="color:#ffb020">jetzt neu laden</a>' : '⟳ = wirkt erst nach Neuladen';
    const rl = $('gmReload'); if (rl) rl.onclick = e => { e.preventDefault(); location.reload(); };
  }
  for (const [k] of S) $('gm_' + k).onchange = e => {
    const val = e.target.value;
    if (k === 'fpsbox') { if ((val === 'on') !== FPSon()) $('btnFps').click(); refresh(); return; }
    if (val === A || (k === 'blender' && val === 'on')) delete C[k]; else C[k] = val;
    save(); applyAll(); refresh();
  };
  const FPSon = () => !$('fpsBox').classList.contains('off');
  for (const b of wrap.querySelectorAll('[data-p]')) b.onclick = () => {
    // Voreinstellung wählen: Einzelwerte zurück auf „automatisch“ (Blender-Bäume und FPS-Anzeige bleiben)
    for (const k in C) if (k !== 'blender') delete C[k];
    save(); $('gfxIn').value = b.dataset.p; applyAll(); refresh();
  };
  wrap.querySelector('[data-r]').onclick = () => { C = {}; save(); applyAll(); refresh(); };
  for (const x of wrap.querySelectorAll('[data-x]')) x.onclick = () => wrap.classList.add('hidden');
  wrap.onclick = e => { if (e.target === wrap) wrap.classList.add('hidden'); };
  addEventListener('keydown', e => { if (e.key === 'Escape' && !wrap.classList.contains('hidden')) { wrap.classList.add('hidden'); e.stopPropagation(); } }, true);
  window.openGfxMenu = () => { refresh(); wrap.classList.remove('hidden'); };

  // Knopf in den Optionen (Hauptmenü und Pause-Menü nutzen dieselben Optionen)
  const sel = $('gfxIn');
  if (sel) {
    const btn = document.createElement('button'); btn.id = 'btnGfxMenu'; btn.className = 'sec'; btn.type = 'button';
    btn.textContent = '🎛 Alle Grafik-Einstellungen …';
    sel.insertAdjacentElement('afterend', btn); btn.onclick = e => { e.preventDefault(); openGfxMenu(); };
    sel.onchange = () => { for (const k in C) if (k !== 'blender') delete C[k]; save(); applyAll(); };
  }
  applyAll();
})();
