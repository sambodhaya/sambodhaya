import * as THREE from "three";
import { settings, tx, txo } from "./settings.js";
import { loadProp, fitTo } from "./assets.js";

// Gates (enter left, exit right).
export function createEntrance($w) {
  const { CONTENT, MAT, S, add, blockers, canvasTexture, colliders, groundAt, scene, sign, signDraws } = $w;
  [[-7, txo(CONTENT.signs.welcome), "🚪"], [7, txo(CONTENT.signs.leave), "🚪"]].forEach(([x, label]) => {
    add(new THREE.BoxGeometry(1.8, 0.6, 1.8), MAT.stoneDark, x, 0.3, 36);
    add(new THREE.BoxGeometry(1.1, 6.4, 1.1), MAT.lacquer, x, 3.8, 36);
    add(new THREE.BoxGeometry(1.3, 0.25, 1.3), MAT.gold, x, 1.0, 36, scene, false);
    add(new THREE.BoxGeometry(1.4, 0.35, 1.4), MAT.gold, x, 7.1, 36);
    add(new THREE.ConeGeometry(1.1, 1.6, 4), MAT.roof, x, 8.1, 36).rotation.y = Math.PI / 4;
    add(new THREE.ConeGeometry(0.14, 1.2, 6), MAT.gold, x, 9.4, 36);
    sign(label, "", "🚪", x, 11, 36, 4.4);
    colliders.push({ x, z: 36, r: 1.3 });
  });
  // the two doors: each is half the gateway wide, hinged on its post, so closed they would shut it completely;
  // they stand open, swung in along the sides of the road, and are solid to walk into. Black lacquer painted in gold
  // (ลายรดน้ำ) like the hall windows, in three panels under raised gilded frames: a frieze of flame scrolls at the
  // top, a lattice of gold flowers about a lotus medallion in the middle, a row of lotus petals at the foot; a bronze
  // ring handle on each face.
  const doorTex = (() => {
    const W = 1024, H = 800, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    const goldA = "#e2b452", goldB = "#b98a2e";
    g.fillStyle = "#120d09"; g.fillRect(0, 0, W, H);
    const panel = (x, y, w, h) => { g.strokeStyle = goldA; g.lineWidth = 6; g.strokeRect(x, y, w, h); g.lineWidth = 2; g.strokeRect(x + 12, y + 12, w - 24, h - 24); };
    const top = [40, 30, W - 80, 120], mid = [40, 180, W - 80, 440], foot = [40, 650, W - 80, 120];
    [top, mid, foot].forEach((r) => panel(...r));
    const leaf = (x, y, s, a, flip) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(flip ? -s : s, s); g.fillStyle = goldA;
      g.beginPath(); g.moveTo(0, 18); g.bezierCurveTo(-20, 8, -16, -22, 4, -34); g.bezierCurveTo(14, -40, 22, -30, 12, -26); g.bezierCurveTo(4, -22, 8, -10, 16, -6); g.bezierCurveTo(22, 4, 12, 16, 0, 18); g.fill(); g.restore(); };
    for (let x = 90, k = 0; x < W - 60; x += 56, k++) leaf(x, 98, 0.95, k % 2 ? 1.2 : 0.4, k % 2); // the frieze of scrolls
    // the middle: a lattice of lozenges, a four-petalled flower in each
    g.save(); g.beginPath(); g.rect(mid[0] + 16, mid[1] + 16, mid[2] - 32, mid[3] - 32); g.clip();
    g.strokeStyle = goldB; g.lineWidth = 2;
    for (let d = -H; d < W + H; d += 70) { g.beginPath(); g.moveTo(d, mid[1]); g.lineTo(d + mid[3], mid[1] + mid[3]); g.stroke(); g.beginPath(); g.moveTo(d, mid[1] + mid[3]); g.lineTo(d + mid[3], mid[1]); g.stroke(); }
    g.fillStyle = goldA;
    for (let y = mid[1] + 35, row = 0; y < mid[1] + mid[3]; y += 35, row++) for (let x = (row % 2 ? 35 : 0) + 40; x < W; x += 70) {
      for (let k = 0; k < 4; k++) { g.save(); g.translate(x, y); g.rotate(k * Math.PI / 2); g.beginPath(); g.ellipse(0, -7, 4, 7, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
    }
    g.restore();
    // the medallion: a gold ring on black, a lotus in it
    const cx = W / 2, cy = mid[1] + mid[3] / 2;
    g.fillStyle = "#120d09"; g.beginPath(); g.arc(cx, cy, 150, 0, Math.PI * 2); g.fill();
    g.strokeStyle = goldA; g.lineWidth = 10; g.beginPath(); g.arc(cx, cy, 145, 0, Math.PI * 2); g.stroke(); g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, 126, 0, Math.PI * 2); g.stroke();
    for (let k = 0; k < 16; k++) leaf(cx + Math.cos(k / 16 * Math.PI * 2) * 136, cy + Math.sin(k / 16 * Math.PI * 2) * 136, 0.42, k / 16 * Math.PI * 2 + Math.PI / 2, false);
    g.fillStyle = goldA; g.strokeStyle = "#120d09"; g.lineWidth = 3;
    [[-2.2, 62], [-1.45, 82], [-0.72, 96], [0, 104], [0.72, 96], [1.45, 82], [2.2, 62]].forEach(([a, r]) => {
      g.save(); g.translate(cx, cy + 60); g.rotate(a * 0.4); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-36, -r * 0.6, 0, -r); g.quadraticCurveTo(36, -r * 0.6, 0, 0); g.fill(); g.stroke(); g.restore();
    });
    // the foot: lotus petals
    for (let x = 70; x < W - 70; x += 48) { g.fillStyle = goldA; g.beginPath(); g.moveTo(x - 20, foot[1] + 100); g.quadraticCurveTo(x - 22, foot[1] + 40, x, foot[1] + 22); g.quadraticCurveTo(x + 22, foot[1] + 40, x + 20, foot[1] + 100); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  })();
  const DOOR_MAT = new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.32, metalness: 0.12 });
  const BRONZE = S(0x8a6a35, { metalness: 0.75, roughness: 0.35 });
  {
    const HALF = 7 - 0.55, W = HALF - 0.05, OPEN = 1.5; // from the post's inner face to the middle; how far they swing in
    [-1, 1].forEach((sg) => {
      const hinge = new THREE.Group(); hinge.position.set(sg * HALF, 0, 36); scene.add(hinge);
      hinge.rotation.y = sg < 0 ? OPEN : -OPEN;            // swung in, toward the temple
      const lx = -sg * W / 2;
      add(new THREE.BoxGeometry(W, 5, 0.25), DOOR_MAT, lx, 2.75, 0, hinge);                          // the leaf
      // raised gilded frames: round the edge, and between the panels (heights match the painting)
      [[W, 0.14, 5.18], [W, 0.14, 0.32]].forEach(([w, h, y]) => add(new THREE.BoxGeometry(w, h, 0.31), MAT.gold, lx, y, 0, hinge, false));
      [-1, 1].forEach((e) => add(new THREE.BoxGeometry(0.14, 5, 0.31), MAT.gold, lx + e * (W / 2 - 0.07), 2.75, 0, hinge, false));
      [4.22, 1.28].forEach((y) => add(new THREE.BoxGeometry(W - 0.2, 0.09, 0.29), MAT.gold, lx, y, 0, hinge, false));
      // a bronze ring handle on each face, near the meeting edge
      [-1, 1].forEach((f) => {
        const hx = -sg * (W - 0.45);
        add(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 20).rotateX(Math.PI / 2), BRONZE, hx, 2.4, f * 0.145, hinge, false);
        add(new THREE.TorusGeometry(0.13, 0.025, 8, 20), BRONZE, hx, 2.27, f * 0.18, hinge, false);
      });
      add(new THREE.BoxGeometry(W, 0.2, 0.3), MAT.gold, lx, 5.3, 0, hinge, false);           // a gold top rail
      const th = hinge.rotation.y, c = Math.cos(th), sn = Math.sin(th), ox = -sg * W / 2;
      blockers.push({ x: hinge.position.x + ox * c, z: 36 - ox * sn, c, s: sn, hx: W / 2, hz: 0.2 });
    });
  }

  // ---- the donation box (for adults) on the front of the "leave any time" post ----
  // Quiet and optional: walking up to it and pressing E opens a note and a link to the support page.
  // Ivory with gold trim (Arnon, 29 Oct 2026: larger, and a colour that stands out against the red post); the red
  // front is lit so it reads from across the road, and a floating label like the tool rack's names it.
  // Extra-large (Arnon, 30 Oct 2026: a focal point you spot from a distance): twice the first size, lowered by `lift`
  // onto a gold plinth in front of the post so the coin slot stays within reach.
  const DONATE = { x: 7, z: 37.2, scale: 2, lift: -1.8 };
  // small animations of the box and its path, run every frame by frame(); one that returns true is done and dropped
  const glowAnims = [];
  // the box lights up for a few seconds when the guiding path reaches it: showDonationPath sets t to len
  const boxFlare = { t: 0, len: 3.5 };
  // a soft round glow (drawn with additive blending: a real light would cost too much on phones)
  let glowTex = null;
  const glowTexture = () => glowTex || (glowTex = canvasTexture(128, 128, (c) => {
    const gr = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,236,190,1)"); gr.addColorStop(0.35, "rgba(255,196,106,.55)"); gr.addColorStop(1, "rgba(255,170,60,0)");
    c.fillStyle = gr; c.fillRect(0, 0, 128, 128);
  }));
  // a donation box: ivory with gold trim on a gold plinth, its red front lit (drawn by draw, redrawn once the Thai fonts
  // are in); in g, whose scale and lift (-0.9 x scale) set it on the ground
  function donationBox(g, draw) {
    add(new THREE.BoxGeometry(0.95, 1.15, 0.6), S(0xf3ead6, { roughness: 0.4 }), 0, 1.75, 0, g);
    add(new THREE.BoxGeometry(1.05, 0.1, 0.7), MAT.gold, 0, 2.37, 0, g);      // lid
    add(new THREE.BoxGeometry(1.05, 0.08, 0.7), MAT.gold, 0, 1.16, 0, g, false); // base trim
    add(new THREE.BoxGeometry(0.42, 0.03, 0.06), S(0x1a1008, { roughness: 1 }), 0, 2.43, 0.05, g, false); // coin slot
    add(new THREE.BoxGeometry(0.8, 0.28, 0.5), MAT.gold, 0, 1.04, 0, g);       // the plinth it stands on (down to the ground)
    const tex = canvasTexture(256, 320, draw);
    signDraws.push(() => { draw(tex.image.getContext("2d")); tex.needsUpdate = true; });
    const front = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.0), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.5 }));
    front.position.set(0, 1.75, 0.305); g.add(front);
    return front;
  }
  {
    const g = new THREE.Group(); g.position.set(DONATE.x, DONATE.lift, DONATE.z); g.scale.setScalar(DONATE.scale); scene.add(g);
    const drawFront = (c, w = 256, h = 320) => {
      c.clearRect(0, 0, w, h); c.fillStyle = "#8e1f17"; c.fillRect(0, 0, w, h);
      c.strokeStyle = "#e8b84a"; c.lineWidth = 10; c.strokeRect(10, 10, w - 20, h - 20);
      c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#f2cc62";
      c.font = "80px sans-serif"; c.fillText("🪷", w / 2, 92);
      c.font = "40px Itim, sans-serif"; c.fillText("ตู้รับบริจาค", w / 2, 190);
      c.font = "26px Mali, sans-serif"; c.fillStyle = "#fff4d6"; c.fillText(tx("สำหรับผู้ใหญ่", "For adults"), w / 2, 246);
    };
    const front = donationBox(g, drawFront);
    colliders.push({ x: DONATE.x, z: DONATE.z, r: 0.6 * DONATE.scale });
    sign(txo(CONTENT.signs.donation_box.title), txo(CONTENT.signs.donation_box.sub), "🪷", DONATE.x, 2.45 * DONATE.scale + DONATE.lift + 1.95, DONATE.z + 0.4, 4.4); // as big as the gate's signs
    // a soft warm glow round the box, gently breathing (steady with calm motion); normal blending, as an additive
    // glow all but vanishes against the bright daytime scene
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffc46a, transparent: true, opacity: 0.7, depthWrite: false, toneMapped: false }));
    halo.scale.set(6.4, 6.4, 1); halo.position.set(DONATE.x, 1.75 * DONATE.scale + DONATE.lift, DONATE.z - 0.35); scene.add(halo);
    // a lotus turning slowly on the lid, behind the coin slot
    const spin = new THREE.Group(); spin.position.set(0, 2.42, -0.17); g.add(spin);
    loadProp("lotus").then((src) => { if (src) spin.add(fitTo(src.clone(), 0.4)); });
    glowAnims.push((dt, t) => {
      spin.rotation.y += dt * (settings.calmMotion ? 0.12 : 0.35);
      if (boxFlare.t > 0) boxFlare.t = Math.max(0, boxFlare.t - dt);
      const f = boxFlare.t > 0 ? Math.sin(Math.PI * (1 - boxFlare.t / boxFlare.len)) : 0; // rises and falls once
      halo.material.opacity = Math.min(1, (settings.calmMotion ? 0.7 : 0.7 + Math.sin(t * 1.3) * 0.15) + f * 0.3);
      halo.scale.setScalar(6.4 * (1 + f * 0.35));
      front.material.emissiveIntensity = 0.5 + f * 1.1;
    });
  }
  // ---- the community board (for adults) on the front of the "welcome" post, opposite the donation box ----
  // LINE OpenChat, SAMBODHAYA Community: a LINE-green board on the same gold plinth as the box. Walking up and pressing E
  // opens a note and a button that opens LINE in a new tab. Its wording and link: content/world/signs.json "community".
  const COMMUNITY = { x: -7, z: 37.2, scale: 2, lift: -1.8, url: CONTENT.signs.community.url };
  {
    const g = new THREE.Group(); g.position.set(COMMUNITY.x, COMMUNITY.lift, COMMUNITY.z); g.scale.setScalar(COMMUNITY.scale); scene.add(g);
    add(new THREE.BoxGeometry(0.95, 1.15, 0.3), S(0xf3ead6, { roughness: 0.4 }), 0, 1.75, 0, g);   // the board, in the box's ivory
    add(new THREE.BoxGeometry(1.05, 0.1, 0.4), MAT.gold, 0, 2.37, 0, g);                            // top rail
    add(new THREE.BoxGeometry(1.05, 0.08, 0.4), MAT.gold, 0, 1.16, 0, g, false);                    // base trim
    add(new THREE.BoxGeometry(0.8, 0.28, 0.5), MAT.gold, 0, 1.04, 0, g);                            // the plinth
    const drawFront = (c, w = 256, h = 320) => {
      c.clearRect(0, 0, w, h); c.fillStyle = "#06c755"; c.fillRect(0, 0, w, h);
      c.strokeStyle = "#e8b84a"; c.lineWidth = 10; c.strokeRect(10, 10, w - 20, h - 20);
      // a white speech bubble with "LINE" in it
      c.fillStyle = "#ffffff"; c.beginPath(); c.ellipse(w / 2, 92, 74, 52, 0, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.moveTo(w / 2 + 18, 136); c.lineTo(w / 2 + 40, 160); c.lineTo(w / 2 + 44, 128); c.fill();
      c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#06c755"; c.font = "bold 40px sans-serif"; c.fillText("LINE", w / 2, 94);
      c.fillStyle = "#ffffff"; c.font = "30px Itim, sans-serif"; c.fillText("OpenChat", w / 2, 196);
      c.font = "21px Mali, sans-serif"; c.fillText("SAMBODHAYA Community", w / 2, 234);
      c.font = "24px Mali, sans-serif"; c.fillStyle = "#fff4d6"; c.fillText(tx("สำหรับผู้ใหญ่", "For adults"), w / 2, 274);
    };
    const tex = canvasTexture(256, 320, drawFront);
    signDraws.push(() => { drawFront(tex.image.getContext("2d")); tex.needsUpdate = true; }); // redrawn once the Thai fonts are in
    const front = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.0), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.4 }));
    front.position.set(0, 1.75, 0.155); g.add(front);
    colliders.push({ x: COMMUNITY.x, z: COMMUNITY.z, r: 0.45 * COMMUNITY.scale });
    sign(txo(CONTENT.signs.community.title), txo(CONTENT.signs.community.sub), "💬", COMMUNITY.x, 2.45 * COMMUNITY.scale + COMMUNITY.lift + 1.95, COMMUNITY.z + 0.4, 4.4);
  }
  // Once, when the page has loaded: a trail of warm lights along the ground from where you arrive, down the road
  // (clear of the alms row) to the front of the donation box; it lights up toward the box, stays a few seconds and
  // fades away. Only on arriving at the gate, not when coming back to some other spot. With calm motion it just
  // fades in and out, all at once.
  function showDonationPath() {
    if (Math.hypot($w.player.x, $w.player.z - 93) > 8) return;
    lightPath([[-1.2, 89], [-1.2, 42.5], [2.4, 40.4], [DONATE.x - 1.3, 38.9]], () => { boxFlare.t = boxFlare.len; }); // the last light is on: the box answers
  }
  // a trail of lights along a route of [x, z] points, lighting up toward its end (the welcome uses it too); onLit: when
  // the last one is on
  function lightPath(route, onLit = null) {
    const dots = [];
    for (let k = 1; k < route.length; k++) {
      const [x0, z0] = route[k - 1], [x1, z1] = route[k], L = Math.hypot(x1 - x0, z1 - z0);
      for (let u = k === 1 ? 0 : 1.1; u <= L; u += 1.1) { const x = x0 + (x1 - x0) * u / L, z = z0 + (z1 - z0) * u / L; dots.push([x, groundAt(x, z) + 0.08, z]); }
    }
    const geo = new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2);
    // bright enough to read on pale paving in full daylight: not dimmed by the tone mapping
    const mat = new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xffc04d, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    const im = new THREE.InstancedMesh(geo, mat, dots.length); im.frustumCulled = false; im.renderOrder = 3; scene.add(im);
    const calm = settings.calmMotion, SWEEP = calm ? 0 : 3.2, HOLD = 5, FADE = 2, o = new THREE.Object3D();
    let t = 0, reached = false;
    glowAnims.push((dt) => {
      t += dt;
      if (!reached && t >= SWEEP + 0.35) { reached = true; if (onLit) onLit(); }
      dots.forEach(([x, y, z], i) => {
        const k = SWEEP ? Math.min(1, Math.max(0, (t - (i / dots.length) * SWEEP) / 0.35)) : 1; // each dot lights up in turn
        o.position.set(x, y, z); o.scale.setScalar(k * (calm ? 1 : 1 + 0.15 * Math.sin(t * 4 - i * 0.45))); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
      const end = SWEEP + HOLD;
      mat.opacity = t > end ? Math.max(0, 1 - (t - end) / FADE) : calm ? Math.min(1, t) : 1;
      if (t > end + FADE) { scene.remove(im); im.dispose(); geo.dispose(); mat.dispose(); return true; }
    });
  }

  return { DONATE, glowAnims, glowTexture, donationBox, COMMUNITY, showDonationPath, lightPath };
}
