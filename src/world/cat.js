// The temple cat: she sleeps in a quiet spot, wakes, stretches, and wanders from one resting place to the next
// (sitting a while at each), away from the paths and the water; children can kneel and stroke her.
// world.js hands over the temple she lives in; W.name reads what changes (the child steered, the petting under way).
import * as THREE from "three";
import { loadProp, fitTo } from "./assets.js";

export function createCat(W) {
  const { addLids, blockers, colliders, fromPlayer, groundAt, insideHall, petBusy, ponds, putBroomBack, salas, scene, startKneelingOffering } = W;
  const CAT_POSES = { sleep: ["cat-sleep", 0.42], stretch: ["cat-stretch", 0.62], sit: ["cat-sit", 0.86], walk: ["cat-walk", 0.74] }; // model, height
  const CAT_TURN = { sleep: 0, stretch: 0, sit: 0, walk: 0 }; // each model's turn so that her head points along +z
  const catAnim = { phase: { value: 0 }, walk: { value: 0 }, time: { value: 0 } };
  const cat = { state: "sleep", t: 0, wakeAt: 25 + Math.random() * 30, x: 0, z: 0, yaw: 0, poses: {}, cur: null, fade: null, route: [], stops: 0, sitFor: 0, purr: 0, petAsleep: false, col: { x: 0, z: 0, r: 0.4 }, home: null, edge: null };
  colliders.push(cat.col);
  // her spot: the end of the library's step, in the sun and in full view (or, if that is taken, the first clear place
  // at the foot of the step)
  function catHome() {
    const h = salas.library;
    for (const [lx, lz] of [[1.9, 1.2], [-1.9, 1.2], [3.2, 1.25], [-3.2, 1.25], [3.8, 1.6], [-3.8, 1.6]]) {
      const [x, z] = h.toWorld(lx, h.D / 2 + lz), [ex, ez] = h.toWorld(lx, h.D / 2 + lz + 1.4);
      if (catClear(x, z) && catClear(ex, ez)) return { home: { x, z, yaw: h.g.rotation.y + Math.sign(lx) * 1.9 }, edge: { x: ex, z: ez } };
    }
    const [x, z] = h.toWorld(3.2, h.D / 2 + 1.4), [ex, ez] = h.toWorld(3.2, h.D / 2 + 2.6);
    return { home: { x, z, yaw: h.g.rotation.y + 1.9 }, edge: { x: ex, z: ez } };
  }
  // a walk on the graphics card: legs swing in diagonal pairs, the tail sways; measured from the model itself
  function animateCat(mat, P) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uPhase = catAnim.phase; sh.uniforms.uWalk = catAnim.walk; sh.uniforms.uTime = catAnim.time;
      sh.vertexShader = "uniform float uPhase, uWalk, uTime;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        {
          const float HIP = ${P.hip.toFixed(4)}, FEET = ${P.feet.toFixed(4)}, AC = ${P.ac.toFixed(4)}, LC = ${P.lc.toFixed(4)}, S = ${P.s.toFixed(1)}, L = ${P.len.toFixed(4)};
          float along = (transformed.${P.ax} - AC) * S;                   // toward the head
          float below = max(HIP - transformed.y, 0.0), legW = clamp(below / (HIP - FEET), 0.0, 1.0);
          float front = step(0.0, along), left = step(LC, transformed.${P.lat});
          float off = 3.14159 * abs(front - left);
          transformed.${P.ax} += S * below * 0.4 * sin(uPhase + off) * uWalk;
          transformed.y += 0.12 * (HIP - FEET) * legW * legW * max(0.0, cos(uPhase + off)) * uWalk;
          float tailW = smoothstep(0.28 * L, 0.5 * L, -along) * step(HIP, transformed.y);
          transformed.${P.lat} += sin(uTime * 1.6) * 0.07 * L * tailW * tailW; // the tail sways slowly, always
        }`);
    };
  }
  function catLoad() {
    Object.assign(cat, catHome()); cat.x = cat.home.x; cat.z = cat.home.z; cat.yaw = cat.home.yaw;
    Object.entries(CAT_POSES).forEach(([k, [file, H]]) => loadProp(file).then((src) => {
      if (!src) return;
      const copy = src.clone(), mats = [];
      copy.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true; o.material = o.material.clone(); mats.push(o.material);
        if (k === "walk") { // measure her for the walk
          o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox, pos = o.geometry.attributes.position;
          const xs = b.max.x - b.min.x, zs = b.max.z - b.min.z, alongX = xs >= zs;
          // the head end is the end whose highest point is furthest from the middle along the body (the ears, not the tail)
          const ax = alongX ? "x" : "z", lat = alongX ? "z" : "x", get = (i) => (alongX ? pos.getX(i) : pos.getZ(i));
          const ac = alongX ? (b.min.x + b.max.x) / 2 : (b.min.z + b.max.z) / 2, lc = alongX ? (b.min.z + b.max.z) / 2 : (b.min.x + b.max.x) / 2;
          let hi = -Infinity, at = 0; for (let i = 0; i < pos.count; i += 7) if (pos.getY(i) > hi) { hi = pos.getY(i); at = get(i); }
          const s = CAT_HEAD_SIGN || Math.sign(at - ac) || 1;
          const P = { hip: b.min.y + 0.36 * (b.max.y - b.min.y), feet: b.min.y, ac, lc, ax, lat, s, len: Math.max(xs, zs) };
          CAT_TURN.walk = alongX ? -Math.PI / 2 * s : (s > 0 ? 0 : Math.PI); // head along +z
          animateCat(o.material, P);
          o.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); animateCat(o.customDepthMaterial, P);
        }
      });
      addLids(copy, file); // (asleep, stretching and yawning, her eyes are shut in the model itself)
      const g = fitTo(copy, H); g.rotation.y = CAT_TURN[k]; const g2 = new THREE.Group(); g2.add(g); g2.visible = false; scene.add(g2);
      cat.poses[k] = { g: g2, mats, H };
      if (k === cat.state || (k === "sleep" && !cat.cur)) catShow(cat.state, true);
    }));
  }
  const CAT_HEAD_SIGN = 0; // (0: worked out from the model)
  // change pose with a short fade
  function catShow(k, now = false) {
    const to = cat.poses[k] || cat.poses.walk || cat.poses.sleep; if (!to || to === cat.cur) return;
    const from = cat.cur; cat.cur = to; to.g.visible = true;
    if (now || !from) { if (from) from.g.visible = false; to.mats.forEach((m) => { m.transparent = false; m.opacity = 1; }); cat.fade = null; return; }
    cat.fade = { from, to, t: 0 };
    [...from.mats, ...to.mats].forEach((m) => { m.transparent = true; });
  }
  // where she may walk: clear of everything that stands (checked along the way), off the paths' plants, on dry land
  function catClear(x, z) {
    for (const c of colliders) if (c !== cat.col && c.r > 0 && Math.hypot(x - c.x, z - c.z) < c.r + 0.45) return false;
    for (const b of blockers) { const lx = (x - b.x) * b.c - (z - b.z) * b.s, lz = (x - b.x) * b.s + (z - b.z) * b.c; if (Math.abs(lx) < b.hx + 0.4 && Math.abs(lz) < b.hz + 0.4) return false; }
    for (const q of ponds) if (Math.hypot(x - q.x, z - q.z) < q.r + 1) return false;
    return true;
  }
  function catLine(a, b) { const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / 0.3); for (let i = 1; i <= n; i++) { const u = i / n; if (!catClear(a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u)) return false; } return true; }
  let catSpots = null;
  function catPlan() {
    if (!catSpots) { // places on the lawn before the library where she likes to sit
      const h = salas.library; catSpots = [];
      for (let lx = -8; lx <= 8; lx += 1.6) for (let lz = 6.5; lz <= 13; lz += 1.6) { const [x, z] = h.toWorld(lx, lz); if (!insideHall(x, z) && catClear(x, z)) catSpots.push({ x, z }); }
    }
    // a few stops, each reachable in a straight line from the one before, then back to her spot
    const route = []; let at = cat.edge;
    for (let i = 0; i < 3; i++) {
      const near = catSpots.filter((p) => Math.hypot(p.x - at.x, p.z - at.z) > 1.5 && Math.hypot(p.x - at.x, p.z - at.z) < 7 && catLine(at, p));
      if (!near.length) break;
      const p = near[Math.floor(Math.random() * near.length)]; route.push({ ...p, sit: true }); at = p;
    }
    // home again (straight back to the veranda edge if she can, else the way she came)
    if (!catLine(at, cat.edge)) for (let i = route.length - 2; i >= 0; i--) route.push({ x: route[i].x, z: route[i].z });
    route.push({ ...cat.edge }, { ...cat.home, home: true });
    cat.route = [{ ...cat.edge }, ...route];
  }
  function catStep(dt) {
    catAnim.time.value += dt;
    if (cat.fade) { const f = cat.fade; f.t += dt / 0.35; const u = Math.min(1, f.t); f.from.mats.forEach((m) => { m.opacity = 1 - u; }); f.to.mats.forEach((m) => { m.opacity = u; }); if (u >= 1) { f.from.g.visible = false; f.to.mats.forEach((m) => { m.transparent = false; }); cat.fade = null; } }
    cat.t += dt; let speed = 0;
    const petted = W.pet.who === "cat" && (W.pet.phase === "call" || W.pet.phase === "on");
    if (petted) { if (cat.state !== "sleep") { cat.state = "sit"; catShow("sit"); } let dy = Math.atan2(W.player.x - cat.x, W.player.z - cat.z) - cat.yaw; if (cat.state !== "sleep") cat.yaw += Math.atan2(Math.sin(dy), Math.cos(dy)) * Math.min(1, dt * 3); }
    else if (cat.state === "sleep") { if (cat.t > cat.wakeAt && !W.night.on) { cat.state = "stretch"; cat.t = 0; catShow("stretch"); } }
    else if (cat.state === "stretch") { if (cat.t > 2.8) { catPlan(); cat.state = "walk"; cat.t = 0; catShow("walk"); } }
    else if (cat.state === "sit") { if (cat.t > cat.sitFor) { cat.state = "walk"; cat.t = 0; catShow("walk"); } }
    else if (cat.state === "walk") {
      const goal = cat.route[0];
      if (!goal) { cat.state = "sleep"; cat.t = 0; cat.wakeAt = 50 + Math.random() * 70; catShow("sleep"); }
      else {
        const dx = goal.x - cat.x, dz = goal.z - cat.z, d = Math.hypot(dx, dz);
        // someone in her way: she waits
        const block = fromPlayer(cat) < 1.1 || (W.dog.obj.visible && Math.hypot(W.dog.x - cat.x, W.dog.z - cat.z) < 1.2);
        if (d < 0.08) {
          cat.route.shift();
          if (goal.home) { cat.yaw = cat.home.yaw; cat.state = "sleep"; cat.t = 0; cat.wakeAt = 50 + Math.random() * 70; catShow("sleep"); }
          else if (goal.sit) { cat.state = "sit"; cat.t = 0; cat.sitFor = 6 + Math.random() * 9; catShow("sit"); }
        } else if (!block) {
          speed = Math.min(0.75, d / dt); cat.x += dx / d * speed * dt; cat.z += dz / d * speed * dt;
          let dy = Math.atan2(dx, dz) - cat.yaw; cat.yaw += Math.atan2(Math.sin(dy), Math.cos(dy)) * Math.min(1, dt * 6);
        }
      }
    }
    catAnim.walk.value += ((speed > 0.1 ? 1 : 0) - catAnim.walk.value) * Math.min(1, dt * 6);
    catAnim.phase.value = (catAnim.phase.value + dt * speed * 9) % (Math.PI * 200);
    const y = groundAt(cat.x, cat.z) + (insideHall(cat.x, cat.z) ? 0 : W.PAVING * 0.4);
    Object.entries(cat.poses).forEach(([k, p]) => {
      p.g.position.set(cat.x, y, cat.z); p.g.rotation.y = cat.yaw;
      if (k === "sleep") p.g.scale.set(1, 1 + Math.sin(catAnim.time.value * 1.7) * 0.03, 1);            // breathing
      if (k === "sit") p.g.scale.set(1, 1 + Math.sin(catAnim.time.value * 2.2) * 0.012 + cat.purr * Math.sin(catAnim.time.value * 50) * 0.004, 1);
      if (k === "stretch") { const u = Math.sin(Math.min(1, cat.t / 2.8) * Math.PI); p.g.scale.set(1, 1 - 0.04 * u, 1 + 0.07 * u); } // reaching out, then easing back
    });
    cat.col.x = cat.x; cat.col.z = cat.z;
    // purring while she is petted (only with the sound on)
    cat.purr += ((W.pet.who === "cat" && W.pet.phase === "on" ? 1 : 0) - cat.purr) * Math.min(1, dt * 2);
    W.sound.purr(cat.purr > 0.05 ? cat.purr : 0, cat.x, y + 0.3, cat.z);
  }
  // petting her: he kneels facing her, close enough to reach her back
  const CAT_PLACE = { id: "cat", icon: "🐈", th: "ลูบแมว", en: "Pet the cat", sub: ["แมววัด นั่งให้ลูบ", "The temple cat likes it"] };
  const CAT_PET_D = 1.05;
  function catNear() { return cat.cur && fromPlayer(cat) < 1.9 && !(W.pet.who === "cat" && W.pet.phase); }
  function startPetCat() {
    if (W.animalTaken("cat")) return;
    if (petBusy() || !cat.cur) return;
    if (W.broom.held) putBroomBack();
    const asleep = cat.state === "sleep", D = asleep ? 0.85 : CAT_PET_D;
    const a = Math.atan2(W.player.x - cat.x, W.player.z - cat.z), near = { x: cat.x + Math.sin(a) * D, z: cat.z + Math.cos(a) * D };
    W.pet.who = "cat"; W.pet.phase = "on"; W.pet.t = 0; W.pet.from = null; cat.petAsleep = cat.state === "sleep";
    if (cat.state === "walk") { cat.state = "sit"; catShow("sit"); }
    startKneelingOffering({ kind: "pet", near, far: near, faceYaw: a + Math.PI, lean: asleep ? 0.28 : 0 });
  }
  function catPetted() { // after petting: a sleeping cat wakes and stretches; a sitting one stays a moment, then goes on
    if (cat.petAsleep) { cat.state = "stretch"; cat.t = 0; catShow("stretch"); }
    else { cat.state = "sit"; cat.t = 0; cat.sitFor = 2 + Math.random() * 2; if (!cat.route.length) catPlan(); }
  }
  function catStroke(t) {
    const p = cat.cur || cat.poses.sleep, top = (p ? p.H : 0.4) * (cat.state === "sit" ? 0.86 : 0.9);
    const fx = Math.sin(cat.yaw), fz = Math.cos(cat.yaw), along = cat.state === "sit" ? -0.03 - 0.04 * Math.sin(t * 3.2) : -0.08 + 0.12 * Math.sin(t * 3.2);
    return new THREE.Vector3(cat.x + fx * along, groundAt(cat.x, cat.z) + top + 0.03, cat.z + fz * along);
  }
  catLoad();

  return { cat, catShow, catPlan, catStep, CAT_PLACE, catNear, startPetCat, catPetted, catStroke };
}
