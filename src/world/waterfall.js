import * as THREE from "three";

// Running water: a waterfall that flows, foams and splashes.
// The fall is a bundle of streams (after Athenaion, MIT): overlapping ribbons that leave the lip together as one
// glassy veil and break up lower down into separate strands, each with its own wobble, throw and speed, plus thin
// detached strands in front and at the edges, some starting below the lip as if from a ledge. All one mesh, drawn
// by a small shader inside the standard lit material (so the sun, night, fog and tone mapping treat it like
// everything else): streaks that stretch and speed up as the water falls, white water low down and at the thin,
// ragged edges, a glassy roll over the lip and a fine moving sparkle. Where it lands, foam turns,
// rings spread across the pool, droplets splash up and mist billows out and fades. Calm motion slows all of it
// down rather than stopping it.
export function createWaterfall($w) {
  const { HIGH, renderer, scene } = $w;
  const waterAnims = [];
  function canvasTexture(w, h, draw) {
    const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  // the falling water's look, from its uv (x across, y = 1 at the lip, 0 at the pool) and the water clock
  const FALL_GLSL = `
  float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float wNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y); }
  float fallWhite = 0.0;
  vec4 fallWater(vec2 uv, float t, float seed, float kind, float speed) {
    float fall = 1.0 - uv.y;                       // 0 at the lip, 1 at the pool
    float side = min(uv.x, 1.0 - uv.x) * 2.0;      // 0 at either edge of this stream, 1 in its middle
    float v = sqrt(fall) * 4.0 - t * 1.1 * speed;  // water speeds up as it falls, so the streaks stretch toward the bottom
    float sx = uv.x + seed * 3.7;
    float s1 = wNoise(vec2(sx * 9.0, v * 1.6 + seed * 11.0));
    float s2 = wNoise(vec2(sx * 23.0 + 7.0, v * 3.3 - t * 0.6));
    float s3 = wNoise(vec2(sx * 55.0 + 3.0, v * 7.0 - t * 1.5));
    float streak = smoothstep(0.42, 0.95, s1 * 0.5 + s2 * 0.35 + s3 * 0.15);
    // ragged edges: each stream frays more the further it falls (the strands, from the start)
    float fray = wNoise(vec2(sx * 14.0, v * 2.2 + seed * 5.0));
    float edge = smoothstep(0.0, 0.35 + 0.3 * kind, side - (fray - 0.5) * (0.25 + 0.55 * fall + 0.3 * kind));
    float aerated = smoothstep(0.15, 1.0, fall) * 0.55 + (1.0 - smoothstep(0.0, 0.5, side)) * 0.35 + kind * 0.25; // white water low down, at the edges, in the thin strands
    float lip = (1.0 - smoothstep(0.0, 0.07, fall)) * 0.5 * (1.0 - kind);                                          // the glassy roll over the lip
    float sparkle = pow(wNoise(vec2(sx * 80.0, v * 14.0 - t * 2.0)), 14.0) * 1.5;
    fallWhite = clamp(streak * 0.85 + aerated * 0.6 + sparkle, 0.0, 1.0);
    vec3 col = mix(vec3(0.16, 0.42, 0.48), vec3(0.93, 0.98, 1.0), fallWhite) + lip * vec3(0.25, 0.3, 0.3);
    float a = (0.45 + 0.55 * fallWhite) * edge * (1.0 - smoothstep(0.96, 1.0, fall) * 0.4) * (1.0 - 0.35 * kind);
    return vec4(col, a);
  }`;
  // mist: puffs rising from the landing, drifting out, growing and fading; all worked out on the GPU (one draw call)
  const MIST_VERT = `
  attribute float aSeed; attribute float aSide;
  uniform float uTime; uniform vec3 uOrigin; uniform float uWidth; uniform float uPx;
  varying float vAlpha; varying float vSeed;
  #include <fog_pars_vertex>
  void main() {
    float life = fract(uTime * 0.11 + aSeed);
    vec3 p = uOrigin + vec3(aSide * uWidth * 0.5 * (1.0 + life * 0.7) + sin(uTime * 0.7 + aSeed * 20.0) * 0.3,
                            0.15 + life * 2.4 + sin(uTime * 0.9 + aSeed * 9.0) * 0.15,
                            0.2 + life * 2.4);
    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = (1.2 + life * 2.4) * uPx / -mvPosition.z;
    vAlpha = smoothstep(0.0, 0.18, life) * (1.0 - smoothstep(0.4, 1.0, life)); vSeed = aSeed;
    #include <fog_vertex>
  }`;
  const MIST_FRAG = `
  uniform float uOpacity; uniform vec3 uColor;
  varying float vAlpha; varying float vSeed;
  #include <fog_pars_fragment>
  void main() {
    vec2 q = gl_PointCoord - 0.5; float d = length(q) * 2.0;
    float puff = (1.0 - smoothstep(0.2, 1.0, d)) * (0.75 + 0.25 * sin(q.x * 9.0 + vSeed * 30.0) * sin(q.y * 7.0 + vSeed * 17.0));
    gl_FragColor = vec4(uColor, puff * vAlpha * uOpacity);
    if (gl_FragColor.a < 0.004) discard;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;
  const foamTex = () => canvasTexture(256, 256, (g, w, h) => {
    for (let i = 0; i < 380; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.pow(Math.random(), 0.7) * w * 0.48, x = w / 2 + Math.cos(a) * r, y = h / 2 + Math.sin(a) * r;
      const rad = 3 + Math.random() * 12, fade = 1 - r / (w * 0.5);
      const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(255,255,255,${0.75 * fade})`); gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
  });
  const softTex = canvasTexture(64, 64, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
  function waterfall(x, zTop, yTop, yPool, width) {
    const drop = yTop - yPool, landZ = zTop + 0.85;
    // the streams: [centre across (-1..1), half width, throw, start below the lip (0..1), kind (0 veil, 1 strand), speed]
    const R = (k) => { const v = Math.sin(k * 91.7 + 13.1) * 43758.5; return v - Math.floor(v); };
    const streams = [];
    const nVeil = 7;
    for (let i = 0; i < nVeil; i++) { const c = -0.86 + 1.72 * i / (nVeil - 1); streams.push([c + (R(i) - 0.5) * 0.08, width / nVeil * (0.52 + 0.22 * R(i + 9)), 0.75 + 0.3 * R(i + 3), 0, 0, 0.9 + 0.25 * R(i + 5)]); } // (touching at the lip, parting lower down)
    [[-1.02, 0.09, 1.0, 0.1], [-0.55, 0.06, 1.25, 0.0], [0.12, 0.07, 1.3, 0.22], [0.6, 0.05, 1.2, 0.05], [0.98, 0.1, 0.95, 0.15], [-0.2, 0.05, 1.35, 0.4]]
      .forEach(([c, hw, th, st], k) => streams.push([c, hw, th, st, 1, 1.05 + 0.2 * R(k + 20)]));
    const P = [], UV = [], SEED = [], KIND = [], SPEED = [], IDX = [];
    const ROWS = 30, COLS = 3;
    streams.forEach(([c, hw, th, st, kind, sp], si) => {
      const base = P.length / 3, seed = R(si + 40), wob = 0.1 + 0.16 * R(si + 50), ph = R(si + 60) * 6.28, taper = 0.22 + 0.25 * R(si + 70);
      for (let r = 0; r <= ROWS; r++) {
        const f = st + (1 - st) * r / ROWS, t = 1 - f;                                   // f: 0 at the lip, 1 at the pool
        const throwZ = th * Math.pow(f, 0.6) * (0.7 + 0.3 * kind) + (kind ? 0.12 : 0);    // out from the rock, and the strands in front
        const cx = c * width / 2 + Math.sin(f * 3.2 + ph) * wob * f;                      // each stream wanders a little as it falls
        const w = hw * (1 - taper * f);
        for (let q = 0; q <= COLS; q++) {
          const a = q / COLS;
          P.push(x + cx + (a - 0.5) * 2 * w, yPool + drop * t, zTop + throwZ);
          UV.push(a, t); SEED.push(seed); KIND.push(kind); SPEED.push(sp);
        }
      }
      for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) { const a = base + r * (COLS + 1) + q, b = a + COLS + 1; IDX.push(a, b, a + 1, b, b + 1, a + 1); }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2));
    geo.setAttribute("aSeed", new THREE.Float32BufferAttribute(SEED, 1)); geo.setAttribute("aKind", new THREE.Float32BufferAttribute(KIND, 1)); geo.setAttribute("aSpeed", new THREE.Float32BufferAttribute(SPEED, 1));
    geo.setIndex(IDX); geo.computeVertexNormals();
    const uTime = { value: 0 };
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, roughness: 0.15, metalness: 0, emissive: 0x2c5560, emissiveIntensity: 0.35, depthWrite: false, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aSeed; attribute float aKind; attribute float aSpeed;\nvarying vec2 vFallUv; varying vec3 vFall;")
        .replace("#include <uv_vertex>", "#include <uv_vertex>\nvFallUv = uv; vFall = vec3(aSeed, aKind, aSpeed);");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vFallUv; varying vec3 vFall;\nuniform float uTime;\n" + FALL_GLSL)
        .replace("#include <map_fragment>", "#include <map_fragment>\n{ vec4 w = fallWater(vFallUv, uTime, vFall.x, vFall.y, vFall.z); diffuseColor.rgb *= w.rgb; diffuseColor.a *= w.a; }")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(0.16, 0.19, 0.2) * fallWhite;"); // white water reads bright even in shade
    };
    mat.customProgramCacheKey = () => "waterfall-sheet";
    const sheetMesh = new THREE.Mesh(geo, mat); sheetMesh.renderOrder = 2; scene.add(sheetMesh); // (built in place: positions are in the world)
    waterAnims.push((dt, t) => { uTime.value = t; });
    // foam where it lands: two layers turning opposite ways, gently breathing
    [[1, 0.9, 0.35], [-1, 0.7, 0.5]].forEach(([dir, op, spd], k) => {
      const f = new THREE.Mesh(new THREE.CircleGeometry(width * 0.62, 32), new THREE.MeshBasicMaterial({ map: foamTex(), transparent: true, opacity: op, depthWrite: false }));
      f.rotation.x = -Math.PI / 2; f.position.set(x, yPool + 0.02 + k * 0.01, landZ + 0.6); f.renderOrder = 3; scene.add(f);
      waterAnims.push((dt, t) => { f.rotation.z += dt * spd * dir; const s = 1 + Math.sin(t * 2.2 + k) * 0.05; f.scale.set(s, s, 1); });
    });
    // ripples spreading across the pool
    for (let i = 0; i < 4; i++) {
      const r = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
      r.rotation.x = -Math.PI / 2; r.position.set(x, yPool + 0.015, landZ + 0.5); r.renderOrder = 3; scene.add(r);
      let life = i / 4;
      waterAnims.push((dt) => { life = (life + dt / 2.6) % 1; const s = 1.5 + life * 4; r.scale.set(s * (width / 4.6), s, 1); r.material.opacity = 0.4 * (1 - life); });
    }
    // droplets splashing up from the landing
    const N = HIGH ? 140 : 50, dg = new THREE.BufferGeometry(), dp = new Float32Array(N * 3), vel = [], age = [];
    const spawn = (i) => { dp[i * 3] = x + (Math.random() - 0.5) * width * 0.9; dp[i * 3 + 1] = yPool + 0.05; dp[i * 3 + 2] = landZ + Math.random() * 0.4; vel[i] = [(Math.random() - 0.5) * 0.8, 1.2 + Math.random() * 2.4, 0.3 + Math.random() * 1.2]; age[i] = 0; };
    for (let i = 0; i < N; i++) { spawn(i); age[i] = Math.random(); }
    dg.setAttribute("position", new THREE.BufferAttribute(dp, 3));
    const drops = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xeefaff, size: 0.14, map: softTex, transparent: true, opacity: 0.85, depthWrite: false }));
    drops.frustumCulled = false; drops.renderOrder = 4; scene.add(drops);
    waterAnims.push((dt) => {
      for (let i = 0; i < N; i++) {
        vel[i][1] -= 9 * dt; dp[i * 3] += vel[i][0] * dt; dp[i * 3 + 1] += vel[i][1] * dt; dp[i * 3 + 2] += vel[i][2] * dt; age[i] += dt;
        if (dp[i * 3 + 1] < yPool || age[i] > 1.2) spawn(i);
      }
      dg.attributes.position.needsUpdate = true;
    });
    // mist billowing out from the foot of the fall, dimmer at night
    const M = HIGH ? 36 : 14, mg = new THREE.BufferGeometry(), seeds = new Float32Array(M), sides = new Float32Array(M);
    for (let i = 0; i < M; i++) { seeds[i] = i / M; sides[i] = Math.random() * 2 - 1; }
    mg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(M * 3), 3)); // (the vertex shader places them)
    mg.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1)); mg.setAttribute("aSide", new THREE.BufferAttribute(sides, 1));
    const mistMat = new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: { value: 0 }, uOrigin: { value: new THREE.Vector3(x, yPool, landZ) }, uWidth: { value: width },
        uPx: { value: 400 }, uOpacity: { value: 0.5 }, uColor: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: MIST_VERT, fragmentShader: MIST_FRAG, transparent: true, depthWrite: false, fog: true,
    });
    const mist = new THREE.Points(mg, mistMat); mist.frustumCulled = false; mist.renderOrder = 5; scene.add(mist);
    waterAnims.push((dt, t) => {
      mistMat.uniforms.uTime.value = t; mistMat.uniforms.uPx.value = renderer.domElement.height * 0.5;
      const light = 0.22 + 0.78 * $w.night.d; mistMat.uniforms.uColor.value.setRGB(light, light, light * 1.02);
    });
  }

  const BIG_BUDDHA_H = 21, BIG_BUDDHA_TURN = -Math.PI / 2; // the great white Buddha above the waterfall: its height; turns it to face the temple

  return { waterAnims, canvasTexture, waterfall, BIG_BUDDHA_H, BIG_BUDDHA_TURN };
}
