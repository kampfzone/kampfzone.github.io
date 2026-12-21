'use strict';
/* ======================= Spedition, Teil 1: LKW-Modell + Depots (wird VOR vehicles.js geladen) =======================
   Eigenes Design: Frontlenker-Sattelzugmaschine (keine Vorbilder/Marken). Fährt mit der Auto-Physik (vehicles.js, ctype 'truck'),
   also auch mit manueller Schaltung und FFB-Lenkrad. Depots (Firmen auf der Karte) werden hier festgelegt, damit die
   LKW als normale Fahrzeuge in MAP_VEHICLES stehen (für alle Spieler gleich). Teil 2 (Auflieger, Frachtmarkt, Firma): company.js */

/* ---------- Materialien ---------- */
const TRK_PAINTS = [0xc8102e, 0x1f5fe0, 0xf2f2ee, 0x1c7a3a, 0xff8a00, 0x2b2b30];
const TRK_DARK = new THREE.MeshStandardMaterial({ color: 0x1d1e21, roughness: 0.75, metalness: 0.3 });
const TRK_CHROME = new THREE.MeshStandardMaterial({ color: 0xd6d9de, roughness: 0.2, metalness: 0.95 });
const TRK_GLASS = new THREE.MeshStandardMaterial({ color: 0xdceef8, roughness: 0.03, metalness: 0.1, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide });
const TRK_TIRE = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.92 });
const TRK_RIM = new THREE.MeshStandardMaterial({ color: 0xbfc3c8, roughness: 0.35, metalness: 0.8 });
const TRK_LAMP = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff2c0, emissiveIntensity: 0.6, roughness: 0.2 });
const TRK_TAIL = new THREE.MeshStandardMaterial({ color: 0xb0101a, emissive: 0x900010, emissiveIntensity: 0.5, roughness: 0.3 });
const TRK_ORANGE = new THREE.MeshStandardMaterial({ color: 0xff9a00, emissive: 0x803000, emissiveIntensity: 0.4, roughness: 0.4 });
const TRK_WHEEL_R = 0.52;

// Rad (Reifen + Felge) als Gruppe, dreht um z
function trkWheel(dual) {
  const w = dual ? 0.62 : 0.34, parts = [
    { geo: new THREE.CylinderGeometry(TRK_WHEEL_R, TRK_WHEEL_R, w, 22), mat: TRK_TIRE, p: [0, 0, 0], r: [Math.PI / 2, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.32, 0.32, w + 0.02, 16), mat: TRK_RIM, p: [0, 0, 0], r: [Math.PI / 2, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.12, 0.12, w + 0.06, 10), mat: TRK_DARK, p: [0, 0, 0], r: [Math.PI / 2, 0, 0] },
  ];
  for (let k = 0; k < 4; k++) parts.push(B(0.06, 0.5, w + 0.03, TRK_RIM, 0, 0, 0, 0, 0, k / 4 * Math.PI));
  return partsToGroup(parts, true);
}

