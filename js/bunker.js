'use strict';
/* ======================= Atombunker (Karte „Welt“, unter dem Militärflugplatz) =======================
   Eingang: Betonhaus zwischen Unterkunft A und B, Treppe 12 m hinab, Druckschleuse (offene Stahltür),
   Gang mit Kommandoraum, Schlafsaal, Vorräten, Dekontamination, Generatorraum und Materiallager.
   Wird aus map.js gerufen (buildBunkers, vor dem Zusammenfassen der Meshes); groundH fragt bunkerGH.
   Lokale Koordinaten: x nach Osten (Treppe läuft nach +x), z nach Süden, Ursprung = obere Treppenkante. */
const BUNKERS = [];
const BK_F = -12;                    // Fußboden des Bunkers
function bunkerGH(x, z, y) {
  for (const B of BUNKERS) {
    const lx = x - B.ox, lz = z - B.oz;
    if (lx < -1 || lx > 63 || lz < -13 || lz > 13) continue;
    if (lx >= 0 && lx <= 6.3 && Math.abs(lz) < 1.7) return BK_F;   // Treppenöffnung im Eingangshaus
    if (y < -1 && ((lx > -0.5 && lx < 22.4 && Math.abs(lz) < 2) || (lx > 21.5 && lx < 62.6 && Math.abs(lz) < 12.6))) return BK_F;
  }
  return undefined;
}
window.bunkerGH = bunkerGH;
window.BUNKERS = BUNKERS;

function buildBunkers() {
  if (MAP_ID !== 'welt') return;
  buildBunker(1212, 75);
}
window.buildBunkers = buildBunkers;

