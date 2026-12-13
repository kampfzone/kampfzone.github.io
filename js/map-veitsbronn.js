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
    if (!ACT.has(`${i - 1}_${j}`)) collider(x0 + 1, -50, z0 + T / 2, 2, 900, T + 4);
    if (!ACT.has(`${i + 1}_${j}`)) collider(x0 + T - 1, -50, z0 + T / 2, 2, 900, T + 4);
    if (!ACT.has(`${i}_${j - 1}`)) collider(x0 + T / 2, -50, z0 + 1, T + 4, 900, 2);
    if (!ACT.has(`${i}_${j + 1}`)) collider(x0 + T / 2, -50, z0 + T - 1, T + 4, 900, 2);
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

  /* --- Kachel-Streaming: nah (2 m Gelände, 2048er Luftbild) im Umkreis, fern (8 m, 512er) bis in den Dunst --- */
  const loader = new THREE.GLTFLoader();
  if (THREE.DRACOLoader) { const dr = new THREE.DRACOLoader(); dr.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/libs/draco/gltf/'); loader.setDRACOLoader(dr); }
  // fern: nur im Umkreis FAR_IN laden (große Karte, wenig RAM), ab FAR_OUT wieder freigeben
  const NEAR_IN = 330, NEAR_OUT = 520, TREE_IN = 400, TREE_OUT = 540, FAR_D = 820, FAR_IN = 1500, FAR_OUT = 2100;
  const tiles = [];
  for (const key of D.act) { const [i, j] = key.split('_').map(Number); tiles.push({ key, x0: BX0 + i * T, z0: BZ0 + j * T, near: null, far: null, trees: null, busy: false, farBusy: false }); }
  const dist = (t, x, z) => Math.hypot(Math.max(t.x0 - x, 0, x - t.x0 - T), Math.max(t.z0 - z, 0, z - t.z0 - T));
  const disposeTree = o => o.traverse(c => { if (c.isMesh) { c.geometry.dispose(); const m = c.material; if (SHARED.has(m)) return; if (m.userData.paint) { m.userData.paint.dispose(); m.dispose(); return; } if (m.map) m.map.dispose(); m.dispose(); } });
  let active = 0, loadedFar = 0;
  const V = window.VEITS_STATE = { tiles, near: 0, far: 0 };
  const load = (t, far) => new Promise(res => {
    active++;
    loader.load(`assets/veitsbronn/${t.key}${far ? '_fern' : ''}.glb?v=20261213-171725`, gl => { active--; const o = gl.scene; fixMats(o, !far); o.updateMatrixWorld(true); res(o); },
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