/* ---------- Sattelzugmaschine: vorne = +x, Ursprung = Mitte zwischen den Achsen am Boden ---------- */
function makeTruck(i) {
  const paint = new THREE.MeshStandardMaterial({ color: TRK_PAINTS[i % TRK_PAINTS.length], roughness: 0.35, metalness: 0.35 });
  const root = new THREE.Group(); root.rotation.order = 'YXZ';
  const glassFront = B(0.06, 1.0, 2.2, TRK_GLASS.clone(), 2.94, 2.95, 0, 0, 0, 0.08);
  const P = [
    B(6.6, 0.32, 1.0, TRK_DARK, -0.35, 0.95, 0),                       // Rahmen
    B(1.95, 0.4, 2.45, paint, 1.95, 1.3, 0), B(0.1, 1.0, 2.45, paint, 2.875, 2.0, 0), B(0.1, 1.0, 2.45, paint, 1.025, 2.0, 0), B(1.95, 0.2, 2.45, paint, 1.95, 3.55, 0), B(0.1, 0.95, 2.45, paint, 0.98, 2.97, 0),   // Fahrerhaus (oben offen für die Scheiben)
    B(1.5, 0.55, 2.35, paint, 1.62, 3.9, 0),                            // Dachspoiler
    glassFront,                                                         // Frontscheibe
    B(0.05, 0.85, 1.5, TRK_DARK, 2.94, 1.75, 0),                        // Kühlergrill
    B(0.3, 0.5, 2.5, TRK_DARK, 2.96, 1.0, 0),                           // Stoßstange
    B(1.0, 0.13, 1.25, TRK_DARK, -2.2, 1.2, 0),                         // Sattelkupplung
    B(0.12, 0.9, 2.2, TRK_DARK, 0.72, 2.0, 0),                          // Rückwand-Abdeckung
    B(0.9, 0.06, 2.5, TRK_DARK, -2.55, 1.28, 0), B(0.9, 0.06, 2.5, TRK_DARK, -3.85, 1.28, 0),   // Kotflügel hinten
    B(0.12, 0.35, 2.3, TRK_DARK, -4.25, 0.95, 0),                       // Unterfahrschutz
    { geo: new THREE.CylinderGeometry(0.09, 0.09, 1.7, 10), mat: TRK_CHROME, p: [0.82, 3.05, 1.0], r: [0, 0, 0] },   // Auspuff
    B(0.4, 0.12, 0.8, TRK_ORANGE, 1.9, 4.2, 0),                         // Rundumleuchte-Balken
  ];
  for (const s of [-1, 1]) P.push(
    B(1.95, 1.0, 0.08, paint, 1.95, 2.0, s * 1.185),                    // Türen (innen hohl, sonst steckt das Lenkrad im Klotz)
    B(0.05, 0.22, 0.5, TRK_LAMP, 2.99, 1.2, s * 0.85),                  // Scheinwerfer
    B(0.95, 0.9, 0.03, TRK_GLASS, 2.35, 2.97, s * 1.215), B(0.9, 0.95, 0.06, paint, 1.4, 2.97, s * 1.2), B(0.1, 0.95, 0.12, paint, 2.88, 2.97, s * 1.17),   // Seitenfenster, Seitenwand hinten, A-Säule
    B(0.06, 0.64, 0.4, TRK_DARK, 2.76, 2.95, s * 1.5, 0, -s * 0.35, 0), B(0.6, 0.04, 0.04, TRK_DARK, 2.55, 3.15, s * 1.38),   // Spiegel
    B(0.5, 0.06, 0.32, TRK_DARK, 1.85, 0.78, s * 1.12), B(0.5, 0.06, 0.32, TRK_DARK, 1.85, 0.42, s * 1.12),   // Trittstufen
    B(1.3, 0.12, 0.45, TRK_DARK, 1.9, 1.12, s * 1.03),                  // Kotflügel vorne
    { geo: new THREE.CylinderGeometry(0.33, 0.33, 1.25, 16), mat: TRK_CHROME, p: [0.0, 0.75, s * 0.92], r: [0, 0, Math.PI / 2] },   // Tanks
    B(0.05, 0.14, 0.32, TRK_TAIL, -4.3, 1.05, s * 1.0));
  // Innenraum (Ego-Ansicht): Armaturenbrett, Sitze, Rückwand, Dachhimmel; Wände von innen sichtbar
  paint.side = THREE.DoubleSide;
  const IN = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.8 }), SEAT = new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.9 });
  P.push(B(0.45, 0.4, 2.3, IN, 2.68, 2.3, 0), B(0.25, 0.05, 2.3, TRK_DARK, 2.5, 2.5, 0),               // Armaturenbrett
    B(0.06, 0.25, 0.6, TRK_DARK, 2.54, 2.68, -0.6), B(0.14, 0.02, 0.6, TRK_DARK, 2.48, 2.81, -0.6),    // Gehäuse + Blende fürs Kombi-Instrument (cockpit.js)
    B(0.04, 1.95, 2.3, IN, 1.1, 2.46, 0), B(1.8, 0.04, 2.35, IN, 1.95, 3.43, 0), B(1.8, 0.06, 2.3, IN, 1.95, 1.5, 0), B(0.1, 0.7, 2.3, IN, 2.78, 1.85, 0),
    B(1.75, 0.96, 0.03, IN, 1.95, 1.99, -1.13), B(1.75, 0.96, 0.03, IN, 1.95, 1.99, 1.13), B(0.7, 0.08, 0.1, SEAT, 1.95, 2.3, -1.08), B(0.7, 0.08, 0.1, SEAT, 1.95, 2.3, 1.08),   // Türverkleidung + Armlehnen
    B(0.6, 0.15, 0.6, SEAT, 1.75, 1.85, -0.6), B(0.15, 0.8, 0.6, SEAT, 1.42, 2.3, -0.6), B(0.6, 0.15, 0.6, SEAT, 1.75, 1.85, 0.6), B(0.15, 0.8, 0.6, SEAT, 1.42, 2.3, 0.6));
  const bodyG = partsToGroup(P, true); root.add(bodyG);
  // Lenkrad (dreht sich mit, company.js)
  const swheel = new THREE.Group(); swheel.position.set(2.2, 2.38, -0.6); swheel.rotation.z = -0.5;   // oben vom Fahrer weg geneigt
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.02, 10, 44), TRK_DARK); ring.rotation.y = Math.PI / 2; swheel.add(ring);
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.46), TRK_DARK); swheel.add(spoke);
  const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.04), TRK_DARK); spoke2.position.y = -0.11; swheel.add(spoke2);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.5, 10), TRK_DARK); col.rotation.z = Math.PI / 2; col.position.x = 0.25; swheel.add(col);
  const swSpin = new THREE.Group(); swSpin.add(ring, spoke, spoke2); swheel.add(swSpin);
  root.add(swheel);
  const spinners = [], fronts = [];
  for (const [wx, dual] of [[1.9, false], [-1.9, true], [-3.2, true]]) for (const s of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(wx, TRK_WHEEL_R, s * (dual ? 0.92 : 1.05)); root.add(pivot);
    const spin = new THREE.Group(); spin.add(trkWheel(dual)); pivot.add(spin);
    spinners.push(spin); if (wx > 0) fronts.push(pivot);
  }
  const CP = window.cockpitParts ? cockpitParts(root) : {};   // Instrument + Spiegel
  scene.add(root);
  const dummy = new THREE.Group();
  return { root, spinners, fronts, steer: dummy, stand: dummy, wf: dummy, wr: dummy, car: true, truck: true, swSpin, dash: CP.dash, mirs: CP.mirs, paint, rim: TRK_RIM, bodyG, wing: null, baseY: 0, glassFront };
}

