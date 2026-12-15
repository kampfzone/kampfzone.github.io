/* ======================= Karte „Veitsbronn (groß)“: 3,2 × 3,2 km echtes Gelände =======================
   Veitsbronn, Siegelsdorf und Kreppendorf aus Bayern-OpenData, in Blender gebaut (tools/veitsbronn_prep.py + veitsbronn_build.py):
   Gelände DGM1, Häuser LoD2 mit echten Dächern, Boden + Dächer aus dem Luftbild DOP20, Straßen/Wald aus OSM.
   Die Grafik liegt in 400-m-Kacheln (assets/veitsbronn/i_j.glb nah, i_j_fern.glb fern) und wird nach Entfernung nachgeladen.
   Höhen, Kollision und Straßen (js/veitsbronn-data.js) sind sofort komplett da → Laufen/Fahren klappt auch, bevor eine Kachel fertig ist.
   Wird VOR core.js geladen (core.js braucht KREPP.R und krepH). x = Osten, z = Süden. */
(function () {
  const D = window.VEITS; if (!D) return;
  const b64 = (s, T) => { const r = atob(s), u = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) u[i] = r.charCodeAt(i); return new T(u.buffer); };
  // Karte = Rechteck box [x0, z0, x1, z1] aus 400-m-Kacheln, davon nur die „aktiven“ (Veitsbronn + Zenntal bis Langenzenn)
  const [BX0, BZ0, BX1, BZ1] = D.box, T = D.T, NTX = D.ntx, NTZ = D.ntz;
  const G = D.hg, HG = b64(G.b, Uint16Array), n = G.n, TI = G.ti, C = G.c, HC = b64(C.b, Uint16Array);
  window.KREPP = { R: D.R, box: D.box, ways: [], houses: [] };
  const tileIdx = (x, z) => { const i = Math.floor((x - BX0) / T), j = Math.floor((z - BZ0) / T); return i < 0 || j < 0 || i >= NTX || j >= NTZ ? -1 : TI[j * NTX + i]; };
  window.veitsActive = (x, z) => tileIdx(x, z) >= 0;
  window.krepH = (x, z) => {
    const k = tileIdx(x, z);
    if (k < 0) {   // außerhalb: grobes 16-m-Raster
      const fx = Math.min(C.nx - 1.001, Math.max(0, (x - BX0) / C.s)), fz = Math.min(C.nz - 1.001, Math.max(0, (z - BZ0) / C.s)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, m = C.nx;
      return ((HC[j * m + i] * (1 - u) + HC[j * m + i + 1] * u) * (1 - v) + (HC[(j + 1) * m + i] * (1 - u) + HC[(j + 1) * m + i + 1] * u) * v) / 20;
    }
    const ti = Math.floor((x - BX0) / T), tj = Math.floor((z - BZ0) / T), o = k * n * n;
    const fx = Math.min(n - 1.001, Math.max(0, (x - BX0 - ti * T) / 2)), fz = Math.min(n - 1.001, Math.max(0, (z - BZ0 - tj * T) / 2)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j;
    return ((HG[o + j * n + i] * (1 - u) + HG[o + j * n + i + 1] * u) * (1 - v) + (HG[o + (j + 1) * n + i] * (1 - u) + HG[o + (j + 1) * n + i + 1] * u) * v) / 20;
  };
  const bits = s => { const r = atob(s), u = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) u[i] = r.charCodeAt(i); return u; };
  const ROAD = bits(D.road), DRIVE = bits(D.drive), GNX = D.gnx, GNZ = D.gnz, GS = D.gs;
  const bit = (A, x, z) => { const c = Math.floor((x - BX0) / GS), r = Math.floor((z - BZ0) / GS); if (c < 0 || r < 0 || c >= GNX || r >= GNZ) return false; const k = r * GNX + c; return (A[k >> 3] >> (7 - (k & 7))) & 1; };
  window.krepOnRoad = (x, z) => !!bit(ROAD, x, z);
  window.veitsDrive = (x, z) => !!bit(DRIVE, x, z);
  window.VEITS_BOXES = b64(D.bx, Int16Array); window.VEITS_TREES = b64(D.tr, Int16Array);
})();

