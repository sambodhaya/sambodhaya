import { assetUrl } from "./assets.js";
import * as THREE from "three";
import { smooth, basisQuat } from "./math.js";

// Giving alms (ตักบาตร).
// He steps up to the monk and faces him, holds the rice ball in both hands, raises it to his forehead,
// places it in the bowl (bending a little, his eyes on the bowl), lowers his hands and then gives the high wai.
// The monk leans in slightly to receive. Posed on the skeleton, like the wai.
export function createAlms($w) {
  const { ALMS_STAND, RICE_R, groundAt, riceBall, scene } = $w;
  const ALMS_DUR = 4.0, ALMS_RELEASE = 3.05;
  // then he kneels with his hands in a wai at the chest and his head a little bowed while the monk gives the blessing
  // (10.4 s), and stands again. Keyed as the kraap: [t, kneel, chest wai, high wai, floor, bow]
  const ALMS_KNEEL = 1.4, ALMS_KNEEL_KEYS = (() => {
    const end = ALMS_KNEEL + 0.4 + 10.6;
    return [[0, 0, 0, 0, 0, 0], [0.3, 0, 1, 0, 0, 0], [ALMS_KNEEL, 1, 1, 0, 0, 0], [ALMS_KNEEL + 0.4, 1, 1, 0, 0, 0.14], [end, 1, 1, 0, 0, 0.14], [end + 0.5, 1, 1, 0, 0, 0], [end + 2.0, 0, 0, 0, 0, 0]];
  })();
  function almsState(t) {
    return {
      hold: smooth(0.4, 1.0, t) * (1 - smooth(3.3, 3.9, t)),   // the rice in both hands
      raise: smooth(1.0, 1.6, t) * (1 - smooth(2.3, 3.0, t)),  // up to the forehead
      place: smooth(2.3, 3.0, t) * (1 - smooth(3.3, 3.9, t)),  // into the bowl
    };
  }
  function startAlms(m, joining = false) {
    if (!joining && $w.busyElsewhere()) return; // (the other child is in a ceremony)
    if ($w.alms.t >= 0 || $w.kraap.t >= 0 || !m) return;
    if ($w.sit.on) { $w.sit.on = false; $w.sit.rise = 0; $w.sit.faceYaw = null; }
    $w.wai.t = -1;
    $w.alms.m = m; $w.alms.spot = { x: m.x + Math.sin(m.yaw) * ALMS_STAND, z: m.z + Math.cos(m.yaw) * ALMS_STAND };
    $w.alms.faceYaw = m.yaw + Math.PI;
    $w.alms.item = riceBall(); $w.alms.item.visible = false; scene.add($w.alms.item); $w.alms.placed = false;
    $w.alms.t = 0;
    if ($w.player.mixer) $w.playClip("idle", 0.4);
    if ($w.phabphiap()) $w.hint("women");
    if (!joining) $w.joinAlms(m);
  }
  function almsStep(dt) {
    $w.alms.t += dt;
    const st = almsState($w.alms.t);
    if ($w.alms.m) $w.alms.m.lean.rotation.x = 0.07 * st.place;                    // the monk leans in to receive
    if ($w.alms.t >= ALMS_RELEASE && !$w.alms.placed && $w.alms.item) {             // let go: the rice stays in the bowl
      const m = $w.alms.m, k = m.rice.length;
      m.lean.add($w.alms.item);
      const a = k * 2.4, d = k ? m.bowl.r * 0.45 : 0;
      $w.alms.item.position.set(Math.sin(a) * d, m.bowl.y - RICE_R * 0.35 + Math.min(k, 3) * 0.02, m.bowl.f + Math.cos(a) * d);
      $w.alms.item.visible = true; $w.alms.item.scale.set(1, 0.85, 1);
      m.rice.push($w.alms.item); if (m.rice.length > 4) m.lean.remove(m.rice.shift()); // a full bowl stays a full bowl
      $w.alms.placed = true; $w.questEvent("giveAlms");
    }
    if ($w.alms.t > ALMS_DUR) {                                               // then the high wai to the monk
      if (!$w.alms.placed && $w.alms.item) scene.remove($w.alms.item);
      $w.alms.t = -1; $w.alms.item = null; if ($w.alms.m) $w.alms.m.lean.rotation.x = 0;
      $w.kraap.merit = null; $w.kraap.kathin = null; $w.kraap.keys = ALMS_KNEEL_KEYS; $w.kraap.dur = ALMS_KNEEL_KEYS[ALMS_KNEEL_KEYS.length - 1][0];
      $w.kraap.spot = $w.alms.spot; $w.kraap.faceYaw = $w.alms.faceYaw; $w.kraap.floorY = groundAt($w.alms.spot.x, $w.alms.spot.z); $w.kraap.t = 0; // (the dog keeps sitting through it)
      if ($w.alms.m && !$w.kid.joined) $w.kraap.recite = { at: ALMS_KNEEL, url: assetUrl("audio/bless.mp3"), from: $w.alms.m.lean.localToWorld(new THREE.Vector3(0, 2.9, 0)) }; // once he kneels, the monk gives the blessing
    }
  }
  const ALMS_CHEST = { fwd: 0.42, up: -0.2 };  // where the rice is held, from the upper spine
  const ALMS_GRIP = 0.026;                       // the palms press into the soft rice a little (measured gap otherwise ~2.5 cm)
  const ALMS_BROW = { up: 0.2, fwd: 0.26 };      // raised to the forehead: above and in front of the head bone, square to the body
  function poseAlms(model, B, st) {
    // square to the monk: the idle stands with the hips turned; they turn to face him, and the idle's
    // twist of the shoulders and glance of the head ease out
    const rest = $w.restPose(model), w = Math.max(st.hold, st.place);
    const up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(Math.sin($w.player.yaw), 0, Math.cos($w.player.yaw));
    const side = new THREE.Vector3().crossVectors(up, fwd), axis = side.clone();  // toward his left; the bow turns about it
    if (B.Hips && B.LeftUpLeg && B.RightUpLeg) {
      model.updateMatrixWorld(true);
      const hipLine = B.LeftUpLeg.getWorldPosition(new THREE.Vector3()).sub(B.RightUpLeg.getWorldPosition(new THREE.Vector3())).setY(0).normalize();
      $w.turnBone(B.Hips, $w._q2.slerpQuaternions($w._q1.identity(), new THREE.Quaternion().setFromUnitVectors(hipLine, side), w));
    }
    if (rest) ["Spine", "Spine01", "Spine02", "neck", "Head"].forEach((n) => { if (B[n] && rest[n]) B[n].quaternion.slerp(rest[n], w); });
    model.updateMatrixWorld(true);
    // the head meets the raised rice; bending a little and looking down into the bowl to place it
    const bow = Math.max(0.3 * st.raise, st.place);
    [["Spine02", 0.06], ["Spine01", 0.06], ["Spine", 0.05], ["neck", 0.14], ["Head", 0.14]].forEach(([n, a]) => { if (B[n]) $w.turnBone(B[n], $w._q2.setFromAxisAngle(axis, a * bow)); });
    model.updateMatrixWorld(true);
    const shape = $w.handShape(model); if (!shape || !$w.alms.m) return;
    const scale = model.getWorldScale(new THREE.Vector3()).y;
    const chest = B.Spine02.getWorldPosition(new THREE.Vector3()).addScaledVector(fwd, ALMS_CHEST.fwd).addScaledVector(up, ALMS_CHEST.up);
    const brow = B.Head.getWorldPosition(new THREE.Vector3()).addScaledVector(up, ALMS_BROW.up).addScaledVector(fwd, ALMS_BROW.fwd + RICE_R);
    const m = $w.alms.m; m.lean.updateMatrixWorld(true);
    const bowl = m.lean.localToWorld(new THREE.Vector3(0, m.bowl.y + RICE_R * 0.8, m.bowl.f));
    const item = chest.clone().lerp(brow, st.raise).lerp(bowl, st.place);
    if (!$w.alms.placed && $w.alms.item) { $w.alms.item.position.copy(item); $w.alms.item.visible = st.hold > 0.3; }
    // both hands cup the rice from either side: palms toward each other, fingers forward and a little down
    const F = fwd.clone().addScaledVector(up, -0.35 + 0.6 * st.raise).normalize();
    [["Left", 1], ["Right", -1]].forEach(([s, sg]) => {
      const hs = shape[s], inward = side.clone().multiplyScalar(-sg);
      const P = inward.clone().addScaledVector(F, -inward.dot(F)).normalize();
      const Q = basisQuat(hs.finger, hs.palm, F, P);
      let reach = -Infinity, along = 0;
      for (const pt of hs.points) { $w._v1.copy(pt).applyQuaternion(Q); reach = Math.max(reach, $w._v1.dot(inward)); along += $w._v1.dot(F); }
      along /= hs.points.length;
      const target = item.clone().addScaledVector(inward, -(RICE_R - ALMS_GRIP + reach * scale)).addScaledVector(F, -along * scale);
      const pole = new THREE.Vector3().addScaledVector(up, -1).addScaledVector(side, sg * 0.6).addScaledVector(fwd, -0.2);
      $w.armTo(B, s, target, Q, pole, st.hold);
    });
  }

  return { ALMS_KNEEL_KEYS, almsState, startAlms, almsStep, poseAlms };
}
