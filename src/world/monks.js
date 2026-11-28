import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { settings } from "./settings.js";
import { loadGlb, fitModel } from "./assets.js";
import { smooth, basisQuat } from "./math.js";

// The living temple's people at their own work: a monk at walking meditation (จงกรม) along his lane, and a novice
// sweeping the courtyard with a long broom, his hands gripping the handle (fingers curled round it, wrists natural).
// loadNpc loads any figure (these two, the teachers, the alms monks), with its eyelids and finger rig.
export function createMonks(W) {
  const { LANE, addLids, armTo, canvasTexture, colliders, fallenLeaves, groundAt, handShape, measureGait, measureLift, restPose, scene, turnBone, waiBegin, waiMark } = W;
  const npcLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  function loadNpc(name, height, file = name) { // (file: a lighter model of the same figure; its eyelids and all go by name)
    return loadGlb(npcLoader, `assets/models/${file}.glb`)
      .then((main) => {
        if (!main) return null;
        const obj = main.scene, holder = new THREE.Group(); holder.add(obj); fitModel(obj, height); scene.add(holder);
        holder.updateMatrixWorld(true);
        const walkClip = main.animations.find((c) => /walk/i.test(c.name)) || main.animations[0];
        if (!walkClip) return null;
        const B = {}; obj.traverse((o) => { if (o.isBone) B[o.name] = o; });
        const mixer = new THREE.AnimationMixer(obj);
        const n = { holder, obj, B, mixer, walk: mixer.clipAction(walkClip), gait: measureGait(obj, walkClip), lift: measureLift(obj, walkClip), standTs: feetTogether(obj, B, walkClip), k: height / 1.7 };
        n.walk.play(); n.lids = addLids(obj, name);
        return n;
      });
  }
  // The walk only (the models' own idle stands with the hips turned well aside and swaying, so blending into it twisted
  // the body): walking, at the speed that keeps the feet planted; turning, in small slow steps; standing, the walk carries
  // on to the moment the feet are together and rests there.
  function npcAnimate(n, speed, dt, stepping = false) {
    if (speed > 0.02) n.walk.timeScale = Math.max(0.25, speed / n.gait.speed);
    else if (stepping) n.walk.timeScale = 0.4;
    else {
      const T = n.walk.getClip().duration, t = ((n.walk.time % T) + T) % T;
      const ahead = Math.min(...n.standTs.map((s) => (((s - t) % T) + T) % T));
      n.walk.timeScale = ahead < 0.03 || ahead > T - 0.01 ? 0 : 0.5;
    }
    n.mixer.update(dt);
  }
  // the moments in a walk clip when the feet pass each other (closest together): where he can stand still
  function feetTogether(obj, B, clip) {
    const mixer = new THREE.AnimationMixer(obj), act = mixer.clipAction(clip); act.play();
    const l = new THREE.Vector3(), r = new THREE.Vector3(), d = [], N = 60;
    for (let i = 0; i < N; i++) { mixer.setTime(clip.duration * i / N); obj.updateMatrixWorld(true); B.LeftFoot.getWorldPosition(l); B.RightFoot.getWorldPosition(r); d.push(Math.hypot(l.x - r.x, l.z - r.z)); }
    mixer.stopAllAction(); mixer.uncacheRoot(obj);
    const out = []; for (let i = 0; i < N; i++) if (d[i] <= d[(i + N - 1) % N] && d[i] <= d[(i + 1) % N]) out.push(clip.duration * i / N);
    return out.length ? out : [0];
  }
  const npcAxes = (yaw) => { const up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)); return { up, fwd, side: new THREE.Vector3().crossVectors(up, fwd) }; };

  // the monk: slowly along the lane and back, hands clasped before him, eyes lowered; at each end he stands a
  // moment and turns round; if someone is standing in his way he waits for them
  const lane = { n: null, u: 0, dir: 1, stop: 3, turn: -1, speed: 0, col: { x: LANE.x1, z: LANE.z1, r: 0.55 } };
  colliders.push(lane.col);
  function poseClasped(n, yaw) {
    const B = n.B; if (!B.Hips || !B.LeftArm) return;
    waiBegin(B);
    const { up, fwd, side } = npcAxes(yaw), k = n.k;
    [["neck", 0.12], ["Head", 0.16]].forEach(([b, a]) => { if (B[b]) turnBone(B[b], W._q2.setFromAxisAngle(side, a)); }); // eyes on the ground ahead
    const shape = handShape(n.obj);
    if (shape) {
      const c = B.Hips.getWorldPosition(new THREE.Vector3()).addScaledVector(fwd, 0.17 * k).addScaledVector(up, -0.02 * k);
      const down = up.clone().negate();
      // the left hand lies against the body, the right hand holds it, a little in front
      [["Left", 1, 0], ["Right", -1, 0.05]].forEach(([s, sg, out]) => {
        const hs = shape[s]; if (!hs) return;
        const fingers = side.clone().multiplyScalar(-sg * 0.65).addScaledVector(down, 0.76).normalize();
        const palm = fwd.clone().negate(); palm.addScaledVector(fingers, -palm.dot(fingers)).normalize();
        const Q = basisQuat(hs.finger, hs.palm, fingers, palm);
        const wrist = c.clone().addScaledVector(side, sg * 0.085 * k).addScaledVector(fwd, out * k).addScaledVector(up, 0.03 * k);
        armTo(B, s, wrist, Q, side.clone().multiplyScalar(sg).addScaledVector(fwd, -0.5).addScaledVector(up, -0.3), 1);
      });
    }
    waiMark(B);
  }
  function laneStep(dt) {
    const n = lane.n; if (!n) return;
    const L = Math.hypot(LANE.x2 - LANE.x1, LANE.z2 - LANE.z1), dx = (LANE.x2 - LANE.x1) / L, dz = (LANE.z2 - LANE.z1) / L;
    const walkYaw = Math.atan2(dx * lane.dir, dz * lane.dir);
    let yaw = walkYaw, target = 0;
    if (lane.stop > 0) { lane.stop -= dt; if (lane.stop <= 0) lane.turn = 0; yaw = Math.atan2(-dx * lane.dir, -dz * lane.dir); }
    else if (lane.turn >= 0) { // turning round slowly, on the spot
      lane.turn += dt / 2.6; const from = Math.atan2(-dx * lane.dir, -dz * lane.dir);
      yaw = from + Math.PI * smooth(0, 1, Math.min(1, lane.turn)) * (lane.dir > 0 ? 1 : -1);
      if (lane.turn >= 1) { lane.turn = -1; yaw = walkYaw; }
    } else {
      const x = LANE.x1 + dx * lane.u, z = LANE.z1 + dz * lane.u;
      const ahead = (W.player.x - x) * dx * lane.dir + (W.player.z - z) * dz * lane.dir, across = Math.abs((W.player.x - x) * dz - (W.player.z - z) * dx);
      const left = lane.dir > 0 ? L - lane.u : lane.u; // he slows as he nears the end of the lane
      target = ahead > 0 && ahead < 2.2 && across < 1.2 ? 0 : 0.55 * Math.min(1, Math.max(0.12, left / 1.2)); // someone in the way: he waits
      lane.u = Math.max(0, Math.min(L, lane.u + lane.speed * dt * lane.dir));
      if ((lane.dir > 0 ? L - lane.u : lane.u) < 0.02) { lane.dir = -lane.dir; lane.stop = 2.5; lane.speed = 0; } // at the end: stand, then turn
    }
    lane.speed += (target - lane.speed) * Math.min(1, dt * 2);
    const x = LANE.x1 + dx * lane.u, z = LANE.z1 + dz * lane.u;
    n.holder.position.set(x, groundAt(x, z) + n.lift, z); n.holder.rotation.y = yaw; lane.col.x = x; lane.col.z = z;
    npcAnimate(n, lane.stop > 0 || lane.turn >= 0 ? 0 : lane.speed, dt, lane.turn >= 0);
    n.holder.updateMatrixWorld(true);
    poseClasped(n, yaw);
  }

  // the novice: sweeping his way round the courtyard and back, now and then stopping to sweep one spot; at night
  // he has gone in
  const novice = { n: null, a: 2.1, dir: 1, speed: 0, pause: 0, phase: 0, broom: null, grips: null, col: { x: 0, z: 10, r: 0.55 } };
  const NOVICE_ARC = [1.75, 4.55]; // the side of the courtyard away from the entrance road (angles round the tree)
  colliders.push(novice.col);
  // dust from the broom: at each turn of a stroke a few soft puffs rise from the broom's head, drift the way it swept,
  // spread and fade (fewer with calm motion). A small pool of sprites.
  const dustTex = canvasTexture(64, 64, (cx, w, h) => { const g = cx.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.45, "rgba(255,255,255,0.6)"); g.addColorStop(1, "rgba(255,255,255,0)"); cx.fillStyle = g; cx.fillRect(0, 0, w, h); });
  const dustPool = [];
  for (let i = 0; i < 28; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, color: 0x9c7d55, transparent: true, opacity: 0, depthWrite: false })); sp.visible = false; sp.userData = { age: 9 }; scene.add(sp); dustPool.push(sp); }
  function sweepDust(at, sweepDir, count) {
    if (settings.calmMotion) count = 1;
    for (let k = 0; k < count; k++) {
      const sp = dustPool.find((d) => d.userData.age > 1.6); if (!sp) return;
      const u = sp.userData; u.age = 0; u.life = 1.1 + Math.random() * 0.5; u.s0 = 0.4 + Math.random() * 0.25;
      u.v = new THREE.Vector3(sweepDir.x * (0.5 + Math.random() * 0.5) + (Math.random() - 0.5) * 0.3, 0.25 + Math.random() * 0.25, sweepDir.z * (0.5 + Math.random() * 0.5) + (Math.random() - 0.5) * 0.3);
      sp.position.set(at.x + (Math.random() - 0.5) * 0.3, groundAt(at.x, at.z) + W.PAVING + 0.08, at.z + (Math.random() - 0.5) * 0.3); sp.visible = true;
    }
  }
  function dustStep(dt) {
    for (const sp of dustPool) {
      const u = sp.userData; if (!sp.visible) continue;
      u.age += dt; if (u.age >= u.life) { sp.visible = false; u.age = 9; continue; }
      const t = u.age / u.life; sp.position.addScaledVector(u.v, dt); u.v.multiplyScalar(1 - dt * 1.5);
      sp.scale.setScalar(u.s0 * (1 + 2.2 * t)); sp.material.opacity = 0.85 * Math.min(1, t * 6) * Math.pow(1 - t, 1.5); // (quickly in, slowly out)
    }
  }
  // closing a hand with finger bones round his broom handle (6 cm thick; tried on his fingers with his wrist straight, and
  // measured on his skin: palm and thumb clear of it, the fingertips on it): each finger's
  // joints bend toward the palm about their local +x, the thumb closes over; w blends from the open hand
  const GRIP = { f: [1.44, 1.62, 1.02], t: [0.3, 0.22, 0.18] }; // radians: base, middle, last joint; thumb root, knuckle, tip
  // the handle lies this much further into the curl of the fingers than the middle finger's first-to-third joint midpoint,
  // clear of the palm and the thumb (nearer, the thumb's root sinks into it and its tip pokes out the other side)
  const GRIP_HOLLOW = 0.05;
  function gripFingers(B, side, w) {
    for (const f of ["Index", "Middle", "Ring", "Pinky", "Thumb"]) for (let j = 1; j <= 3; j++) {
      const b = B[side + "Hand" + f + j]; if (!b) continue;
      if (!b.userData.rest) b.userData.rest = b.quaternion.clone();
      b.quaternion.copy(b.userData.rest); b.rotateX((f === "Thumb" ? GRIP.t : GRIP.f)[j - 1] * w);
    }
  }
  const NOVICE_TOP = 2.5; // the top of the handle of his broom, from the ground end of its head
  const NOVICE_REACH = 0.86; // how far from his shoulder the hollow of his fist can be, in arm lengths (shoulder to wrist)
  function noviceStep(dt) {
    dustStep(dt);
    const n = novice.n; if (!n) return;
    const away = W.night.on; n.holder.visible = !away; novice.broom.visible = !away; novice.col.r = away ? 0 : 0.55;
    if (away) return;
    const r = 10.6 + Math.sin(novice.a * 3.1) * 2.2;
    let x = Math.sin(novice.a) * r, z = Math.cos(novice.a) * r;
    const yaw = Math.atan2(Math.cos(novice.a) * novice.dir, -Math.sin(novice.a) * novice.dir); // along the circle
    const { up, fwd, side } = npcAxes(yaw), right = side.clone().negate();
    let target = 0.42;
    if (novice.pause > 0) { novice.pause -= dt; target = 0; }
    else if (Math.random() < dt / 14) novice.pause = 3 + Math.random() * 4;
    const toP = new THREE.Vector3(W.player.x - x, 0, W.player.z - z);
    if (toP.length() < 2.6 && toP.dot(fwd) > 0) target = 0; // someone in the way: he waits
    novice.speed += (target - novice.speed) * Math.min(1, dt * 2);
    novice.a += (novice.speed * dt / r) * novice.dir;
    if (novice.a > NOVICE_ARC[1] || novice.a < NOVICE_ARC[0]) { novice.a = Math.max(NOVICE_ARC[0], Math.min(NOVICE_ARC[1], novice.a)); novice.dir = -novice.dir; novice.pause = 2; }
    n.holder.position.set(x, groundAt(x, z) + n.lift, z); n.holder.rotation.y = yaw; novice.col.x = x; novice.col.z = z;
    npcAnimate(n, novice.speed, dt);
    n.holder.updateMatrixWorld(true);
    // the broom swings from side to side before him, brushing leaves along
    const stroke = Math.floor(novice.phase / Math.PI); novice.phase += dt * (novice.speed > 0.1 ? 4.2 : 3);
    const k = n.k / 1.6;
    // his hands lead and the broom follows: the right hand low before his hip, the left before his chest, both swinging
    // with the stroke; the handle runs through both hands down to the ground, where the broom's head sweeps
    const sw = Math.sin(novice.phase), gy = groundAt(x, z);
    // (his hips are about 1.58 up and his shoulders 2.08, his arms 0.79 long: the lower hand just under the hip, the upper at the chest)
    const gR = new THREE.Vector3(x, gy + 1.45 * k, z).addScaledVector(fwd, 0.42 * k).addScaledVector(right, (0.2 + sw * 0.14) * k);
    const gL = new THREE.Vector3(x, gy + 1.85 * k, z).addScaledVector(fwd, 0.3 * k).addScaledVector(right, (0.02 + sw * 0.07) * k);
    const dir = gL.clone().sub(gR).normalize();
    const head = gR.clone().addScaledVector(dir, -(gR.y - gy) / Math.max(0.2, dir.y)); head.y = gy;
    // each hand where it can reach the handle, the elbow a little bent: out of reach (the lower hand, at the end of the
    // stroke), it holds the handle at the nearest point it can reach instead (the handle itself stays where it is)
    const B0 = n.B;
    [["Right", gR], ["Left", gL]].forEach(([s, g]) => {
      const A = B0[s + "Arm"], F = B0[s + "ForeArm"], H = B0[s + "Hand"]; if (!A || !F || !H) return;
      const S = A.getWorldPosition(new THREE.Vector3()), fw = F.getWorldPosition(new THREE.Vector3());
      const R = (S.distanceTo(fw) + fw.distanceTo(H.getWorldPosition(new THREE.Vector3()))) * NOVICE_REACH, v = g.clone().sub(S);
      if (v.length() <= R) return;
      const b = v.dot(dir), disc = b * b - v.lengthSq() + R * R; // |g + t·dir − S| = R
      const t = disc < 0 ? -b : [-b - Math.sqrt(disc), -b + Math.sqrt(disc)].reduce((a, c) => (Math.abs(c) < Math.abs(a) ? c : a));
      g.addScaledVector(dir, t);
    });
    // and both on the handle itself, between the tie and its top end (never past either)
    [gR, gL].forEach((g) => { const a = g.clone().sub(head).dot(dir), c = Math.min(NOVICE_TOP - 0.07, Math.max(0.7, a)); if (c !== a) g.addScaledVector(dir, c - a); });
    novice.broom.position.copy(head); novice.broom.quaternion.setFromUnitVectors(up, dir);
    if (!settings.calmMotion && Math.random() < dt * 5) sweepDust(head, right.clone().multiplyScalar(Math.cos(novice.phase)), 1); // a light trickle along the stroke
    if (Math.floor(novice.phase / Math.PI) !== stroke) { W.sound.sweep(head.x, 0.1, head.z); sweepDust(head, right.clone().multiplyScalar(Math.cos(novice.phase)), 4); }
    const grips = [gR, gL];
    for (const l of fallenLeaves) { const u = l.userData; if (u.fall > 0 || u.fade >= 0) continue; if (Math.hypot(u.x - head.x, u.z - head.z) < 0.75) { u.fade = 0; u.vx = fwd.x * 0.8 + right.x * Math.cos(novice.phase) * 1.2; u.vz = fwd.z * 0.8 + right.z * Math.cos(novice.phase) * 1.2; } }
    const B = n.B, shape = handShape(n.obj); if (!shape || !B.LeftArm) return;
    waiBegin(B);
    if (B.Spine01) turnBone(B.Spine01, W._q2.setFromAxisAngle(side, 0.1)); // bent a little over the work
    [["neck", 0.1], ["Head", 0.12]].forEach(([b, a]) => { if (B[b]) turnBone(B[b], W._q2.setFromAxisAngle(side, a)); }); // watching the broom
    // each hand round the handle: the palm against it, the fingers curled round it and the thumb closed over (his
    // hands have finger bones); the lower hand from his right and behind, the upper from behind and above
    const sc = n.obj.getWorldScale(W._v1).y, gr = 0.03 * k; // (the handle's radius, and the palm)
    [["Right", grips[0], right.clone().multiplyScalar(0.6).addScaledVector(fwd, -0.8), new THREE.Vector3().addScaledVector(up, -1).addScaledVector(right, 0.8)],
     ["Left", grips[1], fwd.clone().multiplyScalar(-0.85).addScaledVector(up, 0.35).addScaledVector(side, 0.2), new THREE.Vector3().addScaledVector(up, -1).addScaledVector(side, 0.7)]].forEach(([s, p, from, pole]) => {
      const hs = shape[s]; if (!hs) return;
      // the hand round the handle: the palm toward it, the fingers round it (the hands are mirror images), the back of
      // the hand out along oN; the knuckles run along the handle, the thumb toward either end of it (sign)
      const grip = (oN, sign) => {
        const fg = new THREE.Vector3().crossVectors(oN, dir).multiplyScalar((s === "Right" ? -1 : 1) * sign).normalize();
        return { outN: oN, Q: basisQuat(hs.finger, hs.palm, fg, oN.clone().negate()) };
      };
      const out0 = from.clone().addScaledVector(dir, -from.dot(dir)).normalize();      // a first guess at the back of the hand
      let { outN, Q } = grip(out0, 1);
      // where round the handle the hand goes: wherever its wrist is nearest straight (the hand as it rests on the forearm),
      // so the wrist is neither bent back nor wrung (the forearm's own turn comes from his animation)
      const restQ = (restPose(n.obj) || {})[s + "Hand"];
      if (restQ) {
        armTo(B, s, p, Q, pole, 1);
        const foreInv = B[s + "ForeArm"].getWorldQuaternion(new THREE.Quaternion()).invert();
        let best = Infinity;
        for (const sign of [1, -1]) for (let i = 0; i < 24; i++) {
          const c = grip(out0.clone().applyAxisAngle(dir, i * Math.PI / 12), sign), dev = foreInv.clone().multiply(c.Q).angleTo(restQ);
          if (dev < best) { best = dev; outN = c.outN; Q = c.Q; }
        }
      }
      const centroid = hs.points.reduce((acc, q) => acc.add(q), new THREE.Vector3()).multiplyScalar(1 / hs.points.length).applyQuaternion(Q).multiplyScalar(sc);
      // placed, closed, then moved by however far the hollow of the fist ended up from the handle (twice: exact)
      let target = p.clone().addScaledVector(outN, gr).sub(centroid);
      for (let it = 0; it < 3; it++) {
        armTo(B, s, target, Q, pole, 1); gripFingers(B, s, 1);
        if (!B[s + "HandMiddle1"] || !B[s + "HandMiddle3"]) break;
        const hollow = B[s + "HandMiddle1"].getWorldPosition(new THREE.Vector3()).add(B[s + "HandMiddle3"].getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
        const err = p.clone().addScaledVector(outN, GRIP_HOLLOW).sub(hollow);
        if (err.length() < 0.004) break; target.add(err);
      }
    });
    waiMark(B);
  }

  // The temple cat (วิเชียรมาศ), a Siamese. She sleeps curled up on the end of the library's step; now and then she wakes,
  // stretches (front legs far forward, hindquarters up), and wanders the lawn before the library, stopping to sit a
  // while at each place, then goes back to her spot and curls up again. She can be petted at any time (walk up to
  // her and press E): she sits for it (or stays curled if asleep) and purrs (when the sound is on); a petted
  // sleeping cat wakes afterwards. Four models of the same cat, one per pose, change over with a short fade; her
  // walk, like the dog's, is done on the graphics card (legs, a swaying tail).

  return { loadNpc, lane, laneStep, novice, NOVICE_TOP, noviceStep };
}
