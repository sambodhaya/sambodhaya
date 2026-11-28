import "./setup.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const { tickQuest, beginQuest, nextStep } = await import("../src/world/quests.js");

const QUESTS = [
  { id: "welcome", steps: [{ ev: "feed" }, { ev: "yaksha" }, { ev: "bell" }] },
  { id: "friends", steps: [{ ev: "feed" }, { ev: "petDog" }] },
];
const fresh = () => ({ active: null, ticks: {}, done: [] });

test("no active quest: nothing ticks", () => {
  const st = fresh();
  assert.equal(tickQuest(st, QUESTS, "feed"), null);
  assert.deepEqual(st, fresh());
});

test("steps tick in any order, a repeat counts once, an unknown event is ignored", () => {
  const st = fresh(); beginQuest(st, "welcome");
  const r = tickQuest(st, QUESTS, "bell");
  assert.equal(r.step.ev, "bell"); assert.equal(r.count, 1); assert.equal(r.done, false);
  assert.equal(tickQuest(st, QUESTS, "bell"), null);
  assert.equal(tickQuest(st, QUESTS, "petDog"), null); // a step of another quest
  assert.deepEqual(st.ticks.welcome, [2]);
  assert.equal(nextStep(st, QUESTS[0]).ev, "feed");
});

test("the last step completes the quest once, and frees the active slot", () => {
  const st = fresh(); beginQuest(st, "welcome");
  tickQuest(st, QUESTS, "yaksha"); tickQuest(st, QUESTS, "feed");
  const r = tickQuest(st, QUESTS, "bell");
  assert.equal(r.done, true); assert.equal(r.count, 3); assert.equal(r.quest.id, "welcome");
  assert.equal(st.active, null); assert.deepEqual(st.done, ["welcome"]);
  assert.equal(nextStep(st, QUESTS[0]), undefined);
  // done again later: still listed once
  beginQuest(st, "welcome"); ["feed", "yaksha", "bell"].forEach((ev) => tickQuest(st, QUESTS, ev));
  assert.deepEqual(st.done, ["welcome"]);
});

test("beginQuest restarts a quest from nothing", () => {
  const st = fresh(); beginQuest(st, "friends"); tickQuest(st, QUESTS, "feed");
  beginQuest(st, "friends");
  assert.deepEqual(st.ticks.friends, []); assert.equal(st.active, "friends");
  assert.equal(tickQuest(st, QUESTS, "feed").count, 1);
});