/* ---------- Depots: Firmen, bei denen Fracht abgeholt / abgeliefert wird ----------
   Typen: spedition (Fuhrhof), getraenke, baustoff, bauer, fabrik, supermarkt, tankstelle, saegewerk, biogas.
   Veitsbronn (groß): Lage aus den OSM-Gewerbe-/Hofflächen der Kartendaten (landuse industrial/commercial/retail/farmyard). */
const TRK_TYPES = {
  spedition: { icon: '🚛', n: 'Fuhrhof' }, getraenke: { icon: '🍺', n: 'Getränkemarkt' }, baustoff: { icon: '🧱', n: 'Baustoffhandel' },
  bauer: { icon: '🌾', n: 'Bauernhof' }, fabrik: { icon: '🏭', n: 'Fabrik' }, supermarkt: { icon: '🛒', n: 'Supermarkt' },
  tankstelle: { icon: '⛽', n: 'Tankstelle' }, saegewerk: { icon: '🪵', n: 'Sägewerk' }, biogas: { icon: '♻️', n: 'Biogasanlage' },
};
const TRK_DEPOT_SRC = {
  veitsbronn: [
    ['hof', 'spedition', 'Fuhrhof Am Reitweg', 'Veitsbronn', -857, 1109],
    ['bau1', 'baustoff', 'Baustoffhandel Bruckleite', 'Veitsbronn', -172, 1350],
    ['get1', 'getraenke', 'Getränkemarkt Siegelsdorf', 'Veitsbronn', 664, 1147],
    ['tank1', 'tankstelle', 'Tankstelle Stockäckerstraße', 'Veitsbronn', -368, 1398],
    ['bauer1', 'bauer', 'Bauernhof Seukendorf', 'Seukendorf', -1107, 2925],
    ['bauer2', 'bauer', 'Bauernhof Zenntal', 'Zenntal', -3992, 2704],
    ['bauer4', 'bauer', 'Bauernhof Cadolzburg', 'Cadolzburg', -722, 4083],
    ['fab1', 'fabrik', 'Fabrik Schwadermühle', 'Cadolzburg', -1381, 4215],
    ['sup1', 'supermarkt', 'Supermarkt Am Seukenbach', 'Seukendorf', -1055, 3864],
    ['saeg1', 'saegewerk', 'Sägewerk Cadolzburg', 'Cadolzburg', -2029, 6200],
    ['sup2', 'supermarkt', 'Supermarkt Cadolzburg', 'Cadolzburg', -1598, 5385],
    ['fab2', 'fabrik', 'Fabrik Egersdorf', 'Egersdorf', 174, 5624],
    ['bio1', 'biogas', 'Biogasanlage', 'Zenntal', -2567, 2661],
    ['fab3', 'fabrik', 'Fabrik Mühlleite', 'Langenzenn', -7746, 3315],
    ['bau2', 'baustoff', 'Baustoffhandel Nord', 'Langenzenn', -6602, 1814],
    ['sup3', 'supermarkt', 'Supermarkt Langenzenn', 'Langenzenn', -5648, 2196],
    ['get2', 'getraenke', 'Getränkemarkt Am Galgenberg', 'Langenzenn', -4974, 2263],
    ['bauer3', 'bauer', 'Bauernhof Langenzenn', 'Langenzenn', -7215, 1088],
  ],
  welt: [
    ['hof', 'spedition', 'Fuhrhof Süd', 'Gewerbegebiet Süd', 700, 850],
    ['get1', 'getraenke', 'Getränke-Großhandel', 'Industriegebiet Nord', 180, -340],
    ['bau1', 'baustoff', 'Baustoffhandel', 'Industriegebiet Nord', 290, -340],
    ['tank1', 'tankstelle', 'Tankstelle', 'Südstadt', 40, 545],
    ['sup1', 'supermarkt', 'Supermarkt', 'Südstadt', -95, 640],
    ['bauer1', 'bauer', 'Hof Sonnenfeld', 'Felder', 270, 1070],
    ['fab1', 'fabrik', 'Metallbau-Fabrik', 'Gewerbegebiet Süd', 870, 950],
  ],
};
window.TRUCK_DEPOTS = [];
(function placeDepots() {
  const src = TRK_DEPOT_SRC[MAP_ID]; if (!src) return;
  const S = window.MAP_STREETS || [];
  const near = (x, z, R) => {   // nächster Straßenpunkt (Mitte der Straßen-Kiste, auf die Kiste geklemmt)
    let best = null, bd = R;
    for (const b of S) {
      const cx = Math.max(b[0], Math.min(b[2], x)), cz = Math.max(b[1], Math.min(b[3], z));
      const w = b[2] - b[0], d = b[3] - b[1];
      const px = w > d * 2 ? cx : (b[0] + b[2]) / 2, pz = d > w * 2 ? cz : (b[1] + b[3]) / 2;   // lange Straße: auf die Mittellinie
      const dd = Math.hypot(px - x, pz - z);
      if (dd < bd) { bd = dd; best = { x: px, z: pz, b }; }
    }
    return best;
  };
  for (const [id, type, name, town, x0, z0] of src) {
    const p = near(x0, z0, 400) || { x: x0, z: z0, b: null };
    // Straßenrichtung: lange Kiste → ihre Längsachse, sonst Richtung zu einem Nachbarpunkt der Straße
    let dx = 1, dz = 0;
    if (p.b && (p.b[2] - p.b[0]) > (p.b[3] - p.b[1]) * 2) { dx = 1; dz = 0; }
    else if (p.b && (p.b[3] - p.b[1]) > (p.b[2] - p.b[0]) * 2) { dx = 0; dz = 1; }
    else {
      let bestD = 1e9;
      for (const b of S) {
        const cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2, d = Math.hypot(cx - p.x, cz - p.z);
        if (d > 9 && d < 16 && Math.abs(d - 12) < bestD) { bestD = Math.abs(d - 12); dx = (cx - p.x) / d; dz = (cz - p.z) / d; }
      }
    }
    TRUCK_DEPOTS.push({ id, type, name, town, x: p.x, z: p.z, dx, dz, yaw: Math.atan2(-dz, dx) });
  }
  // LKW am Fuhrhof (für alle Spieler gleich, normale Fahrzeuge)
  const hq = TRUCK_DEPOTS.find(d => d.type === 'spedition');
  if (hq) for (const k of [1, 2, 3, 4, 5, 6, 7, 8]) {   // 8 echte LKW (für die Garagen-Stellplätze, alle fahrbar)
    const x = hq.x + hq.dx * (10 + k * 9), z = hq.z + hq.dz * (10 + k * 9);
    MAP_VEHICLES.push({ x, z, y: groundH(x, z) + 0.3, yaw: hq.yaw, kind: 'car', ctype: 'truck' });
  }
})();

