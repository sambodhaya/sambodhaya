import * as THREE from "three";
import { paveNoise } from "./math.js";

// Ground, plaza and paths.
// the ground: the temple island, a moat around it, and the land beyond
export function createGround($w) {
  const { HIGH, MAT, P, S, add, scene, stillWater, tex } = $w;
  const MOAT = { r1: 79, r2: 86, bed: -1.5, water: -0.45 };
  const BRIDGE = { zc: (MOAT.r1 + MOAT.r2) / 2, half: (MOAT.r2 - MOAT.r1) / 2 + 2 }; // lands 2 m onto each bank
  {
    // inner island; its texture coordinates are scaled to match the outer land. Its side stands 5 cm inside the moat's
    // inner bank: at the same radius the two fought over which is in front (a blocky grass-and-rock flicker on the bank)
    const island = new THREE.CylinderGeometry(MOAT.r1 - 0.05, MOAT.r1 - 0.05, 2, 128);
    const uv = island.attributes.uv, k = MOAT.r1 / 120;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * k, 0.5 + (uv.getY(i) - 0.5) * k);
    add(island, MAT.grass, 0, -1, 0, scene, false);
    const outer = new THREE.Mesh(new THREE.RingGeometry(MOAT.r2, 120, 128, 1), MAT.grass);
    outer.rotation.x = -Math.PI / 2; outer.receiveShadow = true; scene.add(outer);
    // the moat: stone banks, a dark bed and still water
    const bankH = -MOAT.bed;
    [MOAT.r1, MOAT.r2].forEach((r) => { const b = add(new THREE.CylinderGeometry(r, r, bankH, 128, 1, true), P("mossy_rock", 40, 0.6), 0, MOAT.bed / 2, 0, scene, false); b.material.side = THREE.DoubleSide; });
    const bed = new THREE.Mesh(new THREE.RingGeometry(MOAT.r1, MOAT.r2, 128, 1), S(0x3d4a35, { roughness: 1 }));
    bed.rotation.x = -Math.PI / 2; bed.position.y = MOAT.bed; scene.add(bed);
    const water = new THREE.Mesh(new THREE.RingGeometry(MOAT.r1, MOAT.r2, 128, 1), stillWater(MAT.water.clone())); // clearer than the ponds: the fish show beneath it
    water.material.opacity = 0.58; water.renderOrder = 2;
    water.rotation.x = -Math.PI / 2; water.position.y = MOAT.water; scene.add(water);
    // (its floating lotus leaves and water lilies: see "lotus ponds")
  }
  // Paving stones. Each stone of the walkways and the plaza is its own low block: a flat top with a sloping edge (eight
  // corners, ten triangles), sitting a little proud of a dark bed, so the joints are real, catch shadow and catch the
  // light at a low sun. One mesh per walkway, so a walkway still costs a single draw. The stones borrow the rock texture
  // the world already has, with its colour taken out, and each stone samples its own window of it, so nothing repeats.
  // Joints a few centimetres wide would shimmer far away, so past a few metres the bed and edges fade to the stone's
  // colour. The tops never rise above the old paving height: feet, decals and everything set on the paving stay as they were.
  const pavingMat = (() => {
    const m = new THREE.MeshStandardMaterial({ map: tex("mossy_rock", "diff", 1, 1), vertexColors: true, roughness: 0.92 });
    if (HIGH) { m.normalMap = tex("mossy_rock", "nor", 1, 1); m.normalScale = new THREE.Vector2(0.45, 0.45); }
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aJoint; varying float vJoint;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvJoint = aJoint;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vJoint;")
        .replace("#include <map_fragment>", `vec4 pvT = texture2D(map, vMapUv); float pvL = dot(pvT.rgb, vec3(0.3, 0.59, 0.11));
          diffuseColor.rgb *= mix(vec3(1.0), pvT.rgb / max(pvL, 0.02), 0.1) * clamp(0.62 + pvL * 2.6, 0.45, 1.3);`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.40, 0.33, 0.25), vJoint * 0.85 * smoothstep(7.0, 34.0, length(vViewPosition)));`);
    };
    m.customProgramCacheKey = () => "paving";
    return m;
  })();
  const srgb = (r, g, b) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
  const STONE = { sand: srgb(196, 180, 154), kerb: srgb(158, 140, 116), bed: srgb(84, 74, 62), algae: srgb(128, 132, 96) };
  function paving(seed) {
    const P = [], N = [], C = [], U = [], J = [], I = [], col = new THREE.Color();
    let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const vert = (x, y, z, n, c, u, v, j) => { P.push(x, y, z); N.push(n.x, n.y, n.z); C.push(c.r, c.g, c.b); U.push(u, v); J.push(j); return P.length / 3 - 1; };
    // a stone over u0..u1 by w0..w1 of the ground `at` lays out; seg pieces along u (for curved stones); wear(x, z, c) shades it
    const stone = (at, u0, u1, w0, w1, { seg = 1, top, foot, tone, bevel = 0.028, wear, rise = () => 0 }) => {
      const jit = () => (rnd() - 0.5) * 0.018, c = [[u0 + jit(), w0 + jit()], [u1 + jit(), w0 + jit()], [u1 + jit(), w1 + jit()], [u0 + jit(), w1 + jit()]];
      const mix = (a, b) => { // a along u, b along w, each 0..1, within the four slightly uneven corners
        const lo = [c[0][0] + (c[1][0] - c[0][0]) * a, c[0][1] + (c[1][1] - c[0][1]) * a], hi = [c[3][0] + (c[2][0] - c[3][0]) * a, c[3][1] + (c[2][1] - c[3][1]) * a];
        return at(lo[0] + (hi[0] - lo[0]) * b, lo[1] + (hi[1] - lo[1]) * b);
      };
      const bu = bevel / (u1 - u0), bw = bevel / (w1 - w0), rim = [], inner = [];
      for (let i = 0; i <= seg; i++) { const a = i / seg; rim.push([a, 0]); inner.push([Math.min(1 - bu, Math.max(bu, a)), bw]); }
      for (let i = seg; i >= 0; i--) { const a = i / seg; rim.push([a, 1]); inner.push([Math.min(1 - bu, Math.max(bu, a)), 1 - bw]); }
      const y = top - rnd() * 0.005, turn = Math.floor(rnd() * 4) * Math.PI / 2, cs = Math.cos(turn), sn = Math.sin(turn), ou = rnd() * 7, ov = rnd() * 7, T = 2.1;
      const uv = (x, z) => [(x * cs - z * sn) / T + ou, (x * sn + z * cs) / T + ov];
      const k = 0.84 + rnd() * 0.3, warm = (rnd() - 0.5) * 0.09, tilt = [(rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.05];
      const shade = (x, z, f) => { col.copy(tone); wear?.(x, z, col); col.multiplyScalar(k * f); col.r *= 1 + warm; col.b *= 1 - warm; return col; };
      const flat = new THREE.Vector3(), slope = new THREE.Vector3(), n = rim.length, a = [], b = [];
      const mid = mix(0.5, 0.5), d = 0.1, slopeX = (rise(mid[0] + d, mid[1]) - rise(mid[0] - d, mid[1])) / (2 * d), slopeZ = (rise(mid[0], mid[1] + d) - rise(mid[0], mid[1] - d)) / (2 * d);
      flat.set(tilt[0] - slopeX, 1, tilt[1] - slopeZ).normalize();
      for (let i = 0; i < n; i++) {
        const [ix, iz] = mix(...inner[i]), [ox, oz] = mix(...rim[i]);
        const t = uv(ix, iz), o = uv(ox, oz);
        a.push(vert(ix, y + rise(ix, iz), iz, flat, shade(ix, iz, 1), t[0], t[1], 0));
        const e = Math.hypot(ox - mid[0], oz - mid[1]) || 1; slope.set((ox - mid[0]) / e * 0.75, 0.66, (oz - mid[1]) / e * 0.75).normalize();
        b.push(vert(ox, foot + rise(ox, oz), oz, slope, shade(ox, oz, 0.58), o[0], o[1], 0.75));
      }
      const p0 = mix(0, 0), p1 = mix(1, 0), p2 = mix(0, 1), flip = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]) > 0; // keep the faces towards the sky
      const tri = (p, q, r) => flip ? I.push(p, q, r) : I.push(p, r, q);
      for (let i = 0; i < seg; i++) { const p = a[i], q = a[i + 1], r = a[n - 1 - i], t = a[n - 2 - i]; tri(p, r, q); tri(q, r, t); }
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(b[i], a[i], b[j]); tri(b[j], a[i], a[j]); }
    };
    const bed = (pts, y) => { // the dark bed in the joints: a flat fan of a strip of points, two by two
      const v = pts.map(([x, z]) => vert(x, y, z, THREE.Object3D.DEFAULT_UP, STONE.bed, x / 2.1, z / 2.1, 1));
      for (let i = 0; i + 3 < v.length; i += 2) { const [p, q, r, t] = [v[i], v[i + 1], v[i + 2], v[i + 3]]; const A = pts[i], B = pts[i + 1], D = pts[i + 2];
        const ccw = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]) > 0; ccw ? I.push(p, r, q, q, r, t) : I.push(p, q, r, q, t, r); }
    };
    const finish = () => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
      g.setAttribute("aJoint", new THREE.Float32BufferAttribute(J, 1)); g.setIndex(I);
      return add(g, pavingMat, 0, 0, 0, scene, false);
    };
    return { stone, bed, finish, rnd };
  }
  // worn paler down the middle where feet go, a little green at the damp edges
  const pathWear = (edge) => (x, z, c) => {
    const e = edge(x, z), p = paveNoise(x * 0.45, z * 0.45), q = paveNoise(x * 1.7 + 9, z * 1.7);
    c.multiplyScalar(0.9 + 0.14 * (1 - e) + 0.12 * (q - 0.5));
    c.lerp(STONE.algae, Math.max(0, e - 0.55) * 0.75 * Math.max(0, p - 0.35) * 1.6);
  };
  // paving is laid flush: its surface is only a few centimetres above the grass, where feet walk.
  // The plaza: sandstone flagstones laid in rings round the Bodhi tree, joints staggered from ring to ring, and a band of
  // darker stone at the edge (real stones, below); this texture is the ring of river pebbles at the foot of the platform.
  const plazaTex = (() => {
    const N = HIGH ? 2048 : 1024, R = 16, px = N / (2 * R), c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d");
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.fillStyle = "#6f6456"; g.fillRect(0, 0, N, N); // the joints
    for (let i = 0; i < 4200; i++) { // the pebbles by the platform
      const a = rnd() * 6.283, r = (6.95 + rnd() * 0.62) * px, s = (0.035 + rnd() * 0.05) * px, v = 120 + rnd() * 110;
      g.fillStyle = `rgb(${v},${v * 0.95},${v * 0.88})`; g.beginPath(); g.ellipse(N / 2 + Math.cos(a) * r, N / 2 + Math.sin(a) * r, s, s * 0.75, rnd() * 3, 0, 6.283); g.fill();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  })();
  {
    const geo = new THREE.CylinderGeometry(16, 16, 0.2, 128), uv = geo.attributes.uv, pos = geo.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + pos.getX(i) / 32, 0.5 - pos.getZ(i) / 32); // the top seen from above: the texture laid flat
    add(geo, new THREE.MeshStandardMaterial({ map: plazaTex, color: 0xd8d2c8, roughness: 0.9 }), 0, -0.08, 0, scene, false);
    const kit = paving(11), TOP = 0.04, FOOT = 0.022, GAP = 0.014, ring = [];
    const wear = pathWear((x, z) => Math.min(1, Math.max(0, (Math.hypot(x, z) - 13) / 3)));
    for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2; ring.push([Math.cos(a) * 7.6, Math.sin(a) * 7.6], [Math.cos(a) * 16, Math.sin(a) * 16]); }
    kit.bed(ring, FOOT);
    const round = (r0, r1, n, tone) => {
      const rm = (r0 + r1) / 2, turn = kit.rnd() * 6.28, at = (u, w) => [Math.cos(u / rm + turn) * w, Math.sin(u / rm + turn) * w], L = 2 * Math.PI * rm / n;
      for (let i = 0; i < n; i++) kit.stone(at, i * L + GAP, (i + 1) * L - GAP, r0 + GAP, r1 - GAP, { seg: 3, top: TOP, foot: FOOT, tone, wear });
    };
    for (let r = 7.6; r < 15.2; r += 1.1) { const r1 = Math.min(15.2, r + 1.1); round(r, r1, Math.round(2 * Math.PI * r1 / 1.25), STONE.sand); } // about a metre and a quarter along the ring
    round(15.2, 16, 96, STONE.kerb);
    kit.finish();
  }
  const paths = []; // for footsteps: stone on paths, grass elsewhere
  const pathStones = (x1, z1, x2, z2, w, rise) => { // rise(x, z): the height of the surface they lie on (the bridge's arch)
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
    const tx = dx / len, tz = dz / len, at = (u, v) => [x1 + tx * u - tz * v, z1 + tz * u + tx * v]; // u along the path, v across it
    const kit = paving(Math.round(Math.abs(x1 * 131 + z1 * 17 + x2 * 7 + z2 * 3)) + 5), TOP = 0.025, FOOT = 0.012, GAP = 0.014, KERB = 0.32, half = w / 2;
    const wear = pathWear((x, z) => Math.min(1, Math.abs((x - x1) * -tz + (z - z1) * tx) / half));
    const lay = (u0, u1, v0, v1, tone) => {
      const [cx, cz] = at((u0 + u1) / 2, (v0 + v1) / 2);
      if (Math.hypot(cx, cz) > 15.6) kit.stone(at, u0 + GAP, u1 - GAP, v0 + GAP, v1 - GAP, { top: TOP, foot: FOOT, tone, wear, rise }); // (the plaza lies over the start of the path)
    };
    if (!rise) kit.bed([at(0, -half), at(0, half), at(len, -half), at(len, half)], FOOT);
    [-1, 1].forEach((sg) => { // kerbs: long, narrow, darker stones down each side
      for (let u = 0, n; u < len; u = n) { n = u + 0.9 + kit.rnd() * 0.6; if (len - n < 0.5) n = len; lay(u, n, sg > 0 ? half - KERB : -half, sg > 0 ? half : -half + KERB, STONE.kerb); }
    });
    for (let u = 0, n; u < len; u = n) { // rows across the path, the joints of each row falling between those of the last
      n = u + 0.55 + kit.rnd() * 0.4; if (len - n < 0.4) n = len;
      for (let v = -half + KERB, e; v < half - KERB; v = e) { e = v + 0.65 + kit.rnd() * 0.6; if (half - KERB - e < 0.4) e = half - KERB; lay(u, n, v, e, STONE.sand); }
    }
    kit.finish();
  };
  const path = (x1, z1, x2, z2, w = 5) => { paths.push({ x1, z1, x2, z2, w }); pathStones(x1, z1, x2, z2, w); };
  // the roads start inside the plaza circle, so no grass shows where a straight edge meets the curve
  const ROAD = 7;
  // the roads run half a metre onto each end of the bridge, so road and bridge join without a gap
  path(0, 13, 0, BRIDGE.zc - BRIDGE.half + 0.5, ROAD); path(0, BRIDGE.zc + BRIDGE.half - 0.5, 0, 98, ROAD); path(0, -13, 0, -44); // entrance and Practice Garden; the hall paths are drawn from the halls themselves
  // the walking-meditation lane (ทางเดินจงกรม) on the lawn by the kuti: a straight strip of raked sand
  const LANE = { x1: 22, z1: -9, x2: 34, z2: -9, w: 1.5 };
  {
    paths.push(LANE);
    const len = Math.hypot(LANE.x2 - LANE.x1, LANE.z2 - LANE.z1);
    const m = add(new THREE.BoxGeometry(LANE.w, 0.12, len + 1), S(0xd9c49a, { roughness: 1 }), (LANE.x1 + LANE.x2) / 2, -0.04, (LANE.z1 + LANE.z2) / 2, scene, false);
    m.rotation.y = Math.atan2(LANE.x2 - LANE.x1, LANE.z2 - LANE.z1); m.receiveShadow = true;
  }

  return { MOAT, BRIDGE, paths, pathStones, path, ROAD, LANE };
}
