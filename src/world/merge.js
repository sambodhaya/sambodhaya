// Merging meshes to save draw calls, and camBlock: the meshes the camera must not look through (walls, ceilings).
// (camBlock lives here because merging leaves those meshes alone; world.js and the modules push to it.)
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const camBlock = [];

const _rm = new THREE.Matrix4(), _rq = new THREE.Quaternion(), _rs = new THREE.Vector3(1, 1, 1);
// parts placed one by one into per-material buckets, then merged: one mesh per material
export function mergeBucket() {
  const bucket = new Map(); // material -> geometries (already placed)
  return {
    put(mat, geo, pos, euler, scale) {
      _rm.compose(pos, _rq.setFromEuler(euler || new THREE.Euler()), scale || _rs);
      let gg = geo.clone().applyMatrix4(_rm); if (gg.index) gg = gg.toNonIndexed();
      if (!bucket.has(mat)) bucket.set(mat, []); bucket.get(mat).push(gg);
    },
    done(parent, { shadow = true, block = () => false } = {}) {
      const meshes = [];
      for (const [mat, geos] of bucket) {
        const m = new THREE.Mesh(mergeGeometries(geos), mat); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); meshes.push(m);
        geos.forEach((gg) => gg.dispose());
        if (block(mat)) camBlock.push(m);
      }
      return meshes;
    },
  };
}
// merge a group's plain meshes, built once and never touched again, into one mesh per material (and shadow
// setting): one draw call instead of dozens. Meshes the camera checks (camBlock), meshes with children and
// multi-material meshes stay as they are. Only for parts no code keeps hold of afterwards. With `from`, only the
// children added since parent.children had that length (what one block of code just built).
export function mergeStatic(parent, from = 0) {
  const buckets = new Map();
  for (const m of parent.children.slice(from)) {
    if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || m.children.length || Array.isArray(m.material) || camBlock.includes(m)) continue;
    const k = m.material.uuid + (m.castShadow ? "+" : "-");
    if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(m);
  }
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const geos = list.map((m) => { m.updateMatrix(); let gg = m.geometry.clone().applyMatrix4(m.matrix); if (gg.index) gg = gg.toNonIndexed(); return gg; });
    const merged = mergeGeometries(geos); geos.forEach((gg) => gg.dispose());
    if (!merged) continue; // (different attributes: leave them)
    const out = new THREE.Mesh(merged, list[0].material); out.castShadow = list[0].castShadow; out.receiveShadow = true; parent.add(out);
    list.forEach((m) => parent.remove(m));
  }
}
