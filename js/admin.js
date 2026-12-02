/* ======================= Admin-Modus =======================
   Aktivieren: geheimen Admin-Code im Feld „Gutscheincode“ eingeben.
   Danach: Admin-Fenster (Taste K ein/aus) mit Spieleranzahl und Liste aller Spieler – anklicken → Töten oder Bannen.
   Der Host (Raum-Ersteller) prüft bei jedem Befehl den Code, erst dann wird ausgeführt.
   Bann: Spieler fliegt raus und wird in diesem Browser gesperrt (Cookies/Browserdaten löschen hebt ihn auf). */
(function () {
  const ADMIN_HASH = '1r92n32cs4f';
  let code = ''; try { code = localStorage.getItem('kz_admin') || ''; } catch (e) {}
  const isAdmin = () => !!code && codeHash(code) === ADMIN_HASH;
  window.adminCheck = c => codeHash(c) === ADMIN_HASH;

  // Gutscheinfeld: Admin-Code abfangen (vor der normalen Gutschein-Prüfung)
  window.adminTryCode = c => {
    if (!window.adminCheck(c)) return false;
    code = c; try { localStorage.setItem('kz_admin', c); } catch (e) {}
    const m = $('voucherMsg'); if (m) { m.className = 'ok'; m.textContent = '🛡️ Admin-Modus aktiv! Im Spiel Taste K = Admin-Fenster'; }
    build(); return true;
  };

  // ---- Fenster ----
  let box = null, list = null, cnt = null, sel = null, open = true;
  function build() {
    if (box || !isAdmin()) return;
    box = document.createElement('div');
    box.style.cssText = 'position:fixed;right:12px;top:90px;width:250px;max-height:60vh;overflow:auto;z-index:9999;background:rgba(15,18,24,.92);border:2px solid #e8b623;border-radius:10px;color:#fff;font:13px sans-serif;padding:10px;pointer-events:auto';
    box.innerHTML = '<div style="font-weight:bold;color:#e8b623;margin-bottom:6px">🛡️ ADMIN <span style="float:right;color:#aaa;font-weight:normal">K = zu</span></div><div id="admCnt" style="margin-bottom:8px"></div><div id="admList"></div><div id="admMsg" style="margin-top:6px;color:#8f8"></div>';
    document.body.appendChild(box);
    list = box.querySelector('#admList'); cnt = box.querySelector('#admCnt');
    // Mausklick ins Fenster soll das Spiel nicht „fangen“
    box.addEventListener('mousedown', e => e.stopPropagation());
    setInterval(refresh, 700); refresh();
  }
  function refresh() {
    if (!box) return;
    box.style.display = open ? 'block' : 'none'; if (!open) return;
    const P = (typeof world !== 'undefined' && world.players) || {};
    const ids = Object.keys(P), bots = ids.filter(id => /^bot/i.test(id) || /^\[BOT\]/.test(P[id].name || '')).length;
    cnt.innerHTML = `Spieler im Raum: ${ids.length - bots} Menschen + ${bots} Bots<br>👥 Verschiedene Spieler insgesamt: <b>${window.adminTotal && adminTotal() != null ? adminTotal() : '…'}</b>`;
    list.innerHTML = '';
    for (const id of ids) {
      const p = P[id], me_ = id === myId;
      const row = document.createElement('div');
      row.style.cssText = 'padding:4px 6px;margin:2px 0;border-radius:6px;cursor:pointer;background:' + (sel === id ? '#3a3220' : 'rgba(255,255,255,.06)');
      row.textContent = (me_ ? '⭐ ' : '') + (p.name || id) + (p.alive === false ? '  💀' : '');
      row.onclick = () => { sel = sel === id ? null : id; refresh(); };
      list.appendChild(row);
      if (sel === id && !me_) {
        const b = document.createElement('div'); b.style.cssText = 'display:flex;gap:6px;margin:2px 0 6px';
        b.innerHTML = '<button style="flex:1;background:#b33;color:#fff;border:0;border-radius:5px;padding:5px;cursor:pointer">💀 Töten</button><button style="flex:1;background:#555;color:#fff;border:0;border-radius:5px;padding:5px;cursor:pointer">⛔ Bannen</button>';
        b.children[0].onclick = e => { e.stopPropagation(); cmd('kill', id, p.name); };
        b.children[1].onclick = e => { e.stopPropagation(); if (confirm(`${p.name} wirklich bannen?`)) cmd('ban', id, p.name); };
        list.appendChild(b);
      }
    }
  }
  function cmd(a, target, name) {
    if (typeof net === 'undefined' || !net.send) return;
    net.send({ t: 'adm', a, target, c: code });
    const m = box.querySelector('#admMsg'); m.textContent = (a === 'kill' ? '💀 getötet: ' : '⛔ gebannt: ') + name;
    if (a === 'ban') sel = null;
  }
  addEventListener('keydown', e => { if (e.code === 'KeyK' && box && !/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName)) { open = !open; refresh(); } });
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', build); else build();

  // ---- Host: Befehl prüfen und ausführen ----
  window.adminHostHandle = (from, m) => {
    if (!window.adminCheck(String(m.c || ''))) return;
    const p = H.players[m.target]; if (!p) return;
    if (m.a === 'kill') { p.prot = 0; applyDamage(m.target, 9999, from, 0, false); }
    else if (m.a === 'ban') {
      if (m.target === myId) return;   // Host kann sich nicht selbst bannen
      (H.banned = H.banned || new Set()).add(m.target);
      sendTo(m.target, { t: 'banned' });
      setTimeout(() => { const c = H.conns[m.target]; if (c) try { c.close(); } catch (e) {} hostDrop(m.target); }, 400);
      broadcast({ t: 'feed', msg: `⛔ ${p.name} wurde gebannt` });
    }
  };
  // ---- Verschiedene Spieler insgesamt: jeder Browser zählt nur einmal (Zähler ohne persönliche Daten) ----
  const CNT = 'https://abacus.jasoncameron.dev/', CNT_KEY = 'kz-spiel-q7x4/spieler';
  let total = null;
  (function countOnce() {
    if (!/kampfzone\.github\.io$/.test(location.hostname)) return;   // nur die echte Seite zählt, nicht lokale Tests
    let done = false; try { done = localStorage.getItem('kz_counted') === '1'; } catch (e) {}
    if (done) return;
    fetch(CNT + 'hit/' + CNT_KEY).then(r => r.json()).then(j => { total = j.value; try { localStorage.setItem('kz_counted', '1'); } catch (e) {} }).catch(() => {});
  })();
  function loadTotal() { fetch(CNT + 'get/' + CNT_KEY).then(r => r.json()).then(j => { total = j.value; }).catch(() => {}); }
  if (isAdmin()) { loadTotal(); setInterval(loadTotal, 60000); }
  window.adminTotal = () => total;
  // ---- Gebannter Spieler ----
  window.adminBanned = () => {
    try { localStorage.setItem('kz_ban', '1'); } catch (e) {}
    alert('Du wurdest vom Admin gebannt.'); location.reload();
  };
  window.isBannedHere = () => { try { return localStorage.getItem('kz_ban') === '1'; } catch (e) { return false; } };
})();
