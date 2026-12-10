'use strict';
/* ======================= Spielfiguren: 3D-Soldat =======================
   Modell: "Soldier Full Tactical Gear" von DanlyVostok (Sketchfab), Lizenz CC-BY-4.0
   https://sketchfab.com/3d-models/soldier-full-tactical-gear-850593a8c7114c188395ba1849a66eb9
   (für den Browser verkleinert: Texturen 512 px, ohne Zusatz-Texturen).
   Die alte Figur aus Grundformen bleibt als unsichtbare Trefferzone erhalten (Treffer/Kopfschüsse wie vorher)
   und rechnet weiter die Bewegung (Beine, Ducken, Rückstoß, Umfallen). Das Modell übernimmt diese Gelenkwinkel
   auf seine Knochen; die Arme greifen per IK an Griff und Handschutz der Waffe.
   Weiter weg als LOD_DIST und auf Fahrzeugen wird die alte Figur gezeigt. */
(function () {
  if (!THREE.GLTFLoader) return;
  const LOD_DIST = 30;
  const INVIS = new THREE.MeshBasicMaterial({ visible: false });
  let SRC = null, SCALE = 1, OFFY = 0;
  const pending = [];
  let kart = false; try { const c = JSON.parse(localStorage.getItem('kz_gfxc') || '{}').char; kart = c === 'simple' || (c !== 'glb' && localStorage.getItem('kz_gfx2') === 'kartoffel'); } catch (e) {}
  if (!kart) new THREE.GLTFLoader().load('assets/chars/soldier.glb', g => {   // „Kartoffel“: Modell gar nicht erst laden
    SRC = g.scene;
    // Grundhaltung aus der Datei (Idle-Pose) einmal anwenden
    if (g.animations[0]) { const mx = new THREE.AnimationMixer(SRC); mx.clipAction(g.animations[0]).play(); mx.update(0); }
    SRC.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false; } });
    SRC.updateMatrixWorld(true);
    // Größe über die Knochen bestimmen (die Mesh-Box ist bei Skin-Modellen unbrauchbar): Kopf-Knochen ≈ 1,6 m
    let hb = null; SRC.traverse(o => { if (!hb && /^CC_Base_Head(_\d+)?$/.test(o.name)) hb = o; });
    const hv = new THREE.Vector3(); if (hb) hb.getWorldPosition(hv);
    SCALE = hv.y > 0.5 ? 1.6 / hv.y : 1; OFFY = 0;
    for (const a of pending.splice(0)) attach(a);
  }, undefined, e => console.warn('soldier.glb', e));

  const cloneSkinned = src => (THREE.SkeletonUtils && THREE.SkeletonUtils.clone) ? THREE.SkeletonUtils.clone(src) : src.clone(true);
  const BONES = { hip: 'Hip', waist: 'Waist', sp1: 'Spine01', sp2: 'Spine02', neck: 'NeckTwist01', head: 'Head',
    thL: 'L_Thigh', thR: 'R_Thigh', caL: 'L_Calf', caR: 'R_Calf',
    uaL: 'L_Upperarm', uaR: 'R_Upperarm', faL: 'L_Forearm', faR: 'R_Forearm', hdL: 'L_Hand', hdR: 'R_Hand' };
  const teamMats = {};

  function attach(a) {
    if (a.model || !SRC) return;
    const m = cloneSkinned(SRC);
    m.scale.setScalar(SCALE); m.position.y = OFFY; m.rotation.y = Math.PI;   // Modell schaut nach +z, Figur nach −z
    const root = new THREE.Group(); root.add(m);
    // Teamfarbe: Jacke/Hose leicht einfärben (pro Teamfarbe ein gemeinsames Material)
    const col = a.teamCol;
    if (col !== undefined) m.traverse(o => {
      if (o.isMesh && o.material && /Kitel|Pants|Helmet/.test(o.material.name)) {
        const k = o.material.name + col;
        if (!teamMats[k]) { teamMats[k] = o.material.clone(); teamMats[k].color.lerp(new THREE.Color(col), /Helmet/.test(k) ? 0.25 : 0.4); }
        o.material = teamMats[k];
      }
    });
    a.g.add(root); a.model = root; a.mdl = m;
    a.b = {};
    m.traverse(o => { if (!o.isBone) return; for (const k in BONES) if (!a.b[k] && new RegExp('^CC_Base_' + BONES[k] + '(_\\d+)?$').test(o.name)) a.b[k] = o; });
    a.rest = {}; for (const k in a.b) a.rest[k] = a.b[k].quaternion.clone();
    for (const part of [a.upper, a.hipL, a.hipR]) if (part) part.traverse(o => { if (o.isMesh && !isUnder(o, a.gunHolder)) { o.userData.oldMat = o.material; o.material = INVIS; } });
    a.oldHidden = true;
  }
  const isUnder = (o, p) => { for (let q = o; q; q = q.parent) if (q === p) return true; return false; };
  function showOld(a, on) {
    if (a.oldHidden === !on) return;
    for (const part of [a.upper, a.hipL, a.hipR]) if (part) part.traverse(o => { if (o.isMesh && o.userData.oldMat) o.material = on ? o.userData.oldMat : INVIS; });
    a.oldHidden = !on;
  }

  // ---- Knochen drehen: um eine Welt-Achse (z. B. die Seitenachse der Figur) ----
  const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _ax = new THREE.Vector3();
  function rotW(bone, axis, ang) {
    if (!bone || !ang) return;
    bone.parent.getWorldQuaternion(_pq);
    _ax.copy(axis).applyQuaternion(_pq.invert()).normalize();
    bone.quaternion.premultiply(_q.setFromAxisAngle(_ax, ang));
  }
  // ---- Zwei-Knochen-IK: Oberarm/Unterarm so drehen, dass das Handgelenk am Ziel ist ----
  const A = new THREE.Vector3(), Bv = new THREE.Vector3(), C = new THREE.Vector3(), E = new THREE.Vector3(), D = new THREE.Vector3(), P = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  function aimBone(bone, from, to, tgt) {   // Knochen so drehen, dass (to−from) nach (tgt−from) zeigt
    v1.subVectors(to, from).normalize(); v2.subVectors(tgt, from).normalize();
    _q.setFromUnitVectors(v1, v2);
    bone.parent.getWorldQuaternion(_pq); const inv = _pq.clone().invert();
    // Welt-Drehung in Eltern-Raum: q_local = inv * q * pq
    const ql = inv.multiply(_q).multiply(_pq);
    bone.quaternion.premultiply(ql);
  }
  function ik(up, lo, hd, target, pole) {
    if (!up || !lo || !hd) return;
    up.getWorldPosition(A); lo.getWorldPosition(Bv); hd.getWorldPosition(C);
    const l1 = A.distanceTo(Bv), l2 = Bv.distanceTo(C);
    D.subVectors(target, A); let d = D.length(); if (d < 1e-4) return;
    d = Math.min(d, (l1 + l2) * 0.999); D.normalize();
    const cosA = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
    P.copy(pole).addScaledVector(D, -pole.dot(D)).normalize();
    E.copy(A).addScaledVector(D, l1 * cosA).addScaledVector(P, l1 * Math.sqrt(1 - cosA * cosA));
    aimBone(up, A, Bv, E);
    lo.getWorldPosition(Bv); hd.getWorldPosition(C);
    aimBone(lo, Bv, C, target);
  }

  const GRIPS = {};
  const gripOf = w => GRIPS[w] || (GRIPS[w] = (() => { const i = makeGun(w); return { g: i.grip, f: i.foreNear }; })());
  const GO = [0.11, -0.04, -0.2];
  const right = new THREE.Vector3(), upV = new THREE.Vector3(), fwd = new THREE.Vector3(), tR = new THREE.Vector3(), tL = new THREE.Vector3(), pole = new THREE.Vector3(), _gq = new THREE.Quaternion();

  function pose(a) {
    const b = a.b;
    for (const k in a.rest) b[k].quaternion.copy(a.rest[k]);
    a.model.position.set(0, a.hipL.position.y - 0.92 + (a.upper.position.y > 0 ? a.upper.position.y * 0.6 : 0), 0);
    a.g.getWorldQuaternion(_gq);
    right.set(1, 0, 0).applyQuaternion(_gq); upV.set(0, 1, 0).applyQuaternion(_gq); fwd.set(0, 0, -1).applyQuaternion(_gq);
    // Beine: Winkel der (unsichtbaren) alten Figur übernehmen
    rotW(b.thL, right, a.hipL.rotation.x); rotW(b.thR, right, a.hipR.rotation.x);
    if (a.knees) { rotW(b.caL, right, a.knees[0].rotation.x); rotW(b.caR, right, a.knees[1].rotation.x); }
    // Oberkörper: Vorbeugen + Blick nach oben/unten
    const riding = (a.flags & 8) > 0, rideAim = riding && (a.flags & 16) > 0;
    if (riding) rotW(b.thL, fwd, -a.hipL.rotation.z);   // im Stand: linker Fuß zur Seite auf den Boden
    // Oberkörper: Drehung in Zielrichtung (auf dem Moped), Vorbeugen, Blick nach oben/unten
    rotW(b.waist, upV, a.upper.rotation.y);
    const lean = a.upper.rotation.x, pitch = riding && !rideAim ? 0 : a.pivot.rotation.x;
    rotW(b.waist, right, lean * 0.6); rotW(b.sp1, right, lean * 0.4 + pitch * 0.25);
    rotW(b.sp2, right, pitch * 0.25); rotW(b.head, right, riding && !rideAim ? -lean * 0.8 : pitch * 0.3);
    if (riding && !rideAim) {   // Hände an die Lenkergriffe (lenken mit)
      tR.set(0.3, 1.38, -0.62); a.rideArms.localToWorld(tR);
      tL.set(-0.3, 1.38, -0.62); a.rideArms.localToWorld(tL);
      pole.copy(right).multiplyScalar(0.7).addScaledVector(upV, -0.6); ik(b.uaR, b.faR, b.hdR, tR, pole);
      pole.copy(right).multiplyScalar(-0.7).addScaledVector(upV, -0.6); ik(b.uaL, b.faL, b.hdL, tL, pole);
      return;
    }
    // Arme an die Waffe (die echte Waffe hängt weiter am Ziel-Gelenk der alten Figur)
    const gp = gripOf(a.gunW >= 0 ? a.gunW : 0);
    tR.set(gp.g[0] + GO[0] + 0.01, gp.g[1] + GO[1] - 0.02, gp.g[2] + GO[2] + 0.07); a.pivot.localToWorld(tR);
    tL.set(gp.f[0] + GO[0] - 0.02, gp.f[1] + GO[1] - 0.06, gp.f[2] + GO[2] + 0.03); a.pivot.localToWorld(tL);
    pole.copy(right).multiplyScalar(0.6).addScaledVector(upV, -1); ik(b.uaR, b.faR, b.hdR, tR, pole);
    pole.copy(right).multiplyScalar(-0.3).addScaledVector(upV, -1).addScaledVector(fwd, 0.2); ik(b.uaL, b.faL, b.hdL, tL, pole);
    // Hände ungefähr in Laufrichtung der Waffe drehen
    if (b.hdR) rotW(b.hdR, fwd, 0);
  }

  // makeAvatar erweitern: Modell anhängen (sobald geladen)
  const _make = makeAvatar;
  makeAvatar = function (p) {
    const a = _make(p);
    a.teamCol = p.team !== undefined && p.team >= 0 ? TEAM_COLORS[p.team] : undefined;
    if (SRC) attach(a); else pending.push(a);
    return a;
  };
  const _upd = updateAvatars;
  updateAvatars = function (dt) {
    _upd(dt);
    for (const id in avatars) {
      const a = avatars[id], p = world.players[id]; if (!a.model || !p) continue;
      const far = window.KZ_SIMPLECHAR ||a.g.position.distanceTo(me.pos) > LOD_DIST;   // „Kartoffel“: immer die einfache Figur
      a.model.visible = !far; showOld(a, far);
      if (!far && a.g.visible && !window.CHAR_NOPOSE) pose(a);
    }
    // eigene Figur auf dem Moped (aus vehicles.js)
    if (typeof myRider !== 'undefined' && myRider && myRider.model && myRider.g.visible) pose(myRider);
  };

  /* ======================= Schulter-Ansicht (wie GTA) – Taste H schaltet um ======================= */
  let tp = false; try { tp = localStorage.getItem('kz_tp') === '1'; } catch (e) {}
  let selfAv = null, camD = 0;
  document.addEventListener('keydown', e => {
    if (e.code !== 'KeyH' || e.repeat || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) return;
    tp = !tp; try { localStorage.setItem('kz_tp', tp ? '1' : '0'); } catch (er) {}
    if (typeof showMsg === 'function') showMsg(tp ? 'Schulter-Ansicht an (H = aus)' : 'Ego-Ansicht (H = Schulter-Ansicht)');
  });
  const _cb = new THREE.Vector3(), _cr = new THREE.Vector3(), _ct = new THREE.Vector3();
  window.tpCam = function (dt) {
    const riding = typeof ride !== 'undefined' && ride.v >= 0;
    const on = tp && me.alive && !riding && !me.scoped;
    camD += ((on ? 1 : 0) - camD) * Math.min(1, dt * 10);
    if (camD < 0.02) { window.tpOn = false; if (selfAv) selfAv.g.visible = false; return; }
    if (!selfAv) {
      const mp = world.players[myId] || {};
      selfAv = makeAvatar({ id: '__self', name: '', color: mp.color || '#ffcc33', team: mp.team, w: me.weapon });
      selfAv.label.visible = false; selfAv.parts.forEach(o => o.userData = {});
    }
    const a = selfAv;
    a.g.visible = camD > 0.4;
    a.g.position.set(me.pos.x, me.camY !== undefined ? me.camY : me.pos.y, me.pos.z);
    a.g.rotation.y = me.yaw; a.pivot.rotation.x = me.pitch;
    a.flags = (me.crouch ? 1 : 0) | (me.sneak ? 2 : 0);
    a.kick = Math.max(a.kick || 0, me.kick || 0);
    setAvatarGun(a, me.weapon);
    a.parts.forEach(o => o.userData = {});
    animateAvatar(a, dt);
    if (a.model && a.g.visible) { a.model.visible = true; showOld(a, false); pose(a); }
    window.tpOn = camD > 0.4; if (window.tpOn && typeof viewGun !== 'undefined') viewGun.visible = false;
    // Kamera hinter die rechte Schulter, nicht durch Wände
    const head = _ct.set(me.pos.x, (me.camY || me.pos.y) + (me.eyeH || 1.6) + 0.15, me.pos.z);
    _cb.set(Math.sin(me.yaw) * Math.cos(me.pitch), -Math.sin(me.pitch), Math.cos(me.yaw) * Math.cos(me.pitch));
    _cr.set(Math.cos(me.yaw), 0, -Math.sin(me.yaw));
    head.addScaledVector(_cr, 0.75 * camD);
    let dist = 2.6;
    if (typeof rayMap === 'function') { const hit = rayMap(head, _cb, dist + 0.3); if (hit) dist = Math.max(0.3, hit.dist - 0.3); }
    camera.position.lerp(_ct.addScaledVector(_cb, dist * camD), camD);
  };
  window.charModelInfo = () => { const a = Object.values(avatars).find(x => x.model); return a && { bones: Object.keys(a.b), scale: SCALE, offy: OFFY }; };
})();