function buildVeitsbronnMap() {
  const D = window.VEITS, T = D.T, NTX = D.ntx, NTZ = D.ntz, H = window.krepH, [BX0, BZ0, BX1, BZ1] = D.box;
  const ACT = new Set(D.act);
  addHillRegion({ x0: BX0 - 2, x1: BX1 + 2, z0: BZ0 - 2, z1: BZ1 + 2, fn: H });
  scene.fog.near = 130; scene.fog.far = 760; camera.far = 800; camera.updateProjectionMatrix();   // Dunst wie auf der Karte Welt, nur weiter (große Karte)

  /* --- Kollision: Häuser (Dachhöhe im 1-m-Raster), Baumstämme, Kartenrand --- */
  const B = window.VEITS_BOXES;
  for (let i = 0; i < B.length; i += 6) collider(B[i] + B[i + 2] / 2, B[i + 4] / 10, B[i + 1] + B[i + 3] / 2, B[i + 2], (B[i + 5] - B[i + 4]) / 10, B[i + 3]);
  // Kartenrand: Wand an jeder Seite einer aktiven Kachel, hinter der keine aktive Kachel liegt
  for (const key of D.act) {
    const [i, j] = key.split('_').map(Number), x0 = BX0 + i * T, z0 = BZ0 + j * T;
    let top = 0; for (let a = 0; a <= T; a += 20) for (const [px, pz] of [[x0 + a, z0], [x0 + a, z0 + T], [x0, z0 + a], [x0 + T, z0 + a]]) top = Math.max(top, H(px, pz));
    const WH = top + 40 + 50;   // Wand bis 40 m über dem Rand-Gelände: zu Fuß/Auto kein Rauskommen, Flugzeuge fliegen drüber und wenden (vehicles.js)
    if (!ACT.has(`${i - 1}_${j}`)) collider(x0 + 1, -50, z0 + T / 2, 2, WH, T + 4);
    if (!ACT.has(`${i + 1}_${j}`)) collider(x0 + T - 1, -50, z0 + T / 2, 2, WH, T + 4);
    if (!ACT.has(`${i}_${j - 1}`)) collider(x0 + T / 2, -50, z0 + 1, T + 4, WH, 2);
    if (!ACT.has(`${i}_${j + 1}`)) collider(x0 + T / 2, -50, z0 + T - 1, T + 4, WH, 2);
  }

  /* --- Straßen fürs Radar, Überfälle, Fahrzeug-Untergrund --- */
  const streets = window.MAP_STREETS = [];
  for (const p of D.roads) for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i] / 2, az = p[i + 1] / 2, bx = p[i + 2] / 2, bz = p[i + 3] / 2, L = Math.hypot(bx - ax, bz - az);
    for (let s = 0; s <= L; s += 5) { const x = ax + (bx - ax) * s / L, z = az + (bz - az) * s / L; if (window.veitsActive(x, z)) streets.push([x - 3, z - 3, x + 3, z + 3]); }
  }

  /* --- Spawns, Waffen, Fahrzeuge (aus dem Kartenbau), Heli-Landeplätze --- */
  window.KREPP_SPAWNS = D.spawns.map(p => [p[0], p[1]]);
  for (const p of D.picks) MAP_PICKUPS.push({ w: p.w, x: p.x, y: H(p.x, p.z), z: p.z });
  const padM = new THREE.MeshStandardMaterial({ color: 0x5d6168, roughness: 0.85 }), ringM = new THREE.MeshStandardMaterial({ color: 0xf2d21b, roughness: 0.8 });
  for (const v of D.veh) {
    MAP_VEHICLES.push({ x: v.x, z: v.z, y: H(v.x, v.z) + 0.3, yaw: v.yaw, kind: v.kind || undefined });
    if (v.kind === 'heli') for (const [m, r, dy] of [[padM, 7, -0.3], [ringM, 6.2, -0.28], [padM, 5.6, -0.26]]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.6, 24), m); c.position.set(v.x, H(v.x, v.z) + dy, v.z); c.receiveShadow = true; scene.add(c);
    }
  }
  /* --- Segelflugplatz Fürth-Seckendorf (OSM: Graspiste 09/27, ca. 626 m): gemähte Piste, Randmarken, Windsack, 4 Propellerflugzeuge (keine Jets) --- */
  (function airfield() {
    const A = [-1452, 3733], B2 = [-2078, 3772], dx = B2[0] - A[0], dz = B2[1] - A[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, nx = -uz, nz = ux, W = 15;
    const pos = [], idx = [], uv = [];
    const n = Math.ceil(L / 4);
    for (let k = 0; k <= n; k++) for (const s of [-1, 0, 1]) {
      const x = A[0] + ux * L * k / n + nx * W * s, z = A[1] + uz * L * k / n + nz * W * s;
      pos.push(x, H(x, z) + 0.04, z); uv.push(x / 5, z / 5);
    }
    for (let k = 0; k < n; k++) for (let s = 0; s < 2; s++) { const a = k * 3 + s; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    g.setAttribute('uv2', g.attributes.uv);
    const strip = new THREE.Mesh(g, pbr('grass', 1, { map: tintedTex('grass', 0x7da246), mat: { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } }));
    strip.receiveShadow = true; scene.add(strip);
    // Randmarken (weiß/orange) alle 50 m, Schwellen-Balken an beiden Enden
    const mk = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.6 }), mo = new THREE.MeshStandardMaterial({ color: 0xf07020, roughness: 0.6 });
    const yaw = Math.atan2(-uz, ux);
    for (let s = 0; s <= L; s += 50) for (const side of [-1, 1]) {
      const x = A[0] + ux * s + nx * (W + 0.5) * side, z = A[1] + uz * s + nz * (W + 0.5) * side;
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.35, 0.5), (s / 50) % 2 ? mo : mk); m.position.set(x, H(x, z) + 0.17, z); m.rotation.y = yaw; m.castShadow = true; scene.add(m);
    }
    for (const s of [8, L - 8]) for (let q = -4; q <= 4; q++) {
      const x = A[0] + ux * s + nx * q * 3, z = A[1] + uz * s + nz * q * 3;
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.06, 1.6), mk); m.position.set(x, H(x, z) + 0.06, z); m.rotation.y = yaw; scene.add(m);
    }
    // Windsack am Turm
    const wx = -1603, wz = 3768, wy = H(wx, wz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 7, 8), new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 0.5, roughness: 0.4 }));
    pole.position.set(wx, wy + 3.5, wz); pole.castShadow = true; scene.add(pole);
    const sock = new THREE.Group(); sock.position.set(wx, wy + 6.7, wz); sock.rotation.y = 0.6; scene.add(sock);
    for (let k = 0; k < 5; k++) {
      const r0 = 0.45 - k * 0.06, r1 = 0.45 - (k + 1) * 0.06, c = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, 0.7, 12, 1, true), k % 2 ? mk : mo);
      c.material.side = THREE.DoubleSide; c.rotation.z = Math.PI / 2 - 0.25; c.position.set(0.35 + k * 0.68, -k * 0.17, 0); c.castShadow = true; sock.add(c);
    }
    window.VEITS_SOCK = sock;
    // 4 Propellerflugzeuge an der Ostschwelle, Nase Richtung Piste (Start nach Westen, 27)
    const head = Math.atan2(-uz, ux);
    for (const [s, q] of [[22, -7], [22, 7], [44, -7], [44, 7]]) {
      const x = A[0] + ux * s + nx * q, z = A[1] + uz * s + nz * q;
      MAP_VEHICLES.push({ x, z, y: H(x, z) + 0.3, yaw: head, kind: 'plane' });
    }
  })();
  window.FIRE_POS = [9999, 9999]; window.SHIP_SMOKE = [9999, 16, 9999];

  /* --- Materialien für die Blender-Kacheln --- */
  const detail = tintedTex('grass', 0xffffff);
  const groundMat = map => {
    const m = new THREE.MeshStandardMaterial({ map, roughness: 0.96, color: new THREE.Color(0.6, 0.6, 0.6) });
    m.onBeforeCompile = sh => { sh.uniforms.detailMap = { value: detail };
      sh.fragmentShader = 'uniform sampler2D detailMap;\n' + sh.fragmentShader.replace('#include <map_fragment>',
        `vec4 texelColor = mapTexelToLinear(texture2D(map, vUv));
         vec3 dd = texture2D(detailMap, vUv * 260.0).rgb; texelColor.rgb *= mix(1.0, clamp(dot(dd, vec3(0.333)) * 3.0, 0.4, 1.7), 0.55); diffuseColor *= texelColor;`); };
    return m; };
  const FACADE = canvasTex((g, s) => {   // Putz mit einem Fenster pro Feld (3 m breit, 2,8 m hoch)
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 2500; i++) { const l = 225 + Math.random() * 30 | 0; g.fillStyle = `rgba(${l},${l},${l - 4},0.5)`; g.fillRect(Math.random() * s, Math.random() * s, 2, 2); }
    const x0 = s * 0.31, x1 = s * 0.69, y0 = s * 0.2, y1 = s * 0.64;
    g.fillStyle = '#e9e6df'; g.fillRect(x0 - 6, y0 - 6, x1 - x0 + 12, y1 - y0 + 12);   // Faschen
    const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, '#5f7384'); gr.addColorStop(0.5, '#25313c'); gr.addColorStop(1, '#3d4c59');
    g.fillStyle = gr; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.fillStyle = '#f4f4f0'; g.fillRect(x0, y0, x1 - x0, 5); g.fillRect(x0, y1 - 5, x1 - x0, 5); g.fillRect(x0, y0, 5, y1 - y0); g.fillRect(x1 - 5, y0, 5, y1 - y0); g.fillRect((x0 + x1) / 2 - 3, y0, 6, y1 - y0);
    g.fillStyle = '#9a9a96'; g.fillRect(x0 - 8, y1 + 4, x1 - x0 + 16, 7);   // Fensterbank
  }, 256, true);
  const WALL = pbr('concrete', 3, { map: FACADE, mat: { side: THREE.DoubleSide, vertexColors: true, roughness: 0.92 } });
  WALL.map = FACADE;
  const WALL_PLAIN = new THREE.MeshStandardMaterial({ map: tintedTex('concrete', 0xffffff), vertexColors: true, side: THREE.DoubleSide, roughness: 0.92 });
  const HOUSE_COLS = ['#e6d6aa', '#d8ae66', '#d69c7a', '#b9b6ae', '#c7a376', '#ecdfa0', '#b5c19a', '#c48664', '#e4e0d6', '#b3bec6', '#dcc49a', '#cf9f5a', '#d9b9a0', '#a9a49a']
    .map(h => new THREE.Color(h).lerp(new THREE.Color('#d6d2ca'), 0.3).convertSRGBToLinear());
  /* Wie auf der Karte „Welt“: Asphalt mit Randlinien, Pflaster-Gehweg mit Bordstein, Feldwege, Ziegeldächer */
  const PAVE = canvasTex((g, s) => {
    g.fillStyle = '#6a6862'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const l = 0.9 + Math.random() * 0.14; g.fillStyle = `rgb(${132 * l | 0},${129 * l | 0},${122 * l | 0})`; g.fillRect(x * s / 4 + 2, y * s / 4 + 2, s / 4 - 4, s / 4 - 4); }
  }, 256);
  const RM = {
    Strasse: pbr('asphalt', 3, { mat: { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } }),
    Feldweg: pbr('asphalt', 3, { map: tintedTex('asphalt', 0x6e5034), mat: { color: new THREE.Color(0.68, 0.6, 0.52), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, normalScale: 1.6 }),
    Gehweg: new THREE.MeshStandardMaterial({ map: PAVE, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    Bordstein: new THREE.MeshStandardMaterial({ color: 0xb4b2ab, roughness: 0.85 }),
    Markierung: new THREE.MeshStandardMaterial({ color: 0xe0ded4, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    Beton: pbr('concrete', 2.7, { mat: { side: THREE.DoubleSide } }),
    Laterne: new THREE.MeshStandardMaterial({ color: 0x3a3e42, roughness: 0.5, metalness: 0.6 }),
    Leuchte: LAMP_MAT,
    Sockel: pbr('concrete', 1.5, { mat: { color: new THREE.Color(0.36, 0.35, 0.34), side: THREE.DoubleSide } }),
    Dach: pbr('roof', 2.5, { mat: { vertexColors: true, side: THREE.DoubleSide, color: new THREE.Color(1.25, 1.25, 1.25) } }),
  };
  const SHARED = new Set([WALL, WALL_PLAIN, ...Object.values(RM)]);
  // Boden wie „Welt“: Gras-Foto in 5-m-Kacheln, eingefärbt mit der gemalten Flächenfarbe (Felder, Wald, Wasser) aus Blender
  const GRASS = tintedTex('grass', 0x587a34);
  const groundWelt = paint => {
    const m = pbr('grass', 2, { map: GRASS }); m.userData.grassGround = false; m.userData.paint = paint;
    m.onBeforeCompile = sh => { sh.uniforms.paintMap = { value: paint };
      sh.fragmentShader = 'uniform sampler2D paintMap;\n' + sh.fragmentShader.replace('#include <map_fragment>',
        `vec4 texelColor = mapTexelToLinear(texture2D(map, vUv * 80.0));
         vec3 pc = pow(texture2D(paintMap, vUv).rgb, vec3(2.2)); vec3 ref = pow(vec3(0.34, 0.47, 0.20), vec3(2.2));
         texelColor.rgb *= clamp(pc / ref, 0.0, 3.0) * 0.88; diffuseColor *= texelColor;`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>'); };
    return m; };
  const fixMats = (root, near) => {
    root.traverse(o => {
      if (!o.isMesh) return;
      const nm = (o.material.name || '').replace(/\.\d+$/, '');
      if (o.material.map) o.material.map.anisotropy = renderer.capabilities.getMaxAnisotropy();
      if (!o.geometry.attributes.uv2 && o.geometry.attributes.uv) o.geometry.setAttribute('uv2', o.geometry.attributes.uv);
      if (RM[nm]) { o.material = RM[nm]; o.receiveShadow = true; o.castShadow = near && (nm === 'Dach' || nm === 'Laterne' || nm === 'Beton'); o.matrixAutoUpdate = false; o.updateMatrix(); return; }
      const ca = o.geometry.attributes.color;
      if (ca && !o.geometry.userData.satur) {   // Putzfarben kräftiger (sonst wirkt alles weiß)
        o.geometry.userData.satur = 1; const a = ca.array, mx = ca.normalized ? (a instanceof Uint16Array ? 65535 : 255) : 1;
        for (let k = 0; k < a.length; k += ca.itemSize) {   // jede Hausfarbe (pro Haus gleich) → echte Fassadenfarbe
          const key = Math.round(a[k] / mx * 997 + a[k + 1] / mx * 7919 + a[k + 2] / mx * 104729);
          const c = HOUSE_COLS[key % HOUSE_COLS.length];
          a[k] = c.r * mx; a[k + 1] = c.g * mx; a[k + 2] = c.b * mx;
        }
        ca.needsUpdate = true;
      }
      if (nm === 'Boden') { o.material = groundWelt(o.material.map); o.receiveShadow = true; o.castShadow = false; }
      else if (nm === 'Wand') { o.material = WALL; o.castShadow = near; o.receiveShadow = true; }
      else if (nm === 'WandOhne') { o.material = WALL_PLAIN; o.castShadow = near; o.receiveShadow = true; }
      o.matrixAutoUpdate = false; o.updateMatrix();
    });
  };

  /* --- Bäume (als Instanzen pro Kachel): Fichte = Stamm + Kegel-Schichten, Laubbaum = Stamm + Blattwolken --- */
  const TRW = window.VEITS_TREES, TREES_BY = new Map();
  for (let i = 0; i < TRW.length; i += 4) {
    const x = TRW[i] / 4, z = TRW[i + 1] / 4, k = `${Math.min(NTX - 1, Math.max(0, Math.floor((x - BX0) / T)))}_${Math.min(NTZ - 1, Math.max(0, Math.floor((z - BZ0) / T)))}`;
    let a = TREES_BY.get(k); if (!a) TREES_BY.set(k, a = []); a.push([x, z, TRW[i + 2], TRW[i + 3] / 100]);
  }
  const conCrown = THREE.BufferGeometryUtils.mergeBufferGeometries(layerGeos.map(g => g.index ? g.toNonIndexed() : g).map(g => { const c = g.clone(); for (const a of Object.keys(c.attributes)) if (!['position', 'normal', 'uv'].includes(a)) c.deleteAttribute(a); return c; }));
  const conTrunk = trunkGeo;
  const treeSets = key => {
    const list = TREES_BY.get(key); if (!list || !list.length) return null;
    const grp = new THREE.Group(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    let seed = list.length * 7919 + key.length; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const con = list.filter(t => t[2] === 1), leaf = list.filter(t => t[2] !== 1);
    const mk = (geo, mat, arr, sy = 1) => {
      if (!arr.length) return; const im = new THREE.InstancedMesh(geo, mat, arr.length);
      arr.forEach(([x, z, , sc], i) => { e.set(0, rnd() * 6.28, 0); q.setFromEuler(e); p.set(x, H(x, z) - 0.15, z); s.set(sc, sc * sy, sc); m4.compose(p, q, s); im.setMatrixAt(i, m4); });
      im.frustumCulled = false; im.castShadow = true; im.receiveShadow = true; grp.add(im);
    };
    mk(conTrunk, treeTrunkMat, con, 1.6); mk(conCrown, treeLeafMat, con, 1.6);
    mk(LEAF_TRUNK, treeTrunkMat, leaf, 1.25);
    const parts = [[], [], [], []]; leaf.forEach((t, i) => parts[i % 4].push(t));
    parts.forEach((arr, k) => mk(LEAF_CROWNS[k], leafMat2, arr, 1.25));
    return grp;
  };

  /* --- Gärten + Straßenmöbel (assets/veitsbronn/g_i_j.json aus dem Kartenbau): pro Kachel InstancedMeshes, nur im Nahbereich --- */
  const PM = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.85 }, o));
  const G_ = {
    box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 14), ico: new THREE.IcosahedronGeometry(0.5, 1),
  };
  const M_ = {
    bush: PM(0x3f6b2a), bush2: PM(0x557a2c), hedge: pbr('grass', 1, { map: tintedTex('grass', 0x2f5a22), mat: { roughness: 1 } }), wood: PM(0x8a6440), woodD: PM(0x5e4128), metal: PM(0x3b3f44, { metalness: 0.5, roughness: 0.5 }),
    soil: PM(0x4a3523), shedRoof: PM(0x4a4f55), black: PM(0x1d1f22), blue: PM(0x3a8fd0), water: PM(0x4fb3e0, { roughness: 0.1, metalness: 0.2 }), white: PM(0xe8e8e4), pave: PM(0x9a968e),
    glass: PM(0x2a3640, { roughness: 0.15, metalness: 0.3 }), car: PM(0xffffff, { roughness: 0.35, metalness: 0.4 }), bin: PM(0xffffff, { roughness: 0.7 }), flower: PM(0xffffff, { roughness: 0.8 }),
    yellow: PM(0xf2c200), sign: PM(0xffffff, { roughness: 0.6 }),
  };
  for (const m of Object.values(M_)) SHARED.add(m);
  const tm = (x, y, z, sx, sy, sz, ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sx, sy, sz));
  const CAR_COLS = [0xd8d8d8, 0x1d1f24, 0x8a9096, 0x2b4f8a, 0x9c1f1f, 0xf0f0ee, 0x3d5a3a, 0x5a5f66].map(c => new THREE.Color(c));
  const BIN_COLS = [0x55595e, 0x2f6fb8, 0x6b4a2a, 0xe0c020, 0x3a7a3a, 0x55595e].map(c => new THREE.Color(c));
  const FLOWER_COLS = [0xd04060, 0xf0d040, 0xb060d0, 0xf08030, 0xffffff].map(c => new THREE.Color(c));
  // Teile je Typ: [Geometrie, Material, lokale Matrix, Farbe (fn) ]
  const PARTS = {
    0: [[G_.ico, M_.bush, tm(0, 0.55, 0, 1.6, 1.2, 1.6)]],
    3: [[G_.box, M_.soil, tm(0, 0.1, 0, 2.4, 0.2, 1.0)], [G_.ico, M_.flower, tm(-0.6, 0.3, 0, 0.5, 0.35, 0.5), 'flower'], [G_.ico, M_.flower, tm(0.1, 0.3, 0.1, 0.5, 0.35, 0.5), 'flower2'], [G_.ico, M_.flower, tm(0.7, 0.3, -0.1, 0.5, 0.35, 0.5), 'flower']],
    4: [[G_.box, M_.wood, tm(0, 1.0, 0, 2.6, 2.0, 2.2)], [G_.box, M_.shedRoof, tm(0, 2.08, 0, 3.0, 0.16, 2.6)], [G_.box, M_.woodD, tm(1.31, 0.9, 0, 0.04, 1.8, 0.9)]],
    5: [[G_.cyl, M_.black, tm(0, 0.85, 0, 3.4, 0.05, 3.4)], [G_.cyl, M_.blue, tm(0, 0.83, 0, 3.8, 0.08, 3.8)], ...[[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([a, b]) => [G_.box, M_.metal, tm(a * 1.3, 0.42, b * 1.3, 0.06, 0.84, 0.06)])],
    6: [[G_.box, M_.white, tm(0, 0.35, 0, 4.4, 0.7, 2.8)], [G_.box, M_.water, tm(0, 0.66, 0, 4.0, 0.08, 2.4)]],
    7: [[G_.box, M_.pave, tm(0, 0.04, 0, 3.4, 0.08, 3.0)], [G_.cyl, M_.white, tm(0, 0.72, 0, 1.0, 0.05, 1.0)], [G_.cyl, M_.metal, tm(0, 0.36, 0, 0.06, 0.72, 0.06)],
        ...[[0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]].map(([a, b]) => [G_.box, M_.woodD, tm(a, 0.25, b, 0.45, 0.5, 0.45)])],
    8: [[G_.box, M_.car, tm(0, 0.55, 0, 4.3, 0.75, 1.8), 'car'], [G_.box, M_.glass, tm(-0.2, 1.17, 0, 2.3, 0.55, 1.6)], ...[[1.4, 0.85], [-1.4, 0.85], [1.4, -0.85], [-1.4, -0.85]].map(([a, b]) => [G_.cyl, M_.black, new THREE.Matrix4().compose(new THREE.Vector3(a, 0.32, b), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), new THREE.Vector3(0.64, 0.22, 0.64))])],
    9: [[G_.box, M_.bin, tm(0, 0.5, 0, 0.6, 1.0, 0.7), 'bin']],
    10: [[G_.box, M_.metal, tm(0, 0.5, 0, 0.08, 1.0, 0.08)], [G_.box, M_.yellow, tm(0, 1.1, 0, 0.35, 0.4, 0.3)]],
    11: [[G_.box, M_.wood, tm(0, 0.45, 0, 0.45, 0.06, 1.8)], [G_.box, M_.wood, tm(-0.2, 0.75, 0, 0.06, 0.4, 1.8)], [G_.box, M_.metal, tm(0, 0.22, 0.75, 0.45, 0.44, 0.06)], [G_.box, M_.metal, tm(0, 0.22, -0.75, 0.45, 0.44, 0.06)]],
    12: [[G_.box, M_.glass, tm(-0.7, 1.2, 0, 0.05, 2.2, 3.4)], [G_.box, M_.metal, tm(0, 2.35, 0, 1.6, 0.1, 3.6)], [G_.box, M_.wood, tm(-0.4, 0.45, 0, 0.4, 0.06, 2.2)],
         [G_.box, M_.metal, tm(0.6, 1.3, 2.1, 0.06, 2.6, 0.06)], [G_.cyl, M_.yellow, new THREE.Matrix4().compose(new THREE.Vector3(0.6, 2.55, 2.1), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)), new THREE.Vector3(0.55, 0.05, 0.55))]],
    13: [[G_.box, M_.metal, tm(0, 1.1, 0, 0.07, 2.2, 0.07)], [G_.cyl, M_.sign, new THREE.Matrix4().compose(new THREE.Vector3(0.05, 2.1, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)), new THREE.Vector3(0.65, 0.03, 0.65)), 'stop']],
    14: [[G_.box, M_.metal, tm(0, 1.3, 0, 0.07, 2.6, 0.07)], [G_.box, M_.sign, tm(0, 2.5, 0.5, 0.04, 0.22, 1.0), 'street']],
  };
  const LEAFG = LEAF_CROWNS[0];
  const propSets = async key => {
    let d; try { d = await (await fetch(`assets/veitsbronn/g_${key}.json?v=20261215-184002`)).json(); } catch (e) { return new THREE.Group(); }
    const grp = new THREE.Group(), byPart = new Map(), m4 = new THREE.Matrix4(), base = new THREE.Matrix4(), col = new THREE.Color();
    const add = (geo, mat, mtx, color) => { const k = geo.uuid + mat.uuid; let a = byPart.get(k); if (!a) byPart.set(k, a = { geo, mat, list: [] }); a.list.push([mtx, color]); };
    for (const [t, xi, zi, yi, si] of d.p) {
      const x = xi / 10, z = zi / 10, yaw = yi / 100, s = si / 100, y = H(x, z);
      base.compose(new THREE.Vector3(x, y - 0.05, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -yaw, 0)), new THREE.Vector3(s, s, s));
      if (t === 1 || t === 2) {   // Gartenbaum (Laubbaum klein) / kleine Fichte
        const sc = new THREE.Matrix4().compose(new THREE.Vector3(x, y - 0.1, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(s, s * (t === 1 ? 1.25 : 1.6), s));
        if (t === 1) { add(LEAF_TRUNK, treeTrunkMat, sc.clone()); add(LEAFG, leafMat2, sc.clone()); } else { add(conTrunk, treeTrunkMat, sc.clone()); add(conCrown, treeLeafMat, sc.clone()); }
        continue;
      }
      const parts = PARTS[t]; if (!parts) continue;
      const bs = (t === 9) ? new THREE.Matrix4().compose(new THREE.Vector3(x, y - 0.05, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -yaw, 0)), new THREE.Vector3(1, 1, 1)) : base;
      const h = (xi * 31 + zi * 17) >>> 0;
      for (const [geo, mat, lm, cf] of parts) {
        let c = null;
        if (cf === 'car') c = CAR_COLS[h % CAR_COLS.length]; else if (cf === 'bin') c = BIN_COLS[si % 10 % BIN_COLS.length];
        else if (cf === 'flower') c = FLOWER_COLS[h % 5]; else if (cf === 'flower2') c = FLOWER_COLS[(h >> 3) % 5];
        else if (cf === 'stop') c = col.set(0xc8202a).clone(); else if (cf === 'street') c = col.set(0xf2f2f0).clone();
        add(geo, mat, m4.multiplyMatrices(bs, lm).clone(), c);
      }
    }
    const SEG = { 0: [M_.hedge, 1.25, 0.7], 1: [M_.wood, 0.95, 0.06], 2: [M_.metal, 0.9, 0.03] };
    for (const [t, ax, az, bx, bz] of d.s) {
      const x0 = ax / 10, z0 = az / 10, x1 = bx / 10, z1 = bz / 10, L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(z1 - z0, x1 - x0), [mat, hgt, th] = SEG[t];
      const n = Math.max(1, Math.round(L / 2));   // in 2-m-Stücke teilen → folgt dem Gelände
      for (let k = 0; k < n; k++) {
        const xa = x0 + (x1 - x0) * (k + 0.5) / n, za = z0 + (z1 - z0) * (k + 0.5) / n, y = H(xa, za);
        add(G_.box, mat, tm(xa, y + hgt / 2 - 0.1, za, L / n + 0.05, hgt + 0.2, th, -yaw));
        if (t === 1 && k % 1 === 0) add(G_.box, M_.woodD, tm(x0 + (x1 - x0) * k / n, y + 0.6, z0 + (z1 - z0) * k / n, 0.12, 1.3, 0.12, -yaw));
      }
    }
    for (const { geo, mat, list } of byPart.values()) {
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach(([mm, c], i) => { im.setMatrixAt(i, mm); if (c) im.setColorAt(i, c); });
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; grp.add(im);
    }
    return grp;
  };

  /* --- Kachel-Streaming: nah (2 m Gelände, 2048er Luftbild) im Umkreis, fern (8 m, 512er) bis in den Dunst --- */
  const loader = new THREE.GLTFLoader();
  if (THREE.DRACOLoader) { const dr = new THREE.DRACOLoader(); dr.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/libs/draco/gltf/'); loader.setDRACOLoader(dr); }
  // fern: nur im Umkreis FAR_IN laden (große Karte, wenig RAM), ab FAR_OUT wieder freigeben
  const NEAR_IN = 330, NEAR_OUT = 520, TREE_IN = 400, TREE_OUT = 540, FAR_D = 820, FAR_IN = 1500, FAR_OUT = 2100, PROPS_IN = 220, PROPS_OUT = 330;
  const tiles = [];
  for (const key of D.act) { const [i, j] = key.split('_').map(Number); tiles.push({ key, x0: BX0 + i * T, z0: BZ0 + j * T, near: null, far: null, trees: null, busy: false, farBusy: false }); }
  const dist = (t, x, z) => Math.hypot(Math.max(t.x0 - x, 0, x - t.x0 - T), Math.max(t.z0 - z, 0, z - t.z0 - T));
  const disposeTree = o => o.traverse(c => { if (c.isMesh) { c.geometry.dispose(); const m = c.material; if (SHARED.has(m)) return; if (m.userData.paint) { m.userData.paint.dispose(); m.dispose(); return; } if (m.map) m.map.dispose(); m.dispose(); } });
  let active = 0, loadedFar = 0;
  const V = window.VEITS_STATE = { tiles, near: 0, far: 0 };
  const load = (t, far) => new Promise(res => {
    active++;
    loader.load(`assets/veitsbronn/${t.key}${far ? '_fern' : ''}.glb?v=20261215-184002`, gl => { active--; const o = gl.scene; fixMats(o, !far); o.updateMatrixWorld(true); res(o); },
      undefined, err => { active--; console.warn('Kachel fehlt', t.key, far, err); res(null); });
  });
  const status = document.createElement('div');
  status.style.cssText = 'position:fixed;left:8px;top:8px;z-index:9999;font:12px sans-serif;color:#fff;background:rgba(0,0,0,.45);padding:3px 8px;border-radius:4px;pointer-events:none';
  document.body.appendChild(status);
  const pos = () => { const p = window.me && me.pos && (me.alive !== false) ? me.pos : camera.position; return [p.x, p.z]; };
  async function tick() {
    const [px, pz] = pos();
    const order = tiles.map(t => [dist(t, px, pz), t]).sort((a, b) => a[0] - b[0]);
    for (const [d, t] of order) {
      // fern: alle Kacheln (klein), nahe zuerst
      if (d < FAR_IN && !t.far && !t.farBusy && active < 3) { t.farBusy = true; load(t, true).then(o => { t.farBusy = false; if (!o) return; const [qx, qz] = pos(); if (dist(t, qx, qz) > FAR_OUT) { disposeTree(o); return; } t.far = o; scene.add(o); }); }
      if (d > FAR_OUT && t.far) { scene.remove(t.far); disposeTree(t.far); t.far = null; }
      if (d < NEAR_IN && !t.near && !t.busy && active < 3) { t.busy = true; load(t, false).then(o => { t.busy = false; if (!o) return; const [qx, qz] = pos(); if (dist(t, qx, qz) > NEAR_OUT) { disposeTree(o); return; } t.near = o; scene.add(o); }); }
      if (d > NEAR_OUT && t.near) { scene.remove(t.near); disposeTree(t.near); t.near = null; }
      if (d < TREE_IN && !t.trees) { t.trees = treeSets(t.key) || new THREE.Group(); scene.add(t.trees); }
      if (d > TREE_OUT && t.trees) { scene.remove(t.trees); t.trees.traverse(c => { if (c.isInstancedMesh) c.dispose && c.dispose(); }); t.trees = null; }
      if (t.trees) for (const c of t.trees.children) c.castShadow = d < 120;
      // Gärten/Straßenmöbel: nur nah (geteilte Geometrien → nur die Instanzen freigeben)
      if (d < PROPS_IN && !t.props && !t.propsBusy) { t.propsBusy = true; propSets(t.key).then(g => { t.propsBusy = false; const [qx, qz] = pos(); if (dist(t, qx, qz) > PROPS_OUT) { g.children.forEach(c => c.dispose && c.dispose()); return; } t.props = g; scene.add(g); }); }
      if (d > PROPS_OUT && t.props) { scene.remove(t.props); t.props.children.forEach(c => c.dispose && c.dispose()); t.props = null; }
      if (t.props) for (const c of t.props.children) c.castShadow = d < 90;
      if (t.far) t.far.visible = !t.near && d < FAR_D;
    }
    const want = order.filter(([d]) => d < FAR_IN), got = want.filter(([, t]) => t.far).length;
    V.near = tiles.filter(t => t.near).length; V.far = loadedFar = tiles.filter(t => t.far).length;
    status.textContent = got < want.length ? `Karte lädt … ${Math.round(got / want.length * 100)} %` : '';
    status.style.display = status.textContent ? '' : 'none';
  }
  setInterval(tick, 400); tick();

  /* --- Quellenhinweis (Pflicht: Bayern CC BY 4.0, OSM ODbL) --- */
  const at = document.createElement('div');
  at.textContent = 'Kartendaten: © Bayerische Vermessungsverwaltung (DGM1, LoD2, DOP20, CC BY 4.0) · © OpenStreetMap-Mitwirkende (ODbL)';
  at.style.cssText = 'position:fixed;left:50%;bottom:2px;transform:translateX(-50%);z-index:9999;font:10px sans-serif;color:#fff;opacity:.75;background:rgba(0,0,0,.35);padding:1px 6px;border-radius:3px;pointer-events:none;white-space:nowrap';
  document.body.appendChild(at);
}
