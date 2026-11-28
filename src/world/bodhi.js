import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { settings, tx } from "./settings.js";
import { assetUrl } from "./assets.js";
import { $, esc, openDialog, closeDialog, toast } from "./ui.js";
import { to2d } from "./spot.js";

// The great Bodhi tree itself, at the centre on its platform.
// A living Bodhi tree, about 18 m: its trunk many stems braided into one, flowing out into the roots that spread over the
// earth inside the platform; its limbs forking again and again into fine twigs; and at the twigs' ends the crown, in
// clumps of foliage with sky and branches showing between them, glowing yellow-green where the sun shines through. The
// foliage is drawn as game trees are: each piece a flat card showing a painted spray of ten or so leaves (a 2 x 2 sheet,
// assets/tex/bodhi_leaves.webp), all one batch, so few triangles make a great many leaves (fewer, larger cards on
// phones). The bark is a tiling texture with its relief. On capable devices the light falls through the crown in soft
// shafts. The textures come from .dev/tools/prep-bodhi-tex.mjs. The platform and the earth are above.
export function createBodhi($w) {
  const { BODHI_HOOKS, HIGH, LEAF_TREE, P, add, bodhiLeafShape, camera, colliders, donationBox, fromPlayer, glowTexture, goldLeaf, groundAt, scene, sign, signMats, sun, texLoader, waterAnims, waterTime } = $w;
  {
    const S = 1.6, B = 1.35; // the scale it is drawn at, and the earth's height at the trunk
    const mound = (r) => 1.32 + 0.25 * (1 - Math.min(1, r / 6.7) ** 2); // (the earth inside the platform, as above)
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, V = (x, y, z) => new THREE.Vector3(x, y, z);
    const W = (x, y, z) => V(x * S, B + y * S, z * S); // (trunk, limbs and crown are laid out a size down, then scaled)
    // the wood: tubes that taper along a curve (a TubeGeometry's radius is fixed), a little lumpy, the bark's fibres running
    // along them at its real size, greener where they meet the earth
    const wood = [], BARK = 3.2; // (metres of wood per repeat of the bark)
    const tube = (pts, r0, r1, seg, rad, hooks = false, lumps = 0) => {
      const c = new THREE.CatmullRomCurve3(pts), geo = new THREE.TubeGeometry(c, seg, 1, rad), p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
      const col = new Float32Array(p.count * 3), tone = 0.82 + 0.3 * rnd(), ctr = new THREE.Vector3(), L = c.getLength(), ph = rnd() * 6.28, around = Math.max(1, Math.round(6.283 * (r0 + r1) / 2 / BARK));
      for (let i = 0; i <= seg; i++) {
        const u = i / seg, r = r0 + (r1 - r0) * Math.pow(u, 0.8); c.getPointAt(u, ctr);
        const moss = Math.max(0, 1 - (ctr.y - mound(Math.hypot(ctr.x, ctr.z))) / 1.2) * 0.45;
        for (let j = 0; j <= rad; j++) {
          const k = i * (rad + 1) + j, a = j / rad * 6.283, rr = r * (1 + lumps * (Math.sin(a * 2 + u * 11 + ph) * 0.6 + Math.sin(a * 3 - u * 17 + ph * 2) * 0.4));
          p.setXYZ(k, ctr.x + n.getX(k) * rr, ctr.y + n.getY(k) * rr, ctr.z + n.getZ(k) * rr);
          uv.setXY(k, j / rad * around + ph, u * L / BARK);
          col.set([(1 - moss * 0.45) * tone, (1 - moss * 0.1) * tone, (1 - moss * 0.5) * tone], k * 3);
        }
      }
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals(); wood.push(geo);
      // the given leaves' hooks: under the limb every half metre, off the trunk and below the crown
      if (hooks) for (let L = c.getLength(), d = 0.3; d < L - 0.3; d += 0.55) {
        const u = d / L, p = c.getPointAt(u), r = r0 + (r1 - r0) * Math.pow(u, 0.8);
        if (Math.hypot(p.x, p.z) > 1.5 && p.y < 10.5) BODHI_HOOKS.push([p.x, p.y - r * 0.9, p.z]);
      }
      return c;
    };
    // the trunk: ten stems braided round each other into one, round a core, splaying at the foot
    tube([W(0, -0.1, 0), W(0, 2, 0), W(0, 4.3, 0)], 0.6 * S, 0.2 * S, 10, 12, false, 0.05);
    for (let s = 0; s < 10; s++) {
      const a0 = s / 10 * Math.PI * 2, pts = [], turn = 2.2 + (s % 3) * 0.35;
      for (let k = 0; k <= 9; k++) { const h = k / 9, a = a0 + h * turn, rr = 0.3 + 0.7 * Math.pow(1 - h, 2.4) + 0.04 * Math.sin(h * 9 + s); pts.push(W(Math.cos(a) * rr, -0.12 + h * 4.5, Math.sin(a) * rr)); }
      tube(pts, 0.25 * S, 0.06 * S, HIGH ? 34 : 20, HIGH ? 8 : 6, false, 0.08);
    }
    // the roots: out over the earth and down into it, some with a smaller root off them; all inside the platform's wall
    for (let i = 0; i < 20; i++) {
      let a = (i + rnd() * 0.6) / 20 * Math.PI * 2; const L = 3 + rnd() * 2.2, pts = [];
      for (let k = 0; k <= 6; k++) { const u = k / 6, r = 1.2 + u * L; a += (rnd() - 0.5) * 0.12; pts.push(V(Math.cos(a) * r, mound(r) + 0.95 * Math.pow(1 - u, 2.5) - 0.14 * u * u, Math.sin(a) * r)); }
      const c = tube(pts, 0.46, 0.05, 24, 7, false, 0.1);
      if (rnd() < 0.6) {
        const p0 = c.getPointAt(0.45), b = a + (rnd() < 0.5 ? -0.7 : 0.7), l = 1.2 + rnd() * 1.2, e = (k) => { const x = p0.x + Math.cos(b) * l * k, z = p0.z + Math.sin(b) * l * k; return V(x, mound(Math.hypot(x, z)) + 0.06 - 0.16 * k, z); };
        tube([p0, e(0.5), e(1)], 0.14, 0.03, 10, 5);
      }
    }
    const CROWN = { y: B + 7.6 * S, rx: 7.4 * S, up: 2.5 * S };
    const within = (p) => { const k = Math.hypot(p.x, p.z) / (CROWN.rx * 0.86); if (k > 1) { p.x /= k; p.z /= k; } const h = Math.hypot(p.x, p.z) / CROWN.rx; p.y = Math.min(p.y, CROWN.y + CROWN.up * Math.sqrt(1 - h * h) * 0.8 - 0.9 * S * h * h); return p; }; // (the crown's broad dome)
    // the limbs: from the top of the trunk out and up, the lower ones long and nearly level, the upper ones rising into the
    // crown; each forks and forks again, and the foliage clumps at the fine twigs' ends
    const clumps = [];
    const twig = (p0, b, l, rise, r, depth, hooks) => {
      const p2 = within(V(p0.x + Math.cos(b) * l, p0.y + rise, p0.z + Math.sin(b) * l)), w = b + (rnd() - 0.5) * 0.7;
      const c = tube([p0, within(V(p0.x + Math.cos(w) * l * 0.5, p0.y + rise * 0.62, p0.z + Math.sin(w) * l * 0.5)), p2], r, r * 0.45, depth > 1 ? 10 : depth ? 6 : 3, depth > 1 ? 6 : depth ? 4 : 3, hooks);
      if (!depth || (!HIGH && depth === 1)) { clumps.push(p2); return; }
      for (const u of [0.55, 0.8, 1]) twig(c.getPointAt(u), b + (rnd() - 0.5) * 2, l * (0.5 + rnd() * 0.2), (0.15 + rnd() * 0.55) * l * 0.8, r * 0.5, depth - 1, false);
    };
    const LAYERS = [[[0.15, 1.5, 3.0, 4.5, 5.8], [2.9, 3.9, 4.8, 6.0, 7.4]], [[0.15, 1.2, 2.6, 3.9, 4.9], [3.1, 4.5, 5.7, 7.0, 8.1]], [[0.1, 0.7, 1.4, 2.1, 2.7], [3.2, 5.0, 6.6, 8.0, 9.1]]];
    for (let i = 0; i < 11; i++) {
      const a = (i + 0.35 * rnd()) / 11 * Math.PI * 2 + (i % 3) * 0.7, low = i % 3 === 0, c = Math.cos(a), s = Math.sin(a), [out, up] = LAYERS[i % 3];
      const pts = out.map((r, k) => within(W(c * r + (k ? (rnd() - 0.5) * 0.4 : 0), up[k], s * r + (k ? (rnd() - 0.5) * 0.4 : 0))));
      const limb = tube(pts, 0.29 * S, 0.06 * S, 30, 9, low, 0.06);
      for (const u of [0.34, 0.5, 0.66, 0.82, 1]) twig(limb.getPointAt(u), a + (rnd() < 0.5 ? -1 : 1) * (0.35 + 0.7 * rnd()), (1.3 + rnd() * 1.3) * S, (low ? 0.6 + rnd() : 0.9 + rnd() * 1.1) * S, 0.1 * S, 2, low);
    }
    add(mergeGeometries(wood), P("bodhi_bark", 1, 1, { vertexColors: true }), 0, 0, 0);
    // the crown: leaf-spray cards round the twigs' ends, brighter and yellower outside, on top and toward the sun, deep within
    const sunDir = sun.position.clone().normalize(), sunView = new THREE.Vector3(), leafWind = { value: 0 }, day = { value: 1 };
    const leafSheet = texLoader.load(assetUrl("assets/tex/bodhi_leaves.webp")); leafSheet.colorSpace = THREE.SRGBColorSpace; leafSheet.anisotropy = HIGH ? 8 : 2;
    const crownMat = new THREE.MeshStandardMaterial({ map: leafSheet, alphaTest: 0.42, roughness: 0.5, side: THREE.DoubleSide });
    crownMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uWaterTime: waterTime, uLeafWind: leafWind, uSunView: { value: sunView }, uDay: day });
      // each card shows one of the sheet's four sprays, and flutters from its twig (y = 0 at the top; the tip moves most)
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uWaterTime, uLeafWind;\nattribute vec2 aTile;")
        .replace("#include <uv_vertex>", "#include <uv_vertex>\n      vMapUv = vMapUv * 0.5 + aTile;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
        { vec3 ip = instanceMatrix[3].xyz; float f = sin(uWaterTime * 2.1 + ip.x * 1.7 + ip.z * 1.3) + 0.5 * sin(uWaterTime * 3.7 + ip.y * 2.3);
          transformed.z += f * uLeafWind * -position.y; transformed.x += 0.4 * f * uLeafWind * -position.y; }`);
      // the light through the leaves: they glow where you look toward the sun through them, and a little everywhere
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uSunView; uniform float uDay;")
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * (pow(max(dot(normalize(-vViewPosition), uSunView), 0.0), 3.0) * 1.1 + 0.03) * uDay;
        if (abs(dot(normalize(vNormal), normalize(vViewPosition))) < 0.2) discard; // (a card edge-on shows only streaks)`);
    };
    crownMat.customProgramCacheKey = () => "bodhi-crown";
    const per = Math.round((HIGH ? 7000 : 2000) / clumps.length), N = per * clumps.length, size = HIGH ? 2.5 : 3.3;
    const card = new THREE.PlaneGeometry(size, size).translate(0, -size / 2, 0), tiles = new Float32Array(N * 2);
    const crown = new THREE.InstancedMesh(card, crownMat, N);
    const M4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), s4 = new THREE.Vector3(), col = new THREE.Color();
    const deep = new THREE.Color(0.16, 0.25, 0.14), full = new THREE.Color(0.66, 0.74, 0.5), sunny = new THREE.Color(1.05, 1.02, 0.55);
    clumps.forEach((c, ci) => {
      const R = (HIGH ? 1 : 1.3) * S * (0.7 + rnd() * 0.6);
      for (let j = 0; j < per; j++) {
        const i = ci * per + j; let d; do { d = V(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); } while (d.lengthSq() > 1);
        const x = c.x + d.x * R, y = c.y + d.y * R * 0.5 + 0.5, z = c.z + d.z * R;
        e4.set((rnd() - 0.5) * 1.1, Math.atan2(x, z) + (rnd() - 0.5) * 1.8, (rnd() - 0.5) * 0.9);
        M4.compose(V(x, y, z), q4.setFromEuler(e4), s4.setScalar(0.8 + 0.45 * rnd())); crown.setMatrixAt(i, M4);
        tiles.set([(i % 2) * 0.5, ((i >> 1) % 2) * 0.5], i * 2);
        // lit from outside the clump and the crown: dark low down and deep in, bright at the top and toward the sun
        const out = Math.min(1, Math.max(0, 0.4 + d.y * 0.5 + (Math.hypot(x, z) / CROWN.rx) * 0.25 + ((y - CROWN.y) / CROWN.up) * 0.3 + (rnd() - 0.5) * 0.45));
        col.copy(deep).lerp(full, out); if (d.dot(sunDir) > 0.45 && out > 0.5) col.lerp(sunny, 0.6); crown.setColorAt(i, col);
      }
    });
    card.setAttribute("aTile", new THREE.InstancedBufferAttribute(tiles, 2));
    crown.onBeforeRender = (r, sc, cam) => sunView.copy(sun.position).normalize().transformDirection(cam.matrixWorldInverse);
    crown.castShadow = HIGH; crown.raycast = () => {}; scene.add(crown); // (taps look past the leaves)
    // fresh fallen leaves, yellow and brown, on the earth among the roots
    {
      const n = HIGH ? 160 : 80, fallen = new THREE.InstancedMesh(new THREE.ShapeGeometry(bodhiLeafShape(), 3).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }), n);
      const tones = [0xd9b23c, 0xc8952f, 0xa8752a, 0xe0c25a, 0x9a8a3a];
      for (let i = 0; i < n; i++) {
        const a = rnd() * 6.283, r = 1.8 + Math.sqrt(rnd()) * 4.6;
        M4.compose(V(Math.cos(a) * r, mound(r) + 0.02, Math.sin(a) * r), q4.setFromEuler(e4.set(0, rnd() * 6.283, 0)), s4.setScalar(1.6 + rnd() * 0.6)); fallen.setMatrixAt(i, M4);
        fallen.setColorAt(i, col.setHex(tones[i % tones.length]));
      }
      fallen.receiveShadow = true; fallen.raycast = () => {}; scene.add(fallen);
    }
    // the light falling through the crown in soft shafts, in the sun's direction (capable devices only, as in the halls)
    if (HIGH) {
      const shaftMat = new THREE.ShaderMaterial({
        uniforms: { uTime: waterTime, uDay: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: `varying vec2 vUv; varying float vFace; void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vFace = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float uTime, uDay; varying vec2 vUv; varying float vFace;
          void main() { float along = smoothstep(0.0, 0.25, 1.0 - vUv.y) * smoothstep(0.0, 0.45, vUv.y);
            float shimmer = 0.8 + 0.2 * sin(vUv.x * 30.0 + uTime * 0.3) * sin(vUv.y * 7.0 - uTime * 0.2);
            gl_FragColor = vec4(vec3(1.0, 0.9, 0.62) * pow(vFace, 2.0) * along * shimmer * 0.09 * uDay, 1.0); }` });
      const shafts = [[-3.5, 1.6, 0.8], [1.3, -2.6, 1.1], [3.8, 2.9, 0.7], [-1, 4.2, 0.9], [2.6, -0.3, 0.85], [-4.2, -2.4, 0.75]].map(([ox, oz, w]) => {
        const to = V(ox - sunDir.x * 4, 1.4, oz - sunDir.z * 4), len = (CROWN.y + 2 - to.y) / sunDir.y, from = to.clone().addScaledVector(sunDir, len);
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.6, w * 1.4, len, 16, 1, true), shaftMat);
        beam.position.copy(from).add(to).multiplyScalar(0.5); beam.quaternion.setFromUnitVectors(V(0, 1, 0), sunDir); beam.renderOrder = 4; beam.raycast = () => {}; scene.add(beam); return beam;
      });
      waterAnims.push(() => { const d = Math.max(0, $w.night.d * 1.25 - 0.25); shaftMat.uniforms.uDay.value = d; for (const b of shafts) b.visible = d > 0.01; });
    }
    // each frame: the daylight and the wind
    waterAnims.push(() => {
      day.value = 0.25 + 0.75 * $w.night.d; leafWind.value = settings.calmMotion ? 0 : 0.03 + 0.07 * $w.windGust;
    });
  }

  const leafTree = { list: [], placed: [], byId: new Map(), sel: null, label: null, glow: null, meshes: {}, hooks: {} };
  {
    const T = LEAF_TREE;
    // the hooks by height: the lowest 45% for pink gold, the next third for silver, the highest for gold, each tier's
    // scattered so a new tier fills evenly all round the tree
    {
      let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const H = BODHI_HOOKS.slice().sort((p, q) => p[1] - q[1]), n = H.length, cut = [0, Math.round(n * 0.45), Math.round(n * 0.78), n];
      ["copper", "silver", "gold"].forEach((metal, t) => {
        const hooks = H.slice(cut[t], cut[t + 1]);
        for (let i = hooks.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [hooks[i], hooks[j]] = [hooks[j], hooks[i]]; }
        leafTree.hooks[metal] = hooks;
      });
    }
    // the leaves: one batch per metal, each leaf on a short wire; the wire of a leaf lower on a string meets the tip above
    const LEAF = 2, SPACING = 0.8, leafGeo = mergeGeometries([new THREE.ShapeGeometry(bodhiLeafShape(), 10).translate(0, -0.06, 0), new THREE.CylinderGeometry(0.004, 0.004, 0.08, 4).translate(0, -0.02, 0)]);
    leafGeo.scale(LEAF, LEAF, LEAF); // (0.78 m with its wire: about one string step; large enough to see from the courtyard, several metres up)
    const mats = {
      gold: goldLeaf(0xe2b24c, { side: THREE.DoubleSide, roughness: 0.3 }),
      silver: new THREE.MeshStandardMaterial({ color: 0xeef1f5, metalness: 0.85, roughness: 0.25, side: THREE.DoubleSide }),
      copper: new THREE.MeshStandardMaterial({ color: 0xe0a08e, metalness: 0.8, roughness: 0.3, side: THREE.DoubleSide }),
    };
    const CAP = 1200; // per metal, before the instance buffers need to grow (they do, below)
    const make = (metal, cap) => {
      const old = leafTree.meshes[metal]; if (old) { scene.remove(old); old.dispose(); }
      const m = new THREE.InstancedMesh(leafGeo, mats[metal], cap); m.count = 0; m.cap = cap;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = false; scene.add(m); leafTree.meshes[metal] = m;
    };
    ["gold", "silver", "copper"].forEach((k) => make(k, CAP));
    // (re)hang every leaf from the list
    leafTree.set = (list) => {
      leafTree.list = (Array.isArray(list) ? list : []).filter((l) => l && l.id && mats[l.metal]);
      const seen = { gold: 0, silver: 0, copper: 0 };
      leafTree.placed = leafTree.list.map((l) => {
        const H = leafTree.hooks[l.metal], i = seen[l.metal]++, h = H[i % H.length];
        return { ...l, slot: i, hook: h, depth: Math.floor(i / H.length), ph: (i * 2.39 + l.metal.length) % 6.283, pos: new THREE.Vector3(h[0], h[1] - SPACING * Math.floor(i / H.length) - 0.16 * LEAF, h[2]) };
      });
      leafTree.byId = new Map(leafTree.placed.map((l) => [l.id, l]));
      for (const k of Object.keys(seen)) { if (seen[k] > leafTree.meshes[k].cap) make(k, Math.ceil(seen[k] * 1.5)); leafTree.meshes[k].count = seen[k]; }
      still = false;
    };
    // the leaves swing on their hooks (a string as one), and each turns a little on its own
    const M = new THREE.Matrix4(), L2 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    let time = 0, still = false;
    waterAnims.push((dt) => {
      time += dt;
      const far = fromPlayer(T) > 60;
      if (far && still) return; // out of sight: leave them hanging as they are
      const calm = settings.calmMotion, amp = calm ? 0 : 0.05 + 0.16 * $w.windGust * $w.windGust;
      for (const l of leafTree.placed) {
        const t = time * 1.1 + l.ph;
        e.set(amp * Math.sin(t * 0.9 + l.depth), 0, amp * 0.7 * Math.sin(t * 0.73 + l.ph)); // the string swings from the hook
        M.compose(v.set(l.hook[0], l.hook[1], l.hook[2]), q.setFromEuler(e), one);
        L2.compose(v.set(0, -SPACING * l.depth - 0.03 * LEAF, 0), q.setFromEuler(e.set(0, l.ph + (calm ? 0 : (0.4 + $w.windGust) * Math.sin(time * 0.6 + l.ph * 3)), 0)), one);
        M.multiply(L2); leafTree.meshes[l.metal].setMatrixAt(l.slot, M);
        l.pos.set(0, -0.135 * LEAF, 0).applyMatrix4(M); // (the middle of the leaf: where a tap finds it)
      }
      for (const k in leafTree.meshes) leafTree.meshes[k].instanceMatrix.needsUpdate = true;
      still = far;
      if (leafTree.glow) { const l = leafTree.byId.get(leafTree.sel); if (l) { leafTree.glow.position.copy(l.pos); leafTree.glow.material.opacity = calm ? 0.8 : 0.65 + 0.25 * Math.sin(time * 3); leafTree.label.position.set(l.pos.x, l.pos.y - 1.1, l.pos.z); } }
    });
  }
  const LEAF_METAL = { gold: ["ใบโพธิ์ทอง", "Gold leaf"], silver: ["ใบโพธิ์เงิน", "Silver leaf"], copper: ["ใบโพธิ์นาก", "Pink gold leaf"] };
  const leafName = (l) => l.name || tx("ผู้ไม่ประสงค์ออกนาม", "Anonymous");
  // light one leaf and name it above; with walk, the child goes to stand before it, looking up at it
  const leafLook = { on: false, k: 0, x: 0, z: 0 }; // the camera turned up toward a leaf just walked to
  function showLeaf(id, walk = false) {
    const l = leafTree.byId.get(id); if (!l) return false;
    if (leafTree.label) { scene.remove(leafTree.label); leafTree.label.material.map.dispose(); signMats.splice(signMats.indexOf(leafTree.label.material), 1); }
    const sub = [l.dedication && tx("อุทิศแด่ ", "for ") + l.dedication, l.wish].filter(Boolean).join(" · ") || tx(...LEAF_METAL[l.metal]);
    leafTree.label = sign(leafName(l), sub.length > 46 ? sub.slice(0, 45) + "…" : sub, "🍃", l.pos.x, l.pos.y - 1.1, l.pos.z, 2.6); // (beneath it: above it, the crown would hide it)
    if (!leafTree.glow) { leafTree.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xfff0b0, transparent: true, depthWrite: false, toneMapped: false })); leafTree.glow.scale.set(1.2, 1.2, 1); leafTree.glow.renderOrder = 6; scene.add(leafTree.glow); }
    leafTree.glow.position.copy(l.pos); leafTree.sel = id;
    if (walk) {
      // he stands on the courtyard just outside the platform, on the leaf's side of the tree, looking up at it; the
      // camera, low behind him, turns up toward the leaf (several metres up) until he walks on (leafLook, in the loop)
      const ang = Math.atan2(l.hook[2] - LEAF_TREE.z, l.hook[0] - LEAF_TREE.x), R = LEAF_TREE.r + 2.4;
      $w.player.x = LEAF_TREE.x + Math.cos(ang) * R; $w.player.z = LEAF_TREE.z + Math.sin(ang) * R; $w.player.y = groundAt($w.player.x, $w.player.z);
      $w.player.yaw = Math.atan2(l.pos.x - $w.player.x, l.pos.z - $w.player.z);
      $w.camYaw = Math.atan2($w.player.x - LEAF_TREE.x, $w.player.z - LEAF_TREE.z); $w.camPitch = 0.06; $w.camDist = 8;
      Object.assign(leafLook, { on: true, x: $w.player.x, z: $w.player.z });
    }
    return true;
  }
  // a tap: the leaf nearest the line of sight, if one is close to it (leaves are small: a near miss still counts)
  function leafAtRay() {
    if (!leafTree.placed.length || Math.hypot(camera.position.x - LEAF_TREE.x, camera.position.z - LEAF_TREE.z) > 30) return null;
    let best = null, bestD = 0.45;
    for (const l of leafTree.placed) { const d = $w.ray.ray.distanceToPoint(l.pos); if (d < bestD) { best = l; bestD = d; } }
    return best;
  }
  const LEAF_TREE_PLACE = { id: "leaftree", icon: "🍃", th: "ต้นโพธิ์เงิน-โพธิ์ทอง", en: "Silver & gold Bodhi tree", sub: ["ดูใบโพธิ์ หาชื่อ แขวนใบโพธิ์", "Read the leaves, find a name, hang a leaf"] };
  function openLeafTree() {
    const n = (k) => leafTree.placed.filter((l) => l.metal === k).length;
    openDialog(tx("🍃 ต้นโพธิ์เงิน-โพธิ์ทอง", "🍃 The silver and gold Bodhi tree"),
      `<p>${tx("ทุกใบคือการร่วมสร้างวัดของใครสักคน บางใบอุทิศส่วนกุศลให้คนที่รัก แตะใบโพธิ์บนต้นเพื่ออ่าน", "Every leaf is someone's gift to the temple's building; some are dedicated to someone they love. Tap a leaf on the tree to read it.")}</p>
       <p>${["gold", "silver", "copper"].map((k) => `${tx(...LEAF_METAL[k])} ${n(k)}`).join(" · ")}</p>
       ${leafTree.placed.length ? `<label class="field">${tx("หาใบโพธิ์ (ชื่อหรือคำอุทิศ)", "Find a leaf (a name or a dedication)")}<input id="leaf-q" type="search" autocomplete="off"></label><ul class="places" id="leaf-found"></ul>` : `<p>${tx("ยังไม่มีใบโพธิ์บนต้น ใบแรกอาจเป็นของคุณ", "No leaves on the tree yet. The first could be yours.")}</p>`}
       <p class="note">${tx("สำหรับผู้ใหญ่: ร่วมสมทบทุนสร้างวัด แล้วแขวนใบโพธิ์ที่มีชื่อของคุณหรือคนที่คุณรักได้ ไม่บริจาคก็ได้ วัดเปิดให้ทุกคนเหมือนเดิม", "For adults: give toward the temple's building and hang a leaf with your name, or a loved one's. Giving is entirely optional; the temple is open to everyone just the same.")}</p>
       <div class="row"><a class="btn" href="${to2d("support")}">${tx("แขวนใบโพธิ์ →", "Hang a leaf →")}</a><a class="chip" href="${to2d("tree")}">${tx("ดูทุกใบ", "See every leaf")}</a><button class="chip" data-close>${tx("เดินต่อ", "Keep walking")}</button></div>`);
    const q = $("leaf-q"), out = $("leaf-found"); if (!q) return;
    const list = () => {
      const w = q.value.trim().toLowerCase();
      const hits = (w ? leafTree.placed.filter((l) => [l.name, l.dedication, l.wish].some((s) => s && s.toLowerCase().includes(w))) : leafTree.placed).slice(-12).reverse();
      out.innerHTML = hits.map((l) => `<li><button data-leaf="${esc(l.id)}"><span class="ic">🍃</span><span><strong>${esc(leafName(l))}</strong>${l.dedication ? ` · ${esc(tx("อุทิศแด่ ", "for ") + l.dedication)}` : ""}</span></button></li>`).join("") || `<li>${tx("ไม่พบ", "Nothing found")}</li>`;
    };
    q.addEventListener("input", list); list();
    out.addEventListener("click", (e) => { const b = e.target.closest("[data-leaf]"); if (b) { closeDialog(); showLeaf(b.dataset.leaf, true); } });
  }
  // Before the great Bodhi tree's platform, on the entrance side: the tree's sign, which invites a leaf (the courtyard
  // itself needs none: standing here, its place still offers "where would you like to go today?"), and beside it a
  // smaller donation box with a Bodhi leaf on its front. Standing at the box (E), or tapping it or the sign from anywhere
  // in the courtyard, opens the tree's leaves and the way to hang one.
  const LEAF_BOX = { x: 3.6, z: 8.2, scale: 1.8 }; // (about his height, like the box at the entrance)
  const leafPick = [];
  {
    const g = new THREE.Group(); g.position.set(LEAF_BOX.x, -0.9 * LEAF_BOX.scale, LEAF_BOX.z); g.scale.setScalar(LEAF_BOX.scale); scene.add(g);
    donationBox(g, (c, w = 256, h = 320) => {
      c.clearRect(0, 0, w, h); c.fillStyle = "#8e1f17"; c.fillRect(0, 0, w, h);
      c.strokeStyle = "#e8b84a"; c.lineWidth = 10; c.strokeRect(10, 10, w - 20, h - 20);
      c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#f2cc62";
      c.font = "80px sans-serif"; c.fillText("🍃", w / 2, 92);
      c.font = "40px Itim, sans-serif"; c.fillText("แขวนใบโพธิ์", w / 2, 190);
      c.font = "26px Mali, sans-serif"; c.fillStyle = "#fff4d6"; c.fillText(tx("สำหรับผู้ใหญ่", "Hang a leaf · adults"), w / 2, 246);
    });
    colliders.push({ x: LEAF_BOX.x, z: LEAF_BOX.z, r: 0.6 * LEAF_BOX.scale });
    leafPick.push(g, sign(tx("ต้นโพธิ์เงิน-โพธิ์ทอง", "Silver & gold Bodhi tree"), tx("ร่วมแขวนใบโพธิ์ สร้างวัดด้วยกัน", "Hang a leaf · build the temple together"), "🍃", 0, 3.3, 8.6, 5));
  }
  // the leaves load alongside the temple; a link to one leaf (world.html#leaf=<id>) brings the child to it once the
  // temple has loaded (see the end of this file)
  const leafLink = (location.hash.match(/^#leaf=([a-z0-9]{8,16})$/) || [])[1];
  const leavesLoaded = fetch("/.netlify/functions/leaves").then((r) => (r.ok ? r.json() : [])).catch(() => []).then((list) => leafTree.set(list));
  function goToLinkedLeaf() {
    leavesLoaded.then(() => { if (!showLeaf(leafLink, true)) toast(tx("🍃 ใบโพธิ์นี้ยังไม่ขึ้นต้น จะแขวนเมื่อผู้ดูแลตรวจยอดโอนแล้ว", "🍃 This leaf isn't on the tree yet. It goes up once the caretakers have checked the transfer.")); });
  }

  return { leafTree, leafLook, showLeaf, leafAtRay, LEAF_TREE_PLACE, openLeafTree, LEAF_BOX, leafPick, leafLink, goToLinkedLeaf };
}
