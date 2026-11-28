import { assetUrl } from "./assets.js";
import * as THREE from "three";
import { tx } from "./settings.js";
import { smooth, basisQuat } from "./math.js";
import { esc, openDialog } from "./ui.js";

// The monks' meal (ถวายภัตตาหาร).
// Monks eat only between dawn and noon: in the main hall the three teachers have their morning meal (7:00–9:00) and
// the late-morning meal, ฉันเพล (11:00–12:00), where they sit. Each meal, a tray of food for each monk waits on a low
// table on the floor before the platform. The child offers each one (ประเคน): kneeling, lifting the tray with both
// hands, and the monk receiving it with both hands (a girl sets it on the cloth he lays out to receive it: women do
// not hand things to a monk directly). When all three are offered the child stays kneeling with a wai and the senior
// monk gives the blessing; then the monks eat, quietly and slowly, the plate in the left hand and a spoon in the right.
export function createMeal($w) {
  const { MAT, S, TRAY_GRIP, add, groundAt, salas, scene, startKathin } = $w;
  const MEAL_HOURS = [[7, 9], [11, 12]];
  const mealTime = () => { if ($w.mealForce != null) return $w.mealForce; const h = new Date().getHours(); return MEAL_HOURS.some(([a, b]) => h >= a && h < b); };
  const MEAL_RELEASE = 4.3, MEAL_TABLE = { x: 3.6, back: 2.6 }; // when the monk takes it; the low table: across, and before the platform edge
  // keys as the Kathina's: [t, kneel, chest wai, high wai, floor, bow, tray, lift, place, back, reach]
  const mealKeys = (last) => {
    const k = [[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0.6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [2.2, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0],            // kneeling, the tray in both hands
      [2.9, 1, 0, 0, 0, 0, 1, 0.35, 0, 0, 0],         // lifted a little, offered with respect
      [3.9, 1, 0, 0, 0, 0, 1, 0.35, 1, 0, 0], [4.6, 1, 0, 0, 0, 0, 1, 0.35, 1, 0, 0], // to the monk's hands (or onto his cloth)
      [5.3, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0], [6.0, 1, 1, 0, 0, 0.25, 0, 0, 0, 0, 0], [6.6, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0]]; // a wai, the head bowed
    let t = 6.6;
    if (last) { k.push([t + 0.6, 1, 1, 0, 0, 0.14, 0, 0, 0, 0, 0], [t + 0.6 + 11.6, 1, 1, 0, 0, 0.14, 0, 0, 0, 0, 0]); t += 12.2; } // kneeling for the blessing
    k.push([t + 1.5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    return k;
  };
  const riceMatM = S(0xf6f1e4, { roughness: 0.9 }), plateMat = S(0xf4efe6, { roughness: 0.35 }), curryMat = S(0xc7781f, { roughness: 0.7 }), greensMat = S(0x5b8a2f, { roughness: 0.8 }), soupMat = S(0xd9a441, { roughness: 0.3 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xdff1f7, roughness: 0.05, transparent: true, opacity: 0.55 });
  function mealTray() { // a round tray: a plate of rice, two dishes, a bowl of soup, a glass of water
    const g = new THREE.Group();
    add(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 28), MAT.gold, 0, 0.015, 0, g);
    const dish = (x, z, r, mat, h = 0.05) => { add(new THREE.CylinderGeometry(r, r * 0.75, h, 18), plateMat, x, 0.03 + h / 2, z, g); add(new THREE.CylinderGeometry(r * 0.85, r * 0.85, 0.012, 18), mat, x, 0.03 + h - 0.004, z, g, false); };
    add(new THREE.CylinderGeometry(0.12, 0.09, 0.025, 20), plateMat, -0.08, 0.043, 0.06, g); // the plate of rice
    const rice = add(new THREE.SphereGeometry(0.07, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), riceMatM, -0.08, 0.055, 0.06, g); rice.scale.y = 0.6;
    dish(0.13, 0.1, 0.07, curryMat); dish(0.12, -0.11, 0.065, greensMat); dish(-0.12, -0.13, 0.06, soupMat, 0.07);
    add(new THREE.CylinderGeometry(0.035, 0.03, 0.11, 12), glassMat, 0.0, 0.085, -0.17, g);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return g;
  }
  const mealCloth = () => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.012, 0.4), S(0xc9a46a, { roughness: 0.95 })); m.receiveShadow = true; return m; };
  const spoonGeo = new THREE.BoxGeometry(0.012, 0.012, 0.13), spoonMat = S(0xd8dce2, { metalness: 0.9, roughness: 0.25 });
  const meal = { on: false, table: null, blessed: false, eatAt: 0 };
  function mealSet(on) {
    const h = salas.learn; if (!h || !h.teachers || meal.on === on) return;
    meal.on = on; meal.blessed = false;
    for (const s of h.teachers) { if (s.meal) { [s.meal.tray, s.meal.cloth, s.meal.plate, s.meal.spoon].forEach((o) => o && o.parent && o.parent.remove(o)); s.meal = null; } }
    if (meal.table) { h.g.remove(meal.table); meal.table = null; }
    if (!on) return;
    // the low table with the three trays, on the floor before the platform
    const s0 = h.teachers[0], tz = s0.edge + MEAL_TABLE.back, fy = s0.top - 0.06 - 0.6;
    const t = new THREE.Group(); t.position.set(MEAL_TABLE.x, fy, tz); h.g.add(t); meal.table = t;
    add(new THREE.BoxGeometry(1.9, 0.06, 0.6), MAT.lacquer, 0, 0.3, 0, t); [-0.85, 0.85].forEach((x) => [-0.25, 0.25].forEach((z) => add(new THREE.BoxGeometry(0.06, 0.3, 0.06), MAT.lacquer, x, 0.15, z, t)));
    h.teachers.forEach((s, i) => { const tray = mealTray(); tray.position.set(-0.6 + i * 0.6, 0.33, 0); t.add(tray); s.meal = { tray, offered: false, eating: false }; });
  }
  const mealLeft = () => (salas.learn.teachers || []).filter((s) => s.meal && !s.meal.offered).length;
  function startMealOffer(h, s) {
    if ($w.busyElsewhere()) return; // (the other child is in a ceremony)
    if ($w.kraap.t >= 0 || $w.alms.t >= 0 || !s.meal || s.meal.offered) return;
    if ($w.sit.on) { $w.sit.on = false; $w.sit.rise = 0; $w.sit.faceYaw = null; }
    $w.wai.t = -1;
    const girl = $w.phabphiap(), last = mealLeft() === 1, near = $w.greetSpot(h, s), [mx, mz] = h.toWorld(s.lx, s.lz);
    const tray = s.meal.tray; tray.parent.remove(tray); scene.add(tray); tray.visible = false;
    let cloth = null;
    if (girl) { cloth = mealCloth(); cloth.position.set(s.lx, s.top + 0.01, s.edge - 0.22); h.g.add(cloth); s.meal.cloth = cloth; $w.hint("women"); }
    // where the tray goes: into his hands, held out over the platform edge (or down onto his cloth)
    const placeAt = girl ? new THREE.Vector3(s.lx, s.top + TRAY_GRIP - 0.17, s.edge - 0.22) : new THREE.Vector3(s.lx, s.top + 0.42, s.edge - 0.12);
    $w.kraap.merit = null; $w.kraap.kathin = null; $w.kraap.greet = false;
    $w.kraap.meal = { h, monk: s, tray, released: false, near, far: near, placeAt, girl, last, release: MEAL_RELEASE };
    $w.kraap.keys = mealKeys(last); $w.kraap.dur = $w.kraap.keys[$w.kraap.keys.length - 1][0];
    $w.kraap.spot = near; $w.kraap.faceYaw = Math.atan2(mx - near.x, mz - near.z); $w.kraap.floorY = groundAt(near.x, near.z); $w.kraap.t = 0;
    if (last) $w.kraap.recite = { at: 7.2, url: assetUrl("audio/bless-hall.mp3"), from: h.senior.rig ? h.senior.rig.B.Head.getWorldPosition(new THREE.Vector3()) : h.senior.lean.getWorldPosition(new THREE.Vector3()), inside: true, secs: 11.0, blessing: true };
    if ($w.player.mixer) $w.playClip("idle", 0.4);
    $w.joinKraap();
  }
  // after he lets go: the monk holds it a moment, then sets it down before him (and his cloth goes with it)
  function mealOfferStep() {
    const k = $w.kraap.meal; if (!k) return;
    const t = $w.kraap.t, s = k.monk;
    if (!k.released && t >= k.release) {
      k.released = true; k.h.g.attach(k.tray); k.from = k.tray.position.clone(); s.meal.offered = true; $w.questEvent("mealOffer");
      if (mealLeft() === 0) $w.questEvent("mealOfferAll");
    }
    if (k.released) {
      const u = smooth(k.release + 0.9, k.release + 1.8, t), to = new THREE.Vector3(s.lx - 0.05, s.top + 0.0, s.edge - 0.32);
      k.tray.position.copy(k.from).lerp(to, u); k.tray.rotation.set(0, 0, 0);
      if (s.meal.cloth) s.meal.cloth.position.set(k.tray.position.x, s.top + 0.006, k.tray.position.z); // the cloth under it
    }
  }
  function mealEnded(k) { if (k.last) { meal.blessed = true; meal.eatAt = 1.0; $w.questEvent("mealBless"); } }
  // Eating: the plate of rice in his left hand before his chest, the spoon in his right going from plate to mouth and
  // back, slowly, with rests between mouthfuls.
  const EAT_CYCLE = 7.5;
  function teacherEat(s, R, shape, fwd, left, up, dt) {
    const M = s.meal; if (!M || !M.offered || !meal.blessed || meal.eatAt > 0) return;
    if (!M.plate) {
      M.plate = new THREE.Group(); add(new THREE.CylinderGeometry(0.12, 0.09, 0.025, 20), plateMat, 0, 0, 0, M.plate);
      const r = add(new THREE.SphereGeometry(0.07, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), riceMatM, 0, 0.01, 0, M.plate); r.scale.y = 0.55; scene.add(M.plate);
      M.spoon = new THREE.Mesh(spoonGeo, spoonMat); scene.add(M.spoon); M.t = Math.random() * EAT_CYCLE;
    }
    M.t += dt; const c = (M.t % EAT_CYCLE) / EAT_CYCLE, B = R.B;
    const chest = B.Spine.getWorldPosition(new THREE.Vector3()), head = B.Head.getWorldPosition(new THREE.Vector3());
    const plateAt = chest.clone().addScaledVector(fwd, 0.32).addScaledVector(up, -0.32).addScaledVector(left, -0.02);
    const mouth = head.clone().addScaledVector(fwd, 0.12).addScaledVector(up, -0.05);
    // the left hand under the plate, palm up
    const hl = shape.Left, QL = basisQuat(hl.finger, hl.palm, left.clone().multiplyScalar(-1).addScaledVector(fwd, 0.5).normalize(), up);
    $w.armTo(B, "Left", plateAt.clone().addScaledVector(up, -0.03).addScaledVector(left, 0.07), QL, left.clone().addScaledVector(up, -0.6), 1);
    M.plate.position.copy(plateAt); M.plate.quaternion.copy(R.holder.getWorldQuaternion($w._q1));
    // the right hand: to the plate (scoop), up to the mouth, a pause, back; then rests a while
    const toMouth = smooth(0.12, 0.3, c) * (1 - smooth(0.42, 0.58, c));
    const grip = plateAt.clone().addScaledVector(up, 0.06).addScaledVector(left, -0.05).lerp(mouth.clone().addScaledVector(fwd, 0.05), toMouth);
    const hr = shape.Right, fingers = fwd.clone().addScaledVector(left, 0.5).addScaledVector(up, -0.2 + 0.5 * toMouth).normalize(), palm = up.clone().negate().addScaledVector(fingers, fingers.dot(up)).normalize();
    $w.armTo(B, "Right", grip.clone().addScaledVector(fingers, -0.08), basisQuat(hr.finger, hr.palm, fingers, palm), left.clone().multiplyScalar(-1).addScaledVector(up, -0.7), 1);
    $w.turnBone(B.Head, $w._q2.setFromAxisAngle(left, 0.12 * (1 - toMouth))); // eyes on the plate, up to the spoon
    M.spoonAt = { fingers };
  }
  function teacherEatAfter(s, R, shape) { // the spoon in the right hand, once the bones are set
    const M = s.meal; if (!M || !M.spoon || !M.spoonAt) return;
    const hand = R.B.RightHand.getWorldPosition(new THREE.Vector3()), fq = R.B.RightHand.getWorldQuaternion(new THREE.Quaternion());
    const fdir = shape.Right.finger.clone().applyQuaternion(fq).normalize();
    M.spoon.position.copy(hand).addScaledVector(fdir, 0.1); M.spoon.lookAt(hand.clone().addScaledVector(fdir, 0.3));
  }
  function mealStep(dt) {
    const on = mealTime(); if (on !== meal.on) mealSet(on);
    if (meal.blessed && meal.eatAt > 0) meal.eatAt -= dt;
  }
  // Before a monk: one place for everything that can be done there (greet him; at meal times, offer him his meal; before
  // the senior monk, offer the Kathina robe), in a wide area in front of him, so the child need not stand on one spot:
  // with one thing to do, E does it; with more, E opens a short list to choose from. The child moves to the right place
  // to kneel by himself.
  const MONK_ZONE = { half: 1.3, front: 3.2 }; // across, either side of the monk; how far out before the platform
  function monkHere() {
    const h = salas.learn; if (!h || !h.teachers || $w.kraap.t >= 0 || $w.alms.t >= 0) return null;
    const p = h.g.worldToLocal(new THREE.Vector3($w.player.x, 0, $w.player.z)); let best = null;
    for (const s of h.teachers) {
      if (!s.rig || !$w.TEACHER_TALK[s.name]) continue;
      const dx = Math.abs(p.x - s.lx), dz = p.z - s.edge;
      if (dx < MONK_ZONE.half && dz > -0.3 && dz < MONK_ZONE.front) { const d = dx + 0.3 * Math.max(0, dz); if (!best || d < best.d) best = { h, s, d }; }
    }
    return best;
  }
  function monkActions(h, s) {
    const a = [{ icon: "🙏", t: ["ไหว้พระสงฆ์", "Greet the monk"], run: () => $w.startGreet(h, s) }];
    if (s.meal && !s.meal.offered) a.push({ icon: "🍚", t: ["ถวายภัตตาหาร", "Offer the meal"], run: () => startMealOffer(h, s) });
    if (s === h.senior) a.push({ icon: "🟫", t: ["ถวายผ้ากฐิน", "Offer the Kathina robe"], run: () => startKathin(h) });
    return a;
  }
  // the three teachers' names and titles (chosen by the user, a former monk in Thailand): หลวงพ่อ for the head monk
  const TEACHER_NAME = {
    "monk-elder": ["หลวงพ่อเปลี่ยน", "Luang Por Plien"],
    "monk": ["พระอาจารย์พิทยา", "Phra Ajahn Pittaya"],
    "monk-young": ["พระวิโมกข์", "Phra Vimoke"],
  };
  function monkPlace(h, s) {
    const acts = monkActions(h, s), n = TEACHER_NAME[s.name] || ["พระสงฆ์", "A monk"];
    return { id: "monk", icon: "🙏", th: n[0], en: n[1], hall: h, monk: s, acts, key: acts.length,
      sub: [acts.map((x) => x.t[0]).join(" · "), acts.map((x) => x.t[1]).join(" · ")] };
  }
  function openMonk(p) {
    $w.monkActs = monkActions(p.hall, p.monk);
    if ($w.monkActs.length === 1) { $w.monkActs[0].run(); return; }
    const n = TEACHER_NAME[p.monk.name];
    openDialog(n ? `🙏 ${tx(...n)}` : tx("🙏 หน้าพระสงฆ์", "🙏 Before the monk"), `<p>${esc(tx("คุกเข่าต่อหน้าท่าน แล้ว…", "Kneel before him, and…"))}</p>
      <ul class="places">${$w.monkActs.map((x, i) => `<li><button data-monk-act="${i}"><span class="ic">${x.icon}</span><span>${esc(tx(...x.t))}</span></button></li>`).join("")}</ul>
      <div class="row"><button class="chip" data-close>${esc(tx("ปิด", "Close"))}</button></div>`);
  }

  return { mealTime, meal, mealOfferStep, mealEnded, teacherEat, teacherEatAfter, mealStep, monkHere, TEACHER_NAME, monkPlace, openMonk };
}
