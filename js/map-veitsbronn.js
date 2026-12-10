/* ======================= Karte „Veitsbronn (groß)“: 3,2 × 3,2 km echtes Gelände =======================
   Veitsbronn, Siegelsdorf und Kreppendorf aus Bayern-OpenData, in Blender gebaut (tools/veitsbronn_prep.py + veitsbronn_build.py):
   Gelände DGM1, Häuser LoD2 mit echten Dächern, Boden + Dächer aus dem Luftbild DOP20, Straßen/Wald aus OSM.
   Die Grafik liegt in 400-m-Kacheln (assets/veitsbronn/i_j.glb nah, i_j_fern.glb fern) und wird nach Entfernung nachgeladen.
   Höhen, Kollision und Straßen (js/veitsbronn-data.js) sind sofort komplett da → Laufen/Fahren klappt auch, bevor eine Kachel fertig ist.
   Wird VOR core.js geladen (core.js braucht KREPP.R und krepH). x = Osten, z = Süden. */
(function () {
  const D = window.VEITS; if (!D) return;
  const b64 = (s, T) => { const r = atob(s), u = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) u[i] = r.charCodeAt(i); return new T(u.buffer); };
  const G = D.hg, HG = b64(G.b, Uint16Array), n = G.n, R = D.R;
  window.KREPP = { R, ways: [], houses: [] };
  window.krepH = (x, z) => {
    const fx = Math.min(n - 1.001, Math.max(0, (x - G.o) / G.s)), fz = Math.min(n - 1.001, Math.max(0, (z - G.o) / G.s)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j;
    return ((HG[j * n + i] * (1 - u) + HG[j * n + i + 1] * u) * (1 - v) + (HG[(j + 1) * n + i] * (1 - u) + HG[(j + 1) * n + i + 1] * u) * v) / 20;
  };
  const bits = s => { const r = atob(s), u = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) u[i] = r.charCodeAt(i); return u; };
  const ROAD = bits(D.road), DRIVE = bits(D.drive), GN = D.gn, GS = D.gs;
  const bit = (A, x, z) => { const c = Math.floor((x + R) / GS), r = Math.floor((z + R) / GS); if (c < 0 || r < 0 || c >= GN || r >= GN) return false; const k = r * GN + c; return (A[k >> 3] >> (7 - (k & 7))) & 1; };
  window.krepOnRoad = (x, z) => !!bit(ROAD, x, z);
  window.veitsDrive = (x, z) => !!bit(DRIVE, x, z);
  window.VEITS_BOXES = b64(D.bx, Int16Array); window.VEITS_TREES = b64(D.tr, Int16Array);
})();

