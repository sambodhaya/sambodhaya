import "./setup.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const { segDist, onPath, offPaths, PLAZA_R } = await import("../src/world/paths.js");

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} is not ${b}`);
const road = { x1: 0, z1: 20, x2: 0, z2: 60, w: 6 }; // a road 6 wide, running away from the plaza

test("segDist: across the middle, and past either end", () => {
  near(segDist(2, 40, road), 2);
  near(segDist(-5, 30, road), 5);
  near(segDist(0, 70, road), 10);          // beyond the far end: to the end point
  near(segDist(3, 16, road), 5);           // before the near end: 3-4-5 to the end point
  near(segDist(1, 1, { x1: 1, z1: 1, x2: 1, z2: 1, w: 2 }), 0); // a zero-length segment is a point, not NaN
});

test("onPath: within half the width, the plaza counts, open lawn doesn't", () => {
  assert.equal(onPath([road], 2.9, 40), true);
  assert.equal(onPath([road], 3.1, 40), false);
  assert.equal(onPath([road], 0, 61), true);   // just past the end, still within half the width
  assert.equal(onPath([road], 0, 63.5), false);
  assert.equal(onPath([], 10, 10), true);      // the plaza, with no paths at all
  assert.equal(onPath([], PLAZA_R + 0.1, 0), false);
});

test("offPaths: keeps planting a gap beyond the edge", () => {
  assert.equal(offPaths([road], 4, 40, 1.5), false); // 1 m from the edge, 1.5 needed
  assert.equal(offPaths([road], 4.5, 40, 1.5), true);
  assert.equal(offPaths([], 4, 40, 9), true);
  // the same answer as the onPath test for a zero gap, either side of the edge
  for (const x of [2.9, 3.1]) assert.equal(offPaths([road], x, 40, 0), !onPath([road], x, 40));
});
