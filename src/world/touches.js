import * as THREE from "three";
import { settings } from "./settings.js";

// Small touches: drifting frangipani flowers, and now and then a passing shower.
// Now and then a frangipani flower (ลีลาวดี) lets go of one of the trees near him and drifts down, turning, to lie in
// the grass a while (the Bodhi tree's leaves fall the same way, above). Calm motion stops new ones falling.
export function createTouches($w) {
  const { HIGH, MOAT, addRipple, camera, canvasTexture, edgeTrees, groundAt, hemi, insideHall, onBridge, ponds, scene, sun } = $w;
  const frangiTrees = edgeTrees.filter(([, , , , i]) => i % 4 === 0 || i % 4 === 2).map(([x, z, , , i]) => ({ x, z, h: i % 4 === 0 ? 8 : 7.5 }));
  const flowerTex = canvasTexture(128, 128, (cx, w, h) => {
    cx.translate(64, 64);
    for (let k = 0; k < 5; k++) { // five white petals, overlapping, with a yellow heart
      cx.save(); cx.rotate(k * Math.PI * 2 / 5);
      const g = cx.createLinearGradient(0, 0, 0, -58); g.addColorStop(0, "#f7d34a"); g.addColorStop(0.35, "#fff7e0"); g.addColorStop(1, "#ffffff");
      cx.fillStyle = g; cx.beginPath(); cx.ellipse(10, -30, 17, 30, 0.35, 0, Math.PI * 2); cx.fill(); cx.restore();
    }
    cx.fillStyle = "#f2b630"; cx.beginPath(); cx.arc(0, 0, 9, 0, Math.PI * 2); cx.fill();
  });
  const flowerMat = new THREE.MeshStandardMaterial({ map: flowerTex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.7 }), flowerGeo = new THREE.PlaneGeometry(0.34, 0.34);
  const petals = [];
  let petalClock = 3;
  function petalStep(dt) {
    if (!settings.calmMotion && frangiTrees.length) {
      petalClock -= dt;
      if (petalClock <= 0) {
        petalClock = 4 + Math.random() * 7;
        const near = frangiTrees.filter((t) => Math.hypot(t.x - $w.player.x, t.z - $w.player.z) < 38);
        if (near.length && petals.length < (HIGH ? 40 : 16)) {
          const t = near[Math.floor(Math.random() * near.length)], a = Math.random() * 6.28, r = Math.random() * 2.4;
          const m = new THREE.Mesh(flowerGeo, flowerMat); m.castShadow = false;
          m.userData = { x: t.x + Math.cos(a) * r, z: t.z + Math.sin(a) * r, y: t.h * (0.6 + Math.random() * 0.25), spin: Math.random() * 6, lie: 0 };
          scene.add(m); petals.push(m);
        }
      }
    }
    for (let i = petals.length - 1; i >= 0; i--) {
      const m = petals[i], u = m.userData, gy = groundAt(u.x, u.z) + 0.03;
      if (u.y > gy) { // drifting down, turning and swaying
        u.y = Math.max(gy, u.y - dt * 0.7); u.spin += dt * 2.2;
        u.x += Math.sin(u.spin * 0.8) * dt * 0.35; u.z += Math.cos(u.spin * 0.6) * dt * 0.3;
        m.position.set(u.x, u.y, u.z); m.rotation.set(-Math.PI / 2 + Math.sin(u.spin) * 0.7, u.spin * 0.5, Math.cos(u.spin * 1.3) * 0.5);
        if (u.y <= gy) { m.rotation.set(-Math.PI / 2, 0, u.spin); m.position.y = gy; }
      } else { // lying in the grass a while, then fading away
        u.lie += dt; if (u.lie > 70) { const k = Math.max(0.01, 1 - (u.lie - 70) / 3); m.scale.setScalar(k); if (u.lie > 73) { scene.remove(m); petals.splice(i, 1); } }
      }
    }
  }

  // A gentle shower passes over the temple every now and then (never with calm motion on): soft grey rain, the light
  // dims a little, rings spread on the moat and the ponds, the pigeons take shelter in the trees, and (with the sound
  // on) the hush of rain, muffled indoors. Then it moves on.
  const rain = { s: 0, on: false, next: 240 + Math.random() * 360, left: 0 };
  const lightBase = {}; // the light as the time of day sets it, before a shower dims it
  const RAIN_N = HIGH ? 1400 : 500, RAIN_R = 16, RAIN_H = 18;
  const rainGeo = new THREE.BufferGeometry(), rainPos = new Float32Array(RAIN_N * 6), rainDrop = [];
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0xe4ecf5, transparent: true, opacity: 0, depthWrite: false });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat); rainLines.frustumCulled = false; rainLines.visible = false; scene.add(rainLines);
  for (let i = 0; i < RAIN_N; i++) rainDrop.push({ x: 0, y: -100, z: 0, v: 18 + Math.random() * 6 });
  function rainRespawn(d, top) {
    const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * RAIN_R;
    d.x = camera.position.x + Math.cos(a) * r; d.z = camera.position.z + Math.sin(a) * r;
    d.y = (top ? RAIN_H : Math.random() * RAIN_H) + groundAt(d.x, d.z);
    if (insideHall(d.x, d.z)) d.y = -100; // under a roof: no rain
  }
  function rainStep(dt) {
    if (settings.calmMotion) rain.on = false;
    else if (!rain.on) { rain.next -= dt; if (rain.next <= 0) { rain.on = true; rain.left = 70 + Math.random() * 50; rainDrop.forEach((d) => rainRespawn(d, false)); } }
    else { rain.left -= dt; if (rain.left <= 0) { rain.on = false; rain.next = 600 + Math.random() * 600; } }
    rain.s += ((rain.on ? 1 : 0) - rain.s) * Math.min(1, dt / 8);
    if (rain.s < 0.003) rain.s = 0;
    $w.sound.setRain(rain.s);
    // the light dims a little under the cloud
    const k = rain.s;
    if (lightBase.sun != null) { sun.intensity = lightBase.sun * (1 - 0.6 * k); hemi.intensity = lightBase.hemi * (1 - 0.25 * k); scene.fog.far = lightBase.far * (1 - 0.35 * k); scene.backgroundIntensity = lightBase.bg * (1 - 0.3 * k); }
    rainLines.visible = k > 0.01; if (!rainLines.visible) return;
    rainMat.opacity = 0.55 * k;
    for (let i = 0; i < RAIN_N; i++) {
      const d = rainDrop[i];
      d.y -= d.v * dt; d.x += 0.6 * dt;
      if (d.y < groundAt(d.x, d.z) || Math.hypot(d.x - camera.position.x, d.z - camera.position.z) > RAIN_R + 2) rainRespawn(d, true);
      const j = i * 6; rainPos[j] = d.x; rainPos[j + 1] = d.y; rainPos[j + 2] = d.z; rainPos[j + 3] = d.x - 0.04; rainPos[j + 4] = d.y + 0.85; rainPos[j + 5] = d.z;
    }
    rainGeo.attributes.position.needsUpdate = true;
    // rings on the water near him
    let n = k * dt * (HIGH ? 45 : 18); while (n > 0) { if (Math.random() < n) {
      const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 20, x = $w.player.x + Math.cos(a) * r, z = $w.player.z + Math.sin(a) * r, d = Math.hypot(x, z);
      if (d > MOAT.r1 + 0.3 && d < MOAT.r2 - 0.3 && !onBridge(x, z)) addRipple(x, z, 0.3);
      else for (const q of ponds) if (Math.hypot(x - q.x, z - q.z) < q.r - 0.2) { addRipple(x, z, 0.25, 0.57); break; }
    } n -= 1; }
  }

  return { petals, petalStep, rain, lightBase, rainStep };
}
