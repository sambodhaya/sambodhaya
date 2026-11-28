import * as THREE from "three";
import { loadProp, fitTo } from "./assets.js";
import { smooth, inFloor } from "./math.js";

// Shoes off at the hall steps.
// As at every Thai temple, shoes stay outside: stepping up into a hall, the boy stops on the step, slips
// out of his sneakers one foot at a time and goes in in his socks; the pair waits at the step, toes turned
// out, with his school backpack beside it (sitting and bowing with a bag on is not done either). Leaving,
// he steps back into them and takes his bag. (Only the Sambodhaya boy: the built characters have neither.)
export function createShoes($w) {
  const { S, add, floors, groundAt, scene } = $w;
  const SHOES_DUR = 1.5, SHOES_SWAP = 0.62;
  const pairSrc = { boy: null, girl: null }; let bagSrc = null; // his sneakers, her school shoes; the same kind of backpack
  loadProp("shoes").then((m) => { pairSrc.boy = m; }); loadProp("shoes-girl").then((m) => { pairSrc.girl = m; }); loadProp("backpack").then((m) => { bagSrc = m; });
  const isBoy = () => $w.boyKits.shod && $w.boyKits.socks && ($w.player.model === $w.boyKits.shod.holder || $w.player.model === $w.boyKits.socks.holder);
  function wearKit(kit) {
    const k = $w.boyKits[kit]; if (!k || $w.player.model === k.holder) return;
    const was = $w.player.current;
    $w.setModel(k.holder, k.clips);
    if (was === "loco" && $w.player.clips.run) $w.locomote(0);
    else if (was && was !== "idle") { $w.player.current = null; $w.playClip(was, 0); }
  }
  function hallStepOf(x, z) { // the front step of the hall whose floor this is: where the shoes are left
    const f = floors.find((q) => q.hall && inFloor(q, x, z) != null); if (!f) return null;
    const d = f.hz + 0.4; return { x: f.x + d * f.s, z: f.z + d * f.c, yaw: Math.atan2(f.s, f.c) };
  }
  function placePair(x, z, yaw) {
    removePair();
    const g = new THREE.Group(); g.position.set(x, groundAt(x, z), z); g.rotation.y = yaw; scene.add(g);
    // the pair at this scale: about 0.42 long
    const src = pairSrc[$w.boyKits.kind] || pairSrc.boy;
    if (src) { const c = fitTo(src.clone(), PAIR_H[$w.boyKits.kind] || 0.2); c.rotation.y = PAIR_TURN[pairSrc[$w.boyKits.kind] ? $w.boyKits.kind : "boy"]; c.traverse((o) => { if (o.isMesh) o.castShadow = true; }); g.add(c); }
    else [-0.1, 0.1].forEach((dx) => { add(new THREE.BoxGeometry(0.15, 0.12, 0.34), S(0x1d1d22), dx, 0.07, 0, g); add(new THREE.BoxGeometry(0.16, 0.04, 0.35), S(0xf2f2f2), dx, 0.02, 0, g, false); });
    // his backpack stands beside the shoes (about 0.75 tall at his scale)
    if (bagSrc) { const b = fitTo(bagSrc.clone(), 0.75); b.rotation.y = BAG_TURN; b.position.x = -0.55; b.traverse((o) => { if (o.isMesh) o.castShadow = true; }); g.add(b); }
    $w.shoes.pair = g;
  }
  function removePair() { if ($w.shoes.pair) { scene.remove($w.shoes.pair); $w.shoes.pair = null; } }
  // out: the step just outside, where he was heading (going out, he steps into his waiting pair if it is near)
  function startShoes(mode, out) {
    if ($w.shoes.t >= 0) return;
    $w.shoes.mode = mode; $w.shoes.t = 0; $w.shoes.glide = null;
    if (mode === "on") {
      const p = $w.shoes.pair && $w.shoes.pair.position;
      $w.shoes.glide = p && Math.hypot(p.x - $w.player.x, p.z - $w.player.z) < 3.5 ? { x: p.x, z: p.z } : out;
    }
    if ($w.player.mixer) $w.playClip("idle", 0.3);
  }
  function shoesStep(dt) {
    const before = $w.shoes.t; $w.shoes.t += dt;
    if ($w.shoes.glide && $w.shoes.t < 0.5) { $w.player.x += ($w.shoes.glide.x - $w.player.x) * Math.min(1, dt * 8); $w.player.z += ($w.shoes.glide.z - $w.player.z) * Math.min(1, dt * 8); }
    if (before < SHOES_SWAP && $w.shoes.t >= SHOES_SWAP) {
      if ($w.shoes.mode === "off") {
        // the pair is left where he stood, a little to his right, toes turned out from the hall
        const rx = -Math.cos($w.player.yaw), rz = Math.sin($w.player.yaw);
        placePair($w.player.x + rx * 0.32, $w.player.z + rz * 0.32, $w.player.yaw + Math.PI);
        wearKit("socks"); $w.shoes.on = false; $w.questEvent("shoesOff");
      } else { removePair(); wearKit("shod"); $w.shoes.on = true; }
    }
    if ($w.shoes.t > SHOES_DUR) { $w.shoes.t = -1; $w.shoes.mode = null; }
  }
  // one foot, then the other, lifts back out of (or into) its shoe; he looks down at his feet
  const shoeLift = (t, a) => smooth(a, a + 0.22, t) * (1 - smooth(a + 0.3, a + 0.52, t));
  function poseShoes(model, B, t) {
    const fwd = new THREE.Vector3(Math.sin($w.player.yaw), 0, Math.cos($w.player.yaw)), side = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), fwd);
    const look = smooth(0, 0.3, t) * (1 - smooth(SHOES_DUR - 0.35, SHOES_DUR, t));
    [["neck", 0.2], ["Head", 0.25]].forEach(([n, a]) => { if (B[n]) $w.turnBone(B[n], $w._q2.setFromAxisAngle(side, a * look)); });
    [["Left", 0.25], ["Right", 0.75]].forEach(([s, a]) => {
      const w = shoeLift(t, a); if (w <= 0.001 || !B[s + "UpLeg"] || !B[s + "Leg"]) return;
      $w.turnBone(B[s + "UpLeg"], $w._q2.setFromAxisAngle(side, SHOE_THIGH * w));  // thigh a little forward
      $w.turnBone(B[s + "Leg"], $w._q2.setFromAxisAngle(side, -SHOE_KNEE * w));    // shin back: the heel comes up out of the shoe
    });
  }
  const BAG_TURN = -Math.PI / 2; // turns the backpack model's front pocket out, the way the shoes point
  const SHOE_THIGH = 0.35, SHOE_KNEE = 1.3, SHOES_TURN = -Math.PI / 2; // the pair model lies toes-sideways; this points the toes along the group's +z
  const GIRL_SHOES_TURN = -Math.PI / 2; // (her pair model's own facing; checked from above)
  const PAIR_TURN = { boy: SHOES_TURN, girl: GIRL_SHOES_TURN }, PAIR_H = { boy: 0.2, girl: 0.18 };

  return { isBoy, wearKit, hallStepOf, placePair, removePair, startShoes, shoesStep, poseShoes };
}
