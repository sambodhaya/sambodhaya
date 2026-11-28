import * as THREE from "three";
import { DOG_LIE } from "./dog.js";

// Petting the dog (and the cat, below).
// The dog is always at his side, so petting it is asked for (the 🐾 button, P, or from the dog's own panel):
// it comes and sits in front of him, facing him; he strokes its head from the front while it wags hard and nuzzles up into his
// hand; then it gets up and follows him again. Walking off calls it off.
export function createPet($w) {
  const { dogKeepOut, groundAt } = $w;
  const DOG_PET_D = 1.15;
  const PET_REACH_RIG = 0.55, PET_SIDE_RIG = 0.4; // the rigged dog: its crown at least this far in front of him, and this far to one side
  const PET_REACH = 0.45, PET_RIGHT = 0.1, PET_TOES = 0.2, PET_BODY = 0.3; // stroking the dog: its head this far in front of him and this far to his right; his feet this far from its body
  function petBusy() { return $w.sit.on || $w.kraap.t >= 0 || $w.alms.t >= 0 || $w.shoes.t >= 0 || $w.feed.t >= 0 || $w.merit.t >= 0 || $w.pet.phase === "call" || $w.pet.phase === "on"; }
  function startPetDog() {
    if ($w.animalTaken("dog")) return;
    if (!$w.dog.obj.visible || petBusy() || $w.player.y > groundAt($w.player.x, $w.player.z) + 0.05) return;
    if ($w.broom.held) $w.putBroomBack();
    if (dogKeepOut($w.player.x, $w.player.z)) return; // (not in the Learning Hall or the Universal Hall)
    $w.pet.who = "dog"; $w.pet.phase = "call"; $w.pet.t = 0; $w.pet.yaw = $w.player.yaw + Math.PI; $w.pet.from = { x: $w.player.x, z: $w.player.z }; // (the way the dog faces: toward him)
    // it sits in front of him, facing him (never beside him or with its back to him)
    $w.pet.spot = { x: $w.player.x + Math.sin($w.player.yaw) * DOG_PET_D, z: $w.player.z + Math.cos($w.player.yaw) * DOG_PET_D };
    [$w.pet.spot.x, $w.pet.spot.z] = $w.collide($w.pet.spot.x, $w.pet.spot.z);
  }
  function petStep(dt) {
    if (!$w.pet.phase) return;
    $w.pet.t += dt;
    const moved = Math.hypot($w.player.x - ($w.pet.from ? $w.pet.from.x : $w.player.x), $w.player.z - ($w.pet.from ? $w.pet.from.z : $w.player.z)) > 0.3;
    if ($w.pet.phase === "call") {
      if (moved || $w.pet.t > 8) { $w.pet.phase = null; return; } // walked off, or it couldn't come
      if ($w.pet.who === "dog" && Math.hypot($w.dog.x - $w.pet.spot.x, $w.dog.z - $w.pet.spot.z) < 0.5 && $w.dogAnim.sit.value > 0.8 && (!$w.dog.rig || ($w.dog.rig.cur === $w.dog.rig.A.sit && $w.dog.rig.cur.time > 0.2)) /* (the rigged dog: once it has sat down) */ && Math.abs(Math.atan2(Math.sin($w.dog.yaw - $w.pet.yaw), Math.cos($w.dog.yaw - $w.pet.yaw))) < 0.15) {
        // face to face: he stands before the dog, its head within reach of one hand, and leans over a little to stroke it
        // (sitting, the dog is as tall as a kneeling child)
        if ($w.dog.rig) dogCrownSurface();
        const { at, fy, R, hand } = petSpot(petStroke(0));
        $w.pet.phase = "on"; $w.startKneelingOffering({ kind: "pet", near: at, far: at, faceYaw: fy, stand: true, hand, lean: $w.dog.rig ? 0.1 + (R - PET_REACH_RIG) * 0.5 : 0.22 + (R - PET_REACH) * 0.6 }); // (further off, he leans further over)
      }
    } else if ($w.pet.phase === "after") {
      if ($w.pet.t > DOG_LIE + 1.2 || $w.fromPlayer($w.dog) > 5) $w.pet.phase = null;
    }
  }
  function petDone() {
    if ($w.pet.who === "dog") { $w.pet.phase = null; $w.questEvent("petDog"); } // (then it gets up and follows him again)
    else { $w.pet.phase = null; $w.catPetted(); $w.questEvent("petCat"); }
  }
  // where his stroking hand goes: over the top of the dog's head (worked out from the model and the same sitting and
  // nuzzling the dog's shader does), moving back and forth; for the cat, along her back
  let dogHead = null, dogBody = null;
  // where he stands to stroke the sitting dog: straight in front of it, facing it, as near as its front paws and chest
  // allow (its shape worked out from the model, tipped back into its sitting pose as the dog's shader does)
  function petSpot(hd) {
    if ($w.dog.rig) return petSpotRig(hd);
    const mesh = $w.dog.model && $w.dog.model.getObjectByProperty("isMesh", true);
    if (!dogBody && mesh) { // a sample of the model's points
      const pos = mesh.geometry.attributes.position; dogBody = [];
      for (let i = 0; i < pos.count; i += 9) dogBody.push(new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)));
    }
    const fy = $w.pet.yaw + Math.PI, fx = Math.sin(fy), fz = Math.cos(fy); // he faces the dog (as it sits, facing him)
    // how far its front (paws at the bottom, chest above) comes out toward him, ahead of its head
    const FEET = -0.634, HIP = -0.1, th0 = 0.5 * $w.dogAnim.sit.value; let paws = 0, chest = 0;
    if (mesh) { mesh.updateWorldMatrix(true, false); for (const v of dogBody) {
      if (v.x < 0.2) continue; // (the front of it; the haunches are behind)
      const legW = Math.min(1, Math.max(0, (HIP - v.y) / (HIP - FEET))), th = th0 * (1 - legW), cs = Math.cos(th), sn = Math.sin(th);
      const dx = v.x - 0.6, dy = v.y - FEET, w = mesh.localToWorld(new THREE.Vector3(0.6 + dx * cs - dy * sn, FEET + dx * sn + dy * cs, v.z));
      const out = -((w.x - hd.x) * fx + (w.z - hd.z) * fz); // ahead of the head, toward him
      if (w.y > hd.y - 0.3) continue; // (its head and muzzle: he leans over those)
      if (w.y < groundAt(w.x, w.z) + 0.3) paws = Math.max(paws, out); else chest = Math.max(chest, out);
    } }
    // his toes just short of its paws, his knees and body clear of its chest
    const R = Math.max(PET_REACH, paws + PET_TOES, chest + PET_BODY);
    return { at: { x: hd.x - fx * R + fz * PET_RIGHT, z: hd.z - fz * R - fx * PET_RIGHT }, fy, R };
  }
  // the rigged dog: the same, measured from its bones as its clip has posed them (front paws, chest), with their padding
  function petSpotRig(hd) {
    const B = $w.dog.rig.B, fy = $w.pet.yaw + Math.PI, fx = Math.sin(fy), fz = Math.cos(fy), w = new THREE.Vector3();
    const out = (bone, pad) => { if (!bone) return 0; bone.getWorldPosition(w); return -((w.x - hd.x) * fx + (w.z - hd.z) * fz) + pad; };
    // Its head is long (the crown, where he strokes, is two thirds of a metre behind its nose), so he doesn't stand
    // square before it: its head is a little to one side of him, its muzzle passing beside his hip, and he reaches over to the
    // crown; his feet stay clear of its front paws, his chest of its neck and chest
    const paws = Math.max(out(B.LeftFrontPaw, 0.1), out(B.RightFrontPaw, 0.1)), chest = Math.max(out(B.Chest, 0.3), out(B.Neck1, 0.2));
    // (it sits with its head turned a little, its body off to one side of it: he stands on the other side, and strokes
    // with the hand nearer its head)
    const L = new THREE.Vector3(fz, 0, -fx), mid = new THREE.Vector3(); // (his left)
    if (B.LeftFrontPaw && B.RightFrontPaw) mid.copy(B.LeftFrontPaw.getWorldPosition(w)).add(B.RightFrontPaw.getWorldPosition(w)).multiplyScalar(0.5); else mid.copy(hd);
    const o = (mid.sub(hd).dot(L) > 0 ? -1 : 1) * PET_SIDE_RIG; // his offset to the left of its head (negative: to the right)
    const Rr = Math.max(PET_REACH_RIG, paws + 0.36, chest + 0.32); // (his toes reach 0.4 m ahead of him)
    return { at: { x: hd.x - fx * Rr + L.x * o, z: hd.z - fz * Rr + L.z * o }, fy, R: Rr, hand: o > 0 ? "Right" : "Left" };
  }
  // the crown of the rigged dog's head, in the head bone's own space (worked out once, in the pose it loads in)
  function dogCrown() {
    const R = $w.dog.rig; if (R.crown) return R.crown;
    // the top of the head: from the Head bone up to the ear tips' height, a little behind the bone (worked out in the
    // pose it loads in, in the head bone's own space)
    const head = R.B.Head, hw = head.getWorldPosition(new THREE.Vector3()), top = new THREE.Box3().setFromObject($w.dog.model).max.y;
    const back = new THREE.Vector3(Math.sin($w.dog.yaw), 0, Math.cos($w.dog.yaw)).multiplyScalar(-0.05);
    R.crown = head.worldToLocal(hw.clone().add(back).setY(hw.y + (top - hw.y) * 0.55));
    return R.crown;
  }
  // the top of its skull, on the skin itself (the crown above is inside the head): found once petting starts, as its
  // clip has posed it, from the points of the mesh that move with the head bone alone (not its floppy ears), and kept
  // in the head bone's space so it moves with the head
  function dogCrownSurface() {
    const R = $w.dog.rig, m = R.mesh; R.crownSurf = null; if (!m) return;
    $w.dog.obj.updateMatrixWorld(true);
    const hi = m.skeleton.bones.indexOf(R.B.Head), si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, v = new THREE.Vector3(), pts = [];
    for (let i = 0; i < si.count; i++) {
      let w = 0; for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === hi) w += sw.getComponent(i, k);
      if (w > 0.6) pts.push(m.localToWorld(m.getVertexPosition(i, v)).clone());
    }
    if (!pts.length) return;
    const top = Math.max(...pts.map((p) => p.y)), crown = pts.filter((p) => p.y > top - 0.012);
    R.crownSurf = R.B.Head.worldToLocal(crown.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / crown.length));
    R.skull = pts.filter((p) => p.y > top - 0.12).map((p) => R.B.Head.worldToLocal(p.clone())); // (the top of its head, for the hand to rest on)
  }
  // how high the top of its head is under a point (from the skull's points near it), or null if it isn't under it
  function dogSkullTop(x, z, skullW) {
    let y = -Infinity; for (const p of skullW) if ((p.x - x) * (p.x - x) + (p.z - z) * (p.z - z) < 0.0006) y = Math.max(y, p.y); // (within 2.5 cm)
    return y === -Infinity ? null : y;
  }
  function petStroke(t) {
    if ($w.pet.who === "cat") return $w.catStroke(t);
    if ($w.dog.rig) { // on the skin of its crown, from the forehead back a little, and back; lifted a little as it nuzzles up into his hand
      const head = $w.dog.rig.B.Head, back = new THREE.Vector3(Math.sin($w.dog.yaw), 0, Math.cos($w.dog.yaw)).multiplyScalar(-(0.015 + 0.025 * Math.sin(t * 4)));
      return head.localToWorld(($w.dog.rig.crownSurf || dogCrown()).clone()).add(back).add(new THREE.Vector3(0, 0.02 * $w.dogAnim.nuzzle.value * (0.5 + 0.5 * Math.sin($w.dogAnim.time.value * 5)), 0));
    }
    const mesh = $w.dog.model && $w.dog.model.getObjectByProperty("isMesh", true); if (!mesh) return new THREE.Vector3($w.dog.x, 1.2, $w.dog.z);
    if (!dogHead) { // the top of the head, in the model's own space (head toward +x, paws at y = -0.634)
      const pos = mesh.geometry.attributes.position; let top = -Infinity;
      for (let i = 0; i < pos.count; i++) if (pos.getX(i) > 0.3) top = Math.max(top, pos.getY(i));
      const c = new THREE.Vector3(); let n = 0;
      for (let i = 0; i < pos.count; i++) if (pos.getX(i) > 0.3 && pos.getY(i) > top - 0.12 && Math.abs(pos.getZ(i)) < 0.12) { c.x += pos.getX(i); c.y += pos.getY(i); n++; }
      dogHead = n ? c.multiplyScalar(1 / n) : new THREE.Vector3(0.5, 0.5, 0);
    }
    const FEET = -0.634, th = 0.5 * $w.dogAnim.sit.value, cs = Math.cos(th), sn = Math.sin(th);
    const p = dogHead.clone(); p.x -= 0.03 + 0.06 * Math.sin(t * 4); // over the crown, from the forehead back a little (he strokes from the front)
    p.y += 0.05 * $w.dogAnim.nuzzle.value * (0.5 + 0.5 * Math.sin($w.dogAnim.time.value * 5));
    const dx = p.x - 0.6, dy = p.y - FEET; p.x = 0.6 + dx * cs - dy * sn; p.y = FEET + dx * sn + dy * cs;
    return mesh.localToWorld(p).add(new THREE.Vector3(0, -0.03, 0)); // (the palm rests in the fur)
  }

  return { petBusy, startPetDog, petStep, petDone, dogCrown, dogSkullTop, petStroke };
}