/* ---------- Ego-Perspektive (Auto + LKW, Taste C) + Lenk-Einstellungen in den Optionen (für alle Karten) ---------- */
(function () {
  const EGO_KEY = 'kz_ego';
  let pref = {}; try { pref = JSON.parse(localStorage.getItem(EGO_KEY) || '{}'); } catch (e) {}
  const kindOf = () => ride.ctype === 'truck' ? 'truck' : 'car';
  addEventListener('keydown', e => {
    if (e.code !== 'KeyC' || e.repeat || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) return;
    if (window.egoToggle) egoToggle();   // cockpit.js
  });
  window.egoSave = () => { pref[kindOf()] = ride.ego; try { localStorage.setItem(EGO_KEY, JSON.stringify(pref)); } catch (err) {} };
  // beim Einsteigen die zuletzt gewählte Ansicht übernehmen
  addEventListener('load', () => {
    const sr = window.startRide; if (!sr) return;
    window.startRide = startRide = function (i) { const r = sr.apply(this, arguments); if (ride.v === i && ride.kind === 'car') ride.ego = !!pref[kindOf()]; return r; };
    // Optionen: Lenkgeschwindigkeit + max. Lenkwinkel, Auto und LKW getrennt
    const btn = document.getElementById('btnGear'); if (!btn || !window.STEER) return;
    const box = document.createElement('div'); box.style.cssText = 'margin:8px 0;padding:8px 10px;border:1px solid #2c4a60;border-radius:8px;font-size:13px;color:#dfe9f2';
    const row = (k, f, lab, min, max) => `<label style="display:flex;align-items:center;gap:8px;margin:4px 0"><span style="flex:0 0 150px">${lab}</span>
      <input type="range" min="${min}" max="${max}" step="0.05" value="${STEER[k][f]}" data-k="${k}" data-f="${f}" style="flex:1"><b data-v="${k}${f}" style="width:42px;text-align:right">${Math.round(STEER[k][f] * 100)}%</b></label>`;
    box.innerHTML = `<b>🛞 Lenkung</b> <span style="color:#8fb3cc">(Tastatur/Controller; Lenkrad bleibt 1:1)</span>
      ${row('car', 'spd', '🚗 Auto: Einlenk-Tempo', 0.3, 2.5)}${row('car', 'max', '🚗 Auto: Lenkwinkel', 0.5, 1.3)}
      ${row('truck', 'spd', '🚛 LKW: Einlenk-Tempo', 0.3, 2.5)}${row('truck', 'max', '🚛 LKW: Lenkwinkel', 0.5, 1.3)}
      <div style="color:#8fb3cc;margin-top:4px">Im Auto/LKW: <b>C</b> = Ego-Ansicht an/aus</div>`;
    box.addEventListener('input', e => { const t = e.target; if (!t.dataset.k) return; STEER[t.dataset.k][t.dataset.f] = +t.value; box.querySelector(`[data-v="${t.dataset.k}${t.dataset.f}"]`).textContent = Math.round(t.value * 100) + '%'; saveSteer();
      if (ride.v >= 0 && ride.kind === 'car' && ride.carK) ride.carK.maxSteer = carParams(ride.ctype).maxSteer; });
    for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => e.stopPropagation());
    btn.after(box);
  });
})();