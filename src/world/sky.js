import * as THREE from "three";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { assetUrl } from "./assets.js";

// Sky & far mountains.
export function createSky($w) {
  const { S, SKY_TURN, hemi, renderer, scene } = $w;
  {
    const g = new THREE.SphereGeometry(300, 32, 16);
    const c = []; const pos = g.attributes.position; const top = new THREE.Color(0x8cc4e8), mid = new THREE.Color(0xfbe3b8), low = new THREE.Color(0xf6c98a);
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 300; const col = y > 0.15 ? mid.clone().lerp(top, Math.min(1, (y - 0.15) / 0.6)) : low.clone().lerp(mid, (y + 0.2) / 0.35); c.push(col.r, col.g, col.b); }
    g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    const dome = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false }));
    scene.add(dome); $w.skyDome = dome;
    // a real sunset sky (CC0 HDRI) lights every surface; the painted dome stays only if it can't load
    new RGBELoader().load(assetUrl("assets/tex/belfast_sunset_puresky_1k.hdr"), (hdr) => {
      const pm = new THREE.PMREMGenerator(renderer);
      scene.environment = pm.fromEquirectangular(hdr).texture;
      scene.environmentIntensity = 0.75;
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      scene.background = hdr; scene.backgroundIntensity = 0.9;
      scene.backgroundRotation.y = SKY_TURN; scene.environmentRotation.y = SKY_TURN;
      dome.visible = false; hemi.intensity = 0.45; pm.dispose();
      $w.skyHdr = hdr; $w.applyTime(); // (keeps night if it is night)
    });
    // the mountains: three ranges all round, each a continuous ridge with peaks, saddles and valleys. The nearest is
    // forest green, the next bluer, the farthest pale in the haze (the fog does the rest, as the air does); a few steep
    // limestone towers (เขาหินปูน) rise from the middle range with grey cliffs, as in Thai hill country. Lowland lies
    // in front, so nothing floats.
    const nz = (() => { // smooth value noise, the same every visit
      const h = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
      const sm = (t) => t * t * (3 - 2 * t);
      return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi);
        const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1); return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf; };
    })();
    const ring = (t, f, seed) => nz(Math.cos(t) * f + seed, Math.sin(t) * f + seed * 1.7); // noise round the circle, seamless
    const lowland = new THREE.Mesh(new THREE.RingGeometry(119, 300, 128, 1), S(0x7c9a5c, { roughness: 1 }));
    lowland.rotation.x = -Math.PI / 2; lowland.position.y = -0.6; scene.add(lowland);
    const HAZE = new THREE.Color(0xc4cfd2); // the air between: soft blue-grey (the ranges keep out of the warm fog)
    const range = ({ R, depth, base, amp, seed, colLow, colHigh, rock = 0, towers = 0, haze = 0 }) => {
      const N = 420, M = 14, pos = [], col = [], idx = [], cLow = new THREE.Color(colLow), cHigh = new THREE.Color(colHigh), cRock = new THREE.Color(0x8b877a), c = new THREE.Color();
      const heightAt = (t) => {
        let h = base + amp * (0.55 * ring(t, 3, seed) + 0.3 * ring(t, 9, seed + 3) + 0.15 * ring(t, 22, seed + 7));
        if (towers) { const k = ring(t, 9, seed + 11), u = Math.min(1, Math.max(0, (k - 0.62) / 0.06)); h += towers * u * u * (3 - 2 * u); } // the towers: steep sides, rounded tops
        return h;
      };
      for (let i = 0; i <= N; i++) {
        const t = i / N * Math.PI * 2, top = heightAt(t), steep = Math.abs(heightAt(t + 0.004) - heightAt(t - 0.004)) / 2.4;
        for (let j = 0; j <= M; j++) {
          const f = j / M, y = -1 + (top + 1) * (1 - (1 - f) ** 1.8), r = R - depth * (1 - f) + 6 * (ring(t, 30, seed + j) - 0.5); // the foot comes forward; the ridge stands back
          pos.push(Math.cos(t) * r, y, Math.sin(t) * r);
          const canopy = ring(t * 1 + f * 0.3, 60, seed + j * 0.37); // the mottled forest
          c.copy(cLow).lerp(cHigh, Math.min(1, f * 0.8 + canopy * 0.35));
          if (rock && steep > 0.9 && f > 0.2 && f < 0.92) c.lerp(cRock, Math.min(0.85, (steep - 0.9) * rock) * (0.7 + 0.3 * canopy)); // cliffs (the tops stay green)
          c.lerp(HAZE, haze * (0.75 + 0.25 * f)); // (the tops a little paler than the feet)
          col.push(c.r, c.g, c.b);
        }
      }
      for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, fog: false })); scene.add(m); return m;
    };
    range({ R: 270, depth: 40, base: 24, amp: 40, seed: 31, colLow: 0x6f8f86, colHigh: 0x8fa8a2, haze: 0.62 });                       // the far range, in the haze
    range({ R: 215, depth: 45, base: 10, amp: 24, seed: 17, colLow: 0x4e7457, colHigh: 0x6f8f6c, rock: 1.4, towers: 20, haze: 0.34 }); // the middle range, with limestone towers
    range({ R: 165, depth: 35, base: 3, amp: 16, seed: 5, colLow: 0x3f6a3a, colHigh: 0x648a4e, haze: 0.12 });                        // the near hills, in forest
  }

  // plaster, lotus petals, frieze and shutters: shared by the halls, the temple wall and the Bodhi tree's platform
  const wallCanvas = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  const plasterTex = wallCanvas(512, 512, (g, w, h) => {
    g.fillStyle = "#f6f1e8"; g.fillRect(0, 0, w, h);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? "120,110,95" : "255,255,255"},${0.04 + rnd() * 0.06})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3); } // the trowelled lime
    for (let i = 0; i < 9; i++) { const x = rnd() * w, gr = g.createLinearGradient(0, 0, 0, h * (0.2 + rnd() * 0.3)); gr.addColorStop(0, "rgba(120,108,90,.10)"); gr.addColorStop(1, "rgba(120,108,90,0)"); g.fillStyle = gr; g.fillRect(x, 0, 4 + rnd() * 10, h); } // faint streaks from the eaves
    const damp = g.createLinearGradient(0, h, 0, h * 0.72); damp.addColorStop(0, "rgba(96,98,78,.32)"); damp.addColorStop(1, "rgba(96,98,78,0)"); g.fillStyle = damp; g.fillRect(0, h * 0.72, w, h * 0.28); // rising damp at the foot
  });
  const petalTex = wallCanvas(256, 64, (g, w, h) => { // a band of upright lotus petals
    g.fillStyle = "#e9e1d2"; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) { const gr = g.createLinearGradient(x, 0, x + 32, 0); gr.addColorStop(0, "#d9d0bf"); gr.addColorStop(0.5, "#fbf8f1"); gr.addColorStop(1, "#d9d0bf");
      g.fillStyle = gr; g.strokeStyle = "#a99c86"; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 2, h); g.quadraticCurveTo(x + 1, h * 0.35, x + 16, 4); g.quadraticCurveTo(x + 31, h * 0.35, x + 30, h); g.fill(); g.stroke(); }
  });
  const friezeTex = wallCanvas(256, 64, (g, w, h) => { // gold triangles hanging from a gold rail, on red
    g.fillStyle = "#8e1f17"; g.fillRect(0, 0, w, h); g.fillStyle = "#e0b24a"; g.fillRect(0, 0, w, 9);
    for (let x = 0; x < w; x += 64) {
      g.fillStyle = "#e0b24a"; g.beginPath(); g.moveTo(x + 4, 9); g.lineTo(x + 32, h - 6); g.lineTo(x + 60, 9); g.fill();
      g.fillStyle = "#8e1f17"; g.beginPath(); g.moveTo(x + 16, 9); g.lineTo(x + 32, h - 26); g.lineTo(x + 48, 9); g.fill();
      g.fillStyle = "#f2cf6a"; g.beginPath(); g.arc(x + 32, h - 5, 4, 0, Math.PI * 2); g.fill();
    }
  });
  const shutterTex = wallCanvas(512, 512, (g, w, h) => { // two leaves of black lacquer, painted in gold
    g.fillStyle = "#14100c"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#d9a640"; g.fillStyle = "#d9a640";
    [0, w / 2].forEach((x0) => {
      const lw = w / 2, cx = x0 + lw / 2;
      g.lineWidth = 6; g.strokeRect(x0 + 14, 14, lw - 28, h - 28); g.lineWidth = 2; g.strokeRect(x0 + 26, 26, lw - 52, h - 52);
      g.lineWidth = 3; g.beginPath(); g.moveTo(cx, 60); g.lineTo(cx, h - 60); g.stroke(); // a stem up the middle, with leaves and flowers
      for (let y = 90, k = 0; y < h - 80; y += 46, k++) [-1, 1].forEach((sg) => { g.beginPath(); g.moveTo(cx, y); g.quadraticCurveTo(cx + sg * 40, y - 30, cx + sg * 70, y - 6); g.quadraticCurveTo(cx + sg * 38, y - 4, cx, y); g.fill(); if (k % 2) { g.beginPath(); g.arc(cx + sg * 78, y - 10, 7, 0, Math.PI * 2); g.fill(); } });
      g.beginPath(); g.moveTo(cx, h / 2 - 40); g.lineTo(cx + 34, h / 2); g.lineTo(cx, h / 2 + 40); g.lineTo(cx - 34, h / 2); g.closePath(); g.fill(); // the lozenge at the heart
      g.fillStyle = "#14100c"; g.beginPath(); g.arc(cx, h / 2, 12, 0, Math.PI * 2); g.fill(); g.fillStyle = "#d9a640";
    });
  });
  const WALL_PLASTER = new THREE.MeshStandardMaterial({ map: plasterTex, color: 0xe4ddd0, roughness: 0.92 }); // (a touch below white: the sun and the bloom do the rest)
  const WALL_WHITE = S(0xe2dbcd, { roughness: 0.9 });
  const WALL_PETALS = new THREE.MeshStandardMaterial({ map: petalTex, roughness: 0.85 });
  const WALL_FRIEZE = new THREE.MeshStandardMaterial({ map: friezeTex, roughness: 0.5, metalness: 0.2 });
  const WALL_SHUTTER = new THREE.MeshStandardMaterial({ map: shutterTex, roughness: 0.35, metalness: 0.15 });

  return { WALL_PLASTER, WALL_WHITE, WALL_PETALS, WALL_FRIEZE, WALL_SHUTTER };
}
