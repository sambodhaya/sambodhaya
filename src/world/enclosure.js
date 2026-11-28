import * as THREE from "three";
import { txo } from "./settings.js";
import { mergeStatic } from "./merge.js";

// The temple wall (kampaeng kaew): white, with lotus-bud posts.
// White plaster on a moulded plinth, topped with a rounded lotus coping (บัวคว่ำบัวหงาย); between the lengths, square
// posts with a stepped capital, a bowl of lotus petals and a gilded lotus bud (บัวตูม). Every piece is instanced.
export function createEnclosure($w) {
  const { BRIDGE, CONTENT, MAT, MONK_TURN, P, ROAD, S, WALL_PLASTER, WALL_WHITE, YAKSHA_H, add, canvasTexture, floors, infoSpot, pathStones, paths, props, scene, sign, thaiRoof } = $w;
  {
    const R = 76, segs = 72, wallMat = WALL_PLASTER;
    const segLen = 2 * Math.PI * R / segs;
    const list = [];
    for (let i = 0; i < segs; i++) { const a = (i + 0.5) / segs * Math.PI * 2; const x = Math.cos(a) * R, z = Math.sin(a) * R; if (z > 60 && Math.abs(x) < 4) continue; list.push([x, z, a]); }
    const L = segLen + 0.06, lathe = (pts, n = 14) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
    // [geometry, material, height of its middle, on a post (else along the wall)]
    const parts = [
      [new THREE.BoxGeometry(L, 1.8, 0.6), wallMat, 0.9, false],
      [new THREE.BoxGeometry(L, 0.3, 0.84), WALL_WHITE, 0.15, false],                                  // the plinth
      [new THREE.BoxGeometry(L, 0.08, 0.72), WALL_WHITE, 0.34, false],
      [new THREE.BoxGeometry(L, 0.1, 0.8), WALL_WHITE, 1.85, false],                                   // the coping: a fillet,
      [new THREE.CylinderGeometry(0.3, 0.3, L, 16).rotateZ(Math.PI / 2).scale(1, 0.5, 1), WALL_WHITE, 1.93, false], // a rounded lotus roll,
      [new THREE.BoxGeometry(L, 0.07, 0.24), WALL_WHITE, 2.08, false],                                 // and a ridge
      [new THREE.BoxGeometry(1.08, 0.36, 1.08), WALL_WHITE, 0.18, true],                               // the post: its foot,
      [new THREE.BoxGeometry(0.8, 2.0, 0.8), wallMat, 1.36, true],                                     // shaft,
      [new THREE.BoxGeometry(0.98, 0.12, 0.98), WALL_WHITE, 2.42, true],                               // stepped capital,
      [new THREE.BoxGeometry(0.88, 0.1, 0.88), WALL_WHITE, 2.53, true],
      [lathe([[0, 0], [0.3, 0], [0.42, 0.1], [0.46, 0.22], [0.34, 0.26], [0, 0.26]]), WALL_WHITE, 2.58, true], // a bowl of petals,
      [lathe([[0, 0], [0.28, 0.02], [0.34, 0.2], [0.3, 0.42], [0.18, 0.62], [0.06, 0.78], [0, 0.86]]), MAT.gold, 2.8, true], // the lotus bud
    ];
    const o = new THREE.Object3D();
    for (const [geo, mat, y, onPost] of parts) {
      const m = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach(([x, z, a], i) => {
        const pa = onPost ? a + Math.PI / segs : a;
        o.position.set(onPost ? Math.cos(pa) * R : x, y, onPost ? Math.sin(pa) * R : z); o.rotation.set(0, -a + Math.PI / 2, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      });
      m.castShadow = true; m.receiveShadow = true; scene.add(m);
    }

    // the gateway in the wall, where the bridge arrives
    const GZ = Math.sqrt(R * R - 25);
    [-1, 1].forEach((sg) => {
      // a gate pillar: a moulded foot, a white shaft with a red panel framed in gold on each face, a lotus capital
      const px = sg * 4.6;
      add(new THREE.BoxGeometry(1.9, 0.6, 1.9), WALL_WHITE, px, 0.3, GZ);
      add(new THREE.BoxGeometry(1.7, 0.15, 1.7), MAT.gold, px, 0.68, GZ, scene, false);
      add(new THREE.BoxGeometry(1.4, 4.7, 1.4), wallMat, px, 0.75 + 2.35, GZ);
      for (let k = 0; k < 4; k++) {
        const ang = k * Math.PI / 2, nx = Math.sin(ang), nz = Math.cos(ang);
        const f = add(new THREE.BoxGeometry(0.9, 3.1, 0.04), MAT.gold, px + nx * 0.71, 3.2, GZ + nz * 0.71, scene, false); f.rotation.y = ang;
        const p = add(new THREE.BoxGeometry(0.72, 2.92, 0.05), MAT.lacquer, px + nx * 0.72, 3.2, GZ + nz * 0.72, scene, false); p.rotation.y = ang;
        const d = add(new THREE.BoxGeometry(0.3, 0.3, 0.05), MAT.gold, px + nx * 0.75, 3.2, GZ + nz * 0.75, scene, false); d.rotation.set(0, ang, Math.PI / 4); // a gold lozenge at its heart
      }
      add(new THREE.BoxGeometry(1.62, 0.18, 1.62), MAT.gold, px, 5.5, GZ, scene, false);
      add(new THREE.BoxGeometry(1.5, 0.3, 1.5), WALL_WHITE, px, 5.74, GZ);
      add(new THREE.BoxGeometry(1.6, 0.3, 1.6), MAT.gold, px, 6.0, GZ, scene, false);
      add(new THREE.BoxGeometry(1.5, 1.8, 0.6), wallMat, sg * 6, 0.9, GZ - 0.1);           // short wall to meet the ring
      add(new THREE.BoxGeometry(1.6, 0.3, 0.84), WALL_WHITE, sg * 6, 0.15, GZ - 0.1, scene, false);
      add(new THREE.BoxGeometry(1.6, 0.1, 0.8), WALL_WHITE, sg * 6, 1.85, GZ - 0.1, scene, false);
      add(new THREE.CylinderGeometry(0.3, 0.3, 1.6, 16).rotateZ(Math.PI / 2).scale(1, 0.5, 1), WALL_WHITE, sg * 6, 1.93, GZ - 0.1, scene, false);
    });
    add(new THREE.BoxGeometry(10.6, 0.8, 1.6), MAT.lacquer, 0, 6.5, GZ);
    add(new THREE.BoxGeometry(10.7, 0.12, 1.7), MAT.gold, 0, 6.1, GZ, scene, false);
    { const gg = new THREE.Group(); gg.position.z = GZ; scene.add(gg); thaiRoof(gg, [{ w: 11.4, d: 3, h: 3.0, y: 6.9, chofa: true }], { block: false }); }
    // the two guardian giants (ยักษ์ทวารบาล), as at the gates of Wat Arun: on white pedestals either side of the
    // gateway, just outside the wall, facing out over the naga bridge to meet those who come. Green on the left as
    // you arrive, white on the right; friendly rather than fearsome, in the boy's style.
    const YZ = GZ + 1.5, YX = 7.2;
    [[-1, "yaksha-green"], [1, "yaksha-white"]].forEach(([sg, name]) => {
      add(new THREE.BoxGeometry(2.3, 0.7, 1.9), wallMat, sg * YX, 0.35, YZ);
      add(new THREE.BoxGeometry(2.45, 0.12, 2.05), MAT.gold, sg * YX, 0.72, YZ, scene, false);
      props(name, YAKSHA_H, [[sg * YX, YZ, MONK_TURN, 0.78]]); infoSpot("yaksha", sg * YX, 3.2, YZ, 2.2, 2.8);
    });
    sign(txo(CONTENT.signs.gate.title), txo(CONTENT.signs.gate.sub), "☸", 0, 12.4, GZ, 6);
  }

  // ---- the bridge over the moat ----
  // a gently arched stone bridge whose railings are nagas (ราวนาค): each handrail is the serpent's golden scaled
  // body, rising at both ends of the bridge into a rearing many-headed naga that guards the way; you walk over its arch
  const nagaHeads = [], NAGA_H = 2.0, NAGA_BACK = 1.05; // the serpent's height; how far its middle sits back from the pedestal
  // gold scales with a green-and-red glass inlay, drawn once and repeated along the body
  const nagaScales = (() => {
    const t = canvasTexture(128, 128, (c, w, h) => {
      c.fillStyle = "#c9932a"; c.fillRect(0, 0, w, h);
      for (let row = 0; row < 5; row++) for (let col = -1; col < 5; col++) {
        const cx = col * 32 + (row % 2) * 16 + 16, cy = row * 28 + 14;
        c.beginPath(); c.arc(cx, cy, 17, 0, Math.PI); c.fillStyle = (row + col) % 3 === 0 ? "#2f8a5a" : "#e2b347"; c.fill();
        c.lineWidth = 3; c.strokeStyle = "#7d5512"; c.stroke();
        if ((row * 3 + col) % 5 === 0) { c.beginPath(); c.arc(cx, cy + 6, 4, 0, Math.PI * 2); c.fillStyle = "#b8302a"; c.fill(); }
      }
    });
    t.repeat.set(26, 3);
    return new THREE.MeshStandardMaterial({ map: t, metalness: 0.55, roughness: 0.35 });
  })();
  // a gently arched stone bridge with white balustrades and gold lotus-bud posts; you walk over its arch
  {
    const bridge0 = scene.children.length;
    const ZC = BRIDGE.zc, H = BRIDGE.half, RISE = 1.1, BW = ROAD; // as wide as the road it carries
    const topY = (u) => RISE * (1 - (u / H) ** 2);
    const sh = new THREE.Shape(); const N = 24;
    for (let i = 0; i <= N; i++) { const u = -H + (2 * H * i) / N; i ? sh.lineTo(u, topY(u)) : sh.moveTo(u, topY(u)); }
    for (let i = N; i >= 0; i--) { const u = -H + (2 * H * i) / N; sh.lineTo(u, topY(u) - 0.7); }
    const deckGeo = new THREE.ExtrudeGeometry(sh, { depth: BW, bevelEnabled: false });
    deckGeo.rotateY(Math.PI / 2); deckGeo.translate(-BW / 2, 0, 0);
    add(deckGeo, P("brick_pavement_02", 0.35, 0.35, { color: new THREE.Color(1.75, 1.5, 1.2) }), 0, 0, ZC); // (only its sides show: the road's stones lie on top)
    floors.push({ x: 0, z: ZC, c: 1, s: 0, hx: BW / 2, hz: H, y: RISE + 0.02, arch: true });
    paths.push({ x1: 0, z1: ZC - H, x2: 0, z2: ZC + H, w: BW }); // footsteps sound like stone here
    pathStones(0, ZC - H, 0, ZC + H, BW, (x, z) => (RISE + 0.02) * (1 - ((z - ZC) / H) ** 2)); // the road's own stones, carried over the arch at the height feet walk
    const white = S(0xfbf6ec, { roughness: 0.8 });
    [-1, 1].forEach((sg) => {
      const x = sg * (BW / 2 - 0.2);
      // white balusters carry the serpent's body
      for (let i = 1; i <= 7; i++) {
        const u = -H + 0.4 + (2 * H - 0.8) * i / 8;
        add(new THREE.BoxGeometry(0.28, 0.95, 0.28), white, x, topY(u) + 0.475, ZC - u);
        add(new THREE.BoxGeometry(0.34, 0.08, 0.34), MAT.gold, x, topY(u) + 0.95, ZC - u, scene, false);
      }
      const low = []; for (let i = 0; i <= 20; i++) { const u = -H + 0.4 + (2 * H - 0.8) * i / 20; low.push(new THREE.Vector3(x, topY(u) + 0.4, ZC - u)); }
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(low), 40, 0.05, 8), white, 0, 0, 0, scene, true);
      // the naga's body is the handrail: scaled and golden, gently undulating, with a crest of gold fins along its back;
      // at each end it rises into a rearing head (the model, on a white pedestal, looks out along the road)
      const U0 = -H + 0.55, U1 = H - 0.55, body = [];
      for (let i = 0; i <= 48; i++) { const u = U0 + (U1 - U0) * i / 48; body.push(new THREE.Vector3(x, topY(u) + 1.02 + Math.sin(i / 48 * Math.PI * 6) * 0.07, ZC - u)); }
      const curve = new THREE.CatmullRomCurve3(body);
      add(new THREE.TubeGeometry(curve, 160, 0.17, 12), nagaScales, 0, 0, 0, scene, true);
      for (let i = 1; i < 44; i++) {
        const t = i / 44, pnt = curve.getPointAt(t), tan = curve.getTangentAt(t);
        const fin = add(new THREE.ConeGeometry(0.07, 0.24, 4), MAT.gold, pnt.x, pnt.y + 0.18, pnt.z, scene, false);
        fin.rotation.x = -Math.atan2(tan.y, -tan.z) * 0.6 - 0.35 * Math.sign(-tan.z || 1); fin.scale.set(1, 1, 0.35); // flame-like, leaning back
      }
      [[-H + 0.35, 1], [H - 0.35, -1]].forEach(([u, out]) => {   // out: +1 looks toward +z (the outer bank), -1 toward the temple
        const y = topY(u);
        add(new THREE.BoxGeometry(0.75, 0.55, 1.0), white, x, y + 0.275, ZC - u, scene, true);
        add(new THREE.BoxGeometry(0.85, 0.08, 1.1), MAT.gold, x, y + 0.56, ZC - u, scene, false);
        // the model is a whole serpent in profile, its hood at one end: hood over the pedestal, looking out along the
        // road, and its body lying back along the handrail
        nagaHeads.push([x, ZC - u - out * NAGA_BACK, out > 0 ? -Math.PI / 2 : Math.PI / 2, y + 0.6]);
      });
    });
    nagaHeads.forEach(([hx, hz, , hy]) => infoSpot("naga", hx, hy + 0.8, hz, 1.6));
    mergeStatic(scene, bridge0); // balusters, rails, the naga handrail and its fins: a few meshes
    props("naga", NAGA_H, nagaHeads, { fallback: () => nagaHeads.forEach(([hx, hz, , hy]) => add(new THREE.ConeGeometry(0.35, 1.6, 8), MAT.gold, hx, hy + 0.8, hz)) });
  }

  return {  };
}
