import * as THREE from "three";
import { tx } from "./settings.js";
import { fullMoonUTC } from "./math.js";
import { esc, openDialog } from "./ui.js";

// Festivals.
// The great days follow the Thai lunar calendar: each is kept on a full moon. The full moons are worked out here
// (Meeus' method, to within about an hour), and each festival is the first full moon on or after a day of the year
// (rules checked against the actual dates of 2023-2026, leap-month years included); its decorations stay from the
// day before that full moon until the day after, by Thai time. world.html?loykrathong or ?bucha shows one at any time.
export function createFestivals($w) {
  const { HIGH, MAT, MOAT, ROAD, S, TRAY_GRIP, add, candle, flameMat, groundAt, infoSpot, joinKraap, night, onBridge, openInfo, playClip, questEvent, salas, scene, startFeed, waxMat } = $w;
  const FESTIVALS = [ // [what, month (0-based), day: the festival is the first full moon on or after this day]
    ["bucha", 1, 7],          // Makha Bucha
    ["bucha", 4, 9],          // Visakha Bucha
    ["bucha", 6, 8],          // Asalha Bucha
    ["loykrathong", 9, 30],  // Loy Krathong (as early as 31 October in some years, e.g. 2020)
  ];
  function festivalNow(now = new Date()) {
    if (/[?&]loykrathong\b/.test(location.search)) return "loykrathong";
    if (/[?&]bucha\b/.test(location.search)) return "bucha";
    const thai = (d) => new Date(d.getTime() + 7 * 3600000); // (its date as in Thailand)
    const day = (d) => Math.floor(thai(d).getTime() / 86400000);
    const today = day(now), y = thai(now).getUTCFullYear();
    for (const [what, mo, dd] of FESTIVALS) for (const yr of [y - 1, y]) {
      const from = Date.UTC(yr, mo, dd) - 7 * 3600000;
      let k = Math.floor((from / 86400000 / 365.25 + 1970 - 2000) * 12.3685) - 2;
      while (fullMoonUTC(k).getTime() < from) k++;
      if (Math.abs(day(fullMoonUTC(k)) - today) <= 1) return what;
    }
    return null;
  }
  const fest = { now: null, built: {}, lanternMat: null, krathongs: [], floating: null };
  const lanternBody = new THREE.MeshStandardMaterial({ color: 0xc8341f, emissive: 0xd8401c, emissiveIntensity: 0.3, roughness: 0.8 });
  function khom(parent, x, y, z) { // a Lanna paper lantern (โคม): a glowing drum with gold rims and a tassel
    const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
    add(new THREE.CylinderGeometry(0.2, 0.2, 0.36, 16), lanternBody, 0, 0, 0, g, false);
    [-0.19, 0.19].forEach((yy) => add(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 16), MAT.gold, 0, yy, 0, g, false));
    add(new THREE.ConeGeometry(0.05, 0.3, 6), MAT.gold, 0, -0.38, 0, g, false).rotation.x = Math.PI;
    return g;
  }
  const bananaMat = S(0x3e7a32, { roughness: 0.8 }), krPetalMat = S(0xf2a6c0, { roughness: 0.7 }), krIncenseMat = S(0x8a3b25, { roughness: 0.9 });
  function krathong() { // banana leaf, lotus petals, a candle and three incense sticks
    const g = new THREE.Group();
    add(new THREE.CylinderGeometry(0.2, 0.17, 0.07, 16), bananaMat, 0, 0.035, 0, g, false);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, p = add(new THREE.ConeGeometry(0.045, 0.14, 6), krPetalMat, Math.sin(a) * 0.13, 0.12, Math.cos(a) * 0.13, g, false); p.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5); }
    add(new THREE.CylinderGeometry(0.025, 0.025, 0.12, 8), waxMat, 0, 0.13, 0, g, false);
    const f = add(new THREE.SphereGeometry(0.025, 8, 6), flameMat, 0, 0.215, 0, g, false); f.scale.y = 1.8;
    [-0.04, 0, 0.04].forEach((x) => add(new THREE.CylinderGeometry(0.005, 0.005, 0.2, 4), krIncenseMat, x, 0.17, 0.06, g, false));
    return g;
  }
  function buildFestival(what) {
    if (fest.built[what]) { fest.built[what].visible = true; return; }
    const root = new THREE.Group(); scene.add(root); fest.built[what] = root;
    if (what === "loykrathong") {
      // strings of lanterns across the entrance road, between bamboo poles
      for (const z of [20, 28, 36, 44, 52, 60]) {
        [-1, 1].forEach((sg) => add(new THREE.CylinderGeometry(0.06, 0.07, 3.8, 8), S(0xb59a5a, { roughness: 0.9 }), sg * (ROAD / 2 + 0.6), 1.9, z, root));
        add(new THREE.CylinderGeometry(0.01, 0.01, ROAD + 1.2, 4), S(0x3a2a1d), 0, 3.7, z, root, false).rotation.z = Math.PI / 2;
        [-2.4, -0.8, 0.8, 2.4].forEach((x) => khom(root, x, 3.35 - Math.abs(x) * 0.05, z));
        infoSpot("lanterns", 0, 3.4, z, 3.4, 0, () => fest.now === "loykrathong");
      }
      // krathongs drifting slowly round the moat
      for (let i = 0, n = HIGH ? 56 : 28; i < n; i++) { // (half of them near the bridge, where they are floated)
        const k = krathong(); k.scale.setScalar(1.3); root.add(k);
        k.userData = { a: i < n / 2 ? (Math.random() - 0.5) * 0.5 : Math.random() * Math.PI * 2, r: MOAT.r1 + 1 + Math.random() * (MOAT.r2 - MOAT.r1 - 2), w: (0.0015 + Math.random() * 0.002) * (Math.random() < 0.5 ? -1 : 1), b: Math.random() * 6 };
        fest.krathongs.push(k);
      }
    } else {
      // the candle procession (เวียนเทียน): candles on low stands all round the outside of the main hall
      const h = salas.learn, ox = h.W / 2 + 1.4, oz = h.D / 2 + 1.4;
      const ring = [];
      for (let x = -ox; x <= ox; x += 1.3) { ring.push([x, -oz]); if (Math.abs(x) > 2.2) ring.push([x, oz]); } // (the steps at the front are left clear)
      for (let z = -oz + 1.3; z < oz; z += 1.3) ring.push([-ox, z], [ox, z]);
      for (const [lx, lz] of ring) {
        const [x, z] = h.toWorld(lx, lz), y = groundAt(x, z);
        add(new THREE.CylinderGeometry(0.12, 0.14, 0.05, 12), MAT.gold, x, y + 0.025, z, root, false);
        candle(root, x, y + 0.05, z, 0.35);
      }
      const [cx, cz] = h.toWorld(0, oz); infoSpot("wiantian", cx, 0.5, cz, 9, 0, () => fest.now === "bucha");
    }
  }
  function festivalStep(dt) {
    fest.t = (fest.t || 0) - dt;
    if (fest.t <= 0) { fest.t = 60; const f = festivalNow(); if (f !== fest.now) { Object.values(fest.built).forEach((g) => { g.visible = false; }); fest.now = f; if (f) buildFestival(f); } }
    if (!fest.now) return;
    lanternBody.emissiveIntensity = 0.3 + 0.55 * (1 - night.d); // (a warm red glow, not a white one)
    const tt = performance.now() / 1000;
    for (const k of fest.krathongs) {
      const u = k.userData;
      if (u.sinking != null) { // floated by the child: down from the bridge onto the water first
        u.sinking = Math.min(1, u.sinking + dt / 1.2); const s = u.sinking;
        k.position.lerpVectors(u.from, u.to, s); k.position.y = u.from.y + (u.to.y - u.from.y) * s + Math.sin(s * Math.PI) * 0.3;
        if (s >= 1) { u.sinking = null; u.a = Math.atan2(k.position.x, k.position.z); u.r = Math.hypot(k.position.x, k.position.z); }
        continue;
      }
      u.a += u.w * dt * 10;
      k.position.set(Math.sin(u.a) * u.r, MOAT.water + 0.01 + Math.sin(tt * 1.3 + u.b) * 0.015, Math.cos(u.a) * u.r); k.rotation.y += dt * 0.1;
    }
  }
  // floating his own: kneeling at the bridge's edge, the krathong raised to the forehead (a wish), set down at the
  // edge, and from there down onto the water, where it drifts away with the others
  const FLOAT_RELEASE = 5.8;
  const floatKeys = [[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0.6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [2.2, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0], [3.0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0], [4.4, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0], // to the forehead: a wish
    [5.4, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0], [6.0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0],                                   // set down at the edge
    [6.7, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0], [7.4, 1, 1, 0, 0, 0.2, 0, 0, 0, 0, 0], [8.0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0], [9.5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]];
  function startFloat() {
    if ($w.busyElsewhere()) return; // (the other child is in a ceremony)
    if ($w.kraap.t >= 0 || $w.alms.t >= 0 || fest.now !== "loykrathong" || !onBridge($w.player.x, $w.player.z)) return;
    if ($w.sit.on) { $w.sit.on = false; $w.sit.rise = 0; $w.sit.faceYaw = null; }
    $w.wai.t = -1;
    const sg = $w.player.x >= 0 ? 1 : -1, deck = groundAt($w.player.x, $w.player.z), spot = { x: sg * (ROAD / 2 - 1.0), z: $w.player.z };
    const tray = krathong(); tray.scale.setScalar(1.3); tray.visible = false; scene.add(tray);
    $w.kraap.merit = null; $w.kraap.kathin = null; $w.kraap.meal = null; $w.kraap.greet = false;
    $w.kraap.float = { h: { g: scene }, monk: null, tray, released: false, near: spot, far: spot, placeAt: new THREE.Vector3(sg * (ROAD / 2 - 0.35), deck + TRAY_GRIP - 0.12, $w.player.z), release: FLOAT_RELEASE, sg };
    $w.kraap.keys = floatKeys; $w.kraap.dur = floatKeys[floatKeys.length - 1][0];
    $w.kraap.spot = spot; $w.kraap.faceYaw = sg > 0 ? Math.PI / 2 : -Math.PI / 2; $w.kraap.floorY = deck; $w.kraap.t = 0;
    if ($w.player.mixer) playClip("idle", 0.4);
    joinKraap();
  }
  function floatStep() {
    const k = $w.kraap.float; if (!k || k.released || $w.kraap.t < k.release) return;
    k.released = true; const t = k.tray; t.rotation.set(0, 0, 0);
    t.userData = { sinking: 0, from: t.position.clone(), to: new THREE.Vector3(k.sg * (ROAD / 2 + 1.4), MOAT.water + 0.01, t.position.z), b: Math.random() * 6, w: 0.002 * k.sg };
    if (fest.built.loykrathong) fest.built.loykrathong.attach(t);
    fest.krathongs.push(t); questEvent("floatKrathong");
  }
  function openBridge() {
    $w.monkActs = [
      { icon: "🪷", t: ["ลอยกระทง", "Float a krathong"], run: startFloat },
      { icon: "🐟", t: ["ให้อาหารปลา", "Feed the fish"], run: startFeed },
      { icon: "ℹ️", t: ["ลอยกระทงคืออะไร", "What is Loy Krathong?"], run: () => openInfo("krathong") },
    ];
    openDialog(tx("🪷 คืนลอยกระทง", "🪷 Loy Krathong night"), `<ul class="places">${$w.monkActs.map((x, i) => `<li><button data-monk-act="${i}"><span class="ic">${x.icon}</span><span>${esc(tx(...x.t))}</span></button></li>`).join("")}</ul>
      <div class="row"><button class="chip" data-close>${esc(tx("ปิด", "Close"))}</button></div>`);
  }

  return { fest, festivalStep, floatStep, openBridge };
}