function buildVeitsbronnMap() {
  const D = window.VEITS, R = D.R, T = D.T, NT = D.NT, H = window.krepH;
  addHillRegion({ x0: -R - 2, x1: R + 2, z0: -R - 2, z1: R + 2, fn: H });
  scene.fog.near = 160; scene.fog.far = 1050; camera.far = 1150; camera.updateProjectionMatrix();

  /* --- Kollision: Häuser (Dachhöhe im 1-m-Raster), Baumstämme, Kartenrand --- */
  const B = window.VEITS_BOXES;
  for (let i = 0; i < B.length; i += 6) collider(B[i] + B[i + 2] / 2, B[i + 4] / 10, B[i + 1] + B[i + 3] / 2, B[i + 2], (B[i + 5] - B[i + 4]) / 10, B[i + 3]);
  for (const s of [-1, 1]) { collider(0, -50, s * (R - 1), 2 * R + 4, 600, 2); collider(s * (R - 1), -50, 0, 2, 600, 2 * R + 4); }

  /* --- Straßen fürs Radar, Überfälle, Fahrzeug-Untergrund --- */
  const streets = window.MAP_STREETS = [];
  for (const p of D.roads) for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i] / 2, az = p[i + 1] / 2, bx = p[i + 2] / 2, bz = p[i + 3] / 2, L = Math.hypot(bx - ax, bz - az);
    for (let s = 0; s <= L; s += 5) { const x = ax + (bx - ax) * s / L, z = az + (bz - az) * s / L; streets.push([x - 3, z - 3, x + 3, z + 3]); }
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
  const fixMats = (root, near) => {
    root.traverse(o => {
      if (!o.isMesh) return;
      const nm = (o.material.name || '').replace(/\.\d+$/, '');
      if (o.material.map) o.material.map.anisotropy = renderer.capabilities.getMaxAnisotropy();   // Luftbild flach von der Seite: scharf bleiben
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
      if (nm === 'Boden') { o.material = groundMat(o.material.map); o.receiveShadow = true; o.castShadow = false; }
      else if (nm === 'Dach') { const m = o.material.map; o.material = new THREE.MeshStandardMaterial({ map: m, roughness: 0.82, side: THREE.DoubleSide, color: new THREE.Color(0.58, 0.56, 0.56) }); o.castShadow = near; o.receiveShadow = true; }
      else if (nm === 'Wand') { o.material = WALL; o.castShadow = near; o.receiveShadow = true; }
      else if (nm === 'WandOhne') { o.material = WALL_PLAIN; o.castShadow = near; o.receiveShadow = true; }
      o.matrixAutoUpdate = false; o.updateMatrix();
    });
  };

  /* --- Bäume (als Instanzen pro Kachel): Fichte = Stamm + Kegel-Schichten, Laubbaum = Stamm + Blattwolken --- */
  const TRW = window.VEITS_TREES, TREES_BY = new Map();
  for (let i = 0; i < TRW.length; i += 4) {
    const x = TRW[i] / 4, z = TRW[i + 1] / 4, k = `${Math.min(NT - 1, Math.max(0, Math.floor((x + R) / T)))}_${Math.min(NT - 1, Math.max(0, Math.floor((z + R) / T)))}`;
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
  const NEAR_IN = 330, NEAR_OUT = 520, TREE_IN = 400, TREE_OUT = 540, FAR_D = 1250;
  const tiles = [];
  for (let i = 0; i < NT; i++) for (let j = 0; j < NT; j++) tiles.push({ key: `${i}_${j}`, x0: -R + i * T, z0: -R + j * T, near: null, far: null, trees: null, busy: false, farBusy: false });
  const dist = (t, x, z) => Math.hypot(Math.max(t.x0 - x, 0, x - t.x0 - T), Math.max(t.z0 - z, 0, z - t.z0 - T));
  const disposeTree = o => o.traverse(c => { if (c.isMesh) { c.geometry.dispose(); const m = c.material; if (m.map && m !== WALL && m !== WALL_PLAIN) m.map.dispose(); if (m !== WALL && m !== WALL_PLAIN) m.dispose(); } });
  let active = 0, loadedFar = 0;
  const V = window.VEITS_STATE = { tiles, near: 0, far: 0 };
  const load = (t, far) => new Promise(res => {
    active++;
    loader.load(`assets/veitsbronn/${t.key}${far ? '_fern' : ''}.glb?v=20261210-195300`, gl => { active--; const o = gl.scene; fixMats(o, !far); o.updateMatrixWorld(true); res(o); },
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
      if (!t.far && !t.farBusy && active < 3) { t.farBusy = true; load(t, true).then(o => { if (o) { t.far = o; scene.add(o); loadedFar++; } t.farBusy = false; }); }
      if (d < NEAR_IN && !t.near && !t.busy && active < 3) { t.busy = true; load(t, false).then(o => { t.busy = false; if (!o) return; const [qx, qz] = pos(); if (dist(t, qx, qz) > NEAR_OUT) { disposeTree(o); return; } t.near = o; scene.add(o); }); }
      if (d > NEAR_OUT && t.near) { scene.remove(t.near); disposeTree(t.near); t.near = null; }
      if (d < TREE_IN && !t.trees) { t.trees = treeSets(t.key) || new THREE.Group(); scene.add(t.trees); }
      if (d > TREE_OUT && t.trees) { scene.remove(t.trees); t.trees.traverse(c => { if (c.isInstancedMesh) c.dispose && c.dispose(); }); t.trees = null; }
      if (t.trees) for (const c of t.trees.children) c.castShadow = d < 120;
      if (t.far) t.far.visible = !t.near && d < FAR_D;
    }
    V.near = tiles.filter(t => t.near).length; V.far = loadedFar;
    status.textContent = loadedFar < tiles.length ? `Karte lädt … ${Math.round(loadedFar / tiles.length * 100)} %` : '';
    status.style.display = status.textContent ? '' : 'none';
  }
  setInterval(tick, 400); tick();

  /* --- Quellenhinweis (Pflicht: Bayern CC BY 4.0, OSM ODbL) --- */
  const at = document.createElement('div');
  at.textContent = 'Kartendaten: © Bayerische Vermessungsverwaltung (DGM1, LoD2, DOP20, CC BY 4.0) · © OpenStreetMap-Mitwirkende (ODbL)';
  at.style.cssText = 'position:fixed;left:50%;bottom:2px;transform:translateX(-50%);z-index:9999;font:10px sans-serif;color:#fff;opacity:.75;background:rgba(0,0,0,.35);padding:1px 6px;border-radius:3px;pointer-events:none;white-space:nowrap';
  document.body.appendChild(at);
}
