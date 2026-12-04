import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { settings } from "./settings.js";
import { loadProp } from "./assets.js";
import { FISH_KINDS, fishHolder, fishCopy, stepSwim } from "./fishSwim.js";
import { smooth, basisQuat } from "./math.js";

// Lotus ponds: lotus, water lilies and koi.
// After Golden Temple (MIT), in Thai kind: in each pond the sacred lotus (บัวหลวง), pink and a few white, stands
// above the water on its stalks, open flowers with layered petals round a golden seed head, buds, and the big
// round leaves held up like bowls with beads of water rolling in them; more leaves float flat with dew on them.
// Water lilies (บัวสาย) open on the water itself, pink, white and violet, on notched pads. Koi drift beneath.
// Everything is a few batches (instancing); the stalks and what they hold sway together in the wind.
export function createLotus($w) {
  const { BRIDGE, FEED_DUR, FEED_TOSSES, FISH_DEPTH, FISH_LEN, FISH_TURN, HIGH, MOAT, POND_WATER, ROAD, S, armTo, fishes, handShape, pellets, ponds, questEvent, ripples, scene, waterAnims, waterTime } = $w;
  {
    const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
    const colorize = (g, f) => { const p = g.attributes.position, c = new Float32Array(p.count * 3), k = new THREE.Color();
      for (let i = 0; i < p.count; i++) { f(k, p.getX(i), p.getY(i), p.getZ(i)); c.set([k.r, k.g, k.b], i * 3); }
      g.setAttribute("color", new THREE.BufferAttribute(c, 3)); return g; };
    // a petal standing up +y, its inner face toward +z: pointed, cupped across, its tip curling in (bend > 0) or out
    const petal = (len, wid, cup, bend, base, tip) => {
      const g = new THREE.PlaneGeometry(1, 1, 4, 7), p = g.attributes.position, A = new THREE.Color(base), B = new THREE.Color(tip);
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i), v = p.getY(i) + 0.5, w = wid * Math.pow(Math.sin(Math.PI * (0.08 + v * 0.92)), 0.75) * (1 - 0.25 * v);
        p.setXYZ(i, u * w, v * len, cup * (2 * u) * (2 * u) * w + bend * v * v * len);
      }
      g.computeVertexNormals();
      return colorize(g, (k, x, y) => k.copy(A).lerp(B, Math.pow(y / len, 1.6)));
    };
    // a flower: rings of [count, tilt from upright, length, width, cup, bend], a seed head and stamens
    const flower = (rings, base, tip, head) => {
      const parts = [], m = new THREE.Matrix4(), r = new THREE.Matrix4();
      rings.forEach(([n, tilt, len, wid, cup, bend], k) => { for (let i = 0; i < n; i++) {
        const g = petal(len, wid, cup, bend, base, tip);
        g.applyMatrix4(m.makeRotationX(-tilt)); g.applyMatrix4(m.makeTranslation(0, 0, -0.02)); g.applyMatrix4(r.makeRotationY((i + k * 0.5) / n * Math.PI * 2)); parts.push(g);
      } });
      if (head) {
        const pod = colorize(new THREE.CylinderGeometry(head, head * 0.75, head * 0.8, 12), (k, x, y) => k.setHex(y > 0 ? 0xd8d45a : 0xb8c050)); pod.translate(0, head * 0.6, 0);
        const st = colorize(new THREE.CylinderGeometry(head * 1.5, head * 1.1, head * 0.7, 16, 1, true), (k) => k.setHex(0xf0b830)); st.translate(0, head * 0.45, 0);
        parts.push(pod, st);
      }
      return mergeGeometries(parts.map((g) => { g.deleteAttribute("uv"); return g.index ? g.toNonIndexed() : g; }));
    };
    const pinkLotus = flower([[4, 0.35, 0.16, 0.12, 0.35, 0.25], [7, 0.75, 0.2, 0.15, 0.32, 0.12], [8, 1.1, 0.21, 0.16, 0.28, -0.05]], 0xfbe6ec, 0xe2588a, 0.045);
    const whiteLotus = flower([[4, 0.35, 0.16, 0.12, 0.35, 0.25], [7, 0.75, 0.2, 0.15, 0.32, 0.12], [8, 1.1, 0.21, 0.16, 0.28, -0.05]], 0xfffbf0, 0xf6eee6, 0.045);
    const lily = (tip) => flower([[6, 0.5, 0.1, 0.05, 0.25, 0.1], [8, 0.95, 0.13, 0.06, 0.2, 0.0], [8, 1.35, 0.14, 0.065, 0.15, -0.05]], 0xfff6e0, tip, 0.022);
    const lilies = [lily(0xe777b0), lily(0xfcfaf6), lily(0x9a8ce8)];
    // a bud: a pointed teardrop, green below and pink at the tip
    const bud = colorize(new THREE.LatheGeometry(Array.from({ length: 9 }, (_, i) => { const v = i / 8; return new THREE.Vector2(0.09 * Math.pow(Math.sin(Math.PI * Math.min(v * 1.1, 1)), 0.85) * (1 - 0.35 * v) + 0.001, v * 0.3); }), 10),
      (k, x, y) => k.setHex(0x8bab55).lerp(new THREE.Color(0xe0628f), Math.min(1, Math.max(0, y / 0.3 - 0.15) * 1.3)));
    // a leaf: round, from the stalk outward; held up it is a shallow bowl, floating it is flat; a lily pad has a notch
    const leafTex = (() => {
      const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d");
      const rg = g.createRadialGradient(128, 128, 4, 128, 128, 128); rg.addColorStop(0, "#a3c777"); rg.addColorStop(0.12, "#78a856"); rg.addColorStop(0.6, "#64984a"); rg.addColorStop(1, "#4d8341");
      g.fillStyle = rg; g.fillRect(0, 0, 256, 256);
      g.strokeStyle = "rgba(190,215,150,0.22)"; g.lineWidth = 1.1;
      for (let i = 0; i < 19; i++) { const a = (i + rnd() * 0.4) / 19 * Math.PI * 2, b = a + (rnd() - 0.5) * 0.12; g.beginPath(); g.moveTo(128, 128); g.quadraticCurveTo(128 + Math.cos(b) * 64, 128 + Math.sin(b) * 64, 128 + Math.cos(a) * 128, 128 + Math.sin(a) * 128); g.stroke(); }
      for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? "40,70,30" : "170,200,130"},0.08)`; g.beginPath(); g.arc(rnd() * 256, rnd() * 256, 2 + rnd() * 6, 0, 7); g.fill(); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
    })();
    const leaf = (depth, notch, wave) => {
      const g = new THREE.LatheGeometry(Array.from({ length: 7 }, (_, i) => new THREE.Vector2(i / 6 + 0.001, depth * Math.pow(i / 6, 1.7))), 28, notch, Math.PI * 2 - notch * 2);
      const p = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z); p.setY(i, p.getY(i) + wave * Math.sin(Math.atan2(z, x) * 7) * r * r); uv.setXY(i, x * 0.5 + 0.5, z * 0.5 + 0.5); }
      g.computeVertexNormals(); return g;
    };
    const standLeaf = leaf(0.42, 0, 0.08), floatLeaf = leaf(0.05, 0, 0.012), lilyPad = leaf(0.01, 0.09, 0);
    const stalk = new THREE.CylinderGeometry(0.014, 0.02, 1, 5, 1, true); stalk.translate(0, 0.5, 0);
    // the wind: what stands sways by its height above the water, stalk and flower alike
    const sway = (mat, key) => { mat.onBeforeCompile = (sh) => {
      sh.uniforms.uWaterTime = waterTime;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uWaterTime;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
        { vec3 ip = instanceMatrix[3].xyz; float hh = max((instanceMatrix * vec4(transformed, 1.0)).y - ${POND_WATER.toFixed(3)}, 0.0);
          float w = (sin(uWaterTime * 1.3 + ip.x * 0.7 + ip.z * 0.5) * 0.6 + sin(uWaterTime * 2.3 + ip.x * 1.3 - ip.z * 0.9) * 0.3) * (0.6 + 0.4 * sin(uWaterTime * 0.35 + ip.x * 0.05));
          vec2 off = vec2(w, w * 0.6) * hh * hh * 0.07 / length(instanceMatrix[0].xyz);
          transformed.xz += off; }`); };
      mat.customProgramCacheKey = () => "lotus-" + key; return mat; };
    const petalMat = sway(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }), "petal");
    const leafMat = sway(new THREE.MeshStandardMaterial({ map: leafTex, roughness: 0.62, side: THREE.DoubleSide }), "leaf");
    const flatLeafMat = new THREE.MeshStandardMaterial({ map: leafTex, roughness: 0.4, side: THREE.DoubleSide });
    const stalkMat = sway(new THREE.MeshStandardMaterial({ color: 0x6f8f45, roughness: 0.7 }), "stalk");
    const budMat = sway(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), "bud");
    const dewMat = sway(new THREE.MeshStandardMaterial({ color: 0xe6f4f2, roughness: 0.02, metalness: 0.1, transparent: true, opacity: 0.6, envMapIntensity: 2.2 }), "dew");
    const dewGeo = new THREE.SphereGeometry(1, 8, 6);
    const lists = new Map(), put = (geo, mat, x, y, z, sc, ry = rnd() * 6.28, sy = sc, col = null, tilt = 0) => {
      const key = geo.uuid + mat.uuid; if (!lists.has(key)) lists.set(key, { geo, mat, items: [] }); lists.get(key).items.push([x, y, z, sc, ry, sy, col, tilt]); };
    const W = POND_WATER;
    const standing = (x, z, h, ry, what) => { // a stalk, and what it holds at the top
      put(stalk, stalkMat, x, W, z, 1.4, ry, h);
      if (what === "leaf") { // held up, tipped a little to one side; the water gathers in the middle and beads on it
        const sc = 0.5 + rnd() * 0.25, tilt = 0.15 + rnd() * 0.3, y0 = W + h - 0.02; put(standLeaf, leafMat, x, y0, z, sc, ry, sc, null, tilt);
        const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, ry, 0, "YXZ")), new THREE.Vector3(sc, sc, sc)), v = new THREE.Vector3();
        const bead = (r, a, size) => { v.set(Math.cos(a) * r, 0.42 * Math.pow(r, 1.7) + 0.08 * Math.sin(a * 7) * r * r + size * 0.5 / sc, Math.sin(a) * r).applyMatrix4(m); put(dewGeo, dewMat, v.x, v.y, v.z, size, 0, size * 0.6); };
        bead(0.12, 0, 0.032); for (let i = 0; i < 3; i++) bead(0.3 + rnd() * 0.45, rnd() * 6.28, 0.012 + rnd() * 0.01); }
      else if (what === "bud") put(bud, budMat, x, W + h - 0.01, z, 1.4 + rnd() * 0.5, ry);
      else put(rnd() < 0.8 ? pinkLotus : whiteLotus, petalMat, x, W + h - 0.01, z, 1.5 + rnd() * 0.5, ry);
    };
    const floating = (x, z, y, sc, kind) => {
      put(kind === "lily" ? lilyPad : floatLeaf, flatLeafMat, x, y + 0.012, z, sc, rnd() * 6.28, sc, kind === "lily" ? 0x8fa86a : 0xffffff);
      const drops = kind === "lily" ? 1 : 2 + Math.floor(rnd() * 3);
      for (let i = 0; i < drops; i++) { const a = rnd() * 6.28, d = sc * (0.2 + rnd() * 0.6); put(dewGeo, dewMat, x + Math.cos(a) * d, y + 0.022 + 0.05 * sc * Math.pow(d / sc, 1.7), z + Math.sin(a) * d, 0.01 + rnd() * 0.012, 0, 0.007); }
    };
    ponds.forEach(({ x, z, r }) => {
      const spots = [], free = (px, pz, gap) => Math.hypot(px - x, pz - z) < r - 0.5 && spots.every(([qx, qz, qg]) => Math.hypot(px - qx, pz - qz) > gap + qg);
      const place = (gap, tries = 40) => { for (let t = 0; t < tries; t++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * (r - 0.6), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (free(px, pz, gap)) { spots.push([px, pz, gap]); return [px, pz]; } } return null; };
      const n = r / 6; // the smaller ponds have fewer
      for (let i = 0; i < Math.round(7 * n); i++) { const s = place(0.6); if (s) standing(...s, 0.6 + rnd() * 0.7, rnd() * 6.28, "leaf"); }
      for (let i = 0; i < Math.round(6 * n); i++) { const s = place(0.4); if (s) standing(...s, 0.8 + rnd() * 0.6, rnd() * 6.28, "flower"); }
      for (let i = 0; i < Math.round(5 * n); i++) { const s = place(0.2); if (s) standing(...s, 0.6 + rnd() * 0.7, rnd() * 6.28, "bud"); }
      for (let i = 0; i < Math.round(14 * n); i++) { const sc = 0.45 + rnd() * 0.3, s = place(sc); if (s) floating(...s, W, sc, "lotus"); }
      for (let i = 0; i < Math.round(7 * n); i++) { const sc = 0.3 + rnd() * 0.1, s = place(sc); if (!s) continue;
        floating(...s, W, sc, "lily"); if (i % 3 !== 2) { const off = sc * 0.5, a = rnd() * 6.28; put(lilies[i % 3], petalMat, s[0] + Math.cos(a) * off, W + 0.02, s[1] + Math.sin(a) * off, 1.4 + rnd() * 0.4); } }
    });
    // the moat: lotus leaves floating along it, with now and then a water lily
    for (let i = 0; i < 70; i++) {
      const a = i * 2.39996, rr = MOAT.r1 + 1 + ((i * 37) % 50) / 10;
      if (Math.sin(a) > 0.97) continue; // keep the water under the bridge clear
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr, sc = 0.5 + rnd() * 0.3;
      floating(x, z, MOAT.water + 0.005, sc, "lotus");
      if (i % 4 === 0) { const b = a + 0.03; floating(Math.cos(b) * (rr + 0.9), Math.sin(b) * (rr + 0.9), MOAT.water + 0.005, 0.34, "lily"); put(lilies[i % 3], petalMat, Math.cos(b) * (rr + 0.9), MOAT.water + 0.025, Math.sin(b) * (rr + 0.9), 1.5); }
    }
    const o = new THREE.Object3D(), c = new THREE.Color();
    for (const { geo, mat, items } of lists.values()) {
      const m = new THREE.InstancedMesh(geo, mat, items.length);
      o.rotation.order = "YXZ";
      items.forEach(([x, y, z, sc, ry, sy, col, tilt], i) => { o.position.set(x, y, z); o.rotation.set(tilt, ry, 0); o.scale.set(sc, sy, sc); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (col != null) m.setColorAt(i, c.setHex(col)); });
      if (items.some((it) => it[6] != null)) items.forEach((it, i) => it[6] == null && m.setColorAt(i, c.setHex(0xffffff)));
      m.computeBoundingSphere(); m.receiveShadow = true; m.castShadow = false; scene.add(m);
    }
    // koi in the ponds: a few each, drifting round under the leaves, now slow, now a little quicker
    const koi = [];
    ponds.forEach((p, k) => { for (let i = 0; i < (HIGH ? 5 : 3) * p.r / 6; i++) koi.push({ p, kind: FISH_KINDS[i % 3], a: rnd() * 6.28, rr: p.r * (0.3 + rnd() * 0.5), dir: rnd() < 0.5 ? 1 : -1, ph: rnd() * 10, o: new THREE.Group() }); });
    koi.forEach((f) => scene.add(f.o));
    FISH_KINDS.forEach((kind) => loadProp(kind).then((src) => {
      if (!src) return;
      const { holder, swim } = fishHolder(src, 0.55, FISH_TURN, 0.45); // (flattened: the ponds are shallow)
      koi.filter((f) => f.kind === kind).forEach((f) => { const c = fishCopy(holder, swim); f.o.add(c.mesh); f.swimmer = c.swimmer; });
    }));
    waterAnims.push((dt, t) => { for (const f of koi) {
      const sp = (0.12 + 0.08 * Math.sin(t * 0.3 + f.ph)) / f.rr * 1.4; f.a += sp * dt * f.dir;
      const rr = f.rr * (1 + 0.15 * Math.sin(t * 0.21 + f.ph * 3)), wob = Math.sin(t * 2.4 + f.ph) * 0.12;
      f.o.position.set(f.p.x + Math.cos(f.a) * rr, 0.522, f.p.z + Math.sin(f.a) * rr);
      f.o.rotation.y = Math.atan2(-Math.sin(f.a) * f.dir, Math.cos(f.a) * f.dir) + wob * (f.swimmer ? 0.2 : 1);
      // the koi swim with their bodies: speed in body lengths a second, and the turn of the circle per body length
      if (f.swimmer) stepSwim(f.swimmer, dt, t, sp * rr / 0.55, -f.dir * 0.55 / rr);
    } });
  }

  const pelletGeo = new THREE.SphereGeometry(0.045, 6, 4), pelletMat = S(0x8a5a2b, { roughness: 1 });
  const rippleGeo = new THREE.RingGeometry(0.85, 1, 32), rippleMat = new THREE.MeshBasicMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
  function addRipple(x, z, size = 0.6, y = MOAT.water + 0.02) { const m = new THREE.Mesh(rippleGeo, rippleMat.clone()); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.userData = { t: 0, size }; scene.add(m); ripples.push(m); }
  const onBridge = (x, z) => Math.abs(x) < ROAD / 2 - 0.4 && Math.abs(z - BRIDGE.zc) < BRIDGE.half - 1.2;
  function startFeed() {
    if ($w.feed.t >= 0 || $w.alms.t >= 0 || $w.kraap.t >= 0 || !onBridge($w.player.x, $w.player.z)) return;
    if ($w.sit.on) { $w.sit.on = false; $w.sit.rise = 0; $w.sit.faceYaw = null; }
    $w.wai.t = -1;
    const side = $w.player.x >= 0 ? 1 : -1, z = Math.max(BRIDGE.zc - 2.5, Math.min(BRIDGE.zc + 2.5, $w.player.z));
    $w.feed.side = side; $w.feed.stand = { x: side * (ROAD / 2 - 1.2), z }; $w.feed.faceYaw = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    $w.feed.spot = new THREE.Vector3(side * (ROAD / 2 + 2.6), MOAT.water, z); $w.feed.t = 0; $w.feed.thrown = 0;
    if ($w.player.mixer) $w.playClip("idle", 0.4);
  }
  // the throwing arm: back beside the shoulder, then forward and up, the food leaving the hand at the top
  const tossW = (t) => { for (const t0 of FEED_TOSSES) { const u = (t - t0) / 1.0; if (u >= 0 && u <= 1) return { u, w: smooth(0, 0.2, u) * (1 - smooth(0.75, 1, u)) }; } return { u: 0, w: 0 }; };
  function poseFeed(model, B) {
    const { u, w } = tossW($w.feed.t); if (w <= 0.001) return;
    const up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(Math.sin($w.player.yaw), 0, Math.cos($w.player.yaw)), side = new THREE.Vector3().crossVectors(up, fwd);
    const shoulder = B.RightArm.getWorldPosition(new THREE.Vector3()), scale = model.getWorldScale(new THREE.Vector3()).y;
    const back = shoulder.clone().addScaledVector(up, 0.05 * scale).addScaledVector(fwd, 0.1 * scale).addScaledVector(side, -0.25 * scale);
    const out = shoulder.clone().addScaledVector(up, 0.2 * scale).addScaledVector(fwd, 0.75 * scale).addScaledVector(side, 0.05 * scale);
    const target = back.lerp(out, smooth(0.3, 0.58, u));
    const shape = handShape(model); if (!shape) return;
    const hs = shape.Right, Q = basisQuat(hs.finger, hs.palm, fwd.clone().addScaledVector(up, 0.3).normalize(), up.clone().negate().addScaledVector(fwd, 0.3).normalize());
    armTo(B, "Right", target, Q, new THREE.Vector3().addScaledVector(up, -1).addScaledVector(side, -0.6), w);
    $w.feed.hand = B.RightHand.getWorldPosition(new THREE.Vector3());
  }
  function feedStep(dt) {
    if ($w.feed.t >= 0) {
      $w.feed.t += dt;
      if ($w.feed.t < 0.8) { $w.player.x += ($w.feed.stand.x - $w.player.x) * Math.min(1, dt * 8); $w.player.z += ($w.feed.stand.z - $w.player.z) * Math.min(1, dt * 8); }
      let dy = $w.feed.faceYaw - $w.player.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); $w.player.yaw += dy * Math.min(1, dt * 8);
      // each toss lets go of a handful of pellets, which arc down onto the water
      const k = FEED_TOSSES.findIndex((t0) => $w.feed.t >= t0 + 0.55 && $w.feed.t - dt < t0 + 0.55);
      if (k >= 0 && $w.feed.hand) {
        for (let i = 0; i < 9; i++) {
          const m = new THREE.Mesh(pelletGeo, pelletMat); m.position.copy($w.feed.hand); scene.add(m);
          const aim = $w.feed.spot.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.6, 0, (Math.random() - 0.5) * 2.2));
          const T = 0.75 + Math.random() * 0.2, v = aim.sub(m.position).multiplyScalar(1 / T); v.y += 0.5 * 9.8 * T; // land at aim after T seconds
          pellets.push({ m, v });
        }
        $w.feed.until = $w.feed.t + 9; $w.feed.thrown++;
      }
      if ($w.feed.t > FEED_DUR) { $w.feed.t = -1; $w.feed.hand = null; feedLeft = 8; questEvent("feed"); }
    } else if (feedLeft > 0) feedLeft -= dt;
    // pellets fall; where they meet the water they ripple and become food
    for (let i = pellets.length - 1; i >= 0; i--) {
      const q = pellets[i]; q.v.y -= 9.8 * dt; q.m.position.addScaledVector(q.v, dt);
      if (q.m.position.y <= MOAT.water) { addRipple(q.m.position.x, q.m.position.z, 0.35); food.push({ x: q.m.position.x, z: q.m.position.z, left: 6 + Math.random() * 3 }); scene.remove(q.m); pellets.splice(i, 1); }
    }
    for (let i = food.length - 1; i >= 0; i--) { food[i].left -= dt; if (food[i].left <= 0) food.splice(i, 1); }
    for (let i = ripples.length - 1; i >= 0; i--) { const r = ripples[i], d = r.userData; d.t += dt; const s = d.size * (0.3 + d.t * 1.6); r.scale.set(s, s, s); r.material.opacity = 0.6 * Math.max(0, 1 - d.t / 1.2); if (d.t > 1.2) { scene.remove(r); r.material.dispose(); ripples.splice(i, 1); } }
  }
  let feedLeft = 0; const food = [];
  // the fish: patrol their stretch of the moat; when there is food nearby they hurry over and nibble at the surface
  let fishTime = 0;
  function fishStep(dt) {
    fishTime += dt; const calm = settings.calmMotion ? 0.5 : 1;
    for (const f of fishes) {
      let goal = null; const px = f.pos.x, pz = f.pos.z, ph0 = f.heading;
      if (food.length) { let best = 26; for (const q of food) { const d = Math.hypot(q.x - f.pos.x, q.z - f.pos.z); if (d < best) { best = d; goal = q; } } }
      if (goal) {
        // to the food, quickly, and up to the surface to take it
        const tx = goal.x + Math.sin(f.ph * 7) * 0.5, tz = goal.z + Math.cos(f.ph * 5) * 0.5;
        const dx = tx - f.pos.x, dz = tz - f.pos.z, d = Math.hypot(dx, dz) || 1, sp = Math.min(d, 2.6 * dt);
        f.pos.x += dx / d * sp; f.pos.z += dz / d * sp;
        const want = Math.atan2(dx, dz); let dh = want - f.heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); f.heading += dh * Math.min(1, dt * 5);
        f.pos.y += ((d < 1.5 ? MOAT.water - 0.03 : MOAT.water - FISH_DEPTH) - f.pos.y) * Math.min(1, dt * 3);
        f.eating = d < 1.5;
        const rr = Math.hypot(f.pos.x, f.pos.z); f.rr = Math.max(MOAT.r1 + 0.8, Math.min(MOAT.r2 - 0.8, rr)); f.a = Math.atan2(f.pos.z, f.pos.x); // where it is now
        if (f.eating && Math.random() < dt * 0.8) addRipple(f.pos.x, f.pos.z, 0.25);
      } else {
        // patrolling: along the ring, turning back at the ends of its stretch
        f.eating = false;
        f.a += f.dir * f.speed * calm * dt / f.rr;
        if (Math.abs(Math.atan2(Math.sin(f.a - f.home), Math.cos(f.a - f.home))) > f.span * 3) f.dir = Math.sign(Math.atan2(Math.sin(f.home - f.a), Math.cos(f.home - f.a)));
        const rr = f.rr + Math.sin(fishTime * 0.3 + f.ph) * 0.8;
        const nx = Math.cos(f.a) * rr, nz = Math.sin(f.a) * rr;
        const want = Math.atan2(nx - f.pos.x, nz - f.pos.z); if (Math.hypot(nx - f.pos.x, nz - f.pos.z) > 1e-4) { let dh = want - f.heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); f.heading += dh * Math.min(1, dt * 3); }
        f.pos.x += (nx - f.pos.x) * Math.min(1, dt * 2); f.pos.z += (nz - f.pos.z) * Math.min(1, dt * 2);
        f.pos.y += ((MOAT.water - FISH_DEPTH) - f.pos.y) * Math.min(1, dt * 1.5);
      }
      // the body sways as the tail beats (faster when hurrying or eating)
      const beat = f.eating || goal ? 9 : 4;
      f.o.position.copy(f.pos); f.o.rotation.set(f.eating ? -0.25 : 0, f.heading + Math.sin(fishTime * beat * calm + f.ph) * (f.swimmer ? 0.03 : 0.18), 0);
      if (f.swimmer && dt > 0) {
        // the koi bend and beat their tails themselves: from how fast they moved and turned this frame (smoothed)
        const d = Math.hypot(f.pos.x - px, f.pos.z - pz) / FISH_LEN, dh = Math.atan2(Math.sin(f.heading - ph0), Math.cos(f.heading - ph0));
        const k = Math.min(1, dt * 4);
        f.spd = (f.spd || 0) + (d / dt - (f.spd || 0)) * k;
        f.trn = (f.trn || 0) + ((d > 1e-4 ? Math.max(-3, Math.min(3, dh / d)) : 0) - (f.trn || 0)) * k;
        stepSwim(f.swimmer, dt, fishTime, f.spd + (f.eating ? 0.6 : 0), f.trn);
      }
    }
  }

  return { addRipple, onBridge, startFeed, poseFeed, feedStep, food, fishStep };
}
