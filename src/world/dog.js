// The temple dog: a scripted guide, not an AI. Where it goes (following the child a little ahead and to the side,
// sitting through ceremonies, waiting outside the shrine halls, keeping the sweeping novice company, being petted,
// its bed in the kuti) and what it does there (the rigged dog's clips: at ease, greeting, lying down, sleeping).
// world.js gives it the scene and the temple it lives in; `now()` hands over what changes from moment to moment
// (the child being steered, the camera's turn, the ceremony under way).
import * as THREE from "three";
import { settings } from "./settings.js";
import { loadGlb, propLoader, loadProp, fitTo } from "./assets.js";

export const DOG_LIE = 4.5; // after being petted it lies down until this many seconds in

export function createDog(w) {
  const { scene, M, MAT, ponds, novice, salas, night, PAVING, DOG_WAITS, dogKeepOut, insideHall, groundAt, onPath, collide, fromPlayer, fromPlayerXZ } = w;
  const addLids = (...a) => w.addLids(...a), dogCrown = () => w.dogCrown(), kraapState = (t) => w.kraapState(t);
  let pet = null; // (the petting under way: set from now() each frame)
  const dog = { obj: new THREE.Group(), x: 3, z: 90, y: 0, yaw: Math.PI };
  {
    const fur = M(0xd9a35a), light = M(0xf3d29c), dark = M(0x3a2414), collar = M(0x3f8f5a);
    const b = (geo, m, x, y, z) => { const mm = new THREE.Mesh(geo, m); mm.position.set(x, y, z); mm.castShadow = true; dog.obj.add(mm); return mm; };
    b(new THREE.BoxGeometry(0.9, 0.8, 1.6), fur, 0, 0.95, 0);
    [[-0.3, 0.55], [0.3, 0.55], [-0.3, -0.55], [0.3, -0.55]].forEach(([x, z]) => b(new THREE.BoxGeometry(0.28, 0.6, 0.28), fur, x, 0.3, z));
    b(new THREE.BoxGeometry(0.8, 0.75, 0.75), fur, 0, 1.6, 0.85);
    b(new THREE.BoxGeometry(0.5, 0.35, 0.4), light, 0, 1.45, 1.3);
    b(new THREE.BoxGeometry(0.16, 0.12, 0.08), dark, 0, 1.58, 1.52);
    [-0.22, 0.22].forEach((x) => b(new THREE.BoxGeometry(0.1, 0.1, 0.05), dark, x, 1.78, 1.24));
    [-0.42, 0.42].forEach((x) => b(new THREE.BoxGeometry(0.15, 0.5, 0.35), M(0xb07a3a), x, 1.75, 0.8));
    b(new THREE.BoxGeometry(0.85, 0.12, 0.8), collar, 0, 1.25, 0.85);
    b(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 10), MAT.gold, 0, 1.12, 1.25).rotation.x = Math.PI / 2;
    dog.tail = b(new THREE.BoxGeometry(0.18, 0.18, 0.7), fur, 0, 1.25, -1);
    dog.tail.rotation.x = -0.6;
    dog.obj.visible = settings.guide !== false;
    scene.add(dog.obj);
    // the temple dog from the entrance artwork, as a 3D model (the block dog stays if it can't load)
    // The temple dog with a skeleton and real dog clips (dog-rig.glb: the classic model, rigged with the skeleton and
    // clips of Jack, the author's terrier; built by .dev/dogrig). If it can't load, the unrigged model walks by shader.
    loadGlb(propLoader, "assets/models/dog-rig.glb").then((g) => {
      if (!g) { loadClassicDog(); return; }
      const obj = g.scene;
      dog.obj.children.forEach((c) => { c.visible = false; });
      obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
      dog.lids = addLids(obj, "dog-rig");
      const m = fitTo(obj, 1.7); // (faces +z already)
      dog.obj.add(m); dog.model = m;
      const mixer = new THREE.AnimationMixer(obj), A = {};
      g.animations.forEach((c) => { const a = mixer.clipAction(c); if (/_(down|up)$|^(shake|head_tilt|yawn|stretch|give_paw|greeting|sit_scratch)$/.test(c.name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } A[c.name] = a; });
      const B = {}; obj.traverse((o) => { if (o.isBone) B[o.name] = o; });
      dog.rig = { mixer, A, B, pose: "stand", cur: null, busy: 0, then: null, act: null, actT: 0, easeT: 0, nextAct: 3, mesh: obj.getObjectByProperty("isSkinnedMesh", true) };
      dog.obj.updateMatrixWorld(true); dogCrown();
      dogPlay("idle", 0);
    });
  }
  function loadClassicDog() {
    loadProp("dog").then((src) => {
      if (!src) return;
      dog.obj.children.forEach((c) => { c.visible = false; });
      src.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        // the model has no skeleton, so the walk is done on the graphics card (its shadow walks too)
        o.material = o.material.clone(); animateDog(o.material);
        o.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); animateDog(o.customDepthMaterial);
      });
      dog.lids = addLids(src, "dog");
      const m = fitTo(src, 1.7); m.rotation.y = -Math.PI / 2; // the model faces sideways; turn it to walk head-first
      dog.obj.add(m); dog.model = m;
    });
  }
  // What the rigged dog does. Where it goes is decided as before (following him, sitting through ceremonies, waiting
  // outside the shrine halls, being petted); the rig shows it, and when he stands still nearby the dog is at ease and
  // goes about a dog's own business, more relaxed the longer he stays: it looks about, sniffs, yawns, stretches, shakes,
  // tilts its head, now and then chases its tail; then sits (and scratches), lies down, and in the end rolls onto its
  // side or its back, or dozes. It drinks when it is at the edge of a pond, greets him when he comes back after a while,
  // may roll onto its back for him after being petted, and sleeps in its bed in the kuti when he is there (or at night
  // near it). Each lying or sitting pose has its own way down and up; a dog that is down gets up before it walks.
  const DOG_WALK = 2.19, DOG_TROT = 4.89, DOG_RUN = 9.5; // world units a second at which the walk, trot and run keep the paws planted
  const DOG_POSES = { sit: ["sit_down", "sit", "sit_up"], lie: ["lie_down", "lie", "lie_up"], sleep: ["lie_down", "sleep", "lie_up"], belly: ["belly_down", "belly", "belly_up"], side: ["side_down", "side", "side_up"], bow: ["play_bow_down", "play_bow", "play_bow_up"] };
  function dogPlay(name, fade = 0.25) {
    const R = dog.rig, a = R && R.A[name]; if (!a) return false; if (R.cur === a) return true;
    a.reset().setEffectiveWeight(1).play();
    if (R.cur) R.cur.crossFadeTo(a, fade, false); else a.fadeIn(fade);
    R.cur = a; R.busy = a.loop === THREE.LoopOnce ? a.getClip().duration - 0.05 : 0;
    return true;
  }
  // a standing activity: a clip for a while (a one-off clip lasts as long as it takes)
  function dogAct(name, secs) { const R = dog.rig; if (!R.A[name]) return; R.act = name; R.actT = secs || (R.A[name].loop === THREE.LoopOnce ? R.A[name].getClip().duration : 3); dogPlay(name, 0.3); }
  const dogHolds = () => dog.rig && (dog.rig.pose !== "stand" || dog.rig.busy > 0 || dog.rig.hold > 0); // down, getting up, or greeting: not yet ready to walk
  function dogEasePick(R) {
    const t = R.easeT, calm = settings.calmMotion, r = Math.random();
    const nearWater = ponds.some((p) => Math.abs(Math.hypot(dog.x - p.x, dog.z - p.z) - p.r) < 1.3);
    if (R.pose === "stand") {
      if (nearWater && r < 0.5) { const p = ponds.find((q) => Math.abs(Math.hypot(dog.x - q.x, dog.z - q.z) - q.r) < 1.3); dog.yaw = Math.atan2(p.x - dog.x, p.z - dog.z); dogAct("drink", 5); return 6; }
      if (t > 26) { R.easePose = calm ? "lie" : r < 0.45 ? "lie" : r < 0.75 ? "side" : r < 0.9 ? "belly" : "sleep"; return 8; }
      if (t > 14 && r < 0.6) { R.easePose = "sit"; return 6 + Math.random() * 6; }
      const pick = calm ? ["look_around", "sniff", "yawn"] : ["look_around", "sniff", "sniff", "yawn", "stretch", "shake", "head_tilt", "chase_tail"];
      const a = pick[Math.floor(Math.random() * pick.length)];
      if (a === "chase_tail" && Math.random() < 0.6) { dogAct("look_around", 4); return 5; } // (rarely)
      dogAct(a, a === "look_around" ? 4 + Math.random() * 3 : a === "sniff" ? 4 : a === "chase_tail" ? 4 : 0);
      return (R.actT || 3) + 1.5 + Math.random() * 3;
    }
    if (R.pose === "sit") { if (!calm && r < 0.35 && R.A.sit_scratch) { dogPlay("sit_scratch", 0.2); R.then = "sit"; return 7; } if (t > 26) { R.easePose = r < 0.5 ? "lie" : "side"; return 8; } return 5; }
    if (R.pose === "lie" && t > 45 && r < 0.5) { R.easePose = "sleep"; return 20; }
    return 8;
  }
  function dogRigStep(dt, speed) {
    const R = dog.rig; if (!R) return;
    R.busy = Math.max(0, R.busy - dt); R.hold = Math.max(0, (R.hold || 0) - dt);
    if (dog.greet && (dog.greetT = (dog.greetT || 0) + dt) > 12) { dog.greet = 0; dog.greetT = 0; } // (it never reached him)
    // just petted: now and then it rolls onto its back for a belly rub
    const petNow = pet.who === "dog" ? pet.phase : null;
    if (R.petWas === "on" && !petNow && !settings.calmMotion && Math.random() < 0.5) { R.easePose = "belly"; R.easeT = Math.max(R.easeT, 20); R.nextAct = 6; R.bellyFor = 10; }
    R.petWas = petNow;
    if (R.bellyFor > 0 && (R.bellyFor -= dt) <= 0 && R.easePose === "belly") { R.easePose = "stand"; R.nextAct = 3; }
    // where it is: its bed (it lies a little higher, on the cushion)
    const bed = dog.bedAt && Math.hypot(dog.x - dog.bedAt.x, dog.z - dog.bedAt.z) < 0.5;
    // the pose it should be in
    let want = "stand";
    if (speed > 0.5) want = "stand";
    else if (dogAnim.lie.value > 0.5) want = R.lieKind || (R.lieKind = Math.random() < 0.5 && !settings.calmMotion ? "belly" : "lie"); // after petting: down, or onto its back
    else if (dogAnim.sit.value > 0.5) want = "sit";
    else if (bed) want = "sleep";
    else if (dog.wantGo) want = "stand";
    else if (dog.atEase) want = R.easePose || "stand";
    if (dogAnim.lie.value < 0.2) R.lieKind = null;
    if (!dog.atEase) { R.easeT = 0; R.easePose = null; R.nextAct = 2 + Math.random() * 3; }
    if (!R.busy) {
      if (R.then) { dogPlay(R.then, 0.2); R.then = null; }
      else if (want !== R.pose) {
        if (R.pose !== "stand" && want !== "stand" && DOG_POSES[R.pose][0] === DOG_POSES[want][0]) { dogPlay(DOG_POSES[want][1], 1.2); R.pose = want; } // (lying to dozing: it just settles)
        else if (R.pose !== "stand") { dogPlay(DOG_POSES[R.pose][2], 0.2); R.pose = "stand"; R.then = null; }
        else { dogPlay(DOG_POSES[want][0], 0.2); R.then = DOG_POSES[want][1]; R.pose = want; R.act = null; }
      } else if (R.pose === "stand") {
        if (speed > 0.5) { R.act = null; dogPlay(speed > DOG_RUN * 0.8 ? "run" : speed > 3.6 ? "trot" : "walk", 0.2); }
        else if (dog.greet && fromPlayer(dog) < 7.5) { dog.greet = 0; R.hold = 2.4; R.act = null; if (settings.calmMotion) dogAct("wag", 2); else if (Math.random() < 0.5) dogAct("happy_dance", 2.4); else { dogPlay("play_bow_down", 0.2); R.then = "play_bow_up"; } }
        else if (R.act && (R.actT -= dt) > 0) { /* busy with it */ }
        else { R.act = null; dogPlay("idle", 0.35); }
      }
    }
    // at ease: a new activity now and then
    if (dog.atEase && speed <= 0.5 && !R.busy && !R.act) { R.easeT += dt; if ((R.nextAct -= dt) <= 0) R.nextAct = dogEasePick(R); }
    else if (dog.atEase) R.easeT += dt;
    if (R.cur === R.A.walk) R.cur.timeScale = THREE.MathUtils.clamp(speed / DOG_WALK, 0.6, 1.8);
    else if (R.cur === R.A.trot) R.cur.timeScale = THREE.MathUtils.clamp(speed / DOG_TROT, 0.7, 2.0);
    else if (R.cur === R.A.run) R.cur.timeScale = THREE.MathUtils.clamp(speed / DOG_RUN, 0.7, 1.6);
    else if (R.cur) R.cur.timeScale = 1;
    if (dog.lids) dog.lids.want = R.pose === "sleep" || (R.pose === "side" && R.easeT > 40) ? 1 : 0;
    dog.model.position.y = bed ? 0.22 : 0;
    R.mixer.update(dt * (settings.calmMotion ? 0.85 : 1));
  }

  // A trotting walk for the dog model. In the model's own space the head points to +x, it stands
  // from y = -0.63 (paws) to 0.63 (ears), front legs sit near x = 0.6, back legs near x = -0.3 and the
  // tail curls up behind x = -0.55. Diagonal legs swing together; the tail wags slowly and widely, a little faster when walking.
  const dogAnim = { phase: { value: 0 }, walk: { value: 0 }, time: { value: 0 }, wag: { value: 1 }, wagPhase: { value: 0 }, sit: { value: 0 }, lie: { value: 0 }, nuzzle: { value: 0 } };
  function animateDog(mat) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uPhase = dogAnim.phase; sh.uniforms.uWalk = dogAnim.walk; sh.uniforms.uTime = dogAnim.time; sh.uniforms.uWag = dogAnim.wag; sh.uniforms.uWagPhase = dogAnim.wagPhase; sh.uniforms.uSit = dogAnim.sit; sh.uniforms.uLie = dogAnim.lie; sh.uniforms.uNuzzle = dogAnim.nuzzle;
      sh.vertexShader = "uniform float uPhase, uWalk, uTime, uWag, uWagPhase, uSit, uLie, uNuzzle;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        {
          const float HIP = -0.1, FEET = -0.634;
          float below = max(HIP - transformed.y, 0.0);                    // how far under the hip
          float legW = clamp(below / (HIP - FEET), 0.0, 1.0);
          float front = step(0.2, transformed.x), left = step(0.0, transformed.z);
          float off = 3.14159 * abs(front - left);                        // trot: diagonal pairs move together
          transformed.x += below * 0.5 * sin(uPhase + off) * uWalk;        // swing forward and back
          transformed.y += 0.07 * legW * legW * max(0.0, cos(uPhase + off)) * uWalk; // lift the paw on the way forward
          float tailW = clamp((-0.5 - transformed.x) / 0.4, 0.0, 1.0) * smoothstep(-0.15, 0.1, transformed.y);
          transformed.z += sin(uWagPhase) * mix(0.24, 0.32, uWalk) * tailW * tailW * uWag; // an unhurried, wide wag
          float headW = smoothstep(0.35, 0.6, transformed.x) * smoothstep(0.0, 0.3, transformed.y);
          transformed.y += sin(uPhase * 2.0) * 0.025 * uWalk * headW;
          // nuzzling: the head pushes up into the stroking hand
          transformed.y += (0.5 + 0.5 * sin(uTime * 5.0)) * 0.05 * uNuzzle * headW;
          transformed.x += (0.5 + 0.5 * sin(uTime * 5.0)) * 0.02 * uNuzzle * headW;
          // lying down: the body comes down to the ground, the front legs reach forward and the hind legs fold back
          // flat beside it; the head stays up
          if (uLie > 0.0) {
            float drop = (HIP - FEET) * 0.85 * uLie * (1.0 - 0.6 * headW);
            transformed.y = max(FEET + 0.012, transformed.y - drop);
            transformed.x += legW * mix(-0.22, 0.32, front) * uLie;
            transformed.z *= 1.0 + 0.12 * legW * uLie;
          }
          // sitting: the body tips back around the front paws so the haunches come down to the ground;
          // the front legs stay upright (less tip toward the paws); each hind leg folds under the haunch, its
          // paw resting flat on the ground in front of it (rather than being tipped into the ground)
          if (uSit > 0.0) {
            float th = 0.5 * uSit * (1.0 - front * legW);
            float cs = cos(th), sn = sin(th);
            if (front < 0.5 && legW > 0.0) {
              vec2 hv = vec2(transformed.x - 0.6, HIP - FEET);                  // where the tipped body puts this leg's hip
              float hx = 0.6 + hv.x * cs - hv.y * sn, hy = FEET + hv.x * sn + hv.y * cs;
              float fx = hx + legW * 0.34, fy = max(FEET + 0.03, mix(max(hy, FEET + 0.1), FEET + 0.035, legW)); // folded forward
              transformed.x = mix(transformed.x, fx, uSit);
              transformed.y = mix(transformed.y, fy, uSit);
            } else {
              vec2 dv = vec2(transformed.x - 0.6, transformed.y - FEET);
              transformed.x = 0.6 + dv.x * cs - dv.y * sn;
              transformed.y = max(FEET + 0.01, FEET + dv.x * sn + dv.y * cs);
            }
          }
        }`);
    };
  }

  // each frame: where the dog wants to be, walking there, and the rig's clips
  const _bed = new THREE.Vector3(), _loc = new THREE.Vector3(), _mid = new THREE.Vector3(), _door = new THREE.Vector3(), bedSpot = { x: 0, z: 0 }; // (reused: no garbage each frame)
  function dogStep(dt) {
    const now = w.now(), { player, camYaw, sit, kraap, alms, feed, merit } = now; pet = now.pet;
      // the dog follows a little behind
      if (dog.obj.visible) {
        // stay ahead-left of the player as seen from the camera, so it never blocks the view
        const fx2 = -Math.sin(camYaw), fz2 = -Math.cos(camYaw), rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
        let bx = player.x + fx2 * 1.4 - rx * 2.6, bz = player.z + fz2 * 1.4 - rz * 2.6;
        // during the ceremonies (sitting, paying respect, Kathina, giving alms and its wai) the dog sits at his left side, facing the same way
        const ceremony = sit.on || kraap.t >= 0 || alms.t >= 0 || feed.t >= 0 || merit.t >= 0;
        if (ceremony) {
          // beside where he will be for the whole ceremony (the bowing spot, the spot before the monk), so the dog
          // sits down once and stays down while he steps up or moves back on his knees
          const k = kraap.t >= 0 ? kraap : null, al = !k && alms.t >= 0 ? alms : null, fd = feed.t >= 0 ? feed : merit.t >= 0 ? { stand: merit.spot, faceYaw: merit.faceYaw } : null;
          const at = k ? ((k.kathin || k.merit) && k.keys ? (k.kathin || k.merit).far : k.spot) : al ? al.spot : fd ? fd.stand : null;
          const ax = at ? at.x : player.x, az = at ? at.z : player.z;
          const ay = k && k.faceYaw != null ? k.faceYaw : al ? al.faceYaw : fd ? fd.faceYaw : player.yaw;
          bx = ax + Math.cos(ay) * 1.5 + Math.sin(ay) * 0.2; bz = az - Math.sin(ay) * 1.5 + Math.cos(ay) * 0.2;
        }
        // the shrine halls (the Learning Hall, where the monks sit, and the Universal Hall) are no place for a dog: it waits outside by the steps
        { const inside = dogKeepOut(dog.x, dog.z); if (inside) { const w = DOG_WAITS.get(inside); dog.x = w.x; dog.z = w.z; } } // (arrived inside some other way)
        const waitHall = dogKeepOut(bx, bz), waiting = !!waitHall, waitAt = waitHall && DOG_WAITS.get(waitHall);
        if (waiting) { bx = waitAt.x; bz = waitAt.z; }
        // after a while waiting, it trots off to keep the sweeping novice company (by day), walking at his side and
        // sitting when he stops; when the child comes out it comes back
        dog.waitT = waiting ? (dog.waitT || 0) + dt : 0;
        const withNovice = waiting && dog.waitT > 15 && novice.n && novice.n.holder.visible;
        if (withNovice) { const hp = novice.n.holder.position, ny = novice.n.holder.rotation.y; bx = hp.x + Math.cos(ny) * 1.3 - Math.sin(ny) * 0.4; bz = hp.z - Math.sin(ny) * 1.3 - Math.cos(ny) * 0.4; }
        // being petted: it comes and sits at his right side; afterwards it lies down there for a moment
        const petting = pet.who === "dog" ? pet.phase : null;
        if (petting === "call" || petting === "on") { bx = pet.spot.x; bz = pet.spot.z; }
        else if (petting === "after") { bx = dog.x; bz = dog.z; }
        // (the rigged dog) its bed in the kuti: there while he is in or at the kuti, and at night near it; and at ease:
        // when he stands still nearby it stays where it is, rather than following every turn of the camera
        const pv = dt > 0 && dog.px != null ? fromPlayerXZ(dog.px, dog.pz) / dt : 0; dog.px = player.x; dog.pz = player.z;
        dog.still = pv < 0.4 ? (dog.still || 0) + dt : 0;
        const free = !ceremony && !waiting && !petting && !withNovice;
        dog.bedAt = null;
        if (dog.rig && free && salas.care) {
          const c = salas.care, cd = fromPlayer(c.g.position);
          if (cd < Math.max(c.W, c.D) / 2 + 1.5 || (night.on && cd < 14)) {
            const b = c.g.localToWorld(_bed.set(2.6, 0, -2)); bedSpot.x = b.x; bedSpot.z = b.z; dog.bedAt = bedSpot; bx = b.x; bz = b.z;
            if (!insideHall(dog.x, dog.z)) { // in by the door, round the kuti if it is behind or beside it
              const L = c.g.worldToLocal(_loc.set(dog.x, 0, dog.z)), side = c.W / 2 + 1.3, front = c.D / 2 + 1.2, mid = c.g.worldToLocal(_mid.set(0, 0, 0)), sg = mid.x < 0 ? -1 : 1; // (round the side toward the temple's middle, away from its wall)
              const wp = L.z > c.D / 2 + 0.8 ? _door.set(0, 0, c.D / 2 + 0.6) : Math.abs(L.x - sg * side) > 0.5 ? _door.set(sg * side, 0, Math.min(L.z, front)) : _door.set(sg * side, 0, front);
              const door = c.g.localToWorld(wp); if (Math.hypot(dog.x - door.x, dog.z - door.z) > 0.7 || L.z <= c.D / 2 + 0.8) { bx = door.x; bz = door.z; }
            }
          }
        }
        if (dog.rig && !dog.bedAt && salas.care && insideHall(dog.x, dog.z)) { // in the kuti, and he is elsewhere: out by the door first
          const c = salas.care, L = c.g.worldToLocal(_loc.set(dog.x, 0, dog.z));
          if (Math.abs(L.x) < c.W / 2 + 0.2 && Math.abs(L.z) < c.D / 2 + 0.2) { const out = c.g.localToWorld(_door.set(0, 0, c.D / 2 + 1.2)); bx = out.x; bz = out.z; }
        }
        dog.atEase = !!dog.rig && free && !dog.bedAt && dog.still > 1.2 && fromPlayer(dog) < 6;
        if (dog.atEase) { bx = dog.x; bz = dog.z; }
        // coming back to him after waiting a while outside a hall: it greets him
        if (waiting) dog.waitedFor = dog.waitT; else if (dog.waitedFor > 8) { dog.greet = 1; dog.waitedFor = 0; } else dog.waitedFor = 0;
        const ddx = bx - dog.x, ddz = bz - dog.z, dd = Math.hypot(ddx, ddz);
        dog.wantGo = dd > 0.4;
        const wantSit = (ceremony || waiting || petting === "call" || petting === "on") && dd < 0.5;
        const wantLie = petting === "after" && pet.t > 0.5 && pet.t < DOG_LIE;
        dogAnim.sit.value += ((wantSit && !wantLie ? 1 : 0) - dogAnim.sit.value) * Math.min(1, dt * 3);
        dogAnim.lie.value += ((wantLie ? 1 : 0) - dogAnim.lie.value) * Math.min(1, dt * 2.2);
        dogAnim.nuzzle.value += ((petting === "on" && kraap.t >= 0 && kraapState(kraap.t).reach > 0.6 ? 1 : 0) - dogAnim.nuzzle.value) * Math.min(1, dt * 3);
        const dogFree = dogAnim.sit.value < 0.15 && dogAnim.lie.value < 0.15 && !dogHolds(); // a sitting or lying dog gets up before it walks
        dog.moving = dd > 0.4 && dogFree;
        let dogSpeed = 0;
        if (wantLie) { let dy = pet.yaw - dog.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); dog.yaw += dy * Math.min(1, dt * 2.5); } // lies down alongside him, where it sat
        if (dog.bedAt && dd < 0.5) { let dy = -Math.PI / 2 + (salas.care ? salas.care.g.rotation.y : 0) - dog.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); dog.yaw += dy * Math.min(1, dt * 2); }
        if (wantSit) { let dy = (withNovice ? novice.n.holder.rotation.y : waiting ? waitAt.yaw : petting ? pet.yaw : player.yaw) - dog.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); dog.yaw += dy * Math.min(1, dt * 4); }
        if (dd > 0.4 && dogFree) { const st = Math.min(dd, dt * (dd > 6 ? 12 : 6)); dogSpeed = dt > 0 ? st / dt : 0; const [nx, nz] = collide(dog.x + ddx / dd * st, dog.z + ddz / dd * st); if (!dogKeepOut(nx, nz)) { dog.x = nx; dog.z = nz; } dog.yaw = Math.atan2(ddx, ddz); }
        // walk cycle: about one stride per 1.2 m; the legs ease in and out of walking
        dogAnim.phase.value = (dogAnim.phase.value + dt * dogSpeed * 5.2) % (Math.PI * 200); // kept small so it stays precise
        if (!Number.isFinite(dogAnim.phase.value)) dogAnim.phase.value = 0;
        dogAnim.walk.value += ((dogSpeed > 0.5 ? 1 : 0) - dogAnim.walk.value) * Math.min(1, dt * 6);
        // the wag's speed changes with the walk, so its phase is added up here: time × a changing speed would whip the tail
        dogAnim.wagPhase.value = (dogAnim.wagPhase.value + dt * (4.2 + 2.8 * dogAnim.walk.value)) % (Math.PI * 2);
        dogAnim.time.value += dt; dogAnim.wag.value = (settings.calmMotion ? 0.4 : 1) * (petting ? 1.3 : 1); // wagging harder while petted
        dog.obj.position.set(dog.x, groundAt(dog.x, dog.z) + (onPath(dog.x, dog.z) && !insideHall(dog.x, dog.z) ? PAVING : 0), dog.z); dog.obj.rotation.y = dog.yaw; // paws on the paving, not in it
        if (!settings.calmMotion) dog.tail.rotation.y = Math.sin(performance.now() / 160) * 0.6;
      }
    if (dog.rig) { // its speed as it actually moved this frame (some scripted moves place it directly), a little smoothed
      const R = dog.rig, mv = R.lx == null || dt <= 0 ? 0 : Math.hypot(dog.x - R.lx, dog.z - R.lz) / dt; R.lx = dog.x; R.lz = dog.z;
      R.v = mv > 40 ? 0 : (R.v || 0) + (mv - (R.v || 0)) * Math.min(1, dt * 10); // (a jump of many metres is a teleport, not a run)
      dogRigStep(dt, R.v);
    }
    else if (dog.model) dog.model.position.y = Math.abs(Math.sin(dogAnim.phase.value)) * 0.035 * dogAnim.walk.value; // a light bounce in step
  }

  return { dog, dogAnim, dogHolds, dogStep };
}
