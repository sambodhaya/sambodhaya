import * as THREE from "three";
import { settings, tx, txo } from "./settings.js";
import { smooth, basisQuat } from "./math.js";
import { esc, toast } from "./ui.js";

// The tool rack (ที่เก็บอุปกรณ์).
// The broom and the watering can share one low teak rack by the plaza, facing the entrance road, each on its own
// gold-ringed place. While a child holds one, its ring glows and an arrow bobs above it, seen from across the
// courtyard, so it is plain where it goes back. Picking up and putting back are the same button at the rack.
export function createChores($w) {
  const { CONTENT, HIGH, MAT, S, add, colliders, groundAt, scene, waterPots } = $w;
  const RACK = { x: -7.2, z: 12.7 }, RACK_TOP = 0.08;
  const BROOM_AT = { x: RACK.x - 0.12, z: RACK.z - 0.6 }, CAN_AT = { x: RACK.x + 0.05, z: RACK.z + 0.62 };
  const rackMarks = {};
  {
    const g = new THREE.Group(); g.position.set(RACK.x, groundAt(RACK.x, RACK.z), RACK.z); scene.add(g);
    add(new THREE.BoxGeometry(1.0, RACK_TOP, 2.3), MAT.wood, 0, RACK_TOP / 2, 0, g);                              // the platform
    [-1.05, 1.05].forEach((z) => add(new THREE.BoxGeometry(0.09, 1.3, 0.09), MAT.wood, -0.42, 0.65, z, g));      // two posts at the back
    add(new THREE.BoxGeometry(0.07, 0.07, 2.2), MAT.wood, -0.42, 1.18, 0, g);                                     // the rail the broom leans on
    const gold = (r) => { const m = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.05, 40), new THREE.MeshBasicMaterial({ color: 0xd9a92b, transparent: true, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; return m; };
    [["broom", BROOM_AT, 0.32], ["can", CAN_AT, 0.32]].forEach(([id, at, r]) => {
      const ring = gold(r); ring.position.set(at.x - RACK.x, RACK_TOP + 0.005, at.z - RACK.z); g.add(ring);         // its place, always marked
      const glow = gold(r + 0.07); glow.material = glow.material.clone(); glow.material.color.set(0xffd64a); glow.position.copy(ring.position); glow.position.y += 0.004; glow.visible = false; g.add(glow);
      const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 16), new THREE.MeshBasicMaterial({ color: 0xffc83a })); arrow.rotation.x = Math.PI; arrow.visible = false; g.add(arrow);
      rackMarks[id] = { glow, arrow, x: ring.position.x, z: ring.position.z };
    });
    colliders.push({ x: RACK.x - 0.35, z: RACK.z - 0.6, r: 0.45 }, { x: RACK.x - 0.35, z: RACK.z + 0.6, r: 0.45 });
    $w.sign(txo(CONTENT.signs.tool_rack.title), txo(CONTENT.signs.tool_rack.sub), "🧹", RACK.x - 0.4, 2.75, RACK.z, 2.4);
  }
  // on picking a tool up: where it goes back
  function rackHint() { toast(`🧹 ${esc(tx("เสร็จแล้ววางคืนที่ชั้นเก็บอุปกรณ์ ตรงวงสีทอง", "When you're done, put it back on the tool rack, on its gold ring"))}`, 5); }
  // while a tool is held (by either child), its place glows and an arrow bobs above it
  function rackMark(id, held, t) {
    const m = rackMarks[id]; m.glow.visible = m.arrow.visible = held;
    if (!held) return;
    m.glow.material.opacity = 0.55 + 0.45 * Math.sin(t * 4);
    m.arrow.position.set(m.x, 1.55 + Math.sin(t * 3) * 0.12, m.z);
  }

  // ---- sweeping the courtyard (กวาดลานวัด) ----
  // A broom leans on the tool rack. Picking it up, the boy sweeps as he walks: fallen Bodhi leaves before the broom are
  // brushed away. Now and then a leaf falls from the tree.
  const BROOM_PLACE = { id: "broom", icon: "🧹", th: "กวาดลานวัด", en: "Sweep the courtyard", sub: ["หยิบไม้กวาด", "Pick up the broom"] };
  const BROOM_BACK = { id: "broom", icon: "🧹", th: "วางไม้กวาด", en: "Put the broom back", sub: ["พิงไว้ที่ชั้นเก็บอุปกรณ์", "Lean it on the tool rack, on its gold ring"] };
  {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.9, 8), MAT.wood); handle.position.y = 0.95 + 0.25; handle.castShadow = true;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.55, 10, 1, true), S(0xc9a560, { roughness: 1, side: THREE.DoubleSide })); head.position.y = 0.27; head.castShadow = true;
    const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 10), S(0xa03a2a)); tie.position.y = 0.52;
    $w.broom.obj.add(handle, head, tie); scene.add($w.broom.obj);
  }
  function putBroomBack() { $w.broom.held = false; }
  const fallenLeaves = [];
  const bodhiLeafGeo = new THREE.PlaneGeometry(0.22, 0.32), bodhiLeafMats = [0x7aa14a, 0xb7a240, 0x9c7a35].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, side: THREE.DoubleSide }));
  function dropLeaf(fromTree) {
    const a = Math.random() * Math.PI * 2, r = 7.8 + Math.random() * 7.5;
    const m = new THREE.Mesh(bodhiLeafGeo, bodhiLeafMats[Math.floor(Math.random() * 3)]);
    m.userData = { x: Math.cos(a) * r, z: Math.sin(a) * r, fall: fromTree ? 9 + Math.random() * 3 : 0, spin: Math.random() * 6, fade: -1 };
    m.position.set(m.userData.x, 0.02 + m.userData.fall, m.userData.z); m.rotation.set(-Math.PI / 2, 0, Math.random() * 6);
    scene.add(m); fallenLeaves.push(m);
  }
  for (let i = 0; i < (HIGH ? 34 : 16); i++) dropLeaf(false);
  let leafClock = 8;
  function broomStep(dt, moving) {
    // the broom: leaning at its stand, or in his hands, its head swinging over the ground as he sweeps
    rackMark("broom", $w.broom.held, performance.now() / 1000);
    if (!$w.broom.held) { $w.broom.obj.position.set(BROOM_AT.x, groundAt(RACK.x, RACK.z) + RACK_TOP, BROOM_AT.z); $w.broom.obj.rotation.set(0, 0, 0.22); } // leaning back on the rail
    else {
      const stroke = Math.floor($w.broom.phase / Math.PI); $w.broom.phase += dt * (moving ? 5 : 1.4);
      const fwd = new THREE.Vector3(Math.sin($w.player.yaw), 0, Math.cos($w.player.yaw)), right = new THREE.Vector3(-fwd.z, 0, fwd.x);
      const head = new THREE.Vector3($w.player.x, $w.player.y, $w.player.z).addScaledVector(fwd, 1.05).addScaledVector(right, 0.12 + Math.sin($w.broom.phase) * 0.35);
      const top = new THREE.Vector3($w.player.x, $w.player.y + 1.75, $w.player.z).addScaledVector(fwd, 0.25).addScaledVector(right, 0.25);
      const dir = top.clone().sub(head).normalize();
      $w.broom.obj.position.copy(head); $w.broom.obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      $w.broom.grips = [head.clone().addScaledVector(dir, 1.0), head.clone().addScaledVector(dir, 1.45)];
      if (Math.floor($w.broom.phase / Math.PI) !== stroke) $w.sound.sweep(head.x, head.y, head.z); // each stroke, a swish
      // leaves before the broom are brushed away
      for (const l of fallenLeaves) { const u = l.userData; if (u.fall > 0 || u.fade >= 0) continue; if (Math.hypot(u.x - head.x, u.z - head.z) < 0.75) { if (++$w.broom.swept === 12) $w.stamp("sweep"); u.fade = 0; u.vx = fwd.x * 1.2 + right.x * Math.sin($w.broom.phase); u.vz = fwd.z * 1.2 + right.z * Math.sin($w.broom.phase); } }
    }
    // falling and swept leaves
    if (!settings.calmMotion) leafClock -= dt; if (leafClock <= 0) { leafClock = 10 + Math.random() * 14; if (fallenLeaves.length < (HIGH ? 60 : 30)) dropLeaf(true); }
    for (let i = fallenLeaves.length - 1; i >= 0; i--) {
      const l = fallenLeaves[i], u = l.userData;
      if (u.fall > 0) { u.fall = Math.max(0, u.fall - dt * 1.4); u.spin += dt * 3; l.position.set(u.x + Math.sin(u.spin) * 0.4, 0.02 + u.fall, u.z + Math.cos(u.spin * 0.7) * 0.3); l.rotation.set(-Math.PI / 2 + Math.sin(u.spin) * 0.6 * (u.fall > 0 ? 1 : 0), 0, u.spin); if (u.fall === 0) { u.x = l.position.x; u.z = l.position.z; } }
      else if (u.fade >= 0) { u.fade += dt; u.x += u.vx * dt; u.z += u.vz * dt; l.position.set(u.x, 0.02 + Math.sin(u.fade * 6) * 0.06, u.z); l.scale.setScalar(Math.max(0.01, 1 - u.fade / 1.2)); if (u.fade > 1.2) { scene.remove(l); fallenLeaves.splice(i, 1); } }
    }
  }
  function poseBroom(model, B) {
    if (!$w.broom.held || !$w.broom.grips) return;
    const shape = $w.handShape(model); if (!shape) return;
    const up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(Math.sin($w.player.yaw), 0, Math.cos($w.player.yaw)), side = new THREE.Vector3().crossVectors(up, fwd);
    [["Right", $w.broom.grips[0], -1], ["Left", $w.broom.grips[1], 1]].forEach(([s, p, sg]) => {
      const hs = shape[s], Q = basisQuat(hs.finger, hs.palm, side.clone().multiplyScalar(-sg), fwd.clone().negate());
      $w.armTo(B, s, p.clone().addScaledVector(side, sg * 0.06), Q, new THREE.Vector3().addScaledVector(up, -1).addScaledVector(side, sg * 0.7), 1);
    });
  }

  // ---- watering the plants (รดน้ำต้นไม้) ----
  // A watering can stands on the tool rack beside the broom, by a water jar. Picking it up, the child carries it
  // at the side; at a potted plant (the two by the gate, the bonsai either side of every hall's steps) E waters it:
  // the arm comes forward, the can tips and a fine stream falls at the foot of the plant. Each plant once a visit.
  const CAN_DUR = 3.4, CAN_SIZE = 2; // (CAN_AT: on the tool rack)
  const CAN_PLACE = { id: "can", icon: "🪴", th: "รดน้ำต้นไม้", en: "Water the plants", sub: ["หยิบบัวรดน้ำ", "Pick up the watering can"] };
  const CAN_BACK = { id: "can", icon: "🪴", th: "วางบัวรดน้ำ", en: "Put the can back", sub: ["วางไว้ที่ชั้นเก็บอุปกรณ์", "Set it on the tool rack, on its gold ring"] };
  const WATER_PLACE = { id: "water", icon: "💧", th: "รดน้ำต้นไม้", en: "Water the plant", sub: ["ค่อย ๆ รดที่โคนต้น", "Gently, at the foot of the plant"] };
  const CAN_GRIP = new THREE.Vector3(0, 0.31, 0), CAN_ROSE = new THREE.Vector3(0, 0.275, 0.32); // the top of the handle; the spout's rose
  {
    const metal = S(0x5f8f6a, { roughness: 0.45, metalness: 0.5 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.115, 0.22, 16), metal); body.position.y = 0.11;
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.3, 8), metal); spout.position.set(0, 0.165, 0.205); spout.rotation.x = Math.PI / 4;
    const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.022, 0.025, 10), metal); rose.position.copy(CAN_ROSE); rose.rotation.x = Math.PI / 4;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.012, 6, 14, Math.PI), metal); handle.position.y = 0.22; handle.rotation.y = Math.PI / 2;
    [body, spout, handle].forEach((m) => { m.castShadow = true; });
    $w.can.obj.add(body, spout, rose, handle); $w.can.obj.scale.setScalar(CAN_SIZE); scene.add($w.can.obj);
    $w.can.stream = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xcfeeff, transparent: true, opacity: 0.55, depthWrite: false })); // the water, from the rose to the soil
    $w.can.stream.visible = false; scene.add($w.can.stream);
    $w.props("jar", 1.1, [[RACK.x - 0.1, RACK.z + 1.8, 0.4]]); colliders.push({ x: RACK.x - 0.1, z: RACK.z + 1.8, r: 0.6 });
  }
  function putCanBack() { $w.can.held = false; $w.can.t = -1; $w.can.w = $w.can.tilt = 0; $w.can.stream.visible = false; }
  // the nearest plant not yet watered, within reach
  function potHere() {
    let best = null;
    waterPots.forEach((p, i) => { if ($w.can.watered.has(i)) return; const d = $w.fromPlayer(p); if (d < 1.7 && (!best || d < best.d)) best = { i, d }; });
    return best;
  }
  function startWater(i) {
    const p = waterPots[i]; if (!p || $w.can.t >= 0 || $w.kraap.t >= 0 || $w.alms.t >= 0) return;
    const d = $w.fromPlayer(p) || 1;
    $w.can.plant = i; $w.can.stand = { x: p.x + ($w.player.x - p.x) / d * 1.2, z: p.z + ($w.player.z - p.z) / d * 1.2 };
    $w.can.faceYaw = Math.atan2(p.x - $w.can.stand.x, p.z - $w.can.stand.z); $w.can.t = 0; $w.can.spill = 0; $w.can.splash = 0; $w.wai.t = -1;
    if ($w.player.mixer) $w.playClip("idle", 0.4);
  }
  function placeCan(grip) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler($w.can.tilt, $w.player.yaw, 0, "YXZ"));
    $w.can.obj.quaternion.copy(q); $w.can.obj.position.copy(grip).sub(CAN_GRIP.clone().multiplyScalar(CAN_SIZE).applyQuaternion(q));
  }
  function canStep(dt) {
    rackMark("can", $w.can.held, performance.now() / 1000);
    if (!$w.can.held) { $w.can.obj.position.set(CAN_AT.x, groundAt(RACK.x, RACK.z) + RACK_TOP, CAN_AT.z); $w.can.obj.rotation.set(0, Math.PI / 2, 0); return; } // on the rack, its spout to the road
    if ($w.can.t >= 0) {
      const t = ($w.can.t += dt);
      if (t < 0.6) { $w.player.x += ($w.can.stand.x - $w.player.x) * Math.min(1, dt * 8); $w.player.z += ($w.can.stand.z - $w.player.z) * Math.min(1, dt * 8); }
      let dy = $w.can.faceYaw - $w.player.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); $w.player.yaw += dy * Math.min(1, dt * 8);
      $w.can.w = smooth(0.2, 0.8, t) * (1 - smooth(CAN_DUR - 0.6, CAN_DUR, t));
      $w.can.tilt = 0.95 * smooth(0.7, 1.2, t) * (1 - smooth(CAN_DUR - 1.0, CAN_DUR - 0.5, t));
      $w.can.stream.visible = $w.can.tilt > 0.75;
      if ($w.can.stream.visible) {
        $w.can.obj.updateMatrixWorld(true);
        const rose = $w.can.obj.localToWorld(CAN_ROSE.clone()), fwd = new THREE.Vector3(Math.sin($w.player.yaw), 0, Math.cos($w.player.yaw)), floor = waterPots[$w.can.plant].y;
        const v0 = fwd.clone().multiplyScalar(1.0).add(new THREE.Vector3(0, -0.2, 0)), at = (u) => rose.clone().addScaledVector(v0, u).add(new THREE.Vector3(0, -4.5 * u * u, 0));
        let T = 0; while (T < 1 && at(T).y > floor) T += 0.02; // where it reaches the soil
        const pts = []; for (let k = 0; k <= 6; k++) pts.push(at(T * k / 6));
        $w.can.stream.geometry.dispose(); $w.can.stream.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.009, 5);
        for ($w.can.spill += dt; $w.can.spill > 0.04; $w.can.spill -= 0.04) { // a few drops along it, and splashing where it lands
          const m = new THREE.Mesh($w.dropGeo, $w.dropMat); m.scale.setScalar(0.7); m.position.copy(rose);
          m.userData = { v: v0.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.1, 0, (Math.random() - 0.5) * 0.1)), G: 9, life: 0, floor };
          scene.add(m); $w.drops.push(m);
        }
        if (($w.can.splash -= dt) <= 0) { $w.can.splash = 0.6; $w.sound.sprinkle(rose.x, floor, rose.z); }
      }
      if (t >= CAN_DUR) {
        $w.can.t = -1; $w.can.w = $w.can.tilt = 0; $w.can.stream.visible = false; $w.can.watered.add($w.can.plant); $w.stamp("water");
        toast(`🪴 ${esc(tx(`รดน้ำแล้ว ${$w.can.watered.size} จาก ${waterPots.length} ต้น`, `Watered ${$w.can.watered.size} of ${waterPots.length} plants`))}`, 4);
      }
    }
    if (!$w.player.mixer) placeCan(new THREE.Vector3($w.player.x, $w.player.y + 0.7, $w.player.z).addScaledVector(new THREE.Vector3(-Math.cos($w.player.yaw), 0, Math.sin($w.player.yaw)), 0.4)); // the block avatar: at its right side
  }
  // the right hand: holding the can at the side (it swings with the walk); to water, the arm comes forward, palm down
  function poseCan(model, B) {
    if (!B.RightHand) return;
    const up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(Math.sin($w.player.yaw), 0, Math.cos($w.player.yaw)), side = new THREE.Vector3().crossVectors(up, fwd);
    model.updateMatrixWorld(true);
    if ($w.can.w > 0.001) {
      // square to the plant first: the idle stands turned, its shoulders twisted (as for an offering)
      if (B.Hips && B.LeftUpLeg && B.RightUpLeg) {
        const hipLine = B.LeftUpLeg.getWorldPosition(new THREE.Vector3()).sub(B.RightUpLeg.getWorldPosition(new THREE.Vector3())).setY(0).normalize();
        $w.turnBone(B.Hips, $w._q2.slerpQuaternions($w._q1.identity(), new THREE.Quaternion().setFromUnitVectors(hipLine, side), $w.can.w));
      }
      const rest = $w.restPose(model); if (rest) ["Spine", "Spine01", "Spine02", "neck", "Head"].forEach((n) => { if (B[n] && rest[n]) B[n].quaternion.slerp(rest[n], $w.can.w); });
      model.updateMatrixWorld(true);
      const shape = $w.handShape(model), sh = B.RightArm.getWorldPosition(new THREE.Vector3());
      const out = sh.addScaledVector(fwd, 0.42).addScaledVector(side, 0.04).addScaledVector(up, -0.3);
      if (shape) { const hs = shape.Right; $w.armTo(B, "Right", out, basisQuat(hs.finger, hs.palm, side, up.clone().negate()), up.clone().negate().addScaledVector(side, -0.7), $w.can.w); }
      model.updateMatrixWorld(true);
    }
    // the handle sits in the palm: a little along the fingers from the wrist, and a little out from the palm
    const shape = $w.handShape(model), q = B.RightHand.getWorldQuaternion(new THREE.Quaternion()), grip = B.RightHand.getWorldPosition(new THREE.Vector3());
    if (shape) grip.addScaledVector(shape.Right.finger.clone().applyQuaternion(q), $w.can.w > 0.5 ? 0.075 : 0.13).addScaledVector(shape.Right.palm.clone().applyQuaternion(q), 0.03);
    placeCan(grip);
  }

  return { RACK, BROOM_AT, CAN_AT, rackHint, BROOM_PLACE, BROOM_BACK, putBroomBack, fallenLeaves, broomStep, poseBroom, CAN_PLACE, CAN_BACK, WATER_PLACE, putCanBack, potHere, startWater, canStep, poseCan };
}
