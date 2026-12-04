// Swimming koi: the body bends in a travelling wave and the fins move, in the vertex shader.
// Ported (body wave + fins only; no mouth or gill covers) from the CC0 Fish Kit,
// https://cda-social.github.io/aquarium/kit/fish/ (fish-kit.js, section "Shaders": SWIM_HEAD / SWIM_BODY).
// The glb carries a per-vertex attribute _FIN (which fin, fin weight, fold angle) and _PIV (the fin's hinge),
// and extras.swim on its node (snout position, length, wavelength, tail-beat frequency, amplitude envelope).
import * as THREE from "three";

const HEAD = /* glsl */ `
uniform float uSnout, uLen, uLam, uTime;
uniform vec3 uEnv;
uniform vec4 uSwim, uFin;
attribute vec3 _fin;
attribute vec3 _piv;
float fishH(float s, float cyc, float amp) {
  float A = uEnv.x + uEnv.y * s + uEnv.z * s * s;
  return uLen * amp * A * sin(6.2831853 * (s / uLam - cyc));
}
mat3 rotAxis(vec3 a, float t) {
  float c = cos(t), s = sin(t), k = 1.0 - c;
  return mat3(c + a.x * a.x * k, a.y * a.x * k + a.z * s, a.z * a.x * k - a.y * s,
              a.x * a.y * k - a.z * s, c + a.y * a.y * k, a.z * a.y * k + a.x * s,
              a.x * a.z * k + a.y * s, a.y * a.z * k - a.x * s, c + a.z * a.z * k);
}
`;

// replaces <beginnormal_vertex>: sets objectNormal and fishP (used by <begin_vertex> below)
const BODY = /* glsl */ `
float cyc = uSwim.x, amp = uSwim.y, bend = uSwim.z;
vec3 fishP = position;
vec3 objectNormal = normal;
float part = floor(_fin.x + 0.5), fw = _fin.y;
vec3 piv = vec3(_piv.x, _piv.z, -_piv.y);
bool hasPiv = dot(_piv, _piv) > 1e-10;
mat3 R = mat3(1.0);
if (part == 4.0) {            // pectoral fins: a slow open-and-close stroke
  float sd = sign(piv.z);
  float psi = 6.2831853 * uFin.x - fw * 0.9 - 1.5707963;
  float ang = max(0.0, uSwim.w + uFin.y * (0.5 + 0.5 * sin(psi)));
  R = rotAxis(normalize(vec3(0.2, 1.0, 0.0)), sd * fw * ang);
} else if (part == 5.0) {     // pelvic fins
  float sd = sign(piv.z);
  float ang = mix(-0.12, 0.55, uFin.w) + 0.04 * sin(4.4 * uTime + uSnout * 17.0);
  R = rotAxis(vec3(1.0, 0.0, 0.0), -sd * fw * ang);
} else if ((part == 1.0 || part == 2.0) && hasPiv) { // dorsal and anal fins: raised when slow, folded when fast
  R = rotAxis(vec3(0.0, 0.0, 1.0), _fin.z * (1.0 - uFin.z));
} else if (part == 3.0 && hasPiv) { // tail fin: spreads a little at rest
  R = rotAxis(vec3(0.0, 0.0, 1.0), _fin.z * 0.22 * (1.0 - clamp(amp * 1.5, 0.0, 1.0)));
}
if (part >= 1.0 && part <= 5.0) { fishP = piv + R * (fishP - piv); objectNormal = R * objectNormal; }
// the travelling wave along the body (s = 0 at the snout, 1 at the tail), plus a steady bend into a turn
float fs = (uSnout - fishP.x) / uLen;
float fd = (fishH(fs + 0.002, cyc, amp) - fishH(fs - 0.002, cyc, amp)) / 0.004 * (-1.0 / uLen);
float bx = (fs - 0.35) * uLen;
fishP.z += fishH(fs, cyc, amp) + 0.5 * bend * bx * bx;
fd -= bend * bx;
objectNormal = normalize(vec3(objectNormal.x - fd * objectNormal.z, objectNormal.y, objectNormal.z));
`;

// Find the swim data in a loaded glb (extras.swim on a node), or null for a model without it.
export function swimData(src) {
  let swim = null;
  src.traverse((o) => { if (!swim && o.userData && o.userData.swim) swim = o.userData.swim; });
  return swim;
}