function buildBunker(OX, OZ) {
  const F = BK_F, H = 3.4, C = F + H;
  const B = { ox: OX, oz: OZ, lamps: [], beacons: [], gen: new THREE.Vector3(OX + 38, F + 1, OZ + 7) };
  BUNKERS.push(B);
  const NR = { round: 0 }, DEC = { decor: true, round: 0, shadow: false };
  const box = (x, y, z, w, h, d, m, o = NR) => addBox(OX + x, y, OZ + z, w, h, d, m, 2, o);
  const dec = (x, y, z, w, h, d, m) => addBox(OX + x, y, OZ + z, w, h, d, m, 2, DEC);
  const cyl = (x, y, z, r, len, m, axis = 'y', seg = 10) => {
    const g = new THREE.CylinderGeometry(r, r, len, seg); if (axis === 'x') g.rotateZ(Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2);
    const me = new THREE.Mesh(withUv2(g), m); me.position.set(OX + x, y, OZ + z); scene.add(me); return me;
  };
  const sign = (x, y, z, w, h, rot, txt, bg = '#ffd21f', fg = '#111111') => tkSign(OX + x, y, OZ + z, w, h, rot, tkSignMat(txt, bg, fg, false));

  // --- Materialien ---
  const CONC = pbr('concrete', 2.7, { mat: { color: new THREE.Color(0.55, 0.55, 0.52) } });
  const CONC_D = pbr('concrete', 2.7, { mat: { color: new THREE.Color(0.32, 0.32, 0.31) } });
  const FLOOR = pbr('concrete', 2.2, { mat: { color: new THREE.Color(0.38, 0.36, 0.33) } });
  const STEEL = new THREE.MeshStandardMaterial({ color: 0x5a6066, roughness: 0.45, metalness: 0.8 });
  const STEEL_D = new THREE.MeshStandardMaterial({ color: 0x2e3236, roughness: 0.55, metalness: 0.7 });
  const PIPE_R = new THREE.MeshStandardMaterial({ color: 0x7a2a22, roughness: 0.6, metalness: 0.4 });
  const PIPE_G = new THREE.MeshStandardMaterial({ color: 0x3d5a3a, roughness: 0.6, metalness: 0.4 });
  const PIPE_Y = new THREE.MeshStandardMaterial({ color: 0xb89a2a, roughness: 0.6, metalness: 0.4 });
  const OLV = new THREE.MeshStandardMaterial({ color: 0x7a8a48, roughness: 0.7, metalness: 0.1 });
  const MATT = new THREE.MeshStandardMaterial({ color: 0x5d6748, roughness: 0.95 });
  const BLANK = new THREE.MeshStandardMaterial({ color: 0x8a8f7a, roughness: 0.95 });
  const STRIPE = new THREE.MeshStandardMaterial({ roughness: 0.6, map: canvasTex((g, s) => { g.fillStyle = '#e8b81e'; g.fillRect(0, 0, s, s); g.fillStyle = '#151515';
    for (let k = -s; k < s * 2; k += s / 2) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + s / 4, 0); g.lineTo(k + s / 4 + s, s); g.lineTo(k + s, s); g.fill(); } }, 128) });
  STRIPE.userData.tile = 1;
  const TILE = new THREE.MeshStandardMaterial({ roughness: 0.3, map: canvasTex((g, s) => { g.fillStyle = '#9aa7a4'; g.fillRect(0, 0, s, s); g.fillStyle = '#c9d2cf';
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.fillRect(i * s / 4 + 2, j * s / 4 + 2, s / 4 - 4, s / 4 - 4); }, 128) });
  TILE.userData.tile = 1;
  const glowMat = (c, i = 2) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i });
  const L_Y = glowMat(0xffc860, 2.2), L_R = glowMat(0xff2a1a, 2.5), L_G = glowMat(0x40ff60, 1.6);
  const screen = (draw) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveIntensity: 1.1, emissiveMap: canvasTex(draw, 256, false) });
  const SCR_RADAR = screen((g, s) => { g.fillStyle = '#021a08'; g.fillRect(0, 0, s, s); g.strokeStyle = '#2bff6a'; g.lineWidth = 2;
    for (const r of [30, 60, 90, 120]) { g.beginPath(); g.arc(s / 2, s / 2, r, 0, 7); g.stroke(); }
    g.beginPath(); g.moveTo(s / 2, 0); g.lineTo(s / 2, s); g.moveTo(0, s / 2); g.lineTo(s, s / 2); g.stroke();
    const gr = g.createLinearGradient(s / 2, s / 2, s, 0); gr.addColorStop(0, 'rgba(60,255,110,.7)'); gr.addColorStop(1, 'rgba(60,255,110,0)'); g.fillStyle = gr;
    g.beginPath(); g.moveTo(s / 2, s / 2); g.arc(s / 2, s / 2, 124, -1.2, -0.6); g.fill();
    g.fillStyle = '#ff4040'; for (const [x, y] of [[170, 70], [90, 160], [200, 190]]) g.fillRect(x, y, 6, 6); });
  const SCR_MAP = screen((g, s) => { g.fillStyle = '#04122a'; g.fillRect(0, 0, s, s); g.strokeStyle = '#2a6ad0'; g.lineWidth = 1;
    for (let k = 0; k < s; k += 16) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, s); g.moveTo(0, k); g.lineTo(s, k); g.stroke(); }
    g.fillStyle = '#1f5f3a'; g.beginPath(); g.moveTo(20, 60); g.lineTo(120, 30); g.lineTo(220, 80); g.lineTo(200, 200); g.lineTo(60, 220); g.closePath(); g.fill();
    g.fillStyle = '#ff3030'; for (const [x, y] of [[90, 90], [160, 140], [120, 180]]) { g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); }
    g.fillStyle = '#9fd0ff'; g.font = 'bold 20px monospace'; g.fillText('LAGE: DEFCON 2', 10, 22); });
  const SCR_TXT = screen((g, s) => { g.fillStyle = '#0a0a02'; g.fillRect(0, 0, s, s); g.fillStyle = '#ffb000'; g.font = '15px monospace';
    ['> STRAHLUNG AUSSEN: 0.31 µSv/h', '> LUFTFILTER: OK', '> GENERATOR 1: LÄUFT', '> GENERATOR 2: BEREIT', '> DRUCKTÜR: OFFEN', '> FUNK: KEINE VERBINDUNG', '> VORRÄTE: 412 TAGE', '> _'].forEach((t, i) => g.fillText(t, 8, 24 + i * 28)); });

  /* --- Eingangshaus an der Oberfläche --- */
  const HX0 = -2, HX1 = 6.7, HZ = 2.3, HH = 3.2, Y0 = -0.05;
  box((HX0 + HX1) / 2, Y0, -HZ + 0.2, HX1 - HX0, HH, 0.4, CONC); box((HX0 + HX1) / 2, Y0, HZ - 0.2, HX1 - HX0, HH, 0.4, CONC);
  box(HX1 - 0.2, Y0, 0, 0.4, HH, 2 * HZ - 0.8, CONC);
  wallRun('z', OZ - HZ + 0.4, OZ + HZ - 0.4, OX + HX0 + 0.2, Y0, HH, 0.4, CONC, [[OZ - 1, OZ + 1, 0, 2.4]], NR);
  box((HX0 + HX1) / 2, Y0 + HH, 0, HX1 - HX0 + 0.6, 0.45, 2 * HZ + 0.6, CONC_D);
  decalT(OX + (HX0 + 0.4) / 2, OZ, -HX0 - 0.4, 2 * HZ - 0.8, FLOOR, 2.2, 0, 0.012);
  dec(HX0 - 0.01, 2.5, 0, 0.06, 0.25, 2.6, STRIPE);   // Warnstreifen über der Tür
  sign(HX0 - 0.03, 3.0 + 0.0, -0.0, 3.4, 0.6, -Math.PI / 2, '☢ SCHUTZBAU · ATOMBUNKER', '#ffd21f', '#111111');
  sign(HX0 - 0.03, 1.4, 1.75, 1.1, 1.1, -Math.PI / 2, '☢', '#ffd21f', '#111111');
  sign(HX0 - 0.03, 1.4, -1.75, 1.1, 1.1, -Math.PI / 2, '⚠', '#c8102e', '#ffffff');
  for (const s of [-1, 1]) { dec(HX0 - 0.15, 2.45, s * 1.2, 0.15, 0.15, 0.15, L_R); B.beacons.push(new THREE.Vector3(OX + HX0 - 0.3, 2.5, OZ + s * 1.2)); }
  // Lüftungspilze daneben
  for (const [x, z] of [[2, 4.2], [10, 3.2], [30, 14.5], [55, -14]]) { cyl(x, 0.6, z, 0.18, 1.2, STEEL, 'y'); cyl(x, 1.25, z, 0.42, 0.18, STEEL_D, 'y', 14); collider(OX + x, 0, OZ + z, 0.5, 1.3, 0.5); }

  /* --- Treppe (40 Stufen à 30 cm) und Treppentunnel --- */
  for (let i = 0; i < 39; i++) { const top = -0.3 * (i + 1); box(0.45 * i + 0.225, F, 0, 0.45, top - F, 3.4, CONC); }
  for (let i = 0; i < 40; i += 2) dec(0.45 * i + 0.03, -0.3 * (i + 1), 0, 0.05, 0.012, 3.3, STRIPE);   // Stufenkanten
  for (const s of [-1, 1]) {
    box(10.9, F, s * 1.9, 21.8, -0.05 - F, 0.4, CONC_D);
    dec(10.9, -6, s * 1.68, 18, 0.05, 0.05, STEEL);   // Handlauf (grob)
  }
  for (let i0 = 14; i0 < 40; i0 += 4) {   // gestufte Decke über der Treppe
    const bot = -0.3 * (i0 + 1) + 2.7, x0 = 0.45 * i0, x1 = Math.min(18, 0.45 * (i0 + 4));
    box((x0 + x1) / 2, bot, 0, x1 - x0, -0.08 - bot, 3.4, CONC_D);
  }
  box(20, C, 0, 4, -0.3 - C, 3.4, CONC_D);   // Decke über dem Treppenabsatz (x 18 … 22)
  for (let k = 0; k < 3; k++) { const x = 8 + k * 5, y = -0.3 * (x / 0.45) + 2.6; dec(x, y, 0, 0.3, 0.08, 0.3, L_Y); B.lamps.push([OX + x, y - 0.15, OZ + 0, 0xffb040, 2.2]); }

  /* --- Hülle: Boden, Decke, Außenwände --- */
  box(31.2, F - 0.6, 0, 62.4, 0.6, 25, FLOOR);
  box(42.2, C, 0, 40.4, -0.3 - C, 25, CONC_D);
  wallRun('z', OZ - 12.4, OZ + 12.4, OX + 22, F, H, 0.4, CONC, [[OZ - 1.1, OZ + 1.1, 0, 2.4]], NR);   // Westwand mit Druckschleuse
  box(42.2, F, -12.2, 40.4, H, 0.4, CONC); box(42.2, F, 12.2, 40.4, H, 0.4, CONC); box(62.2, F, 0, 0.4, H, 24.8, CONC);
  // Gang-Wände mit Türen
  const doorsN = [[29, 30.6], [43, 44.6], [55, 56.6]], doorsS = [[25, 26.6], [37, 38.6], [53, 54.6]];
  wallRun('x', OX + 22.2, OX + 62, OZ - 2.2, F, H, 0.4, CONC, doorsN.map(([a, b]) => [OX + a, OX + b, 0, 2.3]), NR);
  wallRun('x', OX + 22.2, OX + 62, OZ + 2.2, F, H, 0.4, CONC, doorsS.map(([a, b]) => [OX + a, OX + b, 0, 2.3]), NR);
  for (const x of [38, 50]) box(x, F, -7.2, 0.4, H, 9.6, CONC);
  for (const x of [30, 46]) box(x, F, 7.2, 0.4, H, 9.6, CONC);
  // Sockelstreifen im Gang, Türrahmen
  for (const s of [-1, 1]) dec(42.1, F, s * 1.99, 39.8, 0.5, 0.02, CONC_D);
  for (const [a, b] of doorsN) { dec(a - 0.06, F, -2.2, 0.12, 2.35, 0.5, STEEL_D); dec(b + 0.06, F, -2.2, 0.12, 2.35, 0.5, STEEL_D); dec((a + b) / 2, F + 2.3, -2.2, b - a + 0.24, 0.12, 0.5, STEEL_D); }
  for (const [a, b] of doorsS) { dec(a - 0.06, F, 2.2, 0.12, 2.35, 0.5, STEEL_D); dec(b + 0.06, F, 2.2, 0.12, 2.35, 0.5, STEEL_D); dec((a + b) / 2, F + 2.3, 2.2, b - a + 0.24, 0.12, 0.5, STEEL_D); }

  /* --- Druckschleuse: Rahmen, offene runde Stahltür --- */
  for (const s of [-1, 1]) dec(21.75, F, s * 1.25, 0.12, 2.5, 0.3, STRIPE);
  dec(21.75, F + 2.4, 0, 0.12, 0.3, 2.8, STRIPE);
  { const g = new THREE.CylinderGeometry(1.45, 1.45, 0.45, 28); g.rotateX(Math.PI / 2);
    const d = new THREE.Mesh(withUv2(g), STEEL); d.position.set(OX + 23.7, F + 1.5, OZ - 1.55); d.rotation.y = 0.15; scene.add(d);
    const w = new THREE.Mesh(withUv2(new THREE.TorusGeometry(0.45, 0.05, 6, 16)), STEEL_D); w.position.set(OX + 23.7, F + 1.5, OZ - 1.3); scene.add(w);
    collider(OX + 23.7, F, OZ - 1.55, 2.9, 2.95, 0.4); }
  sign(21.78 + 0.0, F + 2.95, 0.0, 2.2, 0.4, Math.PI / 2, '◄ AUSGANG', '#1d6b2e', '#ffffff');
  sign(22.23, F + 2.95, 0, 3.6, 0.45, Math.PI / 2, 'DRUCKSCHLEUSE · TÜR SCHLIESSEN', '#c8102e', '#ffffff');
  B.beacons.push(new THREE.Vector3(OX + 22.4, F + 2.85, OZ - 1.5));
  dec(22.35, F + 2.75, -1.5, 0.18, 0.18, 0.18, L_R);

  /* --- Rohre, Kabeltrassen und Lampen im Gang --- */
  cyl(42.1, C - 0.25, -1.7, 0.12, 39.8, PIPE_R, 'x'); cyl(42.1, C - 0.25, -1.35, 0.09, 39.8, PIPE_G, 'x'); cyl(42.1, C - 0.5, 1.75, 0.07, 39.8, PIPE_Y, 'x');
  dec(42.1, C - 0.2, 1.4, 39.8, 0.05, 0.5, STEEL_D);
  for (let x = 24; x < 62; x += 4) { dec(x, C - 0.45, -1.55, 0.06, 0.45, 0.7, STEEL_D); }
  for (let x = 25; x < 62; x += 6) { dec(x, C - 0.12, 0, 0.5, 0.12, 0.25, L_Y); dec(x, C - 0.25, 0, 0.6, 0.04, 0.35, STEEL_D); B.lamps.push([OX + x, C - 0.3, OZ, 0xffb040, 2.4]); }
  for (let x = 24; x < 62; x += 3) dec(x, F + 0.005, 0, 1.4, 0.01, 0.12, STRIPE);   // Mittelmarkierung
  sign(61.98, F + 1.8, 0, 2.2, 1.2, -Math.PI / 2, '☢ STRAHLENSCHUTZRAUM 1', '#ffd21f', '#111111');
  // Raumschilder über den Türen
  const lbl = [['KOMMANDO', 29.8, -1.99, 0], ['SCHLAFSAAL', 43.8, -1.99, 0], ['VORRÄTE', 55.8, -1.99, 0], ['DEKONTAMINATION', 25.8, 1.99, Math.PI], ['GENERATOR', 37.8, 1.99, Math.PI], ['MATERIAL', 53.8, 1.99, Math.PI]];
  for (const [t, x, z, r] of lbl) sign(x, F + 2.75, z, 2.0, 0.42, r, t, '#2f3b22', '#ffffff');
  sign(33, F + 1.6, -1.99, 1.6, 1.0, 0, '⚠ RAUCHEN VERBOTEN', '#c8102e', '#ffffff');
  sign(48, F + 1.6, 1.99, 1.6, 1.0, Math.PI, '☢ GASMASKE BEREITHALTEN', '#ffd21f', '#111111');

  /* --- Kommandoraum (x 22 … 38, z -12 … -2.2) --- */
  box(30, F, -11.2, 14, 0.9, 1.2, STEEL_D);   // Pultreihe
  dec(30, F + 0.9, -11.55, 14, 0.25, 0.5, STEEL);
  [SCR_RADAR, SCR_MAP, SCR_TXT, SCR_RADAR, SCR_TXT].forEach((m, k) => { const x = 24.4 + k * 2.8;
    dec(x, F + 1.15, -11.85, 2.4, 1.5, 0.2, STEEL_D); tkSign(OX + x, F + 1.9, OZ - 11.74, 2.2, 1.3, 0, m); });
  tkSign(OX + 30, F + 2.75, OZ - 11.98, 6, 0.9, 0, tkSignMat('★ BEFEHLSSTAND · LAGEZENTRUM', '#2f3b22', '#ffffff', false));
  box(30, F, -6.5, 5, 0.95, 2.6, STEEL_D); tkSign(OX + 30, F + 0.96, OZ - 6.5, 4.6, 2.3, 0, SCR_MAP).rotation.x = -Math.PI / 2;   // Kartentisch
  for (let k = 0; k < 5; k++) { const x = 24.4 + k * 2.8; dec(x, F, -9.9, 0.55, 0.5, 0.55, OLV); dec(x, F + 0.5, -9.65, 0.55, 0.6, 0.08, OLV); }
  for (let k = 0; k < 3; k++) { const x = 23.2; dec(x, F, -4.4 - k * 2.2, 0.7, 2.1, 1.6, STEEL_D); dec(x + 0.36, F + 1.4, -4.4 - k * 2.2, 0.02, 0.1, 0.1, L_G); collider(OX + x, F, OZ - 4.4 - k * 2.2, 0.7, 2.1, 1.6); }   // Funkschränke
  B.beacons.push(new THREE.Vector3(OX + 36.8, C - 0.3, OZ - 11));
  dec(36.8, C - 0.2, -11, 0.2, 0.2, 0.2, L_R);
  B.lamps.push([OX + 30, C - 0.3, OZ - 7, 0xff3020, 2.6], [OX + 26, C - 0.3, OZ - 10, 0xffa040, 1.6], [OX + 34, C - 0.3, OZ - 10, 0xffa040, 1.6]);
  for (const x of [26, 30, 34]) dec(x, C - 0.12, -7, 0.4, 0.12, 0.4, x === 30 ? L_R : L_Y);

  /* --- Schlafsaal: Etagenbetten (x 38 … 50) --- */
  const bunk = (x, z, along) => {   // along = 'z': Bett 2 m lang in z-Richtung
    const w = along === 'z' ? 0.95 : 2.0, d = along === 'z' ? 2.0 : 0.95;
    for (const a of [-1, 1]) for (const b of [-1, 1]) dec(x + a * (w / 2 - 0.03), F, z + b * (d / 2 - 0.03), 0.06, 2.0, 0.06, STEEL);
    for (const y of [0.4, 1.5]) { dec(x, F + y, z, w, 0.06, d, STEEL); dec(x, F + y + 0.06, z, w - 0.08, 0.14, d - 0.08, MATT); dec(x, F + y + 0.2, z + (along === 'z' ? -d / 2 + 0.25 : 0), along === 'z' ? w - 0.2 : 0.35, 0.1, along === 'z' ? 0.35 : d - 0.2, BLANK); }
    collider(OX + x, F, OZ + z, w, 2.0, d);
  };
  for (let k = 0; k < 7; k++) bunk(39.0 + k * 1.6, -10.8, 'z');
  for (let k = 0; k < 3; k++) bunk(39.0 + k * 1.6, -4.0, 'z');
  for (let k = 0; k < 2; k++) bunk(46.6 + k * 1.6, -4.0, 'z');
  for (let k = 0; k < 4; k++) { dec(49.55, F, -6.0 - k * 0.6 + 0.3, 0.5, 1.9, 0.56, OLV); }   // Spinde
  collider(OX + 49.55, F, OZ - 6.9, 0.5, 1.9, 2.4);
  B.lamps.push([OX + 44, C - 0.3, OZ - 7, 0xff5a20, 1.6]);
  dec(44, C - 0.12, -7, 0.4, 0.12, 0.4, L_R);

  /* --- Vorräte (x 50 … 62, nördlich): Regale --- */
  const CANS = [glowMat(0x000000, 0), new THREE.MeshStandardMaterial({ color: 0x7d6a3a, roughness: 0.8 }), new THREE.MeshStandardMaterial({ color: 0x2e5d8a, roughness: 0.5 }), new THREE.MeshStandardMaterial({ color: 0xc9c2a8, roughness: 0.9 })];
  const shelf = (x, z, len) => {
    for (const a of [-1, 1]) for (const b of [-1, 1]) dec(x + a * (len / 2 - 0.03), F, z + b * 0.27, 0.05, 2.2, 0.05, STEEL);
    for (const y of [0.1, 0.8, 1.5, 2.1]) dec(x, F + y, z, len, 0.04, 0.6, STEEL);
    for (const y of [0.14, 0.84, 1.54]) for (let t = -len / 2 + 0.35; t < len / 2 - 0.2; t += 0.62) {
      const m = CANS[1 + Math.floor(srand() * 3)], h = 0.3 + srand() * 0.25; dec(x + t, F + y, z, 0.5, h, 0.45, m); }
    collider(OX + x, F, OZ + z, len, 2.2, 0.6);
  };
  for (const z of [-11.5, -8.6, -5.6]) shelf(56, z, 9);
  for (let k = 0; k < 6; k++) cyl(51.2 + (k % 3) * 0.55, F + 0.45, -3.4 - Math.floor(k / 3) * 0.55, 0.24, 0.9, PIPE_G, 'y', 12);   // Wasserkanister
  collider(OX + 51.75, F, OZ - 3.7, 1.7, 0.9, 1.1);
  sign(61.98, F + 2.2, -7, 2.4, 0.5, -Math.PI / 2, 'NOTVORRAT · WASSER · NAHRUNG', '#2f3b22', '#ffffff');
  B.lamps.push([OX + 56, C - 0.3, OZ - 7, 0xffb040, 1.8]); dec(56, C - 0.12, -7, 0.4, 0.12, 0.4, L_Y);

  /* --- Dekontamination (x 22 … 30, südlich) --- */
  dec(26, F + 0.004, 7.2, 7.6, 0.01, 9.6, TILE);
  for (const [x, z, w, d] of [[22.23, 7.2, 0.04, 9.6], [29.77, 7.2, 0.04, 9.6], [26, 11.98, 7.6, 0.04]]) dec(x, F, z, w, 2.2, d, TILE);
  for (let k = 0; k < 4; k++) { const x = 23.4 + k * 1.75;
    dec(x, F, 10.3, 0.06, 2.0, 2.6, CONC);  // Trennwände
    cyl(x + 0.85, C - 0.5, 11.6, 0.03, 1.0, STEEL, 'y'); cyl(x + 0.85, C - 1.0, 11.3, 0.15, 0.06, STEEL, 'y', 12);   // Brausen
    dec(x + 0.85, F + 0.008, 10.8, 0.4, 0.01, 0.4, STEEL_D); }
  dec(26, F + 0.01, 4.5, 7.4, 0.01, 0.4, STRIPE);
  sign(26, F + 2.6, 11.95, 4, 0.5, Math.PI, '☢ DEKONTAMINATION · KLEIDUNG ABLEGEN', '#ffd21f', '#111111');
  for (const z of [5.4, 6.4, 7.4]) { dec(29.6, F + 1.4, z, 0.3, 0.45, 0.35, OLV); dec(29.5, F + 1.45, z, 0.1, 0.18, 0.18, STEEL_D); }   // Gasmasken am Haken
  B.lamps.push([OX + 26, C - 0.3, OZ + 7, 0xffd060, 2.0]); dec(26, C - 0.12, 7, 0.5, 0.12, 0.3, L_Y);

  /* --- Generatorraum (x 30 … 46, südlich) --- */
  const genset = (x, z) => {
    box(x, F, z, 4.2, 0.3, 1.8, STEEL_D);
    box(x - 0.4, F + 0.3, z, 3.0, 1.5, 1.5, OLV); dec(x + 1.5, F + 0.3, z, 0.9, 1.3, 1.3, STEEL);
    for (let k = 0; k < 6; k++) cyl(x - 1.6 + k * 0.48, F + 2.0, z, 0.14, 0.4, STEEL, 'y', 8);   // Zylinderköpfe
    cyl(x - 1.6, F + 2.6, z - 0.5, 0.16, 1.6, STEEL_D, 'y'); cyl(x - 1.6, C - 0.4, z - 0.5, 0.16, 0.8, STEEL_D, 'y');   // Abgasrohr
    collider(OX + x, F, OZ + z, 4.2, 2.2, 1.8);
    dec(x - 0.4, F + 1.81, z + 0.76, 2.6, 0.05, 0.02, STRIPE);
  };
  genset(36, 6.2); genset(36, 10.2);
  for (const [x, z] of [[43.5, 10.4], [43.5, 8.2]]) { cyl(x, F + 1.0, z, 0.9, 2.6, PIPE_R, 'x', 16); collider(OX + x, F, OZ + z, 2.7, 1.9, 1.8); dec(x, F, z, 2.2, 0.15, 1.6, STEEL_D); }   // Dieseltanks
  sign(43.5, F + 1.3, 9.3, 1.4, 0.4, 0, 'DIESEL', '#c8102e', '#ffffff');
  box(44.9, F, 4.1, 1.6, 2.2, 0.7, STEEL_D);   // Schaltschrank
  for (let k = 0; k < 6; k++) dec(44.3 + k * 0.24, F + 1.6, 3.74, 0.06, 0.06, 0.02, k % 2 ? L_G : L_R);
  tkSign(OX + 44.9, F + 1.0, OZ + 3.74, 1.2, 0.9, Math.PI, SCR_TXT);
  sign(44.9, F + 2.0, 3.73, 1.4, 0.3, Math.PI, '⚡ HOCHSPANNUNG', '#ffd21f', '#111111');
  cyl(38, C - 0.3, 3.0, 0.1, 15.6, PIPE_Y, 'x'); cyl(38, C - 0.55, 3.3, 0.14, 15.6, PIPE_R, 'x');
  B.lamps.push([OX + 38, C - 0.3, OZ + 8, 0xffa030, 2.2], [OX + 33, C - 0.3, OZ + 4, 0xff3020, 1.4]);
  dec(38, C - 0.12, 8, 0.5, 0.12, 0.3, L_Y); dec(33, C - 0.12, 4, 0.3, 0.12, 0.3, L_R);

  /* --- Materiallager (x 46 … 62, südlich): Kisten und Fässer --- */
  for (let k = 0; k < 9; k++) { const x = 48 + (k % 3) * 1.4, z = 6 + Math.floor(k / 3) * 2.2, h = 0.9 + (k % 2) * 0.5; box(x, F, z, 1.2, h, 1.2, MAT.crate, { round: 0.045 }); if (k % 4 === 0) box(x, F + h, z, 1.0, 0.7, 1.0, MAT.crate, { round: 0.045 }); }
  for (let k = 0; k < 10; k++) { const x = 55.5 + (k % 5) * 0.75, z = 10.8 - Math.floor(k / 5) * 0.75;
    cyl(x, F + 0.45, z, 0.32, 0.9, k % 3 ? OLV : PIPE_Y, 'y', 12); collider(OX + x, F, OZ + z, 0.62, 0.9, 0.62); }
  shelf(58, 4.2, 6);
  sign(61.98, F + 1.9, 8.5, 2.0, 0.45, -Math.PI / 2, 'MATERIAL · ABC-SCHUTZ', '#2f3b22', '#ffffff');
  B.lamps.push([OX + 54, C - 0.3, OZ + 7, 0xffb040, 1.8]); dec(54, C - 0.12, 7, 0.4, 0.12, 0.4, L_Y);

  /* --- Leuchtpunkte (Sprites, additiv) --- */
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const sprite = (x, y, z, col, s, op = 0.55) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    sp.position.set(x, y, z); sp.scale.set(s, s, 1); scene.add(sp); return sp; };
  for (const [x, y, z, col, s] of B.lamps) sprite(x, y, z, col, s);
  B.beaconSprites = B.beacons.map(p => sprite(p.x, p.y, p.z, 0xff2010, 1.6, 0.8));
  B.lampPos = B.lamps.map(([x, y, z, col]) => ({ p: new THREE.Vector3(x, y, z), c: new THREE.Color(col) }));

  // Loch im Wiesen-Boden über der Treppenöffnung
  bunkerHoleFloor(OX, OX + 6.35, OZ - 1.92, OZ + 1.92);
  (window.MAP_POIS = window.MAP_POIS || []).push({ x: OX, z: OZ, t: '☢' });
}

