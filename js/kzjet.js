/* ======================= Kampfzone-Jet (Modell aus Blender: assets/kzjet.glb, Jet-Typ jt: 4) =======================
   Wird einmal geladen und für jeden Jet geklont. Bis das Modell da ist, bleibt die Gruppe leer (unsichtbar).
   Blender: Nase +x, oben +z  →  glTF/Three: Nase +x, oben +y. Länge ~11,6 m → mal 1,5 (~17 m wie die anderen Jets). */
const KZJET = { S: 1.5, Y: 1.33 * 1.5, src: null, wait: [] };
function kzJetLoad() {
  if (KZJET.src || KZJET.loading || !THREE.GLTFLoader) return;
  KZJET.loading = true;
  new THREE.GLTFLoader().load('assets/kzjet.glb', g => {
    KZJET.src = g.scene;
    g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material) o.material.side = THREE.DoubleSide; } });
    for (const f of KZJET.wait) f();
    KZJET.wait = [];
  });
}
// Veitsbronn: zwei Kampfzone-Jets auf dem Flugplatz Seckendorf (hinter den Propellerflugzeugen an der Ostschwelle, Nase Richtung Piste)
if (MAP_ID === 'veitsbronn' && window.VEITS) {
  const A = [-1452, 3733], B = [-2078, 3772], L = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L, nx = -uz, nz = ux, head = Math.atan2(-uz, ux);
  const gh = (x, z) => (window.krepH ? krepH(x, z) : 0) + (typeof liftH === 'function' ? liftH(x, z) : 0);
  // Wunsch 2026-12-23: statt der neuen Kampfzone-Jets (jt 4) die Jets aus den anderen Welten (Falke, Adler, Milan, Schatten)
  [[-30, 0], [-10, 1], [10, 2], [30, 3]].forEach(([q, jt]) => {
    const x = A[0] + ux * 85 + nx * q, z = A[1] + uz * 85 + nz * q;
    MAP_VEHICLES.push({ x, z, y: gh(x, z) + 0.3, yaw: head, kind: 'plane', ctype: 'jet', jt });
  });
}
function makeKzJet(i) {
  const root = new THREE.Group(); root.rotation.order = 'YXZ';
  const body = new THREE.Group(); body.scale.setScalar(KZJET.S); body.position.y = KZJET.Y; root.add(body);
  const put = () => body.add(KZJET.src.clone(true));
  if (KZJET.src) put(); else { KZJET.wait.push(put); kzJetLoad(); }
  // Nachbrenner hinter den beiden Düsen
  const burner = new THREE.Group(); burner.position.set(-5.6 * KZJET.S, KZJET.Y - 0.02, 0);
  for (const z of [0.255, -0.255]) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.3, 3, 14, 1, true), JET_FLAME); f.rotation.z = Math.PI / 2; f.position.set(-1.5, 0, z); f.userData.noShadow = true; burner.add(f);
    const fi = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.6, 12, 1, true), JET_FLAME_IN); fi.rotation.z = Math.PI / 2; fi.position.set(-0.8, 0, z); fi.userData.noShadow = true; burner.add(fi);
  }
  burner.scale.set(0.2, 1, 1); root.add(burner);
  scene.add(root);
  const dummy = new THREE.Group();
  return { root, spinners: [], fronts: [], prop: dummy, burner, steer: dummy, stand: dummy, wf: dummy, wr: dummy, plane: true, jet: true, jetType: 'Kampfzone-Jet' };
}