// Give each mesh of one fish (a clone of the loaded model) its own swimming material.
// Returns a handle for stepSwim(), or null if the model has no fin data.
export function makeSwimmer(obj, swim) {
  if (!swim) return null;
  const env = swim.env || [0.02, -0.08, 0.16];
  const u = {
    uSnout: { value: swim.snout }, uLen: { value: swim.length }, uLam: { value: swim.lambda }, uTime: { value: 0 },
    uEnv: { value: new THREE.Vector3(...env) }, uSwim: { value: new THREE.Vector4(0, 0.06, 0, 0.1) }, uFin: { value: new THREE.Vector4(0, 0, 0.3, 0.2) },
  };
  let found = false;
  obj.traverse((o) => {
    if (!o.isMesh || !o.geometry.getAttribute("_fin") || !o.geometry.getAttribute("_piv")) return;
    found = true;
    const m = o.material.clone();
    // opaque, cut-out fins: no sorting against the water and one draw per fish (the kit's "softFins = false")
    m.transparent = false; m.alphaTest = 0.5; m.depthWrite = true; m.side = THREE.DoubleSide;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = HEAD + sh.vertexShader
        .replace("#include <beginnormal_vertex>", BODY)
        .replace("#include <begin_vertex>", "vec3 transformed = fishP;");
    };
    m.customProgramCacheKey = () => "koi-swim";
    o.material = m;
    o.frustumCulled = false; // the bent body can leave the rest bounding sphere a little
  });
  if (!found) return null;
  return { u, swim, phase: Math.random() * 6.283, flap: Math.random(), amp: 0.06, lastCyc: 0 };
}

// Each frame: speed in body lengths per second (>= 0), turn in radians per body length (+ = to the fish's left).
export function stepSwim(h, dt, time, speedBL, turn) {
  const { u, swim } = h;
  const v = Math.min(Math.max(speedBL, 0), 3);
  const freq = swim.freq * (0.55 + 0.55 * v);                  // tail beats faster as it hurries
  const wantAmp = 0.05 + 0.025 * Math.min(v, 2);               // tail swing, as a share of body length
  h.amp += (wantAmp - h.amp) * Math.min(1, dt * 3);
  h.phase += 6.2831853 * freq * dt;
  const cyc = h.phase / 6.2831853;
  h.flap += Math.max(0, cyc - h.lastCyc) * 0.8; h.lastCyc = cyc;
  const tipEnv = swim.env ? swim.env[0] + swim.env[1] + swim.env[2] : 0.1;
  const slow = THREE.MathUtils.clamp(1 - (h.amp - 0.04) / 0.06, 0, 1);
  const bend = THREE.MathUtils.clamp(-turn / swim.length, -4, 4); // curvature in model units (+ bends toward +z, the right)
  u.uTime.value = time;
  u.uSwim.value.set(cyc, h.amp / tipEnv, bend, 0.03 + slow * 0.08);
  u.uFin.value.set(h.flap, slow * 0.3, 0.15 + slow * 0.6, slow * 0.5);
}

// The fish kinds in the moat and ponds: two koi from the Fish Kit (they swim with the shader above) and the goldfish.
export const FISH_KINDS = ["fish-kohaku", "fish-showa", "fish-gold"];

// Scale a loaded fish to length len (flattened by ys), point its head along +z, centre it on its body.
// turn: the rotation that points a model lying along x the right way (FISH_TURN). The Fish Kit's models have their
// snout at +x, the older ones at -x, so they get half a turn more.
export function fishHolder(src, len, turn, ys = 1) {
  const swim = swimData(src);
  const box = new THREE.Box3().setFromObject(src), size = box.getSize(new THREE.Vector3());
  const base = src.clone(); base.scale.setScalar(len / Math.max(size.x, size.z)); base.scale.y *= ys;
  base.rotation.y = (size.x >= size.z ? turn : turn - Math.PI / 2) + (swim ? Math.PI : 0);
  const holder = new THREE.Group(); holder.add(base);
  const c = new THREE.Box3().setFromObject(holder).getCenter(new THREE.Vector3()); base.position.sub(c);
  return { holder, swim };
}

// One fish's copy of the holder, with its own swimming material when the model has fin data.
export function fishCopy(holder, swim) {
  const m = holder.clone(); m.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  return { mesh: m, swimmer: makeSwimmer(m, swim) };
}
