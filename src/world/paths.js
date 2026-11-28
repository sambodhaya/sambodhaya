// The temple's paths: straight segments {x1, z1, x2, z2, w} (w = width). Pure: no scene, so tests/paths.test.mjs runs them in Node.

export const PLAZA_R = 16; // the round paved plaza at the middle counts as path

// distance from (x, z) to the segment p (to its nearest end beyond either end)
export const segDist = (x, z, p) => {
  const dx = p.x2 - p.x1, dz = p.z2 - p.z1, L2 = dx * dx + dz * dz || 1;
  const u = Math.max(0, Math.min(1, ((x - p.x1) * dx + (z - p.z1) * dz) / L2));
  return Math.hypot(x - p.x1 - u * dx, z - p.z1 - u * dz);
};

// on a path (or the plaza): the footsteps sound like stone, the dog's paws stand on the paving
export const onPath = (paths, x, z) => Math.hypot(x, z) < PLAZA_R || paths.some((p) => segDist(x, z, p) < p.w / 2);

// clear of every path by at least `gap` beyond its edge (for planting: grass, shrubs, trees)
export const offPaths = (paths, x, z, gap) => paths.every((p) => segDist(x, z, p) >= p.w / 2 + gap);