// Die große Wiesenfläche (core.js) durch eine Fläche mit rechteckigem Loch ersetzen
function bunkerHoleFloor(x0, x1, z0, z1) {
  let floor = null;
  for (const o of scene.children) if (o.isMesh && o.geometry.type === 'PlaneGeometry' && o.geometry.parameters.width > 1500 && Math.abs(o.rotation.x + Math.PI / 2) < 1e-3) { floor = o; break; }
  if (!floor) return;
  const { width: W, height: D } = floor.geometry.parameters, px = floor.position.x, pz = floor.position.z;
  const sh = new THREE.Shape(); sh.moveTo(-W / 2, -D / 2); sh.lineTo(W / 2, -D / 2); sh.lineTo(W / 2, D / 2); sh.lineTo(-W / 2, D / 2); sh.closePath();
  // lokal (x, y) → Welt (px + x, pz - y)
  const hole = new THREE.Path(); hole.moveTo(x0 - px, -(z0 - pz)); hole.lineTo(x0 - px, -(z1 - pz)); hole.lineTo(x1 - px, -(z1 - pz)); hole.lineTo(x1 - px, -(z0 - pz)); hole.closePath();
  sh.holes.push(hole);
  const g = new THREE.ShapeGeometry(sh), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + W / 2) / W, (uv.getY(i) + D / 2) / D);
  withUv2(g); floor.geometry.dispose(); floor.geometry = g;
}

