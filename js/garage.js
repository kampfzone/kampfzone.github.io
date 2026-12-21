'use strict';
/* ======================= Spedition: begehbare 3D-Garagen (nur bei dir sichtbar) =======================
   Halle mit Rolltoren (öffnen von selbst, wenn du davor stehst/fährst), Stellplätze für LKW, Büro mit Firmencomputer
   (P), Couch, Spinde, Kaffeemaschine, Deckenlichter. Wände/Tore mit Kollision. Ausbau = mehr Stellplätze (Halle wird breiter).
   Halle steht achsparallel (Kollisionskisten sind achsparallel), Tor zur Straße. Wird von company.js benutzt. */
(function () {
  const BAY = 5.6, DEPTH = 24, H = 7, OFFICE = 8, MAXBAYS = 6;
  const MAT = {
    wall: new THREE.MeshStandardMaterial({ color: 0xc9cdd2, roughness: 0.85 }),
    wallIn: new THREE.MeshStandardMaterial({ color: 0xe6e3dc, roughness: 0.9 }),
    floor: new THREE.MeshStandardMaterial({ color: 0x8d8f91, roughness: 0.95 }),
    line: new THREE.MeshBasicMaterial({ color: 0xf2d21b }),
    door: new THREE.MeshStandardMaterial({ color: 0xb9bec4, roughness: 0.5, metalness: 0.6 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.7 }),
    lamp: new THREE.MeshBasicMaterial({ color: 0xfff6dc }),
    wood: new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.8 }),
    couch: new THREE.MeshStandardMaterial({ color: 0x3f5f8a, roughness: 0.95 }),
    locker: new THREE.MeshStandardMaterial({ color: 0x6f8f9f, roughness: 0.5, metalness: 0.5 }),
    screen: new THREE.MeshBasicMaterial({ color: 0x37c8ff }),
    red: new THREE.MeshStandardMaterial({ color: 0xb02020, roughness: 0.5 }),
    plant: new THREE.MeshStandardMaterial({ color: 0x2f7a3c, roughness: 0.9 }),
  };
  /* Kollision: Kisten ins Raster von map.js ein-/austragen */
  function gAdd(b) {
    boxes.push(b);
    for (let ix = Math.floor(b.min.x / GRID); ix <= Math.floor(b.max.x / GRID); ix++)
      for (let iz = Math.floor(b.min.z / GRID); iz <= Math.floor(b.max.z / GRID); iz++) { const k = ix * 4096 + iz; let c = grid.get(k); if (!c) grid.set(k, c = []); c.push(b); }
  }
  function gDel(b) {
    const i = boxes.indexOf(b); if (i >= 0) boxes.splice(i, 1);
    for (let ix = Math.floor(b.min.x / GRID); ix <= Math.floor(b.max.x / GRID); ix++)
      for (let iz = Math.floor(b.min.z / GRID); iz <= Math.floor(b.max.z / GRID); iz++) { const c = grid.get(ix * 4096 + iz); if (c) { const j = c.indexOf(b); if (j >= 0) c.splice(j, 1); } }
  }
  const AX = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const snap = (x, z) => AX.reduce((b, a) => (a[0] * x + a[1] * z > b[0] * x + b[1] * z ? a : b));
  // Lage der Halle an einem Depot: Tor zur Straße, möglichst wenig Häuser/Bäume im Weg, möglichst eben (für die größte Ausbaustufe)
  const SITES = {};
  function siteFor(d) {
    if (SITES[d.id]) return SITES[d.id];
    const Wmax = MAXBAYS * BAY + OFFICE, sx = -d.dz, sz = d.dx;
    let best = null;
    for (const side of [1, -1]) {
      const U = snap(-sx * side, -sz * side);   // u zeigt von der Halle zur Straße (Torseite)
      const V = [-U[1], U[0]];
      for (const t of [0, 20, -20, 40, -40, 60, -60]) {
        const cx = d.x - U[0] * (DEPTH / 2 + 7) + d.dx * t, cz = d.z - U[1] * (DEPTH / 2 + 7) + d.dz * t;
        const hw = (Math.abs(V[0]) * Wmax + Math.abs(U[0]) * DEPTH) / 2 + 1, hd = (Math.abs(V[1]) * Wmax + Math.abs(U[1]) * DEPTH) / 2 + 1;
        let lo = 1e9, hi = -1e9;
        for (let a = -hw; a <= hw; a += 4) for (let b = -hd; b <= hd; b += 4) { const y = groundH(cx + a, cz + b, 500); lo = Math.min(lo, y); hi = Math.max(hi, y); }
        let ov = 0;
        for (const b of nearBoxes(cx, cz, Math.max(hw, hd) + 2)) {
          if (b.max.y < lo + 0.4 || b.min.y > hi + H) continue;
          const ox = Math.min(b.max.x, cx + hw) - Math.max(b.min.x, cx - hw), oz = Math.min(b.max.z, cz + hd) - Math.max(b.min.z, cz - hd);
          if (ox > 0 && oz > 0) ov += ox * oz;
        }
        const onRoad = window.veitsDrive ? 0 : 0;
        const score = ov + (hi - lo) * 40 + Math.abs(t) * 0.5 + onRoad;
        if (!best || score < best.score) best = { score, cx, cz, U, V, lo, hi };
      }
    }
    return SITES[d.id] = best;
  }

  const G = {};   // id → { group, cols: [], doors: [], bays: [], pc, ... }
  let PARKED = [];
  function clear(id) {
    const g = G[id]; if (!g) return;
    scene.remove(g.group); g.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    for (const b of g.cols) gDel(b); for (const dr of g.doors) if (dr.colOn) gDel(dr.col);
    if (g.ramp) { const i = RAMPS.indexOf(g.ramp); if (i >= 0) RAMPS.splice(i, 1); }
    if (g.rampMesh) { scene.remove(g.rampMesh); g.rampMesh.geometry.dispose(); }
    delete G[id];
  }
  const signTex = (name, color) => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 160; const g = c.getContext('2d');
    g.fillStyle = color; g.fillRect(0, 0, 1024, 160); g.fillStyle = '#fff'; g.font = 'bold 96px Arial'; g.textAlign = 'center'; g.fillText(String(name).toUpperCase().slice(0, 20), 512, 115);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
  };
  function build(id, d, level, CO) {
    clear(id);
    const S = siteFor(d), bays = Math.min(MAXBAYS, level * 2), W = bays * BAY + OFFICE;
    const { U, V, cx, cz } = S, y0 = S.lo - 0.6, yTop = S.hi + H;
    // lokale (u, v) → Welt; Halle: u ∈ [-D/2, D/2] (Tor bei +D/2), v ∈ [-W/2, W/2] (Büro bei +v)
    const W2 = (u, v) => [cx + U[0] * u + V[0] * v, cz + U[1] * u + V[1] * v];
    const group = new THREE.Group(); scene.add(group);
    const cols = [];
    // achsparallele Kiste aus lokalem Rechteck (u0..u1, v0..v1), Höhe ya..yb
    const box = (u0, u1, v0, v1, ya, yb, mat, col = true) => {
      const [ax, az] = W2(u0, v0), [bx, bz] = W2(u1, v1);
      const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), z0 = Math.min(az, bz), z1 = Math.max(az, bz);
      const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, yb - ya, z1 - z0), mat); m.position.set((x0 + x1) / 2, (ya + yb) / 2, (z0 + z1) / 2);
      m.castShadow = m.receiveShadow = true; group.add(m);
      if (col) { const b = { min: { x: x0, y: ya, z: z0 }, max: { x: x1, y: yb, z: z1 } }; gAdd(b); cols.push(b); }
      return m;
    };
    const D2 = DEPTH / 2, T = 0.3, F = S.hi + 0.3, gy = () => F;   // F = ebener Hallenboden (Betonfundament über dem höchsten Geländepunkt)
    // Fundament + Auffahrt vor den Toren als Rampe (groundH kennt sie → Spieler, LKW und Auflieger stehen genau auf dem Boden)
    const RL = 4.5, Lc = typeof liftH === 'function' ? liftH(cx, cz) : 0, [rx, rz] = W2(D2 + T + RL, 0);
    const g0 = Math.max(0, groundH(rx, rz, S.hi + 1) - y0), nRamps = RAMPS.length, nKids = scene.children.length;
    addRamp(rx, rz, Math.atan2(-U[1], -U[0]), W + 2 * T + 0.2, [[0, g0], [RL, F - y0], [RL + DEPTH + 2 * T, F - y0]], MAT.floor, 3, y0 - Lc);
    const ramp = RAMPS.length > nRamps ? RAMPS[RAMPS.length - 1] : null, rampMesh = scene.children.length > nKids ? scene.children[scene.children.length - 1] : null;
    // Wände: hinten, links, rechts; vorne Pfeiler zwischen den Toren + Sturz über den Toren
    box(-D2 - T, -D2, -W / 2 - T, W / 2 + T, y0, yTop, MAT.wall);
    box(-D2, D2, -W / 2 - T, -W / 2, y0, yTop, MAT.wall);
    box(-D2, D2, W / 2, W / 2 + T, y0, yTop, MAT.wall);
    const doorW = BAY - 0.8, doorH = 5.2, doorY = F;
    const doors = [], bayList = [];
    for (let k = 0; k <= bays; k++) {   // Pfeiler
      const vEdge = -W / 2 + k * BAY;
      if (k < bays) box(D2, D2 + T, vEdge, vEdge + 0.4, y0, yTop, MAT.wall); else box(D2, D2 + T, vEdge, W / 2, y0, yTop, MAT.wall);   // rechts: Bürowand vorne
    }
    box(D2, D2 + T, -W / 2, -W / 2 + bays * BAY, doorY + doorH, yTop, MAT.wall);   // Sturz
    // Dach + Dachrand in Firmenfarbe
    const colMat = new THREE.MeshStandardMaterial({ color: CO.color, roughness: 0.5 });
    box(-D2 - T, D2 + T + 0.6, -W / 2 - T, W / 2 + T, yTop, yTop + 0.35, colMat, false);
    // Firmenschild über den Toren
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(W - 2, 26), 1.6), new THREE.MeshStandardMaterial({ map: signTex(CO.name, CO.color) }));
    { const [x, z] = W2(D2 + T + 0.02, -W / 2 + bays * BAY / 2); sg.position.set(x, doorY + doorH + 0.9, z); sg.rotation.y = Math.atan2(U[0], U[1]); group.add(sg); }
    // Boden (folgt dem Gelände), gelbe Stellplatz-Linien, Deckenlichter
    for (let k = 0; k <= bays; k++) { const v = -W / 2 + k * BAY; box(-D2 + 2, D2 - 1, v - 0.06, v + 0.06, gy(0, v) + 0.06, gy(0, v) + 0.08, MAT.line, false); }
    for (let k = 0; k < bays; k++) for (const u of [-6, 4]) box(u - 1.2, u + 1.2, -W / 2 + k * BAY + BAY / 2 - 0.25, -W / 2 + k * BAY + BAY / 2 + 0.25, yTop - 0.12, yTop - 0.02, MAT.lamp, false);
    // Rolltore (je Stellplatz eins)
    for (let k = 0; k < bays; k++) {
      const v0 = -W / 2 + k * BAY + 0.4, v1 = v0 + doorW, m = box(D2 + 0.02, D2 + 0.2, v0, v1, doorY, doorY + doorH, MAT.door, false);
      for (let r = 0; r < 6; r++) { const s = box(D2 + 0.2, D2 + 0.24, v0, v1, doorY + 0.4 + r * 0.85, doorY + 0.45 + r * 0.85, MAT.dark, false); group.remove(s); m.add(s); s.position.sub(m.position); }
      const [x0, z0] = W2(D2 + 0.02, v0), [x1, z1] = W2(D2 + 0.2, v1);
      const col = { min: { x: Math.min(x0, x1), y: y0, z: Math.min(z0, z1) }, max: { x: Math.max(x0, x1), y: doorY + doorH, z: Math.max(z0, z1) } };
      gAdd(col);
      const [fx, fz] = W2(D2, (v0 + v1) / 2);
      doors.push({ m, y: m.position.y, open: 0, col, colOn: true, fx, fz });
      const [bx, bz] = W2(D2 - 7.5, (v0 + v1) / 2);
      bayList.push({ x: bx, z: bz, yaw: Math.atan2(-U[1], U[0]) });   // LKW schaut zum Tor
    }
    // Büro (hinten rechts): Trennwände mit Türöffnung, Möbel
    const ov0 = W / 2 - OFFICE, ou1 = -D2 + 9;
    box(-D2, -D2 + 4, ov0 - 0.15, ov0 + 0.15, y0, S.hi + 3.2, MAT.wallIn); box(-D2 + 5.4, ou1, ov0 - 0.15, ov0 + 0.15, y0, S.hi + 3.2, MAT.wallIn);   // Tür bei u -8…-6.6
    box(ou1 - 0.15, ou1 + 0.15, ov0, W / 2, y0, S.hi + 3.2, MAT.wallIn);
    box(-D2, ou1, ov0, W / 2, S.hi + 3.2, S.hi + 3.35, MAT.wallIn, false);   // Bürodecke
    box(-D2 + 3, -D2 + 4.2, W / 2 - 2.5, W / 2 - 2.4, S.hi + 3.0, S.hi + 3.15, MAT.lamp, false);
    const fy = (u, v) => gy(u, v);
    // Schreibtisch + Computer
    const du = -D2 + 2.2, dv = W / 2 - 2.6, dy = fy(du, dv);
    box(du - 0.5, du + 0.5, dv - 1.1, dv + 1.1, dy, dy + 0.78, MAT.wood);
    box(du - 0.45, du - 0.35, dv - 0.45, dv + 0.45, dy + 0.8, dy + 1.35, MAT.dark, false);
    box(du - 0.33, du - 0.32, dv - 0.4, dv + 0.4, dy + 0.85, dy + 1.3, MAT.screen, false);
    box(du + 0.7, du + 1.2, dv - 0.3, dv + 0.3, dy, dy + 0.5, MAT.dark, false);   // Stuhl
    const [pcx, pcz] = W2(du + 1.0, dv);
    // Couch + Tischchen, Spinde, Kaffeemaschine, Pflanze
    const cu = ou1 - 1.0, cv = ov0 + 3.5, cy = fy(cu, cv);
    box(cu - 0.45, cu + 0.45, cv - 1.4, cv + 1.4, cy, cy + 0.45, MAT.couch); box(cu + 0.3, cu + 0.55, cv - 1.4, cv + 1.4, cy, cy + 0.95, MAT.couch, false);
    box(cu - 1.6, cu - 0.9, cv - 0.6, cv + 0.6, cy, cy + 0.42, MAT.wood, false);
    for (let k = 0; k < 4; k++) box(-D2 + 0.05, -D2 + 0.55, ov0 + 0.4 + k * 0.62, ov0 + 0.98 + k * 0.62, fy(-D2 + 0.3, ov0 + 1), fy(-D2 + 0.3, ov0 + 1) + 1.9, MAT.locker);
    { const ku = ou1 - 0.4, kv = W / 2 - 0.5, ky = fy(ku, kv); box(ku - 0.3, ku + 0.3, kv - 0.4, kv, ky, ky + 0.9, MAT.wood); box(ku - 0.18, ku + 0.12, kv - 0.32, kv - 0.08, ky + 0.9, ky + 1.35, MAT.red, false); }
    { const pu = -D2 + 0.6, pv = W / 2 - 0.6, py = fy(pu, pv); box(pu - 0.2, pu + 0.2, pv - 0.2, pv + 0.2, py, py + 0.4, MAT.dark, false); box(pu - 0.35, pu + 0.35, pv - 0.35, pv + 0.35, py + 0.4, py + 1.2, MAT.plant, false); }
    // Werkbank + Reifenstapel an der Rückwand der Halle
    { const wv = -W / 2 + 1.5, wy = fy(-D2 + 0.8, wv); box(-D2 + 0.2, -D2 + 1.2, wv - 1, wv + 1, wy, wy + 0.9, MAT.wood); }
    const [ex, ez] = W2(D2 + 3, -W / 2 + bays * BAY / 2);
    return G[id] = { id, ramp, rampMesh, group, cols, doors, bays: bayList, pc: { x: pcx, z: pcz }, entry: { x: ex, z: ez }, site: S };
  }
  // Tore öffnen sich, wenn du (oder dein LKW) davor bist; zu = Kollision
  function tick(dt) {
    const p = (typeof ride !== 'undefined' && ride.v >= 0) ? ride.pos : me.pos;
    for (const id in G) for (const dr of G[id].doors) {
      const near = Math.hypot(p.x - dr.fx, p.z - dr.fz) < 13;
      const o = Math.max(0, Math.min(1, dr.open + (near ? 1 : -1) * Math.min(dt, 0.1) * 1.4));
      if (o !== dr.open) { dr.open = o; dr.m.position.y = dr.y + o * 4.9; dr.m.scale.y = 1 - o * 0.85; }
      const shut = o < 0.9;
      if (shut && !dr.colOn) { gAdd(dr.col); dr.colOn = true; } else if (!shut && dr.colOn) { gDel(dr.col); dr.colOn = false; }
    }
  }
  // eigene LKW in die Stellplätze stellen (nur die freien) + Deko-LKW für weitere eigene LKW
  function parkTrucks(id, CO, isTruckV) {
    for (const m of PARKED) scene.remove(m.root); PARKED = [];
    const g = G[id]; if (!g) return;
    // so viele echte (fahrbare) LKW wie eigene LKW ohne Fahrer (mind. 2), höchstens so viele wie Stellplätze
    const want = Math.min(g.bays.length, Math.max(2, CO.trucks - CO.drivers.length));
    let k = 0;
    for (const v of vehicles) {
      if (!isTruckV(v) || v.d || v.wreck || v.i === ride.v || k >= want) continue;
      const b = g.bays[k++]; v.x = b.x; v.z = b.z; v.yaw = b.yaw; v.y = groundH(b.x, b.z, v.y + 5) + 0.3; v.mesh.root.userData.still = 0;
    }
    const extra = Math.max(0, want - k);   // nur falls nicht genug echte LKW frei sind
    for (let e = 0; e < extra; e++) {
      const b = g.bays[k + e], m = makeTruck(3 + e);
      if (m.paint) m.paint.color.set(CO.color);
      m.root.position.set(b.x, groundH(b.x, b.z, 999) + 0.02, b.z); m.root.rotation.y = b.yaw; PARKED.push(m);
    }
  }
  window.KZ_GARAGE = { build, clear, tick, parkTrucks, G, siteFor };
})();
