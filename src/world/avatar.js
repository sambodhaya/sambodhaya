import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { loadGlb, fitModel } from "./assets.js";

// The child's figure: the boy or the girl from the Sambodhaya film (with or without shoes, a lighter model on light
// graphics), a blocky figure made here, or one with a photo as the face; setting it on the player, its clips, and
// the gait (walk and run as one, played at the speed that keeps the feet planted). world.js keeps the player itself
// (two players swap it) and the avatar choice; W.name reads them as they are now.
export function createAvatar(W) {
  const { HIGH, KIDS, M, addLids, pressHands, removePair, scene } = W;
  function faceCanvas(style, skin) {
    const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
    g.fillStyle = skin; g.fillRect(0, 0, 128, 128);
    g.fillStyle = "#2b1d14";
    g.beginPath(); g.ellipse(42, 52, 8, style === "sleepy" ? 3 : 10, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(86, 52, 8, style === "sleepy" ? 3 : 10, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#2b1d14"; g.lineWidth = 6; g.lineCap = "round"; g.beginPath();
    if (style === "smile") g.arc(64, 74, 22, 0.15 * Math.PI, 0.85 * Math.PI);
    else if (style === "calm") { g.moveTo(48, 92); g.lineTo(80, 92); }
    else if (style === "wow") { g.arc(64, 92, 9, 0, Math.PI * 2); }
    else g.arc(64, 80, 16, 0.2 * Math.PI, 0.8 * Math.PI);
    g.stroke();
    g.fillStyle = "rgba(240,120,120,.35)"; g.beginPath(); g.arc(30, 76, 9, 0, 7); g.arc(98, 76, 9, 0, 7); g.fill();
    return c;
  }
  function blockyAvatar(cfg, faceImg) {
    const root = new THREE.Group();
    const mat = (c) => M(new THREE.Color(c));
    const skin = mat(cfg.skin), shirt = mat(cfg.shirt), pants = mat(cfg.pants);
    const part = (geo, m, x, y, z, pivotY = 0) => {
      const pivot = new THREE.Group(); pivot.position.set(x, y + pivotY, z); root.add(pivot);
      const mesh = new THREE.Mesh(geo, m); mesh.position.y = -pivotY; mesh.castShadow = true; pivot.add(mesh); return pivot;
    };
    const legL = part(new THREE.BoxGeometry(0.48, 1, 0.5), pants, -0.27, 0.5, 0, 0.5);
    const legR = part(new THREE.BoxGeometry(0.48, 1, 0.5), pants, 0.27, 0.5, 0, 0.5);
    part(new THREE.BoxGeometry(1.05, 1.05, 0.55), shirt, 0, 1.53, 0);
    const armL = part(new THREE.BoxGeometry(0.42, 1, 0.45), shirt, -0.75, 1.5, 0, 0.45);
    const armR = part(new THREE.BoxGeometry(0.42, 1, 0.45), shirt, 0.75, 1.5, 0, 0.45);
    [armL, armR].forEach((a) => { const hand = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.25, 0.43), skin); hand.position.y = -0.95; hand.castShadow = true; a.add(hand); });
    // head: face on +z
    const faceTex = new THREE.CanvasTexture(faceCanvas(cfg.face, cfg.skin)); faceTex.colorSpace = THREE.SRGBColorSpace;
    const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.9 });
    const headMats = [skin, skin, skin, skin, faceMat, skin];
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.75), headMats); head.position.y = 2.45; head.castShadow = true; root.add(head);
    if (faceImg) new THREE.TextureLoader().load(faceImg, (t) => { t.colorSpace = THREE.SRGBColorSpace; faceMat.map = t; faceMat.needsUpdate = true; });
    if (cfg.hairStyle !== "none") {
      const hm = mat(cfg.hair);
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.2, 0.82), hm); top.position.y = 2.88; root.add(top);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.82, cfg.hairStyle === "long" ? 0.95 : 0.45, 0.16), hm); back.position.set(0, cfg.hairStyle === "long" ? 2.35 : 2.6, -0.42); root.add(back);
    }
    root.userData.limbs = { legL, legR, armL, armR };
    return root;
  }

  scene.add(W.player.obj);
  function setModel(obj, mixerClips) {
    if (W.player.model) W.player.obj.remove(W.player.model);
    if (W.player.vrm) { VRMUtils.deepDispose(W.player.vrm.scene); W.player.vrm = null; }
    W.player.model = obj; W.player.obj.add(obj);
    W.player.mixer = null; W.player.clips = {}; W.player.current = null; W.player.action = null; W.player.lift = null;
    W.player.gait = {};
    if (mixerClips && mixerClips.length) {
      const find = (re) => mixerClips.find((c) => re.test(c.name));
      W.player.clips.idle = find(/idle|stand|breath/i) || mixerClips[0];
      W.player.clips.walk = find(/walk/i) || find(/run|jog|move/i);
      W.player.clips.run = find(/run|jog|sprint/i);
      if (W.player.clips.run === W.player.clips.walk) delete W.player.clips.run;
      const sitClip = find(/sit|cross.?legged|meditat/i); if (sitClip) W.player.clips.sit = sitClip;
      // measured once per model (the boy swaps between his shod and socked models at every hall)
      if (!obj.userData.gait) {
        obj.userData.gait = {}; ["walk", "run"].forEach((k) => { if (W.player.clips[k]) obj.userData.gait[k] = measureGait(obj, W.player.clips[k]); });
        obj.userData.lift = {}; ["idle", "walk", "run", "sit"].forEach((k) => { if (W.player.clips[k]) obj.userData.lift[k] = measureLift(obj, W.player.clips[k]); });
        obj.userData.seat = W.player.clips.sit ? measureSeat(obj, W.player.clips.sit) : 0;
        ["walk", "run"].forEach((k) => { const g = obj.userData.gait[k]; if (g) g.cycles = Math.max(1, Math.round(g.steps * W.player.clips[k].duration / 2)); });
        if (W.player.clips.run) obj.userData.gait.runPhase = measureRunPhase(obj, W.player.clips.walk, W.player.clips.run, obj.userData.gait.walk.cycles, obj.userData.gait.run.cycles);
      }
      W.player.gait = obj.userData.gait; W.player.lift = obj.userData.lift; W.player.seat = obj.userData.seat || 0;
      W.player.mixer = new THREE.AnimationMixer(obj);
      playClip("idle");
    }
  }
  // How far a clip lowers the feet below where they were measured standing (e.g. bent knees when idle):
  // returns how much to lift the character so the lowest sole rests on the paving surface.
  const PAVING = 0.025;
  function measureLift(obj, clip) {
    let sk = null; obj.traverse((o) => { if (!sk && o.isSkinnedMesh) sk = o; });
    if (!sk) return 0;
    const mixer = new THREE.AnimationMixer(obj), act = mixer.clipAction(clip); act.play();
    const holderY = obj.position.y; obj.position.y = 0;
    let low = Infinity; const box = new THREE.Box3(), N = 24;
    for (let i = 0; i < N; i++) { mixer.setTime(clip.duration * i / N); obj.updateMatrixWorld(true); sk.computeBoundingBox(); box.copy(sk.boundingBox).applyMatrix4(sk.matrixWorld); low = Math.min(low, box.min.y - obj.getWorldPosition(new THREE.Vector3()).y); }
    mixer.stopAllAction(); mixer.uncacheRoot(obj); obj.position.y = holderY;
    return PAVING - low;
  }
  // Sitting cross-legged, how far his seat is above the lowest point of his legs: on a cushion only the seat rests on
  // it, so he is raised by the cushion's height less this (his crossed legs stay on the floor around it)
  const SEAT_SINK = 0.03; // (the lowest hip-weighted point is a little above the true seat: the shirt and the backs of the thighs)
  function measureSeat(obj, clip) {
    let sk = null; obj.traverse((o) => { if (!sk && o.isSkinnedMesh) sk = o; });
    if (!sk) return 0;
    const hips = sk.skeleton.bones.findIndex((b) => /hips/i.test(b.name)); if (hips < 0) return 0;
    const g = sk.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    const seatIdx = []; for (let i = 0; i < pos.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === hips) w += sw.getComponent(i, k); if (w > 0.5) seatIdx.push(i); }
    const mixer = new THREE.AnimationMixer(obj), act = mixer.clipAction(clip); act.play();
    const holderY = obj.position.y; obj.position.y = 0;
    mixer.setTime(clip.duration * 0.98); obj.updateMatrixWorld(true); // settled in the sit
    const v = new THREE.Vector3(); let low = Infinity, seat = Infinity;
    for (let i = 0; i < pos.count; i += 3) { sk.getVertexPosition(i, v); v.applyMatrix4(sk.matrixWorld); low = Math.min(low, v.y); }
    for (const i of seatIdx) { sk.getVertexPosition(i, v); v.applyMatrix4(sk.matrixWorld); seat = Math.min(seat, v.y); }
    mixer.stopAllAction(); mixer.uncacheRoot(obj); obj.position.y = holderY;
    return seat < Infinity ? Math.max(0, seat - low) : 0;
  }
  // How fast a walk or run clip carries the character, so the clip can be played at the speed that keeps
  // the feet planted: sample a foot through the clip, count its strides and how far it travels.
  function measureGait(obj, clip) {
    let foot = null; obj.traverse((o) => { if (!foot && o.isBone && /left.?foot|foot.?l\b|l.?foot/i.test(o.name)) foot = o; });
    if (!foot) return { speed: 3, steps: 2 };
    const mixer = new THREE.AnimationMixer(obj), act = mixer.clipAction(clip); act.play();
    const v = new THREE.Vector3(), zs = [], N = 160;
    for (let i = 0; i <= N; i++) { mixer.setTime(clip.duration * i / N); obj.updateMatrixWorld(true); foot.getWorldPosition(v); obj.worldToLocal(v); zs.push(v.z); }
    mixer.stopAllAction(); mixer.uncacheRoot(obj);
    const mean = zs.reduce((a, z) => a + z, 0) / zs.length;
    let cross = 0; for (let i = 1; i < zs.length; i++) if ((zs[i - 1] - mean) * (zs[i] - mean) < 0) cross++;
    const cycles = Math.max(1, cross / 2), range = Math.max(...zs) - Math.min(...zs);
    // the holder is scaled; convert to world units
    const s = new THREE.Vector3(); obj.getWorldScale(s);
    return { speed: Math.max(0.5, (2 * range * cycles) / clip.duration * (s.z || 1)), steps: (2 * cycles) / clip.duration };
  }
  // Where in one run stride the feet match the start of a walk stride: which foot is ahead (left minus right, along
  // his facing) sampled through one stride of each, and the shift where the two curves agree best.
  function measureRunPhase(obj, walk, run, walkCycles, runCycles) {
    let L = null, R = null; obj.traverse((o) => { if (o.isBone && /^(.*[:|])?LeftFoot$/.test(o.name)) L = o; if (o.isBone && /^(.*[:|])?RightFoot$/.test(o.name)) R = o; });
    if (!L || !R) return 0;
    const N = 48, a = new THREE.Vector3(), b = new THREE.Vector3();
    const curve = (clip, cycles) => {
      const mixer = new THREE.AnimationMixer(obj); mixer.clipAction(clip).play(); const out = [];
      for (let k = 0; k < N; k++) { mixer.setTime(clip.duration / cycles * k / N); obj.updateMatrixWorld(true); out.push(obj.worldToLocal(L.getWorldPosition(a)).z - obj.worldToLocal(R.getWorldPosition(b)).z); }
      mixer.stopAllAction(); mixer.uncacheRoot(obj); return out;
    };
    const cw = curve(walk, walkCycles), cr = curve(run, runCycles);
    let best = 0, score = -Infinity;
    for (let o = 0; o < N; o++) { let c = 0; for (let k = 0; k < N; k++) c += cw[k] * cr[(k + o) % N]; if (c > score) { score = c; best = o; } }
    return best / N;
  }
  function playClip(name, fade = 0.25) {
    if (!W.player.mixer || !W.player.clips[name] || W.player.current === name) return;
    const a = W.player.mixer.clipAction(W.player.clips[name]), prev = W.player.action;
    if (W.player.current === "loco") { // leaving the walk/run blend: both fade out, still stepping
      const r = W.player.mixer.clipAction(W.player.clips.run);
      for (const x of [prev, r]) { x.timeScale = W.player.loco.rate; x.fadeOut(fade); }
      a.reset().setEffectiveWeight(1).fadeIn(fade).play();
    } else {
      a.reset().setEffectiveWeight(1).play();
      if (prev && prev !== a) prev.crossFadeTo(a, fade, false); else a.fadeIn(fade);
    }
    W.player.action = a; W.player.current = name;
  }
  // Walking and running as one gait: the mix follows his (smoothed) pace, and both clips stay on the same step (one
  // shared stride phase, the run shifted by its measured offset), so speeding up or slowing down never swaps feet.
  // The walk clip holds several strides, the run one: the phase runs through all of the walk's strides.
  const WALK_PACE = 2.6, RUN_PACE = 6;
  function locomote(fade = 0.25) {
    if (W.player.current === "loco") return;
    const w = W.player.mixer.clipAction(W.player.clips.walk), r = W.player.mixer.clipAction(W.player.clips.run), prev = W.player.action;
    if (prev && prev !== w && prev !== r) prev.fadeOut(fade);
    W.player.loco = { phase: 0, in: 0, fade, rate: 1, cyc: 0 };
    for (const a of [w, r]) { a.reset(); a.timeScale = 0; a.setEffectiveWeight(0); a.play(); }
    W.player.action = w; W.player.current = "loco";
  }
  function stepLoco(dt, speed, mix) {
    const L = W.player.loco, g = W.player.gait, w = W.player.mixer.clipAction(W.player.clips.walk), r = W.player.mixer.clipAction(W.player.clips.run);
    L.in = L.fade > 0 ? Math.min(1, L.in + dt / L.fade) : 1;
    w.setEffectiveWeight(L.in * (1 - mix)); r.setEffectiveWeight(L.in * mix);
    const Dw = W.player.clips.walk.duration, Dr = W.player.clips.run.duration;
    const strideW = g.walk.speed * Dw / g.walk.cycles, strideR = g.run.speed * Dr / g.run.cycles; // metres per stride
    const minCyc = 0.4 * g.walk.cycles / Dw; // (never slower than the walk at 0.4x, as before)
    L.cyc = Math.max(minCyc, speed / (strideW + (strideR - strideW) * mix)); // strides per second: the feet keep pace with the ground
    L.rate = L.cyc * Dw / g.walk.cycles;
    L.phase = (L.phase + dt * L.cyc) % g.walk.cycles;
    w.time = L.phase / g.walk.cycles * Dw;
    r.time = (((L.phase % 1) + g.runPhase) % 1) * Dr / g.run.cycles;
  }
  function buildBlocky() { setModel(blockyAvatar(W.avatarCfg, W.avatarCfg.kind === "photo" ? W.faceImage : null)); }

  // the Sambodhaya boy: a rigged 3D model with walk and idle animations (assets/models/boy*.glb)
  const boyLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const boyReady = {};
  // kit "boy" wears his sneakers; kit "boy-socks" is the same boy in his white socks, for inside the halls (and the
  // same for "girl" and "girl-socks", in her school shoes)
  // Kits with a lighter model for light quality (<kit>-lite.glb: fewer triangles, smaller textures, the same skeleton
  // and walk; the boy's made with .dev/tools/refit-character.py, the girl's with .dev/tools/lite-bake.py and
  // lite-transplant.mjs, which keep her nodes, skin and walk exactly as they are)
  const LITE_KITS = new Set(["boy", "boy-socks", "girl", "girl-socks"]); // (the girl's: the same rig, nodes and walk as hers, only a lighter mesh and baked textures)
  function loadBoy(kit = "boy", copy = 1) {
    // boy.glb holds the model and its walk; the other files hold only an animation for the same skeleton
    const key = copy > 1 ? kit + "#" + copy : kit, model = !HIGH && LITE_KITS.has(kit) ? kit + "-lite" : kit;
    if (!boyReady[key]) boyReady[key] = Promise.all([model, kit + "-idle", kit + "-run", kit + "-sit"].map((n) => loadGlb(boyLoader, `assets/models/${n}.glb`)))
      .then(([walk, idle, run, sitting]) => {
        if (!walk || !idle || !run || !sitting) delete boyReady[key]; // (asked for again next time: a missing clip too)
        if (!walk) return null;
        const obj = walk.scene, holder = new THREE.Group(); holder.add(obj); fitModel(obj);
        holder.updateMatrixWorld(true); pressHands(holder); // measure the hands in their rest pose
        holder.userData.lids = addLids(holder, kit);
        // the girl doesn't run: a running stride kicks her legs out through her long skirt (and in a temple one walks
        // anyway), so Shift is a brisk walk for her
        const girl = kit.startsWith("girl");
        return { holder, clips: [walk, idle, girl ? null : run, sitting].flatMap((g) => (g ? g.animations : [])) };
      });
    return boyReady[key];
  }
  function buildAvatar() {
    const kind = W.avatarCfg.kind;
    if (!KIDS[kind]) { buildBlocky(); return; }
    if (!W.player.model) buildBlocky(); // a stand-in while the child loads
    loadBoy(kind).then((b) => {
      if (W.avatarCfg.kind !== kind) return;
      if (!b) { buildBlocky(); return; } // couldn't load: stay a built character
      removePair(); W.boyKits.kind = kind; W.boyKits.socks = null; W.boyKits.shod = b; W.shoes.on = true; setModel(b.holder, b.clips);
      loadBoy(kind + "-socks").then((socks) => { if (W.avatarCfg.kind === kind) W.boyKits.socks = socks; }); // for inside the halls; until it arrives, shoes stay on
    });
  }

  const loader = new GLTFLoader();
  loader.register((p) => new VRMLoaderPlugin(p));
  function loadModelFile(file, done) {
    const url = URL.createObjectURL(file);
    loader.load(url, (gltf) => {
      URL.revokeObjectURL(url);
      const vrm = gltf.userData.vrm;
      let obj;
      if (vrm) { VRMUtils.removeUnnecessaryVertices(gltf.scene); VRMUtils.rotateVRM0(vrm); obj = vrm.scene; }
      else obj = gltf.scene;
      const holder = new THREE.Group(); holder.add(obj); fitModel(obj);
      setModel(holder, vrm ? null : gltf.animations);
      if (vrm) W.player.vrm = vrm;
      done(null);
    }, undefined, (err) => { URL.revokeObjectURL(url); done(err); });
  }

  return { setModel, PAVING, measureLift, SEAT_SINK, measureGait, playClip, WALK_PACE, RUN_PACE, locomote, stepLoco, buildBlocky, loadBoy, buildAvatar, loadModelFile };
}
