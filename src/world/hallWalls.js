import * as THREE from "three";
import { camBlock, mergeBucket, mergeStatic } from "./merge.js";

// The halls' outside walls, and the white of the temple wall.
// Whitewashed plaster, a little weathered toward the ground; a moulded base (ฐานบัว) with a band of lotus petals;
// pilasters with gold lotus capitals; windows with black lacquer shutters painted in gold (ลายรดน้ำ) under a gold
// crown-shaped frame (ซุ้มหน้าต่าง); and a gold frieze of hanging triangles (กรวยเชิง) under the eaves.
// Outside only: the walls inside, with their boards and murals, stay as they are.
export function createHallWalls($w) {
  const { MAT, WALL_FRIEZE, WALL_PETALS, WALL_PLASTER, WALL_SHUTTER, WALL_WHITE, add, blockers, colliders, floors, goldLeaf, hallLamps, lacquer, marbleFloor, scene, thaiRoof } = $w;
  const crownGeo = (() => { // the window's crown: a gold frame rising in tiers to a point, drawn as its right half and mirrored
    const half = [[0.72, 0], [0.72, 0.14], [0.6, 0.22], [0.58, 0.42], [0.46, 0.5], [0.42, 0.72], [0.3, 0.8], [0.25, 0.98], [0.14, 1.06], [0.08, 1.22], [0, 1.4]];
    const pts = [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y])];
    const sh = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
    return new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false });
  })();
  const boxUV = (w, h, d, uScale, vScale = 1) => { const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uScale, uv.getY(i) * vScale); return g; };
  // one outside wall face: len long, its outer face at (cx, cz), facing outward along yaw (0 = +z)
  function wallFace(mb, { len, cx, cz, yaw, FY, H, windows = true }) {
    const c = Math.cos(yaw), s = Math.sin(yaw), rot = new THREE.Euler(0, yaw, 0);
    const at = (u, y, n) => new THREE.Vector3(cx + u * c + n * s, y, cz - u * s + n * c);
    const put = (mat, geo, u, y, n) => mb.put(mat, geo, at(u, y, n), rot);
    put(WALL_PLASTER, boxUV(len, H, 0.04, len / 4), 0, FY + H / 2, 0.02);
    // the moulded base: a plinth, the band of petals, a fillet
    put(WALL_WHITE, new THREE.BoxGeometry(len + 0.3, 0.32, 0.24), 0, FY + 0.16, 0.12);
    put(WALL_PETALS, boxUV(len + 0.2, 0.26, 0.16, (len + 0.2) / 1.6), 0, FY + 0.45, 0.08);
    put(WALL_WHITE, new THREE.BoxGeometry(len + 0.24, 0.07, 0.2), 0, FY + 0.615, 0.1);
    // the frieze under the eaves
    put(WALL_FRIEZE, boxUV(len, 0.5, 0.05, len / 2), 0, FY + H - 0.3, 0.065);
    // pilasters at the bay lines, and a window in each bay wide enough
    const nb = Math.max(2, Math.round(len / 2.9)), step = (len - 0.7) / nb, ph = H - 1.25;
    for (let i = 0; i <= nb; i++) {
      const u = -len / 2 + 0.35 + i * step;
      put(WALL_WHITE, new THREE.BoxGeometry(0.42, ph, 0.14), u, FY + 0.65 + ph / 2, 0.09);
      put(WALL_WHITE, new THREE.BoxGeometry(0.56, 0.12, 0.2), u, FY + 0.71, 0.1);
      put(MAT.gold, new THREE.BoxGeometry(0.5, 0.1, 0.2), u, FY + H - 0.66, 0.12);
      put(MAT.gold, new THREE.BoxGeometry(0.62, 0.12, 0.24), u, FY + H - 0.56, 0.14);
    }
    if (!windows) return;
    for (let i = 0; i < nb; i++) {
      const u = -len / 2 + 0.35 + (i + 0.5) * step; if (step < 1.8) continue;
      put(MAT.gold, new THREE.BoxGeometry(1.15, 1.9, 0.04), u, FY + 2.0, 0.06);    // the gilded frame
      put(WALL_SHUTTER, new THREE.BoxGeometry(0.95, 1.7, 0.06), u, FY + 2.0, 0.09); // the shutters
      put(WALL_WHITE, new THREE.BoxGeometry(1.35, 0.1, 0.2), u, FY + 1.06, 0.1);   // the sill
      mb.put(MAT.gold, crownGeo, at(u, FY + 2.95, 0.05), rot);                     // the crown above
      mb.put(MAT.lacquer, crownGeo, at(u, FY + 3.02, 0.08), rot, new THREE.Vector3(0.68, 0.66, 1));
    }
  }

  // carved brackets (คันทวย) under the eaves: from a column, an S-curve out and up to the roof's edge
  function eaveBracket(parent, lx, y0, lz, out, up) {
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, up * 0.2, out * 0.35), new THREE.Vector3(0, up * 0.55, out * 0.55), new THREE.Vector3(0, up * 0.85, out * 0.8), new THREE.Vector3(0, up, out)]);
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.06, 6), MAT.gold); m.position.set(lx, y0, lz); m.castShadow = true; parent.add(m);
    const n = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), MAT.gold); n.position.set(lx, y0 + up * 0.55, lz + out * 0.55); parent.add(n); // the naga's coil
  }

  // The halls' columns let the view through: where a column stands between the camera and the child, it turns
  // see-through (a fine dither, no sorting), so walking in to bow the screen isn't all pillar. The columns keep one
  // material each (still merged into one mesh per hall: no extra draw calls); SEE is set every frame by the camera.
  const SEE = { a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() }, on: { value: 0 } };
  function seeThrough(mat, key) {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      if (prev) prev(sh, r);
      sh.uniforms.uSeeA = SEE.a; sh.uniforms.uSeeB = SEE.b; sh.uniforms.uSeeOn = SEE.on;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSeeW;").replace("#include <project_vertex>", "#include <project_vertex>\nvSeeW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vSeeW; uniform vec3 uSeeA, uSeeB; uniform float uSeeOn;")
        .replace("void main() {", `void main() {
          if (uSeeOn > 0.0) { // between the camera (A) and the child (B), within ~0.9 m of the line between them: dithered away
            vec3 ab = uSeeB - uSeeA; float t = clamp(dot(vSeeW - uSeeA, ab) / dot(ab, ab), 0.0, 1.0);
            float f = (1.0 - smoothstep(0.55, 0.95, length(vSeeW - (uSeeA + ab * t)))) * step(0.02, t) * step(t, 0.97) * uSeeOn;
            vec2 g = mod(floor(gl_FragCoord.xy), 4.0); float bayer = mod(g.x * 2.0 + g.y * 3.0 + floor(g.y / 2.0) * 1.5, 4.0) / 4.0 + 0.125;
            if (bayer < f * 0.85) discard;
          }`);
    };
    mat.customProgramCacheKey = () => key;
    return mat;
  }
  const COL_LACQUER = seeThrough(lacquer(0x8e1f17), "lacquer-see"), COL_GOLD = seeThrough(goldLeaf(), "gold-see");
  // A sala you can walk into: stone base, wooden floor, red lacquer columns, a two-tier roof with
  // gold gable panels and chofa finials. Walls on three sides (front open), or none for a pavilion.
  // Everything is built in the hall's own coordinates: +z is the open front.
  function sala({ x, z, rot = 0, W = 13, D = 10, H = 5.6, walls = true }) {
    const FY = 0.35;
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
    const c = Math.cos(rot), s = Math.sin(rot);
    const toWorld = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    const block = (lx, lz, hx, hz) => { const [bx, bz] = toWorld(lx, lz); blockers.push({ x: bx, z: bz, c, s, hx, hz }); };
    const post = (lx, lz, r) => { const [px, pz] = toWorld(lx, lz); colliders.push({ x: px, z: pz, r }); };
    // stone base, front step and wooden floor
    add(new THREE.BoxGeometry(W + 1.6, FY - 0.02, D + 1.6), MAT.stoneDark, 0, (FY - 0.02) / 2, 0, g, false);
    add(new THREE.BoxGeometry(W + 0.4, 0.06, D + 0.4), marbleFloor(W + 0.4, D + 0.4), 0, FY, 0, g, false);
    add(new THREE.BoxGeometry(Math.min(5, W - 2), 0.18, 1), MAT.stoneDark, 0, 0.09, D / 2 + 1.2, g, false);
    { const [sx, sz] = toWorld(0, D / 2 + 1.2); floors.push({ x: sx, z: sz, c, s, hx: Math.min(5, W - 2) / 2, hz: 0.5, y: 0.18 }); } // the step you step up onto
    floors.push({ x, z, c, s, hx: W / 2 + 0.8, hz: D / 2 + 0.8, y: FY + 0.03, hall: true });
    const colGeo = new THREE.CylinderGeometry(0.28, 0.32, H, 16), capGeo = new THREE.CylinderGeometry(0.42, 0.3, 0.45, 16), footGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.25, 16);
    const column = (lx, lz, solid) => {
      add(colGeo, COL_LACQUER, lx, FY + H / 2, lz, g);
      add(capGeo, COL_GOLD, lx, FY + H - 0.85, lz, g, false);
      add(footGeo, COL_GOLD, lx, FY + 0.12, lz, g, false);
      if (solid) post(lx, lz, 0.45);
    };
    const beam = (w, lx, lz, ry = 0) => {
      const b = add(new THREE.BoxGeometry(w, 0.6, 0.5), MAT.lacquer, lx, FY + H - 0.3, lz, g); b.rotation.y = ry;
      const t = add(new THREE.BoxGeometry(w + 0.1, 0.12, 0.56), MAT.gold, lx, FY + H - 0.66, lz, g, false); t.rotation.y = ry;
    };
    let n = Math.max(3, Math.round(W / 2.6)); if (n % 2 === 0) n += 1; // odd gaps: the doorway in the middle stays open
    if (walls) {
      const wall = (w, d, lx, lz) => { const m = add(new THREE.BoxGeometry(w, H, d), MAT.wall, lx, FY + H / 2, lz, g); camBlock.push(m); };
      wall(W, 0.4, 0, -D / 2); wall(0.4, D, -W / 2, 0); wall(0.4, D, W / 2, 0);
      { // the outside faces: back and both sides
        const mb = mergeBucket();
        wallFace(mb, { len: W + 0.4, cx: 0, cz: -D / 2 - 0.2, yaw: Math.PI, FY, H });
        [-1, 1].forEach((sg) => wallFace(mb, { len: D, cx: sg * (W / 2 + 0.2), cz: 0, yaw: sg * Math.PI / 2, FY, H }));
        mb.done(g, { shadow: false });
      }
      block(0, -D / 2, W / 2, 0.3); block(-W / 2, 0, 0.3, D / 2); block(W / 2, 0, 0.3, D / 2);
      // red lacquer wainscot inside
      add(new THREE.BoxGeometry(W - 0.5, 1, 0.05), MAT.lacquer, 0, FY + 0.5, -D / 2 + 0.23, g, false);
      [-1, 1].forEach((sg) => add(new THREE.BoxGeometry(0.05, 1, D - 0.2), MAT.lacquer, sg * (W / 2 - 0.23), FY + 0.5, 0.1, g, false));
      // the two columns either side of the doorway stand at least DOOR from the middle, so the way in is wide enough to walk through
      const DOOR = 1.3;
      for (let i = 0; i <= n; i++) { let lx = -W / 2 + 0.3 + i * (W - 0.6) / n; if (Math.abs(lx) < DOOR) lx = Math.sign(lx) * DOOR; column(lx, D / 2 + 0.2, i > 0 && i < n); }
    } else {
      // open pavilion: columns on all four sides
      for (let i = 0; i <= n; i++) { const lx = -W / 2 + 0.3 + i * (W - 0.6) / n; column(lx, D / 2 + 0.2, true); column(lx, -D / 2 + 0.2, true); }
      beam(W + 0.6, 0, -D / 2 + 0.2);
      [-1, 1].forEach((sg) => beam(D + 0.5, sg * (W / 2 - 0.3), 0, Math.PI / 2));
    }
    beam(W + 0.6, 0, D / 2 + 0.2);
    camBlock.push(add(new THREE.BoxGeometry(W + 0.4, 0.25, D + 0.6), MAT.woodDark, 0, FY + H + 0.12, 0.1, g));
    // the roof: a lower roof stepping down at front and back (ลด), and an upper roof stacked over it (ซ้อน)
    const lw = W + 2.4, ld = D + 3.0, lh = H * 0.74, ly = FY + H + 0.2, cd = ld * 0.62, ed = ld * 0.21, drop = 0.55;
    thaiRoof(g, [
      { w: lw, d: cd, h: lh, y: ly, hong: false },                                                                      // the lower roof's middle
      ...[-1, 1].map((e) => ({ w: lw, d: ed, h: lh, y: ly - drop, z: e * (cd / 2 + ed / 2 - 0.25), ends: [e], chofa: true })), // its lower ends
      { w: W * 0.74, d: D * 0.86, h: H * 0.57, y: FY + H + H * 0.43, chofa: true },                                    // the upper roof
    ]);
    // carved brackets from the front columns up to the eaves
    if (walls) for (let i = 1; i < n; i++) { let lx = -W / 2 + 0.3 + i * (W - 0.6) / n; if (Math.abs(lx) < 1.3) lx = Math.sign(lx) * 1.3; eaveBracket(g, lx, FY + H - 1.5, D / 2 + 0.45, 1.1, 1.2); }
    mergeStatic(g); // the shell is done: base, floor, columns, beams, roof and brackets become a few meshes
    // warm light inside
    const lamp = new THREE.PointLight(0xffd2a0, walls ? 14 : 6, Math.max(W, D) + 2, 2); lamp.position.set(0, FY + H - 0.3, walls ? -D / 4 : 0); g.add(lamp);
    hallLamps.push({ light: lamp, day: lamp.intensity, night: walls ? 34 : 18 });
    return { g, toWorld, block, post, W, D, H, FY, signAt: [...toWorld(0, D / 2 + 2.4), FY + H + H * 0.62] };
  }

  return { SEE, sala };
}
