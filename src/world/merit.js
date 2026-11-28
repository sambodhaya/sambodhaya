import * as THREE from "three";
import { smooth, basisQuat } from "./math.js";

// Making merit (ทำบุญ): incense, candles and a lotus; gold leaf.
// Two offerings, posed on the boy's skeleton like the wai. Before a Buddha image they are made kneeling, as in
// Thailand, with the kraap's kneeling and bows (below):
// • kneeling at the low incense table before a shrine he lights the two candles, lights three incense sticks from
//   them, holds the sticks and a lotus bud between his palms in the high wai, plants the incense in the sand and the
//   lotus in the vase, brings his hands to a wai at the chest, moves back on his knees and bows three times; the
//   candles and incense burn on (smoke rising) for a few minutes;
// • kneeling before the small bronze image he makes the high wai, presses a leaf of gold onto it, makes the high
//   wai again, moves back and bows three times; the gold stays where he pressed.
// (At the great Bodhi tree's platform the offering is a leaf on the tree: see "the silver and gold Bodhi leaves".
// The standing offering below, merit.t and poseMerit, is kept for offerings made standing.)
export function createMerit($w) {
  const { KRAAP_KEYS, S, add, altars, dogSkullTop, gildImage, groundAt, petDone, petStroke, scene } = $w;
  const MERIT = {
    offer: { place: { id: "offer", icon: "🪔", th: "บูชาพระด้วยธูปเทียนดอกไม้", en: "Offer incense, candles and a lotus", sub: ["คุกเข่า จุดเทียน จุดธูป ถวายดอกบัว แล้วกราบ 3 ครั้ง", "Kneel, light the candles and incense, offer a lotus, bow three times"] } },
    gild: { place: { id: "gild", icon: "✨", th: "ปิดทององค์พระ", en: "Apply gold leaf", sub: ["คุกเข่า ปิดทอง แล้วกราบ 3 ครั้ง", "Kneel, press on a leaf of gold, bow three times"] } },
  };
  const incenseMat = S(0x8c2f22, { roughness: 0.9 }), emberMat = new THREE.MeshBasicMaterial({ color: 0xff7a2a }), lotusMat = S(0xf2a3b8, { roughness: 0.7 }), stemMat = S(0x4f8f3f, { roughness: 0.8 });
  function incenseBundle() { // three sticks and a lotus bud, held together
    const g = new THREE.Group();
    [-0.025, 0, 0.025].forEach((dx, i) => { add(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 5), incenseMat, dx, 0.21, (i - 1) * 0.01, g, false); const e = add(new THREE.SphereGeometry(0.012, 6, 4), emberMat, dx, 0.42, (i - 1) * 0.01, g, false); e.visible = false; e.userData.ember = true; });
    add(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 5), stemMat, 0.05, 0.12, 0.02, g, false);
    if ($w.fold.ready) { $w.fold.ready = false; const f = $w.foldedLotus($w.FOLD_PETALS); f.position.set(0.05, 0.25, 0.02); f.userData.lotus = true; g.add(f); return g; } // the one he folded
    const bud = add(new THREE.SphereGeometry(0.05, 10, 8), lotusMat, 0.05, 0.31, 0.02, g, false); bud.scale.y = 1.7; bud.userData.lotus = true;
    return g;
  }
  function meritHere() {
    for (const a of altars) if ($w.fromPlayer(a.near) < 1.1) return { kind: "offer", near: a.near, far: a.far, faceYaw: a.faceYaw, altar: a };
    if (gildImage.near && $w.fromPlayer(gildImage.near) < 1.1) return { kind: "gild", near: gildImage.near, far: gildImage.far, faceYaw: gildImage.faceYaw };
    return null;
  }
  function startMerit(here) {
    if ($w.busyElsewhere()) return; // (the other child is in a ceremony)
    if (!here || $w.merit.t >= 0 || $w.kraap.t >= 0 || $w.alms.t >= 0 || $w.feed.t >= 0) return;
    if ($w.sit.on) { $w.sit.on = false; $w.sit.rise = 0; $w.sit.faceYaw = null; }
    if ($w.broom.held) $w.putBroomBack();
    startKneelingOffering(here);
  }
  // Kneeling offerings run on the kraap (its kneeling, wai and bows), with two more channels: the right hand reaching
  // to something (the candles, the urn, the image) and the incense held. Keyframes:
  // [time, kneel, chest wai, high wai, palms on the floor, bow, (tray, lift, place: Kathina only), moved back, reach]
  function kneelKeys(kind, here = {}) {
    const b = here.lean || 0; // leaning forward a little to reach something low (a sleeping cat)
    const kn = here.stand ? 0 : 1; // the big dog, sitting, is petted standing beside it; the cat, kneeling
    if (kind === "pet") return [ // petting the dog or the cat: kneel (or lean over), stroke for a while, stand
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0.3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [1.5, kn, 0, 0, 0, 0, 0, 0, 0, 0, 0], [2.0, kn, 0, 0, 0, b, 0, 0, 0, 0, 1],
      [6.4, kn, 0, 0, 0, b, 0, 0, 0, 0, 1], [6.9, kn, 0, 0, 0, 0, 0, 0, 0, 0, 0], [8.1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    ];
    const k = kind === "offer" ? [
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0.6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [2.0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],             // kneeling before the table
      [2.6, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1],             // lights the left candle
      [3.1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1],             // and the right
      [3.7, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1], [4.2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1],   // lights the incense at the candle
      [4.9, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0], [6.6, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0],   // incense and lotus held in the high wai
      [7.3, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1], [7.8, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1],   // planted in the urn
      [8.4, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0],             // hands to a wai at the chest
      [9.6, 1, 1, 0, 0, 0, 0, 0, 0, 1, 0],             // back on his knees, room to bow
    ] : [
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0.6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [2.0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0],             // kneeling before the image, a wai at the chest
      [2.6, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0], [3.2, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0],   // the high wai
      [3.9, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1], [4.7, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1],   // presses the gold leaf on
      [5.4, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0], [6.2, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0],   // the high wai again
      [6.8, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0],
      [8.0, 1, 1, 0, 0, 0, 0, 0, 0, 1, 0],             // back on his knees
    ];
    const shift = k[k.length - 1][0] - 2.0;
    KRAAP_KEYS.filter((q) => q[0] > 2.0).forEach((q) => k.push([q[0] + shift, ...q.slice(1), 0, 0, 0, 1, 0])); // the high wai, three bows, up
    return k;
  }
  const KNEEL_EVENTS = { offer: { candleL: 2.65, candleR: 3.15, embers: 4.0, plant: 7.6 }, gild: { leaf: 4.4 } };
  function startKneelingOffering(here) {
    $w.wai.t = -1;
    $w.kraap.kathin = null;
    const items = here.kind === "offer" ? incenseBundle() : null; if (items) { items.visible = false; scene.add(items); }
    $w.kraap.merit = { ...here, items, placed: false };
    $w.kraap.spot = here.near; $w.kraap.faceYaw = here.faceYaw;
    $w.kraap.floorY = groundAt(here.near.x, here.near.z);
    $w.kraap.keys = kneelKeys(here.kind, here); $w.kraap.dur = $w.kraap.keys[$w.kraap.keys.length - 1][0];
    $w.kraap.t = 0;
    if ($w.player.mixer) $w.playClip("idle", 0.4);
    $w.joinKraap();
  }
  // where the right hand reaches, by the time in the offering
  function kneelReach(t) {
    const m = $w.kraap.merit;
    if (m.kind === "pet") return petStroke(t);
    if (m.kind === "gild") return reachPoint("image");
    const a = m.altar, flame = (i) => a.candles[i].getWorldPosition(new THREE.Vector3());
    if (t < 2.9) return flame(0).add(new THREE.Vector3(0, 0.05, 0));
    if (t < 3.45) return flame(1).add(new THREE.Vector3(0, 0.05, 0));
    if (t < 4.6) return flame(1).add(new THREE.Vector3(0, -0.3, 0));   // the incense tips held in the flame
    return a.g.localToWorld(new THREE.Vector3(0, a.T + 0.3, -0.04));     // over the urn
  }
  function kneelStep(before, t) {
    const m = $w.kraap.merit; if (!m) return;
    const at = (x) => before < x && t >= x, E = KNEEL_EVENTS[m.kind];
    if (m.kind === "offer") {
      const a = m.altar;
      if (at(E.candleL)) a.candles[0].visible = true;
      if (at(E.candleR)) a.candles[1].visible = true;
      if (at(E.embers) && m.items) m.items.children.forEach((c) => { if (c.userData.ember) c.visible = true; }); // lit from the candle
      if (at(E.plant) && m.items) { // planted in the sand, the lotus into the vase
        m.placed = true; const g = m.items; a.g.attach(g);
        g.position.set((Math.random() - 0.5) * 0.12, a.T + 0.12, -0.04 + (Math.random() - 0.5) * 0.06); g.rotation.set((Math.random() - 0.5) * 0.12, 0, (Math.random() - 0.5) * 0.12);
        const bud = g.children.find((c) => c.userData.lotus); if (bud) bud.position.set(0.26 - g.position.x, 0.33 - 0.12, 0.1 - g.position.z); // into the vase
        a.sticks.push(g); if (a.sticks.length > 3) { const old = a.sticks.shift(); old.parent && old.parent.remove(old); }
        a.lit = 180;
      }
    }
    if (m.kind === "gild" && at(E.leaf)) gildLeaf();
  }
  function endKneelingOffering() { const m = $w.kraap.merit; if (m && m.items && !m.placed) scene.remove(m.items); if (m && m.kind === "pet") petDone(); else if (m) { $w.questEvent(m.kind); $w.questEvent("kraap"); /* (an offering before the image ends with the three bows) */ } $w.kraap.merit = null; }
  // the hand's target and turn for a reach (fingers forward and down, palm down), as in poseKraap
  function kneelHand(model, fwd, up, t, hand = "Right") {
    const shape = $w.handShape(model); if (!shape) return null;
    const onDog = $w.kraap.merit && $w.kraap.merit.kind === "pet" && $w.pet.who === "dog" && $w.dog.rig, tip = onDog ? 0.12 : 0.4; // (on the dog's head: the hand flat on it)
    const hs = shape[hand], Q = basisQuat(hs.finger, hs.palm, fwd.clone().addScaledVector(up, -tip).normalize(), up.clone().negate().addScaledVector(fwd, tip).normalize());
    const sc = model.getWorldScale(new THREE.Vector3()).y, along = hs.points.reduce((a, q) => a + q.clone().applyQuaternion(Q).dot(fwd), 0) / hs.points.length * sc;
    const target = kneelReach(t).addScaledVector(fwd, -along - 0.05);
    // stroking the dog: the reach point is on its skin, so the hand rests on it with its lowest part (palm and
    // fingertips), not with the wrist (which would put the fingers into its head)
    if (onDog && $w.dog.rig.skull) { // the hand comes down onto its head until it rests on it, wherever the skull is highest under the hand
      const head = $w.dog.rig.B.Head, skullW = $w.dog.rig.skull.map((p) => head.localToWorld(p.clone()));
      let lift = -Infinity;
      for (const q of hs.points) {
        const p = q.clone().applyQuaternion(Q).multiplyScalar(sc).add(target), top = dogSkullTop(p.x, p.z, skullW);
        if (top != null) lift = Math.max(lift, top + 0.006 - p.y);
      }
      if (lift > -Infinity) target.y += lift;
    }
    return { target, Q };
  }
  // envelopes for each offering: reach (to a point), wai (hands together), bow
  function meritState(t) {
    const k = $w.merit.kind, e = (a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));
    return { reach: 0, wai: e(0.8, 1.3, 3.6, 4.1), bow: e(1.6, 2.1, 3.0, 3.4) };
  }
  function reachPoint() { return gildImage.holder.parent.localToWorld(gildImage.chest.clone()); }
  function poseMerit(model, B) {
    const st = meritState($w.merit.t), w = Math.max(st.reach, st.wai);
    const rest = $w.restPose(model);
    const up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(Math.sin($w.player.yaw), 0, Math.cos($w.player.yaw)), side = new THREE.Vector3().crossVectors(up, fwd);
    if (B.Hips && B.LeftUpLeg && B.RightUpLeg && w > 0) { // square to what he faces (the idle stands turned)
      model.updateMatrixWorld(true);
      const hipLine = B.LeftUpLeg.getWorldPosition(new THREE.Vector3()).sub(B.RightUpLeg.getWorldPosition(new THREE.Vector3())).setY(0).normalize();
      $w.turnBone(B.Hips, $w._q2.slerpQuaternions($w._q1.identity(), new THREE.Quaternion().setFromUnitVectors(hipLine, side), w));
    }
    if (rest && w > 0) ["Spine", "Spine01", "Spine02", "neck", "Head"].forEach((n) => { if (B[n] && rest[n]) B[n].quaternion.slerp(rest[n], w); });
    model.updateMatrixWorld(true);
    if (st.wai > 0.001 || st.bow > 0.001) $w.poseWaiCore(model, B, st.wai, st.bow);
    if (st.reach > 0.001) {
      const shape = $w.handShape(model); if (shape) {
        const hs = shape.Right, Q = basisQuat(hs.finger, hs.palm, fwd.clone().addScaledVector(up, -0.4).normalize(), up.clone().negate().addScaledVector(fwd, 0.4).normalize());
        const along = hs.points.reduce((a, q) => a + q.clone().applyQuaternion(Q).dot(fwd), 0) / hs.points.length * model.getWorldScale(new THREE.Vector3()).y;
        const target = reachPoint(st.reachTo).addScaledVector(fwd, -along - 0.05);
        $w.armTo(B, "Right", target, Q, new THREE.Vector3().addScaledVector(up, -1).addScaledVector(side, -0.6), st.reach);
      }
    }
    // what he holds: between his palms in the wai, in his right hand as he reaches
    if ($w.merit.items && !$w.merit.placed) {
      const it = $w.merit.items; it.visible = $w.merit.t > 0.9;
      if (st.wai >= st.reach) { it.position.copy($w.wai.plane.point).addScaledVector(up, -0.06); it.rotation.set(0, $w.player.yaw, 0); }
      else { it.position.copy(B.RightHand.getWorldPosition(new THREE.Vector3())).addScaledVector(fwd, 0.06); it.rotation.set(0, $w.player.yaw, 0); }
    }
  }
  function meritStep(dt) {
    // the burning sticks go on whether or not he is making an offering (their smoke: see "the air in the two shrine halls")
    for (const a of altars) {
      if (a.lit > 0) { a.lit -= dt; if (a.lit <= 0) { a.candles.forEach((f) => { f.visible = false; }); a.sticks.forEach((g) => scene.remove(g)); a.sticks = []; } }
    }
    if ($w.merit.t < 0) return;
    const before = $w.merit.t; $w.merit.t += dt; const t = $w.merit.t;
    if (t < 0.8) { $w.player.x += ($w.merit.spot.x - $w.player.x) * Math.min(1, dt * 8); $w.player.z += ($w.merit.spot.z - $w.player.z) * Math.min(1, dt * 8); }
    let dy = $w.merit.faceYaw - $w.player.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); $w.player.yaw += dy * Math.min(1, dt * 8);
    const at = (x) => before < x && t >= x;
    if (t > $w.merit.dur) { if ($w.merit.items && !$w.merit.placed) scene.remove($w.merit.items); $w.merit.t = -1; $w.merit.kind = null; $w.merit.items = null; }
  }
  // a leaf of gold where his fingers pressed, lying on the image's surface
  const leafGeo = new THREE.PlaneGeometry(0.1, 0.1), leafMat = new THREE.MeshStandardMaterial({ color: 0xffd36a, metalness: 1, roughness: 0.25, emissive: 0x6a4a10, emissiveIntensity: 0.3, side: THREE.DoubleSide });
  function gildLeaf() {
    if (!gildImage.mesh) return;
    const base = new THREE.Vector3((Math.random() - 0.5) * 0.3, (Math.random() - 0.4) * 0.35, 0);
    for (let k = 0, put = 0; k < 10 && put < 3; k++) if (gildOne(base.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.08, 0)))) put++; // a few overlapping leaves
  }
  function gildOne(jitter) {
    const target = reachPoint("image"), from = target.clone().add(new THREE.Vector3(Math.sin(gildImage.faceYaw), 0, Math.cos(gildImage.faceYaw)).multiplyScalar(-0.8));
    const ray = new THREE.Raycaster(from.clone().add(jitter), target.clone().add(jitter).sub(from).normalize(), 0, 2);
    const hit = ray.intersectObject(gildImage.mesh, true)[0]; if (!hit) return false;
    const leaf = new THREE.Mesh(leafGeo, leafMat); leaf.position.copy(hit.point);
    const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : ray.ray.direction.clone().negate();
    leaf.lookAt(hit.point.clone().add(n)); leaf.position.addScaledVector(n, 0.004); leaf.rotation.z += Math.random();
    gildImage.holder.attach(leaf); gildImage.leaves.push(leaf);
    if (gildImage.leaves.length > 120) { const old = gildImage.leaves.shift(); old.parent && old.parent.remove(old); }
    return true;
  }

  return { MERIT, lotusMat, stemMat, meritHere, startMerit, startKneelingOffering, kneelStep, endKneelingOffering, kneelHand, poseMerit, meritStep };
}