/* ======================= Stimmung im Bunker: dunkel, Nebel, Licht, Brummen ======================= */
(function bunkerMood() {
  let k = 0, last = performance.now(), saved = null, audio = null;
  const tmp = new THREE.Vector3();
  const startAudio = () => {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; const ac = new AC();
      const out = ac.createGain(); out.gain.value = 0; out.connect(ac.destination);
      const o1 = ac.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 50;
      const o2 = ac.createOscillator(); o2.type = 'sine'; o2.frequency.value = 100;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180;
      const g1 = ac.createGain(); g1.gain.value = 0.18; const g2 = ac.createGain(); g2.gain.value = 0.12;
      o1.connect(g1).connect(lp); o2.connect(g2).connect(lp); lp.connect(out);
      const n = ac.createBufferSource(), buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buf.getChannelData(0); let b = 0;
      for (let i = 0; i < d.length; i++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = b * 3; }
      n.buffer = buf; n.loop = true; const gn = ac.createGain(); gn.gain.value = 0.25; n.connect(gn).connect(out);
      o1.start(); o2.start(); n.start();
      audio = { ac, out };
    } catch (e) { audio = { fail: true }; }
  };
  function loop() {
    requestAnimationFrame(loop);
    if (!BUNKERS.length || typeof camera === 'undefined') return;
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    const p = camera.getWorldPosition(tmp);
    let inB = null;
    for (const B of BUNKERS) { const lx = p.x - B.ox, lz = p.z - B.oz; if (p.y < -0.5 && lx > -0.5 && lx < 63 && lz > -13 && lz < 13) inB = B; }
    const tgt = inB ? 1 : 0; k += (tgt - k) * Math.min(1, dt * 3);
    if (k > 0.002 && !saved) saved = { exp: renderer.toneMappingExposure, fc: scene.fog.color.clone(), fn: scene.fog.near, ff: scene.fog.far, sun: sun.intensity, hemi: hemi.intensity, bg: scene.background && scene.background.clone ? scene.background.clone() : null };
    if (saved) {
      const DARK = new THREE.Color(0x1a0c06);
      renderer.toneMappingExposure = saved.exp * (1 - 0.15 * k);
      scene.fog.color.copy(saved.fc).lerp(DARK, k); scene.fog.near = saved.fn + (6 - saved.fn) * k; scene.fog.far = saved.ff + (55 - saved.ff) * k;
      sun.intensity = saved.sun * (1 - 0.9 * k); hemi.intensity = saved.hemi * (1 + 0.6 * k);
      if (k < 0.002 && tgt === 0) { renderer.toneMappingExposure = saved.exp; scene.fog.color.copy(saved.fc); scene.fog.near = saved.fn; scene.fog.far = saved.ff; sun.intensity = saved.sun; hemi.intensity = saved.hemi; saved = null; k = 0; }
    }
    // Warnleuchten pulsieren
    const pulse = 0.35 + 0.65 * Math.max(0, Math.sin(now / 1000 * 4.2));
    for (const B of BUNKERS) for (const s of B.beaconSprites) s.material.opacity = pulse;
    // Brummen des Generators (nur im Bunker / an der Treppe)
    if (inB && !audio) startAudio();
    if (audio && audio.ac) {
      let v = 0; if (inB) { const d = p.distanceTo(inB.gen); v = k * Math.max(0.08, Math.min(1, 9 / Math.max(1, d))) * 0.35; }
      audio.out.gain.setTargetAtTime(v, audio.ac.currentTime, 0.2);
      if (audio.ac.state === 'suspended' && inB) audio.ac.resume();
    }
  }
  requestAnimationFrame(loop);
})();
