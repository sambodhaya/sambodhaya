import * as THREE from "three";
import { smooth, basisQuat } from "./math.js";

// The wai (palms together, a small bow), and the pose engine every figure is posed with: turning and aiming
// bones, hand shapes, eyelids, pressing the palms, the bows, kneeling, sitting, reaching (armTo).
// No ready-made animation exists for a Thai wai, so it is posed on the boy's own skeleton: the
// arms are placed with a two-bone reach solver so the palms meet in front of the chest with the
// fingertips toward the chin, then the upper body and head bow, hold, and rise again. It sits on top
// of whatever he is doing (usually standing at ease); walking away ends it gently.
// The three heights of the Thai wai. Fingertip height and the face point are in the boy's head space
// (measured from his head mesh: chin about -0.07, nose tip 0.12, eyebrows 0.23, hairline 0.30, face front 0.26).
//   buddha: to the Buddha and to monks - thumbs between the eyebrows, fingertips at the hairline, deeper bow
//   elder:  to parents, teachers and elders - thumbs at the nose tip, fingertips between the eyebrows
//   peer:   to friends and equals - thumbs at the chin, fingertips at the nose
export function createPose($w) {
  const { almsMonks, almsScene, almsState, buddhaImages, fromPlayer, groundAt, insideHall, kneelHand, kraapState, placeFoldLotus, poseAlms, poseBroom, poseCan, poseJoined, poseMerit, poseShoes, poseStoop, questEvent, salas } = $w;
  const WAI_LEVELS = {
    buddha: { tip: 0.32, dur: 3.8, bow: [0.08, 0.08, 0.08, 0.15, 0.13] },
    elder:  { tip: 0.23, dur: 3.2, bow: [0.06, 0.06, 0.06, 0.14, 0.12] },
    peer:   { tip: 0.12, dur: 2.9, bow: [0.05, 0.05, 0.05, 0.12, 0.10] },
  };
  // which wai fits where he stands: in a shrine hall, to the Buddha image (and he turns to face it); near a monk or a
  // novice (the monk at walking meditation, the novice sweeping, the monks on the alms round), the same high wai,
  // turned to the nearest of them - monks always receive the highest wai; in the caretaker's kuti, to an elder;
  // elsewhere, the everyday wai
  const WAI_MONK_NEAR = 5;
  function monksNear() {
    const list = [];
    if ($w.lane.n) list.push($w.lane.n.holder.position);
    if ($w.novice.n && $w.novice.n.holder.visible) list.push($w.novice.n.holder.position);
    if (almsScene.on) almsMonks.forEach((m) => list.push({ x: m.x, z: m.z }));
    let best = null, bd = WAI_MONK_NEAR;
    for (const p of list) { const d = fromPlayer(p); if (d < bd) { bd = d; best = { x: p.x, z: p.z }; } }
    return best;
  }
  function waiLevelHere() {
    for (const b of buddhaImages) {
      if (insideHall($w.player.x, $w.player.z) && fromPlayer(b) < Math.max(b.hall.W, b.hall.D)) return { level: "buddha", face: b };
    }
    const m = monksNear(); if (m) return { level: "buddha", face: m };
    const c = salas.care; if (c && insideHall($w.player.x, $w.player.z) && fromPlayer(c.g.position) < Math.max(c.W, c.D) / 2 + 1) return { level: "elder" };
    return { level: "peer" };
  }
  function startWai() {
    if ($w.wai.t >= 0 && $w.wai.t < $w.wai.dur - 0.6) return;
    const here = waiLevelHere();
    $w.wai.level = here.level; $w.wai.dur = WAI_LEVELS[here.level].dur;
    $w.wai.faceYaw = here.face ? Math.atan2(here.face.x - $w.player.x, here.face.z - $w.player.z) : null;
    $w.wai.t = 0;
    if (monksNear() || teacherNear(4)) questEvent("waiMonk");
  }
  // a teacher seated within d of the child (the main hall's monks)
  function teacherNear(d) {
    const h = salas.learn; if (!h || !h.teachers) return false;
    return h.teachers.some((s) => { const [x, z] = h.toWorld(s.lx, s.lz); return Math.hypot(x - $w.player.x, z - $w.player.z) < d; });
  }
  function waiWeights() {
    const t = $w.wai.t, d = $w.wai.dur; if (t < 0) return [0, 0];
    const hands = smooth(0, 0.55, t) * (1 - smooth(d - 0.55, d, t));
    const bow = smooth(0.5, 1.1, t) * (1 - smooth(d - 1.0, d - 0.45, t));
    return [hands, bow];
  }
  const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();
  // turn a bone (in world space) by q, keeping it attached to its parent
  const _tw = new THREE.Quaternion(), _tp = new THREE.Quaternion(); // private: callers pass _q1/_q2 as q
  function turnBone(bone, q) {
    bone.getWorldQuaternion(_tw); _tw.premultiply(q);
    bone.parent.getWorldQuaternion(_tp); bone.quaternion.copy(_tp.invert().multiply(_tw));
    bone.updateMatrixWorld(true);
  }
  // point a bone so that its child (at childPos, world) moves to the target (world)
  function aimBone(bone, childPos, target) {
    bone.getWorldPosition(_v1);
    _v2.copy(childPos).sub(_v1).normalize(); _v3.copy(target).sub(_v1).normalize();
    turnBone(bone, _q1.setFromUnitVectors(_v2, _v3));
  }
  const WAI_LEAN = 0.08;  // how much the tops of the hands lean together (radians)
  const WAI_GAP = 0.0;    // the fingertips touch
  // The hand's real shape, from the skinned mesh: the points that follow each hand bone (in world units,
  // in the hand's own axes), the finger axis, and the palm normal. The palm normal is the hand's thinnest
  // direction across the fingers; of its two signs, the palm is the side that faces the body when the
  // arms hang at rest.
  function handShape(model) {
    if (model.userData.waiHands !== undefined) return model.userData.waiHands;
    let sk = null; model.traverse((o) => { if (!sk && o.isSkinnedMesh) sk = o; });
    let result = null;
    if (sk) {
      result = {};
      const g = sk.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bones = sk.skeleton.bones;
      for (const side of ["Left", "Right"]) {
        const bi = bones.findIndex((b) => b.name === side + "Hand"); if (bi < 0) { result = null; break; }
        // the hand with its fingers, where a model has finger bones (LeftHandIndex1 …): measured as one, as before
        const fingers = bones.map((b, j) => (b.name.startsWith(side + "Hand") && j !== bi ? j : -1)).filter((j) => j >= 0), handSet = new Set([bi, ...fingers]);
        const sc = bones[bi].getWorldScale(new THREE.Vector3()).x / model.getWorldScale(new THREE.Vector3()).x;
        const toLocal = new THREE.Matrix4().multiplyMatrices(sk.skeleton.boneInverses[bi], sk.bindMatrix);
        const pts = [];
        for (let i = 0; i < pos.count; i++) {
          let wgt = 0; for (let k = 0; k < 4; k++) if (handSet.has(si.getComponent(i, k))) wgt += sw.getComponent(i, k);
          if (wgt > 0.5) pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(toLocal).multiplyScalar(sc));
        }
        if (pts.length < 20) { result = null; break; }
        // thinnest direction across the hand (smaller axis of the spread in the x-z plane)
        let mx = 0, mz = 0; pts.forEach((q) => { mx += q.x; mz += q.z; }); mx /= pts.length; mz /= pts.length;
        let cxx = 0, czz = 0, cxz = 0; pts.forEach((q) => { const dx = q.x - mx, dz = q.z - mz; cxx += dx * dx; czz += dz * dz; cxz += dx * dz; });
        const ang = 0.5 * Math.atan2(2 * cxz, cxx - czz) + Math.PI / 2; // the minor axis
        const palm = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
        // the palm faces the body when the arms hang at rest
        const rest = sk.skeleton.boneInverses[bi].clone().invert(), hipsI = bones.findIndex((b) => /hips/i.test(b.name));
        const handPos = new THREE.Vector3().setFromMatrixPosition(rest);
        const bodyPos = hipsI >= 0 ? new THREE.Vector3().setFromMatrixPosition(sk.skeleton.boneInverses[hipsI].clone().invert()) : new THREE.Vector3();
        if (palm.clone().transformDirection(rest).dot(bodyPos.sub(handPos).setY(0)) < 0) palm.negate();
        const len = Math.max(...pts.map((q) => q.y));
        const tips = pts.filter((q) => q.y > 0.9 * len);
        // the fingers run from the wrist to the fingertips, which need not be straight along the bone (one model's
        // fingers bend 18 degrees toward the palm); the palm normal is kept square to them
        const finger = tips.reduce((acc, q) => acc.add(q), new THREE.Vector3()).normalize();
        palm.addScaledVector(finger, -palm.dot(finger)).normalize();
        result[side] = { points: pts, tips, tipY: tips.reduce((acc, q) => acc + q.dot(finger), 0) / tips.length, finger, palm, bone: bi, fingers: fingers.length ? [Math.min(...fingers), Math.max(...fingers)] : [-1, -1] };
      }
    }
    model.userData.waiHands = result;
    return result;
  }
  // Palms pressed together: during the wai, any vertex of a hand that would pass the plane where the hands
  // meet is put back onto that plane, so the two palms flatten against each other instead of crossing.
  // Eyelids. No model has lids of its own (the eyes are painted on), so every character blinks on the graphics card:
  // each eye is an ellipsoid in the model's own space (measured on its front view: the eye's whites or iris, widened
  // to the whole eye), and as the lids close, the part of the eye above the upper lid's edge (and below the lower lid,
  // which rises less) is painted the skin colour round that eye, with a dark line of lashes along the edge.
  // [centre x, y, z, radius x, y, z] for each eye; the lid's colour
  const EYES = {
    "boy": { lid: "#eaa666", eyes: [
      [-0.0616, 0.7508, 0.1842, 0.0283, 0.0165, 0.0255],
      [0.0631, 0.7504, 0.1839, 0.0283, 0.0165, 0.0255]] },
    "boy-socks": { lid: "#eaa666", eyes: [
      [-0.0576, 0.7502, 0.1278, 0.0283, 0.0165, 0.0255],
      [0.0671, 0.7498, 0.1275, 0.0283, 0.0165, 0.0255]] },
    "girl": { lid: "#fab895", eyes: [
      [-0.0583, 0.802, 0.157, 0.0298, 0.0194, 0.0268],
      [0.0481, 0.8048, 0.1572, 0.0298, 0.0194, 0.0268]] },
    "girl-socks": { lid: "#fab488", eyes: [
      [-0.0567, 0.7832, 0.1187, 0.0269, 0.0178, 0.0242],
      [0.0537, 0.782, 0.1189, 0.0269, 0.0178, 0.0242]] },
    "monk-walk": { lid: "#e6a97e", eyes: [
      [-0.042, 0.8644, 0.0965, 0.0168, 0.0092, 0.0151],
      [0.0396, 0.8648, 0.0966, 0.0168, 0.0092, 0.0151]] },
    "alms-novice": { lid: "#d98e5d", eyes: [
      [0.0195, 0.815, 0.0474, 0.0327, 0.0202, 0.0364],
      [0.0161, 0.8146, -0.0491, 0.0327, 0.0202, 0.0364]] },
    "monk": { lid: "#d29060", eyes: [
      [0.1772, 0.7392, 0.0858, 0.0346, 0.0211, 0.0384],
      [0.1767, 0.7416, -0.0814, 0.0346, 0.0211, 0.0384]] },
    "monk-young": { lid: "#e2985f", eyes: [
      [0.0597, 0.7328, 0.0818, 0.0367, 0.0224, 0.0408],
      [0.0601, 0.7304, -0.0794, 0.0367, 0.0224, 0.0408]] },
    "monk-middle": { lid: "#ab6c48", eyes: [
      [0.0189, 0.7348, 0.0778, 0.0276, 0.0169, 0.0307],
      [0.0188, 0.7356, -0.0754, 0.0276, 0.0169, 0.0307]] },
    "monk-junior": { lid: "#c5804a", eyes: [
      [0.0585, 0.7432, 0.0707, 0.0368, 0.0213, 0.0409],
      [0.0557, 0.7408, -0.0714, 0.0368, 0.0213, 0.0409]] },
    "novice": { lid: "#f4b58b", eyes: [
      [-0.0441, 0.8273, 0.1172, 0.0236, 0.0172, 0.0212],
      [0.0417, 0.827, 0.1173, 0.0236, 0.0172, 0.0212]] },
    "alms-elder": { lid: "#de945f", eyes: [
      [0.0527, 0.8059, 0.052, 0.0243, 0.0138, 0.027],
      [0.0524, 0.8063, -0.0393, 0.0243, 0.0138, 0.027]] },
    "alms-monk": { lid: "#d98951", eyes: [
      [0.0189, 0.8234, 0.0471, 0.0262, 0.0149, 0.0291],
      [0.0182, 0.8228, -0.0461, 0.0262, 0.0149, 0.0291]] },
    "alms-young": { lid: "#cf8a56", eyes: [
      [0.0044, 0.8327, 0.0501, 0.0243, 0.0138, 0.027],
      [0.0047, 0.8326, -0.0444, 0.0243, 0.0138, 0.027]] },
    "monk-elder": { lid: "#d8915c", eyes: [
      [0.1555, 0.7344, 0.0789, 0.0572, 0.0325, 0.0635],
      [0.1527, 0.7415, -0.0807, 0.0572, 0.0325, 0.0635]] },
    "monk-senior": { lid: "#d89152", eyes: [
      [0.1099, 0.7357, 0.0791, 0.0359, 0.0294, 0.0398],
      [0.1095, 0.738, -0.0782, 0.0359, 0.0294, 0.0398]] },
    "dog-rig": { lid: "#c69c71", eyes: [
      [-0.176, 0.4632, 0.8074, 0.0294, 0.0405, 0.0265],
      [-0.0587, 0.4739, 0.8764, 0.0527, 0.0414, 0.0474]] },
    "dog": { lid: "#c69c71", eyes: [
      [0.8074, 0.4632, 0.176, 0.0265, 0.0405, 0.0294],
      [0.8764, 0.4739, 0.0587, 0.0474, 0.0414, 0.0527]] },
    "cat-sit": { lid: "#4c3426", eyes: [
      [0.0206, 0.6253, 0.4648, 0.066, 0.0595, 0.0594],
      [0.2407, 0.6286, 0.3847, 0.0445, 0.0556, 0.0401]] },
    "cat-walk": { lid: "#4e3a2e", eyes: [
      [-0.0168, 0.3774, 0.9399, 0.0413, 0.04, 0.0371],
      [0.1184, 0.3779, 0.8661, 0.0314, 0.04, 0.0282]] },
  };
  const LID_GROW = [1.15, 1.45]; // the lid reaches past the eye's painted outline: across, and up and down
  const lids = [];
  function addLids(model, file) {
    const E = EYES[file]; let mesh = null; model.traverse((o) => { if (!mesh && o.isMesh) mesh = o; }); if (!E || !mesh) return null;
    const L = { u: { uLid: { value: 0 }, uEyeC: { value: E.eyes.map((e) => new THREE.Vector3(e[0], e[1], e[2])) }, uEyeR: { value: E.eyes.map((e) => new THREE.Vector3(e[3] * LID_GROW[0], e[4] * LID_GROW[1], e[5] * LID_GROW[0])) }, uLidCol: { value: new THREE.Color(E.lid) } },
      want: 0, shut: 0, t: 0, next: 0.5 + Math.random() * 4, blink: -1 };
    // its own material, so that each figure blinks in its own time (one already changed for this figure is its own)
    const own = Object.prototype.hasOwnProperty.call(mesh.material, "onBeforeCompile"), mat = own ? mesh.material : mesh.material.clone(); mesh.material = mat;
    const prev = own ? mat.onBeforeCompile : null, key = mat.customProgramCacheKey();
    mat.onBeforeCompile = (sh, r) => {
      if (prev) prev(sh, r);
      Object.assign(sh.uniforms, L.u);
      sh.vertexShader = "varying vec3 vLidP;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vLidP = position;");
      // how much of this point the lids cover, and how much of it is the line of lashes along the upper lid's edge
      sh.fragmentShader = `varying vec3 vLidP; uniform float uLid; uniform vec3 uEyeC[2], uEyeR[2], uLidCol;
        vec2 lidCover() {
          vec2 r = vec2(0.0); if (uLid < 0.001) return r;
          float eU = mix(1.05, -0.2, uLid), eL = mix(-1.05, -0.2, uLid);   // the upper lid's edge comes down, the lower lid's rises to meet it
          for (int i = 0; i < 2; i++) {
            vec3 d = (vLidP - uEyeC[i]) / uEyeR[i]; float q = dot(d, d);
            if (q < 1.0) {
              float rim = 1.0 - smoothstep(0.9, 1.0, q);
              r.x = max(r.x, max(smoothstep(eU - 0.05, eU + 0.05, d.y), 1.0 - smoothstep(eL - 0.05, eL + 0.05, d.y)) * rim);
              r.y = max(r.y, exp(-pow((d.y - eU) / 0.08, 2.0)) * (1.0 - smoothstep(0.55, 0.95, q)) * min(1.0, uLid * 8.0));
            }
          }
          return r;
        }\n` + sh.fragmentShader
        .replace("#include <map_fragment>", `#include <map_fragment>
          vec2 lidC = lidCover();
          diffuseColor.rgb = mix(diffuseColor.rgb, uLidCol, lidC.x);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.07, 0.05), lidC.y * 0.8);`)
        // a lid is skin: matte, and without the eye's relief that the model's normal map paints
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.8, lidC.x);")
        .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n vec3 lidN0 = normal;")
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n normal = normalize(mix(normal, lidN0, lidC.x));");
    };
    mat.customProgramCacheKey = () => key + "|lids";
    mat.needsUpdate = true;
    lids.push(L);
    return L;
  }
  // whose eyes stay shut: the child's while bowing to the Buddha or a monk with the hands in a wai, and while sitting
  // on a cushion; the dog's while it lies down to be stroked (and the senior monk's while he blesses: teacherStep)
  function kidEyes() { // the child's own eyes: shut while sitting in meditation, and in the bows
    const PL = $w.player.model && $w.player.model.userData.lids;
    if (PL) {
      let shut = $w.sit.on && $w.sit.w > 0.9;
      if ($w.kraap.t >= 0) { const k = kraapState($w.kraap.t); shut = !$w.kraap.greet && k.kneel > 0.9 && k.tray + k.lift + k.place + k.reach < 0.05 && k.chest + k.high + k.floor + k.bow > 0.3; }
      PL.want = shut ? 1 : 0;
    }
  }
  function eyesStep(dt) {
    if ($w.dog.lids && !$w.dog.rig) $w.dog.lids.want = $w.dogAnim.lie.value > 0.6 ? 1 : 0; // (the rigged dog's are set with its pose)
    lidStep(dt);
  }
  // a blink every 2 to 6.5 seconds, a fifth of a second long; lids that should stay shut close and open slowly
  function lidStep(dt) {
    for (const L of lids) {
      L.t += dt;
      if (L.blink < 0 && L.t > L.next) { L.blink = 0; L.next = L.t + 2 + Math.random() * 4.5; }
      let b = 0;
      if (L.blink >= 0) { const s = (L.blink += dt); b = s < 0.06 ? s / 0.06 : s < 0.1 ? 1 : Math.max(0, 1 - (s - 0.1) / 0.1); if (s > 0.2) L.blink = -1; } // down, shut a moment, up
      L.shut += (L.want - L.shut) * Math.min(1, dt * 3);
      L.u.uLid.value = Math.max(b, L.shut);
    }
  }
  function pressHands(model) {
    let sk = null; model.traverse((o) => { if (!sk && o.isSkinnedMesh) sk = o; });
    const shape = handShape(model); if (!sk || !shape) return;
    const u = { uPress: { value: 0 }, uPlane: { value: new THREE.Vector4() }, uHands: { value: new THREE.Vector2(shape.Left.bone, shape.Right.bone) },
      uFingL: { value: new THREE.Vector2(...shape.Left.fingers) }, uFingR: { value: new THREE.Vector2(...shape.Right.fingers) } }; // (finger bones, as a range of indices; -1 if none)
    sk.material = sk.material.clone();
    sk.material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = "uniform float uPress; uniform vec4 uPlane; uniform vec2 uHands, uFingL, uFingR;\n" + sh.vertexShader.replace("#include <skinning_vertex>", `#include <skinning_vertex>
        if (uPress > 0.0) {
          vec4 inL = vec4(greaterThanEqual(skinIndex, vec4(uFingL.x))) * vec4(lessThanEqual(skinIndex, vec4(uFingL.y))) * step(0.0, uFingL.x);
          vec4 inR = vec4(greaterThanEqual(skinIndex, vec4(uFingR.x))) * vec4(lessThanEqual(skinIndex, vec4(uFingR.y))) * step(0.0, uFingR.x);
          float wl = dot(skinWeight, max(vec4(equal(skinIndex, vec4(uHands.x))), inL)), wr = dot(skinWeight, max(vec4(equal(skinIndex, vec4(uHands.y))), inR));
          float sgn = wl > 0.5 ? 1.0 : (wr > 0.5 ? -1.0 : 0.0);
          float past = sgn * (dot(uPlane.xyz, transformed) + uPlane.w);   // how far past the middle this hand's vertex is
          if (sgn != 0.0 && past > 0.0) transformed -= sgn * uPlane.xyz * past * uPress;
        }`);
    };
    sk.material.customProgramCacheKey = () => "wai-press";
    sk.userData.press = u;
  }
  const _plane = new THREE.Plane(), _inv = new THREE.Matrix4();
  function updatePress(model) {
    let sk = null; model.traverse((o) => { if (!sk && o.isSkinnedMesh) sk = o; });
    if (!sk || !sk.userData.press) return;
    const u = sk.userData.press;
    u.uPress.value = $w.wai.t >= 0 || $w.sit.w > 0.01 || $w.kraap.t >= 0 || $w.merit.t >= 0 ? Math.min(1, $w.wai.plane.on * 1.5) : 0;
    if (!u.uPress.value) return;
    // the plane in the mesh's own space (where the skinned vertices are)
    _plane.setFromNormalAndCoplanarPoint($w.wai.plane.normal, $w.wai.plane.point).applyMatrix4(_inv.copy(sk.matrixWorld).invert());
    u.uPlane.value.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
  }
  // each bone's local rotation in the rest pose, from the skin's bind matrices
  function restPose(model) {
    if (model.userData.restPose !== undefined) return model.userData.restPose;
    let sk = null; model.traverse((o) => { if (!sk && o.isSkinnedMesh) sk = o; });
    let rest = null;
    if (sk) {
      rest = {};
      const bones = sk.skeleton.bones, inv = sk.skeleton.boneInverses, m = new THREE.Matrix4(), q = new THREE.Quaternion(), pp = new THREE.Vector3(), sc = new THREE.Vector3();
      model.updateMatrixWorld(true);
      bones.forEach((b, i) => {
        const pi = bones.indexOf(b.parent);
        if (pi >= 0) m.copy(inv[pi]).multiply(inv[i].clone().invert()); // parent⁻¹ · bone, both in the rest pose
        else { // the root bone (the hips): its rest pose in the world, brought into its parent's (the armature's) space
          m.copy(b.parent.matrixWorld).invert().multiply(sk.matrixWorld).multiply(sk.bindMatrixInverse).multiply(inv[i].clone().invert());
        }
        m.decompose(pp, q, sc); rest[b.name] = q.clone();
      });
    }
    model.userData.restPose = rest;
    return rest;
  }
  const waiBones = {};
  const WAI_BONES = ["Spine02", "Spine01", "Spine", "neck", "Head", "LeftArm", "LeftForeArm", "LeftHand", "RightArm", "RightForeArm", "RightHand",
    "Hips", "LeftUpLeg", "LeftLeg", "LeftFoot", "RightUpLeg", "RightLeg", "RightFoot"];
  // Some bones (the spine) have no animation track, so nothing resets them each frame: start every
  // frame from each bone's own pose, and hand it back when the wai ends.
  function waiBegin(B) {
    WAI_BONES.forEach((n) => {
      const b = B[n]; if (!b) return;
      if (!b.userData.waiSet || !b.quaternion.equals(b.userData.waiSet)) b.userData.waiBase = b.quaternion.clone(); // the animation set it this frame
      else b.quaternion.copy(b.userData.waiBase);                                                                 // still our pose from last frame
    });
  }
  function waiEnd(B) {
    WAI_BONES.forEach((n) => { const b = B[n]; if (!b) return; if (b.userData.waiSet && b.quaternion.equals(b.userData.waiSet)) b.quaternion.copy(b.userData.waiBase); b.userData.waiSet = null; });
  }
  function waiMark(B) { WAI_BONES.forEach((n) => { const b = B[n]; if (b) b.userData.waiSet = b.quaternion.clone(); }); }
  function boneMap(model) {
    if (!waiBones.model || waiBones.model !== model) {
      Object.keys(waiBones).forEach((k) => delete waiBones[k]); waiBones.model = model;
      model.traverse((o) => { if (o.isBone) waiBones[o.name] = o; });
    }
    return waiBones;
  }
  // Layers on top of the animation: sitting (hands in the lap, eyes lowered), then the wai. Each frame starts
  // from the animation's pose; when both are done, the bones are handed back.
  function poseOverlays(model, hands, bow, sitW) {
    const B = boneMap(model);
    if (!B.Spine || !B.LeftArm || !B.RightArm || !B.Head) return;
    if ($w.kraap.t >= 0 && $w.kraap.spot) { waiBegin(B); if ($w.kraap.join) poseJoined(model, B); else poseKraap(model, B, kraapState($w.kraap.t)); waiMark(B); return; }
    if ($w.alms.t >= 0 && $w.alms.m) { waiBegin(B); poseAlms(model, B, almsState($w.alms.t)); waiMark(B); return; }
    if ($w.shoes.t >= 0) { waiBegin(B); poseShoes(model, B, $w.shoes.t); waiMark(B); return; }
    if ($w.feed.t >= 0) { waiBegin(B); $w.poseFeed(model, B); waiMark(B); return; }
    if ($w.merit.t >= 0) { waiBegin(B); poseMerit(model, B); waiMark(B); return; }
    if ($w.broom.held && hands <= 0 && sitW <= 0.001) { waiBegin(B); poseBroom(model, B); waiMark(B); return; }
    if ($w.can.held && hands <= 0 && sitW <= 0.001) { waiBegin(B); poseCan(model, B); waiMark(B); return; }
    if ($w.stoop.w > 0.01 && hands <= 0 && bow <= 0 && sitW <= 0.001) { waiBegin(B); poseStoop(model, B, $w.stoop.w); waiMark(B); return; } // passing before the monks
    if (hands <= 0 && bow <= 0 && sitW <= 0.001) { waiEnd(B); return; }
    waiBegin(B);
    if (sitW > 0.001) { if (phabphiap()) posePhabphiap(model, B, sitW); else poseSit(model, B, sitW); }
    poseWaiCore(model, B, hands, bow);
    placeFoldLotus(B);
    waiMark(B);
  }
  function poseWai(model, hands, bow) { poseOverlays(model, hands, bow, $w.sit.w); }
  // The girl sits พับเพียบ, as is polite before the monks and the Buddha (and her long skirt stays smooth over her
  // knees): her pelvis rests on the cushion, settled a little onto her left hip, back upright; both knees point
  // forward and both lower legs fold to her right, the feet lying behind with the soles up; her hands rest one on the
  // other on her thighs, eyes lowered. No animation for this exists, so it is posed on her skeleton (her thigh and shin
  // lengths measured from this frame), over her standing animation.
  const phabphiap = () => $w.boyKits.kind === "girl" && $w.isBoy();
  function posePhabphiap(model, B, w) {
    if (!B.Hips || !B.LeftUpLeg || !B.RightUpLeg) return;
    const rest = restPose(model);
    if (rest) ["Spine02", "Spine01", "Spine", "neck", "Head"].forEach((n) => { if (B[n] && rest[n]) B[n].quaternion.slerp(rest[n], w); });
    model.updateMatrixWorld(true);
    const wp = (n) => B[n].getWorldPosition(new THREE.Vector3());
    const up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(Math.sin($w.player.yaw), 0, Math.cos($w.player.yaw)), left = new THREE.Vector3(Math.cos($w.player.yaw), 0, -Math.sin($w.player.yaw));
    const right = left.clone().negate(), back = fwd.clone().negate(), axis = left.clone(); // (tilting about "left" bows forward)
    const scale = model.getWorldScale(new THREE.Vector3()).y;
    const thigh = wp("LeftUpLeg").distanceTo(wp("LeftLeg")), shin = wp("LeftLeg").distanceTo(wp("LeftFoot"));
    const floor = groundAt($w.player.x, $w.player.z) + (insideHall($w.player.x, $w.player.z) ? 0 : $w.PAVING), seat = floor + ($w.sit.spot ? $w.sit.spot.top : 0);
    // 1) the pelvis: squared to the front, tilted onto the left hip, the hip joints just above the seat
    const hipsW = wp("Hips"), hipLine = wp("LeftUpLeg").sub(wp("RightUpLeg")).normalize();
    turnBone(B.Hips, new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(hipLine, left), w));
    turnBone(B.Hips, _q2.setFromAxisAngle(fwd, -0.12 * w));
    model.updateMatrixWorld(true);
    const joints = wp("LeftUpLeg").add(wp("RightUpLeg")).multiplyScalar(0.5);
    const J = new THREE.Vector3($w.player.x, seat + 0.42 * thigh, $w.player.z).addScaledVector(left, 0.05 * scale).addScaledVector(back, 0.04 * scale);
    B.Hips.position.copy(B.Hips.parent.worldToLocal(wp("Hips").add(J.clone().sub(joints).multiplyScalar(w))));
    model.updateMatrixWorld(true);
    if (B.Spine) turnBone(B.Spine, _q2.setFromAxisAngle(fwd, 0.1 * w)); // the back comes upright again over the tilted pelvis
    model.updateMatrixWorld(true);
    // 2) the legs: knees forward, both shins folded to her right, feet behind, soles up
    const kneeY = floor + KNEE_UP * scale, ankleY = floor + ANKLE_UP * scale;
    [["Left", 0.95, 0.12, 0.8, 0.45], ["Right", 0.72, 0.42, 0.88, 0.25]].forEach(([s, kf, kr, ab, ar]) => {
      const H = wp(s + "UpLeg");
      const K = H.clone().addScaledVector(fwd, kf * thigh).addScaledVector(right, kr * thigh).setY(kneeY);
      const A = K.clone().addScaledVector(back, ab * shin).addScaledVector(right, ar * shin).setY(ankleY);
      const toe = A.clone().addScaledVector(back, 0.22 * scale).addScaledVector(right, 0.05 * scale).setY(floor + 0.02 * scale);
      legTo(B, s, A, toe, K.clone().sub(H.clone().add(A).multiplyScalar(0.5)).normalize(), w);
    });
    model.updateMatrixWorld(true);
    // 3) eyes lowered
    [["neck", 0.08], ["Head", 0.1]].forEach(([n, a]) => { if (B[n]) turnBone(B[n], _q2.setFromAxisAngle(axis, a * w)); });
    model.updateMatrixWorld(true);
    // 4) the hands: one on the other on her thighs, palms down, fingers forward and a little to the right
    const shape = handShape(model); if (!shape) return;
    const lap = J.clone().addScaledVector(fwd, 0.62 * thigh).addScaledVector(right, 0.12 * thigh).addScaledVector(up, 0.12 * thigh);
    const fingers = fwd.clone().multiplyScalar(0.8).addScaledVector(right, 0.35).addScaledVector(up, -0.25).normalize();
    [["Left", 0, 1], ["Right", 0.045, -1]].forEach(([s, lift, sg]) => {
      const hs = shape[s]; if (!hs) return;
      const palm = up.clone().negate(); palm.addScaledVector(fingers, -palm.dot(fingers)).normalize();
      const Q = basisQuat(hs.finger, hs.palm, fingers, palm);
      const along = hs.points.reduce((a, q) => a + q.clone().applyQuaternion(Q).dot(fingers), 0) / hs.points.length * scale;
      const target = lap.clone().addScaledVector(up, lift * scale + 0.03 * scale).addScaledVector(fingers, -along).addScaledVector(left, sg * 0.03 * scale);
      armTo(B, s, target, Q, left.clone().multiplyScalar(sg).addScaledVector(back, 0.4).addScaledVector(up, -0.3), w);
    });
  }
  // one leg: ankle to its target with the knee toward pole, the foot pointing its toes to toe; blend by weight
  function legTo(B, s, ankle, toe, pole, weight) {
    const up = B[s + "UpLeg"], lo = B[s + "Leg"], ft = B[s + "Foot"], tb = B[s + "ToeBase"]; if (!up || !lo || !ft) return;
    const animQ = [up.quaternion.clone(), lo.quaternion.clone(), ft.quaternion.clone()];
    const H = up.getWorldPosition(new THREE.Vector3()), K0 = lo.getWorldPosition(new THREE.Vector3()), A0 = ft.getWorldPosition(new THREE.Vector3());
    const a = H.distanceTo(K0), b = K0.distanceTo(A0);
    const toT = ankle.clone().sub(H); const d = Math.min(toT.length(), a + b - 1e-3); toT.normalize();
    const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x));
    const pl = pole.clone().addScaledVector(toT, -pole.dot(toT)).normalize();
    aimBone(up, K0, H.clone().addScaledVector(toT, x).addScaledVector(pl, h));
    aimBone(lo, ft.getWorldPosition(new THREE.Vector3()), ankle);
    if (tb) aimBone(ft, tb.getWorldPosition(new THREE.Vector3()), toe);
    [up, lo, ft].forEach((bn, i) => { const solved = bn.quaternion.clone(); bn.quaternion.copy(animQ[i]).slerp(solved, weight); });
    up.updateMatrixWorld(true);
  }
  const KNEE_UP = 0.07, ANKLE_UP = 0.075, KNEEL_BACK = 0.08; // knee and ankle heights above the floor; ankles behind the hip joints
  const CHEST_TIP = -0.12;                                    // the wai at the chest: fingertips just under the chin
  const FOREHEAD = new THREE.Vector3(0, 0.27, 0.27);          // his forehead, in head space (from his head mesh)
  const BOW_SPLIT = [["Spine02", 0.4], ["Spine01", 0.3], ["Spine", 0.3]], BOW_NECK = 0.25, BOW_HEAD = 0.2; // the forehead leads, not the crown
  function applyBow(B, axis, theta, neckHead, extraHead) {
    BOW_SPLIT.forEach(([n, f]) => { if (B[n]) turnBone(B[n], _q2.setFromAxisAngle(axis, theta * f)); });
    if (B.neck) turnBone(B.neck, _q2.setFromAxisAngle(axis, BOW_NECK * neckHead + 0.06 * extraHead));
    if (B.Head) turnBone(B.Head, _q2.setFromAxisAngle(axis, BOW_HEAD * neckHead + 0.08 * extraHead));
  }
  // Each model's own forehead (the shod and socked boys' faces sit differently on the head bone): the front-most
  // point of the face's midline at forehead height, measured from the head mesh in its rest pose. FOREHEAD came
  // from the first boy, whose forehead measures 0.011 behind it; the same margin is kept for every model.
  function foreheadOf(model) {
    if (!model || model.userData.forehead !== undefined) return (model && model.userData.forehead) || FOREHEAD;
    let sk = null; model.traverse((o) => { if (!sk && o.isSkinnedMesh) sk = o; });
    let f = null;
    if (sk) {
      const bones = sk.skeleton.bones, bi = bones.findIndex((b) => b.name === "Head");
      if (bi >= 0) {
        const g = sk.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
        const sc = bones[bi].getWorldScale(new THREE.Vector3()).y / model.getWorldScale(new THREE.Vector3()).y;
        const M = new THREE.Matrix4().multiplyMatrices(sk.skeleton.boneInverses[bi], sk.bindMatrix), v = new THREE.Vector3();
        let z = -Infinity;
        for (let i = 0; i < pos.count; i++) {
          let wt = 0; for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === bi) wt += sw.getComponent(i, k);
          if (wt < 0.3) continue;
          v.fromBufferAttribute(pos, i).applyMatrix4(M).multiplyScalar(sc);
          if (Math.abs(v.x) < 0.03 && v.y > 0.22 && v.y < 0.32) z = Math.max(z, v.z);
        }
        if (z > -Infinity) f = new THREE.Vector3(0, FOREHEAD.y, z + 0.011);
      }
    }
    model.userData.forehead = f;
    return f || FOREHEAD;
  }
  // the lowest point of the head as posed now (from the vertices that follow the head bone; every third is enough)
  function headLowest(model) {
    let sk = null; model.traverse((o) => { if (!sk && o.isSkinnedMesh) sk = o; }); if (!sk) return Infinity;
    if (!model.userData.headIdx) {
      const bi = sk.skeleton.bones.findIndex((b) => b.name === "Head"), si = sk.geometry.attributes.skinIndex, sw = sk.geometry.attributes.skinWeight, idx = [];
      for (let i = 0; i < si.count; i += 3) { let w = 0; for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === bi) w += sw.getComponent(i, k); if (w > 0.5) idx.push(i); }
      model.userData.headIdx = idx;
    }
    model.updateMatrixWorld(true);
    const v = new THREE.Vector3(); let low = Infinity;
    for (const i of model.userData.headIdx) { sk.getVertexPosition(i, v); v.applyMatrix4(sk.matrixWorld); if (v.y < low) low = v.y; }
    return low;
  }
  const foreheadAt = (B) => { const hs = B.Head.getWorldScale(new THREE.Vector3()).y || 1; return foreheadOf(B.model).clone().multiplyScalar(1 / hs).applyMatrix4(B.Head.matrixWorld); };
  const PHI_BOW = 0.75, PELVIS_SHARE = 0.6; // in the bow the thighs pivot around the knees (hips stay low); most of the fold is at the hips, the back stays long
  // The lower body. Kneeling, he sits back on his heels; as he bows, his hips rise and come forward, the thighs
  // pivoting around the knees (which stay on the floor) and the pelvis tilting forward, so the torso can fold
  // down in front of the knees - as in a real kraap.
  function poseLowerBody(model, B, c, kneel, bow, fold = 0) {
    const thighAngle = Math.asin(Math.min(1, c.span / c.thigh));
    const phi = thighAngle + (PHI_BOW - thighAngle) * bow;
    const knee = new THREE.Vector3(c.root.x, c.floor + KNEE_UP * c.scale, c.root.z).addScaledVector(c.fwd, c.span);
    const hipJoint = knee.clone().addScaledVector(c.up, c.thigh * Math.cos(phi)).addScaledVector(c.fwd, -c.thigh * Math.sin(phi));
    B.Hips.quaternion.copy(c.hipsQ);
    // square the hips to the front while kneeling: turn the pelvis so the line between the hip joints runs
    // straight across his body (no twist or sideways tilt from the standing animation)
    model.updateMatrixWorld(true);
    const hipLine = B.LeftUpLeg.getWorldPosition(new THREE.Vector3()).sub(B.RightUpLeg.getWorldPosition(new THREE.Vector3())).normalize();
    turnBone(B.Hips, new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(hipLine, c.side), kneel));
    turnBone(B.Hips, _q2.setFromAxisAngle(c.axis, fold * kneel)); // the pelvis folds forward
    // place the pelvis so the hip joints sit exactly where they should (tilting swings them around the pelvis)
    B.Hips.position.copy(B.Hips.parent.worldToLocal(c.hipsW.clone().lerp(hipJoint.clone().add(c.hipsAbove), kneel)));
    model.updateMatrixWorld(true);
    const jointsAt = B.LeftUpLeg.getWorldPosition(new THREE.Vector3()).add(B.RightUpLeg.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
    const want = c.joints.clone().lerp(hipJoint, kneel);
    B.Hips.position.copy(B.Hips.parent.worldToLocal(B.Hips.getWorldPosition(new THREE.Vector3()).add(want.sub(jointsAt))));
    model.updateMatrixWorld(true);
    [["Left", 1], ["Right", -1]].forEach(([s]) => {
      const H = B[s + "UpLeg"].getWorldPosition(new THREE.Vector3());
      // toes tucked under, as boys kneel: the heel is up, so the ankle rises behind the knee (the shin slopes up to it)
      // and the foot stands almost upright on the ball of the foot, the toes bent forward flat on the floor
      const dy = (ANKLE_TUCK - KNEE_UP) * c.scale, run = Math.sqrt(Math.max(0, c.shin * c.shin - dy * dy));
      const ankle = new THREE.Vector3(c.root.x, c.floor + ANKLE_TUCK * c.scale, c.root.z).addScaledVector(c.fwd, c.span - run).addScaledVector(c.side, H.clone().sub(c.root).dot(c.side));
      const ball = ankle.clone().addScaledVector(c.fwd, -BALL_BACK * c.scale).setY(c.floor + BALL_UP * c.scale);
      legTo(B, s, ankle, ball, c.fwd.clone().addScaledVector(c.up, -0.3), kneel);
      const tb = B[s + "ToeBase"];
      if (tb) { // the toes: bent forward along the floor, toward the knees
        const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(tb.getWorldQuaternion(new THREE.Quaternion()));
        const want = c.fwd.clone().addScaledVector(c.up, -0.05).normalize();
        turnBone(tb, new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(dir, want), kneel));
      }
    });
    // nothing below the floor, also on the way down and up (where the standing and kneeling poses are blended): if a
    // foot's joints would sink, the whole body rises by that much
    model.updateMatrixWorld(true);
    let sink = 0;
    ["Left", "Right"].forEach((s) => {
      if (B[s + "ToeBase"]) sink = Math.max(sink, c.floor + BALL_UP * c.scale - B[s + "ToeBase"].getWorldPosition(new THREE.Vector3()).y);
      if (B[s + "Foot"]) sink = Math.max(sink, c.floor + BALL_UP * c.scale - B[s + "Foot"].getWorldPosition(new THREE.Vector3()).y);
    });
    if (sink > 0.001) { B.Hips.position.copy(B.Hips.parent.worldToLocal(B.Hips.getWorldPosition(new THREE.Vector3()).addScaledVector(c.up, sink))); model.updateMatrixWorld(true); }
  }
  const ANKLE_TUCK = 0.14, BALL_BACK = 0.05, BALL_UP = 0.065; // toes tucked: ankle height; the ball of the foot behind and above the floor (its joint is inside the shoe)
  // how far the spine must bend, with the hips raised as in the bow, for the forehead to touch the floor
  // (found once he is fully kneeling, then kept)
  function kraapTouch(model, B, c) {
    if ($w.kraap.touch) return $w.kraap.touch;
    const lower = ["Hips", "LeftUpLeg", "LeftLeg", "LeftFoot", "RightUpLeg", "RightLeg", "RightFoot"], upper = ["Spine02", "Spine01", "Spine", "neck", "Head"];
    const savedQ = [...lower, ...upper].map((n) => B[n] && B[n].quaternion.clone()), savedP = B.Hips.position.clone();
    const restore = () => { [...lower, ...upper].forEach((n, i) => { if (B[n]) B[n].quaternion.copy(savedQ[i]); }); B.Hips.position.copy(savedP); model.updateMatrixWorld(true); };
    const upperQ = upper.map((n) => B[n].quaternion.clone());
    const reset = () => restore();
    // scan for the first bend at which the forehead reaches the floor, then refine; if it never quite
    // does, take the bend that brings it lowest
    const pose = (th) => { reset(); poseLowerBody(model, B, c, 1, 1, PELVIS_SHARE * th); applyBow(B, c.axis, (1 - PELVIS_SHARE) * th, 1, 0); };
    // the lowest point of the head (forehead, face or fringe, whatever the model) is what must just touch the floor
    const heightAt = (th) => { pose(th); return Math.min(foreheadAt(B).y, headLowest(model)) - (c.floor + 0.012); };
    let lo = 0, hi = null, best = 0, bestH = Infinity;
    for (let th = 0; th <= 2.6; th += 0.05) { const h = heightAt(th); if (h < bestH) { bestH = h; best = th; } if (h <= 0) { hi = th; break; } lo = th; }
    if (hi != null) { for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (heightAt(mid) > 0) lo = mid; else hi = mid; } } else hi = best;
    pose(hi);
    const joints = B.LeftUpLeg.getWorldPosition(new THREE.Vector3()).add(B.RightUpLeg.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
    const fh = foreheadAt(B);
    $w.kraap.touch = { theta: hi, fwd: fh.clone().sub(joints).dot(c.fwd), reached: fh.y - c.floor };
    restore();
    return $w.kraap.touch;
  }
  function poseKraap(model, B, st) {
    const up = new THREE.Vector3(0, 1, 0);
    const fwd = new THREE.Vector3(Math.sin($w.player.yaw), 0, Math.cos($w.player.yaw)), side = new THREE.Vector3(Math.cos($w.player.yaw), 0, -Math.sin($w.player.yaw));
    const axis = new THREE.Vector3().crossVectors(up, fwd).normalize();
    const scale = model.getWorldScale(new THREE.Vector3()).y;
    const floor = $w.kraap.floorY + (insideHall($w.kraap.spot.x, $w.kraap.spot.z) ? 0 : $w.PAVING);
    const rest = restPose(model);
    // standing to pet the dog: square to it, feet side by side (the idle stands turned, one foot out toward the dog)
    const sq = $w.kraap.merit && $w.kraap.merit.stand ? smooth(0, 0.8, $w.kraap.t) * (1 - smooth(6.9, 8.1, $w.kraap.t)) : 0;
    if (sq > 0 && B.Hips && B.LeftUpLeg && B.RightUpLeg) {
      model.updateMatrixWorld(true);
      const hipLine = B.LeftUpLeg.getWorldPosition(new THREE.Vector3()).sub(B.RightUpLeg.getWorldPosition(new THREE.Vector3())).setY(0).normalize();
      turnBone(B.Hips, _q2.slerpQuaternions(_q1.identity(), new THREE.Quaternion().setFromUnitVectors(hipLine, side), sq));
    }
    // a straight back and head, facing straight ahead (out of the standing animation's lean and glancing)
    if (rest) ["Spine02", "Spine01", "Spine", "neck", "Head"].forEach((n) => { if (B[n] && rest[n]) B[n].quaternion.slerp(rest[n], Math.max(st.kneel, sq)); });
    model.updateMatrixWorld(true);
    const wp = (n) => B[n].getWorldPosition(new THREE.Vector3());
    // his measurements, from this frame's standing pose
    const thigh = wp("LeftUpLeg").distanceTo(wp("LeftLeg")), shin = wp("LeftLeg").distanceTo(wp("LeftFoot"));
    const joints = wp("LeftUpLeg").add(wp("RightUpLeg")).multiplyScalar(0.5), hipsW = wp("Hips");
    const span = shin - KNEEL_BACK * scale; // knees this far in front of the hip joints when sitting on the heels
    const c = { up, fwd, side, axis, scale, floor, thigh, shin, span, root: new THREE.Vector3($w.player.x, 0, $w.player.z).addScaledVector(fwd, joints.clone().sub(new THREE.Vector3($w.player.x, 0, $w.player.z)).dot(fwd)),
      hipsW, joints, hipsQ: B.Hips.quaternion.clone(), hipsAbove: hipsW.clone().sub(joints) };
    // 1)+2) hips and legs: kneeling, rising as he bows
    const touch = st.kneel > 0.99 ? kraapTouch(model, B, c) : ($w.kraap.touch || { theta: 1.6, fwd: 1.0 });
    poseLowerBody(model, B, c, st.kneel, st.bow, PELVIS_SHARE * touch.theta * st.bow);
    if (sq > 0.001) { // standing to pet the dog: both feet under his hips, side by side and pointing ahead (the idle steps one well forward)
      model.updateMatrixWorld(true);
      const o = new THREE.Vector3($w.player.x, 0, $w.player.z);
      [["Left", 1], ["Right", -1]].forEach(([sd, sg]) => {
        const H = wp(sd + "UpLeg"), ft = wp(sd + "Foot"), tb = B[sd + "ToeBase"] && wp(sd + "ToeBase"); if (!tb) return;
        const across = Math.max(sg * H.clone().sub(o).dot(side), 0.07 * scale) + 0.02 * scale; // (hip width, a little apart)
        const ankle = o.clone().addScaledVector(fwd, H.clone().sub(o).dot(fwd) - 0.02 * scale).addScaledVector(side, sg * across).setY(ft.y);
        const toe = ankle.clone().addScaledVector(fwd, Math.hypot(tb.x - ft.x, tb.z - ft.z)).addScaledVector(side, sg * 0.01 * scale).setY(tb.y);
        legTo(B, sd, ankle, toe, fwd.clone().addScaledVector(up, -0.2), sq);
      });
    }
    // 3) the bow: the rest of the fold in the back, the neck and head bowing until the forehead touches the floor
    applyBow(B, axis, (1 - PELVIS_SHARE) * touch.theta * st.bow, st.bow, st.high);
    model.updateMatrixWorld(true);
    // 4) the hands: a wai at the chest, the high wai, or palms flat on the floor either side of the forehead
    const wsum = st.chest + st.high + st.floor + st.tray + st.reach;
    if (wsum < 0.001) { if ($w.kraap.merit && $w.kraap.merit.items && !$w.kraap.merit.placed) $w.kraap.merit.items.visible = false; return; }
    const shape = handShape(model); if (!shape) return;
    // Kathina: the tray held in both hands at its rim, raised to the forehead or set on the platform edge
    let trayT = null;
    if (st.tray > 0.001 && ($w.kraap.kathin || $w.kraap.meal || $w.kraap.float)) {
      const k = $w.kraap.kathin || $w.kraap.meal || $w.kraap.float, s = k.monk;
      const chestP = B.Spine02.getWorldPosition(new THREE.Vector3()).addScaledVector(fwd, 0.45 * scale).addScaledVector(up, -0.25 * scale);
      const browP = B.Head.getWorldPosition(new THREE.Vector3()).addScaledVector(up, 0.12 * scale).addScaledVector(fwd, (0.3 + $w.TRAY_HALF) * scale);
      const placeP = k.h.g.localToWorld(k.placeAt ? k.placeAt.clone() : new THREE.Vector3(s.lx, s.top + $w.TRAY_GRIP, s.edge - 0.24)); // onto the platform, before the monk's cushion (or a meal tray into his hands)
      const grip = chestP.lerp(browP, st.lift).lerp(placeP, st.place);
      if (!k.released) { k.tray.position.copy(grip).addScaledVector(up, -$w.TRAY_GRIP); k.tray.rotation.set(0, $w.player.yaw, 0); k.tray.visible = st.tray > 0.3; }
      const F = fwd.clone().addScaledVector(up, -0.3 + 0.5 * st.lift).normalize();
      trayT = {};
      [["Left", 1], ["Right", -1]].forEach(([sd, sg]) => {
        const hs = shape[sd], inward = side.clone().multiplyScalar(-sg);
        const P = inward.clone().addScaledVector(F, -inward.dot(F)).normalize(), Q = basisQuat(hs.finger, hs.palm, F, P);
        let reach = -Infinity, along = 0; for (const pt of hs.points) { _v1.copy(pt).applyQuaternion(Q); reach = Math.max(reach, _v1.dot(inward)); along += _v1.dot(F); }
        along /= hs.points.length;
        trayT[sd] = { target: grip.clone().addScaledVector(inward, -($w.TRAY_HALF * scale + reach * scale)).addScaledVector(F, -along * scale), Q,
          pole: new THREE.Vector3().addScaledVector(up, -1).addScaledVector(side, sg * 0.6).addScaledVector(fwd, -0.2) };
      });
    }
    const chest = st.chest > 0.001 ? waiHands(model, B, CHEST_TIP, side, up, fwd, 0) : null;
    const high = st.high > 0.001 ? waiHands(model, B, WAI_LEVELS.buddha.tip, side, up, fwd, 0) : null;
    // palms pressed together while in a wai: the plane follows whichever wai is the main one
    const mainTip = st.high >= st.chest ? (high ? WAI_LEVELS.buddha.tip : null) : (chest ? CHEST_TIP : null);
    if (mainTip != null) waiHands(model, B, mainTip, side, up, fwd, st.chest + st.high); else $w.wai.plane.on = 0;
    const jointsNow = wp("LeftUpLeg").add(wp("RightUpLeg")).multiplyScalar(0.5);
    const rh = ($w.kraap.merit && $w.kraap.merit.hand) || "Right"; // the hand that reaches (the other rests on his thigh)
    const reachT = st.reach > 0.001 && $w.kraap.merit ? kneelHand(model, fwd, up, $w.kraap.t, rh) : null;
    [["Left", 1], ["Right", -1]].forEach(([s, sg]) => {
      const hs = shape[s];
      // palms flat on the floor: fingers forward, palm down, either side of the forehead
      const Qf = basisQuat(hs.finger, hs.palm, fwd, up.clone().negate());
      const palmTop = Math.max(...hs.points.map((q) => q.dot(hs.palm))) * scale;
      const centroid = hs.points.reduce((acc, q) => acc.add(q), new THREE.Vector3()).multiplyScalar(1 / hs.points.length).applyQuaternion(Qf).multiplyScalar(scale);
      const palmAt = jointsNow.clone().addScaledVector(fwd, touch.fwd + 0.02 * scale).addScaledVector(side, sg * 0.2 * scale); // level with the forehead, which rests between them
      const floorT = new THREE.Vector3(palmAt.x - centroid.x, floor + palmTop + 0.003 * scale, palmAt.z - centroid.z);
      const floorPole = side.clone().multiplyScalar(sg * 0.6).addScaledVector(up, -0.8).addScaledVector(fwd, -0.3);
      // blend the three hand positions by their weights
      const target = new THREE.Vector3(), Q = new THREE.Quaternion(), pole = new THREE.Vector3(); let acc = 0;
      const addIn = (w, t, q, pl) => { if (w <= 0.001 || !t) return; acc += w; target.lerp(t, acc === w ? 1 : w / acc); if (acc === w) Q.copy(q); else Q.slerp(q, w / acc); pole.lerp(pl, acc === w ? 1 : w / acc); };
      if (chest) addIn(st.chest, chest[s].target, chest[s].Q, chest.pole(sg));
      if (high) addIn(st.high, high[s].target, high[s].Q, high.pole(sg));
      addIn(st.floor, floorT, Qf, floorPole);
      if (trayT) addIn(st.tray, trayT[s].target, trayT[s].Q, trayT[s].pole);
      if (s === rh && reachT) addIn(st.reach, reachT.target, reachT.Q, new THREE.Vector3().addScaledVector(up, -1).addScaledVector(side, sg * 0.6));
      else if (reachT) { // the free hand rests on his thigh, palm down
        const thighT = wp(s + "UpLeg").lerp(wp(s + "Leg"), 0.6).addScaledVector(up, palmTop + 0.06 * scale).sub(centroid.clone().setY(0));
        addIn(st.reach, thighT, Qf, side.clone().multiplyScalar(sg * 0.8).addScaledVector(fwd, -0.4));
      }
      if (acc > 0.001) armTo(B, s, target, Q, pole, Math.min(1, acc));
    });
    // kneeling offerings: the incense in his right hand as he lights it and plants it, between his palms in the wai
    const m = $w.kraap.merit;
    if (m && m.items && !m.placed) {
      m.items.visible = $w.kraap.t > 3.5;
      if (st.high > st.reach) m.items.position.copy($w.wai.plane.point).addScaledVector(up, -0.06);
      else m.items.position.copy(B.RightHand.getWorldPosition(new THREE.Vector3())).addScaledVector(fwd, 0.06);
      m.items.rotation.set(0, $w.player.yaw, 0);
    }
  }
  // put one arm's wrist at target with the hand turned to Qhand (world), elbow toward pole; blend by weight
  function armTo(B, s, target, Qhand, pole, weight) {
    const arm = B[s + "Arm"], fore = B[s + "ForeArm"], hand = B[s + "Hand"]; if (!arm || !fore || !hand) return;
    const animQ = [arm.quaternion.clone(), fore.quaternion.clone(), hand.quaternion.clone()];
    const A = arm.getWorldPosition(new THREE.Vector3()), E0 = fore.getWorldPosition(new THREE.Vector3()), W0 = hand.getWorldPosition(new THREE.Vector3());
    const a = A.distanceTo(E0), b = E0.distanceTo(W0);
    const toT = target.clone().sub(A); const d = Math.min(toT.length(), a + b - 1e-3); toT.normalize();
    const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x));
    const pl = pole.clone().addScaledVector(toT, -pole.dot(toT)).normalize();
    aimBone(arm, E0, A.clone().addScaledVector(toT, x).addScaledVector(pl, h));
    aimBone(fore, hand.getWorldPosition(new THREE.Vector3()), target);
    hand.getWorldQuaternion(_q1); turnBone(hand, _q2.copy(Qhand).multiply(_q1.invert()));
    [arm, fore, hand].forEach((bn, i) => { const solved = bn.quaternion.clone(); bn.quaternion.copy(animQ[i]).slerp(solved, weight); });
    arm.updateMatrixWorld(true);
  }
  // Seated meditation: face forward with the eyes lowered, hands resting in the lap with the palms up and
  // the right hand lying on the left. The left hand's back rests on the lap (measured from his seated legs);
  // the right hand nests on it, and where the two thick cartoon hands meet they are pressed flat against
  // each other in the shader (the same as the wai's palms), so they lie together without passing through.
  const SIT_NEST = 0.55; // how much of the stacked thickness the right hand sinks onto the left (pressed flat)
  function lapSurface(model, B) {
    if (model.userData.lapSurface != null) return model.userData.lapSurface;
    if ($w.sit.w < 0.98) return 0.12; // measured once he is fully seated
    let sk = null; model.traverse((o) => { if (!sk && o.isSkinnedMesh) sk = o; }); if (!sk) return 0.12;
    const bones = sk.skeleton.bones, legs = new Set(["LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase", "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase"].map((n) => bones.findIndex((b) => b.name === n)));
    const si = sk.geometry.attributes.skinIndex, sw = sk.geometry.attributes.skinWeight, n = sk.geometry.attributes.position.count;
    const c = lapCentre(B), v = new THREE.Vector3(); let top = -Infinity;
    model.updateMatrixWorld(true);
    for (let i = 0; i < n; i++) {
      let wl = 0; for (let k = 0; k < 4; k++) if (legs.has(si.getComponent(i, k))) wl += sw.getComponent(i, k);
      if (wl < 0.6) continue;
      sk.getVertexPosition(i, v); v.applyMatrix4(sk.matrixWorld);
      if (Math.hypot(v.x - c.x, v.z - c.z) < 0.09) top = Math.max(top, v.y);
    }
    model.userData.lapSurface = top > -Infinity ? (top - c.y) / model.getWorldScale(new THREE.Vector3()).y : 0.12;
    return model.userData.lapSurface;
  }
  const lapCentre = (B) => B.Hips.getWorldPosition(new THREE.Vector3()).lerp(B.LeftLeg.getWorldPosition(new THREE.Vector3()).add(B.RightLeg.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5), 0.5);
  function poseSit(model, B, w) {
    const rest = restPose(model);
    if (rest) ["neck", "Head"].forEach((n) => { if (B[n] && rest[n]) B[n].quaternion.slerp(rest[n], w); });
    model.updateMatrixWorld(true);
    const up = new THREE.Vector3(0, 1, 0);
    const side = B.LeftArm.getWorldPosition(new THREE.Vector3()).sub(B.RightArm.getWorldPosition(new THREE.Vector3())).setY(0).normalize();
    const fwd = new THREE.Vector3().crossVectors(side, up).normalize(), axis = new THREE.Vector3().crossVectors(up, fwd).normalize();
    [["neck", 0.08], ["Head", 0.1]].forEach(([n, a]) => { if (B[n]) turnBone(B[n], _q2.setFromAxisAngle(axis, a * w)); }); // eyes lowered
    const shape = handShape(model); if (!shape || !B.Hips || !B.LeftLeg || !B.RightLeg) return;
    const scale = model.getWorldScale(new THREE.Vector3()).y;
    const c = lapCentre(B);
    const pd = (hs) => hs.points.map((q) => q.dot(hs.palm));
    const leftBack = -Math.min(...pd(shape.Left)) * scale, leftPalm = Math.max(...pd(shape.Left)) * scale, rightBack = -Math.min(...pd(shape.Right)) * scale;
    const leftAxisY = c.y + lapSurface(model, B) * scale + leftBack + 0.004 * scale;       // the left hand's back rests on the lap
    const full = leftPalm + rightBack, rightAxisY = leftAxisY + full * (1 - SIT_NEST);       // the right hand lies on it
    const contactY = leftAxisY + leftPalm - full * SIT_NEST / 2;                               // where the two meet
    if (!($w.wai.t >= 0 && waiWeights()[0] > 0.5)) { $w.wai.plane.normal.copy(up); $w.wai.plane.point.set(c.x, contactY, c.z); $w.wai.plane.on = w; }
    [["Left", 1, leftAxisY], ["Right", -1, rightAxisY]].forEach(([s, sg, ay]) => {
      const hs = shape[s];
      const F = side.clone().multiplyScalar(-sg), Q = basisQuat(hs.finger, hs.palm, F, up); // fingers across, palm up
      const centroid = hs.points.reduce((acc, q) => acc.add(q), new THREE.Vector3()).multiplyScalar(1 / hs.points.length).applyQuaternion(Q).multiplyScalar(scale);
      const target = new THREE.Vector3(c.x - centroid.x, ay, c.z - centroid.z); // palms over each other, at their own height
      armTo(B, s, target, Q, side.clone().multiplyScalar(sg * 0.8).addScaledVector(up, -0.6), w);
    });
  }
  // The wai's hands: a lotus bud. Each hand stands upright with its palm turned toward the other hand, tops
  // leaning in a little; the wrists are placed from the real hand mesh so the fingertips meet exactly at the
  // middle, at the given height on his face (head space), following the head as it bows. The fleshier palms
  // that would pass the middle are pressed flat against it in the shader (see pressHands).
  function waiHands(model, B, tipLevel, side, up, fwd, on) {
    const shape = handShape(model); if (!shape) return null;
    const spineQ = B.Spine.getWorldQuaternion(new THREE.Quaternion());
    const bodyUp = new THREE.Vector3(0, 1, 0).applyQuaternion(spineQ), bodyFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(spineQ);
    const scale = model.getWorldScale(new THREE.Vector3()).y; // world units per model unit (1 for the boy's holder)
    const headScale = B.Head.getWorldScale(new THREE.Vector3()).y || 1;
    const tipAt = new THREE.Vector3(0, tipLevel, 0.36).multiplyScalar(1 / headScale).applyMatrix4(B.Head.matrixWorld);
    const tipLen = (shape.Left.tipY + shape.Right.tipY) / 2;
    const fingersUp = up.clone().addScaledVector(fwd, 0.15).normalize();
    const mid = tipAt.addScaledVector(fingersUp, -tipLen * scale); // between the wrists
    $w.wai.plane.normal.copy(side).negate(); $w.wai.plane.point.copy(mid); $w.wai.plane.on = on; // where the hands meet
    const out = { pole: (sg) => new THREE.Vector3().addScaledVector(bodyUp, -1).addScaledVector(side, sg * 0.5).addScaledVector(bodyFwd, -0.15) };
    [["Left", 1], ["Right", -1]].forEach(([s, sg]) => {
      const hs = shape[s], inward = side.clone().multiplyScalar(-sg);                       // toward the other hand
      const P0 = inward.clone().addScaledVector(fingersUp, -inward.dot(fingersUp)).normalize();
      const F = fingersUp.clone().multiplyScalar(Math.cos(WAI_LEAN)).addScaledVector(P0, Math.sin(WAI_LEAN)).normalize(); // tops lean in
      const P = P0.clone().addScaledVector(F, -P0.dot(F)).normalize();
      const Q = basisQuat(hs.finger, hs.palm, F, P);
      // how far this hand's fingertips reach toward the middle: the wrist goes that far out, so they meet exactly
      let reach = -Infinity; for (const pt of hs.tips) reach = Math.max(reach, _v1.copy(pt).applyQuaternion(Q).dot(inward));
      out[s] = { target: mid.clone().addScaledVector(inward, -(reach + WAI_GAP) * scale), Q };
    });
    return out;
  }
  // a modest bow, mostly of the head, as in an everyday wai
  function poseWaiCore(model, B, hands, bow) {
    if (hands <= 0 && bow <= 0) return;
    // face straight ahead: ease the neck and head out of the idle's glancing around, back to their rest pose
    const rest = restPose(model);
    if (rest) ["neck", "Head"].forEach((n) => { if (B[n] && rest[n]) B[n].quaternion.slerp(rest[n], Math.max(hands, bow)); });
    model.updateMatrixWorld(true);
    const up = new THREE.Vector3(0, 1, 0);
    const side = B.LeftArm.getWorldPosition(new THREE.Vector3()).sub(B.RightArm.getWorldPosition(new THREE.Vector3())).setY(0).normalize(); // toward his left
    const fwd = new THREE.Vector3().crossVectors(side, up).normalize();                                   // the way he faces
    // 1) the bow: spread over the spine, a little more in the neck and head
    const axis = new THREE.Vector3().crossVectors(up, fwd).normalize();
    const L = WAI_LEVELS[$w.wai.level] || WAI_LEVELS.peer;
    ["Spine02", "Spine01", "Spine", "neck", "Head"].forEach((n, i) => { if (B[n]) turnBone(B[n], _q2.setFromAxisAngle(axis, L.bow[i] * bow)); });
    if (hands <= 0.001) return;
    // 2) the hands: a lotus bud (see waiHands), placed with the two-bone reach solver
    const T = waiHands(model, B, L.tip, side, up, fwd, hands); if (!T) return;
    [["Left", 1], ["Right", -1]].forEach(([s, sg]) => armTo(B, s, T[s].target, T[s].Q, T.pole(sg), hands));
  }

  return { WAI_LEVELS, monksNear, waiLevelHere, startWai, waiWeights, _v1, _q1, _q2, turnBone, handShape, addLids, kidEyes, eyesStep, pressHands, updatePress, restPose, waiBegin, waiMark, poseOverlays, poseWai, phabphiap, applyBow, poseKraap, armTo, lapCentre, poseWaiCore };
}
